export interface DeliverySlotOption {
  value: string;
  labelFa: string;
  labelAr: string;
}

export interface CompanyOffice {
  id: string;
  slug: string;
  titleFa: string;
  titleAr: string;
  addressFa: string;
  addressAr: string;
  descriptionFa: string;
  descriptionAr: string;
  phones: string[];
  emails: string[];
  isPrimary: boolean;
  sortOrder: number;
}

export interface HoldingCompany {
  id: string;
  nameFa: string;
  nameAr: string;
  roleFa: string;
  roleAr: string;
  descFa: string;
  descAr: string;
  sortOrder: number;
}

export interface BatteryBrandInfo {
  id: string;
  brandEn: string;
  nameFa: string;
  nameAr: string;
  tagFa: string;
  tagAr: string;
  descFa: string;
  descAr: string;
  sortOrder: number;
}

export interface SiteConfig {
  settings: {
    deliveryFeeToman: number;
    maxOnsiteRadiusKm: number;
    defaultCoords: {
      cityId: number;
      provinceName: string;
      cityName: string;
      lat: number;
      lng: number;
    };
    deliverySlots: DeliverySlotOption[];
    companyStats: {
      foundedYearFa: string;
      foundedYearAr: string;
      capacityFa: string;
      capacityAr: string;
      jobsFa: string;
      jobsAr: string;
    };
    standards: string[];
    socialLinks: Array<{ key: string; label: string; handle: string; url: string }>;
    sampleWarrantyCodes: string[];
  };
  offices: CompanyOffice[];
  holdingCompanies: HoldingCompany[];
  brands: BatteryBrandInfo[];
  liveCounts: {
    productsCount: number;
    activeDealersCount: number;
    vehiclesCount: number;
    contentCount: number;
  };
}

export type LocationSource = 'saved' | 'ip' | 'gps' | 'manual' | 'fallback';
export type LocationConfidence = 'high' | 'medium' | 'low';

export interface Province {
  id: number;
  nameFa: string;
  slug: string;
  lat: number;
  lng: number;
}

export interface City {
  id: number;
  provinceId: number;
  provinceName: string;
  nameFa: string;
  slug: string;
  lat: number;
  lng: number;
  isFeatured?: boolean;
}

export interface UserLocation {
  source: LocationSource;
  confidence: LocationConfidence;
  isVpnSuspected?: boolean;
  lat: number;
  lng: number;
  cityId: number;
  cityName: string;
  provinceName: string;
  selectedDealerId?: string;
  updatedAt: number;
}

export interface RankedDealer {
  id: string;
  code: string;
  cityId: number;
  provinceId: number;
  cityName: string;
  provinceName: string;
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  workingHours: string;
  openHour: number;
  closeHour: number;
  supportsOnsiteInstall: boolean;
  supportsScrapExchange: boolean;
  isHeadquarters: boolean;
  priorityRank: number;
  distanceKm: number;
  isNearest: boolean;
  isOpenNow: boolean;
  inStockProductCount: number;
  totalUnits: number;
}

export type ProductCategory = 'passenger' | 'heavy' | 'ups' | 'moto';

export type BatteryBrand =
  | 'TURBOmax'
  | 'Azar'
  | 'Sulifan'
  | 'Yak'
  | 'Vigor'
  | 'Zeus'
  | 'Filtron';

export interface AlternativeDealerRef {
  id: string;
  name: string;
  cityName: string;
  distanceKm: number;
  stockQty: number;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  brand: BatteryBrand;
  brandFa: string;
  nameFa: string;
  category: ProductCategory;
  amperage: number;
  voltage: number;
  cca: number;
  polarity: 'چپ' | 'راست';
  dimensions: string;
  warrantyMonths: number;
  basePrice: number;
  scrapDiscountAmount: number;
  badge: string | null;
  description: string;
  highlights: string[];
  imageVariant: 'hero34' | 'front' | 'side';
  imageUrl?: string | null;
  galleryUrls?: string[];
  isFeatured?: boolean;
  availableQty: number;
  alternativeDealer: AlternativeDealerRef | null;
}

export interface DealerStockRow {
  dealerId: string;
  dealerName: string;
  cityName: string;
  address: string;
  phone: string;
  distanceKm: number;
  isNearest: boolean;
  isActive: boolean;
  isOpenNow: boolean;
  supportsOnsiteInstall: boolean;
  stockQty: number;
}

export interface CompatibleVehicleRef {
  id: string;
  nameFa: string;
  yearsLabel: string;
  makeNameFa: string;
  isUpgrade: boolean;
}

export interface VehicleMake {
  id: string;
  nameFa: string;
  origin: string;
}

export interface VehicleModel {
  id: string;
  makeId: string;
  nameFa: string;
  yearsLabel: string;
  recommendedAmperage: number;
  upgradedAmperage: number;
  polarity: string;
  dimensions: string;
  note: string | null;
  standardBatteries: Product[];
  upgradeBatteries: Product[];
}

export interface CartItem {
  productId: string;
  slug: string;
  nameFa: string;
  brand: string;
  amperage: number;
  basePrice: number;
  scrapDiscountAmount: number;
  imageVariant: 'hero34' | 'front' | 'side';
  imageUrl?: string | null;
  quantity: number;
  maxStock: number;
}

export type FulfillmentType = 'onsite_install' | 'pickup';
export type PaymentMethod = 'online' | 'cod';
export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'ASSIGNED_TO_DEALER'
  | 'ACCEPTED_BY_DEALER'
  | 'DISPATCHED'
  | 'READY_FOR_PICKUP'
  | 'COMPLETED';

export interface OrderRecord {
  orderNumber: string;
  status: OrderStatus;
  isVerified?: boolean;
  createdAt: string;
  updatedAt: string;
  dealerId: string;
  dealerCode: string;
  dealerName: string;
  dealerAddress: string;
  dealerPhone: string;
  dealerLat: number;
  dealerLng: number;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  paymentMethod: PaymentMethod;
  deliveryAddress: string;
  cityName: string;
  deliverySlot: string;
  hasScrapExchange: boolean;
  subtotal: number;
  scrapDiscount: number;
  deliveryFee: number;
  totalAmount: number;
  warrantyCode: string;
  notes: string;
  items: Array<{
    productId: string;
    nameFa: string;
    brand: string;
    amperage: number;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface WarrantyRecord {
  warrantyCode: string;
  serialNumber: string;
  productId: string;
  productName: string;
  amperage: number;
  dealerName: string;
  customerName: string;
  vehicleInfo: string;
  activatedAt: string;
  expiresAt: string;
  orderNumber: string | null;
  status: 'ACTIVE' | 'EXPIRED';
  remainingDays: number;
}

export interface DealerDashboardPayload {
  dealer: {
    id: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    cityName: string;
  };
  inventory: Array<{
    id: string;
    sku: string;
    slug: string;
    brand: string;
    brandFa: string;
    nameFa: string;
    category: string;
    amperage: number;
    basePrice: number;
    stockQty: number;
    updatedAt: string;
  }>;
  orders: OrderRecord[];
}

export interface ContentPost {
  id: number;
  slug: string;
  kind: 'news' | 'article';
  title: string;
  excerpt: string;
  bodyText?: string;
  publishedDate: string;
  imageUrl: string | null;
  sourceUrl: string | null;
}
