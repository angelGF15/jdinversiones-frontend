import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import {
  Router,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  Route,
} from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { routes } from '../../../../app.routes';
import { permissionGuard } from '../../../../core/guards/permission.guard';
import { AuthState } from '../../../../core/auth/auth.state';
import { WarehousesListComponent } from './warehouses-list/warehouses-list.component';
import { WarehouseDetailComponent } from './warehouse-detail/warehouse-detail.component';

describe('Warehouses Routing & RBAC Protection', () => {
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockState = { url: '/admin/inventory/warehouses' } as RouterStateSnapshot;

  beforeEach(() => {
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    router = TestBed.inject(Router);
  });

  function findWarehouseRoute(path: string): Route | undefined {
    const adminRoute = routes.find((r) => r.path === 'admin');
    return adminRoute?.children?.find((r) => r.path === path);
  }

  describe('Route: inventory/warehouses (Listado)', () => {
    it('debe registrar la ruta "inventory/warehouses" bajo el shell de administración', () => {
      const route = findWarehouseRoute('inventory/warehouses');
      expect(route).toBeDefined();
      expect(route?.path).toBe('inventory/warehouses');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso WAREHOUSE_VIEW', () => {
      const route = findWarehouseRoute('inventory/warehouses');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('WAREHOUSE_VIEW');
    });

    it('debe cargar de forma perezosa (lazy) WarehousesListComponent', async () => {
      const route = findWarehouseRoute('inventory/warehouses');
      expect(route?.loadComponent).toBeDefined();

      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(WarehousesListComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee WAREHOUSE_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findWarehouseRoute('inventory/warehouses');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, mockState)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('WAREHOUSE_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin si carece de WAREHOUSE_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);

      const route = findWarehouseRoute('inventory/warehouses');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, mockState)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('WAREHOUSE_VIEW');
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No tienes permiso para acceder a esta sección.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });

  describe('Route: inventory/warehouses/:id (Detalle)', () => {
    it('debe registrar la ruta "inventory/warehouses/:id" bajo el shell de administración', () => {
      const route = findWarehouseRoute('inventory/warehouses/:id');
      expect(route).toBeDefined();
      expect(route?.path).toBe('inventory/warehouses/:id');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso WAREHOUSE_VIEW', () => {
      const route = findWarehouseRoute('inventory/warehouses/:id');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('WAREHOUSE_VIEW');
    });

    it('debe cargar de forma perezosa (lazy) WarehouseDetailComponent', async () => {
      const route = findWarehouseRoute('inventory/warehouses/:id');
      expect(route?.loadComponent).toBeDefined();

      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(WarehouseDetailComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee WAREHOUSE_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findWarehouseRoute('inventory/warehouses/:id');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/inventory/warehouses/wh-1' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('WAREHOUSE_VIEW');
    });
  });
});
