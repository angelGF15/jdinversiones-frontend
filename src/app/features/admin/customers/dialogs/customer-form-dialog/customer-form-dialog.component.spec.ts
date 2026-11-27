import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import {
  CustomerFormDialogComponent,
  CustomerFormDialogData,
} from './customer-form-dialog.component';
import { CustomersService } from '../../../../../core/services/customers/customers.service';
import {
  CustomerDetail,
  DocumentTypeOption,
  EntityTypeOption,
} from '../../../../../core/models/customer.models';

describe('CustomerFormDialogComponent', () => {
  let component: CustomerFormDialogComponent;
  let fixture: ComponentFixture<CustomerFormDialogComponent>;
  let customersServiceSpy: jasmine.SpyObj<CustomersService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CustomerFormDialogComponent>>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockEntityTypes: EntityTypeOption[] = [
    { id: 'et-nat', name: 'natural', isActive: true },
    { id: 'et-jur', name: 'juridica', isActive: true },
  ];

  const mockDocumentTypes: DocumentTypeOption[] = [
    { id: 'dt-dni', code: 'DNI', name: 'Documento Nacional de Identificación', isActive: true },
    { id: 'dt-rtn', code: 'RTN', name: 'Registro Tributario Nacional', isActive: true },
  ];

  const mockCustomer: CustomerDetail = {
    id: 'cust-1',
    entityId: 'ent-1',
    entityTypeId: 'et-nat',
    entityTypeName: 'natural',
    firstName: 'María',
    lastName: 'Fernández',
    businessName: null,
    fullName: 'María Fernández',
    documentTypeId: 'dt-dni',
    documentTypeCode: 'DNI',
    documentTypeName: 'DNI',
    documentNumber: '0801-1995-12345',
    email: 'maria@example.com',
    phone: '+504 9999-1111',
    notes: 'VIP',
    statusId: 'st-active',
    statusCode: 'active',
    statusName: 'Activo',
    isLinkedToUser: false,
    addressesCount: 0,
    salesCount: 0,
    ordersCount: 0,
    quotesCount: 0,
    totalSpent: 0,
    createdAt: '2026-11-22T15:00:00.000Z',
    updatedAt: '2026-11-22T15:00:00.000Z',
    addresses: [],
  };

  function setup(data: CustomerFormDialogData | null = null): void {
    customersServiceSpy = jasmine.createSpyObj('CustomersService', [
      'getEntityTypes',
      'getDocumentTypes',
      'getStatuses',
      'create',
      'update',
    ]);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    customersServiceSpy.getEntityTypes.and.returnValue(of(mockEntityTypes));
    customersServiceSpy.getDocumentTypes.and.returnValue(of(mockDocumentTypes));
    customersServiceSpy.getStatuses.and.returnValue(
      of([{ id: 'st-active', code: 'active', name: 'Activo' }])
    );

    TestBed.configureTestingModule({
      imports: [CustomerFormDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: CustomersService, useValue: customersServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(CustomerFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe validar dinámicamente persona natural vs persona jurídica y exigir email o phone', () => {
    setup();

    // Por defecto selecciona natural
    expect(component.selectedEntityKind()).toBe('natural');
    expect(component.form.invalid).toBeTrue();
    expect(component.form.hasError('contactRequired')).toBeTrue();
    expect(component.form.controls.firstName.hasError('required')).toBeTrue();
    expect(component.form.controls.lastName.hasError('required')).toBeTrue();

    // Cambiar a jurídica exige businessName y libera firstName/lastName
    component.selectEntityType('et-jur');
    expect(component.selectedEntityKind()).toBe('juridica');
    expect(component.form.controls.firstName.hasError('required')).toBeFalse();
    expect(component.form.controls.businessName.hasError('required')).toBeTrue();

    // Completar razón social + teléfono hace válido el formulario
    component.form.patchValue({
      businessName: 'Inversiones Norte S.A.',
      phone: '+504 2222-3333',
    });
    expect(component.form.valid).toBeTrue();
  });

  it('debe exigir documentTypeId cuando se ingresa documentNumber', () => {
    setup();

    component.form.patchValue({
      firstName: 'Luis',
      lastName: 'Gómez',
      email: 'luis@example.com',
      documentNumber: '0801-1990-00112',
      documentTypeId: '',
    });

    expect(component.form.hasError('documentTypeRequired')).toBeTrue();

    component.form.patchValue({ documentTypeId: 'dt-dni' });
    expect(component.form.hasError('documentTypeRequired')).toBeFalse();
    expect(component.form.valid).toBeTrue();
  });

  it('debe bloquear el campo email en modo edición cuando isLinkedToUser es true y omitirlo del payload', () => {
    setup({
      customer: { ...mockCustomer, isLinkedToUser: true },
      entityTypes: mockEntityTypes,
      documentTypes: mockDocumentTypes,
    });

    expect(component.isEditMode).toBeTrue();
    expect(component.form.controls.email.disabled).toBeTrue();

    customersServiceSpy.update.and.returnValue(of({ ...mockCustomer, isLinkedToUser: true }));
    component.form.patchValue({ phone: '+504 8888-9999' });
    component.onSubmit();

    expect(customersServiceSpy.update).toHaveBeenCalled();
    const payload = customersServiceSpy.update.calls.mostRecent().args[1];
    expect('email' in payload).toBeFalse();
    expect(dialogRefSpy.close).toHaveBeenCalled();
  });

  it('debe mapear conflictos 409 de correo o documento duplicado al estado conflictTarget', () => {
    setup();

    component.form.patchValue({
      firstName: 'María',
      lastName: 'Fernández',
      email: 'duplicado@example.com',
    });

    customersServiceSpy.create.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              message: 'Ya existe un cliente o entidad registrado con este correo electrónico',
            },
          })
      )
    );

    component.onSubmit();

    expect(component.isSubmitting()).toBeFalse();
    expect(component.conflictTarget()).toBe('email');
    expect(component.serverErrorMessage()).toContain('correo electrónico');
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });
});
