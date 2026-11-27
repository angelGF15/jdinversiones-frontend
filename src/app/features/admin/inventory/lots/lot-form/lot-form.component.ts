import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  computed,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { LotsService } from '../../../../../core/services/lots/lots.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import {
  CreateLotRequest,
  LotDetail,
  LotDistributionInput,
  UpdateLotRequest,
} from '../../../../../core/models/lot.models';
import { ProductListItem } from '../../../../../core/models/product.models';
import { Warehouse } from '../../../../../core/models/warehouse.models';
import { FormActionsDockComponent } from '../../../../../shared/components/form-actions-dock/form-actions-dock.component';
import { LotDistributionEditorComponent } from '../components/lot-distribution-editor/lot-distribution-editor.component';

@Component({
  selector: 'app-lot-form',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatTooltipModule,
    FormActionsDockComponent,
    LotDistributionEditorComponent,
  ],
  templateUrl: './lot-form.component.html',
  styleUrls: ['./lot-form.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LotFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly lotsService = inject(LotsService);
  private readonly productsService = inject(ProductsService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  private readonly distributionEditor = viewChild(LotDistributionEditorComponent);

  // --- Signals de Estado ---
  public readonly isEditMode = signal<boolean>(false);
  public readonly lotId = signal<string | null>(null);
  public readonly lot = signal<LotDetail | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos (Modo Creación) ---
  public readonly availableProducts = signal<ProductListItem[]>([]);
  public readonly activeWarehouses = signal<Warehouse[]>([]);
  public readonly catalogsLoaded = signal<boolean>(false);
  public readonly productSearchTerm = signal<string>('');

  // --- Estado de Distribución y Controles ---
  public readonly distributions = signal<LotDistributionInput[]>([]);
  public readonly isDistributionValid = signal<boolean>(true);
  private readonly formValueTick = signal<number>(0);

  private baselineFormJson = '';
  private originalCostPrice: number | null = null;
  private originalManufacturingDate: string | null = null;

  public readonly form = this.fb.group({
    productId: ['', [Validators.required]],
    lotNumber: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    costPrice: [
      null as number | null,
      [Validators.required, Validators.min(0), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    ],
    manufacturingDate: [''],
    initialReason: ['', [Validators.maxLength(150)]],
  });

  /** Indica si existe al menos un almacén principal activo. */
  public readonly hasMainActiveWarehouse = computed<boolean>(() =>
    this.activeWarehouses().some((w) => w.isMain && w.statusCode === 'active')
  );

  /** Alerta preventiva cuando no hay almacén principal activo en creación. */
  public readonly showMissingMainWarehouseBanner = computed<boolean>(
    () => !this.isEditMode() && this.catalogsLoaded() && !this.hasMainActiveWarehouse()
  );

  /** Lista filtrada de productos permitidos (excluye descontinuados, prioriza activos). */
  public readonly filteredProducts = computed<ProductListItem[]>(() => {
    const term = this.productSearchTerm().trim().toLowerCase();
    const eligible = this.availableProducts()
      .filter((p) => (p.statusCode || '').toLowerCase() !== 'discontinued')
      .sort((a, b) => {
        const aActive = (a.statusCode || '').toLowerCase() === 'active' ? 0 : 1;
        const bActive = (b.statusCode || '').toLowerCase() === 'active' ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;
        return a.name.localeCompare(b.name);
      });

    if (!term) return eligible;
    return eligible.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term)
    );
  });

  /** Producto seleccionado en modo creación. */
  public readonly selectedProduct = computed<ProductListItem | null>(() => {
    this.formValueTick();
    const prodId = this.form.controls.productId.value;
    if (!prodId) return null;
    return this.availableProducts().find((p) => p.id === prodId) ?? null;
  });

  /** Costo unitario numérico actual del formulario para cálculos reactivos. */
  public readonly currentCostPrice = computed<number | null>(() => {
    this.formValueTick();
    const raw = this.form.controls.costPrice.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  });

  /** Margen bruto estimado del lote frente al PVP referencial del producto. */
  public readonly estimatedMarginPercent = computed<number | null>(() => {
    const cost = this.currentCostPrice();
    if (cost === null || cost < 0) return null;

    const pvp = this.isEditMode()
      ? (this.lot()?.productPrice ?? null)
      : (this.selectedProduct()?.price ?? null);

    if (pvp === null || pvp === undefined || pvp <= 0) return null;
    return ((pvp - cost) / pvp) * 100;
  });

  /** Controla si el formulario y distribuciones permiten envío. */
  public readonly canSubmitForm = computed<boolean>(() => {
    this.formValueTick();
    if (this.isLoading() || this.isSubmitting()) return false;
    if (!this.form.valid) return false;
    if (this.isEditMode()) return true;
    return this.hasMainActiveWarehouse() && this.isDistributionValid();
  });

  public readonly isCostLocked = computed<boolean>(
    () => this.isEditMode() && Boolean(this.lot()?.hasMovements)
  );

  ngOnInit(): void {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formValueTick.update((v) => v + 1));

    const idParam =
      this.route.snapshot.paramMap?.get('id') ??
      this.route.snapshot.params?.['id'] ??
      null;

    if (idParam) {
      this.isEditMode.set(true);
      this.lotId.set(idParam);
      this.form.controls.productId.clearValidators();
      this.form.controls.productId.updateValueAndValidity({ emitEvent: false });
      this.loadLotDetail(idParam);
    } else {
      this.captureBaseline();
      this.loadCreateCatalogs();
    }
  }

  private loadCreateCatalogs(): void {
    this.warehousesService
      .listActive()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (warehouses) => {
          this.activeWarehouses.set(warehouses || []);
          this.catalogsLoaded.set(true);
        },
        error: () => {
          this.activeWarehouses.set([]);
          this.catalogsLoaded.set(true);
          this.errorMessage.set('No se pudieron cargar los almacenes activos.');
        },
      });

    this.productsService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.availableProducts.set(res.items || []);
        },
        error: () => {
          this.errorMessage.set('No se pudo cargar el catálogo de productos.');
        },
      });
  }

  public loadLotDetail(id: string): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.lotsService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.isLoading.set(false);
          this.lot.set(detail);
          this.originalCostPrice = detail.costPrice;
          this.originalManufacturingDate = detail.manufacturingDate ?? null;

          this.form.patchValue({
            productId: detail.productId,
            lotNumber: detail.lotNumber,
            costPrice: detail.costPrice,
            manufacturingDate: detail.manufacturingDate ?? '',
            initialReason: '',
          });

          if (detail.hasMovements) {
            this.form.controls.costPrice.disable({ emitEvent: false });
          } else {
            this.form.controls.costPrice.enable({ emitEvent: false });
          }

          this.captureBaseline();
          this.formValueTick.update((v) => v + 1);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          const msg =
            err.status === 404
              ? 'El lote solicitado no existe.'
              : this.extractErrorMessage(err, 'Ocurrió un error al cargar el detalle del lote.');
          this.errorMessage.set(msg);
        },
      });
  }

  private captureBaseline(): void {
    this.baselineFormJson = JSON.stringify(this.form.getRawValue());
  }

  public onProductSearchChange(term: string): void {
    this.productSearchTerm.set(term);
  }

  public applySuggestedCost(): void {
    const refCost = this.selectedProduct()?.costPrice;
    if (refCost === null || refCost === undefined) return;
    this.form.controls.costPrice.setValue(refCost);
    this.form.controls.costPrice.markAsDirty();
    this.form.controls.costPrice.markAsTouched();
    this.formValueTick.update((v) => v + 1);
  }

  public clearManufacturingDate(): void {
    this.form.controls.manufacturingDate.setValue('');
    this.form.controls.manufacturingDate.markAsDirty();
    this.form.controls.manufacturingDate.markAsTouched();
    this.formValueTick.update((v) => v + 1);
  }

  public onDistributionsChange(items: LotDistributionInput[]): void {
    this.distributions.set(items);
  }

  public onDistributionValidityChange(valid: boolean): void {
    this.isDistributionValid.set(valid);
  }

  public isDirty(): boolean {
    if (JSON.stringify(this.form.getRawValue()) !== this.baselineFormJson) return true;
    if (!this.isEditMode() && this.distributions().length > 0) return true;
    return false;
  }

  public discard(): void {
    this.errorMessage.set(null);

    if (this.isEditMode() && this.lot()) {
      const current = this.lot()!;
      this.form.reset({
        productId: current.productId,
        lotNumber: current.lotNumber,
        costPrice: current.costPrice,
        manufacturingDate: current.manufacturingDate ?? '',
        initialReason: '',
      });
      if (current.hasMovements) {
        this.form.controls.costPrice.disable({ emitEvent: false });
      }
      this.captureBaseline();
    } else {
      this.form.reset({
        productId: '',
        lotNumber: '',
        costPrice: null,
        manufacturingDate: '',
        initialReason: '',
      });
      this.distributions.set([]);
      this.isDistributionValid.set(true);
      this.distributionEditor()?.reset();
      this.captureBaseline();
    }

    this.formValueTick.update((v) => v + 1);
  }

  public onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.distributionEditor()?.markAllAsTouched();
      return;
    }

    if (!this.isEditMode()) {
      if (!this.hasMainActiveWarehouse()) {
        this.errorMessage.set(
          'Debe existir al menos un almacén activo marcado como principal antes de registrar un lote.'
        );
        return;
      }

      if (!this.isDistributionValid()) {
        this.distributionEditor()?.markAllAsTouched();
        return;
      }
    }

    this.errorMessage.set(null);

    if (this.isEditMode()) {
      this.handleEditSubmit();
    } else {
      this.handleCreateSubmit();
    }
  }

  private handleCreateSubmit(): void {
    const raw = this.form.getRawValue();
    const dist = this.distributions();
    const trimmedDate = raw.manufacturingDate?.trim() || '';
    const trimmedReason = raw.initialReason?.trim() || '';

    const payload: CreateLotRequest = {
      productId: raw.productId!,
      lotNumber: raw.lotNumber!.trim(),
      costPrice: Number(raw.costPrice),
      ...(trimmedDate ? { manufacturingDate: trimmedDate } : {}),
      ...(trimmedReason ? { initialReason: trimmedReason } : {}),
      ...(dist.length > 0 ? { distributions: dist } : {}),
    };

    this.isSubmitting.set(true);

    this.lotsService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.isSubmitting.set(false);
          this.snackBar.open(`Lote "${created.lotNumber}" registrado exitosamente.`, 'Cerrar', {
            duration: 3500,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
          this.router.navigate(['/admin/inventory/lots']);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          this.handleHttpError(err, 'Ocurrió un error al registrar el lote.');
        },
      });
  }

  private handleEditSubmit(): void {
    const id = this.lotId();
    const current = this.lot();
    if (!id || !current) return;

    const raw = this.form.getRawValue();
    const payload: UpdateLotRequest = {
      lotNumber: raw.lotNumber!.trim(),
    };

    // Inmutabilidad de costPrice: omitir si hasMovements === true o si no cambió
    if (!current.hasMovements && raw.costPrice !== null && raw.costPrice !== undefined) {
      const nextCost = Number(raw.costPrice);
      if (nextCost !== this.originalCostPrice) {
        payload.costPrice = nextCost;
      }
    }

    // Limpieza explícita de manufacturingDate con null cuando existía y se borró
    const nextDate = raw.manufacturingDate?.trim() ? raw.manufacturingDate.trim() : null;
    if (this.originalManufacturingDate !== null && nextDate === null) {
      payload.manufacturingDate = null;
    } else if (nextDate !== null && nextDate !== this.originalManufacturingDate) {
      payload.manufacturingDate = nextDate;
    }

    this.isSubmitting.set(true);

    this.lotsService
      .update(id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isSubmitting.set(false);
          this.lot.set(updated);
          this.snackBar.open(`Lote "${updated.lotNumber}" actualizado exitosamente.`, 'Cerrar', {
            duration: 3500,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
          this.router.navigate(['/admin/inventory/lots']);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          this.handleHttpError(err, 'Ocurrió un error al actualizar el lote.');
        },
      });
  }

  private handleHttpError(err: HttpErrorResponse, defaultMsg: string): void {
    const msg = this.extractErrorMessage(err, defaultMsg);

    if (err.status === 409) {
      const lower = msg.toLowerCase();
      if (
        lower.includes('número') ||
        lower.includes('ya existe un lote') ||
        lower.includes('lot_number') ||
        lower.includes('lotnumber')
      ) {
        this.form.controls.lotNumber.setErrors({ serverConflict: msg });
        this.form.controls.lotNumber.markAsTouched();
      } else if (lower.includes('costo') || lower.includes('inmutable')) {
        this.form.controls.costPrice.setErrors({ serverConflict: msg });
        this.form.controls.costPrice.markAsTouched();
      }
    }

    this.errorMessage.set(msg);
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    return Array.isArray(err.error?.message)
      ? err.error.message.join(' · ')
      : (err.error?.message ?? fallback);
  }

  public formatDateOnly(dateStr: string | null | undefined): string {
    if (!dateStr) return 'No especificada';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    return dateStr;
  }
}
