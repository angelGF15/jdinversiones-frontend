import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CART_SESSION_STORAGE_KEY, CartService } from './cart.service';
import { environment } from '../../../../environments/environment';
import {
  CheckoutRequest,
  PublicCart,
  PublicOrderSummary,
  PublicPaymentMethod,
} from '../../models/public-checkout.models';

describe('CartService', () => {
  let service: CartService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/public`;

  const mockCart: PublicCart = {
    cartId: 'cart-1',
    sessionId: 'session-abc',
    items: [
      {
        itemId: 'item-1',
        productId: 'prod-1',
        sku: 'IPH-15-PRO',
        name: 'iPhone 15 Pro',
        slug: 'iphone-15-pro',
        brandName: 'Apple',
        primaryImageUrl: 'https://cdn.example.com/iphone.jpg',
        quantity: 2,
        unitPrice: 28990,
        currentPrice: 28990,
        lineSubtotal: 57980,
        stockAvailable: 5,
        availabilityStatus: 'in_stock',
        isProductActive: true,
        hasStockIssue: false,
      },
    ],
    itemCount: 2,
    subtotal: 57980,
    currency: { code: 'HNL', symbol: 'L' },
    hasStockIssues: false,
  };

  beforeEach(() => {
    sessionStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        CartService,
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    service = TestBed.inject(CartService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('debe generar y persistir sessionId en sessionStorage y adjuntar X-Cart-Session', () => {
    const sid = service.getSessionId();
    expect(sid).toBeTruthy();
    expect(sessionStorage.getItem(CART_SESSION_STORAGE_KEY)).toBe(sid);

    service.loadCart().subscribe((res) => {
      expect(res).toEqual(mockCart);
      expect(service.itemCount()).toBe(2);
      expect(service.subtotal()).toBe(57980);
    });

    const req = httpMock.expectOne(`${baseUrl}/cart`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('X-Cart-Session')).toBe(sid);
    req.flush(mockCart);
  });

  it('addItem debe sumar la cantidad existente y enviar POST /public/cart/items', () => {
    sessionStorage.setItem(CART_SESSION_STORAGE_KEY, 'session-abc');

    service.loadCart().subscribe();
    const loadReq = httpMock.expectOne(`${baseUrl}/cart`);
    loadReq.flush(mockCart);

    const updatedCart: PublicCart = {
      ...mockCart,
      items: [{ ...mockCart.items[0], quantity: 3, lineSubtotal: 86970 }],
      itemCount: 3,
      subtotal: 86970,
    };

    service.addItem('prod-1', 1).subscribe((cart) => {
      expect(cart.itemCount).toBe(3);
      expect(service.itemCount()).toBe(3);
    });

    const req = httpMock.expectOne(`${baseUrl}/cart/items`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('X-Cart-Session')).toBe('session-abc');
    expect(req.request.body).toEqual({ productId: 'prod-1', quantity: 3 });
    req.flush(updatedCart);
  });

  it('updateQuantity, removeItem y clearCart deben actualizar el signal cart', () => {
    sessionStorage.setItem(CART_SESSION_STORAGE_KEY, 'session-abc');

    service.updateQuantity('prod-1', 4).subscribe((res) => {
      expect(res.itemCount).toBe(4);
    });
    const patchReq = httpMock.expectOne(`${baseUrl}/cart/items/prod-1`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ quantity: 4 });
    patchReq.flush({ ...mockCart, itemCount: 4 });
    expect(service.itemCount()).toBe(4);

    service.removeItem('prod-1').subscribe((res) => {
      expect(res.items.length).toBe(0);
    });
    const delItemReq = httpMock.expectOne(`${baseUrl}/cart/items/prod-1`);
    expect(delItemReq.request.method).toBe('DELETE');
    delItemReq.flush({ ...mockCart, items: [], itemCount: 0, subtotal: 0 });
    expect(service.items().length).toBe(0);

    service.clearCart().subscribe((res) => {
      expect(res.itemCount).toBe(0);
    });
    const clearReq = httpMock.expectOne(`${baseUrl}/cart`);
    expect(clearReq.request.method).toBe('DELETE');
    clearReq.flush({ ...mockCart, items: [], itemCount: 0, subtotal: 0 });
  });

  it('getPaymentMethods debe mapear { items } desde GET /public/payment-methods', () => {
    const methods: PublicPaymentMethod[] = [
      { id: 'pm-1', name: 'Transferencia', instructions: 'BAC 123' },
    ];

    service.getPaymentMethods().subscribe((res) => {
      expect(res).toEqual(methods);
    });

    const req = httpMock.expectOne(`${baseUrl}/payment-methods`);
    expect(req.request.method).toBe('GET');
    req.flush({ items: methods });
  });

  it('submitCheckout debe limpiar el carrito local, cerrar drawer y retornar resumen', () => {
    sessionStorage.setItem(CART_SESSION_STORAGE_KEY, 'session-abc');
    service.openDrawer();
    expect(service.drawerOpen()).toBeTrue();

    const payload: CheckoutRequest = {
      paymentMethodId: 'pm-1',
      firstName: 'Ana',
      lastName: 'López',
      email: 'ana@example.com',
      phone: '9988-7766',
      shippingAddress: {
        addressLine: 'Col. Kennedy',
        city: 'Tegucigalpa',
        department: 'Francisco Morazán',
        country: 'Honduras',
      },
      billingSameAsShipping: true,
      saveCustomer: false,
    };

    const summary: PublicOrderSummary = {
      orderId: 'ord-1',
      orderNumber: 'ORD-20261122-0001',
      savedCustomer: false,
      statusCode: 'pending',
      statusName: 'Pendiente',
      paymentMethodId: 'pm-1',
      paymentMethodName: 'Transferencia',
      paymentMethodInstructions: 'BAC 123',
      currency: 'HNL',
      subtotal: 57980,
      shippingCost: 0,
      discount: 0,
      total: 57980,
      notes: null,
      items: [],
      shippingAddress: {
        firstName: 'Ana',
        lastName: 'López',
        email: 'ana@example.com',
        phone: '9988-7766',
        addressLine: 'Col. Kennedy',
        city: 'Tegucigalpa',
        department: 'Francisco Morazán',
        country: 'Honduras',
        postalCode: null,
      },
      billingAddress: {
        firstName: 'Ana',
        lastName: 'López',
        email: 'ana@example.com',
        phone: '9988-7766',
        addressLine: 'Col. Kennedy',
        city: 'Tegucigalpa',
        department: 'Francisco Morazán',
        country: 'Honduras',
        postalCode: null,
      },
      createdAt: '2026-11-22T12:00:00Z',
    };

    service.submitCheckout(payload).subscribe((res) => {
      expect(res.orderNumber).toBe('ORD-20261122-0001');
      expect(service.items().length).toBe(0);
      expect(service.itemCount()).toBe(0);
      expect(service.drawerOpen()).toBeFalse();
    });

    const req = httpMock.expectOne(`${baseUrl}/checkout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('X-Cart-Session')).toBe('session-abc');
    req.flush(summary);
  });

  it('getOrderByNumber debe enviar X-Cart-Session a GET /public/orders/:orderNumber', () => {
    sessionStorage.setItem(CART_SESSION_STORAGE_KEY, 'session-abc');

    service.getOrderByNumber('ORD-20261122-0001').subscribe((res) => {
      expect(res.orderNumber).toBe('ORD-20261122-0001');
    });

    const req = httpMock.expectOne(`${baseUrl}/orders/ORD-20261122-0001`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('X-Cart-Session')).toBe('session-abc');
    req.flush({ orderNumber: 'ORD-20261122-0001' } as PublicOrderSummary);
  });

  it('en entorno SSR no debe acceder a sessionStorage ni ejecutar llamadas HTTP en loadCart()', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        CartService,
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });

    const ssrService = TestBed.inject(CartService);
    const ssrHttpMock = TestBed.inject(HttpTestingController);

    expect(ssrService.getSessionId()).toBe('');
    ssrService.loadCart().subscribe((res) => {
      expect(res).toBeNull();
    });
    ssrHttpMock.expectNone(`${baseUrl}/cart`);
    ssrHttpMock.verify();
  });
});
