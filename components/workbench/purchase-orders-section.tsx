"use client";

import { AccessibilityDialog } from "@/components/accessibility-dialog";
import { useListReady } from "./list-read-boundary";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { useLanguage } from "@/components/language-provider";
import { message, type StaticMessageKey } from "@/lib/i18n";
import { formatDateLabel } from "@/lib/ui/formatters";
import { purchaseOrderLineProgress, isPurchaseOrderOverdue, purchaseOrderTableSummary, formatCurrencyAmount, type PurchaseOrderCurrency, type PurchaseOrderOverview, type PurchaseOrderTableSummary } from "@/lib/ui/parity-models";
import { type SortState } from "@/lib/ui/table-tools";
import styles from "./purchase-orders-section.module.css";
import poStyles from "./purchase-order-shared.module.css";

type WorkbenchPurchaseOrderLine = {
  id: string;
  material_id: string;
  quantity_ordered: number;
  quantity_received: number;
  unit_price: number | null;
};

type WorkbenchPurchaseOrder = {
  id: string;
  po_number: string;
  status: "draft" | "sent" | "partial" | "received" | "cancelled";
  currency: PurchaseOrderCurrency;
  expected_at?: string | null;
  notes?: string | null;
  sent_at?: string | null;
  received_at?: string | null;
  created_at?: string;
  supplier: { id: string; name: string } | null;
  lines: WorkbenchPurchaseOrderLine[];
};

type WorkbenchPurchaseOrderTableRow = {
  po: WorkbenchPurchaseOrder;
  summary: PurchaseOrderTableSummary;
};

type WorkbenchMaterialLookup = {
  id: string;
  sku: string;
  name: string;
  uom: string;
};

type WorkbenchSortableHeaderProps = {
  tableId: "purchase-orders";
  sortKey: string;
  label: string;
  sortAriaLabel: string;
  sortState: SortState | undefined;
  onSort: (tableId: "purchase-orders", key: string) => void;
};

function SortableHeader({ tableId, sortKey, label, sortAriaLabel, sortState, onSort }: WorkbenchSortableHeaderProps) {
  const isActive = sortState?.key === sortKey;
  const direction = isActive ? sortState?.direction : "desc";
  const ariaSort = isActive ? (direction === "asc" ? "ascending" : "descending") : "none";

  return (
    <th aria-sort={ariaSort}>
      <button
        type="button"
        className={`table-sort-btn ${isActive ? "table-sort-active" : ""}`}
        aria-label={sortAriaLabel}
        aria-pressed={isActive}
        onClick={() => onSort(tableId, sortKey)}
      >
        <span className="table-static-head">{label}</span>
        {isActive ? <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span> : null}
      </button>
    </th>
  );
}

function SearchFieldIcon() {
  return (
    <span className="field-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
        <path d="M10 4a6 6 0 1 0 3.87 10.63l4.75 4.75 1.41-1.41-4.75-4.75A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" />
      </svg>
    </span>
  );
}

type PurchaseOrderFilterStatus = "all" | WorkbenchPurchaseOrder["status"];

type WorkbenchPurchaseOrdersSectionProps = {
  busy: boolean;
  canManageCatalog: boolean;
  canReceivePurchaseOrders: boolean;
  canExportCsv: boolean;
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
  refreshRequired: boolean;
  formOpen: boolean;
  onRefreshRequiredChange: (required: boolean) => void;
  poTotal: number;
  poPage: number;
  poTotalPages: number;
  poOverview: PurchaseOrderOverview;
  poFilterQuery: string;
  poFilterStatus: PurchaseOrderFilterStatus;
  poFilterSupplierId: string;
  suppliers: Array<{ id: string; name: string }>;
  purchaseOrderTableRows: WorkbenchPurchaseOrderTableRow[];
  selectedPoDetails: WorkbenchPurchaseOrder | null;
  pendingCancelPo: WorkbenchPurchaseOrder | null;
  materials: WorkbenchMaterialLookup[];
  tableSortState: SortState | undefined;
  onOpenCreatePurchaseOrderForm: () => void;
  onOpenReceivePurchaseOrderForm: () => void;
  onPrepareReceivePurchaseOrder: (poId: string, lineId: string) => void;
  onSelectedPoDetailsIdChange: Dispatch<SetStateAction<string | null>>;
  onPendingCancelPoChange: Dispatch<SetStateAction<WorkbenchPurchaseOrder | null>>;
  onPoFilterQueryChange: (value: string) => void;
  onPoFilterStatusChange: (value: PurchaseOrderFilterStatus) => void;
  onPoFilterSupplierIdChange: (value: string) => void;
  onPoPageChange: Dispatch<SetStateAction<number>>;
  onExportCsv: () => void;
  onSort: (tableId: "purchase-orders", key: string) => void;
};

