/** Format options supported by Dashboard & Reports exports. */
export type ReportExportFormat = 'xlsx' | 'pdf';

export interface ReportExportResult {
  blob: Blob;
  filename: string;
}

export interface ReportPeriod {
  dateFrom: string;
  dateTo: string;
  prevDateFrom?: string;
  prevDateTo?: string;
}

// =============================================================================
// DASHBOARD SUMMARY & METRICS
// =============================================================================

export interface DashboardThresholds {
  lowStockThreshold: number;
  noMovementThresholdDays: number;
}

export interface DashboardKpis {
  activeProducts: number;
  totalProducts: number;
  availableUnits: number;
  reservedUnits: number;
  activeWarehouses: number;
  inventoryCostValue: number;
  inventoryCommercialValue: number;
  monthlySalesRevenue: number;
  monthlySalesCount: number;
  prevMonthlySalesRevenue: number;
  monthlySalesGrowthPct: number | null;
  outOfStockCount: number;
  lowStockCount: number;
  noMovementCount: number;
  totalAlertsCount: number;
  pendingOrdersCount?: number;
  monthlyQuotesCount?: number;
  monthlyQuotesTotal?: number;
}

export interface CategoryDistributionItem {
  categoryId: string | null;
  categoryName: string;
  productsCount: number;
  unitsAvailable: number;
  costValue: number;
  commercialValue: number;
  sharePct: number;
}

export type DashboardAlertType = 'out_of_stock' | 'low_stock' | 'no_movement';
export type DashboardAlertSeverity = 'danger' | 'warning' | 'info';

export interface DashboardAlert {
  type: DashboardAlertType;
  severity: DashboardAlertSeverity;
  productId: string;
  sku: string;
  productName: string;
  categoryName: string | null;
  brandName: string | null;
  stockAvailable: number;
  thresholdValue: number;
  daysWithoutMovement: number | null;
  lastSaleDate: string | null;
  message: string;
}

export interface DashboardSummary {
  generatedAt: string;
  kpis: DashboardKpis;
  thresholds: DashboardThresholds;
  categoryDistribution: CategoryDistributionItem[];
  alerts: DashboardAlert[];
}

export interface DashboardMetricsFilters {
  dateFrom?: string | null;
  dateTo?: string | null;
  channelIds?: string[] | null;
  categoryIds?: string[] | null;
  brandIds?: string[] | null;
}

