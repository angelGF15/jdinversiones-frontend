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
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, debounceTime, distinctUntilChanged, merge, switchMap, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import {
  CreateQuoteItemRequest,
  CreateQuoteRequest,
  OrderDetail,
} from '../../../../../core/models/order.models';
import {
  SaleCustomerOption,
  SalePaymentMethodOption,
} from '../../../../../core/models/sale.models';
import { ProductListItem } from '../../../../../core/models/product.models';
import { formatDateOnlyIso } from '../../shared/order-status-visual.util';

export interface QuotePrefillItem {
  productId: string;
  productSku?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface QuoteCreateDialogData {
  mode?: 'full' | 'confirm';
  customerId?: string | null;
  customerName?: string | null;
  discount?: number;
  initialNotes?: string | null;
  items?: QuotePrefillItem[];
}

export interface QuoteCreateDialogResult {
  order: OrderDetail;
  pdfDownloaded: boolean;
}

interface QuoteLineFormGroup {
  productId: FormControl<string>;
  quantity: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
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
  selector: 'app-quote-create-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './quote-create-dialog.component.html',
  styleUrls: ['./quote-create-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuoteCreateDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<QuoteCreateDialogComponent>);
  private readonly ordersService = inject(OrdersService);
  private readonly salesService = inject(SalesService);
  private readonly productsService = inject(ProductsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data = inject<QuoteCreateDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};
  public readonly mode: 'full' | 'confirm' =
    this.data.mode ?? (this.data.items && this.data.items.length > 0 ? 'confirm' : 'full');

  public readonly isLoadingCatalogs = signal<boolean>(true);
  public readonly isSearchingCustomers = signal<boolean>(false);
  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);

  public readonly paymentMethods = signal<SalePaymentMethodOption[]>([]);
  public readonly customers = signal<SaleCustomerOption[]>([]);
  public readonly products = signal<ProductListItem[]>([]);
  public readonly customerSearchTerm = signal<string>('');
  public readonly selectedCustomer = signal<SaleCustomerOption | null>(null);

  private readonly customerSearchSubject = new Subject<string>();
  private readonly formTick = signal<number>(0);

  public readonly minValidUntil = formatDateOnlyIso(new Date(), 0);
  public readonly defaultValidUntil = formatDateOnlyIso(new Date(), 7);

