/**
 * Modelos de datos para el catálogo público de la tienda (endpoints /public/*).
 * Contrato alineado con jdinversiones-backend sin exposición de precios de costo.
 */

export type PublicAvailabilityStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type PublicSortOption = 'newest' | 'featured' | 'price_asc' | 'price_desc' | 'name_asc';

export interface PublicCurrencyInfo {
  code: string;
  symbol: string;
}

export interface PublicProductCard {
  id: string;
  sku: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  price: number;
  isFeatured: boolean;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  primaryImageUrl: string | null;
  secondaryImageUrl: string | null;
  stockAvailable: number;
  availabilityStatus: PublicAvailabilityStatus;
  createdAt: string;
}

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  parentName: string | null;
  parentSlug: string | null;
  imageUrl: string | null;
  displayOrder: number;
  activeProductsCount: number;
}

export interface PublicBrand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  activeProductsCount: number;
}

export interface PublicHomeResponse {
  featuredProducts: PublicProductCard[];
  categories: PublicCategory[];
  brands: PublicBrand[];
  currency: PublicCurrencyInfo;
}

export interface PublicProductsQuery {
  search?: string;
  category?: string;
  brands?: string[];
  minPrice?: number | null;
  maxPrice?: number | null;
  inStockOnly?: boolean;
  featuredOnly?: boolean;
  sort?: PublicSortOption;
  page?: number;
  limit?: number;
}

export interface PublicProductsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  minCatalogPrice: number | null;
  maxCatalogPrice: number | null;
}

export interface PublicProductsListResponse {
  items: PublicProductCard[];
  meta: PublicProductsMeta;
  currency: PublicCurrencyInfo;
}

export interface PublicProductImage {
  id: string;
  imageUrl: string;
  altText: string | null;
  displayOrder: number;
  isPrimary: boolean;
}

export interface PublicProductAttribute {
  attributeId: string;
  name: string;
  value: string;
  displayOrder: number;
}

export interface PublicProductDetail {
  id: string;
  sku: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  price: number;
  isFeatured: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  brandLogoUrl: string | null;
  stockAvailable: number;
  availabilityStatus: PublicAvailabilityStatus;
  images: PublicProductImage[];
  attributes: PublicProductAttribute[];
  relatedProducts: PublicProductCard[];
  currency: PublicCurrencyInfo;
  createdAt: string;
  updatedAt: string;
}
