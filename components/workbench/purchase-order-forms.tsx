"use client";

import { DateInput } from "@/components/date-input";

import { NumberInput } from "@/components/number-input";

import { useEffect, useMemo, useRef, useState } from "react";

import { useLanguage } from "@/components/language-provider";
import poStyles from "./purchase-order-shared.module.css";
import { message, type StaticMessageKey } from "@/lib/i18n";
import type { PurchaseOrderCurrency } from "@/lib/ui/parity-models";
import { currencySymbol, formatCurrencyAmount } from "@/lib/ui/parity-models";

type PurchaseOrderDraftLine = {
  id: string;
  material_id: string;
  quantity_ordered: number;
  unit_price: number | null;
};

type PurchaseOrderLine = {
  id: string;
  material_id: string;
  quantity_ordered: number;
  quantity_received: number;
  unit_price: number | null;
};

type PurchaseOrder = {
  id: string;
  po_number: string;
  status: "draft" | "sent" | "partial" | "received" | "cancelled";
  supplier: { id: string; name: string } | null;
  lines: PurchaseOrderLine[];
};

type MaterialLookup = {
  id: string;
  sku: string;
  name: string;
  uom: string;
};

type LocationLookup = {
  id: string;
  code?: string | null;
  name: string;
};

type PurchaseOrderFormsProps = {
  busy: boolean;
  isOrgScopedReady: boolean;
  canManageCatalog: boolean;
  canReceivePurchaseOrders: boolean;
  apiRequest: <T>(
    path: string,
    options?: {
      method?: "GET" | "POST" | "PATCH" | "DELETE";
      body?: Record<string, unknown>;
      orgOverride?: string;
      requireOrg?: boolean;
      tokenOverride?: string;
    }
  ) => Promise<T>;
  onActivity: (message: string) => void;
  onBusyChange: (busy: boolean) => void;
  onRefreshCoreData: () => Promise<void>;
  onRefreshRequiredChange: (required: boolean) => void;
  showPoCreateForm: boolean;
  showPoReceiveForm: boolean;
  activeSuppliers: Array<{ id: string; name: string }>;
  activeMaterials: MaterialLookup[];
  purchaseOrders: PurchaseOrder[];
  activeLocations: LocationLookup[];
  initialReceivePoId: string;
  initialReceivePoLineId: string;
  onClosePoCreateForm: () => void;
  onClosePoReceiveForm: () => void;
};

