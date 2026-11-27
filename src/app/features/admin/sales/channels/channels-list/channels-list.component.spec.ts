import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { ChannelsListComponent } from './channels-list.component';
import { SalesChannelsService } from '../../../../../core/services/sales-channels/sales-channels.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import {
  SalesChannel,
  SalesChannelListResponse,
} from '../../../../../core/models/sales-channel.models';
import { ConfirmDialogComponent } from '../../../../../shared/components';
import { ChannelFormDialogComponent } from '../dialogs';

describe('ChannelsListComponent', () => {
  let component: ChannelsListComponent;
  let fixture: ComponentFixture<ChannelsListComponent>;
  let channelsServiceSpy: jasmine.SpyObj<SalesChannelsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockChannels: SalesChannel[] = [
    {
      id: 'ch-1',
      name: 'Tienda Física',
      code: 'store',
      isActive: true,
      isSystem: true,
      salesCount: 15,
      totalRevenue: 32000,
    },
    {
      id: 'ch-6',
      name: 'TikTok Shop',
      code: 'tiktok',
      isActive: true,
      isSystem: false,
      salesCount: 3,
      totalRevenue: 4500,
    },
  ];

  const mockResponse: SalesChannelListResponse = {
    items: mockChannels,
    total: 2,
    page: 1,
    limit: 50,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<Record<string, string>>();
    channelsServiceSpy = jasmine.createSpyObj('SalesChannelsService', [
      'list',
      'setStatus',
      'remove',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'admin-1',
      entityId: 'entity-1',
      firstName: 'Admin',
      lastName: 'JD',
      email: 'admin@jdinversiones.com',
      roles: ['admin'],
      permissions: [
        'SALES_CHANNEL_VIEW',
        'SALES_CHANNEL_CREATE',
        'SALES_CHANNEL_EDIT',
        'SALES_CHANNEL_DELETE',
      ],
    });
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    channelsServiceSpy.list.and.returnValue(of(mockResponse));

    TestBed.configureTestingModule({
      imports: [ChannelsListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SalesChannelsService, useValue: channelsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: {} },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    fixture = TestBed.createComponent(ChannelsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar canales y calcular KPIs agregados', () => {
    expect(channelsServiceSpy.list).toHaveBeenCalled();
    expect(component.items().length).toBe(2);
    expect(component.activeChannelsCount()).toBe(2);
    expect(component.totalSalesCount()).toBe(18);
    expect(component.totalRevenue()).toBe(36500);
  });

  it('debe abrir ChannelFormDialogComponent al crear nuevo canal', () => {
    dialogSpy.open.and.returnValue({
      afterClosed: () => of(mockChannels[1]),
    } as any);

    component.onNewChannel();
    expect(dialogSpy.open).toHaveBeenCalledWith(
      ChannelFormDialogComponent,
      jasmine.objectContaining({ data: { mode: 'create' } })
    );
  });

  it('no debe permitir eliminar canales base del sistema', () => {
    component.onDeleteChannel(mockChannels[0]);
    expect(dialogSpy.open).not.toHaveBeenCalled();
    expect(channelsServiceSpy.remove).not.toHaveBeenCalled();
  });

  it('debe manejar 409 CHANNEL_IN_USE ofreciendo desactivar el canal personalizado', () => {
    channelsServiceSpy.remove.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              code: 'CHANNEL_IN_USE',
              message: 'El canal tiene ventas asociadas.',
            },
          })
      )
    );
    channelsServiceSpy.setStatus.and.returnValue(
      of({ ...mockChannels[1], isActive: false })
    );

    dialogSpy.open.and.returnValues(
      { afterClosed: () => of(true) } as any,
      { afterClosed: () => of(true) } as any
    );

    component.onDeleteChannel(mockChannels[1]);

    expect(channelsServiceSpy.remove).toHaveBeenCalledWith('ch-6');
    expect(dialogSpy.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ title: 'Canal con ventas asociadas' }),
      })
    );
    expect(channelsServiceSpy.setStatus).toHaveBeenCalledWith('ch-6', false);
  });
});
