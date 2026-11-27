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
import { MovementsPageComponent } from './movements-page/movements-page.component';

describe('Movements Routing & RBAC Protection', () => {
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockState = { url: '/admin/inventory/movements' } as RouterStateSnapshot;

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

  describe('Route: inventory/movements (Kardex y Existencias)', () => {
    it('debe registrar la ruta "inventory/movements" bajo el shell de administración', () => {
      const route = findAdminChildRoute('inventory/movements');
      expect(route).toBeDefined();
      expect(route?.path).toBe('inventory/movements');
    });

    it('debe proteger la ruta con permissionGuard y exigir permiso INVENTORY_VIEW', () => {
      const route = findAdminChildRoute('inventory/movements');
      expect(route?.canActivate).toContain(permissionGuard);
      expect(route?.data?.['requiredPermission']).toBe('INVENTORY_VIEW');
    });

    it('debe cargar de forma perezosa (lazy) MovementsPageComponent', async () => {
      const route = findAdminChildRoute('inventory/movements');
      expect(route?.loadComponent).toBeDefined();

      if (route?.loadComponent) {
        const loaded = await (route.loadComponent() as Promise<unknown>);
        expect(loaded).toBe(MovementsPageComponent);
      }
    });

    it('debe permitir la navegación cuando el usuario posee INVENTORY_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(true);

      const route = findAdminChildRoute('inventory/movements');
      const routeSnapshot = {
        data: route?.data ?? {},
      } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(routeSnapshot, mockState)
      );

      expect(result).toBeTrue();
      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('INVENTORY_VIEW');
      expect(snackBarSpy.open).not.toHaveBeenCalled();
    });

    it('debe bloquear la navegación y redirigir a /admin si el usuario carece de INVENTORY_VIEW', () => {
      authStateSpy.hasPermission.and.returnValue(false);

      const route = findAdminChildRoute('inventory/movements');
      const routeSnapshot = {
        data: route?.data ?? {},
      } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() =>
        permissionGuard(routeSnapshot, mockState)
      );

      expect(authStateSpy.hasPermission).toHaveBeenCalledWith('INVENTORY_VIEW');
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