function formatPoStatusDetail(po: WorkbenchPurchaseOrder, locale: "en" | "fr") {
  if (po.received_at) {
    return message(locale, "workbench.po.receivedOn", { date: formatDateLabel(po.received_at) });
  }
  if (po.sent_at) {
    return message(locale, "workbench.po.sentOn", { date: formatDateLabel(po.sent_at) });
  }
  if (po.status === "sent") {
    return message(locale, "workbench.po.sent");
  }
  if (po.status === "partial") {
    return message(locale, "workbench.po.receivingStarted");
  }
  if (po.status === "received") {
    return message(locale, "workbench.po.received");
  }
  if (po.status === "cancelled") {
    return message(locale, "workbench.po.cancelled");
  }
  return message(locale, "workbench.po.notSent");
}

export function WorkbenchPurchaseOrdersSection({
  busy,
  canManageCatalog,
  canReceivePurchaseOrders,
  canExportCsv,
  apiRequest,
  onActivity,
  onBusyChange,
  onRefreshCoreData,
  refreshRequired,
  formOpen,
  onRefreshRequiredChange,
  poTotal,
  poPage,
  poTotalPages,
  poOverview,
  poFilterQuery,
  poFilterStatus,
  poFilterSupplierId,
  suppliers,
  purchaseOrderTableRows,
  selectedPoDetails,
  pendingCancelPo,
  materials,
  tableSortState,
  onOpenCreatePurchaseOrderForm,
  onOpenReceivePurchaseOrderForm,
  onPrepareReceivePurchaseOrder,
  onSelectedPoDetailsIdChange,
  onPendingCancelPoChange,
  onPoFilterQueryChange,
  onPoFilterStatusChange,
  onPoFilterSupplierIdChange,
  onPoPageChange,
  onExportCsv,
  onSort
}: WorkbenchPurchaseOrdersSectionProps) {
  const listReady = useListReady();
  const { locale } = useLanguage();
  const t = (key: StaticMessageKey) => message(locale, key);
  const [statusError, setStatusError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [committedStatus, setCommittedStatus] = useState<{ id: string; cancel: boolean } | null>(null);
  const mutationsBlocked = !!committedStatus || refreshRequired;
  const errorText = (error: unknown) => error instanceof Error && error.message ? error.message : t("workbench.po.unexpectedError");
  useEffect(() => { setCancelError(""); }, [pendingCancelPo?.id]);

  function closeCancel() {
    if (committedStatus) setStatusError(t("workbench.po.refreshFailed"));
    setCancelError("");
    onPendingCancelPoChange(null);
  }

  async function refreshCommittedStatus(operation: { id: string; cancel: boolean } | null) {
    onBusyChange(true);
    try {
      await onRefreshCoreData();
      if (operation?.cancel) {
        onPendingCancelPoChange(null);
        onSelectedPoDetailsIdChange(current => current === operation.id ? null : current);
      }
      setCommittedStatus(null);
      onRefreshRequiredChange(false);
      setStatusError("");
      setCancelError("");
    } catch {
      const warning = t("workbench.po.refreshFailed");
      if (operation?.cancel && pendingCancelPo) setCancelError(warning);
      else setStatusError(warning);
      onActivity(warning);
    } finally {
      onBusyChange(false);
    }
  }
  const sortAriaLabel = (label: string, sortKey: string) => {
    const active = tableSortState?.key === sortKey;
    const direction = tableSortState?.direction === "asc" ? "ascending" : "descending";
    return message(locale, "workbench.table.sortBy", { label, state: active ? `, ${direction}` : "" });
  };
  async function handleMarkPurchaseOrderSent(poId: string, poNumber: string) {
    if (mutationsBlocked) return false;
    setStatusError("");
    try {
      onBusyChange(true);
      await apiRequest(`/api/purchase-orders/${poId}/status`, {
        method: "PATCH",
        body: {
          status: "sent"
        }
      });
      onActivity(message(locale, "workbench.po.activitySent", { number: poNumber }));
      const operation = { id: poId, cancel: false };
      setCommittedStatus(operation);
      await refreshCommittedStatus(operation);
      return true;
    } catch (error) {
      setStatusError(errorText(error));
      onActivity(message(locale, "workbench.po.activitySentFailed", { reason: errorText(error) }));
      return false;
    } finally {
      onBusyChange(false);
    }
  }

  async function handleConfirmCancelPurchaseOrder(purchaseOrder: WorkbenchPurchaseOrder) {
    if (mutationsBlocked) return false;
    setCancelError("");
    setStatusError("");
    try {
      onBusyChange(true);
      await apiRequest(`/api/purchase-orders/${purchaseOrder.id}/status`, {
        method: "PATCH",
        body: {
          status: "cancelled"
        }
      });
      onActivity(message(locale, "workbench.po.activityCancelled", { number: purchaseOrder.po_number }));
      const operation = { id: purchaseOrder.id, cancel: true };
      setCommittedStatus(operation);
      await refreshCommittedStatus(operation);
      return true;
    } catch (error) {
      setCancelError(errorText(error));
      onActivity(message(locale, "workbench.po.activityCancelledFailed", { reason: errorText(error) }));
      return false;
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <>
      <section className="card">
        <div className="title-row">
          <div>
            <h3>{t("workbench.po.statusTitle")}</h3>
          </div>
        </div>
        <p className="subtle-line">{t("workbench.po.summaryScope")}</p>
        <div className={`kpi-grid ${styles.kpiGrid}`}>
          <div className="kpi-card">
            <div className="kpi-top">
              <p>{t("workbench.po.total")}</p>
              <span className="kpi-dot kpi-blue" aria-hidden="true">
                PO
              </span>
            </div>
            <strong>{poTotal}</strong>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <p>{t("workbench.po.open")}</p>
              <span className="kpi-dot kpi-amber" aria-hidden="true">
                OP
              </span>
            </div>
            <strong>{poOverview.openOrders}</strong>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <p>{t("workbench.po.received")}</p>
              <span className="kpi-dot kpi-green" aria-hidden="true">
                RC
              </span>
            </div>
            <strong>{poOverview.receivedOrders}</strong>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <p>{t("workbench.snapshot.totalValue")}</p>
              <span className="kpi-dot kpi-green" aria-hidden="true">
                TV
              </span>
            </div>
            <strong className={styles.currencyTotals}>{Object.entries(poOverview.totalValueByCurrency).filter(([, amount]) => amount > 0).map(([currency, amount]) => <span key={currency}>{formatCurrencyAmount(amount, currency as PurchaseOrderCurrency)}</span>)}{!Object.values(poOverview.totalValueByCurrency).some(amount => amount > 0) ? <span>{formatCurrencyAmount(0, "EUR")}</span> : null}</strong>
          </div>
        </div>
      </section>

      <section className="card">
        <div className={styles.toolbar}>
          <div className="search-input-wrap">
            <SearchFieldIcon />
            <input
              value={poFilterQuery}
              onChange={(event) => {
                onPoFilterQueryChange(event.target.value);
              }}
              placeholder={t("workbench.po.search")}
            />
          </div>
          <label className="field">
            <select
              aria-label={t("workbench.location.status")}
              value={poFilterStatus}
              onChange={(event) => {
                onPoFilterStatusChange(event.target.value as PurchaseOrderFilterStatus);
              }}
            >
              <option value="all">{t("workbench.po.allStatuses")}</option>
              <option value="draft">{t("workbench.po.draft")}</option>
              <option value="sent">{t("workbench.po.sent")}</option>
              <option value="partial">{t("workbench.po.partial")}</option>
              <option value="received">{t("workbench.po.received")}</option>
              <option value="cancelled">{t("workbench.po.cancelled")}</option>
            </select>
          </label>
          <label className="field">
            <select
              aria-label={t("workbench.po.supplier")}
              value={poFilterSupplierId}
              onChange={(event) => {
                onPoFilterSupplierIdChange(event.target.value);
              }}
            >
              <option value="all">{t("workbench.po.allSuppliers")}</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>
          {poFilterQuery || poFilterStatus !== "all" || poFilterSupplierId !== "all" ? <button type="button" className="ghost-btn" onClick={() => { onPoFilterQueryChange(""); onPoFilterStatusChange("all"); onPoFilterSupplierIdChange("all"); onPoPageChange(1); }}>{t("workbench.table.resetFilters")}</button> : null}
        </div>
      </section>

      <section className="card">
        <div className="title-row">
          <h3>{t("workbench.po.all")}</h3>
          <div className={`actions table-head-actions ${styles.tableActions}`}>
            {canReceivePurchaseOrders ? (
              <button type="button" className="ghost-btn" disabled={busy || mutationsBlocked} onClick={onOpenReceivePurchaseOrderForm}>
                {t("workbench.po.receiveOrder")}
              </button>
            ) : null}
            {canManageCatalog ? (
              <button type="button" disabled={busy || mutationsBlocked} onClick={onOpenCreatePurchaseOrderForm}>
                {t("workbench.po.create")}
              </button>
            ) : null}
            {canExportCsv ? (
              <button type="button" className="ghost-btn export-csv-btn" disabled={!listReady || purchaseOrderTableRows.length === 0} onClick={onExportCsv}>
                {t("workbench.location.exportCsv")}
              </button>
            ) : null}
          </div>
        </div>
        {(statusError || refreshRequired) && !pendingCancelPo && !selectedPoDetails && !formOpen ? (
          <div>
            <p role="alert" className={poStyles.formError}>{statusError || t("workbench.po.refreshFailed")}</p>
            {mutationsBlocked ? <button type="button" disabled={busy} onClick={() => void refreshCommittedStatus(committedStatus)}>{t("workbench.po.refreshData")}</button> : null}
          </div>
        ) : null}
        {purchaseOrderTableRows.length === 0 ? (listReady ? (
          <div className={styles.empty}>
            <p>{t("workbench.po.empty")}</p>
          </div>
        ) : null) : (
          <div className="table-wrap">
            <table className={`compact-table ${styles.table}`}>
              <thead>
                <tr>
                  <SortableHeader tableId="purchase-orders" sortKey="poNumber" label={t("workbench.po.number")} sortAriaLabel={sortAriaLabel(t("workbench.po.number"), "poNumber")} sortState={tableSortState} onSort={onSort} />
                  <SortableHeader tableId="purchase-orders" sortKey="supplier" label={t("workbench.po.supplier")} sortAriaLabel={sortAriaLabel(t("workbench.po.supplier"), "supplier")} sortState={tableSortState} onSort={onSort} />
                  <SortableHeader tableId="purchase-orders" sortKey="status" label={t("workbench.location.status")} sortAriaLabel={sortAriaLabel(t("workbench.location.status"), "status")} sortState={tableSortState} onSort={onSort} />
                  <SortableHeader tableId="purchase-orders" sortKey="progress" label={t("workbench.po.lineProgress")} sortAriaLabel={sortAriaLabel(t("workbench.po.lineProgress"), "progress")} sortState={tableSortState} onSort={onSort} />
                  <SortableHeader tableId="purchase-orders" sortKey="total" label={t("workbench.snapshot.totalValue")} sortAriaLabel={sortAriaLabel(t("workbench.snapshot.totalValue"), "total")} sortState={tableSortState} onSort={onSort} />
                  <SortableHeader tableId="purchase-orders" sortKey="expected" label={t("workbench.po.expected")} sortAriaLabel={sortAriaLabel(t("workbench.po.expected"), "expected")} sortState={tableSortState} onSort={onSort} />
                  <th>
                    <span className="table-static-head">{t("workbench.po.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {purchaseOrderTableRows.map(({ po, summary }) => {
                  const progress = purchaseOrderLineProgress(po);
                  const canReceive = canReceivePurchaseOrders && (po.status === "sent" || po.status === "partial");
                  const canMarkSent = canManageCatalog && po.status === "draft";
                  const canCancel = canManageCatalog && (po.status === "draft" || po.status === "sent" || po.status === "partial");
                  return (
                    <tr key={po.id} className={styles.row} title={t("workbench.po.doubleClickDetails")} onDoubleClick={() => onSelectedPoDetailsIdChange(po.id)}>
                      <td>
                        <button type="button" className={styles.orderLink} aria-label={message(locale, "workbench.po.openDetails", { number: po.po_number })} onClick={() => onSelectedPoDetailsIdChange(po.id)}>{po.po_number}</button>
                        <div className={styles.cellSubtle}>{message(locale, "workbench.po.createdOn", { date: formatDateLabel(po.created_at) })}</div>
                      </td>
                      <td>
                        <div className={styles.cellMain}>{summary.supplierLabel}</div>
                        <div className={styles.cellSubtle}>{summary.linePreview}</div>
                      </td>
                      <td>
                        <span className={`status-pill status-${po.status}`}>{po.status.toUpperCase()}</span>
                        <div className={styles.cellSubtle}>{formatPoStatusDetail(po, locale)}</div>
                      </td>
                      <td>
                        <div className={styles.cellMain}>{message(locale, "workbench.po.completedLines", { complete: String(progress.completedLines), total: String(progress.totalLines) })}</div>
                        {progress.partialLines > 0 ? <div className={styles.cellSubtle}>{message(locale, "workbench.po.partialLines", { count: String(progress.partialLines) })}</div> : null}
                        <div className="progress-track" role="progressbar" aria-label={message(locale, "workbench.po.progressAria", { number: po.po_number })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage}>
                          <span className="progress-fill" style={{ width: `${progress.percentage}%` }} />
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellMain}>{formatCurrencyAmount(summary.totalAmount, summary.currency)}</div>
                      </td>
                      <td>
                        <div className={styles.cellMain}>{formatDateLabel(po.expected_at)}</div>
                        {isPurchaseOrderOverdue(po) ? <span className={styles.overdue}>{t("workbench.po.overdue")}</span> : null}
                        <div className={styles.cellSubtle}>{po.expected_at ? t("workbench.po.expectedArrival") : t("workbench.po.noExpectedDate")}</div>
                      </td>
                      <td onDoubleClick={(event) => event.stopPropagation()}>
                        <div className={`row-actions ${styles.rowActions}`}>
                          {canMarkSent ? (
                            <button
                              type="button"
                              disabled={busy || mutationsBlocked}
                              className={`ghost-btn ${styles.receiveButton}`}
                              onClick={() => {
                                void handleMarkPurchaseOrderSent(po.id, po.po_number);
                              }}
                            >
                              {t("workbench.po.markSent")}
                            </button>
                          ) : null}
                          {canReceive ? (
                            <button
                              type="button"
                              disabled={busy || mutationsBlocked || summary.lineCount === 0}
                              className={`ghost-btn ${styles.receiveButton}`}
                              onClick={() => {
                                onPrepareReceivePurchaseOrder(po.id, po.lines.find((line) => Number(line.quantity_ordered) > Number(line.quantity_received))?.id ?? "");
                              }}
                            >
                              {t("workbench.po.receive")}
                            </button>
                          ) : null}
                          {canCancel ? (
                            <button
                              type="button"
                              disabled={busy || mutationsBlocked}
                              className={`ghost-btn danger-btn ${styles.receiveButton}`}
                              onClick={() => onPendingCancelPoChange(po)}
                            >
                              {t("workbench.po.cancel")}
                            </button>
                          ) : null}
                          {!canCancel && !canReceive ? <span className={styles.cellSubtle}>{t("workbench.po.noActions")}</span> : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {poTotalPages > 1 ? <div className="actions">
          <button type="button" disabled={busy || poPage <= 1} onClick={() => onPoPageChange((prev) => Math.max(1, prev - 1))}>
            {t("workbench.po.previous")}
          </button>
          <button type="button" disabled={busy || poPage >= poTotalPages} onClick={() => onPoPageChange((prev) => Math.min(poTotalPages, prev + 1))}>
            {t("workbench.po.next")}
          </button>
          <p className="subtle-line">{message(locale, "workbench.po.page", { page: String(poPage), total: String(poTotalPages) })}</p>
        </div> : null}
      </section>

      {selectedPoDetails ? (
        <AccessibilityDialog title={message(locale, "workbench.po.detailsAria", { number: selectedPoDetails.po_number })} onClose={() => onSelectedPoDetailsIdChange(null)} closeLabel={t("common.close")} closeAriaLabel={t("common.close")} cardClassName={styles.detailsCard}>

          <p className={poStyles.modalSubtitle}>{selectedPoDetails.supplier?.name ?? t("workbench.po.unknownSupplier")} · {formatPoStatusDetail(selectedPoDetails, locale)}</p>
          <p className={styles.detailTotal}>{t("workbench.snapshot.totalValue")}: {formatCurrencyAmount(purchaseOrderTableSummary(selectedPoDetails, new Map()).totalAmount, selectedPoDetails.currency)}</p>
          {selectedPoDetails.notes ? <p className={styles.notes}>{selectedPoDetails.notes}</p> : null}
            <div className={poStyles.modalBody}>
              <section className={poStyles.modalSection}>
                <div className={poStyles.detailSummary}>
                  <div>
                    <p className={poStyles.metaLabel}>{t("workbench.location.status")}</p>
                    <p className={poStyles.metaValue}>
                      <span className={`status-pill status-${selectedPoDetails.status}`}>{selectedPoDetails.status.toUpperCase()}</span>
                    </p>
                  </div>
                  <div>
                    <p className={poStyles.metaLabel}>{t("workbench.po.created")}</p>
                    <p className={poStyles.metaValue}>{formatDateLabel(selectedPoDetails.created_at)}</p>
                  </div>
                  <div>
                    <p className={poStyles.metaLabel}>{t("workbench.po.sent")}</p>
                    <p className={poStyles.metaValue}>{formatDateLabel(selectedPoDetails.sent_at)}</p>
                  </div>
                  <div>
                    <p className={poStyles.metaLabel}>{t("workbench.po.expected")}</p>
                    <p className={poStyles.metaValue}>{formatDateLabel(selectedPoDetails.expected_at)}</p>
                  </div>
                </div>
              </section>

              <section className={poStyles.modalSection}>
                <h5>{t("workbench.po.lineItems")}</h5>
                {selectedPoDetails.lines.length > 0 ? (
                  <div className={`${poStyles.draftLinesWrap} ${styles.detailLines}`}>
                    <table className={poStyles.linesTable}>
                      <thead>
                        <tr>
                          <th>{t("workbench.po.material")}</th>
                          <th>{t("workbench.po.uom")}</th>
                          <th>{t("workbench.po.ordered")}</th>
                          <th>{t("workbench.po.received")}</th>
                          <th>{t("workbench.po.remaining")}</th>
                          <th>{t("workbench.po.unitPrice")}</th>
                          <th>{t("workbench.snapshot.totalValue")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPoDetails.lines.map((line) => {
                          const quantityOrdered = Number(line.quantity_ordered || 0);
                          const quantityReceived = Number(line.quantity_received || 0);
                          const unitPrice = Number(line.unit_price || 0);
                          return (
                            <tr key={line.id}>
                              {(() => {
                                const material = materials.find((item) => item.id === line.material_id);
                                return (
                                  <>
                                    <td>{material ? `${material.sku} - ${material.name}` : line.material_id}</td>
                                    <td>{material?.uom ?? "-"}</td>
                                  </>
                                );
                              })()}
                              <td>{quantityOrdered}</td>
                              <td>{quantityReceived}</td>
                              <td>{Math.max(0, quantityOrdered - quantityReceived)}</td>
                              <td>{formatCurrencyAmount(unitPrice, selectedPoDetails.currency)}</td>
                              <td>{formatCurrencyAmount(quantityOrdered * unitPrice, selectedPoDetails.currency)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className={poStyles.lineEmpty}>{t("workbench.po.emptyLines")}</p>
                )}
              </section>
            </div>
            <div className={`actions ${poStyles.modalFooter}`}>
          {statusError || refreshRequired ? <div className={styles.detailFeedback}>
            <p role="alert" className={poStyles.formError}>{statusError || t("workbench.po.refreshFailed")}</p>
            {mutationsBlocked ? <button type="button" disabled={busy} onClick={() => void refreshCommittedStatus(committedStatus)}>{t("workbench.po.refreshData")}</button> : null}
          </div> : null}
              {canManageCatalog && selectedPoDetails.status === "draft" ? <button type="button" disabled={busy || mutationsBlocked} onClick={() => void handleMarkPurchaseOrderSent(selectedPoDetails.id, selectedPoDetails.po_number)}>{t("workbench.po.markSent")}</button> : null}
              {canReceivePurchaseOrders && (selectedPoDetails.status === "sent" || selectedPoDetails.status === "partial") && selectedPoDetails.lines.some(line => Number(line.quantity_ordered) > Number(line.quantity_received)) ? <button type="button" disabled={busy || mutationsBlocked} onClick={() => {
                const line = selectedPoDetails.lines.find(line => Number(line.quantity_ordered) > Number(line.quantity_received));
                onSelectedPoDetailsIdChange(null);
                onPrepareReceivePurchaseOrder(selectedPoDetails.id, line!.id);
              }}>{t("workbench.po.receive")}</button> : null}
            </div>
        </AccessibilityDialog>
      ) : null}

      {pendingCancelPo ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t("workbench.po.cancelDialogAria")} aria-describedby={cancelError ? "po-cancel-error" : undefined}>
          <div className="modal-card">
            <div className="title-row">
              <h4>{t("workbench.po.cancelTitle")}</h4>
              <button type="button" className={`ghost-btn ${poStyles.modalClose}`} disabled={busy} onClick={closeCancel}>
                x
              </button>
            </div>
            <p className="subtle-line">{message(locale, "workbench.po.cancelConfirm", { number: pendingCancelPo.po_number })}</p>
            {cancelError ? <p id="po-cancel-error" role="alert" className={poStyles.formError}>{cancelError}</p> : null}
            <div className="actions">
              {committedStatus ? <button type="button" disabled={busy} onClick={() => void refreshCommittedStatus(committedStatus)}>{t("workbench.po.refreshData")}</button> : null}
              <button type="button" className="ghost-btn" disabled={busy} onClick={closeCancel}>
                {t(committedStatus ? "common.close" : "workbench.po.keep")}
              </button>
              <button type="button" className="danger-btn" disabled={busy || !!committedStatus} onClick={() => void handleConfirmCancelPurchaseOrder(pendingCancelPo)}>
                {t("workbench.po.cancelPo")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
