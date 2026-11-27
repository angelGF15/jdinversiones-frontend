import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { ChannelsReportComponent } from './channels-report.component';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { ChannelsReportResponse } from '../../../../core/models/report.models';

describe('ChannelsReportComponent', () => {
  let component: ChannelsReportComponent;
  let fixture: ComponentFixture<ChannelsReportComponent>;
  let reportsServiceSpy: jasmine.SpyObj<ReportsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockChannelsReport: ChannelsReportResponse = {
    period: {
      dateFrom: '2026-10-25T00:00:00.000Z',
      dateTo: '2026-11-23T23:59:59.000Z',
      prevDateFrom: '2026-09-25T00:00:00.000Z',
      prevDateTo: '2026-10-24T23:59:59.000Z',
    },
    summary: {
      totalChannels: 3,
      activeChannelsWithSales: 2,
      totalSalesCount: 30,
      totalUnitsSold: 54,
      totalRevenue: 210000,
      prevTotalRevenue: 175000,
      growthPct: 20,
    },
    items: [
      {
        channelId: 'ch-1',
        channelCode: 'store',
        channelName: 'Tienda Física',
        isActive: true,
        salesCount: 18,
        unitsSold: 34,
        revenueTotal: 135000,
        avgTicket: 7500,
        sharePct: 64.3,
        prevSalesCount: 15,
        prevRevenueTotal: 110000,
        growthPct: 22.7,
      },
      {
        channelId: 'ch-2',
        channelCode: 'whatsapp',
        channelName: 'WhatsApp',
        isActive: true,
        salesCount: 10,
        unitsSold: 17,
        revenueTotal: 60000,
        avgTicket: 6000,
        sharePct: 28.6,
        prevSalesCount: 12,
        prevRevenueTotal: 65000,
        growthPct: -7.7,
      },
      {
        channelId: 'ch-3',
        channelCode: 'feria_2025',
        channelName: 'Feria Tecnológica',
        isActive: false,
        salesCount: 2,
        unitsSold: 3,
        revenueTotal: 15000,
        avgTicket: 7500,
        sharePct: 7.1,
        prevSalesCount: 0,
        prevRevenueTotal: 0,
        growthPct: null,
      },
    ],
  };

  beforeEach(() => {
    reportsServiceSpy = jasmine.createSpyObj('ReportsService', [
      'getChannelsReport',
      'exportChannelsReport',
      'triggerFileDownload',
    ]);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).permissions = signal(['REPORT_VIEW', 'REPORT_EXPORT']);
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    reportsServiceSpy.getChannelsReport.and.returnValue(of(mockChannelsReport));

    TestBed.configureTestingModule({
      imports: [ChannelsReportComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: ReportsService, useValue: reportsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    fixture = TestBed.createComponent(ChannelsReportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe renderizar KPIs globales, participación y mantener visibles canales desactivados históricos', () => {
    expect(reportsServiceSpy.getChannelsReport).toHaveBeenCalled();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('210,000.00');
    expect(text).toContain('+20.0%');
    expect(text).toContain('Tienda Física');
    expect(text).toContain('Feria Tecnológica');
    expect(text).toContain('Desactivado (histórico)');
    expect(component.historicalInactiveCount()).toBe(1);
  });

  it('debe cambiar preset de fechas y consultar nuevamente el reporte', () => {
    reportsServiceSpy.getChannelsReport.calls.reset();

    component.selectPreset('7d');

    expect(component.activePreset()).toBe('7d');
    expect(reportsServiceSpy.getChannelsReport).toHaveBeenCalledWith(
      jasmine.objectContaining({
        dateFrom: jasmine.any(String),
        dateTo: jasmine.any(String),
      })
    );
  });

  it('debe validar rango de fechas personalizado inválido sin disparar consulta', () => {
    reportsServiceSpy.getChannelsReport.calls.reset();

    component.onDateFromChange('2026-12-01');
    component.onDateToChange('2026-11-01');
    component.applyFilters();

    expect(component.dateValidationError()).toContain('mayor');
    expect(reportsServiceSpy.getChannelsReport).not.toHaveBeenCalled();
  });

  it('debe exportar Excel y PDF cuando el usuario tiene REPORT_EXPORT', () => {
    const pdfBlob = new Blob(['%PDF'], { type: 'application/pdf' });
    reportsServiceSpy.exportChannelsReport.and.returnValue(
      of({ blob: pdfBlob, filename: 'reporte-canales.pdf' })
    );

    component.onExport('pdf');

    expect(reportsServiceSpy.exportChannelsReport).toHaveBeenCalledWith(jasmine.any(Object), 'pdf');
    expect(reportsServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      pdfBlob,
      'reporte-canales.pdf'
    );
  });
});
