import { formatNumberLabel } from "@/lib/ui/formatters";

export type MaterialRow = {
  id: string;
  sku: string;
  name: string;
  uom: string;
  category?: string | null;
  subcategory?: string | null;
  description?: string | null;
  min_stock: number;
  total_quantity?: number;
  primary_location?: string | null;
  stock_status?: "in-stock" | "low-stock" | "out-of-stock";
  balances?: MaterialBalanceRow[];
};

export type MaterialBalanceRow = {
  location_id?: string;
  quantity: number | string | null;
  location?: {
    code?: string | null;
    name: string;
  } | null;
};

export type InventoryDisplayRow = MaterialRow & {
  inventory_row_id: string;
  location_label: string;
  location_quantity: number;
};

type MaybeInventoryDisplayRow = MaterialRow & {
  location_label?: string;
  location_quantity?: number;
};

export type PurchaseOrderLineRow = {
  material_id: string;
  quantity_ordered: number;
  quantity_received: number;
  unit_price: number | null;
};

export type PurchaseOrderCurrency = "EUR" | "USD";

export type CurrencyTotals = Record<PurchaseOrderCurrency, number>;

export type PurchaseOrderRow = {
  id: string;
  expected_at?: string | null;
  supplier?: { id?: string | null; name?: string | null } | null;
  status: "draft" | "sent" | "partial" | "received" | "cancelled";
  currency?: string | null;
  lines: PurchaseOrderLineRow[];
};

export type MaterialLocationSummary = {
  location: string;
  count: number;
};

export type LocationSkuAlertCount = {
  lowStock: number;
  outOfStock: number;
};

export type LocationRow = {
  id: string;
  name: string;
  code?: string | null;
  address?: string | null;
};

export type ParsedLocationRow = {
  id: string;
  name: string;
  code?: string | null;
  address?: string | null;
  warehouse: string;
  zone: string;
};

export type LocationWarehouseGroup = {
  warehouse: string;
  locations: ParsedLocationRow[];
};

export type SupplierRow = {
  id: string;
  name: string;
  vendor_number?: number | null;
  phone?: string | null;
  address?: string | null;
  lead_time_days: number;
  is_active?: boolean;
};

export type VendorMetrics = {
  totalSuppliers: number;
  averageLeadTimeDays: number;
  openOrders: number;
  receivedOrders: number;
};

export type SupplierOrderStatRow = {
  supplierId: string;
  name: string;
  vendorNumber: number | null;
  phone: string;
  address: string;
  leadTimeDays: number;
  isActive: boolean;
  totalOrders: number;
  openOrders: number;
  receivedOrders: number;
};

export type PurchaseOrderStatusCounts = {
  draft: number;
  sent: number;
  partial: number;
  received: number;
  cancelled: number;
};

export type PurchaseOrderOverview = {
  totalOrders: number;
  openOrders: number;
  receivedOrders: number;
  totalValue: number;
  totalValueByCurrency: CurrencyTotals;
  statusCounts: PurchaseOrderStatusCounts;
};

export type PurchaseOrderLineViewRow = {
  materialLabel: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitPrice: number;
  lineTotal: number;
};

export type PurchaseOrderTableSummary = {
  supplierLabel: string;
  lineCount: number;
  linePreview: string;
  totalOrdered: number;
  totalReceived: number;
  progressPercentage: number;
  totalAmount: number;
  currency: PurchaseOrderCurrency;
};

export type PurchaseOrderDraftLineInput = {
  material_id: string;
  quantity_ordered: number;
  unit_price: number | null;
};

export type PurchaseOrderDraftSummary = {
  lineCount: number;
  totalAmount: number;
};

function emptyCurrencyTotals(): CurrencyTotals {
  return {
    EUR: 0,
    USD: 0
  };
}

export function normalizePurchaseOrderCurrency(value: string | null | undefined): PurchaseOrderCurrency {
  return value === "USD" ? "USD" : "EUR";
}

export function currencySymbol(currency: PurchaseOrderCurrency): string {
  return currency === "USD" ? "$" : "€";
}

