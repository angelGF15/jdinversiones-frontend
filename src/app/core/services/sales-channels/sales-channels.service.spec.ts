import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SalesChannelsService } from './sales-channels.service';
import { environment } from '../../../../environments/environment';
import {
  SalesChannel,
  SalesChannelListResponse,
  getSalesChannelVisual,
  isSystemSalesChannelCode,
} from '../../models/sales-channel.models';

describe('SalesChannelsService', () => {
  let service: SalesChannelsService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/sales-channels`;

  const mockChannel: SalesChannel = {
    id: 'ch-1',
    name: 'Tienda Física',
    code: 'store',
    isActive: true,
    isSystem: true,
    salesCount: 18,
    totalRevenue: 45200.5,
  };

  const mockCustomChannel: SalesChannel = {
    id: 'ch-6',
    name: 'TikTok Shop',
    code: 'tiktok',
    isActive: true,
    isSystem: false,
    salesCount: 0,
    totalRevenue: 0,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        SalesChannelsService,
      ],
    });

    service = TestBed.inject(SalesChannelsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('list() & listActive()', () => {
    it('debe enviar GET /sales-channels con page=1 y limit=50 por defecto', () => {
      const mockResponse: SalesChannelListResponse = {
        items: [mockChannel],
        total: 1,
        page: 1,
        limit: 50,
        totalPages: 1,
      };

      service.list().subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '50' &&
          !request.params.has('search') &&
          !request.params.has('isActive')
        );
      });
      req.flush(mockResponse);
    });

    it('debe serializar search y isActive en list()', () => {
      service.list({ search: '  whats  ', isActive: false, page: 2, limit: 10 }).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('search') === 'whats' &&
          request.params.get('isActive') === 'false' &&
          request.params.get('page') === '2' &&
          request.params.get('limit') === '10'
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 2, limit: 10, totalPages: 0 });
    });

    it('listActive() debe consultar isActive=true con limit=100 y retornar items[]', () => {
      service.listActive().subscribe((items) => {
        expect(items).toEqual([mockChannel]);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('isActive') === 'true' &&
          request.params.get('limit') === '100'
        );
      });
      req.flush({ items: [mockChannel], total: 1, page: 1, limit: 100, totalPages: 1 });
    });
  });

  describe('getById(), create(), update(), setStatus(), remove()', () => {
    it('debe obtener un canal por ID', () => {
      service.getById('ch-1').subscribe((res) => {
        expect(res).toEqual(mockChannel);
      });

      const req = httpMock.expectOne(`${baseUrl}/ch-1`);
      expect(req.request.method).toBe('GET');
      req.flush(mockChannel);
    });

    it('debe crear un canal personalizado vía POST /sales-channels', () => {
      service
        .create({ name: 'TikTok Shop', code: 'tiktok', isActive: true })
        .subscribe((res) => {
          expect(res.id).toBe('ch-6');
        });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        name: 'TikTok Shop',
        code: 'tiktok',
        isActive: true,
      });
      req.flush(mockCustomChannel);
    });

    it('debe actualizar parcialmente un canal vía PATCH /sales-channels/:id', () => {
      service.update('ch-6', { name: 'TikTok Live' }).subscribe((res) => {
        expect(res.name).toBe('TikTok Live');
      });

      const req = httpMock.expectOne(`${baseUrl}/ch-6`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'TikTok Live' });
      req.flush({ ...mockCustomChannel, name: 'TikTok Live' });
    });

    it('debe cambiar estado vía PATCH /sales-channels/:id/status', () => {
      service.setStatus('ch-6', false).subscribe((res) => {
        expect(res.isActive).toBeFalse();
      });

      const req = httpMock.expectOne(`${baseUrl}/ch-6/status`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ isActive: false });
      req.flush({ ...mockCustomChannel, isActive: false });
    });

    it('debe eliminar un canal vía DELETE /sales-channels/:id y propagar 409 CHANNEL_IN_USE', () => {
      service.remove('ch-6').subscribe((res) => {
        expect(res.message).toBe('Canal eliminado');
      });

      const okReq = httpMock.expectOne(`${baseUrl}/ch-6`);
      expect(okReq.request.method).toBe('DELETE');
      okReq.flush({ message: 'Canal eliminado' });

      service.remove('ch-1').subscribe({
        next: () => fail('Debió propagar 409'),
        error: (err) => {
          expect(err.status).toBe(409);
          expect(err.error.code).toBe('CHANNEL_IN_USE');
        },
      });

      const errReq = httpMock.expectOne(`${baseUrl}/ch-1`);
      errReq.flush(
        { code: 'CHANNEL_IN_USE', message: 'El canal tiene ventas asociadas' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });

  describe('getSalesChannelVisual() & isSystemSalesChannelCode()', () => {
    it('debe identificar los 5 canales del sistema y asignar icono/color específico', () => {
      expect(isSystemSalesChannelCode('store')).toBeTrue();
      expect(isSystemSalesChannelCode('WhatsApp')).toBeTrue();
      expect(isSystemSalesChannelCode('tiktok')).toBeFalse();
      expect(isSystemSalesChannelCode(null)).toBeFalse();

      expect(getSalesChannelVisual('store').icon).toBe('storefront');
      expect(getSalesChannelVisual('whatsapp').icon).toBe('chat');
      expect(getSalesChannelVisual('facebook').icon).toBe('public');
      expect(getSalesChannelVisual('instagram').icon).toBe('photo_camera');
      expect(getSalesChannelVisual('other').icon).toBe('cell_tower');
    });

    it('debe retornar paleta determinística para canales personalizados', () => {
      const a1 = getSalesChannelVisual('tiktok');
      const a2 = getSalesChannelVisual('TIKTOK');
      expect(a1.icon).toBe(a2.icon);
      expect(a1.colorClass).toBe(a2.colorClass);
      expect(a1.bgClass).toBe(a2.bgClass);
      expect(a1.borderClass).toBe(a2.borderClass);
      expect(a1.badgeClass).toBe(a2.badgeClass);
      expect(a1.icon).toBeTruthy();
      expect(a1.colorClass).toContain('text-');
      expect(a1.bgClass).toContain('bg-');
      expect(a1.borderClass).toContain('border-');
      expect(a1.badgeClass).toContain('bg-');
      expect(a1.label).toBe('tiktok');
    });
  });
});
