import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RolesService } from './roles.service';
import { environment } from '../../../../environments/environment';
import {
  CloneRoleRequest,
  CreateRoleRequest,
  DeleteRoleResponse,
  Role,
  RoleListItem,
  RoleListQuery,
  RoleListResponse,
  UpdateRoleRequest,
} from '../../models/role.models';

describe('RolesService', () => {
  let service: RolesService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/roles`;

  const mockRoleListItem: RoleListItem = {
    id: 'role-uuid-1',
    name: 'Vendedor',
    description: 'Gestión de ventas y cotizaciones',
    isSystem: false,
    isActive: true,
    permissionsCount: 6,
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-02T10:00:00.000Z',
  };

  const mockRoleDetail: Role = {
    id: 'role-uuid-1',
    name: 'Vendedor',
    description: 'Gestión de ventas y cotizaciones',
    isSystem: false,
    isActive: true,
    permissions: [
      { id: 'perm-1', code: 'PRODUCT_VIEW' },
      { id: 'perm-2', code: 'SALE_CREATE' },
    ],
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-02T10:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        RolesService,
      ],
    });

    service = TestBed.inject(RolesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('list()', () => {
    it('debe aplicar paginación por defecto (page=1, limit=20) si la consulta está vacía', () => {
      const mockResponse: RoleListResponse = {
        items: [mockRoleListItem],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      service.list({}).subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '20' &&
          !request.params.has('search') &&
          !request.params.has('isActive')
        );
      });

      req.flush(mockResponse);
    });

    it('debe enviar los filtros search (con trim), isActive, page y limit', () => {
      const query: RoleListQuery = {
        search: '  vendedor  ',
        isActive: true,
        page: 2,
        limit: 10,
      };

      service.list(query).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '2' &&
          request.params.get('limit') === '10' &&
          request.params.get('search') === 'vendedor' &&
          request.params.get('isActive') === 'true'
        );
      });

      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 2, limit: 10, totalPages: 0 });
    });

    it('debe omitir parámetros nulos, indefinidos o espacios en blanco', () => {
      const query: RoleListQuery = {
        search: '   ',
        isActive: null,
      };

      service.list(query).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '20' &&
          !request.params.has('search') &&
          !request.params.has('isActive')
        );
      });

      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
    });

    it('debe serializar isActive=false correctamente como "false"', () => {
      service.list({ isActive: false }).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('isActive') === 'false'
        );
      });

      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
    });
  });

  describe('listAll()', () => {
    it('debe solicitar page=1 y limit=100 y retornar únicamente el arreglo items', () => {
      const mockResponse: RoleListResponse = {
        items: [mockRoleListItem],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      };

      service.listAll().subscribe((items) => {
        expect(items).toEqual([mockRoleListItem]);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '100'
        );
      });

      req.flush(mockResponse);
    });
  });

  describe('getById()', () => {
    it('debe enviar GET /roles/:id y retornar el detalle del rol', () => {
      service.getById('role-uuid-1').subscribe((role) => {
        expect(role).toEqual(mockRoleDetail);
      });

      const req = httpMock.expectOne(`${baseUrl}/role-uuid-1`);
      expect(req.request.method).toBe('GET');
      req.flush(mockRoleDetail);
    });
  });

  describe('create()', () => {
    it('debe enviar POST /roles con el payload y retornar el rol creado', () => {
      const body: CreateRoleRequest = {
        name: 'Supervisor',
        description: 'Supervisión de sucursal',
        permissionIds: ['perm-1'],
      };

      service.create(body).subscribe((role) => {
        expect(role.name).toBe('Supervisor');
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush({ ...mockRoleDetail, name: 'Supervisor', description: 'Supervisión de sucursal' });
    });
  });

  describe('update()', () => {
    it('debe enviar PATCH /roles/:id con el payload de actualización', () => {
      const body: UpdateRoleRequest = {
        name: 'Vendedor Senior',
        description: 'Ventas mayoristas',
      };

      service.update('role-uuid-1', body).subscribe((role) => {
        expect(role.name).toBe('Vendedor Senior');
      });

      const req = httpMock.expectOne(`${baseUrl}/role-uuid-1`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(body);
      req.flush({ ...mockRoleDetail, ...body });
    });
  });

  describe('setStatus()', () => {
    it('debe enviar PATCH /roles/:id/status con { isActive }', () => {
      service.setStatus('role-uuid-1', false).subscribe((role) => {
        expect(role.isActive).toBeFalse();
      });

      const req = httpMock.expectOne(`${baseUrl}/role-uuid-1/status`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ isActive: false });
      req.flush({ ...mockRoleDetail, isActive: false });
    });
  });

  describe('clone()', () => {
    it('debe enviar POST /roles/:id/clone con el nuevo nombre y descripción', () => {
      const body: CloneRoleRequest = {
        name: 'Vendedor (copia)',
        description: 'Copia para tienda norte',
      };

      const clonedRole: Role = {
        ...mockRoleDetail,
        id: 'role-uuid-2',
        name: body.name,
        description: body.description ?? null,
      };

      service.clone('role-uuid-1', body).subscribe((role) => {
        expect(role).toEqual(clonedRole);
      });

      const req = httpMock.expectOne(`${baseUrl}/role-uuid-1/clone`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush(clonedRole);
    });
  });

  describe('remove()', () => {
    it('debe enviar DELETE /roles/:id y retornar el mensaje de confirmación', () => {
      const mockDeleteResponse: DeleteRoleResponse = {
        message: 'Rol eliminado exitosamente',
      };

      service.remove('role-uuid-1').subscribe((res) => {
        expect(res).toEqual(mockDeleteResponse);
      });

      const req = httpMock.expectOne(`${baseUrl}/role-uuid-1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(mockDeleteResponse);
    });
  });
});
