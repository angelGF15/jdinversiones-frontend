import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import {
  CustomerAddressDialogComponent,
  CustomerAddressDialogData,
} from './customer-address-dialog.component';
import { CustomersService } from '../../../../../core/services/customers/customers.service';
import { CustomerAddress, CustomerDetail } from '../../../../../core/models/customer.models';

describe('CustomerAddressDialogComponent', () => {
  let component: CustomerAddressDialogComponent;
  let fixture: ComponentFixture<CustomerAddressDialogComponent>;
  let customersServiceSpy: jasmine.SpyObj<CustomersService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CustomerAddressDialogComponent>>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockAddress: CustomerAddress = {
    customerAddressId: 'ca-1',
    addressId: 'addr-1',
    label: 'Casa',
    isDefault: true,
    addressLine: 'Col. Palmira #12',
    city: 'Tegucigalpa',
    department: 'Francisco Morazán',
    country: 'Honduras',
    postalCode: '11101',
    createdAt: '2026-11-22T15:00:00.000Z',
  };

  const mockUpdatedCustomer: CustomerDetail = {
    id: 'cust-1',
    entityId: 'ent-1',
    entityTypeId: 'et-nat',
    entityTypeName: 'natural',
    firstName: 'María',
    lastName: 'Fernández',
    businessName: null,
    fullName: 'María Fernández',
    documentTypeId: null,
    documentTypeCode: null,
    documentTypeName: null,
    documentNumber: null,
    email: 'maria@example.com',
    phone: null,
    notes: null,
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    isLinkedToUser: false,
    addressesCount: 1,
    salesCount: 0,
    ordersCount: 0,
    quotesCount: 0,
    totalSpent: 0,
    createdAt: '2026-11-22T15:00:00.000Z',
    updatedAt: '2026-11-22T15:00:00.000Z',
    addresses: [mockAddress],
  };

  function setup(data: CustomerAddressDialogData): void {
    customersServiceSpy = jasmine.createSpyObj('CustomersService', [
      'addAddress',
      'replaceAddress',
    ]);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [CustomerAddressDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: CustomersService, useValue: customersServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(CustomerAddressDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe cargar cascada Departamento -> Ciudad para Honduras y aplicar chips de etiqueta', () => {
    setup({ customerId: 'cust-1', customerFullName: 'María Fernández' });

    expect(component.isReplaceMode).toBeFalse();
    expect(component.isHonduras()).toBeTrue();

    component.applyLabelChip('Oficina');
    expect(component.form.controls.label.value).toBe('Oficina');

    component.form.controls.department.setValue('Cortés');
    expect(component.cityOptions()).toContain('San Pedro Sula');

    component.form.patchValue({
      city: 'San Pedro Sula',
      addressLine: 'Barrio Río de Piedras #44',
      isDefault: true,
    });

    customersServiceSpy.addAddress.and.returnValue(of(mockUpdatedCustomer));
    component.onSubmit();

    expect(customersServiceSpy.addAddress).toHaveBeenCalledWith(
      'cust-1',
      jasmine.objectContaining({
        label: 'Oficina',
        department: 'Cortés',
        city: 'San Pedro Sula',
        country: 'Honduras',
        isDefault: true,
      })
    );
    expect(dialogRefSpy.close).toHaveBeenCalledWith(mockUpdatedCustomer);
  });

  it('debe soportar texto libre cuando cambia de país y ejecutar replaceAddress en modo reemplazo', () => {
    setup({
      customerId: 'cust-1',
      customerFullName: 'María Fernández',
      address: mockAddress,
    });

    expect(component.isReplaceMode).toBeTrue();

    component.form.patchValue({
      country: 'Guatemala',
      department: 'Guatemala',
      city: 'Ciudad de Guatemala',
      addressLine: 'Zona 10, Edificio Corporativo',
    });

    expect(component.isHonduras()).toBeFalse();

    customersServiceSpy.replaceAddress.and.returnValue(of(mockUpdatedCustomer));
    component.onSubmit();

    expect(customersServiceSpy.replaceAddress).toHaveBeenCalledWith(
      'cust-1',
      'ca-1',
      jasmine.objectContaining({
        country: 'Guatemala',
        department: 'Guatemala',
        city: 'Ciudad de Guatemala',
      })
    );
    expect(dialogRefSpy.close).toHaveBeenCalledWith(mockUpdatedCustomer);
  });
});
