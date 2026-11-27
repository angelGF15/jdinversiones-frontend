import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { AuthState } from '../../../../../core/auth/auth.state';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { LotDetail, LotWarehouseStock } from '../../../../../core/models/lot.models';

@Component({
  selector: 'app-lot-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, DatePipe, MatTooltipModule, HasPermissionDirective],
  templateUrl: './lot-detail.component.html',
  styleUrls: ['./lot-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LotDetailComponent implements OnInit {
  private readonly lotsService = inject(LotsService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  public readonly lotId = signal<string>('');
  public readonly lot = signal<LotDetail | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  public readonly canViewWarehouses = computed<boolean>(() =>
    this.authState.hasPermission('WAREHOUSE_VIEW')
  );

  public readonly canViewMovements = computed<boolean>(() =>
    this.authState.hasPermission('INVENTORY_VIEW')
  );

  /** Valorización total del lote en stock disponible (totalQuantityAvailable * costPrice). */
  public readonly totalValuation = computed<number>(() => {
    const current = this.lot();
    if (!current) return 0;
    return Number(current.totalQuantityAvailable ?? 0) * Number(current.costPrice ?? 0);
  });

  /** Margen bruto real del lote vs PVP referencial del producto. */
  public readonly grossMarginPercent = computed<number | null>(() => {
    const current = this.lot();
    if (!current || current.productPrice === undefined || current.productPrice === null || current.productPrice <= 0) {
      return null;
    }
    return ((current.productPrice - current.costPrice) / current.productPrice) * 100;
  });

  ngOnInit(): void {
    const id =
      this.route.snapshot.paramMap?.get('id') ??
      this.route.snapshot.params?.['id'] ??
      '';
    this.lotId.set(id);

    if (id) {
      this.loadDetail(id);
    } else {
      this.errorMessage.set('Identificador de lote inválido.');
    }
  }

  public loadDetail(id: string = this.lotId()): void {
    if (!id) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.lotsService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.isLoading.set(false);
          this.lot.set(detail);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          const msg =
            err.status === 404
              ? 'El lote solicitado no existe o no fue encontrado.'
              : Array.isArray(err.error?.message)
                ? err.error.message.join(' · ')
                : (err.error?.message ?? 'Ocurrió un error al cargar el detalle del lote.');
          this.errorMessage.set(msg);
        },
      });
  }

  public getStockValuation(stock: LotWarehouseStock): number {
    const cost = this.lot()?.costPrice ?? 0;
    return Number(stock.quantityAvailable ?? 0) * Number(cost);
  }

  /**
   * Formatea fechas YYYY-MM-DD sin desfase por zona horaria (UTC vs local).
   */
  public formatDateOnly(dateStr: string | null | undefined): string {
    if (!dateStr) return 'No especificada';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    return dateStr;
  }

  public getWarehouseStatusClass(code: string): string {
    switch ((code || '').toLowerCase()) {
      case 'active':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20';
      case 'maintenance':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
    }
  }
}
