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
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { BrandsService } from '../../../../core/services/brands/brands.service';
import { CategoryChild } from '../../../../core/models/category.models';
import { CatalogBrand } from '../../../../core/models/brand.models';
import {
  NoMovementProductItem,
  ProductPerformanceItem,
  ProductsReportFilters,
  ProductsReportResponse,
  ProductsSortBy,
  ReportExportFormat,
} from '../../../../core/models/report.models';
import {
  REPORT_DATE_PRESETS,
  ReportDatePreset,
  computeDateRangeForPreset,
  extractReportErrorMessage,
} from '../shared/report-date-presets.util';

export type ProductsReportTab = 'top-selling' | 'least-selling' | 'no-movement';

@Component({
  selector: 'app-products-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatTooltipModule, HasPermissionDirective],
  templateUrl: './products-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsReportComponent implements OnInit {
  private readonly reportsService = inject(ReportsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly brandsService = inject(BrandsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly datePresets = REPORT_DATE_PRESETS;

  // --- Estado de carga y datos ---
  public readonly report = signal<ProductsReportResponse | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly exportingFormat = signal<ReportExportFormat | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly validationError = signal<string | null>(null);

  // --- Catálogos ---
  public readonly categories = signal<CategoryChild[]>([]);
  public readonly brands = signal<CatalogBrand[]>([]);

  // --- Filtros ---
  public readonly activePreset = signal<ReportDatePreset>('30d');
  public readonly dateFrom = signal<string>(computeDateRangeForPreset('30d').dateFrom);
  public readonly dateTo = signal<string>(computeDateRangeForPreset('30d').dateTo);
  public readonly categoryId = signal<string>('');
  public readonly brandId = signal<string>('');
  public readonly sortBy = signal<ProductsSortBy>('revenue');
  public readonly noMovementDaysInput = signal<string>('');

  // --- Pestaña activa ---
  public readonly activeTab = signal<ProductsReportTab>('top-selling');

  private readonly loadTrigger$ = new Subject<void>();

  // --- Derivados ---
  public readonly summary = computed(() => this.report()?.summary ?? null);
  public readonly thresholds = computed(() => this.report()?.thresholds ?? null);
  public readonly appliedNoMovementDays = computed(
    () => this.report()?.appliedNoMovementDays ?? this.thresholds()?.noMovementThresholdDays ?? 30
  );
  public readonly topSelling = computed<ProductPerformanceItem[]>(
    () => this.report()?.topSelling ?? []
  );
  public readonly leastSelling = computed<ProductPerformanceItem[]>(
    () => this.report()?.leastSelling ?? []
  );
  public readonly noMovement = computed<NoMovementProductItem[]>(
    () => this.report()?.noMovement ?? []
  );
  public readonly isExporting = computed<boolean>(() => this.exportingFormat() !== null);

  public readonly totalRetainedCostValue = computed<number>(() =>
    this.noMovement().reduce((acc, item) => acc + (item.costValue ?? 0), 0)
  );

  public readonly hasCustomFilters = computed<boolean>(
    () =>
      this.activePreset() !== '30d' ||
      this.categoryId() !== '' ||
      this.brandId() !== '' ||
      this.sortBy() !== 'revenue' ||
      this.noMovementDaysInput().trim() !== ''
  );

  public ngOnInit(): void {
    this.hydrateFromQueryParams();
    this.loadFilterCatalogs();

    this.loadTrigger$
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.reportsService.getProductsReport(this.buildFilters()).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                extractReportErrorMessage(err, 'No se pudo cargar el reporte de productos.')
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

  public selectPreset(preset: ReportDatePreset): void {
    this.activePreset.set(preset);
    this.validationError.set(null);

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
    this.validateInputs();
  }

  public onDateToChange(value: string): void {
    this.dateTo.set(value);
    this.activePreset.set('custom');
    this.validateInputs();
  }

  public onCategoryChange(value: string): void {
    this.categoryId.set(value);
    this.applyFilters();
  }

  public onBrandChange(value: string): void {
    this.brandId.set(value);
    this.applyFilters();
  }

  public onSortByChange(value: ProductsSortBy): void {
    this.sortBy.set(value);
    this.applyFilters();
  }

  public onNoMovementDaysChange(value: string): void {
    this.noMovementDaysInput.set(value);
    this.validateInputs();
  }

  public setActiveTab(tab: ProductsReportTab): void {
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  public applyFilters(): void {
    if (!this.validateInputs()) {
      return;
    }
    this.loadTrigger$.next();
  }

  public clearFilters(): void {
    const range = computeDateRangeForPreset('30d');
    this.activePreset.set('30d');
    this.dateFrom.set(range.dateFrom);
    this.dateTo.set(range.dateTo);
    this.categoryId.set('');
    this.brandId.set('');
    this.sortBy.set('revenue');
    this.noMovementDaysInput.set('');
    this.validationError.set(null);
    this.loadTrigger$.next();
  }

  public retry(): void {
    this.loadTrigger$.next();
  }

  public onExport(format: ReportExportFormat): void {
    if (this.isExporting() || !this.validateInputs()) {
      return;
    }

    this.exportingFormat.set(format);
    this.reportsService
      .exportProductsReport(this.buildFilters(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.exportingFormat.set(null);
          this.reportsService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Reporte de productos exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.exportingFormat.set(null);
          this.snackBar.open(
            extractReportErrorMessage(err, 'No se pudo exportar el reporte de productos.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public buildFilters(): ProductsReportFilters {
    const parsedDays = this.parseNoMovementDays();
    return {
      dateFrom: this.dateFrom() || null,
      dateTo: this.dateTo() || null,
      categoryId: this.categoryId() || null,
      brandId: this.brandId() || null,
      sortBy: this.sortBy(),
      noMovementDays: parsedDays,
    };
  }

  private hydrateFromQueryParams(): void {
    const qp = this.route.snapshot?.queryParams ?? {};
    const tabParam = typeof qp['tab'] === 'string' ? qp['tab'].trim().toLowerCase() : '';
    if (tabParam === 'no-movement' || tabParam === 'no_movement') {
      this.activeTab.set('no-movement');
    } else if (tabParam === 'least-selling' || tabParam === 'least_selling') {
      this.activeTab.set('least-selling');
    } else if (tabParam === 'top-selling' || tabParam === 'top_selling') {
      this.activeTab.set('top-selling');
    }

    if (typeof qp['categoryId'] === 'string') {
      this.categoryId.set(qp['categoryId']);
    }
    if (typeof qp['brandId'] === 'string') {
      this.brandId.set(qp['brandId']);
    }
    if (qp['sortBy'] === 'units' || qp['sortBy'] === 'revenue') {
      this.sortBy.set(qp['sortBy']);
    }
    if (
      qp['noMovementDays'] !== undefined &&
      qp['noMovementDays'] !== null &&
      String(qp['noMovementDays']).trim() !== ''
    ) {
      this.noMovementDaysInput.set(String(qp['noMovementDays']).trim());
    }
  }

  private validateInputs(): boolean {
    const from = this.dateFrom().trim();
    const to = this.dateTo().trim();

    if (from && to && from > to) {
      this.validationError.set('La fecha inicial no puede ser mayor que la fecha final.');
      return false;
    }

    const rawDays = String(this.noMovementDaysInput() ?? '').trim();
    if (rawDays !== '') {
      const parsed = Number(rawDays);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
        this.validationError.set('Los días sin movimiento deben ser un número entre 1 y 3650.');
        return false;
      }
    }

    this.validationError.set(null);
    return true;
  }

  private parseNoMovementDays(): number | null {
    const raw = String(this.noMovementDaysInput() ?? '').trim();
    if (!raw) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : null;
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
