import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, forkJoin, of } from 'rxjs';

import { AuthState } from '../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { CatalogBrand } from '../../../core/models/brand.models';
import { CategoryChild } from '../../../core/models/category.models';
import {
  CategoryDistributionItem,
  ChannelShareMetric,
  DashboardAlert,
  DashboardMetrics,
  DashboardMetricsFilters,
  DashboardSummary,
  MonthlyTrendPoint,
  ReportExportFormat,
} from '../../../core/models/report.models';
import { SalesChannel } from '../../../core/models/sales-channel.models';
import { BrandsService } from '../../../core/services/brands/brands.service';
import { CategoriesService } from '../../../core/services/categories/categories.service';
import { DashboardService } from '../../../core/services/dashboard/dashboard.service';
import { SalesChannelsService } from '../../../core/services/sales-channels/sales-channels.service';

export type DashboardDatePreset = '7d' | '30d' | 'month' | 'quarter' | 'custom';
export type ProductRankingTab = 'top' | 'least' | 'no_movement';

export interface DashboardKpiCard {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  badgeText?: string;
  badgeTone?: 'positive' | 'negative' | 'neutral';
  icon: string;
  colorClass: string;
  borderClass: string;
  isDanger?: boolean;
  route: string;
  queryParams?: Record<string, string>;
}

export interface DonutSlice {
  channelId: string;
  channelName: string;
  isActive: boolean;
  sharePct: number;
  revenue: number;
  salesCount: number;
  color: string;
  strokeDasharray: string;
  strokeDashoffset: string;
}

export interface TrendBarItem {
  month: string;
  label: string;
  revenue: number;
  profit: number;
  salesCount: number;
  unitsSold: number;
  revenueHeightPct: number;
  profitHeightPct: number;
  x: number;
  width: number;
  revenueY: number;
  revenueHeight: number;
  profitY: number;
  profitHeight: number;
}

const DONUT_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#64748b',
];

