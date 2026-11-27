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
import { RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { SalesChannelsService } from '../../../../core/services/sales-channels/sales-channels.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { ProductsService } from '../../../../core/services/products/products.service';
import {
  SalesChannel,
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../core/models/sales-channel.models';
import { CategoryChild } from '../../../../core/models/category.models';
import { ProductListItem } from '../../../../core/models/product.models';
import {
  ReportExportFormat,
  SalesGroupBy,
  SalesReportFilters,
  SalesReportResponse,
  SalesSeriesPoint,
} from '../../../../core/models/report.models';
import {
  REPORT_DATE_PRESETS,
  ReportDatePreset,
  computeDateRangeForPreset,
  extractReportErrorMessage,
  getGrowthBadgeClasses,
  getGrowthIcon,
} from '../shared/report-date-presets.util';

export type SalesBreakdownTab = 'channel' | 'category' | 'product';
export type SalesChartMetric = 'revenue' | 'profit' | 'salesCount';

@Component({
  selector: 'app-sales-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatTooltipModule, HasPermissionDirective],
  templateUrl: './sales-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReportComponent implements OnInit {
  private readonly reportsService = inject(ReportsService);
  private readonly salesChannelsService = inject(SalesChannelsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly productsService = inject(ProductsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly datePresets = REPORT_DATE_PRESETS;
  public readonly groupByOptions: ReadonlyArray<{ value: SalesGroupBy; label: string }> = [
    { value: 'day', label: 'Por día' },
    { value: 'week', label: 'Por semana' },
    { value: 'month', label: 'Por mes' },
  ];

  // --- Estado de carga y datos ---
  public readonly report = signal<SalesReportResponse | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly exportingFormat = signal<ReportExportFormat | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly dateValidationError = signal<string | null>(null);

  // --- Catálogos ---
  public readonly channels = signal<SalesChannel[]>([]);
  public readonly categories = signal<CategoryChild[]>([]);
  public readonly products = signal<ProductListItem[]>([]);

  // --- Filtros ---
  public readonly activePreset = signal<ReportDatePreset>('30d');
  public readonly dateFrom = signal<string>(computeDateRangeForPreset('30d').dateFrom);
  public readonly dateTo = signal<string>(computeDateRangeForPreset('30d').dateTo);
  public readonly groupBy = signal<SalesGroupBy>('day');
  public readonly selectedChannelIds = signal<string[]>([]);
  public readonly categoryId = signal<string>('');
  public readonly productId = signal<string>('');

  // --- UI estado ---
  public readonly activeBreakdownTab = signal<SalesBreakdownTab>('channel');
  public readonly chartMetric = signal<SalesChartMetric>('revenue');
  public readonly hoveredPoint = signal<SalesSeriesPoint | null>(null);

  private readonly loadTrigger$ = new Subject<void>();

  // --- Derivados ---
  public readonly summary = computed(() => this.report()?.summary ?? null);
  public readonly period = computed(() => this.report()?.period ?? null);
  public readonly series = computed(() => this.report()?.series ?? []);
  public readonly byChannel = computed(() => this.report()?.byChannel ?? []);
  public readonly byCategory = computed(() => this.report()?.byCategory ?? []);
  public readonly byProduct = computed(() => this.report()?.byProduct ?? []);
  public readonly quotes = computed(() => this.report()?.quotes ?? null);
  public readonly isExporting = computed<boolean>(() => this.exportingFormat() !== null);

  public readonly grossMarginPct = computed<number | null>(() => {
    const sum = this.summary();
    if (!sum || sum.revenueTotal <= 0) {
      return null;
    }
    return (sum.grossProfit / sum.revenueTotal) * 100;
  });

  public readonly chartMaxValue = computed<number>(() => {
    const points = this.series();
    const metric = this.chartMetric();
    if (points.length === 0) {
      return 1;
    }
    const maxVal = Math.max(
      ...points.map((p) => {
        if (metric === 'profit') return Math.max(0, p.profit);
        if (metric === 'salesCount') return Math.max(0, p.salesCount);
        return Math.max(0, p.revenue);
      })
    );
    return maxVal > 0 ? maxVal : 1;
  });

  public readonly hasCustomFilters = computed<boolean>(
    () =>
      this.activePreset() !== '30d' ||
      this.groupBy() !== 'day' ||
      this.selectedChannelIds().length > 0 ||
      this.categoryId() !== '' ||
      this.productId() !== ''
  );

  public ngOnInit(): void {
    this.loadFilterCatalogs();

    this.loadTrigger$
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.reportsService.getSalesReport(this.buildFilters()).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                extractReportErrorMessage(err, 'No se pudo cargar el reporte de ventas.')
              );
              return of(null);
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        this.isLoading.set(false);
        if (res) {
          this.report.set(res);
          this.hoveredPoint.set(res.series.length > 0 ? res.series[res.series.length - 1] : null);
        }
      });

    this.loadTrigger$.next();
  }

  public selectPreset(preset: ReportDatePreset): void {
    this.activePreset.set(preset);
    this.dateValidationError.set(null);

    if (preset !== 'custom') {
      const range = computeDateRangeForPreset(preset);
      this.dateFrom.set(range.dateFrom);
      this.dateTo.set(range.dateTo);
      this.loadTrigger$.next();
    }
  }

  public onDateFromChange(value: string): void {
    this.dateFrom.set(value);
    this.activePreset.set('custom');
    this.validateDateRange();
  }

  public onDateToChange(value: string): void {
    this.dateTo.set(value);
    this.activePreset.set('custom');
    this.validateDateRange();
  }

  public onGroupByChange(value: SalesGroupBy): void {
    this.groupBy.set(value);
    this.applyFilters();
  }

  public isChannelSelected(channelId: string): boolean {
    return this.selectedChannelIds().includes(channelId);
  }

  public toggleChannel(channelId: string): void {
    const current = this.selectedChannelIds();
    const next = current.includes(channelId)
      ? current.filter((id) => id !== channelId)
      : [...current, channelId];
    this.selectedChannelIds.set(next);
    this.applyFilters();
  }

  public clearChannels(): void {
    if (this.selectedChannelIds().length === 0) {
      return;
    }
    this.selectedChannelIds.set([]);
    this.applyFilters();
  }

  public onCategoryChange(value: string): void {
    this.categoryId.set(value);
    this.applyFilters();
  }

  public onProductChange(value: string): void {
    this.productId.set(value);
    this.applyFilters();
  }

  public applyFilters(): void {
    if (!this.validateDateRange()) {
      return;
    }
    this.loadTrigger$.next();
  }

  public clearFilters(): void {
    const range = computeDateRangeForPreset('30d');
    this.activePreset.set('30d');
    this.dateFrom.set(range.dateFrom);
    this.dateTo.set(range.dateTo);
    this.groupBy.set('day');
    this.selectedChannelIds.set([]);
    this.categoryId.set('');
    this.productId.set('');
    this.dateValidationError.set(null);
    this.loadTrigger$.next();
  }

  public retry(): void {
    this.loadTrigger$.next();
  }

  public setBreakdownTab(tab: SalesBreakdownTab): void {
    this.activeBreakdownTab.set(tab);
  }

  public setChartMetric(metric: SalesChartMetric): void {
    this.chartMetric.set(metric);
  }

  public getPointBarHeightPct(point: SalesSeriesPoint): number {
    const max = this.chartMaxValue();
    const metric = this.chartMetric();
    const raw =
      metric === 'profit'
        ? Math.max(0, point.profit)
        : metric === 'salesCount'
          ? Math.max(0, point.salesCount)
          : Math.max(0, point.revenue);

    if (raw <= 0) {
      return 2;
    }
    return Math.max(6, Math.min(100, Math.round((raw / max) * 100)));
  }

  public getChannelVisual(code: string): SalesChannelVisual {
    return getSalesChannelVisual(code);
  }

  public getGrowthBadgeClasses(value: number | null | undefined): string {
    return getGrowthBadgeClasses(value);
  }

  public getGrowthIcon(value: number | null | undefined): string {
    return getGrowthIcon(value);
  }

  public onExport(format: ReportExportFormat): void {
    if (this.isExporting() || !this.validateDateRange()) {
      return;
    }

    this.exportingFormat.set(format);
    this.reportsService
      .exportSalesReport(this.buildFilters(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.exportingFormat.set(null);
          this.reportsService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Reporte de ventas exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.exportingFormat.set(null);
          this.snackBar.open(
            extractReportErrorMessage(err, 'No se pudo exportar el reporte de ventas.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public buildFilters(): SalesReportFilters {
    const channelIds = this.selectedChannelIds();
    return {
      dateFrom: this.dateFrom() || null,
      dateTo: this.dateTo() || null,
      groupBy: this.groupBy(),
      channelIds: channelIds.length > 0 ? channelIds : null,
      categoryId: this.categoryId() || null,
      productId: this.productId() || null,
    };
  }

  private validateDateRange(): boolean {
    const from = this.dateFrom().trim();
    const to = this.dateTo().trim();

    if (from && to && from > to) {
      this.dateValidationError.set('La fecha inicial no puede ser mayor que la fecha final.');
      return false;
    }
    this.dateValidationError.set(null);
    return true;
  }

  private loadFilterCatalogs(): void {
    this.salesChannelsService
      .list({ page: 1, limit: 100 })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        if (res?.items) {
          this.channels.set(res.items);
        }
      });

    this.categoriesService
      .list({ page: 1, limit: 100 })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        if (res?.items) {
          this.categories.set(res.items);
        }
      });

    this.productsService
      .list({ page: 1, limit: 100 })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        if (res?.items) {
          this.products.set(res.items);
        }
      });
  }
}
