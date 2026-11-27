export type CustomerStatusCode = 'active' | 'inactive' | 'blocked';
export type CustomerDeleteMode = 'inactive' | 'blocked';
export type CustomerPurchaseSource = 'sale' | 'order' | 'quote';
export type CustomerPurchasesExportFormat = 'xlsx' | 'csv';

export interface CustomerStatusOption {
  id: string;
  code: CustomerStatusCode | string;
  name: string;
}

export interface EntityTypeOption {
  id: string;
  name: 'natural' | 'juridica' | string;
  isActive: boolean;
}

export interface DocumentTypeOption {
  id: string;
  code: 'DNI' | 'RTN' | 'PASSPORT' | string;
  name: string;
  isActive: boolean;
}

export interface CustomerAddress {
  customerAddressId: string;
  addressId: string;
  label: string | null;
  isDefault: boolean;
  addressLine: string;
  city: string;
  department: string;
  country: string;
  postalCode: string | null;
  createdAt: string;
}

export interface CustomerListItem {
  id: string;
  entityId: string;
  entityTypeId: string;
  entityTypeName: string;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  fullName: string;
  documentTypeId: string | null;
  documentTypeCode: string | null;
  documentTypeName: string | null;
  documentNumber: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  statusId: string;
  statusCode: CustomerStatusCode | string;
  statusName: string;
  isLinkedToUser: boolean;
  addressesCount: number;
  salesCount: number;
  ordersCount: number;
  quotesCount: number;
  totalSpent: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends CustomerListItem {
  addresses: CustomerAddress[];
}

export interface CustomerListResponse {
  items: CustomerListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CustomerListQuery {
  search?: string;
  statusCode?: CustomerStatusCode | string;
  entityTypeId?: string;
  page?: number;
  limit?: number;
}

export interface CustomerActiveOption {
  id: string;
  fullName: string;
  entityTypeName: string;
  documentTypeCode: string | null;
  documentNumber: string | null;
  email: string | null;
  phone: string | null;
}

export interface CreateCustomerRequest {
  entityTypeId: string;
  firstName?: string | null;
  lastName?: string | null;
  businessName?: string | null;
  documentTypeId?: string | null;
  documentNumber?: string | null;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
  statusCode?: CustomerStatusCode;
}

export interface UpdateCustomerRequest {
  entityTypeId?: string;
  firstName?: string | null;
  lastName?: string | null;
  businessName?: string | null;
  documentTypeId?: string | null;
  documentNumber?: string | null;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
  clearDocument?: boolean;
  clearEmail?: boolean;
  clearPhone?: boolean;
  clearNotes?: boolean;
}

export interface CreateCustomerAddressRequest {
  addressLine: string;
  city: string;
  department: string;
  country?: string;
  postalCode?: string | null;
  label?: string | null;
  isDefault?: boolean;
}

export interface ReplaceCustomerAddressRequest {
  addressLine: string;
  city: string;
  department: string;
  country?: string;
  postalCode?: string | null;
  label?: string | null;
  isDefault?: boolean;
}

export interface CustomerPurchaseItem {
  recordId: string;
  source: CustomerPurchaseSource;
  documentNumber: string;
  operationDate: string;
  channelOrMethod: string;
  statusCode: string;
  statusName: string;
  currency: string;
  subtotal: number;
  discount: number;
  shippingCost: number;
  total: number;
  itemsCount: number;
  totalUnits: number;
  notes: string | null;
  validUntil: string | null;
}

export interface CustomerPurchaseListResponse {
  items: CustomerPurchaseItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CustomerPurchasesQuery {
  source?: CustomerPurchaseSource;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ExportCustomerPurchasesQuery extends CustomerPurchasesQuery {
  format?: CustomerPurchasesExportFormat;
}

export interface CustomerStatusVisual {
  label: string;
  badgeClass: string;
  icon: string;
}

const CUSTOMER_STATUS_VISUALS: Record<string, CustomerStatusVisual> = {
  active: {
    label: 'Activo',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    icon: 'check_circle',
  },
  inactive: {
    label: 'Inactivo',
    badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
    icon: 'pause_circle',
  },
  blocked: {
    label: 'Bloqueado',
    badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20',
    icon: 'block',
  },
};

export function getCustomerStatusVisual(statusCode?: string | null): CustomerStatusVisual {
  if (!statusCode) {
    return CUSTOMER_STATUS_VISUALS['inactive'];
  }
  const normalized = statusCode.trim().toLowerCase();
  return (
    CUSTOMER_STATUS_VISUALS[normalized] ?? {
      label: statusCode,
      badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
      icon: 'help_outline',
    }
  );
}

export function getEntityTypeLabel(entityTypeName?: string | null): string {
  if (!entityTypeName) return 'Sin tipo';
  const normalized = entityTypeName.trim().toLowerCase();
  if (normalized === 'natural') return 'Persona Natural';
  if (normalized === 'juridica') return 'Persona Jurídica';
  return entityTypeName;
}