export function WorkbenchPurchaseOrderForms({
  busy,
  isOrgScopedReady,
  canManageCatalog,
  canReceivePurchaseOrders,
  apiRequest,
  onActivity,
  onBusyChange,
  onRefreshCoreData,
  onRefreshRequiredChange,
  showPoCreateForm,
  showPoReceiveForm,
  activeSuppliers,
  activeMaterials,
  purchaseOrders,
  activeLocations,
  initialReceivePoId,
  initialReceivePoLineId,
  onClosePoCreateForm,
  onClosePoReceiveForm,
}: PurchaseOrderFormsProps) {
  const { locale } = useLanguage();
  const t = (key: StaticMessageKey) => message(locale, key);
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poCurrency, setPoCurrency] = useState<PurchaseOrderCurrency>("EUR");
  const [poExpectedAt, setPoExpectedAt] = useState("");
  const receiveDialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showPoReceiveForm) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    receiveDialogRef.current?.querySelector<HTMLElement>("select, input, button")?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [showPoReceiveForm]);
  const [poDateValid, setPoDateValid] = useState(true);
  const [poNotes, setPoNotes] = useState("");
  const [poMaterialId, setPoMaterialId] = useState("");
  const [poQuantityOrdered, setPoQuantityOrdered] = useState(1);
  const [poUnitPrice, setPoUnitPrice] = useState(0);
  const [poDraftLines, setPoDraftLines] = useState<PurchaseOrderDraftLine[]>([]);
  const [receivePoId, setReceivePoId] = useState("");
  const [receivePoLineId, setReceivePoLineId] = useState("");
  const [receiveLocationId, setReceiveLocationId] = useState("");
  const [receiveQuantity, setReceiveQuantity] = useState(1);
  const [createError, setCreateError] = useState("");
  const [receiveError, setReceiveError] = useState("");
  const [createCommitted, setCreateCommitted] = useState(false);
  const [receiveCommitted, setReceiveCommitted] = useState(false);
  const errorText = (error: unknown) => error instanceof Error && error.message ? error.message : t("workbench.po.unexpectedError");

  useEffect(() => {
    if (!showPoCreateForm) {
      setCreateError("");
      setCreateCommitted(false);
      setPoSupplierId("");
      setPoCurrency("EUR");
      setPoExpectedAt("");
      setPoNotes("");
      setPoMaterialId("");
      setPoQuantityOrdered(1);
      setPoUnitPrice(0);
      setPoDraftLines([]);
    }
  }, [showPoCreateForm]);

  useEffect(() => {
    if (!showPoReceiveForm) {
      setReceiveError("");
      setReceiveCommitted(false);
      setReceivePoId("");
      setReceivePoLineId("");
      setReceiveLocationId("");
      setReceiveQuantity(1);
    }
  }, [showPoReceiveForm]);

  useEffect(() => {
    if (!showPoReceiveForm) {
      return;
    }

    setReceivePoId(initialReceivePoId);
    setReceivePoLineId(initialReceivePoLineId);
  }, [initialReceivePoId, initialReceivePoLineId, showPoReceiveForm]);

  const selectedPurchaseOrder = useMemo(() => purchaseOrders.find((po) => po.id === receivePoId) ?? null, [purchaseOrders, receivePoId]);
  const receivableOrders = purchaseOrders.filter((po) =>
    (po.status === "sent" || po.status === "partial") && po.lines.some((line) => Number(line.quantity_ordered) > Number(line.quantity_received))
  );
  const receivableLines = useMemo(() =>
    selectedPurchaseOrder && (selectedPurchaseOrder.status === "sent" || selectedPurchaseOrder.status === "partial")
      ? selectedPurchaseOrder.lines.filter((line) => Number(line.quantity_ordered) > Number(line.quantity_received))
      : [], [selectedPurchaseOrder]);
  useEffect(() => {
    setReceivePoLineId((current) => receivableLines.some((line) => line.id === current) ? current : receivableLines[0]?.id ?? "");
  }, [receivableLines]);
  const selectedReceiveLine = useMemo(
    () => receivableLines.find((line) => line.id === receivePoLineId) ?? null,
    [receivePoLineId, receivableLines]
  );
  // Inventory quantities are stored to three decimal places.
  const remainingQuantity = selectedReceiveLine ? Math.max(0, Math.round((Number(selectedReceiveLine.quantity_ordered) - Number(selectedReceiveLine.quantity_received)) * 1000) / 1000) : 0;
  const canSubmitReceipt = Boolean(selectedReceiveLine && receiveLocationId && Number.isFinite(receiveQuantity) && receiveQuantity > 0 && receiveQuantity <= remainingQuantity);
  useEffect(() => {
    setReceiveQuantity(remainingQuantity > 0 ? Math.min(1, remainingQuantity) : 0);
  }, [receivePoId, receivePoLineId, remainingQuantity]);
  const selectedReceiveMaterial = useMemo(
    () => (selectedReceiveLine ? activeMaterials.find((item) => item.id === selectedReceiveLine.material_id) ?? null : null),
    [activeMaterials, selectedReceiveLine]
  );
  const poDraftSummary = useMemo(() => {
    const lineCount = poDraftLines.length;
    const totalAmount = poDraftLines.reduce((sum, line) => sum + Number(line.quantity_ordered || 0) * Number(line.unit_price || 0), 0);
    return {
      lineCount,
      totalAmount,
      currency: poCurrency
    };
  }, [poCurrency, poDraftLines]);

  function handleAddPoDraftLine() {
    if (!poMaterialId || poQuantityOrdered <= 0) {
      return;
    }

    setPoDraftLines((current) => [
      ...current,
      {
        id: `${poMaterialId}-${Date.now()}`,
        material_id: poMaterialId,
        quantity_ordered: Number(poQuantityOrdered),
        unit_price: poUnitPrice > 0 ? Number(poUnitPrice) : null
      }
    ]);
    setPoMaterialId("");
    setPoQuantityOrdered(1);
    setPoUnitPrice(0);
  }

  function handleRemovePoDraftLine(lineId: string) {
    setPoDraftLines((current) => current.filter((line) => line.id !== lineId));
  }

  function closeCreateForm() {
    setCreateError("");
    setCreateCommitted(false);
    setPoSupplierId("");
    setPoCurrency("EUR");
    setPoExpectedAt("");
    setPoNotes("");
    setPoMaterialId("");
    setPoQuantityOrdered(1);
    setPoUnitPrice(0);
    setPoDraftLines([]);
    onClosePoCreateForm();
  }

  function closeReceiveForm() {
    setReceiveError("");
    setReceiveCommitted(false);
    setReceivePoId("");
    setReceivePoLineId("");
    setReceiveLocationId("");
    setReceiveQuantity(1);
    onClosePoReceiveForm();
  }

  async function refreshCommittedForm(close: () => void, setError: (value: string) => void) {
    onBusyChange(true);
    setError("");
    try {
      await onRefreshCoreData();
      onRefreshRequiredChange(false);
      close();
    } catch {
      setError(t("workbench.po.refreshFailed"));
      onActivity(t("workbench.po.refreshFailed"));
    } finally {
      onBusyChange(false);
    }
  }

  async function handleCreatePurchaseOrder() {
    if (!poDateValid) return;
    if (createCommitted) return false;
    setCreateError("");
    try {
      onBusyChange(true);
      const lines =
        poDraftLines.length > 0
          ? poDraftLines.map((line) => ({
              material_id: line.material_id,
              quantity_ordered: Number(line.quantity_ordered),
              unit_price: line.unit_price ?? undefined
            }))
          : poMaterialId && poQuantityOrdered > 0
            ? [
                {
                  material_id: poMaterialId,
                  quantity_ordered: Number(poQuantityOrdered),
                  unit_price: poUnitPrice > 0 ? Number(poUnitPrice) : undefined
                }
              ]
            : [];

      if (!poSupplierId || lines.length === 0) {
        setCreateError(t("workbench.po.activityCreateValidation"));
        onActivity(t("workbench.po.activityCreateValidation"));
        return false;
      }

      await apiRequest("/api/purchase-orders", {
        method: "POST",
        body: {
          supplier_id: poSupplierId,
          currency: poCurrency,
          expected_at: poExpectedAt || undefined,
          notes: poNotes.trim() || undefined,
          lines
        }
      });
      onActivity(t("workbench.po.activityCreated"));
      setCreateCommitted(true);
      onRefreshRequiredChange(true);
      await refreshCommittedForm(closeCreateForm, setCreateError);
      return true;
    } catch (error) {
      setCreateError(errorText(error));
      onActivity(message(locale, "workbench.po.activityCreateFailed", { reason: errorText(error) }));
      return false;
    } finally {
      onBusyChange(false);
    }
  }

  async function handleReceivePurchaseOrder() {
    if (receiveCommitted || !canSubmitReceipt) return false;
    setReceiveError("");
    try {
      onBusyChange(true);
      await apiRequest(`/api/purchase-orders/${receivePoId}/receive`, {
        method: "POST",
        body: {
          receipts: [
            {
              po_line_id: receivePoLineId,
              location_id: receiveLocationId,
              quantity_received: Number(receiveQuantity)
            }
          ]
        }
      });
      onActivity(t("workbench.po.activityReceived"));
      setReceiveCommitted(true);
      onRefreshRequiredChange(true);
      await refreshCommittedForm(closeReceiveForm, setReceiveError);
      return true;
    } catch (error) {
      setReceiveError(errorText(error));
      onActivity(message(locale, "workbench.po.activityReceiveFailed", { reason: errorText(error) }));
      return false;
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <>
      {showPoCreateForm && canManageCatalog ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t("workbench.po.createDialogAria")} aria-describedby={createError ? "po-create-error" : undefined}>
          <div className={`modal-card ${poStyles.modalCard}`}>
            <div className={`title-row ${poStyles.modalHead}`}>
              <h4>{t("workbench.po.createTitle")}</h4>
            </div>
            <div className={poStyles.modalBody}>
              <section className={poStyles.modalSection}>
                <h5>{t("workbench.po.basicInfo")}</h5>
                <div className="grid grid-2">
                  <label className="field">
                    <span>{t("workbench.po.supplier")}</span>
                    <select value={poSupplierId} onChange={(event) => setPoSupplierId(event.target.value)}>
                      <option value="">{t("workbench.po.selectSupplier")}</option>
                      {activeSuppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.currency")}</span>
                    <select value={poCurrency} onChange={(event) => setPoCurrency(event.target.value as PurchaseOrderCurrency)}>
                      <option value="EUR">{t("workbench.po.euro")}</option>
                      <option value="USD">{t("workbench.po.usDollar")}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.expectedDate")}</span>
                    <DateInput locale={locale} aria-label={t("workbench.po.expectedDate")} value={poExpectedAt} onValueChange={(value) => setPoExpectedAt(value)} onValidityChange={setPoDateValid} />
                  </label>
                  <label className={`field ${poStyles.modalSpan2}`}>
                    <span>{t("workbench.po.notes")}</span>
                    <textarea rows={3} value={poNotes} onChange={(event) => setPoNotes(event.target.value)} placeholder={t("workbench.po.instructions")} />
                  </label>
                </div>
              </section>

              <section className={poStyles.modalSection}>
                <h5>{t("workbench.po.addItems")}</h5>
                <div className={poStyles.itemGrid}>
                  <label className="field">
                    <span>{t("workbench.po.material")}</span>
                    <select value={poMaterialId} onChange={(event) => setPoMaterialId(event.target.value)}>
                      <option value="">{t("workbench.po.selectMaterial")}</option>
                      {activeMaterials.map((material) => (
                        <option key={material.id} value={material.id}>
                          {material.sku} - {material.name} ({material.uom})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.quantity")}</span>
                    <NumberInput aria-label={t("workbench.po.quantity")} min={0.001} value={poQuantityOrdered} onValueChange={(value) => setPoQuantityOrdered(Number(value))} />
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.unitPriceWithCurrency")} ({currencySymbol(poCurrency)})</span>
                    <NumberInput aria-label={`${t("workbench.po.unitPriceWithCurrency")} (${currencySymbol(poCurrency)})`} min={0} value={poUnitPrice} onValueChange={(value) => setPoUnitPrice(Number(value))} />
                  </label>
                  <div className={`actions ${poStyles.itemAction}`}>
                    <button type="button" disabled={busy || !poMaterialId || poQuantityOrdered <= 0} onClick={handleAddPoDraftLine}>
                      {t("workbench.po.addItem")}
                    </button>
                  </div>
                </div>

                {poDraftLines.length > 0 ? (
                  <div className={poStyles.draftLinesWrap}>
                    <table className={poStyles.linesTable}>
                      <thead>
                        <tr>
                          <th>{t("workbench.po.material")}</th>
                          <th>{t("workbench.po.uom")}</th>
                          <th>{t("workbench.po.quantity")}</th>
                          <th>{t("workbench.po.unitPrice")}</th>
                          <th>{t("workbench.snapshot.totalValue")}</th>
                          <th>{t("workbench.po.action")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {poDraftLines.map((line) => {
                          const material = activeMaterials.find((item) => item.id === line.material_id);
                          const lineTotal = Number(line.quantity_ordered || 0) * Number(line.unit_price || 0);
                          return (
                            <tr key={line.id}>
                              <td>{material ? `${material.sku} - ${material.name}` : t("workbench.po.unknownMaterial")}</td>
                              <td>{material?.uom ?? "-"}</td>
                              <td>{line.quantity_ordered}</td>
                              <td>{formatCurrencyAmount(Number(line.unit_price || 0), poCurrency)}</td>
                              <td>{formatCurrencyAmount(lineTotal, poCurrency)}</td>
                              <td>
                                <button type="button" className={`ghost-btn ${poStyles.lineRemove}`} onClick={() => handleRemovePoDraftLine(line.id)}>
                                  {t("workbench.po.remove")}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className={poStyles.lineEmpty}>{t("workbench.po.noItems")}</p>
                )}

                <p className={poStyles.draftSummary}>
                  {message(locale, "workbench.po.draftSummary", {
                    count: String(poDraftSummary.lineCount),
                    item: poDraftSummary.lineCount === 1 ? t("workbench.po.material") : t("workbench.po.materials"),
                    total: formatCurrencyAmount(poDraftSummary.totalAmount, poCurrency)
                  })}
                </p>
              </section>
            </div>
            <div className={`actions ${poStyles.modalFooter}`}>
              {createError ? <p id="po-create-error" role="alert" className={poStyles.formError}>{createError}</p> : null}
              {createCommitted ? <button type="button" disabled={busy} onClick={() => void refreshCommittedForm(closeCreateForm, setCreateError)}>{t("workbench.po.refreshData")}</button> : null}
              <button
                type="button"
                disabled={busy || createCommitted || !isOrgScopedReady || !poSupplierId || poDraftLines.length === 0 || !poDateValid}
                onClick={() => void handleCreatePurchaseOrder()}
              >
                {t("workbench.po.createTitle")}
              </button>
              <button type="button" className="ghost-btn" disabled={busy} onClick={closeCreateForm}>
                {t(createCommitted ? "common.close" : "workbench.po.cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showPoReceiveForm && canReceivePurchaseOrders ? (
        <div ref={receiveDialogRef} className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t("workbench.po.receiveDialogAria")} aria-describedby={receiveError ? "po-receive-error" : undefined}>
          <div className={`modal-card ${poStyles.modalCard}`}>
            <div className={`title-row ${poStyles.modalHead}`}>
              <h4>{t("workbench.po.receiveTitle")}</h4>
            </div>
            <div className={poStyles.modalBody}>
              <section className={poStyles.modalSection}>
                <h5>{t("workbench.po.receiptDetails")}</h5>
                <div className="grid grid-2">
                  <label className="field">
                    <span>{t("workbench.po.purchaseOrder")}</span>
                    <select value={receivePoId} onChange={(event) => { setReceivePoId(event.target.value); setReceivePoLineId(""); }}>
                      <option value="">{t("workbench.po.selectPurchaseOrder")}</option>
                      {receivableOrders
                        .map((po) => (
                          <option key={po.id} value={po.id}>
                            {po.po_number} - {po.supplier?.name ?? t("workbench.po.unknown")} ({po.status})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.lineLabel")}</span>
                    <select value={receivePoLineId} onChange={(event) => setReceivePoLineId(event.target.value)}>
                      <option value="">{t("workbench.po.selectLine")}</option>
                      {receivableLines.map((line) => {
                        const material = activeMaterials.find((item) => item.id === line.material_id);
                        return (
                          <option key={line.id} value={line.id}>
                            {message(locale, "workbench.po.receiptLineOption", {
                              material: material ? `${material.sku} - ${material.name} (${material.uom})` : t("workbench.po.material"),
                              ordered: String(line.quantity_ordered),
                              received: String(line.quantity_received)
                            })}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.movement.location")}</span>
                    <select value={receiveLocationId} onChange={(event) => setReceiveLocationId(event.target.value)}>
                      <option value="">{t("workbench.po.selectLocation")}</option>
                      {(activeLocations ?? []).map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.code ? `${location.code} - ` : ""}
                          {location.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("workbench.po.quantityReceived")}</span>
                    <NumberInput aria-label={t("workbench.po.quantityReceived")} min={0.001} max={remainingQuantity} value={receiveQuantity} onValueChange={(value) => setReceiveQuantity(Number(value))} aria-describedby="receipt-quantity-help" />
                    <small id="receipt-quantity-help">{message(locale, "workbench.po.remainingQuantity", { quantity: String(remainingQuantity), unit: selectedReceiveMaterial?.uom ?? "" })}</small>
                  </label>
                </div>
              </section>

              <section className={poStyles.modalSection}>
                <h5>{t("workbench.po.selectedLine")}</h5>
                {selectedReceiveLine ? (
                  <div className={poStyles.receiveSummary}>
                    <div>
                      <p className={poStyles.metaLabel}>{t("workbench.po.material")}</p>
                      <p className={poStyles.metaValue}>
                        {selectedReceiveMaterial ? `${selectedReceiveMaterial.sku} - ${selectedReceiveMaterial.name}` : selectedReceiveLine.material_id}
                      </p>
                    </div>
                    <div>
                      <p className={poStyles.metaLabel}>{t("workbench.po.ordered")}</p>
                      <p className={poStyles.metaValue}>{selectedReceiveLine.quantity_ordered}</p>
                    </div>
                    <div>
                      <p className={poStyles.metaLabel}>{t("workbench.po.alreadyReceived")}</p>
                      <p className={poStyles.metaValue}>{selectedReceiveLine.quantity_received}</p>
                    </div>
                    <div>
                      <p className={poStyles.metaLabel}>{t("workbench.po.remaining")}</p>
                      <p className={poStyles.metaValue}>
                        {remainingQuantity}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className={poStyles.lineEmpty}>{t("workbench.po.selectLineHelp")}</p>
                )}
              </section>
            </div>
            <div className={`actions ${poStyles.modalFooter}`}>
              {receiveError ? <p id="po-receive-error" role="alert" className={poStyles.formError}>{receiveError}</p> : null}
              {receiveCommitted ? <button type="button" disabled={busy} onClick={() => void refreshCommittedForm(closeReceiveForm, setReceiveError)}>{t("workbench.po.refreshData")}</button> : null}
              <button
                type="button"
                disabled={busy || receiveCommitted || !isOrgScopedReady || !canSubmitReceipt}
                onClick={() => void handleReceivePurchaseOrder()}
              >
                {t("workbench.po.receive")}
              </button>
              <button type="button" className="ghost-btn" disabled={busy} onClick={closeReceiveForm}>
                {t(receiveCommitted ? "common.close" : "workbench.po.cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
