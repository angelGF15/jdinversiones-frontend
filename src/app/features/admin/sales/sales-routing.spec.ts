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

import { routes } from '../../../app.routes';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { AuthState } from '../../../core/auth/auth.state';
import { SaleRegisterComponent } from './register/sale-register/sale-register.component';
import { SalesHistoryListComponent } from './history/sales-history-list/sales-history-list.component';
import { ChannelsListComponent } from './channels/channels-list/channels-list.component';

describe('Sales Routing & RBAC Protection', () => {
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

  function findAdminChildRoute(path: string): Route | undefined {
    const adminRoute = routes.find((r) => r.path === 'admin');
    return adminRoute?.children?.find((r) => r.path === path);
  }

  describe('Route: sales/register (Registro de Ventas)', () => {
    it('debe registrar la ruta "sales/register" bajo el shell de administración', () => {
      const route = findAdminChildRoute('sales/register');
      expect(route).toBeDefined();
      expect(route?.path).toBe('sales/register');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso SALES_CREATE', () => {
      const route = findAdminChildRoute('sales/register');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('SALES_CREATE');
    });

    it('debe cargar de forma perezosa (lazy) SaleRegisterComponent', async () => {
      const route = findAdminChildRoute('sales/register');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(SaleRegisterComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee SALES_CREATE', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findAdminChildRoute('sales/register');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/register' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_CREATE');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin si carece de SALES_CREATE', () => {
      authStateSpy.hasPermission.and.returnValue(false);

      const route = findAdminChildRoute('sales/register');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/register' } as RouterStateSnapshot)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_CREATE');
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No tienes permiso para acceder a esta sección.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });

  describe('Route: sales/history (Historial de Ventas)', () => {
    it('debe registrar la ruta "sales/history" bajo el shell de administración', () => {
      const route = findAdminChildRoute('sales/history');
      expect(route).toBeDefined();
      expect(route?.path).toBe('sales/history');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso SALES_VIEW', () => {
      const route = findAdminChildRoute('sales/history');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('SALES_VIEW');
    });

    it('debe cargar de forma perezosa (lazy) SalesHistoryListComponent', async () => {
      const route = findAdminChildRoute('sales/history');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(SalesHistoryListComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee SALES_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findAdminChildRoute('sales/history');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/history' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin si carece de SALES_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);

      const route = findAdminChildRoute('sales/history');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/history' } as RouterStateSnapshot)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_VIEW');
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No tienes permiso para acceder a esta sección.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });

  describe('Route: sales/channels (Canales de Venta)', () => {
    it('debe registrar la ruta "sales/channels" bajo el shell de administración', () => {
      const route = findAdminChildRoute('sales/channels');
      expect(route).toBeDefined();
      expect(route?.path).toBe('sales/channels');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso SALES_CHANNEL_VIEW', () => {
      const route = findAdminChildRoute('sales/channels');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('SALES_CHANNEL_VIEW');
    });

    it('debe cargar de forma perezosa (lazy) ChannelsListComponent', async () => {
      const route = findAdminChildRoute('sales/channels');
      expect(route?.loadComponent).toBeDefined();
      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(ChannelsListComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee SALES_CHANNEL_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findAdminChildRoute('sales/channels');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/channels' } as RouterStateSnapshot)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_CHANNEL_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin si carece de SALES_CHANNEL_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);

      const route = findAdminChildRoute('sales/channels');
      const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(snapshot, { url: '/admin/sales/channels' } as RouterStateSnapshot)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('SALES_CHANNEL_VIEW');
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No tienes permiso para acceder a esta sección.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
    });
  });
});
