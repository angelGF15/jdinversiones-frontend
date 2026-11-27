import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  ChannelFormDialogComponent,
  ChannelFormDialogData,
} from './channel-form-dialog.component';
import { SalesChannelsService } from '../../../../../../core/services/sales-channels/sales-channels.service';
import { SalesChannel } from '../../../../../../core/models/sales-channel.models';

describe('ChannelFormDialogComponent', () => {
  let component: ChannelFormDialogComponent;
  let fixture: ComponentFixture<ChannelFormDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<ChannelFormDialogComponent>>;
  let channelsServiceSpy: jasmine.SpyObj<SalesChannelsService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const systemChannel: SalesChannel = {
    id: 'ch-1',
    name: 'Tienda Física',
    code: 'store',
    isActive: true,
    isSystem: true,
    salesCount: 12,
    totalRevenue: 24500,
  };

  const customChannel: SalesChannel = {
    id: 'ch-6',
    name: 'TikTok Shop',
    code: 'tiktok',
    isActive: true,
    isSystem: false,
    salesCount: 0,
    totalRevenue: 0,
  };

  function setup(data: ChannelFormDialogData = { mode: 'create' }) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    channelsServiceSpy = jasmine.createSpyObj('SalesChannelsService', ['create', 'update']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [ChannelFormDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: SalesChannelsService, useValue: channelsServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(ChannelFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  describe('Modo Creación', () => {
    beforeEach(() => setup({ mode: 'create' }));

    it('debe autogenerar slug en code desde name y actualizar vista previa visual', () => {
      component.form.controls.name.setValue('Feria Navideña');
      fixture.detectChanges();

      expect(component.form.controls.code.value).toBe('feria_navidena');
      expect(component.codePreview()).toBe('feria_navidena');
      expect(component.visualPreview().icon).toBeTruthy();
    });

    it('debe enviar POST create() con datos válidos y cerrar el diálogo', () => {
      channelsServiceSpy.create.and.returnValue(of(customChannel));

      component.form.controls.name.setValue('TikTok Shop');
      component.form.controls.code.setValue('tiktok');
      component.onSubmit();

      expect(channelsServiceSpy.create).toHaveBeenCalledWith({
        name: 'TikTok Shop',
        code: 'tiktok',
        isActive: true,
      });
      expect(dialogRefSpy.close).toHaveBeenCalledWith(customChannel);
    });

    it('debe marcar error duplicated en code ante 409 CHANNEL_CODE_DUPLICATED', () => {
      channelsServiceSpy.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: {
                code: 'CHANNEL_CODE_DUPLICATED',
                message: 'Ya existe un canal con el código "tiktok"',
              },
            })
        )
      );

      component.form.controls.name.setValue('TikTok');
      component.form.controls.code.setValue('tiktok');
      component.onSubmit();

      expect(component.form.controls.code.hasError('duplicated')).toBeTrue();
    });
  });

  describe('Modo Edición (Canal del sistema)', () => {
    beforeEach(() => setup({ mode: 'edit', channel: systemChannel }));

    it('debe dejar code deshabilitado/solo lectura para canales base del sistema', () => {
      expect(component.isSystemChannel).toBeTrue();
      expect(component.form.controls.code.disabled).toBeTrue();
      expect(component.visualPreview().icon).toBe('storefront');
    });

    it('debe enviar PATCH update() sin code cuando es canal del sistema', () => {
      const updated = { ...systemChannel, name: 'Tienda Principal' };
      channelsServiceSpy.update.and.returnValue(of(updated));

      component.form.controls.name.setValue('Tienda Principal');
      component.onSubmit();

      expect(channelsServiceSpy.update).toHaveBeenCalledWith('ch-1', {
        name: 'Tienda Principal',
        isActive: true,
      });
      expect(dialogRefSpy.close).toHaveBeenCalledWith(updated);
    });
  });
});
