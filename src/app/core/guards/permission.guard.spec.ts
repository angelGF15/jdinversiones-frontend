import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { permissionGuard } from './permission.guard';
import { AuthState } from '../auth/auth.state';

describe('permissionGuard', () => {
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockState = { url: '/admin/users' } as RouterStateSnapshot;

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

  it('debe permitir el acceso si la ruta no define requiredPermission', () => {
    const routeWithoutPermission = { data: {} } as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(routeWithoutPermission, mockState)
    );

    expect(result).toBeTrue();
    expect(authStateSpy.hasPermission).not.toHaveBeenCalled();
    expect(snackBarSpy.open).not.toHaveBeenCalled();
  });

  it('debe permitir el acceso si el usuario posee el permiso requerido', () => {
    authStateSpy.hasPermission.and.returnValue(true);

    const routeWithPermission = {
      data: { requiredPermission: 'USER_VIEW' },
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(routeWithPermission, mockState)
    );

    expect(result).toBeTrue();
    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('USER_VIEW');
    expect(snackBarSpy.open).not.toHaveBeenCalled();
  });

  it('debe denegar el acceso, mostrar snackbar y redirigir a /admin/dashboard si falta el permiso pero tiene DASHBOARD_VIEW', () => {
    authStateSpy.hasPermission.and.callFake((perm: string) => perm === 'DASHBOARD_VIEW');

    const routeWithPermission = {
      data: { requiredPermission: 'USER_CREATE' },
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(routeWithPermission, mockState)
    );

    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('USER_CREATE');
    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('DASHBOARD_VIEW');
    expect(snackBarSpy.open).toHaveBeenCalledWith(
      'No tienes permiso para acceder a esta sección.',
      'Cerrar',
      jasmine.any(Object)
    );
    expect(result instanceof UrlTree).toBeTrue();
    const urlTree = result as UrlTree;
    expect(router.serializeUrl(urlTree)).toBe('/admin/dashboard');
  });

  it('debe redirigir a /admin/sin-acceso si falta el permiso requerido y tampoco posee DASHBOARD_VIEW', () => {
    authStateSpy.hasPermission.and.returnValue(false);

    const routeWithPermission = {
      data: { requiredPermission: 'USER_CREATE' },
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(routeWithPermission, mockState)
    );

    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('USER_CREATE');
    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('DASHBOARD_VIEW');
    expect(snackBarSpy.open).toHaveBeenCalledWith(
      'No tienes permiso para acceder a esta sección.',
      'Cerrar',
      jasmine.any(Object)
    );
    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
  });

  it('debe redirigir directamente a /admin/sin-acceso si falta DASHBOARD_VIEW en /admin/dashboard (sin bucles)', () => {
    authStateSpy.hasPermission.and.returnValue(false);

    const dashboardRoute = {
      data: { requiredPermission: 'DASHBOARD_VIEW' },
    } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(dashboardRoute, { url: '/admin/dashboard' } as RouterStateSnapshot)
    );

    expect(authStateSpy.hasPermission).toHaveBeenCalledWith('DASHBOARD_VIEW');
    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
  });
});
