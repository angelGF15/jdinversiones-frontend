import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  Route,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';

import { routes } from '../../../app.routes';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { AuthState } from '../../../core/auth/auth.state';
import { OrdersListComponent } from './orders-list/orders-list.component';
import { OrderDetailComponent } from './order-detail/order-detail.component';

describe('Orders Routing & RBAC Protection', () => {
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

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

  function findExpectedRoute(path: string): Route | undefined {
    const adminRoute = routes.find((r) => r.path === 'admin');
    return adminRoute?.children?.find((r) => r.path === path);
  }

  it('debe redirigir la ruta padre "orders" hacia "orders/list"', () => {
    const route = findExpectedRoute('orders');
    expect(route).toBeDefined();
    expect(route?.redirectTo).toBe('orders/list');
    expect(route?.pathMatch).toBe('full');
  });

  describe('Route: orders/list', () => {
    it('debe proteger orders/list con permissionGuard y ORDER_VIEW', () => {
      const route = findExpectedRoute('orders/list');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('ORDER_VIEW');
    });

    it('debe cargar de forma perezosa OrdersListComponent', async () => {
      const route = findExpectedRoute('orders/list');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(OrdersListComponent);
      }
    });

    it('debe permitir navegar cuando el usuario tiene ORDER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);
      const route = findExpectedRoute('orders/list');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/orders/list' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('ORDER_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin cuando falta ORDER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);
      const route = findExpectedRoute('orders/list');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/orders/list' } as RouterStateSnapshot)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('ORDER_VIEW');
      expect(snackBarSpy.open).toHaveBeenCalled();
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });

  describe('Route: orders/:id', () => {
    it('debe proteger orders/:id con permissionGuard y ORDER_VIEW', () => {
      const route = findExpectedRoute('orders/:id');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('ORDER_VIEW');
    });

    it('debe cargar de forma perezosa OrderDetailComponent', async () => {
      const route = findExpectedRoute('orders/:id');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(OrderDetailComponent);
      }
    });

    it('debe permitir navegar al detalle cuando el usuario tiene ORDER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);
      const route = findExpectedRoute('orders/:id');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/orders/ord-1' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('ORDER_VIEW');
    });
  });
});
