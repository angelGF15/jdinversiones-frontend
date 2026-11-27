import { OrderStatusCode } from '../../../../core/models/order.models';

export interface OrderStatusVisual {
  code: OrderStatusCode | string;
  label: string;
  icon: string;
  badgeClass: string;
  dotClass: string;
}

export interface OrderOriginVisual {
  label: string;
  icon: string;
  badgeClass: string;
}

const ORDER_STATUS_VISUAL_MAP: Record<OrderStatusCode, OrderStatusVisual> = {
  pending: {
    code: 'pending',
    label: 'Pendiente',
    icon: 'schedule',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
    dotClass: 'bg-amber-500',
  },
  confirmed: {
    code: 'confirmed',
    label: 'Confirmada',
    icon: 'check_circle',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
    dotClass: 'bg-sky-500',
  },
  delivered: {
    code: 'delivered',
    label: 'Entregada',
    icon: 'local_shipping',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    dotClass: 'bg-emerald-500',
  },
  cancelled: {
    code: 'cancelled',
    label: 'Cancelada',
    icon: 'cancel',
    badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20',
    dotClass: 'bg-red-500',
  },
  quote: {
    code: 'quote',
    label: 'Cotización',
    icon: 'request_quote',
    badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
    dotClass: 'bg-violet-500',
  },
};

const VALID_TRANSITIONS_MAP: Record<OrderStatusCode, readonly OrderStatusCode[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['delivered'],
  delivered: [],
  cancelled: [],
  quote: ['cancelled'],
};

export function getOrderStatusVisual(
  statusCode: string | null | undefined,
  fallbackName?: string | null
): OrderStatusVisual {
  const normalized = (statusCode ?? '').trim().toLowerCase() as OrderStatusCode;
  const preset = ORDER_STATUS_VISUAL_MAP[normalized];
  if (preset) {
    return preset;
  }

  return {
    code: normalized || 'unknown',
    label: fallbackName || statusCode || 'Desconocido',
    icon: 'help_outline',
    badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
    dotClass: 'bg-slate-400',
  };
}

export function getValidOrderTransitions(
  statusCode: string | null | undefined
): readonly OrderStatusCode[] {
  const normalized = (statusCode ?? '').trim().toLowerCase() as OrderStatusCode;
  return VALID_TRANSITIONS_MAP[normalized] ?? [];
}

export function canTransitionOrderStatus(
  fromStatus: string | null | undefined,
  toStatus: OrderStatusCode
): boolean {
  return getValidOrderTransitions(fromStatus).includes(toStatus);
}

export function isQuoteStatus(statusCode: string | null | undefined): boolean {
  return (statusCode ?? '').trim().toLowerCase() === 'quote';
}

export function getOrderOriginVisual(
  checkoutTypeCode: string | null | undefined,
  statusCode?: string | null
): OrderOriginVisual {
  if (isQuoteStatus(statusCode)) {
    return {
      label: 'Cotización',
      icon: 'request_quote',
      badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
    };
  }

  const normalized = (checkoutTypeCode ?? '').trim().toLowerCase();
  if (normalized === 'public') {
    return {
      label: 'Web',
      icon: 'public',
      badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
    };
  }

  return {
    label: 'Admin',
    icon: 'admin_panel_settings',
    badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
  };
}

/**
 * Construye un enlace seguro `https://wa.me/...` normalizando números hondureños (8 dígitos -> +504).
 */
export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message?: string
): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 8) {
    digits = `504${digits}`;
  }
  const base = `https://wa.me/${digits}`;
  if (message && message.trim().length > 0) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

/**
 * Formatea una fecha local en `YYYY-MM-DD` sumando `offsetDays` días.
 */
export function formatDateOnlyIso(baseDate: Date = new Date(), offsetDays = 0): string {
  const date = new Date(baseDate.getTime());
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
