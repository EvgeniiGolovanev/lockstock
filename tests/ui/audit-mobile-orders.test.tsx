import { useState, type ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkbenchSnapshotSection } from "@/components/workbench/snapshot-section";
import { WorkbenchPurchaseOrdersSection } from "@/components/workbench/purchase-orders-section";
import { purchaseOrderLineProgress, isPurchaseOrderOverdue, purchaseOrderOverview, purchaseOrderTableSummary } from "@/lib/ui/parity-models";

vi.mock("@/components/language-provider", () => ({ useLanguage: () => ({ locale: "en", setLocale: vi.fn() }) }));
afterEach(cleanup);

const po = { id: "po-1", po_number: "PO-1001", status: "partial" as const, currency: "EUR" as const,
  expected_at: "2026-01-01", supplier: { id: "supplier", name: "Acme" }, lines: [
    { id: "piece", material_id: "piece", quantity_ordered: 1, quantity_received: 1, unit_price: 10 },
    { id: "bulk", material_id: "bulk", quantity_ordered: 1000, quantity_received: 10, unit_price: 2 }
  ] };

it("uses completed lines, not combined physical quantities, for mixed-unit progress", () => {
  expect(purchaseOrderLineProgress(po)).toEqual({ totalLines: 2, completedLines: 1, partialLines: 1, percentage: 50 });
  expect(purchaseOrderLineProgress({ ...po, lines: [] }).percentage).toBe(0);
  expect(purchaseOrderLineProgress({ ...po, lines: [{ ...po.lines[0], quantity_ordered: 0.3, quantity_received: 0.3 }] }).percentage).toBe(100);
});

it("marks only overdue sent or partial orders using calendar dates", () => {
  const today = new Date(2026, 10, 15, 12);
  for (const status of ["draft", "received", "cancelled"] as const) expect(isPurchaseOrderOverdue({ ...po, status }, today)).toBe(false);
  expect(isPurchaseOrderOverdue(po, today)).toBe(true);
  expect(isPurchaseOrderOverdue({ ...po, expected_at: "2026-11-15T00:00:00Z" }, today)).toBe(false);
  expect(isPurchaseOrderOverdue({ ...po, expected_at: null }, today)).toBe(false);
});

function snapshot(overrides: Partial<ComponentProps<typeof WorkbenchSnapshotSection>> = {}) {
  const props: ComponentProps<typeof WorkbenchSnapshotSection> = {
    busy: false, canManageCatalog: true, canCreateStockMovement: true, canExportCsv: true,
    metrics: { totalMaterials: 1, lowStock: 1, outOfStock: 0 }, lowStockCount: null, stockHealth: null,
    inventoryValueBadge: "EUR", inventoryValueLabel: "€12.50", materialFilterQuery: "pipe", inventoryStatus: "low-stock",
    inventoryLocation: "Main", inventoryLocations: ["all", "Main"], inventoryTableRows: [{
      id: "pipe:main", sku: "PIPE", name: "Steel pipe", category: "Metals", subcategory: "Pipe",
      quantity: "1.25", uom: "M", pricePerUnit: "€10.00", total: "€12.50", location: "Main",
      status: "low-stock", statusLabel: "Low Stock", pricePerUnitExport: "10", totalExport: "12.5"
    }], materialPage: 1, materialTotalPages: 1, inventorySortState: undefined,
    onMaterialFilterQueryChange: vi.fn(), onInventoryStatusChange: vi.fn(), onInventoryLocationChange: vi.fn(),
    onMaterialPageChange: vi.fn(), onExportCsv: vi.fn(), onSort: vi.fn(), ...overrides
  };
  render(<WorkbenchSnapshotSection {...props} />); return props;
}

it("keeps core stock fields visible and optional columns and pagination out of the default view", () => {
  snapshot();
  expect(screen.getByText("1.25 M")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Sort by Category/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Additional columns" }));
  expect(screen.getByRole("button", { name: /Sort by Category/ })).toBeInTheDocument();
  expect(screen.getByText("Metals")).toBeInTheDocument();
});

it("resets every inventory filter and the page, and makes alert KPIs actionable", () => {
  const props = snapshot();
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  expect(props.onMaterialFilterQueryChange).toHaveBeenCalledWith("");
  expect(props.onInventoryStatusChange).toHaveBeenCalledWith("all");
  expect(props.onInventoryLocationChange).toHaveBeenCalledWith("all");
  expect(props.onMaterialPageChange).toHaveBeenCalledWith(1);
  fireEvent.click(screen.getByRole("button", { name: /Low Stock Alerts/ }));
  expect(props.onInventoryStatusChange).toHaveBeenLastCalledWith("low-stock");
  expect(props.onMaterialPageChange).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByRole("combobox", { name: "Sort inventory by" }), { target: { value: "quantity" } });
  expect(props.onSort).toHaveBeenLastCalledWith("inventory", "quantity");
});

