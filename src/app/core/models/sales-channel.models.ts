export const SYSTEM_SALES_CHANNEL_CODES = [
  'store',
  'whatsapp',
  'facebook',
  'instagram',
  'other',
] as const;

export type SystemSalesChannelCode = (typeof SYSTEM_SALES_CHANNEL_CODES)[number];

export interface SalesChannelVisual {
  icon: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
  label: string;
}

const SYSTEM_CHANNEL_VISUALS: Record<SystemSalesChannelCode, SalesChannelVisual> = {
  store: {
    icon: 'storefront',
    colorClass: 'text-indigo-600 dark:text-indigo-400',
    bgClass: 'bg-indigo-50 dark:bg-indigo-500/10',
    borderClass: 'border-indigo-200 dark:border-indigo-500/20',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20',
    label: 'Tienda Física',
  },
  whatsapp: {
    icon: 'chat',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-50 dark:bg-emerald-500/10',
    borderClass: 'border-emerald-200 dark:border-emerald-500/20',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20',
    label: 'WhatsApp',
  },
  facebook: {
    icon: 'public',
    colorClass: 'text-blue-600 dark:text-blue-400',
    bgClass: 'bg-blue-50 dark:bg-blue-500/10',
    borderClass: 'border-blue-200 dark:border-blue-500/20',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20',
    label: 'Facebook',
  },
  instagram: {
    icon: 'photo_camera',
    colorClass: 'text-pink-600 dark:text-pink-400',
    bgClass: 'bg-pink-50 dark:bg-pink-500/10',
    borderClass: 'border-pink-200 dark:border-pink-500/20',
    badgeClass:
      'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-500/10 dark:text-pink-300 dark:border-pink-500/20',
    label: 'Instagram',
  },
  other: {
    icon: 'cell_tower',
    colorClass: 'text-slate-600 dark:text-slate-400',
    bgClass: 'bg-slate-100 dark:bg-slate-800',
    borderClass: 'border-slate-200 dark:border-slate-700',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    label: 'Otros',
  },
};

const CUSTOM_CHANNEL_PALETTE: ReadonlyArray<Omit<SalesChannelVisual, 'label'>> = [
  {
    icon: 'campaign',
    colorClass: 'text-violet-600 dark:text-violet-400',
    bgClass: 'bg-violet-50 dark:bg-violet-500/10',
    borderClass: 'border-violet-200 dark:border-violet-500/20',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20',
  },
  {
    icon: 'language',
    colorClass: 'text-cyan-600 dark:text-cyan-400',
    bgClass: 'bg-cyan-50 dark:bg-cyan-500/10',
    borderClass: 'border-cyan-200 dark:border-cyan-500/20',
    badgeClass:
      'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:border-cyan-500/20',
  },
  {
    icon: 'local_mall',
    colorClass: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-50 dark:bg-amber-500/10',
    borderClass: 'border-amber-200 dark:border-amber-500/20',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20',
  },
  {
    icon: 'hub',
    colorClass: 'text-teal-600 dark:text-teal-400',
    bgClass: 'bg-teal-50 dark:bg-teal-500/10',
    borderClass: 'border-teal-200 dark:border-teal-500/20',
    badgeClass:
      'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/10 dark:text-teal-300 dark:border-teal-500/20',
  },
  {
    icon: 'store_mall_directory',
    colorClass: 'text-orange-600 dark:text-orange-400',
    bgClass: 'bg-orange-50 dark:bg-orange-500/10',
    borderClass: 'border-orange-200 dark:border-orange-500/20',
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20',
  },
  {
    icon: 'sell',
    colorClass: 'text-rose-600 dark:text-rose-400',
    bgClass: 'bg-rose-50 dark:bg-rose-500/10',
    borderClass: 'border-rose-200 dark:border-rose-500/20',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20',
  },
];

/**
 * Indica si el código corresponde a uno de los 5 canales base protegidos del sistema.
 */
export function isSystemSalesChannelCode(code: string | null | undefined): boolean {
  if (!code) {
    return false;
  }
  const normalized = code.trim().toLowerCase();
  return (SYSTEM_SALES_CHANNEL_CODES as readonly string[]).includes(normalized);
}

/**
 * Devuelve la identidad visual (icono Material, clases Tailwind y etiqueta)
 * para los 5 canales del sistema y una paleta determinística para canales personalizados.
 */
export function getSalesChannelVisual(code: string | null | undefined): SalesChannelVisual {
  const raw = (code ?? '').trim();
  const normalized = raw.toLowerCase();

  if (normalized in SYSTEM_CHANNEL_VISUALS) {
    return SYSTEM_CHANNEL_VISUALS[normalized as SystemSalesChannelCode];
  }

  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }

  const palette = CUSTOM_CHANNEL_PALETTE[hash % CUSTOM_CHANNEL_PALETTE.length];
  return {
    ...palette,
    label: raw || 'Canal personalizado',
  };
}

export interface SalesChannel {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  isSystem?: boolean;
  salesCount?: number;
  totalRevenue?: number;
  hasSales?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalesChannelListResponse {
  items: SalesChannel[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SalesChannelListQuery {
  search?: string | null;
  isActive?: boolean | null;
  page?: number;
  limit?: number;
}

export interface CreateSalesChannelRequest {
  name: string;
  code: string;
  isActive?: boolean;
}

export interface UpdateSalesChannelRequest {
  name?: string;
  code?: string;
  isActive?: boolean;
}

export interface SetSalesChannelStatusRequest {
  isActive: boolean;
}
