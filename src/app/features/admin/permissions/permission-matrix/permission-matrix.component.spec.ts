import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { PermissionMatrixComponent } from './permission-matrix.component';
import { PermissionsService } from '../../../../core/services/permissions/permissions.service';
import { RolesService } from '../../../../core/services/roles/roles.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { RoleListItem } from '../../../../core/models/role.models';
import { PermissionMatrixResponse } from '../../../../core/models/permission.models';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';

describe('PermissionMatrixComponent', () => {
  let component: PermissionMatrixComponent;
  let fixture: ComponentFixture<PermissionMatrixComponent>;
  let permissionsServiceSpy: jasmine.SpyObj<PermissionsService>;
  let rolesServiceSpy: jasmine.SpyObj<RolesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockRoles: RoleListItem[] = [
    {
      id: 'role-sys',
      name: 'Administrador',
      description: 'Control total',
      isSystem: true,
      isActive: true,
      permissionsCount: 3,
      createdAt: '2026-08-01T00:00:00Z',
      updatedAt: '2026-08-01T00:00:00Z',
    },
    {
      id: 'role-custom',
      name: 'Vendedor',
      description: 'Ventas',
      isSystem: false,
      isActive: true,
      permissionsCount: 1,
      createdAt: '2026-08-10T00:00:00Z',
      updatedAt: '2026-08-10T00:00:00Z',
    },
  ];

  const mockMatrix: PermissionMatrixResponse = {
    roleId: 'role-custom',
    roleName: 'Vendedor',
    modules: [
      {
        moduleId: 'mod-2',
        moduleName: 'Productos',
        moduleCode: 'PRODUCTS',
        moduleOrder: 2,
        actions: [
          {
            actionId: 'act-1',
            actionCode: 'view',
            permissionId: 'perm-prod-view',
            permissionCode: 'PRODUCT_VIEW',
            isAssigned: true,
          },
          {
            actionId: 'act-2',
            actionCode: 'create',
            permissionId: 'perm-prod-create',
            permissionCode: 'PRODUCT_CREATE',
            isAssigned: false,
          },
        ],
      },
      {
        moduleId: 'mod-1',
        moduleName: 'Dashboard',
        moduleCode: 'DASHBOARD',
        moduleOrder: 1,
        actions: [
          {
            actionId: 'act-3',
            actionCode: 'view',
            permissionId: 'perm-dash-view',
            permissionCode: 'DASHBOARD_VIEW',
            isAssigned: false,
          },
        ],
      },
    ],
  };

  const createTestBed = (routeParams: Record<string, any> = { roleId: 'role-custom' }, hasEditPerm = true) => {
    permissionsServiceSpy = jasmine.createSpyObj('PermissionsService', [
      'getMatrix',
      'updateMatrix',
    ]);
    rolesServiceSpy = jasmine.createSpyObj('RolesService', ['listAll']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    rolesServiceSpy.listAll.and.returnValue(of(mockRoles));
    permissionsServiceSpy.getMatrix.and.returnValue(of(mockMatrix));
    authStateSpy.hasPermission.and.returnValue(hasEditPerm);
    authStateSpy.hasAnyPermission.and.returnValue(hasEditPerm);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PermissionsService, useValue: permissionsServiceSpy },
        { provide: RolesService, useValue: rolesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: routeParams } },
        },
      ],
      imports: [PermissionMatrixComponent],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    routerSpy = router as any;

    fixture = TestBed.createComponent(PermissionMatrixComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Carga inicial y selección de rol', () => {
    beforeEach(() => {
      createTestBed({ roleId: 'role-custom' });
    });

    it('debe cargar el catálogo de roles, seleccionar el roleId de la URL y obtener su matriz', () => {
      expect(component).toBeTruthy();
      expect(rolesServiceSpy.listAll).toHaveBeenCalled();
      expect(component.currentRoleId()).toBe('role-custom');
      expect(routerSpy.navigate).toHaveBeenCalledWith(
        ['/admin/permissions', 'role-custom'],
        { replaceUrl: true }
      );
      expect(permissionsServiceSpy.getMatrix).toHaveBeenCalledWith('role-custom');
      expect(component.isLoading()).toBeFalse();
    });

    it('debe ordenar los módulos por moduleOrder y calcular métricas de permisos', () => {
      const modules = component.modules();
      expect(modules.length).toBe(2);
      expect(modules[0].moduleCode).toBe('DASHBOARD');
      expect(modules[1].moduleCode).toBe('PRODUCTS');

      expect(component.totalPermissions()).toBe(3);
      expect(component.selectedCount()).toBe(1);
      expect(component.isDirty()).toBeFalse();
      expect(component.isPermissionSelected('perm-prod-view')).toBeTrue();
      expect(component.isPermissionSelected('perm-prod-create')).toBeFalse();
    });

    it('debe seleccionar el primer rol disponible si no hay roleId válido en la URL', () => {
      createTestBed({ roleId: 'inexistente' });
      expect(component.currentRoleId()).toBe('role-sys');
      expect(permissionsServiceSpy.getMatrix).toHaveBeenCalledWith('role-sys');
    });

    it('debe cambiar de rol al invocar selectRole()', () => {
      permissionsServiceSpy.getMatrix.calls.reset();
      component.selectRole('role-sys');

      expect(component.currentRoleId()).toBe('role-sys');
      expect(component.isSystemRole()).toBeTrue();
      expect(routerSpy.navigate).toHaveBeenCalledWith(
        ['/admin/permissions', 'role-sys'],
        { replaceUrl: true }
      );
      expect(permissionsServiceSpy.getMatrix).toHaveBeenCalledWith('role-sys');
    });
  });

  describe('Manipulación de permisos y módulos', () => {
    beforeEach(() => {
      createTestBed({ roleId: 'role-custom' });
    });

    it('debe alternar permisos individuales y actualizar isDirty()', () => {
      expect(component.isDirty()).toBeFalse();

      component.togglePermission('perm-prod-create');
      expect(component.isPermissionSelected('perm-prod-create')).toBeTrue();
      expect(component.selectedCount()).toBe(2);
      expect(component.isDirty()).toBeTrue();

      component.togglePermission('perm-prod-create');
      expect(component.isPermissionSelected('perm-prod-create')).toBeFalse();
      expect(component.isDirty()).toBeFalse();
    });

    it('debe alternar permiso desde teclado con Space o Enter', () => {
      const event = new KeyboardEvent('keydown', { key: ' ' });
      spyOn(event, 'preventDefault');

      component.onKeyDownPermission(event, 'perm-dash-view');

      expect(event.preventDefault).toHaveBeenCalled();
      expect(component.isPermissionSelected('perm-dash-view')).toBeTrue();
    });

    it('debe seleccionar y deseleccionar todos los permisos de un módulo con toggleModule()', () => {
      const productsMod = component.modules()[1]; // 1 de 2 seleccionados inicialmente
      expect(component.isModulePartial(productsMod)).toBeTrue();
      expect(component.isModuleSelected(productsMod)).toBeFalse();
      expect(component.selectedInModule(productsMod)).toBe(1);

      // Seleccionar todo el módulo
      component.toggleModule(productsMod);
      expect(component.isModuleSelected(productsMod)).toBeTrue();
      expect(component.isModulePartial(productsMod)).toBeFalse();
      expect(component.selectedInModule(productsMod)).toBe(2);

      // Deseleccionar todo el módulo
      component.toggleModule(productsMod);
      expect(component.isModuleSelected(productsMod)).toBeFalse();
      expect(component.selectedInModule(productsMod)).toBe(0);
    });

    it('debe revertir los cambios pendientes al invocar discard()', () => {
      component.togglePermission('perm-dash-view');
      component.togglePermission('perm-prod-view');
      expect(component.isDirty()).toBeTrue();

      component.discard();

      expect(component.isDirty()).toBeFalse();
      expect(component.isPermissionSelected('perm-prod-view')).toBeTrue();
      expect(component.isPermissionSelected('perm-dash-view')).toBeFalse();
    });
  });

  describe('Guardado de matriz (save)', () => {
    beforeEach(() => {
      createTestBed({ roleId: 'role-custom' });
    });

    it('debe guardar directamente sin diálogo para rol personalizado con al menos 1 permiso', () => {
      permissionsServiceSpy.updateMatrix.and.returnValue(
        of({
          message: 'Actualizado',
          permissions: [
            { id: 'perm-prod-view', code: 'PRODUCT_VIEW' },
            { id: 'perm-prod-create', code: 'PRODUCT_CREATE' },
          ],
        })
      );

      component.togglePermission('perm-prod-create');
      component.save();

      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(permissionsServiceSpy.updateMatrix).toHaveBeenCalledWith(
        'role-custom',
        jasmine.arrayWithExactContents(['perm-prod-view', 'perm-prod-create'])
      );
      expect(component.isSaving()).toBeFalse();
      expect(component.isDirty()).toBeFalse();
      expect(component.propagationNotice()).toBeTrue();
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Permisos del rol actualizados exitosamente.',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('debe solicitar confirmación antes de guardar cuando se desasignan todos los permisos', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(false),
      } as MatDialogRef<any>);

      component.togglePermission('perm-prod-view'); // 0 seleccionados
      expect(component.selectedCount()).toBe(0);

      component.save();

      expect(dialogSpy.open).toHaveBeenCalledWith(
        ConfirmDialogComponent,
        jasmine.objectContaining({
          data: jasmine.objectContaining({
            title: 'Confirmar cambios críticos',
            isDestructive: true,
          }),
        })
      );
      expect(permissionsServiceSpy.updateMatrix).not.toHaveBeenCalled();
    });

    it('debe solicitar confirmación antes de guardar cambios en un rol de sistema', () => {
      component.selectRole('role-sys');
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);
      permissionsServiceSpy.updateMatrix.and.returnValue(
        of({ message: 'OK', permissions: [] })
      );

      component.save();

      expect(dialogSpy.open).toHaveBeenCalledWith(ConfirmDialogComponent, jasmine.any(Object));
      expect(permissionsServiceSpy.updateMatrix).toHaveBeenCalledWith('role-sys', ['perm-prod-view']);
    });

    it('debe registrar errorMessage si falla updateMatrix()', () => {
      permissionsServiceSpy.updateMatrix.and.returnValue(
        throwError(() => ({
          status: 400,
          error: { message: ['Permiso inválido', 'Rol bloqueado'] },
        }))
      );

      component.togglePermission('perm-prod-create');
      component.save();

      expect(component.isSaving()).toBeFalse();
      expect(component.errorMessage()).toBe('Permiso inválido · Rol bloqueado');
    });
  });

  describe('Manejo de errores de carga, íconos y permisos RBAC', () => {
    it('debe mostrar error si falla listAll()', () => {
      createTestBed({ roleId: 'role-custom' });
      rolesServiceSpy.listAll.and.returnValue(throwError(() => ({ status: 500 })));

      component.ngOnInit();

      expect(component.errorMessage()).toBe('No se pudieron cargar los roles del sistema.');
    });

    it('debe mostrar mensaje 404 cuando getMatrix() devuelve Not Found', () => {
      createTestBed({ roleId: 'role-custom' });
      permissionsServiceSpy.getMatrix.and.returnValue(throwError(() => ({ status: 404 })));

      component.selectRole('role-custom');

      expect(component.isLoading()).toBeFalse();
      expect(component.errorMessage()).toBe('El rol seleccionado no existe.');
    });

    it('debe mapear correctamente los íconos de módulo en getModuleIcon()', () => {
      createTestBed({ roleId: 'role-custom' });
      expect(component.getModuleIcon('DASHBOARD')).toBe('dashboard');
      expect(component.getModuleIcon('USERS')).toBe('people');
      expect(component.getModuleIcon('ROLES')).toBe('admin_panel_settings');
      expect(component.getModuleIcon('PERMISSIONS')).toBe('key');
      expect(component.getModuleIcon('PRODUCTS')).toBe('inventory_2');
      expect(component.getModuleIcon('WAREHOUSES')).toBe('warehouse');
      expect(component.getModuleIcon('SALES')).toBe('shopping_cart');
      expect(component.getModuleIcon('REPORTS')).toBe('bar_chart');
      expect(component.getModuleIcon('ATTRIBUTES')).toBe('tune');
      expect(component.getModuleIcon('STOCK_MOVEMENTS')).toBe('swap_horiz');
      expect(component.getModuleIcon('OTHER')).toBe('folder');
    });

    it('debe ocultar controles de edición cuando el usuario no tiene PERMISSION_EDIT', () => {
      createTestBed({ roleId: 'role-custom' }, false);
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).not.toContain('Seleccionar todo');
      expect(el.textContent).not.toContain('Guardar Cambios');
    });
  });
});
