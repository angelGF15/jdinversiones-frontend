export type WarehouseStatusCode = 'active' | 'inactive' | 'maintenance' | 'closed';

export interface WarehouseStatus {
  id: string;
  code: WarehouseStatusCode;
  name: string;
}

export interface WarehouseInventoryItem {
  lotId: string;
  lotNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  costPrice: number;
  manufacturingDate: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  minStockAlert: number;
  isLowStock: boolean;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string | null;
  isMain: boolean;
  statusId: string;
  statusCode: WarehouseStatusCode;
  statusName: string;
  productsWithStockCount: number;
  totalUnitsAvailable: number;
  totalUnitsReserved: number;
  inventory?: WarehouseInventoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseListResponse {
  items: Warehouse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface WarehouseListQuery {
  search?: string | null;
  statusId?: string | null;
  statusCode?: WarehouseStatusCode | null;
  isMain?: boolean | null;
  page?: number;
  limit?: number;
}

export interface CreateWarehouseRequest {
  name: string;
  address?: string | null;
  isMain?: boolean;
  statusCode?: WarehouseStatusCode;
}

export interface UpdateWarehouseRequest {
  name?: string;
  address?: string | null;
  isMain?: boolean;
  statusCode?: WarehouseStatusCode;
}

export interface SetWarehouseStatusRequest {
  statusCode: WarehouseStatusCode;
}