export interface DashboardMetricsTotals {
  salesCount: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
  avgTicket: number;
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface TopProductMetric {
  productId: string;
  sku: string;
  productName: string;
  categoryName: string | null;
  brandName: string | null;
  unitsSold: number;
  salesCount: number;
  revenue: number;
  cost: number;
  profit: number;
  stockAvailable: number;
}

export interface NoMovementProductItem {
  productId: string;
  sku: string;
  productName: string;
  categoryName: string | null;
  brandName: string | null;
  stockAvailable: number;
  costValue: number;
  commercialValue: number;
  lastSaleDate: string | null;
  daysWithoutMovement: number | null;
}

export interface ChannelShareMetric {
  channelId: string;
  channelCode: string;
  channelName: string;
  isActive: boolean;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  avgTicket: number;
  sharePct: number;
}

export interface BrandMetric {
  brandId: string | null;
  brandName: string;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  sharePct: number;
}

export interface DashboardMetrics {
  period: ReportPeriod;
  thresholds: DashboardThresholds;
  totals: DashboardMetricsTotals;
  monthlyTrend: MonthlyTrendPoint[];
  topSellingProducts: TopProductMetric[];
  leastSellingProducts: TopProductMetric[];
  noMovementProducts: NoMovementProductItem[];
  channelShare: ChannelShareMetric[];
  topBrands: BrandMetric[];
}

// =============================================================================
// REPORTE DE INVENTARIO
// =============================================================================

export type InventoryStockStatusFilter = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface InventoryReportFilters {
  categoryId?: string | null;
  brandId?: string | null;
  stockStatus?: InventoryStockStatusFilter | string | null;
  minStock?: number | null;
  maxStock?: number | null;
  search?: string | null;
}

export interface InventoryReportSummary {
  totalProducts: number;
  totalUnitsAvailable: number;
  totalUnitsReserved: number;
  totalCostValue: number;
  totalCommercialValue: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  lowStockThreshold: number;
}

export interface InventoryReportItem {
  productId: string;
  sku: string;
  productName: string;
  categoryId: string | null;
  categoryName: string | null;
  brandId: string | null;
  brandName: string | null;
  salePrice: number;
  avgUnitCost: number;
  unitsAvailable: number;
  unitsReserved: number;
  costValue: number;
  commercialValue: number;
  stockStatus: InventoryStockStatusFilter;
  warehousesCount: number;
}

export interface InventoryReportResponse {
  generatedAt: string;
  thresholds: DashboardThresholds;
  summary: InventoryReportSummary;
  items: InventoryReportItem[];
}

// =============================================================================
// REPORTE DE VENTAS Y COTIZACIONES
// =============================================================================

export type SalesGroupBy = 'day' | 'week' | 'month';

export interface SalesReportFilters {
  dateFrom?: string | null;
  dateTo?: string | null;
  groupBy?: SalesGroupBy | null;
  channelIds?: string[] | null;
  categoryId?: string | null;
  productId?: string | null;
}

export interface SalesReportSummary {
  salesCount: number;
  unitsSold: number;
  subtotal: number;
  discount: number;
  revenueTotal: number;
  costTotal: number;
  grossProfit: number;
  avgTicket: number;
  prevSalesCount: number;
  prevRevenueTotal: number;
  revenueGrowthPct: number | null;
  salesCountGrowthPct: number | null;
}

export interface SalesSeriesPoint {
  bucket: string;
  label: string;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface SalesByChannelItem {
  channelId: string;
  channelCode: string;
  channelName: string;
  isActive: boolean;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  avgTicket: number;
  sharePct: number;
}

export interface SalesByCategoryItem {
  categoryId: string | null;
  categoryName: string;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  sharePct: number;
}

export interface SalesByProductItem {
  productId: string;
  sku: string;
  productName: string;
  categoryName: string | null;
  brandName: string | null;
  salesCount: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface SalesQuoteItem {
  orderId: string;
  orderNumber: string;
  customerId: string | null;
  customerName: string;
  total: number;
  validUntil: string | null;
  createdAt: string;
  itemsCount: number;
  totalUnits: number;
}

export interface SalesQuotesSection {
  quotesCount: number;
  quotesTotalAmount: number;
  items: SalesQuoteItem[];
}

export interface SalesReportResponse {
  period: ReportPeriod;
  groupBy: SalesGroupBy;
  summary: SalesReportSummary;
  series: SalesSeriesPoint[];
  byChannel: SalesByChannelItem[];
  byCategory: SalesByCategoryItem[];
  byProduct: SalesByProductItem[];
  quotes: SalesQuotesSection;
}

// =============================================================================
// REPORTE DE PRODUCTOS
// =============================================================================

export type ProductsSortBy = 'revenue' | 'units';

export interface ProductsReportFilters {
  dateFrom?: string | null;
  dateTo?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  sortBy?: ProductsSortBy | null;
  noMovementDays?: number | null;
}

export interface ProductPerformanceItem {
  productId: string;
  sku: string;
  productName: string;
  categoryId: string | null;
  categoryName: string | null;
  brandId: string | null;
  brandName: string | null;
  unitsSold: number;
  salesCount: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number | null;
  stockAvailable: number;
  lastSaleDate: string | null;
  daysWithoutMovement: number | null;
}

export interface ProductsReportSummary {
  totalProductsEvaluated: number;
  totalUnitsSold: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  noMovementCount: number;
}

export interface ProductsReportResponse {
  period: ReportPeriod;
  thresholds: DashboardThresholds;
  appliedNoMovementDays: number;
  sortBy: ProductsSortBy;
  summary: ProductsReportSummary;
  topSelling: ProductPerformanceItem[];
  leastSelling: ProductPerformanceItem[];
  noMovement: NoMovementProductItem[];
}

// =============================================================================
// REPORTE DE CANALES DE VENTA
// =============================================================================

export interface ChannelsReportFilters {
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface ChannelReportItem {
  channelId: string;
  channelCode: string;
  channelName: string;
  isActive: boolean;
  salesCount: number;
  unitsSold: number;
  revenueTotal: number;
  avgTicket: number;
  sharePct: number;
  prevSalesCount: number;
  prevRevenueTotal: number;
  growthPct: number | null;
}

export interface ChannelsReportSummary {
  totalChannels: number;
  activeChannelsWithSales: number;
  totalSalesCount: number;
  totalUnitsSold: number;
  totalRevenue: number;
  prevTotalRevenue: number;
  growthPct: number | null;
}

export interface ChannelsReportResponse {
  period: ReportPeriod;
  summary: ChannelsReportSummary;
  items: ChannelReportItem[];
}