it("opens company alerts across locations without changing the loaded material page or search", () => {
  const props = snapshot({ materialPage: 2, materialTotalPages: 3, inventoryLocation: "Site" });
  fireEvent.click(screen.getByRole("button", { name: /Low Stock Alerts/ }));
  expect(props.onInventoryStatusChange).toHaveBeenCalledWith("low-stock");
  expect(props.onInventoryLocationChange).toHaveBeenCalledWith("all");
  expect(props.onMaterialPageChange).not.toHaveBeenCalled();
  expect(props.onMaterialFilterQueryChange).not.toHaveBeenCalled();
});

it("opens order details explicitly, shows line progress and retains permitted receipt actions", () => {
  const receive = vi.fn();
  function Orders() {
    const [selected, setSelected] = useState<string | null>(null);
    return <WorkbenchPurchaseOrdersSection busy={false} canManageCatalog canReceivePurchaseOrders canExportCsv
      apiRequest={vi.fn()} onActivity={vi.fn()} onBusyChange={vi.fn()} onRefreshCoreData={vi.fn()}
      refreshRequired={false} formOpen={false} onRefreshRequiredChange={vi.fn()}
      poTotal={1} poPage={1} poTotalPages={1} poOverview={purchaseOrderOverview([po])}
      poFilterQuery="" poFilterStatus="all" poFilterSupplierId="all" suppliers={[po.supplier]}
      purchaseOrderTableRows={[{ po, summary: purchaseOrderTableSummary(po, new Map()) }]}
      selectedPoDetails={selected ? po : null} pendingCancelPo={null} materials={[]} tableSortState={undefined}
      onOpenCreatePurchaseOrderForm={vi.fn()} onOpenReceivePurchaseOrderForm={vi.fn()} onPrepareReceivePurchaseOrder={receive}
      onSelectedPoDetailsIdChange={setSelected} onPendingCancelPoChange={vi.fn()} onPoFilterQueryChange={vi.fn()}
      onPoFilterStatusChange={vi.fn()} onPoFilterSupplierIdChange={vi.fn()} onPoPageChange={vi.fn()} onExportCsv={vi.fn()} onSort={vi.fn()} />;
  }
  render(<Orders />);
  expect(screen.getByText("1 / 2 lines complete")).toBeInTheDocument();
  expect(screen.getByText("1 partially received")).toBeInTheDocument();
  expect(screen.getByText("Overdue")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  const open = screen.getByRole("button", { name: "Open purchase order PO-1001" });
  fireEvent.click(open);
  const dialog = screen.getByRole("dialog", { name: "Purchase order PO-1001" });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  fireEvent.click(within(dialog).getByRole("button", { name: "Receive" }));
  expect(receive).toHaveBeenCalledWith("po-1", "bulk");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

function draftDetails(api: ReturnType<typeof vi.fn>, refresh: ReturnType<typeof vi.fn>) {
  const draft = { ...po, status: "draft" as const };
  render(<WorkbenchPurchaseOrdersSection busy={false} canManageCatalog canReceivePurchaseOrders canExportCsv
    apiRequest={api} onActivity={vi.fn()} onBusyChange={vi.fn()} onRefreshCoreData={refresh}
    refreshRequired={false} formOpen={false} onRefreshRequiredChange={vi.fn()}
    poTotal={1} poPage={1} poTotalPages={1} poOverview={purchaseOrderOverview([draft])}
    poFilterQuery="" poFilterStatus="all" poFilterSupplierId="all" suppliers={[po.supplier]}
    purchaseOrderTableRows={[{ po: draft, summary: purchaseOrderTableSummary(draft, new Map()) }]}
    selectedPoDetails={draft} pendingCancelPo={null} materials={[]} tableSortState={undefined}
    onOpenCreatePurchaseOrderForm={vi.fn()} onOpenReceivePurchaseOrderForm={vi.fn()} onPrepareReceivePurchaseOrder={vi.fn()}
    onSelectedPoDetailsIdChange={vi.fn()} onPendingCancelPoChange={vi.fn()} onPoFilterQueryChange={vi.fn()}
    onPoFilterStatusChange={vi.fn()} onPoFilterSupplierIdChange={vi.fn()} onPoPageChange={vi.fn()} onExportCsv={vi.fn()} onSort={vi.fn()} />);
  return within(screen.getByRole("dialog", { name: "Purchase order PO-1001" }));
}

it("shows a rejected Mark Sent action inside the focused details dialog", async () => {
  const api = vi.fn().mockRejectedValue(new Error("Denied"));
  const dialog = draftDetails(api, vi.fn());
  fireEvent.click(dialog.getByRole("button", { name: "Mark Sent" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("Denied");
  expect(dialog.getByRole("button", { name: "Mark Sent" })).toBeEnabled();
});

it("recovers a committed status update inside the dialog by refreshing reads only", async () => {
  const api = vi.fn().mockResolvedValue({});
  const refresh = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
  const dialog = draftDetails(api, refresh);
  fireEvent.click(dialog.getByRole("button", { name: "Mark Sent" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent(/refresh/i);
  expect(dialog.getByRole("button", { name: "Mark Sent" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Refresh data" }));
  await waitFor(() => expect(dialog.queryByRole("alert")).not.toBeInTheDocument());
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenCalledTimes(1);
});
