import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError, Subject } from 'rxjs';

import { RolesListComponent } from './roles-list.component';
import { RolesService } from '../../../../core/services/roles/roles.service';
import { AuthState } from '../../../../core/auth/auth.state';
import {
  CloneRoleRequest,
  Role,
  RoleListItem,
  RoleListResponse,
} from '../../../../core/models/role.models';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { CloneRoleDialogComponent } from '../dialogs/clone-role-dialog/clone-role-dialog.component';

describe('RolesListComponent', () => {
  let component: RolesListComponent;
  let fixture: ComponentFixture<RolesListComponent>;
  let rolesServiceSpy: jasmine.SpyObj<RolesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let routerSpy: jasmine.SpyObj<Router>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let queryParamsSubject: Subject<any>;

  const mockRoles: RoleListItem[] = [
    {
      id: 'role-sys-1',
      name: 'Administrador',
      description: 'Acceso total al sistema',
      isSystem: true,
      isActive: true,
      permissionsCount: 32,
      createdAt: '2026-08-01T10:00:00.000Z',
      updatedAt: '2026-08-01T10:00:00.000Z',
    },
    {
      id: 'role-custom-1',
      name: 'Vendedor',
      description: 'Gestión comercial',
      isSystem: false,
      isActive: true,
      permissionsCount: 8,
      createdAt: '2026-08-15T10:00:00.000Z',
      updatedAt: '2026-08-15T10:00:00.000Z',
    },
    {
      id: 'role-custom-inactive',
      name: 'Cajero Temporal',
      description: null,
      isSystem: false,
      isActive: false,
      permissionsCount: 4,
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-01T10:00:00.000Z',
    },
  ];

  const mockListResponse: RoleListResponse = {
    items: mockRoles,
    total: 3,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<any>();
    rolesServiceSpy = jasmine.createSpyObj('RolesService', [
      'list',
      'setStatus',
      'clone',
      'remove',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    rolesServiceSpy.list.and.returnValue(of(mockListResponse));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    const mockActivatedRoute = {
      snapshot: { queryParams: {} },
      queryParams: queryParamsSubject.asObservable(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: RolesService, useValue: rolesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
      imports: [RolesListComponent],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    routerSpy = router as any;

    fixture = TestBed.createComponent(RolesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    queryParamsSubject.complete();
    component.queryState.destroy();
  });

  it('debe crearse, listar roles y actualizar las señales reactivas', () => {
    expect(component).toBeTruthy();
    expect(rolesServiceSpy.list).toHaveBeenCalled();
    expect(component.items().length).toBe(3);
    expect(component.total()).toBe(3);
    expect(component.totalPages()).toBe(1);
    expect(component.isLoading()).toBeFalse();
    expect(component.errorMessage()).toBeNull();
  });

  it('debe filtrar y paginar invocando list() con los nuevos parámetros de consulta', () => {
    rolesServiceSpy.list.calls.reset();

    component.onFilterChange({ search: 'vendedor', isActive: true });
    fixture.detectChanges();
    expect(rolesServiceSpy.list).toHaveBeenCalledWith(
      jasmine.objectContaining({ search: 'vendedor', isActive: true, page: 1 })
    );

    component.onPageChange(2);
    fixture.detectChanges();
    expect(rolesServiceSpy.list).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 2 })
    );

    component.onPageSizeChange(50);
    fixture.detectChanges();
    expect(rolesServiceSpy.list).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 1, limit: 50 })
    );
  });

  it('debe reintentar sincronizando la URL al invocar retry()', () => {
    spyOn(component.queryState, 'applyToUrl');
    component.retry();
    expect(component.queryState.applyToUrl).toHaveBeenCalled();
  });

  it('debe manejar errores de la API en list() asignando errorMessage y deteniendo isLoading', () => {
    rolesServiceSpy.list.and.returnValue(
      throwError(() => ({
        error: { message: 'Error al consultar roles' },
      }))
    );

    component.onFilterChange({ search: 'fallo' });
    fixture.detectChanges();

    expect(component.isLoading()).toBeFalse();
    expect(component.errorMessage()).toBe('Error al consultar roles');
  });

  it('debe unir mensajes de error en arreglo si la API devuelve un array', () => {
    rolesServiceSpy.list.and.returnValue(
      throwError(() => ({
        error: { message: ['Filtro inválido', 'Página fuera de rango'] },
      }))
    );

    component.onFilterChange({ search: 'array_err' });
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Filtro inválido · Página fuera de rango');
  });

  describe('Navegación y Utilidades', () => {
    it('debe navegar a edición al invocar onEditRole()', () => {
      component.onEditRole(mockRoles[1]);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/roles', 'role-custom-1', 'edit']);
    });

    it('debe navegar a la matriz de permisos al invocar onOpenMatrix()', () => {
      component.onOpenMatrix(mockRoles[1]);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/permissions', 'role-custom-1']);
    });

    it('debe mapear el ícono contextual adecuado según el nombre del rol', () => {
      expect(component.getRoleIcon('Administrador')).toBe('admin_panel_settings');
      expect(component.getRoleIcon('Vendedor')).toBe('point_of_sale');
      expect(component.getRoleIcon('Cajero')).toBe('payments');
      expect(component.getRoleIcon('Jefe de Almacen')).toBe('inventory_2');
      expect(component.getRoleIcon('Supervisor')).toBe('verified_user');
      expect(component.getRoleIcon('Soporte Técnico')).toBe('support_agent');
      expect(component.getRoleIcon('Personalizado')).toBe('security');
    });
  });

  describe('Estado Activo / Inactivo (onToggleStatus)', () => {
    it('debe impedir desactivar un rol de sistema activo y mostrar un snackbar', () => {
      component.onToggleStatus(mockRoles[0]); // isSystem: true, isActive: true

      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(rolesServiceSpy.setStatus).not.toHaveBeenCalled();
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Los roles de sistema no se pueden desactivar.',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('no debe llamar a setStatus si se cancela el diálogo de confirmación', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(false),
      } as MatDialogRef<any>);

      component.onToggleStatus(mockRoles[1]);

      expect(dialogSpy.open).toHaveBeenCalledWith(ConfirmDialogComponent, jasmine.any(Object));
      expect(rolesServiceSpy.setStatus).not.toHaveBeenCalled();
    });

    it('debe desactivar el rol personalizado y actualizar reactivamente items al confirmar', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);

      const updatedRole: Role = {
        id: 'role-custom-1',
        name: 'Vendedor',
        description: 'Gestión comercial',
        isSystem: false,
        isActive: false,
        permissions: [],
        createdAt: '2026-08-15T10:00:00.000Z',
        updatedAt: '2026-09-10T10:00:00.000Z',
      };
      rolesServiceSpy.setStatus.and.returnValue(of(updatedRole));

      component.onToggleStatus(mockRoles[1]);

      expect(dialogSpy.open).toHaveBeenCalledWith(
        ConfirmDialogComponent,
        jasmine.objectContaining({
          data: jasmine.objectContaining({
            title: 'Desactivar rol',
            isDestructive: true,
          }),
        })
      );
      expect(rolesServiceSpy.setStatus).toHaveBeenCalledWith('role-custom-1', false);

      const target = component.items().find((r) => r.id === 'role-custom-1');
      expect(target?.isActive).toBeFalse();
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol "Vendedor" desactivado exitosamente',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('debe activar un rol inactivo cuando se confirma el diálogo', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);

      const updatedRole: Role = {
        id: 'role-custom-inactive',
        name: 'Cajero Temporal',
        description: null,
        isSystem: false,
        isActive: true,
        permissions: [],
        createdAt: '2026-09-01T10:00:00.000Z',
        updatedAt: '2026-09-10T10:00:00.000Z',
      };
      rolesServiceSpy.setStatus.and.returnValue(of(updatedRole));

      component.onToggleStatus(mockRoles[2]);

      expect(dialogSpy.open).toHaveBeenCalledWith(
        ConfirmDialogComponent,
        jasmine.objectContaining({
          data: jasmine.objectContaining({
            title: 'Activar rol',
            isDestructive: false,
          }),
        })
      );
      expect(rolesServiceSpy.setStatus).toHaveBeenCalledWith('role-custom-inactive', true);
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol "Cajero Temporal" activado exitosamente',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('debe mostrar snackbar si falla setStatus()', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);

      rolesServiceSpy.setStatus.and.returnValue(
        throwError(() => ({
          status: 400,
          error: { message: 'No se pudo cambiar el estado del rol.' },
        }))
      );

      component.onToggleStatus(mockRoles[1]);

      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No se pudo cambiar el estado del rol.',
        'Cerrar',
        jasmine.any(Object)
      );
    });
  });

  describe('Clonación de Rol (onCloneRole)', () => {
    it('no debe llamar a clone() si se cancela CloneRoleDialogComponent', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(null),
      } as MatDialogRef<any>);

      component.onCloneRole(mockRoles[1]);

      expect(dialogSpy.open).toHaveBeenCalledWith(
        CloneRoleDialogComponent,
        jasmine.objectContaining({
          data: {
            sourceRoleName: 'Vendedor',
            sourcePermissionsCount: 8,
          },
        })
      );
      expect(rolesServiceSpy.clone).not.toHaveBeenCalled();
    });

    it('debe clonar el rol, mostrar snackbar y recargar el listado al confirmar', () => {
      const clonePayload: CloneRoleRequest = {
        name: 'Vendedor Sucursal',
        description: 'Copia para tienda sur',
      };
      const clonedRole: Role = {
        id: 'role-cloned-1',
        name: 'Vendedor Sucursal',
        description: 'Copia para tienda sur',
        isSystem: false,
        isActive: true,
        permissions: [],
        createdAt: '2026-09-12T10:00:00.000Z',
        updatedAt: '2026-09-12T10:00:00.000Z',
      };

      dialogSpy.open.and.returnValue({
        afterClosed: () => of(clonePayload),
      } as MatDialogRef<any>);
      rolesServiceSpy.clone.and.returnValue(of(clonedRole));
      spyOn(component.queryState, 'applyToUrl');

      component.onCloneRole(mockRoles[1]);

      expect(rolesServiceSpy.clone).toHaveBeenCalledWith('role-custom-1', clonePayload);
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol "Vendedor Sucursal" clonado exitosamente',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(component.queryState.applyToUrl).toHaveBeenCalled();
    });

    it('debe mostrar snackbar si falla la clonación en el backend', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of({ name: 'Administrador', description: null }),
      } as MatDialogRef<any>);
      rolesServiceSpy.clone.and.returnValue(
        throwError(() => ({
          status: 409,
          error: { message: 'Ya existe un rol con ese nombre.' },
        }))
      );

      component.onCloneRole(mockRoles[1]);

      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Ya existe un rol con ese nombre.',
        'Cerrar',
        jasmine.any(Object)
      );
    });
  });

  describe('Eliminación de Rol (onDeleteRole)', () => {
    it('debe impedir eliminar un rol de sistema y mostrar un snackbar', () => {
      component.onDeleteRole(mockRoles[0]); // isSystem: true

      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(rolesServiceSpy.remove).not.toHaveBeenCalled();
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Los roles de sistema no se pueden eliminar.',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('no debe llamar a remove() si se cancela la confirmación', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(false),
      } as MatDialogRef<any>);

      component.onDeleteRole(mockRoles[1]);

      expect(dialogSpy.open).toHaveBeenCalledWith(ConfirmDialogComponent, jasmine.any(Object));
      expect(rolesServiceSpy.remove).not.toHaveBeenCalled();
    });

    it('debe eliminar el rol, quitarlo de items, decrementar total y notificar con snackbar', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);
      rolesServiceSpy.remove.and.returnValue(of({ message: 'Eliminado' }));

      component.onDeleteRole(mockRoles[1]);

      expect(rolesServiceSpy.remove).toHaveBeenCalledWith('role-custom-1');
      expect(component.items().some((r) => r.id === 'role-custom-1')).toBeFalse();
      expect(component.total()).toBe(2);
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol "Vendedor" eliminado exitosamente',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('debe mostrar snackbar si falla la eliminación (ej. 409 con usuarios asignados)', () => {
      dialogSpy.open.and.returnValue({
        afterClosed: () => of(true),
      } as MatDialogRef<any>);
      rolesServiceSpy.remove.and.returnValue(
        throwError(() => ({
          status: 409,
          error: { message: 'No se puede eliminar el rol porque tiene usuarios asignados.' },
        }))
      );

      component.onDeleteRole(mockRoles[1]);

      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'No se puede eliminar el rol porque tiene usuarios asignados.',
        'Cerrar',
        jasmine.any(Object)
      );
    });
  });

  describe('Permisos RBAC en plantilla', () => {
    it('debe renderizar acciones y botón Nuevo Rol cuando el usuario tiene los permisos', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('Nuevo Rol');
      expect(el.querySelector('button[aria-label="Editar rol Vendedor"]')).toBeTruthy();
      expect(el.querySelector('button[aria-label="Configurar permisos del rol Vendedor"]')).toBeTruthy();
      expect(el.querySelector('button[aria-label="Clonar rol Vendedor"]')).toBeTruthy();
      expect(el.querySelector('button[aria-label="Eliminar rol Vendedor"]')).toBeTruthy();
    });

    it('debe ocultar controles protegidos cuando hasPermission retorna false', () => {
      authStateSpy.hasPermission.and.returnValue(false);
      const restrictedFixture = TestBed.createComponent(RolesListComponent);
      restrictedFixture.detectChanges();

      const el: HTMLElement = restrictedFixture.nativeElement;
      expect(el.textContent).not.toContain('Nuevo Rol');
      expect(el.querySelector('button[aria-label="Editar rol Vendedor"]')).toBeNull();
      expect(el.querySelector('button[aria-label="Configurar permisos del rol Vendedor"]')).toBeNull();
      expect(el.querySelector('button[aria-label="Clonar rol Vendedor"]')).toBeNull();
      expect(el.querySelector('button[aria-label="Eliminar rol Vendedor"]')).toBeNull();

      restrictedFixture.componentInstance.queryState.destroy();
    });
  });
});