const CATEGORY_BAR_CLASSES = [
  'bg-primary',
  'bg-cyan-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-violet-500',
  'bg-rose-500',
];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    HasPermissionDirective,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  public readonly authState = inject(AuthState);
  private readonly dashboardService = inject(DashboardService);
  private readonly salesChannelsService = inject(SalesChannelsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly brandsService = inject(BrandsService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly datePresets: ReadonlyArray<{ id: DashboardDatePreset; label: string }> = [
    { id: '7d', label: 'Últimos 7 días' },
    { id: '30d', label: 'Últimos 30 días' },
    { id: 'month', label: 'Mes actual' },
    { id: 'quarter', label: 'Trimestre' },
    { id: 'custom', label: 'Personalizado' },
  ];

  // --- Signals de datos y estado ---
  public readonly summary = signal<DashboardSummary | null>(null);
  public readonly metrics = signal<DashboardMetrics | null>(null);
  public readonly isInitialLoading = signal<boolean>(true);
  public readonly isRefreshing = signal<boolean>(false);
  public readonly isFilteringMetrics = signal<boolean>(false);
  public readonly isExportingFormat = signal<ReportExportFormat | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly metricsErrorMessage = signal<string | null>(null);

  // --- Catálogos de filtros ---
  public readonly channels = signal<SalesChannel[]>([]);
  public readonly categories = signal<CategoryChild[]>([]);
  public readonly brands = signal<CatalogBrand[]>([]);

  // --- Estado de filtros de métricas ---
  public readonly activePreset = signal<DashboardDatePreset>('30d');
  public readonly dateFrom = signal<string>('');
  public readonly dateTo = signal<string>('');
  public readonly selectedChannelIds = signal<string[]>([]);
  public readonly selectedCategoryIds = signal<string[]>([]);
  public readonly selectedBrandIds = signal<string[]>([]);
  public readonly activeProductTab = signal<ProductRankingTab>('top');

  public readonly currentFilters = computed<DashboardMetricsFilters>(() => ({
    dateFrom: this.dateFrom() || null,
    dateTo: this.dateTo() || null,
    channelIds: this.selectedChannelIds().length > 0 ? this.selectedChannelIds() : null,
    categoryIds: this.selectedCategoryIds().length > 0 ? this.selectedCategoryIds() : null,
    brandIds: this.selectedBrandIds().length > 0 ? this.selectedBrandIds() : null,
  }));

  public readonly hasActiveFilters = computed<boolean>(
    () =>
      this.activePreset() !== '30d' ||
      this.selectedChannelIds().length > 0 ||
      this.selectedCategoryIds().length > 0 ||
      this.selectedBrandIds().length > 0
  );

  // --- KPIs en tiempo real (5 cards principales) ---
  public readonly kpiCards = computed<DashboardKpiCard[]>(() => {
    const s = this.summary();
    if (!s) {
      return [];
    }

    const k = s.kpis;
    const growth = k.monthlySalesGrowthPct;
    const growthBadge =
      growth === null || growth === undefined
        ? 'Sin comparativo'
        : `${growth >= 0 ? '+' : ''}${growth.toFixed(1)}% vs. mes ant.`;
    const growthTone: 'positive' | 'negative' | 'neutral' =
      growth === null || growth === undefined
        ? 'neutral'
        : growth >= 0
          ? 'positive'
          : 'negative';

    return [
      {
        id: 'active_products',
        title: 'Productos Activos',
        value: this.formatNumber(k.activeProducts),
        subtitle: `${this.formatNumber(k.totalProducts)} registrados en catálogo`,
        icon: 'inventory_2',
        colorClass: 'text-emerald-500 dark:text-emerald-400',
        borderClass: 'border-emerald-500/30',
        route: '/admin/inventory/products',
      },
      {
        id: 'out_of_stock',
        title: 'Productos Agotados',
        value: this.formatNumber(k.outOfStockCount),
        subtitle:
          k.outOfStockCount > 0
            ? `${this.formatNumber(k.lowStockCount)} con stock bajo`
            : `Sin agotados • ${this.formatNumber(k.lowStockCount)} stock bajo`,
        icon: k.outOfStockCount > 0 ? 'error_outline' : 'check_circle_outline',
        colorClass:
          k.outOfStockCount > 0
            ? 'text-danger'
            : 'text-emerald-500 dark:text-emerald-400',
        borderClass:
          k.outOfStockCount > 0 ? 'border-danger/40' : 'border-emerald-500/30',
        isDanger: k.outOfStockCount > 0,
        route: '/admin/reports/inventory',
        queryParams: { stockStatus: 'out_of_stock' },
      },
      {
        id: 'available_stock',
        title: 'Inventario Disponible',
        value: `${this.formatNumber(k.availableUnits)} uds`,
        subtitle: `${this.formatNumber(k.activeWarehouses)} almacenes activos • ${this.formatNumber(k.reservedUnits)} reservadas`,
        icon: 'warehouse',
        colorClass: 'text-cyan-500 dark:text-cyan-400',
        borderClass: 'border-cyan-500/30',
        route: '/admin/reports/inventory',
      },
      {
        id: 'inventory_value',
        title: 'Valor Total del Inventario',
        value: this.formatHnl(k.inventoryCostValue),
        subtitle: `Comercial: ${this.formatHnl(k.inventoryCommercialValue)}`,
        icon: 'account_balance_wallet',
        colorClass: 'text-amber-500 dark:text-amber-400',
        borderClass: 'border-amber-500/30',
        route: '/admin/reports/inventory',
      },
      {
        id: 'monthly_sales',
        title: 'Ventas del Mes (HNL)',
        value: this.formatHnl(k.monthlySalesRevenue),
        subtitle: `${this.formatNumber(k.monthlySalesCount)} ventas confirmadas`,
        badgeText: growthBadge,
        badgeTone: growthTone,
        icon: 'payments',
        colorClass: 'text-primary',
        borderClass: 'border-primary/30',
        route: '/admin/reports/sales',
      },
    ];
  });

  public readonly sortedCategoryDistribution = computed<CategoryDistributionItem[]>(() => {
    const items = this.summary()?.categoryDistribution ?? [];
    return [...items].sort((a, b) => b.sharePct - a.sharePct);
  });

  public readonly prioritizedAlerts = computed<DashboardAlert[]>(() => {
    const alerts = this.summary()?.alerts ?? [];
    const priorityOrder: Record<DashboardAlert['type'], number> = {
      out_of_stock: 0,
      low_stock: 1,
      no_movement: 2,
    };
    return [...alerts].sort((a, b) => priorityOrder[a.type] - priorityOrder[b.type]);
  });

  public readonly trendBars = computed<TrendBarItem[]>(() => {
    const points: MonthlyTrendPoint[] = this.metrics()?.monthlyTrend ?? [];
    if (points.length === 0) {
      return [];
    }

    const maxVal = Math.max(
      1,
      ...points.map((p) => Math.max(p.revenue ?? 0, p.profit ?? 0))
    );
    const chartTop = 16;
    const chartHeight = 148;
    const totalWidth = 600;
    const slotWidth = totalWidth / points.length;
    const barWidth = Math.max(12, Math.min(28, slotWidth * 0.56));

    return points.map((p, index) => {
      const revenueHeightPct = Math.max(0, Math.min(100, ((p.revenue ?? 0) / maxVal) * 100));
      const profitHeightPct = Math.max(0, Math.min(100, ((p.profit ?? 0) / maxVal) * 100));
      const revenueHeight = (revenueHeightPct / 100) * chartHeight;
      const profitHeight = (profitHeightPct / 100) * chartHeight;
      const x = index * slotWidth + (slotWidth - barWidth) / 2;

      return {
        month: p.month,
        label: p.label,
        revenue: p.revenue ?? 0,
        profit: p.profit ?? 0,
        salesCount: p.salesCount ?? 0,
        unitsSold: p.unitsSold ?? 0,
        revenueHeightPct,
        profitHeightPct,
        x,
        width: barWidth,
        revenueY: chartTop + (chartHeight - revenueHeight),
        revenueHeight,
        profitY: chartTop + (chartHeight - profitHeight),
        profitHeight,
      };
    });
  });

  public readonly hasTrendSales = computed<boolean>(() =>
    this.trendBars().some((b) => b.revenue > 0 || b.salesCount > 0)
  );

  public readonly channelDonutSlices = computed<DonutSlice[]>(() => {
    const channels: ChannelShareMetric[] = this.metrics()?.channelShare ?? [];
    if (channels.length === 0) {
      return [];
    }

    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    let accumulated = 0;

    return channels.map((ch, idx) => {
      const pct = Math.max(0, Math.min(100, ch.sharePct ?? 0));
      const segmentLength = (pct / 100) * circumference;
      const slice: DonutSlice = {
        channelId: ch.channelId,
        channelName: ch.channelName,
        isActive: ch.isActive,
        sharePct: pct,
        revenue: ch.revenue ?? 0,
        salesCount: ch.salesCount ?? 0,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        strokeDasharray: `${segmentLength.toFixed(2)} ${circumference.toFixed(2)}`,
        strokeDashoffset: `${(-accumulated).toFixed(2)}`,
      };
      accumulated += segmentLength;
      return slice;
    });
  });

  ngOnInit(): void {
    this.applyPresetDates('30d');
    this.loadFilterCatalogs();
    this.loadDashboardData(false);
  }

  /**
   * Recarga manualmente el resumen y las métricas en paralelo.
   */
  public refreshMetrics(): void {
    this.loadDashboardData(true);
  }

  /**
   * Reintenta la carga inicial tras un error.
   */
  public retryLoad(): void {
    this.loadDashboardData(false);
  }

  /**
   * Aplica un preset rápido de rango de fechas y recarga las métricas.
   */
  public selectDatePreset(preset: DashboardDatePreset): void {
    this.activePreset.set(preset);
    if (preset === 'custom') {
      return;
    }
    this.applyPresetDates(preset);
    this.reloadMetricsOnly();
  }

  public onDateRangeChange(field: 'from' | 'to', value: string): void {
    this.activePreset.set('custom');
    if (field === 'from') {
      this.dateFrom.set(value);
    } else {
      this.dateTo.set(value);
    }
    this.reloadMetricsOnly();
  }

  public onMultiFilterChange(
    kind: 'channels' | 'categories' | 'brands',
    values: string[]
  ): void {
    const clean = values ?? [];
    if (kind === 'channels') {
      this.selectedChannelIds.set(clean);
    } else if (kind === 'categories') {
      this.selectedCategoryIds.set(clean);
    } else {
      this.selectedBrandIds.set(clean);
    }
    this.reloadMetricsOnly();
  }

  public clearFilters(): void {
    this.selectedChannelIds.set([]);
    this.selectedCategoryIds.set([]);
    this.selectedBrandIds.set([]);
    this.activePreset.set('30d');
    this.applyPresetDates('30d');
    this.reloadMetricsOnly();
  }

  public setProductTab(tab: ProductRankingTab): void {
    this.activeProductTab.set(tab);
  }

  public exportMetrics(format: ReportExportFormat): void {
    if (this.isExportingFormat()) {
      return;
    }
    this.isExportingFormat.set(format);

    this.dashboardService
      .exportMetrics(this.currentFilters(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isExportingFormat.set(null);
          this.dashboardService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Exportación ${format.toUpperCase()} generada (${filename}).`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'center', verticalPosition: 'bottom' }
          );
        },
        error: () => {
          this.isExportingFormat.set(null);
          this.snackBar.open(
            'No se pudo generar la exportación de métricas.',
            'Cerrar',
            { duration: 4000, horizontalPosition: 'center', verticalPosition: 'bottom' }
          );
        },
      });
  }

  public navigateToKpi(kpi: DashboardKpiCard): void {
    this.router.navigate([kpi.route], {
      queryParams: kpi.queryParams,
    });
  }

  public navigateToAlert(alert: DashboardAlert): void {
    if (alert.type === 'no_movement') {
      this.router.navigate(['/admin/reports/products'], {
        queryParams: { tab: 'no-movement', search: alert.sku },
      });
      return;
    }
    this.router.navigate(['/admin/reports/inventory'], {
      queryParams: {
        stockStatus: alert.type === 'out_of_stock' ? 'out_of_stock' : 'low_stock',
        search: alert.sku,
      },
    });
  }

  public navigateToRoute(path: string, queryParams?: Record<string, string>): void {
    this.router.navigate([path], { queryParams });
  }

  public getCategoryBarClass(index: number): string {
    return CATEGORY_BAR_CLASSES[index % CATEGORY_BAR_CLASSES.length];
  }

  public getAlertContainerClass(severity: DashboardAlert['severity']): string {
    if (severity === 'danger') {
      return 'dash-alert-item-danger';
    }
    if (severity === 'warning') {
      return 'dash-alert-item-warning';
    }
    return 'dash-alert-item-info';
  }

  public getAlertIcon(severity: DashboardAlert['severity']): string {
    if (severity === 'danger') {
      return 'error_outline';
    }
    if (severity === 'warning') {
      return 'warning';
    }
    return 'schedule';
  }

  public getAlertBadgeLabel(type: DashboardAlert['type']): string {
    if (type === 'out_of_stock') {
      return 'Agotado';
    }
    if (type === 'low_stock') {
      return 'Stock bajo';
    }
    return 'Sin movimiento';
  }

  public formatHnl(value: number | null | undefined): string {
    const safe = Number.isFinite(value) ? Number(value) : 0;
    const fixed = Math.abs(safe).toFixed(2);
    const [integerPart, decimalPart] = fixed.split('.');
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const sign = safe < 0 ? '-' : '';
    return `${sign}L ${formattedInteger}.${decimalPart}`;
  }

  public formatNumber(value: number | null | undefined): string {
    const safe = Number.isFinite(value) ? Math.round(Number(value)) : 0;
    return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  private loadFilterCatalogs(): void {
    const channels$ = this.authState.hasPermission('SALES_CHANNEL_VIEW')
      ? this.salesChannelsService.listActive().pipe(catchError(() => of([])))
      : of([]);
    const categories$ = this.authState.hasPermission('CATEGORY_VIEW')
      ? this.categoriesService.listParents().pipe(catchError(() => of([])))
      : of([]);
    const brands$ = this.authState.hasPermission('BRAND_VIEW')
      ? this.brandsService.listActive().pipe(catchError(() => of([])))
      : of([]);

    forkJoin({ channels: channels$, categories: categories$, brands: brands$ })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ channels, categories, brands }) => {
        this.channels.set(channels);
        this.categories.set(categories);
        this.brands.set(brands);
      });
  }

  private loadDashboardData(isManualRefresh: boolean): void {
    if (!this.authState.hasPermission('DASHBOARD_VIEW')) {
      this.isInitialLoading.set(false);
      this.isRefreshing.set(false);
      return;
    }

    if (isManualRefresh) {
      this.isRefreshing.set(true);
    } else {
      this.isInitialLoading.set(true);
    }
    this.errorMessage.set(null);
    this.metricsErrorMessage.set(null);

    forkJoin({
      summary: this.dashboardService.getSummary(),
      metrics: this.dashboardService.getMetrics(this.currentFilters()),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ summary, metrics }) => {
          this.summary.set(summary);
          this.metrics.set(metrics);
          this.isInitialLoading.set(false);
          this.isRefreshing.set(false);

          if (isManualRefresh) {
            this.snackBar.open('Métricas sincronizadas en tiempo real.', 'Cerrar', {
              duration: 3000,
              horizontalPosition: 'center',
              verticalPosition: 'bottom',
            });
          }
        },
        error: () => {
          this.isInitialLoading.set(false);
          this.isRefreshing.set(false);
          this.errorMessage.set(
            'No se pudieron cargar los datos del dashboard. Verifica tu conexión e intenta nuevamente.'
          );
          if (isManualRefresh) {
            this.snackBar.open('Error al sincronizar el dashboard.', 'Cerrar', {
              duration: 3500,
              horizontalPosition: 'center',
              verticalPosition: 'bottom',
            });
          }
        },
      });
  }

  private reloadMetricsOnly(): void {
    if (!this.authState.hasPermission('DASHBOARD_VIEW')) {
      return;
    }

    this.isFilteringMetrics.set(true);
    this.metricsErrorMessage.set(null);

    this.dashboardService
      .getMetrics(this.currentFilters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (metrics) => {
          this.metrics.set(metrics);
          this.isFilteringMetrics.set(false);
        },
        error: () => {
          this.isFilteringMetrics.set(false);
          this.metricsErrorMessage.set(
            'No se pudieron actualizar las métricas para el filtro seleccionado.'
          );
        },
      });
  }

  private applyPresetDates(preset: Exclude<DashboardDatePreset, 'custom'>): void {
    const today = new Date();
    const toStr = this.toIsoDate(today);
    let fromDate: Date;

    if (preset === '7d') {
      fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    } else if (preset === '30d') {
      fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
    } else if (preset === 'month') {
      fromDate = new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      // quarter: últimos 90 días / inicio de trimestre
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
      fromDate = new Date(today.getFullYear(), quarterStartMonth, 1);
    }

    this.dateFrom.set(this.toIsoDate(fromDate));
    this.dateTo.set(toStr);
  }

  private toIsoDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
