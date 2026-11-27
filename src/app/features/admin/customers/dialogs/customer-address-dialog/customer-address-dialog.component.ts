import {
  Component,
  OnInit,
  DestroyRef,
  ChangeDetectorRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CustomersService } from '../../../../../core/services/customers/customers.service';
import {
  CreateCustomerAddressRequest,
  CustomerAddress,
  ReplaceCustomerAddressRequest,
} from '../../../../../core/models/customer.models';
import { HONDURAS_DEPARTMENTS } from '../../../../../core/models/public-checkout.models';

export interface CustomerAddressDialogData {
  customerId: string;
  customerFullName?: string;
  address?: CustomerAddress | null;
}

export const ADDRESS_LABEL_CHIPS: ReadonlyArray<string> = [
  'Casa',
  'Oficina',
  'Envío',
  'Facturación',
];

@Component({
  selector: 'app-customer-address-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './customer-address-dialog.component.html',
  styleUrls: ['./customer-address-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerAddressDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<CustomerAddressDialogComponent>);
  private readonly customersService = inject(CustomersService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  public readonly data = inject<CustomerAddressDialogData>(MAT_DIALOG_DATA);
  public readonly address = this.data.address ?? null;
  public readonly isReplaceMode = Boolean(this.address);
  public readonly labelChips = ADDRESS_LABEL_CHIPS;
  public readonly departmentsCatalog = HONDURAS_DEPARTMENTS;

  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);

  public readonly countryValue = signal<string>(this.address?.country ?? 'Honduras');
  public readonly departmentValue = signal<string>(this.address?.department ?? '');

  public readonly isHonduras = computed<boolean>(
    () => this.countryValue().trim().toLowerCase() === 'honduras'
  );

  public readonly departmentOptions = computed<string[]>(() => {
    const base = this.departmentsCatalog.map((d) => d.department);
    const current = this.address?.department?.trim();
    if (current && !base.includes(current)) {
      return [current, ...base];
    }
    return base;
  });

  public readonly cityOptions = computed<string[]>(() => {
    const dep = this.departmentValue().trim();
    const match = this.departmentsCatalog.find((d) => d.department === dep);
    const cities = match ? [...match.cities] : [];
    const existingCity = this.address?.city?.trim();
    if (
      existingCity &&
      this.address?.department?.trim() === dep &&
      !cities.includes(existingCity)
    ) {
      cities.unshift(existingCity);
    }
    return cities;
  });

  public readonly form = this.fb.group({
    label: [this.address?.label ?? '', [Validators.maxLength(60)]],
    country: [this.address?.country ?? 'Honduras', [Validators.required, Validators.maxLength(80)]],
    department: [
      this.address?.department ?? '',
      [Validators.required, Validators.maxLength(80)],
    ],
    city: [this.address?.city ?? '', [Validators.required, Validators.maxLength(80)]],
    postalCode: [this.address?.postalCode ?? '', [Validators.maxLength(20)]],
    addressLine: [
      this.address?.addressLine ?? '',
      [Validators.required, Validators.maxLength(255)],
    ],
    isDefault: [this.address?.isDefault ?? false],
  });

  ngOnInit(): void {
    this.form.controls.country.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        const nextCountry = String(val ?? '');
        const wasHonduras = this.isHonduras();
        this.countryValue.set(nextCountry);
        const nowHonduras = this.isHonduras();

        // Si pasa de otro país a Honduras y el departamento actual no existe en el catálogo, limpiar para forzar selección válida
        if (!wasHonduras && nowHonduras) {
          const dep = String(this.form.controls.department.value ?? '').trim();
          if (dep && !this.departmentOptions().includes(dep)) {
            this.form.controls.department.setValue('', { emitEvent: false });
            this.form.controls.city.setValue('', { emitEvent: false });
            this.departmentValue.set('');
          }
        }
      });

    this.form.controls.department.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((dep) => {
        const nextDep = String(dep ?? '');
        this.departmentValue.set(nextDep);

        if (this.isHonduras()) {
          const validCities = this.cityOptions();
          const currentCity = String(this.form.controls.city.value ?? '').trim();
          if (currentCity && !validCities.includes(currentCity)) {
            this.form.controls.city.setValue('', { emitEvent: false });
          }
        }
      });
  }

  public applyLabelChip(chip: string): void {
    this.form.controls.label.setValue(chip);
    this.form.controls.label.markAsDirty();
  }

  public onSubmit(): void {
    if (this.isSubmitting()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.markForCheck();
      return;
    }

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);

    const raw = this.form.getRawValue();
    const labelVal = this.normalizeText(raw.label);
    const postalVal = this.normalizeText(raw.postalCode);
    const countryVal = this.normalizeText(raw.country) ?? 'Honduras';

    if (this.isReplaceMode && this.address) {
      const payload: ReplaceCustomerAddressRequest = {
        addressLine: String(raw.addressLine ?? '').trim(),
        city: String(raw.city ?? '').trim(),
        department: String(raw.department ?? '').trim(),
        country: countryVal,
        postalCode: postalVal,
        label: labelVal,
        isDefault: Boolean(raw.isDefault),
      };

      this.customersService
        .replaceAddress(this.data.customerId, this.address.customerAddressId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (updatedCustomer) => {
            this.isSubmitting.set(false);
            this.snackBar.open(
              'Dirección reemplazada con nueva versión inmutable.',
              'Cerrar',
              { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
            );
            this.dialogRef.close(updatedCustomer);
          },
          error: (err: HttpErrorResponse) => this.handleServerError(err),
        });
    } else {
      const payload: CreateCustomerAddressRequest = {
        addressLine: String(raw.addressLine ?? '').trim(),
        city: String(raw.city ?? '').trim(),
        department: String(raw.department ?? '').trim(),
        country: countryVal,
        postalCode: postalVal,
        label: labelVal,
        isDefault: Boolean(raw.isDefault),
      };

      this.customersService
        .addAddress(this.data.customerId, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (updatedCustomer) => {
            this.isSubmitting.set(false);
            this.snackBar.open('Dirección agregada exitosamente.', 'Cerrar', {
              duration: 4000,
              horizontalPosition: 'right',
              verticalPosition: 'top',
            });
            this.dialogRef.close(updatedCustomer);
          },
          error: (err: HttpErrorResponse) => this.handleServerError(err),
        });
    }
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }

  private handleServerError(err: HttpErrorResponse): void {
    this.isSubmitting.set(false);
    const rawMsg = err?.error?.message;
    const msg = Array.isArray(rawMsg)
      ? rawMsg.join(' · ')
      : String(rawMsg ?? 'No se pudo guardar la dirección del cliente.');
    this.serverErrorMessage.set(msg);
    this.cdr.markForCheck();
  }

  private normalizeText(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