  public readonly form = this.fb.group({
    customerId: new FormControl<string | null>(this.data.customerId ?? null),
    paymentMethodId: new FormControl<string | null>(null),
    discount: new FormControl<number | null>(this.data.discount ?? 0, {
      validators: [Validators.min(0), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    validUntil: new FormControl<string | null>(this.defaultValidUntil),
    notes: new FormControl<string>(this.data.initialNotes ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(1000)],
    }),
    internalNotes: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(2000)],
    }),
    items: this.fb.array<FormGroup<QuoteLineFormGroup>>([]),
  });

  public get itemsArray(): FormArray<FormGroup<QuoteLineFormGroup>> {
    return this.form.controls.items;
  }

  public readonly prefilledItems = computed<QuotePrefillItem[]>(() => this.data.items ?? []);

  public readonly subtotal = computed<number>(() => {
    this.formTick();
    if (this.mode === 'confirm') {
      const sum = this.prefilledItems().reduce(
        (acc, item) => acc + item.quantity * item.unitPrice,
        0
      );
      return this.roundCurrency(sum);
    }

    const sum = this.itemsArray.controls.reduce((acc, g) => {
      const q = Number(g.controls.quantity.value);
      const p = Number(g.controls.unitPrice.value);
      if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) return acc;
      return acc + q * p;
    }, 0);
    return this.roundCurrency(sum);
  });

  public readonly discountAmount = computed<number>(() => {
    this.formTick();
    if (this.mode === 'confirm') {
      return this.roundCurrency(Math.max(0, Number(this.data.discount ?? 0) || 0));
    }
    const raw = this.form.controls.discount.value;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? this.roundCurrency(num) : 0;
  });

  public readonly discountExceedsSubtotal = computed<boolean>(
    () => this.discountAmount() > this.subtotal()
  );

  public readonly totalAmount = computed<number>(() =>
    this.roundCurrency(Math.max(0, this.subtotal() - this.discountAmount()))
  );

  public readonly canSubmit = computed<boolean>(() => {
    this.formTick();
    if (this.isSubmitting() || this.isLoadingCatalogs()) return false;
    if (this.discountExceedsSubtotal()) return false;
    if (this.mode === 'confirm') {
      return this.prefilledItems().length > 0 && this.form.controls.notes.valid && this.form.controls.internalNotes.valid;
    }
    return this.itemsArray.length > 0 && this.form.valid;
  });

  public ngOnInit(): void {
    if (this.mode === 'full') {
      this.addItem();
    }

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
        this.customers.set(list);
      });

    this.loadCatalogs();
  }

  public onCustomerSearch(term: string): void {
    this.customerSearchTerm.set(term);
    this.customerSearchSubject.next(term);
  }

  public onSelectCustomer(customerId: string): void {
    const normalized = customerId.trim() || null;
    this.form.controls.customerId.setValue(normalized);
    const found = normalized
      ? (this.customers().find((c) => c.id === normalized) ?? null)
      : null;
    this.selectedCustomer.set(found);
    this.bumpTick();
  }

  public clearCustomer(): void {
    this.form.controls.customerId.setValue(null);
    this.selectedCustomer.set(null);
    this.bumpTick();
  }

  public addItem(): void {
    const group = this.fb.group<QuoteLineFormGroup>({
      productId: new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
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

    this.itemsArray.push(group);
    this.bumpTick();
  }

  public removeItem(index: number): void {
    if (this.itemsArray.length <= 1) {
      this.itemsArray.at(0).reset({ productId: '', quantity: 1, unitPrice: 0 });
    } else {
      this.itemsArray.removeAt(index);
    }
    this.bumpTick();
  }

  public onProductChange(index: number, productId: string): void {
    const row = this.itemsArray.at(index);
    if (!row) return;
    const prod = this.products().find((p) => p.id === productId);
    if (prod) {
      row.controls.unitPrice.setValue(this.roundCurrency(Number(prod.price) || 0));
    } else {
      row.controls.unitPrice.setValue(0);
    }
    this.bumpTick();
  }

  public getLineSubtotal(index: number): number {
    const row = this.itemsArray.at(index);
    if (!row) return 0;
    const q = Number(row.controls.quantity.value);
    const p = Number(row.controls.unitPrice.value);
    if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) return 0;
    return this.roundCurrency(q * p);
  }

  public onSubmit(): void {
    if (!this.canSubmit()) {
      this.form.markAllAsTouched();
      this.itemsArray.controls.forEach((g) => g.markAllAsTouched());
      this.bumpTick();
      return;
    }

    const raw = this.form.getRawValue();
    const items: CreateQuoteItemRequest[] =
      this.mode === 'confirm'
        ? this.prefilledItems().map((item) => ({
            productId: item.productId,
            quantity: Math.floor(Number(item.quantity)),
            unitPrice: this.roundCurrency(Number(item.unitPrice)),
          }))
        : raw.items.map((item) => ({
            productId: item.productId,
            quantity: Math.floor(Number(item.quantity)),
            unitPrice: this.roundCurrency(Number(item.unitPrice)),
          }));

    const trimmedNotes = raw.notes.trim();
    const trimmedInternal = raw.internalNotes.trim();
    const trimmedValidUntil = (raw.validUntil ?? '').trim();

    const payload: CreateQuoteRequest = {
      customerId: raw.customerId || null,
      paymentMethodId: raw.paymentMethodId || null,
      discount: this.discountAmount(),
      notes: trimmedNotes || null,
      internalNotes: trimmedInternal || null,
      validUntil: trimmedValidUntil || null,
      items,
    };

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);

    this.ordersService
      .createQuote(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (createdOrder) => {
          this.downloadPdfAndClose(createdOrder);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = this.extractErrorMessage(
            err,
            'No se pudo generar la cotización. Intenta nuevamente.'
          );
          this.serverErrorMessage.set(msg);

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

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }

  private downloadPdfAndClose(order: OrderDetail): void {
    this.salesService
      .downloadQuotePdf(order.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isSubmitting.set(false);
          this.salesService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Cotización ${order.orderNumber} generada y PDF descargado.`,
            'Cerrar',
            { duration: 4500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
          const result: QuoteCreateDialogResult = { order, pdfDownloaded: true };
          this.dialogRef.close(result);
        },
        error: () => {
          this.isSubmitting.set(false);
          this.snackBar.open(
            `Cotización ${order.orderNumber} generada, pero no se pudo descargar el PDF automáticamente.`,
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
          const result: QuoteCreateDialogResult = { order, pdfDownloaded: false };
          this.dialogRef.close(result);
        },
      });
  }

  private loadCatalogs(): void {
    this.isLoadingCatalogs.set(true);
    let pending = this.mode === 'full' ? 3 : 1;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.isLoadingCatalogs.set(false);
        this.bumpTick();
      }
    };

    this.salesService
      .getActivePaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (methods) => {
          this.paymentMethods.set(methods || []);
          if (methods && methods.length > 0 && !this.form.controls.paymentMethodId.value) {
            this.form.controls.paymentMethodId.setValue(methods[0].id);
          }
          done();
        },
        error: () => {
          this.paymentMethods.set([]);
          done();
        },
      });

    if (this.mode === 'full') {
      this.salesService
        .getActiveCustomers(undefined, 50)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (list) => {
            this.customers.set(list || []);
            done();
          },
          error: () => {
            this.customers.set([]);
            done();
          },
        });

      this.productsService
        .list({ page: 1, limit: 100, statusCode: 'active' })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            this.products.set(res.items || []);
            done();
          },
          error: () => {
            this.products.set([]);
            done();
          },
        });
    }
  }

  private loadActiveCustomers(): void {
    this.salesService
      .getActiveCustomers(this.customerSearchTerm(), 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.customers.set(list || []),
        error: () => {},
      });
  }

  private roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }

  private bumpTick(): void {
    this.formTick.update((v) => v + 1);
  }
}
