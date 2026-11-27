export type OrderStatusCode =
  | 'pending'
  | 'confirmed'
  | 'delivered'
  | 'cancelled'
  | 'quote';

export type CheckoutTypeCode = 'public' | 'admin';

export interface OrderStatusOption {
  id: string;
  code: OrderStatusCode | string;
  name: string;
}

export interface CheckoutTypeOption {
  id: string;
  code: CheckoutTypeCode | string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface OrderPaymentMethodOption {
  id: string;
  name: string;
  instructions: string | null;
  isActive: boolean;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  customerId: string | null;
  customerName: string;
  isGuest: boolean;
  customerEmail: string | null;
  customerPhone: string | null;
  paymentMethodId: string;
  paymentMethodName: string;
  checkoutTypeId: string;
  checkoutTypeCode: CheckoutTypeCode | string;
  checkoutTypeName: string;
  statusId: string;
  statusCode: OrderStatusCode | string;
  statusName: string;
  currency: string;
  subtotal: number;
  shippingCost: number;
  discount: number;
  total: number;
  itemsCount: number;
  totalUnits: number;
  failedNotificationsCount: number;
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderListResponse {
  items: OrderListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface OrderListQuery {
  search?: string | null;
  statusCode?: OrderStatusCode | string | null;
  paymentMethodId?: string | null;
  checkoutTypeCode?: CheckoutTypeCode | string | null;
  customerId?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  page?: number;
  limit?: number;
}

export interface OrderDetailItem {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  productSlug: string | null;
  brandName: string | null;
  primaryImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  stockAvailable: number;
  hasStockIssue: boolean;
}

export interface OrderAddressSnapshot {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  addressLine: string;
  city: string;
  department: string;
  country: string;
  postalCode: string | null;
}

export interface OrderNotificationItem {
  id: string;
  orderId?: string;
  channelId: string;
  channelCode: 'email' | 'whatsapp' | string;
  channelName: string;
  recipientTypeId: string;
  recipientTypeCode: string;
  recipientTypeName: string;
  recipientContact: string;
  statusId: string;
  statusCode: 'sent' | 'failed' | string;
  statusName: string;
  sentAt: string | null;
  createdAt: string;
}

export interface RetryOrderNotificationResponse {
  sent: boolean;
  message: string;
  notification: OrderNotificationItem;
}

export interface OrderDetail extends OrderListItem {
  cartId: string | null;
  customerDocumentTypeCode: string | null;
  customerDocumentNumber: string | null;
  customerStatusCode: string | null;
  paymentMethodInstructions: string | null;
  notes: string | null;
  internalNotes: string | null;
  cancellationReason: string | null;
  statusUpdatedAt: string | null;
  statusUpdatedBy: string | null;
  statusUpdatedByName: string | null;
  items: OrderDetailItem[];
  shippingAddress: OrderAddressSnapshot | null;
  billingAddress: OrderAddressSnapshot | null;
  notifications: OrderNotificationItem[];
}

export interface UpdateOrderStatusRequest {
  statusCode: OrderStatusCode;
  cancellationReason?: string | null;
}

export interface UpdateOrderInternalNotesRequest {
  internalNotes: string | null;
}

export interface CreateQuoteItemRequest {
  productId: string;
  quantity: number;
  unitPrice?: number | null;
}

export interface CreateQuoteRequest {
  customerId?: string | null;
  paymentMethodId?: string | null;
  discount?: number;
  notes?: string | null;
  internalNotes?: string | null;
  validUntil?: string | null;
  items: CreateQuoteItemRequest[];
}
