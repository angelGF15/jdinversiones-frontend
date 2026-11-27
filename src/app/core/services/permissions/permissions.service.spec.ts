import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PermissionsService } from './permissions.service';
import { environment } from '../../../../environments/environment';
import {
  PermissionMatrixResponse,
  UpdatePermissionMatrixResponse,
} from '../../models/permission.models';

describe('PermissionsService', () => {
  let service: PermissionsService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/permissions`;

  const mockMatrixResponse: PermissionMatrixResponse = {
    roleId: 'role-uuid-1',
    roleName: 'Vendedor',
    modules: [
      {
        moduleId: 'mod-1',
        moduleName: 'Productos',
        moduleCode: 'PRODUCTS',
        moduleOrder: 1,
        actions: [
          {
            actionId: 'act-1',
            actionCode: 'view',
            permissionId: 'perm-1',
            permissionCode: 'PRODUCT_VIEW',
            isAssigned: true,
          },
          {
            actionId: 'act-2',
            actionCode: 'create',
            permissionId: 'perm-2',
            permissionCode: 'PRODUCT_CREATE',
            isAssigned: false,
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        PermissionsService,
      ],
    });

    service = TestBed.inject(PermissionsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('getMatrix()', () => {
    it('debe enviar GET /permissions/matrix con el parámetro roleId y retornar la matriz', () => {
      service.getMatrix('role-uuid-1').subscribe((res) => {
        expect(res).toEqual(mockMatrixResponse);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === `${baseUrl}/matrix` &&
          request.method === 'GET' &&
          request.params.get('roleId') === 'role-uuid-1'
        );
      });

      req.flush(mockMatrixResponse);
    });
  });

  describe('updateMatrix()', () => {
    it('debe enviar PUT /permissions/matrix/:roleId con { permissionIds }', () => {
      const permissionIds = ['perm-1', 'perm-2'];
      const mockUpdateResponse: UpdatePermissionMatrixResponse = {
        message: 'Permisos actualizados exitosamente',
        permissions: [
          { id: 'perm-1', code: 'PRODUCT_VIEW' },
          { id: 'perm-2', code: 'PRODUCT_CREATE' },
        ],
      };

      service.updateMatrix('role-uuid-1', permissionIds).subscribe((res) => {
        expect(res).toEqual(mockUpdateResponse);
      });

      const req = httpMock.expectOne(`${baseUrl}/matrix/role-uuid-1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ permissionIds });
      req.flush(mockUpdateResponse);
    });

    it('debe permitir enviar un arreglo vacío de permissionIds para desasignar todos los permisos', () => {
      const mockUpdateResponse: UpdatePermissionMatrixResponse = {
        message: 'Permisos actualizados exitosamente',
        permissions: [],
      };

      service.updateMatrix('role-uuid-1', []).subscribe((res) => {
        expect(res.permissions).toEqual([]);
      });

      const req = httpMock.expectOne(`${baseUrl}/matrix/role-uuid-1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ permissionIds: [] });
      req.flush(mockUpdateResponse);
    });
  });
});
