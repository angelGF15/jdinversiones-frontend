import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { RoleFormComponent } from './role-form.component';
import { RolesService } from '../../../../core/services/roles/roles.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { Role } from '../../../../core/models/role.models';

describe('RoleFormComponent', () => {
  let component: RoleFormComponent;
  let fixture: ComponentFixture<RoleFormComponent>;
  let rolesServiceSpy: jasmine.SpyObj<RolesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockRole: Role = {
    id: 'role-uuid-1',
    name: 'Vendedor',
    description: 'Acceso a ventas y clientes',
    isSystem: false,
    isActive: true,
    permissions: [
      { id: 'perm-1', code: 'SALE_VIEW' },
      { id: 'perm-2', code: 'SALE_CREATE' },
    ],
    createdAt: '2026-09-01T12:00:00.000Z',
    updatedAt: '2026-09-02T12:00:00.000Z',
  };

  const createTestBed = (
    routeParams: Record<string, any> = {},
    hasPerm = true
  ) => {
    rolesServiceSpy = jasmine.createSpyObj('RolesService', [
      'getById',
      'create',
      'update',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    rolesServiceSpy.getById.and.returnValue(of(mockRole));
    authStateSpy.hasPermission.and.returnValue(hasPerm);
    authStateSpy.hasAnyPermission.and.returnValue(hasPerm);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: RolesService, useValue: rolesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: routeParams } },
        },
      ],
      imports: [RoleFormComponent],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    routerSpy = router as any;

    fixture = TestBed.createComponent(RoleFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Modo Creación (/admin/roles/new)', () => {
    beforeEach(() => {
      createTestBed({});
    });

    it('debe inicializarse en modo creación con formulario vacío e inválido', () => {
      expect(component).toBeTruthy();
      expect(component.isEditMode()).toBeFalse();
      expect(component.roleId()).toBeNull();
      expect(component.form.invalid).toBeTrue();
      expect(rolesServiceSpy.getById).not.toHaveBeenCalled();
    });

    it('debe validar nombre obligatorio, minlength(2), maxlength(50) y descripción maxlength(255)', () => {
      const nameCtrl = component.form.controls.name;
      const descCtrl = component.form.controls.description;

      nameCtrl.setValue('');
      expect(nameCtrl.hasError('required')).toBeTrue();

      nameCtrl.setValue('A');
      expect(nameCtrl.hasError('minlength')).toBeTrue();

      nameCtrl.setValue('N'.repeat(51));
      expect(nameCtrl.hasError('maxlength')).toBeTrue();

      nameCtrl.setValue('Supervisor');
      expect(nameCtrl.valid).toBeTrue();

      descCtrl.setValue('D'.repeat(256));
      expect(descCtrl.hasError('maxlength')).toBeTrue();

      descCtrl.setValue('Supervisa las operaciones diarias');
      expect(descCtrl.valid).toBeTrue();
    });

    it('no debe llamar a create() si el formulario es inválido al hacer submit', () => {
      component.onSubmit();

      expect(component.form.controls.name.touched).toBeTrue();
      expect(rolesServiceSpy.create).not.toHaveBeenCalled();
    });

    it('debe enviar POST create() con trim y description null si está vacía, mostrar snackbar y navegar', () => {
      rolesServiceSpy.create.and.returnValue(of(mockRole));

      component.form.patchValue({
        name: '  Auditor  ',
        description: '   ',
      });

      component.onSubmit();

      expect(rolesServiceSpy.create).toHaveBeenCalledWith({
        name: 'Auditor',
        description: null,
      });
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol creado exitosamente.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/roles']);
    });

    it('debe manejar errores HTTP al crear (incluyendo arreglo de mensajes) y limpiar isSubmitting', () => {
      rolesServiceSpy.create.and.returnValue(
        throwError(() => ({
          status: 409,
          error: { message: 'Ya existe un rol con el nombre "Vendedor"' },
        }))
      );

      component.form.patchValue({
        name: 'Vendedor',
        description: 'Descripción',
      });

      component.onSubmit();

      expect(component.isSubmitting()).toBeFalse();
      expect(component.errorMessage()).toBe('Ya existe un rol con el nombre "Vendedor"');
      expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('debe reiniciar el formulario al invocar discard() en modo creación', () => {
      component.form.patchValue({ name: 'Temporal', description: 'Prueba' });
      component.form.markAsDirty();
      expect(component.isDirty()).toBeTrue();

      component.discard();

      expect(component.form.controls.name.value).toBe('');
      expect(component.form.controls.description.value).toBe('');
      expect(component.isDirty()).toBeFalse();
    });
  });

  describe('Modo Edición (/admin/roles/:id/edit)', () => {
    beforeEach(() => {
      createTestBed({ id: 'role-uuid-1' });
    });

    it('debe cargar el detalle del rol y precargar los campos del formulario', () => {
      expect(component.isEditMode()).toBeTrue();
      expect(component.roleId()).toBe('role-uuid-1');
      expect(rolesServiceSpy.getById).toHaveBeenCalledWith('role-uuid-1');
      expect(component.role()).toEqual(mockRole);
      expect(component.form.controls.name.value).toBe('Vendedor');
      expect(component.form.controls.description.value).toBe('Acceso a ventas y clientes');
      expect(component.permissionsCount).toBe(2);
      expect(component.formattedCreatedAt).not.toBe('No disponible');
    });

    it('debe enviar PATCH update(), mostrar snackbar y navegar a /admin/roles al guardar', () => {
      rolesServiceSpy.update.and.returnValue(of(mockRole));

      component.form.patchValue({
        name: '  Vendedor Senior  ',
        description: '  Ventas corporativas  ',
      });

      component.onSubmit();

      expect(rolesServiceSpy.update).toHaveBeenCalledWith('role-uuid-1', {
        name: 'Vendedor Senior',
        description: 'Ventas corporativas',
      });
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'Rol actualizado exitosamente.',
        'Cerrar',
        jasmine.any(Object)
      );
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/roles']);
    });

    it('debe restaurar los valores originales del rol al invocar discard()', () => {
      component.form.patchValue({ name: 'Otro Nombre', description: 'Otra desc' });
      component.form.markAsDirty();

      component.discard();

      expect(component.form.controls.name.value).toBe('Vendedor');
      expect(component.form.controls.description.value).toBe('Acceso a ventas y clientes');
      expect(component.isDirty()).toBeFalse();
    });

    it('debe navegar a /admin/permissions/:id al invocar onOpenMatrix()', () => {
      component.onOpenMatrix();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/permissions', 'role-uuid-1']);
    });

    it('debe copiar el ID del rol al portapapeles y mostrar snackbar al invocar copyRoleId()', () => {
      const clipboardSpy = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
      component.copyRoleId();

      expect(clipboardSpy).toHaveBeenCalledWith('role-uuid-1');
      expect(snackBarSpy.open).toHaveBeenCalledWith(
        'ID copiado al portapapeles.',
        'Cerrar',
        jasmine.any(Object)
      );
    });

    it('debe manejar error HTTP al actualizar con mensaje en arreglo', () => {
      rolesServiceSpy.update.and.returnValue(
        throwError(() => ({
          status: 400,
          error: { message: ['Nombre duplicado', 'Longitud inválida'] },
        }))
      );

      component.onSubmit();

      expect(component.isSubmitting()).toBeFalse();
      expect(component.errorMessage()).toBe('Nombre duplicado · Longitud inválida');
    });

    it('debe mostrar el botón Configurar Permisos cuando el usuario tiene PERMISSION_EDIT', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('Configurar Permisos');
    });
  });

  describe('Errores de carga en Modo Edición y Permisos', () => {
    it('debe mostrar mensaje específico cuando getById devuelve 404', () => {
      createTestBed({ id: 'missing-id' });
      rolesServiceSpy.getById.and.returnValue(
        throwError(() => ({ status: 404, error: { message: 'Not Found' } }))
      );

      component.ngOnInit();

      expect(component.isLoading()).toBeFalse();
      expect(component.errorMessage()).toBe('El rol solicitado no existe o fue eliminado.');
    });

    it('debe mostrar mensaje genérico cuando getById falla con 500', () => {
      createTestBed({ id: 'role-uuid-1' });
      rolesServiceSpy.getById.and.returnValue(
        throwError(() => ({ status: 500, error: {} }))
      );

      component.ngOnInit();

      expect(component.isLoading()).toBeFalse();
      expect(component.errorMessage()).toBe('Ocurrió un error al cargar la información del rol.');
    });

    it('debe ocultar Configurar Permisos si el usuario carece de PERMISSION_EDIT', () => {
      createTestBed({ id: 'role-uuid-1' }, false);
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).not.toContain('Configurar Permisos');
    });
  });
});
