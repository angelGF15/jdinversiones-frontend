import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { TokenStoreService } from './token-store.service';
import { LoginRequest, LoginResponse, Profile } from './models/auth.models';
import { environment } from '../../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let tokenStoreSpy: jasmine.SpyObj<TokenStoreService>;
  const apiUrl = environment.apiUrl;

  const mockProfile: Profile = {
    userId: '123e4567-e89b-12d3-a456-426614174000',
    entityId: '123e4567-e89b-12d3-a456-426614174001',
    firstName: 'Juan',
    lastName: 'Pérez',
    businessName: null,
    email: 'admin@jdinversiones.com',
    avatarUrl: null,
    themePreference: 'light',
    lastLoginAt: '2026-09-02T12:00:00.000Z',
    roles: ['ADMINISTRADOR'],
    permissions: ['DASHBOARD_VIEW'],
  };

  const mockLoginResponse: LoginResponse = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    tokenType: 'Bearer',
    expiresIn: 900,
    profile: mockProfile,
  };

  beforeEach(() => {
    tokenStoreSpy = jasmine.createSpyObj('TokenStoreService', ['getRefreshToken']);
    tokenStoreSpy.getRefreshToken.and.returnValue(null);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TokenStoreService, useValue: tokenStoreSpy },
        AuthService,
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse correctamente', () => {
    expect(service).toBeTruthy();
  });

  it('login() debe realizar petición POST a /auth/login y retornar LoginResponse', () => {
    const credentials: LoginRequest = {
      email: 'admin@jdinversiones.com',
      password: 'password123',
    };

    service.login(credentials).subscribe((res) => {
      expect(res).toEqual(mockLoginResponse);
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(credentials);

    req.flush(mockLoginResponse);
  });

  it('refresh() debe realizar petición POST a /auth/refresh con refreshToken', () => {
    service.refresh('current-refresh-token').subscribe((res) => {
      expect(res).toEqual(mockLoginResponse);
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/refresh`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'current-refresh-token' });

    req.flush(mockLoginResponse);
  });

  it('logout() debe enviar { refreshToken } cuando existe un refreshToken almacenado', () => {
    tokenStoreSpy.getRefreshToken.and.returnValue('stored-refresh-token');

    service.logout().subscribe((res) => {
      expect(res).toBeUndefined();
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'stored-refresh-token' });

    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('logout() debe enviar {} cuando no existe refreshToken almacenado', () => {
    tokenStoreSpy.getRefreshToken.and.returnValue(null);

    service.logout().subscribe((res) => {
      expect(res).toBeUndefined();
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});

    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('logout() debe emitir void incluso si el servidor responde con error (stateless)', () => {
    service.logout().subscribe((res) => {
      expect(res).toBeUndefined();
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/logout`);
    req.flush('Error de red', { status: 500, statusText: 'Internal Server Error' });
  });

  it('me() debe realizar petición GET a /auth/me y retornar el perfil', () => {
    service.me().subscribe((profile) => {
      expect(profile).toEqual(mockProfile);
    });

    const req = httpMock.expectOne(`${apiUrl}/auth/me`);
    expect(req.request.method).toBe('GET');

    req.flush(mockProfile);
  });
});
