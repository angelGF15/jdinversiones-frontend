import { HttpErrorResponse } from '@angular/common/http';

export type ReportDatePreset = '7d' | '30d' | 'month' | 'quarter' | 'custom';

export interface ReportDatePresetOption {
  value: ReportDatePreset;
  label: string;
}

export const REPORT_DATE_PRESETS: readonly ReportDatePresetOption[] = [
  { value: '7d', label: 'Últimos 7 días' },
  { value: '30d', label: 'Últimos 30 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Trimestre (90d)' },
  { value: 'custom', label: 'Personalizado' },
];

/**
 * Formatea una fecha local como YYYY-MM-DD (sin desfase UTC).
 */
export function formatLocalDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calcula dateFrom y dateTo (YYYY-MM-DD) para un preset estándar de reportes.
 */
export function computeDateRangeForPreset(
  preset: Exclude<ReportDatePreset, 'custom'>,
  referenceDate: Date = new Date()
): { dateFrom: string; dateTo: string } {
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const start = new Date(end);

  switch (preset) {
    case '7d':
      start.setDate(start.getDate() - 6);
      break;
    case '30d':
      start.setDate(start.getDate() - 29);
      break;
    case 'month':
      start.setDate(1);
      break;
    case 'quarter':
      start.setDate(start.getDate() - 89);
      break;
  }

  return {
    dateFrom: formatLocalDateIso(start),
    dateTo: formatLocalDateIso(end),
  };
}

/**
 * Extrae un mensaje legible desde un HttpErrorResponse de NestJS.
 */
export function extractReportErrorMessage(
  err: HttpErrorResponse | unknown,
  fallback: string
): string {
  const httpErr = err as HttpErrorResponse | null | undefined;
  const rawMessage = httpErr?.error?.message;
  if (Array.isArray(rawMessage)) {
    return rawMessage.join(' · ');
  }
  if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
    return rawMessage.trim();
  }
  if (typeof httpErr?.message === 'string' && httpErr.message.trim().length > 0 && !httpErr.status) {
    return httpErr.message.trim();
  }
  return fallback;
}

/**
 * Devuelve clases Tailwind para badges de variación porcentual positiva/negativa/neutra.
 */
export function getGrowthBadgeClasses(growthPct: number | null | undefined): string {
  if (growthPct === null || growthPct === undefined) {
    return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
  if (growthPct > 0) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  if (growthPct < 0) {
    return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

/**
 * Icono Material Symbols para tendencia de crecimiento.
 */
export function getGrowthIcon(growthPct: number | null | undefined): string {
  if (growthPct === null || growthPct === undefined || growthPct === 0) {
    return 'trending_flat';
  }
  return growthPct > 0 ? 'trending_up' : 'trending_down';
}
