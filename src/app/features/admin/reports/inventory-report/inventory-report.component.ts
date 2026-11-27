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
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { BrandsService } from '../../../../core/services/brands/brands.service';
import { CategoryChild } from '../../../../core/models/category.models';
import { CatalogBrand } from '../../../../core/models/brand.models';
import {
  InventoryReportFilters,
  InventoryReportItem,
  InventoryReportResponse,
  InventoryStockStatusFilter,
  ReportExportFormat,
} from '../../../../core/models/report.models';
import { extractReportErrorMessage } from '../shared/report-date-presets.util';

const VALID_STOCK_STATUSES: ReadonlySet<string> = new Set([
  'in_stock',
  'low_stock',
  'out_of_stock',
]);

@Component({
  selector: 'app-inventory-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatTooltipModule, HasPermissionDirective],
  templateUrl: './inventory-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryReportComponent implements OnInit {
  private readonly reportsService = inject(ReportsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly brandsService = inject(BrandsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  // --- Estado de carga y datos ---
  public readonly report = signal<InventoryReportResponse | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly exportingFormat = signal<ReportExportFormat | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly rangeValidationError = signal<string | null>(null);

  // --- Catálogos para filtros ---
  public readonly categories = signal<CategoryChild[]>([]);
  public readonly brands = signal<CatalogBrand[]>([]);

  // --- Filtros reactivos ---
  public readonly search = signal<string>('');
  public readonly categoryId = signal<string>('');
  public readonly brandId = signal<string>('');
  public readonly stockStatus = signal<'' | InventoryStockStatusFilter>('');
  public readonly minStock = signal<string>('');
  public readonly maxStock = signal<string>('');

  private readonly loadTrigger$ = new Subject<void>();
  private readonly searchDebounce$ = new Subject<string>();

  // --- Derivados ---
  public readonly items = computed<InventoryReportItem[]>(() => this.report()?.items ?? []);
  public readonly summary = computed(() => this.report()?.summary ?? null);
  public readonly thresholds = computed(() => this.report()?.thresholds ?? null);
  public readonly isExporting = computed<boolean>(() => this.exportingFormat() !== null);

  public readonly hasActiveFilters = computed<boolean>(
    () =>
      this.search().trim() !== '' ||
      this.categoryId() !== '' ||
      this.brandId() !== '' ||
      this.stockStatus() !== '' ||
      this.minStock().trim() !== '' ||
      this.maxStock().trim() !== ''
  );

  public ngOnInit(): void {
    this.hydrateFromQueryParams();
    this.loadFilterCatalogs();

    this.searchDebounce$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.applyFilters();
      });

    this.loadTrigger$
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.reportsService.getInventoryReport(this.buildFilters()).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                extractReportErrorMessage(err, 'No se pudo cargar el reporte de inventario.')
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
        }
      });

    this.loadTrigger$.next();
  }

  public onSearchInput(value: string): void {
    this.search.set(value);
    this.searchDebounce$.next(value);
  }

  public onCategoryChange(value: string): void {
    this.categoryId.set(value);
    this.applyFilters();
  }

  public onBrandChange(value: string): void {
    this.brandId.set(value);
    this.applyFilters();
  }

  public onStockStatusChange(value: string): void {
    const normalized = VALID_STOCK_STATUSES.has(value)
      ? (value as InventoryStockStatusFilter)
      : '';
    this.stockStatus.set(normalized);
    this.applyFilters();
  }

  public toggleQuickStatusFilter(status: InventoryStockStatusFilter): void {
    this.stockStatus.set(this.stockStatus() === status ? '' : status);
    this.applyFilters();
  }

  public onMinStockChange(value: string): void {
    this.minStock.set(value);
    this.validateStockRange();
  }

  public onMaxStockChange(value: string): void {
    this.maxStock.set(value);
    this.validateStockRange();
  }

  public applyFilters(): void {
    if (!this.validateStockRange()) {
      return;
    }
    this.syncQueryParams();
    this.loadTrigger$.next();
  }

  public clearFilters(): void {
    this.search.set('');
    this.categoryId.set('');
    this.brandId.set('');
    this.stockStatus.set('');
    this.minStock.set('');
    this.maxStock.set('');
    this.rangeValidationError.set(null);
    this.syncQueryParams();
    this.loadTrigger$.next();
  }

  public retry(): void {
    this.loadTrigger$.next();
  }

  public onExport(format: ReportExportFormat): void {
    if (this.isExporting() || !this.validateStockRange()) {
      return;
    }

    this.exportingFormat.set(format);
    this.reportsService
      .exportInventoryReport(this.buildFilters(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.exportingFormat.set(null);
          this.reportsService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Reporte de inventario exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.exportingFormat.set(null);
          this.snackBar.open(
            extractReportErrorMessage(err, 'No se pudo exportar el reporte de inventario.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public getStatusLabel(status: InventoryStockStatusFilter): string {
    switch (status) {
      case 'out_of_stock':
        return 'Agotado';
      case 'low_stock':
        return 'Stock Bajo';
      case 'in_stock':
        return 'En Stock';
    }
  }

  public getStatusBadgeClass(status: InventoryStockStatusFilter): string {
    switch (status) {
      case 'out_of_stock':
        return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30';
      case 'low_stock':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
      case 'in_stock':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    }
  }

  public getStatusIcon(status: InventoryStockStatusFilter): string {
    switch (status) {
      case 'out_of_stock':
        return 'error_outline';
      case 'low_stock':
        return 'warning_amber';
      case 'in_stock':
        return 'check_circle';
    }
  }

  public buildFilters(): InventoryReportFilters {
    const parsedMin = this.parseOptionalNumber(this.minStock());
    const parsedMax = this.parseOptionalNumber(this.maxStock());

    return {
      search: this.search().trim() || null,
      categoryId: this.categoryId() || null,
      brandId: this.brandId() || null,
      stockStatus: this.stockStatus() || null,
      minStock: parsedMin,
      maxStock: parsedMax,
    };
  }

  private hydrateFromQueryParams(): void {
    const qp = this.route.snapshot?.queryParams ?? {};
    if (typeof qp['search'] === 'string') {
      this.search.set(qp['search']);
    }
    if (typeof qp['categoryId'] === 'string') {
      this.categoryId.set(qp['categoryId']);
    }
    if (typeof qp['brandId'] === 'string') {
      this.brandId.set(qp['brandId']);
    }
    if (typeof qp['stockStatus'] === 'string' && VALID_STOCK_STATUSES.has(qp['stockStatus'])) {
      this.stockStatus.set(qp['stockStatus'] as InventoryStockStatusFilter);
    }
    if (qp['minStock'] !== undefined && qp['minStock'] !== null && String(qp['minStock']).trim() !== '') {
      this.minStock.set(String(qp['minStock']).trim());
    }
    if (qp['maxStock'] !== undefined && qp['maxStock'] !== null && String(qp['maxStock']).trim() !== '') {
      this.maxStock.set(String(qp['maxStock']).trim());
    }
  }

  private syncQueryParams(): void {
    const queryParams: Record<string, string | null> = {
      search: this.search().trim() || null,
      categoryId: this.categoryId() || null,
      brandId: this.brandId() || null,
      stockStatus: this.stockStatus() || null,
      minStock: this.minStock().trim() || null,
      maxStock: this.maxStock().trim() || null,
    };

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private validateStockRange(): boolean {
    const min = this.parseOptionalNumber(this.minStock());
    const max = this.parseOptionalNumber(this.maxStock());

    if (min !== null && min < 0) {
      this.rangeValidationError.set('El stock mínimo no puede ser negativo.');
      return false;
    }
    if (max !== null && max < 0) {
      this.rangeValidationError.set('El stock máximo no puede ser negativo.');
      return false;
    }
    if (min !== null && max !== null && min > max) {
      this.rangeValidationError.set('El stock mínimo no puede ser mayor que el stock máximo.');
      return false;
    }

    this.rangeValidationError.set(null);
    return true;
  }

  private parseOptionalNumber(raw: string): number | null {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.floor(parsed) : null;
  }

  private loadFilterCatalogs(): void {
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

    this.brandsService
      .list({ page: 1, limit: 100 })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        if (res?.items) {
          this.brands.set(res.items);
        }
      });
  }
}
