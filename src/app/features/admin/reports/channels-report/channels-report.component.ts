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
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import {
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../core/models/sales-channel.models';
import {
  ChannelReportItem,
  ChannelsReportFilters,
  ChannelsReportResponse,
  ReportExportFormat,
} from '../../../../core/models/report.models';
import {
  REPORT_DATE_PRESETS,
  ReportDatePreset,
  computeDateRangeForPreset,
  extractReportErrorMessage,
  getGrowthBadgeClasses,
  getGrowthIcon,
} from '../shared/report-date-presets.util';

const CHANNEL_BAR_PALETTE: readonly string[] = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-blue-500',
  'bg-pink-500',
  'bg-violet-500',
  'bg-cyan-500',
  'bg-amber-500',
  'bg-teal-500',
];

@Component({
  selector: 'app-channels-report',
  standalone: true,
  imports: [CommonModule, FormsModule, MatTooltipModule, HasPermissionDirective],
  templateUrl: './channels-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelsReportComponent implements OnInit {
  private readonly reportsService = inject(ReportsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly datePresets = REPORT_DATE_PRESETS;

  // --- Estado de carga y datos ---
  public readonly report = signal<ChannelsReportResponse | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly exportingFormat = signal<ReportExportFormat | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly dateValidationError = signal<string | null>(null);

  // --- Filtros ---
  public readonly activePreset = signal<ReportDatePreset>('30d');
  public readonly dateFrom = signal<string>(computeDateRangeForPreset('30d').dateFrom);
  public readonly dateTo = signal<string>(computeDateRangeForPreset('30d').dateTo);

  private readonly loadTrigger$ = new Subject<void>();

  // --- Derivados ---
  public readonly summary = computed(() => this.report()?.summary ?? null);
  public readonly period = computed(() => this.report()?.period ?? null);
  public readonly items = computed<ChannelReportItem[]>(() => this.report()?.items ?? []);
  public readonly isExporting = computed<boolean>(() => this.exportingFormat() !== null);
  public readonly hasCustomFilters = computed<boolean>(() => this.activePreset() !== '30d');

  public readonly historicalInactiveCount = computed<number>(
    () => this.items().filter((c) => !c.isActive).length
  );

  public ngOnInit(): void {
    this.loadTrigger$
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.reportsService.getChannelsReport(this.buildFilters()).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                extractReportErrorMessage(err, 'No se pudo cargar el reporte de canales.')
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
    this.dateValidationError.set(null);
    this.loadTrigger$.next();
  }

  public retry(): void {
    this.loadTrigger$.next();
  }

  public getChannelVisual(code: string): SalesChannelVisual {
    return getSalesChannelVisual(code);
  }

  public getChannelBarColor(code: string, index: number): string {
    switch (code.trim().toLowerCase()) {
      case 'store':
        return 'bg-indigo-500';
      case 'whatsapp':
        return 'bg-emerald-500';
      case 'facebook':
        return 'bg-blue-500';
      case 'instagram':
        return 'bg-pink-500';
      case 'other':
        return 'bg-slate-500';
      default:
        return CHANNEL_BAR_PALETTE[index % CHANNEL_BAR_PALETTE.length];
    }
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
      .exportChannelsReport(this.buildFilters(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.exportingFormat.set(null);
          this.reportsService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Reporte de canales exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.exportingFormat.set(null);
          this.snackBar.open(
            extractReportErrorMessage(err, 'No se pudo exportar el reporte de canales.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public buildFilters(): ChannelsReportFilters {
    return {
      dateFrom: this.dateFrom() || null,
      dateTo: this.dateTo() || null,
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
}
