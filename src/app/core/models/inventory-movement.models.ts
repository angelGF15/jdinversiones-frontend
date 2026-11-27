import { WarehouseStatusCode } from './warehouse.models';

export type MovementTypeName = 'Entrada' | 'Salida' | 'Ajuste';
export type AdjustmentDirection = 'increment' | 'decrement';

export interface MovementType {
  id: string;
  name: MovementTypeName;
}

export interface InventoryMovement {
  id: string;
  lotId: string;
  lotNumber: string;
  lotCostPrice?: number;
  productId: string;
  productSku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  movementTypeId: string;
  movementTypeName: MovementTypeName;
  quantity: number;
  balanceBefore: number;
  balanceAfter: number;
  signedDelta: number;
  reason: string | null;
  referenceId: string | null;
  referenceType: string | null;
  userId: string;
  userFullName: string;
  userEmail: string;
  createdAt: string;
}

export interface InventoryMovementListResponse {
  items: InventoryMovement[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface InventoryMovementListQuery {
  search?: string | null;
  productId?: string | null;
  warehouseId?: string | null;
  lotId?: string | null;
  movementTypeId?: string | null;
  movementTypeName?: MovementTypeName | null;
  userId?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  page?: number;
  limit?: number;
}

export interface ExportInventoryMovementQuery extends InventoryMovementListQuery {
  format?: 'xlsx' | 'csv';
}

export interface CreateInventoryMovementRequest {
  lotId: string;
  warehouseId: string;
  movementTypeId?: string;
  movementTypeName?: MovementTypeName;
  adjustmentDirection?: AdjustmentDirection;
  quantity: number;
  reason: string;
  notes?: string;
}

export interface InventoryStockItem {
  lotId: string;
  lotNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseStatusCode: WarehouseStatusCode;
  costPrice: number;
  manufacturingDate: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  minStockAlert: number;
  isLowStock: boolean;
  updatedAt: string;
}

export interface InventoryStockListResponse {
  items: InventoryStockItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface InventoryStockListQuery {
  search?: string | null;
  productId?: string | null;
  warehouseId?: string | null;
  lotId?: string | null;
  lowStockOnly?: boolean | null;
  page?: number;
  limit?: number;
}

export interface ProductConsolidatedStock {
  productId: string;
  productSku: string;
  productName: string;
  totalAvailable: number;
  totalReserved: number;
  lotsCount: number;
  warehousesCount: number;
  breakdown: InventoryStockItem[];
}

export interface UpdateMinStockAlertRequest {
  minStockAlert: number;
}
