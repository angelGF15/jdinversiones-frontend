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
import { CustomersListComponent } from './customers-list/customers-list.component';
import { CustomerDetailComponent } from './customer-detail/customer-detail.component';

describe('Customers Routing & RBAC Protection', () => {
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

  it('debe redirigir la ruta padre "customers" hacia "customers/list"', () => {
    const route = findExpectedRoute('customers');
    expect(route).toBeDefined();
    expect(route?.redirectTo).toBe('customers/list');
    expect(route?.pathMatch).toBe('full');
  });

  describe('Route: customers/list', () => {
    it('debe proteger customers/list con permissionGuard y CUSTOMER_VIEW', () => {
      const route = findExpectedRoute('customers/list');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('CUSTOMER_VIEW');
    });

    it('debe cargar de forma perezosa CustomersListComponent', async () => {
      const route = findExpectedRoute('customers/list');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(CustomersListComponent);
      }
    });

    it('debe permitir navegar cuando el usuario tiene CUSTOMER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);
      const route = findExpectedRoute('customers/list');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/customers/list' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('CUSTOMER_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin cuando falta CUSTOMER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);
      const route = findExpectedRoute('customers/list');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/customers/list' } as RouterStateSnapshot)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('CUSTOMER_VIEW');
      expect(snackBarSpy.open).toHaveBeenCalled();
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });

  describe('Route: customers/:id', () => {
    it('debe proteger customers/:id con permissionGuard y CUSTOMER_VIEW', () => {
      const route = findExpectedRoute('customers/:id');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('CUSTOMER_VIEW');
    });

    it('debe cargar de forma perezosa CustomerDetailComponent', async () => {
      const route = findExpectedRoute('customers/:id');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(CustomerDetailComponent);
      }
    });

    it('debe permitir navegar al detalle cuando el usuario tiene CUSTOMER_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);
      const route = findExpectedRoute('customers/:id');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/customers/cust-1' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('CUSTOMER_VIEW');
    });
  });
});
