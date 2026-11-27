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
import { InventoryReportComponent } from './inventory-report/inventory-report.component';
import { SalesReportComponent } from './sales-report/sales-report.component';
import { ProductsReportComponent } from './products-report/products-report.component';
import { ChannelsReportComponent } from './channels-report/channels-report.component';

describe('Reports Routing & RBAC Protection', () => {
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

  it('debe redirigir la ruta padre "reports" hacia "reports/inventory"', () => {
    const route = findAdminChildRoute('reports');
    expect(route).toBeDefined();
    expect(route?.redirectTo).toBe('reports/inventory');
    expect(route?.pathMatch).toBe('full');
  });

  const reportCases: ReadonlyArray<{
    path: string;
    component: unknown;
    label: string;
  }> = [
    { path: 'reports/inventory', component: InventoryReportComponent, label: 'Inventario' },
    { path: 'reports/sales', component: SalesReportComponent, label: 'Ventas' },
    { path: 'reports/products', component: ProductsReportComponent, label: 'Productos' },
    { path: 'reports/channels', component: ChannelsReportComponent, label: 'Canales' },
  ];

  for (const testCase of reportCases) {
    describe(`Route: ${testCase.path} (${testCase.label})`, () => {
      it('debe estar protegida por permissionGuard con requiredPermission REPORT_VIEW', () => {
        const route = findAdminChildRoute(testCase.path);
        expect(route).toBeDefined();
        expect(route?.canActivate).toContain(permissionGuard);
        expect(route?.data?.['requiredPermission']).toBe('REPORT_VIEW');
      });

      it('debe cargar de forma perezosa el componente correspondiente', async () => {
        const route = findAdminChildRoute(testCase.path);
        expect(route?.loadComponent).toBeDefined();
        if (route?.loadComponent) {
          const loaded = await (route.loadComponent() as Promise<unknown>);
          expect(loaded).toBe(testCase.component);
        }
      });

      it('debe permitir la navegación cuando el usuario posee REPORT_VIEW', () => {
        authStateSpy.hasPermission.and.returnValue(true);
        const route = findAdminChildRoute(testCase.path);
        const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

        const result = TestBed.runInInjectionContext(() =>
          permissionGuard(snapshot, { url: `/admin/${testCase.path}` } as RouterStateSnapshot)
        );

        expect(result).toBeTrue();
        expect(authStateSpy.hasPermission).toHaveBeenCalledWith('REPORT_VIEW');
        expect(snackBarSpy.open).not.toHaveBeenCalled();
      });

      it('debe bloquear la navegación y redirigir a /admin cuando falta REPORT_VIEW', () => {
        authStateSpy.hasPermission.and.returnValue(false);
        const route = findAdminChildRoute(testCase.path);
        const snapshot = { data: route?.data ?? {} } as unknown as ActivatedRouteSnapshot;

        const result = TestBed.runInInjectionContext(() =>
          permissionGuard(snapshot, { url: `/admin/${testCase.path}` } as RouterStateSnapshot)
        );

        expect(authStateSpy.hasPermission).toHaveBeenCalledWith('REPORT_VIEW');
        expect(snackBarSpy.open).toHaveBeenCalledWith(
          'No tienes permiso para acceder a esta sección.',
          'Cerrar',
          jasmine.any(Object)
        );
        expect(result instanceof UrlTree).toBeTrue();
        expect(router.serializeUrl(result as UrlTree)).toBe('/admin/sin-acceso');
      });
    });
  }
});
