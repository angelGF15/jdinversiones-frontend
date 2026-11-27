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
import { LotsListComponent } from './lots-list/lots-list.component';
import { LotFormComponent } from './lot-form/lot-form.component';
import { LotDetailComponent } from './lot-detail/lot-detail.component';

describe('Lots Routing & RBAC Protection', () => {
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockState = { url: '/admin/inventory/lots' } as RouterStateSnapshot;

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

  function findLotRoute(path: string): Route | undefined {
    const adminRoute = routes.find((r) => r.path === 'admin');
    return adminRoute?.children?.find((r) => r.path === path);
  }

  it('debe declarar inventory/lots/new estrictamente ANTES de inventory/lots/:id para evitar colisión', () => {
    const adminRoute = routes.find((r) => r.path === 'admin');
    const children = adminRoute?.children ?? [];
    const newIndex = children.findIndex((r) => r.path === 'inventory/lots/new');
    const detailIndex = children.findIndex((r) => r.path === 'inventory/lots/:id');

    expect(newIndex).toBeGreaterThan(-1);
    expect(detailIndex).toBeGreaterThan(-1);
    expect(newIndex).toBeLessThan(detailIndex);
  });

  describe('Route: inventory/lots (Listado)', () => {
    it('debe registrar la ruta "inventory/lots" protegida con INVENTORY_LOTS_VIEW', () => {
      const route = findLotRoute('inventory/lots');
      expect(route).toBeDefined();
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('INVENTORY_LOTS_VIEW');
    });

    it('debe cargar de forma perezosa LotsListComponent', async () => {
      const route = findLotRoute('inventory/lots');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(LotsListComponent);
      }
    });

    it('debe permitir acceso con INVENTORY_LOTS_VIEW y bloquear sin permiso redirigiendo a /admin', () => {
      const route = findLotRoute('inventory/lots');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      authStateSpy.hasPermission.and.returnValue(true);
      const allowed = TestBed.runInInjectionContext(() => permissionGuard(snapshot, mockState));
      expect(allowed).toBeTrue();

      authStateSpy.hasPermission.and.returnValue(false);
      const blocked = TestBed.runInInjectionContext(() => permissionGuard(snapshot, mockState));
      expect(blocked instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(blocked as UrlTree)).toBe('/admin/sin-acceso');
      expect(snackBarSpy.open).toHaveBeenCalled();
    });
  });

  describe('Route: inventory/lots/new (Creación)', () => {
    it('debe registrar la ruta "inventory/lots/new" protegida con INVENTORY_LOTS_CREATE', () => {
      const route = findLotRoute('inventory/lots/new');
      expect(route).toBeDefined();
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('INVENTORY_LOTS_CREATE');
    });

    it('debe cargar de forma perezosa LotFormComponent', async () => {
      const route = findLotRoute('inventory/lots/new');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(LotFormComponent);
      }
    });
  });

  describe('Route: inventory/lots/:id (Detalle)', () => {
    it('debe registrar la ruta "inventory/lots/:id" protegida con INVENTORY_LOTS_VIEW', () => {
      const route = findLotRoute('inventory/lots/:id');
      expect(route).toBeDefined();
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('INVENTORY_LOTS_VIEW');
    });

    it('debe cargar de forma perezosa LotDetailComponent', async () => {
      const route = findLotRoute('inventory/lots/:id');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(LotDetailComponent);
      }
    });
  });

  describe('Route: inventory/lots/:id/edit (Edición)', () => {
    it('debe registrar la ruta "inventory/lots/:id/edit" protegida con INVENTORY_LOTS_EDIT', () => {
      const route = findLotRoute('inventory/lots/:id/edit');
      expect(route).toBeDefined();
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('INVENTORY_LOTS_EDIT');
    });

    it('debe cargar de forma perezosa LotFormComponent', async () => {
      const route = findLotRoute('inventory/lots/:id/edit');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(LotFormComponent);
      }
    });
  });
});
