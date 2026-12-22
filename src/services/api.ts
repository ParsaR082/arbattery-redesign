import type {
  City,
  CompatibleVehicleRef,
  ContentPost,
  DealerDashboardPayload,
  DealerStockRow,
  FulfillmentType,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  Product,
  Province,
  RankedDealer,
  SiteConfig,
  VehicleMake,
  VehicleModel,
  WarrantyRecord,
} from '../types';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');

  const res = await fetch(path, { ...options, headers });
  let payload: { ok?: boolean; data?: T; error?: { code?: string; message?: string } } | null = null;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(res.status, 'PARSE_ERROR', 'پاسخ سرور قابل خواندن نیست.');
  }

  if (!res.ok || !payload?.ok) {
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'REQUEST_FAILED',
      payload?.error?.message ?? 'خطایی در ارتباط با سرور رخ داد.',
    );
  }

  return payload.data as T;
}

export const api = {
  getSiteConfig: () => request<SiteConfig>('/api/v1/site-config'),

  getCities: () => request<{ provinces: Province[]; cities: City[] }>('/api/v1/cities'),

  resolveLocation: (simulatedIp?: string) => {
    const qs = simulatedIp ? `?ip=${encodeURIComponent(simulatedIp)}` : '';
    return request<{
      ip: string;
      source: 'ip';
      confidence: 'high' | 'medium' | 'low';
      isVpnSuspected: boolean;
      isLocalhost: boolean;
      city: City;
      nearestDealer: RankedDealer;
    }>(`/api/v1/location/resolve${qs}`);
  },

  getNearestDealers: (params: {
    lat: number;
    lng: number;
    cityId?: number;
    onsiteOnly?: boolean;
    search?: string;
  }) => {
    const sp = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.cityId) sp.set('cityId', String(params.cityId));
    if (params.onsiteOnly) sp.set('onsiteOnly', 'true');
    if (params.search) sp.set('search', params.search);
    return request<{ dealers: RankedDealer[]; center: { lat: number; lng: number } }>(
      `/api/v1/dealers/nearest?${sp.toString()}`,
    );
  },

  getProducts: (params: {
    lat: number;
    lng: number;
    dealerId?: string;
    category?: string;
    brand?: string;
    ampRange?: string;
    inStockOnly?: boolean;
    featuredOnly?: boolean;
    search?: string;
    sort?: string;
  }) => {
    const sp = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.dealerId) sp.set('dealerId', params.dealerId);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.brand && params.brand !== 'all') sp.set('brand', params.brand);
    if (params.ampRange && params.ampRange !== 'all') sp.set('ampRange', params.ampRange);
    if (params.inStockOnly) sp.set('inStockOnly', 'true');
    if (params.featuredOnly) sp.set('featuredOnly', 'true');
    if (params.search) sp.set('search', params.search);
    if (params.sort) sp.set('sort', params.sort);
    return request<{ activeDealer: RankedDealer; products: Product[] }>(
      `/api/v1/products?${sp.toString()}`,
    );
  },

  getProductDetail: (slug: string, params: { lat: number; lng: number; dealerId?: string }) => {
    const sp = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.dealerId) sp.set('dealerId', params.dealerId);
    return request<{
      product: Product;
      activeDealer: RankedDealer;
      dealerAvailability: DealerStockRow[];
      compatibleVehicles: CompatibleVehicleRef[];
    }>(`/api/v1/products/${encodeURIComponent(slug)}?${sp.toString()}`);
  },

  getVehicles: (params: { lat: number; lng: number; dealerId?: string }) => {
    const sp = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
    });
    if (params.dealerId) sp.set('dealerId', params.dealerId);
    return request<{
      activeDealer: RankedDealer;
      makes: VehicleMake[];
      models: VehicleModel[];
    }>(`/api/v1/vehicles?${sp.toString()}`);
  },

  requestOtp: (phone: string) =>
    request<{ sent: boolean; expiresInSec: number; devHintCode?: string }>(
      '/api/v1/auth/request-otp',
      { method: 'POST', body: JSON.stringify({ phone }) },
    ),

  createOrder: (payload: {
    dealerId: string;
    customerName: string;
    customerPhone: string;
    otpCode: string;
    fulfillmentType: FulfillmentType;
    paymentMethod: PaymentMethod;
    deliveryAddress: string;
    cityName: string;
    deliverySlot: string;
    hasScrapExchange: boolean;
    notes?: string;
    userLat?: number;
    userLng?: number;
    items: Array<{ productId: string; quantity: number }>;
  }) =>
    request<{ order: OrderRecord }>('/api/v1/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getOrder: (orderNumber: string, options: { phone?: string; dealerToken?: string | null } = {}) => {
    const sp = new URLSearchParams();
    if (options.phone) sp.set('phone', options.phone);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    const headers: HeadersInit = options.dealerToken
      ? { Authorization: `Bearer ${options.dealerToken}` }
      : {};
    return request<{ order: OrderRecord }>(
      `/api/v1/orders/${encodeURIComponent(orderNumber)}${qs}`,
      { headers },
    );
  },

  checkWarranty: (code: string) =>
    request<{ warranty: WarrantyRecord }>(
      `/api/v1/warranty/check?code=${encodeURIComponent(code)}`,
    ),

  activateWarranty: (payload: {
    serialNumber: string;
    productId: string;
    dealerId?: string;
    customerName: string;
    customerPhone: string;
    vehicleInfo: string;
  }) =>
    request<{ warranty: WarrantyRecord }>('/api/v1/warranty/activate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendContact: (payload: {
    category: string;
    fullName: string;
    phone: string;
    cityName: string;
    message: string;
  }) =>
    request<{ trackingCode: string }>('/api/v1/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  dealerLogin: (code: string, pin: string) =>
    request<{
      token: string;
      dealer: { id: string; code: string; name: string; address: string; phone: string; cityName: string };
    }>('/api/v1/dealer/login', {
      method: 'POST',
      body: JSON.stringify({ code, pin }),
    }),

  dealerLogout: (token: string) =>
    request<{ loggedOut: boolean }>('/api/v1/dealer/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  dealerDashboard: (token: string) =>
    request<DealerDashboardPayload>('/api/v1/dealer/dashboard', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  dealerUpdateInventory: (token: string, productId: string, stockQty: number) =>
    request<{ productId: string; stockQty: number }>(
      `/api/v1/dealer/inventory/${encodeURIComponent(productId)}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ stockQty }),
      },
    ),

  dealerUpdateOrderStatus: (token: string, orderNumber: string, status: OrderStatus) =>
    request<{ order: OrderRecord }>(
      `/api/v1/dealer/orders/${encodeURIComponent(orderNumber)}/status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      },
    ),

  getContentList: (params: {
    kind?: 'news' | 'article' | 'all';
    search?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const sp = new URLSearchParams();
    if (params.kind) sp.set('kind', params.kind);
    if (params.search) sp.set('search', params.search);
    if (params.limit !== undefined) sp.set('limit', String(params.limit));
    if (params.offset !== undefined) sp.set('offset', String(params.offset));
    return request<{ total: number; kind: string; items: ContentPost[] }>(
      `/api/v1/content?${sp.toString()}`,
    );
  },

  getContentDetail: (slug: string, kind?: 'news' | 'article') => {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return request<{ post: ContentPost; related: ContentPost[] }>(
      `/api/v1/content/${encodeURIComponent(slug)}${qs}`,
    );
  },
};
