export type SaleStatusCode = 'registered' | 'voided' | 'processing' | 'refunded' | 'returned';

export interface SaleStatus {
  id: string;
  code: SaleStatusCode;
  name: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  lotId: string | null;
  lotNumber: string | null;
  quantity: number;
  unitPrice: number;
  unitCost: number | null;
  subtotal: number;
}

export interface Sale {
  id: string;
  saleNumber: string;
  channelId: string;
  channelName: string;
  channelCode: string;
  warehouseId: string;
  warehouseName: string;
  customerId: string | null;
  customerName?: string | null;
  sellerId: string;
  sellerName: string;
  sellerEmail?: string | null;
  saleDate: string;
  subtotal: number;
  discount: number;
  total: number;
  statusId: string;
  statusCode: SaleStatusCode;
  statusName: string;
  observations: string | null;
  itemsCount?: number;
  totalUnits?: number;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledBy?: string | null;
  cancelledByName?: string | null;
  items?: SaleItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SaleDetail extends Sale {
  items: SaleItem[];
}

export interface SaleListResponse {
  items: Sale[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SaleListQuery {
  search?: string | null;
  channelId?: string | null;
  warehouseId?: string | null;
  productId?: string | null;
  sellerId?: string | null;
  statusCode?: SaleStatusCode | string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  page?: number;
  limit?: number;
}

export interface ExportSalesQuery extends SaleListQuery {
  format?: 'xlsx' | 'csv';
}

export interface CreateSaleItemRequest {
  productId: string;
  quantity: number;
  unitPrice: number;
  /** Si se omite o es null, el backend aplica descuento automático PEPS/FIFO por lote. */
  lotId?: string | null;
}

export interface CreateSaleRequest {
  channelId: string;
  warehouseId: string;
  customerId?: string | null;
  saleDate?: string;
  discount?: number;
  observations?: string | null;
  items: CreateSaleItemRequest[];
}

export interface UpdateSaleRequest {
  channelId?: string;
  saleDate?: string;
  observations?: string | null;
}

export interface VoidSaleRequest {
  cancellationReason: string;
}

export interface SaleCustomerOption {
  id: string;
  fullName: string;
  entityTypeName: string;
  documentTypeCode: string | null;
  documentNumber: string | null;
  email: string | null;
  phone: string | null;
}

export interface SalePaymentMethodOption {
  id: string;
  name: string;
  instructions: string | null;
}
