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
import { ActivatedRoute, RouterModule } from '@angular/router';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, merge, of, switchMap } from 'rxjs';

import { AuthState } from '../../../../../core/auth/auth.state';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { InventoryMovementsService } from '../../../../../core/services/inventory-movements/inventory-movements.service';
import {
  CreateSaleItemRequest,
  CreateSaleRequest,
  SaleCustomerOption,
  SaleDetail,
} from '../../../../../core/models/sale.models';
import { OrderDetail } from '../../../../../core/models/order.models';
import {
  SalesChannel,
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../../core/models/sales-channel.models';
import { Warehouse } from '../../../../../core/models/warehouse.models';
import { ProductListItem } from '../../../../../core/models/product.models';
import { InventoryStockItem } from '../../../../../core/models/inventory-movement.models';
import { FormActionsDockComponent } from '../../../../../shared/components/form-actions-dock/form-actions-dock.component';
import {
  QuoteCreateDialogComponent,
  QuoteCreateDialogData,
  QuoteCreateDialogResult,
  QuotePrefillItem,
} from '../../../orders/dialogs/quote-create-dialog/quote-create-dialog.component';

export interface SaleItemFormGroup {
  productId: FormControl<string>;
  lotId: FormControl<string | null>;
  quantity: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
}

export interface WarehouseProductOption {
  productId: string;
  sku: string;
  name: string;
  price: number;
  availableStock: number;
  lots: InventoryStockItem[];
}

export interface SaleLineStatus {
  subtotal: number;
  availableForSelection: number;
  requestedTotal: number;
  exceedsStock: boolean;
  stockErrorMessage: string | null;
  selectedLot: InventoryStockItem | null;
  selectedProduct: WarehouseProductOption | null;
}

function positiveIntegerValidator(control: AbstractControl): ValidationErrors | null {
  const raw = control.value;
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { integer: true };
  }
  return null;
}

