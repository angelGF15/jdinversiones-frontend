import { PublicAvailabilityStatus, PublicCurrencyInfo } from './public-catalog.models';

/**
 * Modelos de datos para el carrito de compras, checkout asistido y órdenes públicas
 * (endpoints /public/cart*, /public/payment-methods, /public/checkout, /public/orders/*).
 */

export interface PublicCartItem {
  itemId: string;
  productId: string;
  sku: string;
  name: string;
  slug: string;
  brandName: string | null;
  primaryImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  currentPrice: number;
  lineSubtotal: number;
  stockAvailable: number;
  availabilityStatus: PublicAvailabilityStatus;
  isProductActive: boolean;
  hasStockIssue: boolean;
}

export interface PublicCart {
  cartId: string | null;
  sessionId: string;
  items: PublicCartItem[];
  itemCount: number;
  subtotal: number;
  currency: PublicCurrencyInfo;
  hasStockIssues: boolean;
}

export interface PublicPaymentMethod {
  id: string;
  name: string;
  instructions: string | null;
}

export interface CheckoutAddressInput {
  addressLine: string;
  city: string;
  department: string;
  country: string;
  postalCode?: string | null;
}

export interface CheckoutBillingContact {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
}

export interface CheckoutRequest {
  paymentMethodId: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  shippingAddress: CheckoutAddressInput;
  billingSameAsShipping: boolean;
  billingContact?: CheckoutBillingContact | null;
  billingAddress?: CheckoutAddressInput | null;
  saveCustomer: boolean;
  notes?: string | null;
}

export interface PublicOrderItem {
  productId: string;
  sku: string;
  name: string;
  slug: string | null;
  brandName: string | null;
  primaryImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface PublicOrderAddressSnapshot {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  addressLine: string;
  city: string;
  department: string;
  country: string;
  postalCode: string | null;
}

export interface PublicOrderSummary {
  orderId: string;
  orderNumber: string;
  savedCustomer: boolean;
  statusCode: string;
  statusName: string;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentMethodInstructions: string | null;
  currency: string;
  subtotal: number;
  shippingCost: number;
  discount: number;
  total: number;
  notes: string | null;
  items: PublicOrderItem[];
  shippingAddress: PublicOrderAddressSnapshot;
  billingAddress: PublicOrderAddressSnapshot;
  createdAt: string;
}

export const HONDURAS_DEPARTMENTS: ReadonlyArray<{ department: string; cities: string[] }> = [
  {
    department: 'Atlántida',
    cities: ['La Ceiba', 'Tela', 'El Porvenir', 'Jutiapa', 'La Masica', 'Arizona', 'Esparta', 'San Francisco'],
  },
  {
    department: 'Choluteca',
    cities: ['Choluteca', 'San Marcos de Colón', 'Marcovia', 'El Triunfo', 'Pespire', 'Namasigüe'],
  },
  {
    department: 'Colón',
    cities: ['Trujillo', 'Tocoa', 'Sonaguera', 'Sabá', 'Bonito Oriental', 'Balfate'],
  },
  {
    department: 'Comayagua',
    cities: ['Comayagua', 'Siguatepeque', 'Taulabé', 'Villa de San Antonio', 'Ajuterique', 'La Libertad'],
  },
  {
    department: 'Copán',
    cities: ['Santa Rosa de Copán', 'Copán Ruinas', 'La Entrada', 'Florida', 'Cucuyagua'],
  },
  {
    department: 'Cortés',
    cities: [
      'San Pedro Sula',
      'Choloma',
      'Villanueva',
      'Puerto Cortés',
      'La Lima',
      'Santa Cruz de Yojoa',
      'Potrerillos',
      'Omoa',
      'Pimienta',
      'San Manuel',
    ],
  },
  {
    department: 'El Paraíso',
    cities: ['Danlí', 'Yuscarán', 'El Paraíso', 'Teupasenti', 'Güinope', 'Morocelí', 'Trojes'],
  },
  {
    department: 'Francisco Morazán',
    cities: [
      'Tegucigalpa',
      'Comayagüela',
      'Valle de Ángeles',
      'Santa Lucía',
      'Talanga',
      'Sabanagrande',
      'Guaimaca',
      'Ojojona',
      'Cantarranas',
    ],
  },
  {
    department: 'Gracias a Dios',
    cities: ['Puerto Lempira', 'Brus Laguna', 'Ahuas', 'Juan Francisco Bulnes', 'Ramón Villeda Morales', 'Wampusirpi'],
  },
  {
    department: 'Intibucá',
    cities: ['La Esperanza', 'Intibucá', 'Jesús de Otoro', 'San Juan', 'Masaguara'],
  },
  {
    department: 'Islas de la Bahía',
    cities: ['Roatán', 'Utila', 'Guanaja', 'José Santos Guardiola'],
  },
  {
    department: 'La Paz',
    cities: ['La Paz', 'Marcala', 'Cane', 'Tutule', 'San José', 'Santiago de Puringla'],
  },
  {
    department: 'Lempira',
    cities: ['Gracias', 'Lepaera', 'Erandique', 'La Iguala', 'San Marcos de Caiquín'],
  },
  {
    department: 'Ocotepeque',
    cities: ['Nueva Ocotepeque', 'San Marcos de Ocotepeque', 'Sensenti', 'La Labor', 'Sinuapa'],
  },
  {
    department: 'Olancho',
    cities: ['Juticalpa', 'Catacamas', 'Campamento', 'Dulce Nombre de Culmí', 'San Francisco de Becerra', 'Patuca'],
  },
  {
    department: 'Santa Bárbara',
    cities: ['Santa Bárbara', 'Quimistán', 'Trinidad', 'Macuelizo', 'San Nicolás', 'Ilama'],
  },
  {
    department: 'Valle',
    cities: ['Nacaome', 'San Lorenzo', 'Langue', 'Amapala', 'Goascorán'],
  },
  {
    department: 'Yoro',
    cities: ['Yoro', 'El Progreso', 'Olanchito', 'Santa Rita', 'Morazán', 'Sulaco'],
  },
];
