import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { CloneRoleDialogComponent, CloneRoleData } from './clone-role-dialog.component';

describe('CloneRoleDialogComponent', () => {
  let component: CloneRoleDialogComponent;
  let fixture: ComponentFixture<CloneRoleDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CloneRoleDialogComponent>>;

  const createComponentWithData = (data: CloneRoleData) => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
      imports: [CloneRoleDialogComponent],
    });

    fixture = TestBed.createComponent(CloneRoleDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Inicialización y renderizado', () => {
    beforeEach(() => {
      createComponentWithData({
        sourceRoleName: 'Vendedor',
        sourcePermissionsCount: 12,
      });
    });

    it('debe crearse mostrando el nombre del rol origen y su cantidad de permisos', () => {
      expect(component).toBeTruthy();
      const content = fixture.nativeElement.textContent;
      expect(content).toContain('Vendedor');
      expect(content).toContain('12');
    });

    it('debe prellenar el campo name con "<sourceRoleName> (copia)" y descripción vacía', () => {
      expect(component.form.controls.name.value).toBe('Vendedor (copia)');
      expect(component.form.controls.description.value).toBe('');
      expect(component.form.valid).toBeTrue();
    });

    it('debe validar que name sea requerido y tenga entre 2 y 50 caracteres', () => {
      component.form.controls.name.setValue('');
      expect(component.form.controls.name.hasError('required')).toBeTrue();

      component.form.controls.name.setValue('A');
      expect(component.form.controls.name.hasError('minlength')).toBeTrue();

      component.form.controls.name.setValue('X'.repeat(51));
      expect(component.form.controls.name.hasError('maxlength')).toBeTrue();

      component.form.controls.name.setValue('Vendedor Norte');
      expect(component.form.controls.name.valid).toBeTrue();
    });

    it('debe validar que description no exceda 255 caracteres', () => {
      component.form.controls.description.setValue('D'.repeat(256));
      expect(component.form.controls.description.hasError('maxlength')).toBeTrue();

      component.form.controls.description.setValue('Descripción válida');
      expect(component.form.controls.description.valid).toBeTrue();
    });

    it('no debe cerrar el diálogo en onConfirm() si el formulario es inválido', () => {
      component.form.controls.name.setValue('');
      component.onConfirm();

      expect(component.form.controls.name.touched).toBeTrue();
      expect(dialogRefSpy.close).not.toHaveBeenCalled();
    });

    it('debe cerrar el diálogo con el payload limpio (trim y description null si está vacía)', () => {
      component.form.setValue({
        name: '  Vendedor Sucursal 2  ',
        description: '   ',
      });

      component.onConfirm();

      expect(dialogRefSpy.close).toHaveBeenCalledWith({
        name: 'Vendedor Sucursal 2',
        description: null,
      });
    });

    it('debe cerrar el diálogo incluyendo description recortada cuando se proporciona', () => {
      component.form.setValue({
        name: '  Auditor Externo  ',
        description: '  Solo lectura de reportes  ',
      });

      component.onConfirm();

      expect(dialogRefSpy.close).toHaveBeenCalledWith({
        name: 'Auditor Externo',
        description: 'Solo lectura de reportes',
      });
    });

    it('debe cerrar el diálogo con null al invocar onCancel()', () => {
      component.onCancel();
      expect(dialogRefSpy.close).toHaveBeenCalledWith(null);
    });
  });

  describe('Nombre origen extenso', () => {
    it('debe truncar a 50 caracteres el nombre sugerido por defecto', () => {
      const longName = 'Rol con un nombre sumamente largo para probar limite';
      createComponentWithData({
        sourceRoleName: longName,
        sourcePermissionsCount: 4,
      });

      expect(component.form.controls.name.value!.length).toBeLessThanOrEqual(50);
      expect(component.form.valid).toBeTrue();
    });
  });
});