@Component({
  selector: 'app-sale-register',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormActionsDockComponent,
  ],
  templateUrl: './sale-register.component.html',
  styleUrls: ['./sale-register.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaleRegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authState = inject(AuthState);
  private readonly salesService = inject(SalesService);
  private readonly ordersService = inject(OrdersService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly productsService = inject(ProductsService);
  private readonly inventoryMovementsService = inject(InventoryMovementsService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  // --- Estado general ---
  public readonly isLoadingCatalogs = signal<boolean>(true);
  public readonly isLoadingStock = signal<boolean>(false);
  public readonly isSubmitting = signal<boolean>(false);
  public readonly isSearchingCustomers = signal<boolean>(false);
  public readonly isDownloadingQuotePdf = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly infoNotice = signal<string | null>(null);
  public readonly completedSale = signal<SaleDetail | null>(null);
  public readonly createdQuote = signal<OrderDetail | null>(null);
  public readonly sourceOrder = signal<OrderDetail | null>(null);

  // --- Catálogos ---
  public readonly activeWarehouses = signal<Warehouse[]>([]);
  public readonly activeChannels = signal<SalesChannel[]>([]);
  public readonly activeProducts = signal<ProductListItem[]>([]);
  public readonly activeCustomers = signal<SaleCustomerOption[]>([]);
  public readonly selectedCustomer = signal<SaleCustomerOption | null>(null);
  public readonly customerSearchTerm = signal<string>('');
  public readonly warehouseStockItems = signal<InventoryStockItem[]>([]);
  public readonly productSearchTerm = signal<string>('');

  // --- Control de cambios para Zoneless computed() ---
  private readonly formTick = signal<number>(0);
  private readonly customerSearchSubject = new Subject<string>();
  private pendingOrderPrefill: OrderDetail | null = null;
  private hasAppliedOrderPrefill = false;
  private defaultWarehouseId = '';
  private defaultChannelId = '';
  private defaultSaleDate = '';

  // --- Información del vendedor (solo lectura desde AuthState) ---
  public readonly sellerFullName = computed<string>(
    () => this.authState.fullName() || this.authState.userEmail() || 'Usuario autenticado'
  );
  public readonly sellerEmail = computed<string>(() => this.authState.userEmail());

  public readonly displayedCustomers = computed<SaleCustomerOption[]>(() => {
    const list = this.activeCustomers();
    const current = this.selectedCustomer();
    if (!current || list.some((c) => c.id === current.id)) {
      return list;
    }
    return [current, ...list];
  });

  // --- Formulario Reactivo ---
  public readonly form = this.fb.group({
    warehouseId: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    channelId: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    customerId: new FormControl<string | null>(null),
    saleDate: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    discount: new FormControl<number | null>(0, {
      validators: [
        Validators.min(0),
        Validators.pattern(/^\d+(\.\d{1,2})?$/),
      ],
    }),
    observations: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(500)],
    }),
    items: this.fb.array<FormGroup<SaleItemFormGroup>>([]),
  });

  public get itemsArray(): FormArray<FormGroup<SaleItemFormGroup>> {
    return this.form.controls.items;
  }

  // --- Computados de Catálogo y Stock ---
  public readonly hasActiveWarehouses = computed<boolean>(
    () => this.activeWarehouses().length > 0
  );

  public readonly hasActiveChannels = computed<boolean>(
    () => this.activeChannels().length > 0
  );

  public readonly selectedWarehouse = computed<Warehouse | null>(() => {
    this.formTick();
    const id = this.form.controls.warehouseId.value;
    if (!id) return null;
    return this.activeWarehouses().find((w) => w.id === id) ?? null;
  });

  public readonly selectedChannel = computed<SalesChannel | null>(() => {
    this.formTick();
    const id = this.form.controls.channelId.value;
    if (!id) return null;
    return this.activeChannels().find((c) => c.id === id) ?? null;
  });

  /**
   * Productos activos con stock disponible > 0 en el almacén seleccionado,
   * agrupados con sus lotes ordenados PEPS/FIFO (más antiguo primero).
   */
  public readonly warehouseProducts = computed<WarehouseProductOption[]>(() => {
    const products = this.activeProducts();
    const stockRows = this.warehouseStockItems();

    const activeProductMap = new Map<string, ProductListItem>();
    for (const p of products) {
      if ((p.statusCode || '').toLowerCase() === 'active') {
        activeProductMap.set(p.id, p);
      }
    }

    const grouped = new Map<string, InventoryStockItem[]>();
    for (const row of stockRows) {
      if (row.quantityAvailable <= 0) continue;
      if (!activeProductMap.has(row.productId)) continue;
      const existing = grouped.get(row.productId);
      if (existing) {
        existing.push(row);
      } else {
        grouped.set(row.productId, [row]);
      }
    }

    const options: WarehouseProductOption[] = [];
    for (const [productId, lots] of grouped.entries()) {
      const product = activeProductMap.get(productId);
      if (!product) continue;

      const sortedLots = [...lots].sort((a, b) => {
        const aDate = a.manufacturingDate ?? '9999-12-31';
        const bDate = b.manufacturingDate ?? '9999-12-31';
        if (aDate !== bDate) return aDate.localeCompare(bDate);
        if (a.updatedAt !== b.updatedAt) return a.updatedAt.localeCompare(b.updatedAt);
        return a.lotNumber.localeCompare(b.lotNumber);
      });

      const availableStock = sortedLots.reduce((sum, l) => sum + l.quantityAvailable, 0);
      if (availableStock <= 0) continue;

      options.push({
        productId,
        sku: product.sku,
        name: product.name,
        price: Number(product.price) || 0,
        availableStock,
        lots: sortedLots,
      });
    }

    return options.sort((a, b) => a.name.localeCompare(b.name));
  });

  public readonly warehouseProductMap = computed<Map<string, WarehouseProductOption>>(() => {
    const map = new Map<string, WarehouseProductOption>();
    for (const opt of this.warehouseProducts()) {
      map.set(opt.productId, opt);
    }
    return map;
  });

  public readonly filteredWarehouseProducts = computed<WarehouseProductOption[]>(() => {
    const term = this.productSearchTerm().trim().toLowerCase();
    const all = this.warehouseProducts();
    if (!term) return all;
    return all.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term)
    );
  });

  /** Estado y validación reactiva de stock por cada línea del FormArray. */
  public readonly lineStatuses = computed<SaleLineStatus[]>(() => {
    this.formTick();
    const productMap = this.warehouseProductMap();
    const controls = this.itemsArray.controls;

    // Acumular cantidades solicitadas por producto y por (producto, lote)
    const productRequestedTotals = new Map<string, number>();
    const lotRequestedTotals = new Map<string, number>();

    for (const group of controls) {
      const prodId = group.controls.productId.value;
      const lotId = this.normalizeLotId(group.controls.lotId.value);
      const qty = Number(group.controls.quantity.value);

      if (!prodId || !Number.isFinite(qty) || qty <= 0) continue;

      productRequestedTotals.set(prodId, (productRequestedTotals.get(prodId) ?? 0) + qty);
      if (lotId) {
        const lotKey = `${prodId}::${lotId}`;
        lotRequestedTotals.set(lotKey, (lotRequestedTotals.get(lotKey) ?? 0) + qty);
      }
    }

    return controls.map((group) => {
      const prodId = group.controls.productId.value;
      const lotId = this.normalizeLotId(group.controls.lotId.value);
      const rawQty = group.controls.quantity.value;
      const rawPrice = group.controls.unitPrice.value;

      const qty = rawQty !== null && rawQty !== undefined ? Number(rawQty) : 0;
      const price = rawPrice !== null && rawPrice !== undefined ? Number(rawPrice) : 0;
      const subtotal =
        Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price >= 0
          ? this.roundCurrency(qty * price)
          : 0;

      const product = prodId ? (productMap.get(prodId) ?? null) : null;
      if (!product) {
        return {
          subtotal,
          availableForSelection: 0,
          requestedTotal: 0,
          exceedsStock: false,
          stockErrorMessage: null,
          selectedLot: null,
          selectedProduct: null,
        };
      }

      const selectedLot = lotId
        ? (product.lots.find((l) => l.lotId === lotId) ?? null)
        : null;

      const totalForProduct = productRequestedTotals.get(prodId) ?? 0;

      if (lotId && selectedLot) {
        const lotKey = `${prodId}::${lotId}`;
        const totalForLot = lotRequestedTotals.get(lotKey) ?? 0;
        const exceedsLot = Number.isFinite(qty) && qty > 0 && totalForLot > selectedLot.quantityAvailable;
        const exceedsProd = Number.isFinite(qty) && qty > 0 && totalForProduct > product.availableStock;

        let stockErrorMessage: string | null = null;
        if (exceedsLot) {
          stockErrorMessage = `Stock insuficiente en lote ${selectedLot.lotNumber} (disponible: ${selectedLot.quantityAvailable}, solicitado: ${totalForLot}).`;
        } else if (exceedsProd) {
          stockErrorMessage = `Stock total del producto excedido en este almacén (disponible: ${product.availableStock}, solicitado: ${totalForProduct}).`;
        }

        return {
          subtotal,
          availableForSelection: selectedLot.quantityAvailable,
          requestedTotal: totalForLot,
          exceedsStock: exceedsLot || exceedsProd,
          stockErrorMessage,
          selectedLot,
          selectedProduct: product,
        };
      }

      const exceedsProd = Number.isFinite(qty) && qty > 0 && totalForProduct > product.availableStock;
      const stockErrorMessage = exceedsProd
        ? `Stock insuficiente en almacén (disponible: ${product.availableStock}, solicitado: ${totalForProduct}).`
        : null;

      return {
        subtotal,
        availableForSelection: product.availableStock,
        requestedTotal: totalForProduct,
        exceedsStock: exceedsProd,
        stockErrorMessage,
        selectedLot: null,
        selectedProduct: product,
      };
    });
  });

  // --- Totales computados ---
  public readonly subtotal = computed<number>(() => {
    const sum = this.lineStatuses().reduce((acc, line) => acc + line.subtotal, 0);
    return this.roundCurrency(sum);
  });

  public readonly totalUnits = computed<number>(() => {
    this.formTick();
    return this.itemsArray.controls.reduce((acc, g) => {
      const q = Number(g.controls.quantity.value);
      return acc + (Number.isFinite(q) && q > 0 ? Math.floor(q) : 0);
    }, 0);
  });

  public readonly discountAmount = computed<number>(() => {
    this.formTick();
    const raw = this.form.controls.discount.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') return 0;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? this.roundCurrency(num) : 0;
  });

  public readonly discountExceedsSubtotal = computed<boolean>(() => {
    this.formTick();
    const raw = this.form.controls.discount.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') return false;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return false;
    return num > this.subtotal();
  });

  public readonly totalAmount = computed<number>(() => {
    const diff = this.subtotal() - this.discountAmount();
    return this.roundCurrency(Math.max(0, diff));
  });

  public readonly hasStockConflict = computed<boolean>(() =>
    this.lineStatuses().some((status) => status.exceedsStock)
  );

  public readonly isSaleValid = computed<boolean>(() => {
    this.formTick();
    if (!this.hasActiveWarehouses() || !this.hasActiveChannels()) return false;
    if (this.itemsArray.length === 0) return false;
    if (!this.form.valid) return false;
    if (this.hasStockConflict()) return false;
    if (this.discountExceedsSubtotal()) return false;
    return true;
  });

  public readonly canSubmitForm = computed<boolean>(() => {
    if (this.isLoadingCatalogs() || this.isLoadingStock() || this.isSubmitting()) return false;
    if (this.completedSale() !== null) return false;
    return this.isSaleValid();
  });

  public readonly canCreateQuote = computed<boolean>(() => {
    this.formTick();
    if (this.isLoadingCatalogs() || this.isSubmitting()) return false;
    if (this.completedSale() !== null) return false;
    if (this.itemsArray.length === 0) return false;
    if (this.discountExceedsSubtotal() || this.form.controls.discount.invalid) return false;
    return this.itemsArray.controls.every(
      (g) =>
        g.controls.productId.valid &&
        g.controls.quantity.valid &&
        g.controls.unitPrice.valid
    );
  });

  public readonly isDirty = computed<boolean>(() => {
    this.formTick();
    if (this.itemsArray.length > 1) return true;
    const first = this.itemsArray.at(0);
    if (first && (first.controls.productId.value !== '' || (first.controls.quantity.value ?? 1) !== 1)) {
      return true;
    }
    if (this.form.controls.customerId.value !== null) return true;
    if ((this.form.controls.discount.value ?? 0) > 0) return true;
    if (this.form.controls.observations.value.trim().length > 0) return true;
    if (this.defaultWarehouseId && this.form.controls.warehouseId.value !== this.defaultWarehouseId) {
      return true;
    }
    if (this.defaultChannelId && this.form.controls.channelId.value !== this.defaultChannelId) {
      return true;
    }
    return false;
  });

  public ngOnInit(): void {
    this.defaultSaleDate = this.formatDateTimeLocal(new Date());
    this.form.controls.saleDate.setValue(this.defaultSaleDate, { emitEvent: false });
    this.addItem(false);

    merge(this.form.valueChanges, this.form.statusChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.bumpTick());

    this.customerSearchSubject
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((term) => {
          this.isSearchingCustomers.set(true);
          return this.salesService.getActiveCustomers(term, 50).pipe(
            catchError(() => of([] as SaleCustomerOption[]))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((list) => {
        this.isSearchingCustomers.set(false);
        this.activeCustomers.set(list || []);
      });

    this.loadInitialCatalogs();
    this.loadActiveCustomers();

    const fromOrderId =
      this.route.snapshot.queryParamMap?.get('fromOrderId') ??
      this.route.snapshot.queryParams?.['fromOrderId'];
    if (typeof fromOrderId === 'string' && fromOrderId.trim().length > 0) {
      this.loadOrderForPrefill(fromOrderId.trim());
    }
  }

  public getChannelVisual(code: string | null | undefined): SalesChannelVisual {
    return getSalesChannelVisual(code);
  }

  public selectChannel(channelId: string): void {
    if (this.isSubmitting()) return;
    this.form.controls.channelId.setValue(channelId);
    this.form.controls.channelId.markAsDirty();
    this.form.controls.channelId.markAsTouched();
    this.bumpTick();
  }

  public onWarehouseChange(warehouseId: string): void {
    this.errorMessage.set(null);
    this.infoNotice.set(null);
    this.form.controls.warehouseId.setValue(warehouseId);
    this.form.controls.warehouseId.markAsTouched();
    this.loadWarehouseStock(warehouseId, true);
  }

  public onProductSearchChange(term: string): void {
    this.productSearchTerm.set(term);
  }

  public onCustomerSearchChange(term: string): void {
    this.customerSearchTerm.set(term);
    this.customerSearchSubject.next(term);
  }

  public onCustomerSelected(rawCustomerId: string): void {
    const normalized = rawCustomerId.trim() || null;
    this.form.controls.customerId.setValue(normalized);
    this.form.controls.customerId.markAsDirty();
    const found = normalized
      ? (this.displayedCustomers().find((c) => c.id === normalized) ?? null)
      : null;
    this.selectedCustomer.set(found);
    this.bumpTick();
  }

  public clearCustomer(): void {
    this.form.controls.customerId.setValue(null);
    this.selectedCustomer.set(null);
    this.customerSearchTerm.set('');
    this.bumpTick();
  }

  public onCreateQuote(): void {
    if (!this.canCreateQuote()) {
      this.itemsArray.controls.forEach((g) => g.markAllAsTouched());
      this.bumpTick();
      return;
    }

    const raw = this.form.getRawValue();
    const productMap = this.warehouseProductMap();
    const catalogMap = new Map(this.activeProducts().map((p) => [p.id, p]));

    const items: QuotePrefillItem[] = raw.items.map((item) => {
      const whProd = productMap.get(item.productId);
      const catProd = catalogMap.get(item.productId);
      return {
        productId: item.productId,
        productSku: whProd?.sku ?? catProd?.sku,
        productName: whProd?.name ?? catProd?.name ?? 'Producto',
        quantity: Math.floor(Number(item.quantity)),
        unitPrice: this.roundCurrency(Number(item.unitPrice)),
      };
    });

    const dialogData: QuoteCreateDialogData = {
      mode: 'confirm',
      customerId: raw.customerId || null,
      customerName: this.selectedCustomer()?.fullName ?? null,
      discount: this.discountAmount(),
      initialNotes: raw.observations.trim() || null,
      items,
    };

    const dialogRef = this.dialog.open(QuoteCreateDialogComponent, {
      width: '580px',
      maxWidth: '95vw',
      data: dialogData,
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result: QuoteCreateDialogResult | null) => {
        if (result?.order) {
          this.createdQuote.set(result.order);
        }
      });
  }

  public onRedownloadQuotePdf(quote: OrderDetail): void {
    if (this.isDownloadingQuotePdf()) return;
    this.isDownloadingQuotePdf.set(true);

    this.salesService
      .downloadQuotePdf(quote.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isDownloadingQuotePdf.set(false);
          this.salesService.triggerFileDownload(blob, filename);
        },
        error: (err: HttpErrorResponse) => {
          this.isDownloadingQuotePdf.set(false);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'No se pudo descargar el PDF de la cotización.')
          );
        },
      });
  }

  /**
   * Devuelve la lista de productos filtrada garantizando que el producto
   * actualmente seleccionado en esa fila siga visible aunque el filtro de texto cambie.
   */
  public getOptionsForRow(index: number): WarehouseProductOption[] {
    const filtered = this.filteredWarehouseProducts();
    const row = this.itemsArray.at(index);
    const currentId = row?.controls.productId.value;
    if (!currentId) return filtered;

    if (filtered.some((p) => p.productId === currentId)) {
      return filtered;
    }
    const selected = this.warehouseProductMap().get(currentId);
    return selected ? [selected, ...filtered] : filtered;
  }

  public getLotsForRow(index: number): InventoryStockItem[] {
    const row = this.itemsArray.at(index);
    const prodId = row?.controls.productId.value;
    if (!prodId) return [];
    return this.warehouseProductMap().get(prodId)?.lots ?? [];
  }

  public addItem(markTouched = false): void {
    const group = this.fb.group<SaleItemFormGroup>({
      productId: new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      lotId: new FormControl<string | null>(null),
      quantity: new FormControl<number | null>(1, {
        validators: [Validators.required, Validators.min(1), positiveIntegerValidator],
      }),
      unitPrice: new FormControl<number | null>(0, {
        validators: [
          Validators.required,
          Validators.min(0),
          Validators.pattern(/^\d+(\.\d{1,2})?$/),
        ],
      }),
    });

    if (markTouched) {
      group.markAsUntouched();
    }

    this.itemsArray.push(group);
    this.bumpTick();
  }

  public removeItem(index: number): void {
    if (this.itemsArray.length <= 1) {
      const only = this.itemsArray.at(0);
      only.reset({
        productId: '',
        lotId: null,
        quantity: 1,
        unitPrice: 0,
      });
      this.bumpTick();
      return;
    }

    this.itemsArray.removeAt(index);
    this.bumpTick();
  }

  public onProductSelected(index: number, productId: string): void {
    const row = this.itemsArray.at(index);
    if (!row) return;

    row.controls.lotId.setValue(null);

    if (!productId) {
      row.controls.unitPrice.setValue(0);
      row.controls.quantity.setValue(1);
      this.bumpTick();
      return;
    }

    const product = this.warehouseProductMap().get(productId);
    if (product) {
      row.controls.unitPrice.setValue(this.roundCurrency(product.price));
      const currentQty = row.controls.quantity.value;
      if (currentQty === null || currentQty === undefined || currentQty < 1) {
        row.controls.quantity.setValue(1);
      }
    }

    row.controls.unitPrice.markAsDirty();
    this.bumpTick();
  }

  public onLotSelected(index: number, rawLotId: string): void {
    const row = this.itemsArray.at(index);
    if (!row) return;
    const normalized = this.normalizeLotId(rawLotId);
    row.controls.lotId.setValue(normalized);
    row.controls.lotId.markAsDirty();
    this.bumpTick();
  }

  public resetForm(): void {
    this.errorMessage.set(null);
    this.infoNotice.set(null);
    this.createdQuote.set(null);
    this.productSearchTerm.set('');
    this.customerSearchTerm.set('');
    this.selectedCustomer.set(null);

    this.defaultSaleDate = this.formatDateTimeLocal(new Date());

    this.itemsArray.clear();
    this.addItem(false);

    this.form.patchValue({
      warehouseId: this.defaultWarehouseId,
      channelId: this.defaultChannelId,
      customerId: null,
      saleDate: this.defaultSaleDate,
      discount: 0,
      observations: '',
    });

    this.form.markAsPristine();
    this.form.markAsUntouched();

    if (this.defaultWarehouseId) {
      this.loadWarehouseStock(this.defaultWarehouseId, false);
    }

    this.bumpTick();
  }

  public startNewSale(): void {
    this.completedSale.set(null);
    this.resetForm();
  }

  public onSubmit(): void {
    this.errorMessage.set(null);

    if (this.form.invalid || this.hasStockConflict() || this.discountExceedsSubtotal()) {
      this.form.markAllAsTouched();
      this.itemsArray.controls.forEach((g) => g.markAllAsTouched());
      this.bumpTick();

      if (this.hasStockConflict()) {
        this.errorMessage.set(
          'Revisa las cantidades ingresadas: una o más líneas superan el stock disponible.'
        );
      } else if (this.discountExceedsSubtotal()) {
        this.errorMessage.set(
          'El descuento global no puede superar el subtotal de la venta.'
        );
      }
      return;
    }

    if (!this.hasActiveWarehouses()) {
      this.errorMessage.set(
        'Debe existir al menos un almacén activo para registrar ventas.'
      );
      return;
    }

    const raw = this.form.getRawValue();
    const itemsPayload: CreateSaleItemRequest[] = raw.items.map((item) => {
      const normalizedLotId = this.normalizeLotId(item.lotId);
      const entry: CreateSaleItemRequest = {
        productId: item.productId,
        quantity: Math.floor(Number(item.quantity)),
        unitPrice: this.roundCurrency(Number(item.unitPrice)),
      };
      if (normalizedLotId) {
        entry.lotId = normalizedLotId;
      } else {
        entry.lotId = null;
      }
      return entry;
    });

    const discountVal = this.discountAmount();
    const trimmedObs = raw.observations.trim();
    const parsedDate = raw.saleDate ? new Date(raw.saleDate) : null;
    const isoSaleDate =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString()
        : undefined;

    const payload: CreateSaleRequest = {
      warehouseId: raw.warehouseId,
      channelId: raw.channelId,
      customerId: raw.customerId || null,
      ...(isoSaleDate ? { saleDate: isoSaleDate } : {}),
      ...(discountVal > 0 ? { discount: discountVal } : { discount: 0 }),
      ...(trimmedObs ? { observations: trimmedObs } : {}),
      items: itemsPayload,
    };

    this.isSubmitting.set(true);

    this.salesService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.isSubmitting.set(false);
          this.createdQuote.set(null);
          const detail: SaleDetail = {
            ...created,
            items: created.items ?? [],
          };
          this.completedSale.set(detail);
          this.snackBar.open(
            `Venta ${detail.saleNumber} registrada exitosamente.`,
            'Cerrar',
            {
              duration: 4000,
              horizontalPosition: 'right',
              verticalPosition: 'top',
            }
          );
          // Refrescar existencias del almacén en segundo plano para la siguiente venta
          if (raw.warehouseId) {
            this.loadWarehouseStock(raw.warehouseId, false);
          }
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = this.extractErrorMessage(
            err,
            'No se pudo registrar la venta. Intenta nuevamente.'
          );
          this.errorMessage.set(msg);

          if (
            err.status === 409 &&
            (msg.toLowerCase().includes('bloqueado') || msg.includes('CUSTOMER_BLOCKED'))
          ) {
            this.clearCustomer();
            this.loadActiveCustomers();
          }
        },
      });
  }

  // --- Carga de Catálogos y Existencias ---
  private loadInitialCatalogs(): void {
    this.isLoadingCatalogs.set(true);
    this.errorMessage.set(null);

    let pendingRequests = 3;
    const finishOne = () => {
      pendingRequests -= 1;
      if (pendingRequests <= 0) {
        this.isLoadingCatalogs.set(false);
        this.tryApplyOrderPrefill();
        this.bumpTick();
      }
    };

    // 1. Almacenes activos
    this.warehousesService
      .listActive()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (warehouses) => {
          const active = (warehouses || []).filter((w) => w.statusCode === 'active');
          this.activeWarehouses.set(active);

          const mainWarehouse = active.find((w) => w.isMain) ?? active[0] ?? null;
          if (mainWarehouse) {
            this.defaultWarehouseId = mainWarehouse.id;
            this.form.controls.warehouseId.setValue(mainWarehouse.id, { emitEvent: false });
            this.loadWarehouseStock(mainWarehouse.id, false);
          }
          finishOne();
        },
        error: (err: HttpErrorResponse) => {
          this.activeWarehouses.set([]);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'No se pudieron cargar los almacenes activos.')
          );
          finishOne();
        },
      });

    // 2. Canales de venta activos
    this.salesService
      .getChannels(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (channels) => {
          const active = (channels || []).filter((c) => c.isActive !== false);
          this.activeChannels.set(active);

          const storeChannel =
            active.find((c) => c.code.trim().toLowerCase() === 'store') ??
            active[0] ??
            null;
          if (storeChannel) {
            this.defaultChannelId = storeChannel.id;
            this.form.controls.channelId.setValue(storeChannel.id, { emitEvent: false });
          }
          finishOne();
        },
        error: (err: HttpErrorResponse) => {
          this.activeChannels.set([]);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'No se pudieron cargar los canales de venta.')
          );
          finishOne();
        },
      });

    // 3. Productos activos (para obtener PVP y validar estado activo)
    this.productsService
      .list({ page: 1, limit: 100, statusCode: 'active' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.activeProducts.set(res.items || []);
          finishOne();
        },
        error: (err: HttpErrorResponse) => {
          this.activeProducts.set([]);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'No se pudo cargar el catálogo de productos.')
          );
          finishOne();
        },
      });
  }

  private loadWarehouseStock(warehouseId: string, reconcileLines: boolean): void {
    if (!warehouseId) {
      this.warehouseStockItems.set([]);
      this.bumpTick();
      return;
    }

    this.isLoadingStock.set(true);

    this.inventoryMovementsService
      .listStock({ warehouseId, page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.isLoadingStock.set(false);
          const stockRows = (res.items || []).filter((s) => s.quantityAvailable > 0);
          this.warehouseStockItems.set(stockRows);

          if (reconcileLines) {
            this.reconcileLinesAfterWarehouseChange();
          }

          this.tryApplyOrderPrefill();
          this.bumpTick();
        },
        error: (err: HttpErrorResponse) => {
          this.isLoadingStock.set(false);
          this.warehouseStockItems.set([]);
          this.errorMessage.set(
            this.extractErrorMessage(
              err,
              'No se pudieron consultar las existencias del almacén seleccionado.'
            )
          );
          this.bumpTick();
        },
      });
  }

  private reconcileLinesAfterWarehouseChange(): void {
    const productMap = this.warehouseProductMap();
    let adjustedCount = 0;

    for (const group of this.itemsArray.controls) {
      const prodId = group.controls.productId.value;
      // Al cambiar de almacén, siempre volver lote a Automático (FIFO)
      if (group.controls.lotId.value !== null) {
        group.controls.lotId.setValue(null, { emitEvent: false });
        adjustedCount += 1;
      }

      if (prodId && !productMap.has(prodId)) {
        group.controls.productId.setValue('', { emitEvent: false });
        group.controls.unitPrice.setValue(0, { emitEvent: false });
        group.controls.quantity.setValue(1, { emitEvent: false });
        adjustedCount += 1;
      }
    }

    if (adjustedCount > 0) {
      this.infoNotice.set(
        'Al cambiar de almacén se restablecieron los lotes a PEPS/FIFO automático y se limpiaron productos sin existencias en la nueva bodega.'
      );
    }
  }

  private loadActiveCustomers(search?: string): void {
    this.isSearchingCustomers.set(true);
    this.salesService
      .getActiveCustomers(search, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.isSearchingCustomers.set(false);
          this.activeCustomers.set(list || []);
        },
        error: () => {
          this.isSearchingCustomers.set(false);
          this.activeCustomers.set([]);
        },
      });
  }

  private loadOrderForPrefill(orderId: string): void {
    this.ordersService
      .getById(orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          this.pendingOrderPrefill = order;
          this.tryApplyOrderPrefill();
        },
        error: (err: HttpErrorResponse) => {
          this.infoNotice.set(
            this.extractErrorMessage(
              err,
              'No se pudo precargar la orden seleccionada para despacho.'
            )
          );
        },
      });
  }

  private tryApplyOrderPrefill(): void {
    if (
      this.hasAppliedOrderPrefill ||
      !this.pendingOrderPrefill ||
      this.isLoadingCatalogs() ||
      this.isLoadingStock()
    ) {
      return;
    }

    const order = this.pendingOrderPrefill;
    this.hasAppliedOrderPrefill = true;
    this.sourceOrder.set(order);

    // 1. Cliente (si existe en la orden)
    if (order.customerId) {
      const existing = this.activeCustomers().find((c) => c.id === order.customerId);
      const option: SaleCustomerOption = existing ?? {
        id: order.customerId,
        fullName: order.customerName,
        entityTypeName: 'natural',
        documentTypeCode: order.customerDocumentTypeCode ?? null,
        documentNumber: order.customerDocumentNumber ?? null,
        email: order.customerEmail ?? null,
        phone: order.customerPhone ?? null,
      };
      this.selectedCustomer.set(option);
      this.form.controls.customerId.setValue(order.customerId, { emitEvent: false });
    }

    // 2. Observaciones trazables
    const prefix =
      order.statusCode === 'quote'
        ? `Conversión de cotización ${order.orderNumber}`
        : `Despacho de orden ${order.orderNumber}`;
    const fullObs = order.notes ? `${prefix} · ${order.notes}` : prefix;
    this.form.controls.observations.setValue(fullObs.slice(0, 500), { emitEvent: false });

    // 3. Líneas disponibles en el almacén activo
    const productMap = this.warehouseProductMap();
    const matchedItems = (order.items ?? []).filter((item) => productMap.has(item.productId));
    const missingCount = (order.items ?? []).length - matchedItems.length;

    if (matchedItems.length > 0) {
      this.itemsArray.clear();
      for (const item of matchedItems) {
        const group = this.fb.group<SaleItemFormGroup>({
          productId: new FormControl<string>(item.productId, {
            nonNullable: true,
            validators: [Validators.required],
          }),
          lotId: new FormControl<string | null>(null),
          quantity: new FormControl<number | null>(item.quantity, {
            validators: [Validators.required, Validators.min(1), positiveIntegerValidator],
          }),
          unitPrice: new FormControl<number | null>(this.roundCurrency(Number(item.unitPrice)), {
            validators: [
              Validators.required,
              Validators.min(0),
              Validators.pattern(/^\d+(\.\d{1,2})?$/),
            ],
          }),
        });
        this.itemsArray.push(group);
      }

      if (order.discount > 0) {
        this.form.controls.discount.setValue(this.roundCurrency(order.discount), {
          emitEvent: false,
        });
      }
    }

    if (missingCount > 0) {
      this.infoNotice.set(
        `Se precargó ${order.orderNumber}. ${missingCount} producto(s) no tienen stock en el almacén activo; cambia de almacén o ajusta las líneas manualmente.`
      );
    } else {
      this.infoNotice.set(
        `Datos precargados desde ${order.orderNumber}. Verifica el almacén y lote/PEPS antes de confirmar la venta.`
      );
    }

    this.bumpTick();
  }

  private normalizeLotId(value: string | null | undefined): string | null {
    if (!value) return null;
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private formatDateTimeLocal(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    return Array.isArray(err.error?.message)
      ? err.error.message.join(' · ')
      : (err.error?.message ?? fallback);
  }

  private bumpTick(): void {
    this.formTick.update((v) => v + 1);
  }
}
