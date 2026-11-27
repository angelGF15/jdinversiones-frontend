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
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CustomersService } from '../../../../../core/services/customers/customers.service';
import {
  CreateCustomerRequest,
  CustomerDetail,
  CustomerListItem,
  CustomerStatusCode,
  CustomerStatusOption,
  DocumentTypeOption,
  EntityTypeOption,
  UpdateCustomerRequest,
  getEntityTypeLabel,
} from '../../../../../core/models/customer.models';

export interface CustomerFormDialogData {
  customer?: CustomerListItem | CustomerDetail | null;
  entityTypes?: EntityTypeOption[];
  documentTypes?: DocumentTypeOption[];
  statuses?: CustomerStatusOption[];
}

const DEFAULT_STATUSES: CustomerStatusOption[] = [
  { id: 'active', code: 'active', name: 'Activo' },
  { id: 'inactive', code: 'inactive', name: 'Inactivo' },
  { id: 'blocked', code: 'blocked', name: 'Bloqueado' },
];

/**
 * Validador cruzado a nivel de grupo:
 * - Exige al menos email o phone no vacíos (`contactRequired`).
 * - Si se ingresa documentNumber, exige seleccionar documentTypeId (`documentTypeRequired`).
 */
export const customerCrossFieldValidator: ValidatorFn = (
  group: AbstractControl
): ValidationErrors | null => {
  const email = String(group.get('email')?.value ?? '').trim();
  const phone = String(group.get('phone')?.value ?? '').trim();
  const docType = String(group.get('documentTypeId')?.value ?? '').trim();
  const docNumber = String(group.get('documentNumber')?.value ?? '').trim();

  const errors: ValidationErrors = {};

  if (!email && !phone) {
    errors['contactRequired'] = true;
  }

  if (docNumber.length > 0 && !docType) {
    errors['documentTypeRequired'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
};

@Component({
  selector: 'app-customer-form-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './customer-form-dialog.component.html',
  styleUrls: ['./customer-form-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<CustomerFormDialogComponent>);
  private readonly customersService = inject(CustomersService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  public readonly data = inject<CustomerFormDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  public readonly customer = this.data?.customer ?? null;
  public readonly isEditMode = Boolean(this.customer);
  public readonly isLinkedToUser = Boolean(this.customer?.isLinkedToUser);

  public readonly isSubmitting = signal<boolean>(false);
  public readonly isLoadingCatalogs = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly conflictTarget = signal<'email' | 'document' | 'linked' | null>(null);

  public readonly entityTypes = signal<EntityTypeOption[]>(this.data?.entityTypes ?? []);
  public readonly documentTypes = signal<DocumentTypeOption[]>(this.data?.documentTypes ?? []);
  public readonly statuses = signal<CustomerStatusOption[]>(
    this.data?.statuses && this.data.statuses.length > 0
      ? this.data.statuses
      : DEFAULT_STATUSES
  );

  public readonly selectedEntityTypeId = signal<string>(this.customer?.entityTypeId ?? '');

  public readonly selectedEntityKind = computed<'natural' | 'juridica'>(() => {
    const id = this.selectedEntityTypeId();
    const match = this.entityTypes().find((et) => et.id === id);
    const name = (match?.name ?? this.customer?.entityTypeName ?? 'natural').toLowerCase();
    return name === 'juridica' ? 'juridica' : 'natural';
  });

  public readonly form = this.fb.group(
    {
      entityTypeId: [this.customer?.entityTypeId ?? '', [Validators.required]],
      firstName: [this.customer?.firstName ?? '', [Validators.maxLength(80)]],
      lastName: [this.customer?.lastName ?? '', [Validators.maxLength(80)]],
      businessName: [this.customer?.businessName ?? '', [Validators.maxLength(150)]],
      documentTypeId: [this.customer?.documentTypeId ?? ''],
      documentNumber: [this.customer?.documentNumber ?? '', [Validators.maxLength(50)]],
      email: [
        this.customer?.email ?? '',
        [Validators.email, Validators.maxLength(150)],
      ],
      phone: [this.customer?.phone ?? '', [Validators.maxLength(30)]],
      notes: [this.customer?.notes ?? '', [Validators.maxLength(1000)]],
      statusCode: [(this.customer?.statusCode as CustomerStatusCode) ?? 'active'],
    },
    { validators: [customerCrossFieldValidator] }
  );

  ngOnInit(): void {
    if (this.isLinkedToUser) {
      this.form.controls.email.disable({ emitEvent: false });
    }

    this.form.controls.entityTypeId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        this.selectedEntityTypeId.set(id ?? '');
        this.syncEntityValidators();
      });

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.conflictTarget()) {
          this.conflictTarget.set(null);
        }
      });

    this.loadMissingCatalogs();
    this.syncEntityValidators();
  }

  public getEntityLabel(name: string): string {
    return getEntityTypeLabel(name);
  }

  public selectEntityType(entityTypeId: string): void {
    this.form.controls.entityTypeId.setValue(entityTypeId);
    this.form.controls.entityTypeId.markAsTouched();
  }

  public onSubmit(): void {
    if (this.isSubmitting()) return;

    this.syncEntityValidators();
    this.form.updateValueAndValidity();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.markForCheck();
      return;
    }

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);
    this.conflictTarget.set(null);

    if (this.isEditMode && this.customer) {
      this.submitUpdate(this.customer.id);
    } else {
      this.submitCreate();
    }
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }

  private loadMissingCatalogs(): void {
    const needEntities = this.entityTypes().length === 0;
    const needDocs = this.documentTypes().length === 0;
    const needStatuses = !this.isEditMode && (!this.data?.statuses || this.data.statuses.length === 0);

    if (!needEntities && !needDocs && !needStatuses) {
      this.ensureDefaultEntityTypeSelected();
      return;
    }

    this.isLoadingCatalogs.set(true);

    forkJoin({
      entityTypes: needEntities
        ? this.customersService.getEntityTypes().pipe(catchError(() => of([])))
        : of(this.entityTypes()),
      documentTypes: needDocs
        ? this.customersService.getDocumentTypes().pipe(catchError(() => of([])))
        : of(this.documentTypes()),
      statuses: needStatuses
        ? this.customersService.getStatuses().pipe(catchError(() => of(DEFAULT_STATUSES)))
        : of(this.statuses()),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.isLoadingCatalogs.set(false);
        this.entityTypes.set(res.entityTypes.filter((et) => et.isActive !== false));
        this.documentTypes.set(res.documentTypes.filter((dt) => dt.isActive !== false));
        if (res.statuses.length > 0) {
          this.statuses.set(res.statuses);
        }
        this.ensureDefaultEntityTypeSelected();
        this.syncEntityValidators();
        this.cdr.markForCheck();
      });
  }

  private ensureDefaultEntityTypeSelected(): void {
    const current = this.form.controls.entityTypeId.value;
    if (current) {
      this.selectedEntityTypeId.set(current);
      return;
    }

    const types = this.entityTypes();
    if (types.length > 0) {
      const natural = types.find((t) => t.name.toLowerCase() === 'natural') ?? types[0];
      this.form.controls.entityTypeId.setValue(natural.id, { emitEvent: false });
      this.selectedEntityTypeId.set(natural.id);
    }
  }

  private syncEntityValidators(): void {
    const kind = this.selectedEntityKind();
    const firstNameCtrl = this.form.controls.firstName;
    const lastNameCtrl = this.form.controls.lastName;
    const businessNameCtrl = this.form.controls.businessName;

    if (kind === 'juridica') {
      firstNameCtrl.setValidators([Validators.maxLength(80)]);
      lastNameCtrl.setValidators([Validators.maxLength(80)]);
      businessNameCtrl.setValidators([Validators.required, Validators.maxLength(150)]);
    } else {
      firstNameCtrl.setValidators([Validators.required, Validators.maxLength(80)]);
      lastNameCtrl.setValidators([Validators.required, Validators.maxLength(80)]);
      businessNameCtrl.setValidators([Validators.maxLength(150)]);
    }

    firstNameCtrl.updateValueAndValidity({ emitEvent: false });
    lastNameCtrl.updateValueAndValidity({ emitEvent: false });
    businessNameCtrl.updateValueAndValidity({ emitEvent: false });
  }

  private submitCreate(): void {
    const raw = this.form.getRawValue();
    const kind = this.selectedEntityKind();

    const payload: CreateCustomerRequest = {
      entityTypeId: raw.entityTypeId ?? '',
      firstName: this.normalizeText(raw.firstName),
      lastName: this.normalizeText(raw.lastName),
      businessName: kind === 'juridica' ? this.normalizeText(raw.businessName) : null,
      documentTypeId: this.normalizeText(raw.documentTypeId),
      documentNumber: this.normalizeText(raw.documentNumber),
      email: this.normalizeText(raw.email)?.toLowerCase() ?? null,
      phone: this.normalizeText(raw.phone),
      notes: this.normalizeText(raw.notes),
      statusCode: (raw.statusCode as CustomerStatusCode) ?? 'active',
    };

    this.customersService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.isSubmitting.set(false);
          this.snackBar.open(`Cliente "${created.fullName}" registrado exitosamente.`, 'Cerrar', {
            duration: 4000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
          this.dialogRef.close(created);
        },
        error: (err: HttpErrorResponse) => this.handleServerError(err, 'create'),
      });
  }

  private submitUpdate(customerId: string): void {
    const raw = this.form.getRawValue();
    const kind = this.selectedEntityKind();

    const docTypeId = this.normalizeText(raw.documentTypeId);
    const docNumber = this.normalizeText(raw.documentNumber);
    const clearDocument = Boolean(
      (!docTypeId || !docNumber) && (this.customer?.documentNumber || this.customer?.documentTypeId)
    );

    const emailVal = this.normalizeText(raw.email)?.toLowerCase() ?? null;
    const phoneVal = this.normalizeText(raw.phone);
    const notesVal = this.normalizeText(raw.notes);

    const payload: UpdateCustomerRequest = {
      entityTypeId: raw.entityTypeId ?? undefined,
      firstName: this.normalizeText(raw.firstName),
      lastName: this.normalizeText(raw.lastName),
      businessName: kind === 'juridica' ? this.normalizeText(raw.businessName) : null,
      documentTypeId: clearDocument ? null : docTypeId,
      documentNumber: clearDocument ? null : docNumber,
      clearDocument,
      phone: phoneVal,
      clearPhone: !phoneVal && Boolean(this.customer?.phone),
      notes: notesVal,
      clearNotes: !notesVal && Boolean(this.customer?.notes),
    };

    if (!this.isLinkedToUser) {
      payload.email = emailVal;
      payload.clearEmail = !emailVal && Boolean(this.customer?.email);
    }

    this.customersService
      .update(customerId, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isSubmitting.set(false);
          this.snackBar.open(`Cliente "${updated.fullName}" actualizado exitosamente.`, 'Cerrar', {
            duration: 4000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
          this.dialogRef.close(updated);
        },
        error: (err: HttpErrorResponse) => this.handleServerError(err, 'update'),
      });
  }

  private handleServerError(err: HttpErrorResponse, mode: 'create' | 'update'): void {
    this.isSubmitting.set(false);
    const rawMessage = err?.error?.message;
    const msg = Array.isArray(rawMessage)
      ? rawMessage.join(' · ')
      : String(
          rawMessage ??
            (mode === 'create'
              ? 'No se pudo registrar el cliente.'
              : 'No se pudo actualizar el cliente.')
        );

    const errorCode = String(err?.error?.code ?? '').toUpperCase();
    const upperMsg = msg.toUpperCase();

    if (err?.status === 409) {
      if (
        errorCode.includes('EMAIL') ||
        upperMsg.includes('CUSTOMER_EMAIL_DUPLICATED') ||
        upperMsg.includes('CORREO')
      ) {
        this.conflictTarget.set('email');
      } else if (
        errorCode.includes('DOCUMENT') ||
        upperMsg.includes('CUSTOMER_DOCUMENT_DUPLICATED') ||
        upperMsg.includes('DOCUMENTO')
      ) {
        this.conflictTarget.set('document');
      } else if (
        errorCode.includes('LINKED') ||
        upperMsg.includes('ENTITY_LINKED_TO_USER') ||
        upperMsg.includes('VINCULAD')
      ) {
        this.conflictTarget.set('linked');
      }
    }

    this.serverErrorMessage.set(msg);
    this.cdr.markForCheck();
  }

  private normalizeText(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