export function formatCurrencyAmount(amount: number, currency: PurchaseOrderCurrency): string {
  return `${currencySymbol(currency)}${formatNumberLabel(Number(amount || 0), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatCurrencyTotals(totals: CurrencyTotals): string {
  const eur = Number(totals.EUR || 0);
  const usd = Number(totals.USD || 0);
  if (eur > 0 && usd > 0) {
    return `${formatCurrencyAmount(eur, "EUR")} + ${formatCurrencyAmount(usd, "USD")}`;
  }
  if (usd > 0) {
    return formatCurrencyAmount(usd, "USD");
  }
  return formatCurrencyAmount(eur, "EUR");
}

export function normalizeStatus(
  status: MaterialRow["stock_status"],
  quantity: number,
  minStock: number
): "in-stock" | "low-stock" | "out-of-stock" {
  if (status) {
    return status;
  }
  if (quantity <= 0) {
    return "out-of-stock";
  }
  if (quantity <= minStock) {
    return "low-stock";
  }
  return "in-stock";
}

export function inventoryMetrics(materials: MaterialRow[], purchaseOrders: PurchaseOrderRow[]) {
  const uniqueSkus = new Set(materials.map((material) => material.sku.trim()).filter(Boolean));
  const priceByMaterialId = new Map<string, { unitPrice: number; currency: PurchaseOrderCurrency }>();
  for (const po of purchaseOrders) {
    const poCurrency = normalizePurchaseOrderCurrency(po.currency);
    for (const line of po.lines) {
      if (line.unit_price != null && !priceByMaterialId.has(line.material_id)) {
        priceByMaterialId.set(line.material_id, {
          unitPrice: Number(line.unit_price),
          currency: poCurrency
        });
      }
    }
  }

  const totals = materials.reduce(
    (acc, material) => {
      const quantity = Number(material.total_quantity ?? 0);
      const status = normalizeStatus(material.stock_status, quantity, Number(material.min_stock));
      const materialPrice = priceByMaterialId.get(material.id);
      acc.totalItems += quantity;
      if (materialPrice) {
        acc.totalValueByCurrency[materialPrice.currency] += quantity * materialPrice.unitPrice;
      }
      if (status === "low-stock") {
        acc.lowStock += 1;
      }
      if (status === "out-of-stock") {
        acc.outOfStock += 1;
      }
      return acc;
    },
    {
      totalItems: 0,
      lowStock: 0,
      outOfStock: 0,
      totalValueByCurrency: emptyCurrencyTotals()
    }
  );

  const totalValue = totals.totalValueByCurrency.EUR + totals.totalValueByCurrency.USD;

  return {
    totalMaterials: uniqueSkus.size,
    totalItems: totals.totalItems,
    lowStock: totals.lowStock,
    outOfStock: totals.outOfStock,
    totalValue,
    totalValueByCurrency: totals.totalValueByCurrency
  };
}

export function filterInventoryRows<T extends MaterialRow>(materials: T[], query: string, status: string, location: string): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  return materials.filter((material) => {
    const displayMaterial = material as MaybeInventoryDisplayRow;
    const quantity = Number(material.total_quantity ?? 0);
    const normalizedStatus = normalizeStatus(material.stock_status, quantity, Number(material.min_stock));
    const normalizedLocation = displayMaterial.location_label || material.primary_location?.trim() || "Unassigned";

    if (status !== "all" && normalizedStatus !== status) {
      return false;
    }
    if (location !== "all" && normalizedLocation !== location) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      material.name.toLowerCase().includes(normalizedQuery) ||
      material.sku.toLowerCase().includes(normalizedQuery)
    );
  });
}

function formatBalanceLocation(balance: MaterialBalanceRow): string {
  if (!balance.location) {
    return "Unassigned";
  }
  return `${balance.location.code ? `${balance.location.code} - ` : ""}${balance.location.name}`;
}

export function expandInventoryRows(materials: MaterialRow[]): InventoryDisplayRow[] {
  return materials.flatMap((material) => {
    // A material has one company-wide threshold, not a threshold per location.
    const stock_status = normalizeStatus(undefined, Number(material.total_quantity ?? 0), Number(material.min_stock));
    const positiveBalances = (material.balances ?? [])
      .map((balance, index) => ({
        index,
        quantity: Number(balance.quantity ?? 0),
        locationLabel: formatBalanceLocation(balance)
      }))
      .filter((balance) => balance.quantity > 0)
      .sort((a, b) => a.locationLabel.localeCompare(b.locationLabel));

    if (positiveBalances.length === 0) {
      const quantity = Number(material.total_quantity ?? 0);
      const locationLabel = material.primary_location?.trim() || "Unassigned";
      return [
        {
          ...material,
          stock_status,
          inventory_row_id: `${material.id}:unassigned`,
          location_label: locationLabel,
          location_quantity: quantity
        }
      ];
    }

    return positiveBalances.map((balance) => ({
      ...material,
      stock_status,
      inventory_row_id: `${material.id}:${balance.index}`,
      location_label: balance.locationLabel,
      location_quantity: balance.quantity
    }));
  });
}

export function purchaseOrderLineProgress(po: Pick<PurchaseOrderRow, "lines">) {
  const lines = po.lines.filter(line => Number(line.quantity_ordered) > 0);
  const completedLines = lines.filter(line => Math.round(Number(line.quantity_received) * 1000) >= Math.round(Number(line.quantity_ordered) * 1000)).length;
  const partialLines = lines.filter(line => Number(line.quantity_received) > 0 && Math.round(Number(line.quantity_received) * 1000) < Math.round(Number(line.quantity_ordered) * 1000)).length;
  return { totalLines: lines.length, completedLines, partialLines,
    percentage: lines.length ? Math.round(completedLines / lines.length * 100) : 0 };
}

export function isPurchaseOrderOverdue(po: Pick<PurchaseOrderRow, "status" | "expected_at">, now = new Date()) {
  if ((po.status !== "sent" && po.status !== "partial") || !po.expected_at) return false;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const expected = po.expected_at.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(expected) && expected < today;
}

export function purchaseOrderProgress(po: PurchaseOrderRow) {
  const totalOrdered = po.lines.reduce((sum, line) => sum + Number(line.quantity_ordered || 0), 0);
  const totalReceived = po.lines.reduce((sum, line) => sum + Number(line.quantity_received || 0), 0);
  const percentage = totalOrdered > 0 ? Math.min(100, Math.round((totalReceived / totalOrdered) * 100)) : 0;
  return {
    totalOrdered,
    totalReceived,
    percentage
  };
}

export function purchaseOrderOverview(purchaseOrders: PurchaseOrderRow[]): PurchaseOrderOverview {
  const statusCounts = purchaseOrders.reduce<PurchaseOrderStatusCounts>(
    (acc, po) => {
      acc[po.status] += 1;
      return acc;
    },
    {
      draft: 0,
      sent: 0,
      partial: 0,
      received: 0,
      cancelled: 0
    }
  );

  const totalValueByCurrency = purchaseOrders.reduce<CurrencyTotals>((sum, po) => {
    const poCurrency = normalizePurchaseOrderCurrency(po.currency);
    const poValue = po.lines.reduce((lineSum, line) => {
      return lineSum + Number(line.quantity_ordered || 0) * Number(line.unit_price || 0);
    }, 0);
    sum[poCurrency] += poValue;
    return sum;
  }, emptyCurrencyTotals());

  const totalValue = totalValueByCurrency.EUR + totalValueByCurrency.USD;

  return {
    totalOrders: purchaseOrders.length,
    openOrders: statusCounts.draft + statusCounts.sent + statusCounts.partial,
    receivedOrders: statusCounts.received,
    totalValue,
    totalValueByCurrency,
    statusCounts
  };
}

export function purchaseOrderLinePreview(
  po: PurchaseOrderRow,
  skuByMaterialId: Map<string, string>,
  max = 2
) {
  const limit = Math.max(1, max);
  if (po.lines.length === 0) {
    return "No lines";
  }
  const preview = po.lines
    .slice(0, limit)
    .map((line) => skuByMaterialId.get(line.material_id) ?? "material")
    .join(", ");
  if (po.lines.length <= limit) {
    return preview;
  }
  return `${preview} +${po.lines.length - limit} more`;
}

export function purchaseOrderLineRows(
  po: PurchaseOrderRow,
  skuByMaterialId: Map<string, string>
): PurchaseOrderLineViewRow[] {
  return po.lines.map((line) => {
    const unitPrice = Number(line.unit_price || 0);
    const quantityOrdered = Number(line.quantity_ordered || 0);
    return {
      materialLabel: skuByMaterialId.get(line.material_id) ?? "material",
      quantityOrdered,
      quantityReceived: Number(line.quantity_received || 0),
      unitPrice,
      lineTotal: quantityOrdered * unitPrice
    };
  });
}

export function purchaseOrderTableSummary(
  po: PurchaseOrderRow,
  skuByMaterialId: Map<string, string>
): PurchaseOrderTableSummary {
  const progress = purchaseOrderProgress(po);
  const lineRows = purchaseOrderLineRows(po, skuByMaterialId);

  return {
    supplierLabel: po.supplier?.name?.trim() || "Unknown supplier",
    lineCount: lineRows.length,
    linePreview: purchaseOrderLinePreview(po, skuByMaterialId, 1),
    totalOrdered: progress.totalOrdered,
    totalReceived: progress.totalReceived,
    progressPercentage: progress.percentage,
    totalAmount: lineRows.reduce((sum, line) => sum + line.lineTotal, 0),
    currency: normalizePurchaseOrderCurrency(po.currency)
  };
}

export function purchaseOrderDraftSummary(lines: PurchaseOrderDraftLineInput[]): PurchaseOrderDraftSummary {
  return {
    lineCount: lines.length,
    totalAmount: lines.reduce((sum, line) => {
      return sum + Number(line.quantity_ordered || 0) * Number(line.unit_price || 0);
    }, 0)
  };
}

export function materialLocationSummary(materials: MaterialRow[], max = 5): MaterialLocationSummary[] {
  const counts = new Map<string, number>();

  for (const material of materials) {
    const raw = material.primary_location?.trim();
    const key = raw && raw.length > 0 ? raw : "Unassigned";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([location, count]) => ({ location, count }))
    .sort((a, b) => b.count - a.count || a.location.localeCompare(b.location))
    .slice(0, Math.max(1, max));
}

export function formatLocationLabel(location: Pick<LocationRow, "name" | "code">): string {
  return `${location.code ? `${location.code} - ` : ""}${location.name}`;
}

export function buildLocationSkuAlertCounts(
  locations: LocationRow[],
  materials: MaterialRow[]
): Record<string, LocationSkuAlertCount> {
  const counts = Object.fromEntries(
    locations.map((location) => [location.id, { lowStock: 0, outOfStock: 0 }])
  ) as Record<string, LocationSkuAlertCount>;

  const locationIdByLabel = new Map<string, string>();
  for (const location of locations) {
    locationIdByLabel.set(formatLocationLabel(location), location.id);
    locationIdByLabel.set(location.name, location.id);
  }

  const seenLowStockByLocation = new Map<string, Set<string>>();
  const seenOutOfStockByLocation = new Map<string, Set<string>>();

  for (const material of materials) {
    const rawLocation = material.primary_location?.trim();
    if (!rawLocation) {
      continue;
    }

    const locationId = locationIdByLabel.get(rawLocation);
    if (!locationId) {
      continue;
    }

    const skuKey = material.sku || material.id;
    if (material.stock_status === "low-stock") {
      const seen = seenLowStockByLocation.get(locationId) ?? new Set<string>();
      if (!seen.has(skuKey)) {
        seen.add(skuKey);
        seenLowStockByLocation.set(locationId, seen);
        counts[locationId].lowStock += 1;
      }
    }

    if (material.stock_status === "out-of-stock") {
      const seen = seenOutOfStockByLocation.get(locationId) ?? new Set<string>();
      if (!seen.has(skuKey)) {
        seen.add(skuKey);
        seenOutOfStockByLocation.set(locationId, seen);
        counts[locationId].outOfStock += 1;
      }
    }
  }

  return counts;
}

export function splitLocationName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      warehouse: "Unassigned",
      zone: "General"
    };
  }

  const dashIndex = trimmed.indexOf("-");
  if (dashIndex > 0) {
    const warehouse = trimmed.slice(0, dashIndex).trim();
    const zone = trimmed.slice(dashIndex + 1).trim();
    return {
      warehouse: warehouse || "Unassigned",
      zone: zone || "General"
    };
  }

  return {
    warehouse: trimmed,
    zone: "General"
  };
}

export function toParsedLocationRows(locations: LocationRow[]): ParsedLocationRow[] {
  return locations.map((location) => {
    const split = splitLocationName(location.name);
    return {
      ...location,
      warehouse: split.warehouse,
      zone: split.zone
    };
  });
}

export function groupLocationsByWarehouse(locations: LocationRow[]): LocationWarehouseGroup[] {
  const parsed = toParsedLocationRows(locations);
  const groups = new Map<string, ParsedLocationRow[]>();

  for (const location of parsed) {
    const list = groups.get(location.warehouse) ?? [];
    list.push(location);
    groups.set(location.warehouse, list);
  }

  return Array.from(groups.entries())
    .map(([warehouse, list]) => ({
      warehouse,
      locations: list.sort((a, b) => a.zone.localeCompare(b.zone))
    }))
    .sort((a, b) => b.locations.length - a.locations.length || a.warehouse.localeCompare(b.warehouse));
}

export function vendorMetrics(suppliers: SupplierRow[], purchaseOrders: PurchaseOrderRow[]): VendorMetrics {
  const totalSuppliers = suppliers.length;
  const averageLeadTimeDays =
    totalSuppliers === 0
      ? 0
      : Math.round(
          suppliers.reduce((sum, supplier) => sum + Number(supplier.lead_time_days || 0), 0) / totalSuppliers
        );
  const openOrders = purchaseOrders.filter((po) => po.status !== "received" && po.status !== "cancelled").length;
  const receivedOrders = purchaseOrders.filter((po) => po.status === "received").length;

  return {
    totalSuppliers,
    averageLeadTimeDays,
    openOrders,
    receivedOrders
  };
}

export function supplierOrderStats(suppliers: SupplierRow[], purchaseOrders: PurchaseOrderRow[]): SupplierOrderStatRow[] {
  const statsByKey = new Map<
    string,
    {
      supplierId: string;
      name: string;
      totalOrders: number;
      openOrders: number;
      receivedOrders: number;
    }
  >();

  for (const po of purchaseOrders) {
    const supplierId = po.supplier?.id?.trim();
    const supplierName = po.supplier?.name?.trim() || "Unknown";
    const key = supplierId && supplierId.length > 0 ? `id:${supplierId}` : `name:${supplierName.toLowerCase()}`;
    const current = statsByKey.get(key) ?? {
      supplierId: supplierId || key,
      name: supplierName,
      totalOrders: 0,
      openOrders: 0,
      receivedOrders: 0
    };

    current.totalOrders += 1;
    if (po.status === "received") {
      current.receivedOrders += 1;
    }
    if (po.status !== "received" && po.status !== "cancelled") {
      current.openOrders += 1;
    }

    statsByKey.set(key, current);
  }

  const supplierRows = suppliers.map((supplier) => {
    const byId = statsByKey.get(`id:${supplier.id}`);
    const byName = statsByKey.get(`name:${supplier.name.toLowerCase()}`);
    const stats = byId ?? byName;
    return {
      supplierId: supplier.id,
      name: supplier.name,
      vendorNumber: supplier.vendor_number ?? null,
      phone: supplier.phone?.trim() ?? "",
      address: supplier.address?.trim() ?? "",
      leadTimeDays: Number(supplier.lead_time_days || 0),
      isActive: supplier.is_active !== false,
      totalOrders: stats?.totalOrders ?? 0,
      openOrders: stats?.openOrders ?? 0,
      receivedOrders: stats?.receivedOrders ?? 0
    };
  });

  const knownSupplierIds = new Set(suppliers.map((supplier) => supplier.id));
  const knownSupplierNames = new Set(suppliers.map((supplier) => supplier.name.toLowerCase()));

  const additionalRows = Array.from(statsByKey.values())
    .filter((row) => {
      if (knownSupplierIds.has(row.supplierId)) {
        return false;
      }
      return !knownSupplierNames.has(row.name.toLowerCase());
    })
    .map((row) => ({
      supplierId: row.supplierId,
      name: row.name,
      vendorNumber: null,
      phone: "",
      address: "",
      leadTimeDays: 0,
      isActive: true,
      totalOrders: row.totalOrders,
      openOrders: row.openOrders,
      receivedOrders: row.receivedOrders
    }));

  return [...supplierRows, ...additionalRows].sort(
    (a, b) => b.totalOrders - a.totalOrders || a.name.localeCompare(b.name)
  );
}
