import { WarehouseStatusCode } from './warehouse.models';

export interface LotWarehouseStock {
  warehouseId: string;
  warehouseName: string;
  warehouseStatusCode: WarehouseStatusCode;
  warehouseStatusName: string;
  isMainWarehouse: boolean;
  quantityAvailable: number;
  quantityReserved: number;
  minStockAlert: number;
  isLowStock: boolean;
  updatedAt: string;
}

export interface Lot {
  id: string;
  lotNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  costPrice: number;
  manufacturingDate: string | null;
  totalQuantityAvailable: number;
  totalQuantityReserved: number;
  warehousesCount: number;
  movementsCount: number;
  hasMovements: boolean;
  createdAt: string;
}

export interface LotDetail extends Lot {
  productPrice?: number;
  stocks: LotWarehouseStock[];
}

export interface LotListResponse {
  items: Lot[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface LotListQuery {
  search?: string | null;
  productId?: string | null;
  warehouseId?: string | null;
  hasStock?: boolean | null;
  page?: number;
  limit?: number;
}

export interface LotDistributionInput {
  warehouseId: string;
  quantity: number;
  minStockAlert?: number;
}

export interface CreateLotRequest {
  productId: string;
  lotNumber: string;
  costPrice: number;
  manufacturingDate?: string | null;
  initialReason?: string;
  distributions?: LotDistributionInput[];
}

export interface UpdateLotRequest {
  lotNumber?: string;
  costPrice?: number;
  manufacturingDate?: string | null;
}
