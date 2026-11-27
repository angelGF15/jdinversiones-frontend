import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  QuoteCreateDialogComponent,
  QuoteCreateDialogData,
} from './quote-create-dialog.component';
import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { OrderDetail } from '../../../../../core/models/order.models';

describe('QuoteCreateDialogComponent', () => {
  let component: QuoteCreateDialogComponent;
  let fixture: ComponentFixture<QuoteCreateDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<QuoteCreateDialogComponent>>;
  let ordersServiceSpy: jasmine.SpyObj<OrdersService>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockCreatedQuote = {
    id: 'quote-uuid-1',
    orderNumber: 'COT-20261122-0001',
    statusCode: 'quote',
    statusName: 'Cotización',
    total: 18500,
  } as OrderDetail;

  function setup(data: QuoteCreateDialogData) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    ordersServiceSpy = jasmine.createSpyObj('OrdersService', ['createQuote']);
    salesServiceSpy = jasmine.createSpyObj('SalesService', [
      'getActivePaymentMethods',
      'getActiveCustomers',
      'downloadQuotePdf',
      'triggerFileDownload',
    ]);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    salesServiceSpy.getActivePaymentMethods.and.returnValue(
      of([{ id: 'pm-1', name: 'Transferencia bancaria', instructions: 'BAC #123' }])
    );
    salesServiceSpy.getActiveCustomers.and.returnValue(
      of([
        {
          id: 'cust-1',
          fullName: 'María López',
          entityTypeName: 'natural',
          documentTypeCode: 'DNI',
          documentNumber: '0801-1990-12345',
          email: 'maria@example.com',
          phone: '+504 9999-1111',
        },
      ])
    );
    productsServiceSpy.list.and.returnValue(
      of({
        items: [
          {
            id: 'prod-1',
            sku: 'SNY-TV55',
            name: 'Smart TV Sony 55"',
            slug: 'smart-tv-sony-55',
            price: 18500,
            costPrice: 14000,
            isFeatured: false,
            statusId: 'ps-1',
            statusCode: 'active',
            categoryId: 'cat-1',
            categoryName: 'TV',
            brandId: 'br-1',
            brandName: 'Sony',
            primaryImageUrl: null,
            createdAt: '2026-10-01T00:00:00Z',
            updatedAt: '2026-10-01T00:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      })
    );
    ordersServiceSpy.createQuote.and.returnValue(of(mockCreatedQuote));
    salesServiceSpy.downloadQuotePdf.and.returnValue(
      of({ blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'COT-20261122-0001.pdf' })
    );

    TestBed.configureTestingModule({
      imports: [QuoteCreateDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: OrdersService, useValue: ordersServiceSpy },
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(QuoteCreateDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('en modo confirm debe crear cotización y descargar PDF vía SalesService (SALES_CREATE)', () => {
    setup({
      mode: 'confirm',
      customerId: 'cust-1',
      customerName: 'María López',
      discount: 500,
      initialNotes: 'Entrega inmediata',
      items: [{ productId: 'prod-1', productName: 'Smart TV Sony 55"', quantity: 1, unitPrice: 18500 }],
    });

    expect(component.subtotal()).toBe(18500);
    expect(component.totalAmount()).toBe(18000);
    expect(component.canSubmit()).toBeTrue();

    component.onSubmit();

    expect(ordersServiceSpy.createQuote).toHaveBeenCalledWith(
      jasmine.objectContaining({
        customerId: 'cust-1',
        paymentMethodId: 'pm-1',
        discount: 500,
        notes: 'Entrega inmediata',
        items: [{ productId: 'prod-1', quantity: 1, unitPrice: 18500 }],
      })
    );
    expect(salesServiceSpy.downloadQuotePdf).toHaveBeenCalledWith('quote-uuid-1');
    expect(salesServiceSpy.triggerFileDownload).toHaveBeenCalled();
    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      order: mockCreatedQuote,
      pdfDownloaded: true,
    });
  });

  it('en modo full debe permitir seleccionar producto, autocompletar precio y manejar 409 CUSTOMER_BLOCKED', () => {
    setup({ mode: 'full' });

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductChange(0, 'prod-1');
    component.onSelectCustomer('cust-1');
    fixture.detectChanges();

    expect(row.controls.unitPrice.value).toBe(18500);
    expect(component.canSubmit()).toBeTrue();

    ordersServiceSpy.createQuote.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'El cliente seleccionado se encuentra bloqueado' },
          })
      )
    );

    component.onSubmit();
    fixture.detectChanges();

    expect(component.serverErrorMessage()).toContain('bloqueado');
    expect(component.form.controls.customerId.value).toBeNull();
    expect(salesServiceSpy.getActiveCustomers).toHaveBeenCalledTimes(2);
  });
});
