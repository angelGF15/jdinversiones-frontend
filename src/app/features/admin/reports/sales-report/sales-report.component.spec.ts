import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { SalesReportComponent } from './sales-report.component';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { SalesChannelsService } from '../../../../core/services/sales-channels/sales-channels.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { ProductsService } from '../../../../core/services/products/products.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { SalesReportResponse } from '../../../../core/models/report.models';

describe('SalesReportComponent', () => {
  let component: SalesReportComponent;
  let fixture: ComponentFixture<SalesReportComponent>;
  let reportsServiceSpy: jasmine.SpyObj<ReportsService>;
  let salesChannelsServiceSpy: jasmine.SpyObj<SalesChannelsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockSalesReport: SalesReportResponse = {
    period: {
      dateFrom: '2026-10-25T00:00:00.000Z',
      dateTo: '2026-11-23T23:59:59.000Z',
      prevDateFrom: '2026-09-25T00:00:00.000Z',
      prevDateTo: '2026-10-24T23:59:59.000Z',
    },
    groupBy: 'day',
    summary: {
      salesCount: 24,
      unitsSold: 41,
      subtotal: 192000,
      discount: 2000,
      revenueTotal: 190000,
      costTotal: 125000,
      grossProfit: 65000,
      avgTicket: 7916.67,
      prevSalesCount: 20,
      prevRevenueTotal: 160000,
      revenueGrowthPct: 18.75,
      salesCountGrowthPct: 20,
    },
    series: [
      {
        bucket: '2026-11-22',
        label: '22 Nov',
        salesCount: 10,
        unitsSold: 18,
        revenue: 80000,
        cost: 52000,
        profit: 28000,
      },
      {
        bucket: '2026-11-23',
        label: '23 Nov',
        salesCount: 14,
        unitsSold: 23,
        revenue: 110000,
        cost: 73000,
        profit: 37000,
      },
    ],
    byChannel: [
      {
        channelId: 'ch-1',
        channelCode: 'store',
        channelName: 'Tienda Física',
        isActive: true,
        salesCount: 14,
        unitsSold: 25,
        revenue: 120000,
        avgTicket: 8571.43,
        sharePct: 63.2,
      },
    ],
    byCategory: [
      {
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        salesCount: 16,
        unitsSold: 22,
        revenue: 150000,
        sharePct: 78.9,
      },
    ],
    byProduct: [
      {
        productId: 'p-1',
        sku: 'IPH-15-PM',
        productName: 'iPhone 15 Pro Max',
        categoryName: 'Smartphones',
        brandName: 'Apple',
        salesCount: 5,
        unitsSold: 5,
        revenue: 150000,
        cost: 105000,
        profit: 45000,
      },
    ],
    quotes: {
      quotesCount: 2,
      quotesTotalAmount: 48500,
      items: [
        {
          orderId: 'ord-cot-1',
          orderNumber: 'COT-20261123-0001',
          customerId: 'cust-1',
          customerName: 'Inversiones Norte S.A.',
          total: 32500,
          validUntil: '2026-11-30',
          createdAt: '2026-11-23T14:00:00.000Z',
          itemsCount: 2,
          totalUnits: 3,
        },
      ],
    },
  };

  beforeEach(() => {
    reportsServiceSpy = jasmine.createSpyObj('ReportsService', [
      'getSalesReport',
      'exportSalesReport',
      'triggerFileDownload',
    ]);
    salesChannelsServiceSpy = jasmine.createSpyObj('SalesChannelsService', ['list']);
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).permissions = signal(['REPORT_VIEW', 'REPORT_EXPORT']);
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    reportsServiceSpy.getSalesReport.and.returnValue(of(mockSalesReport));
    salesChannelsServiceSpy.list.and.returnValue(
      of({
        items: [
          { id: 'ch-1', name: 'Tienda Física', code: 'store', isActive: true },
          { id: 'ch-2', name: 'WhatsApp', code: 'whatsapp', isActive: true },
        ],
        total: 2,
        page: 1,
        limit: 100,
        totalPages: 1,
      })
    );
    categoriesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    productsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );

    TestBed.configureTestingModule({
      imports: [SalesReportComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ReportsService, useValue: reportsServiceSpy },
        { provide: SalesChannelsService, useValue: salesChannelsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    fixture = TestBed.createComponent(SalesReportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar reporte de ventas, mostrar comparativo y separar estrictamente cotizaciones', () => {
    expect(reportsServiceSpy.getSalesReport).toHaveBeenCalled();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('190,000.00');
    expect(text).toContain('+18.8%');
    expect(text).toContain('65,000.00');
    expect(text).toContain('Cotizaciones emitidas — no contabilizadas como venta');
    expect(text).toContain('COT-20261123-0001');
    expect(text).toContain('Inversiones Norte S.A.');
    expect(text).toContain('48,500.00');

    const quoteLink = fixture.nativeElement.querySelector(
      '[data-testid="quote-link-ord-cot-1"]'
    ) as HTMLAnchorElement | null;
    expect(quoteLink).toBeTruthy();
    expect(quoteLink?.getAttribute('href')).toContain('/admin/orders/ord-cot-1');
  });

  it('debe soportar multi-selección de canales y cambio de agrupación', () => {
    reportsServiceSpy.getSalesReport.calls.reset();

    component.toggleChannel('ch-1');
    component.toggleChannel('ch-2');
    component.onGroupByChange('week');

    expect(component.selectedChannelIds()).toEqual(['ch-1', 'ch-2']);
    expect(reportsServiceSpy.getSalesReport).toHaveBeenCalledWith(
      jasmine.objectContaining({
        groupBy: 'week',
        channelIds: ['ch-1', 'ch-2'],
      })
    );
  });

  it('debe cambiar entre pestañas de desglose (Canal, Categoría, Producto)', () => {
    component.setBreakdownTab('category');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Smartphones');

    component.setBreakdownTab('product');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('IPH-15-PM');
  });

  it('debe exportar reporte de ventas en PDF y disparar descarga', () => {
    const pdfBlob = new Blob(['%PDF'], { type: 'application/pdf' });
    reportsServiceSpy.exportSalesReport.and.returnValue(
      of({ blob: pdfBlob, filename: 'reporte-ventas.pdf' })
    );

    component.onExport('pdf');

    expect(reportsServiceSpy.exportSalesReport).toHaveBeenCalledWith(jasmine.any(Object), 'pdf');
    expect(reportsServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      pdfBlob,
      'reporte-ventas.pdf'
    );
  });
});
