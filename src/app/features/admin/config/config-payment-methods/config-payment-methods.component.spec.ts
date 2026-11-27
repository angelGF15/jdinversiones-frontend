import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { ConfigPaymentMethodsComponent } from './config-payment-methods.component';
import { ConfigService } from '../../../../core/services/config/config.service';
import { AdminPaymentMethod } from '../../../../core/models/config.models';

describe('ConfigPaymentMethodsComponent', () => {
  let fixture: ComponentFixture<ConfigPaymentMethodsComponent>;
  let component: ConfigPaymentMethodsComponent;
  let configServiceSpy: jasmine.SpyObj<ConfigService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockMethods: AdminPaymentMethod[] = [
    {
      id: 'pm-1',
      name: 'Transferencia bancaria',
      instructions: 'BAC Credomatic 123456789',
      isActive: true,
    },
    {
      id: 'pm-2',
      name: 'Pago contra entrega',
      instructions: 'Efectivo al recibir en Tegucigalpa',
      isActive: false,
    },
  ];

  beforeEach(async () => {
    configServiceSpy = jasmine.createSpyObj('ConfigService', [
      'listPaymentMethods',
      'updatePaymentMethod',
    ]);
    configServiceSpy.listPaymentMethods.and.returnValue(of(mockMethods));

    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    await TestBed.configureTestingModule({
      imports: [ConfigPaymentMethodsComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: ConfigService, useValue: configServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConfigPaymentMethodsComponent);
    fixture.componentRef.setInput('canEdit', true);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar y renderizar la lista de métodos de pago', () => {
    expect(configServiceSpy.listPaymentMethods).toHaveBeenCalled();
    expect(component.methods().length).toBe(2);
    expect(component.activeCount()).toBe(1);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Transferencia bancaria');
    expect(el.textContent).toContain('Pago contra entrega');
  });

  it('debe guardar instrucciones actualizadas mediante updatePaymentMethod()', () => {
    const updated: AdminPaymentMethod = {
      ...mockMethods[0],
      instructions: 'Ficohsa 99887766',
    };
    configServiceSpy.updatePaymentMethod.and.returnValue(of(updated));

    component.onInstructionChange('pm-1', 'Ficohsa 99887766');
    fixture.detectChanges();

    const saveBtn = fixture.nativeElement.querySelector(
      '[data-testid="save-pm-pm-1"]'
    ) as HTMLButtonElement;
    expect(saveBtn.disabled).toBeFalse();
    saveBtn.click();
    fixture.detectChanges();

    expect(configServiceSpy.updatePaymentMethod).toHaveBeenCalledWith('pm-1', {
      instructions: 'Ficohsa 99887766',
    });
    expect(component.successMessage()).toContain('Transferencia bancaria');
    expect(snackBarSpy.open).toHaveBeenCalled();
  });

  it('debe mostrar mensaje claro cuando el backend responde 409 al intentar desactivar el último método activo', () => {
    configServiceSpy.updatePaymentMethod.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'LAST_ACTIVE_PAYMENT_METHOD' },
          })
      )
    );

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="toggle-pm-pm-1"]'
    ) as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const errBanner = fixture.nativeElement.querySelector(
      '[data-testid="payment-methods-error"]'
    );
    expect(errBanner?.textContent).toContain(
      'No es posible desactivar el último método de pago activo'
    );
    expect(snackBarSpy.open).toHaveBeenCalled();
  });
});
