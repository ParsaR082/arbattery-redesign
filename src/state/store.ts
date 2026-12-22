import { api } from '../services/api';
import type {
  CartItem,
  City,
  OrderStatus,
  Product,
  RankedDealer,
  SiteConfig,
  UserLocation,
} from '../types';

const LOC_KEY = 'azar_user_location_v2';
const CART_KEY = 'azar_cart_v2';
const SCRAP_KEY = 'azar_scrap_exchange_v2';
const DEALER_TOKEN_KEY = 'azar_dealer_token_v2';

export const DEFAULT_COORDS = {
  cityId: 41,
  provinceName: 'آذربایجان غربی',
  cityName: 'ارومیه',
  lat: 37.5527,
  lng: 45.0761,
};

export interface AppState {
  ready: boolean;
  siteConfig: SiteConfig | null;
  cities: City[];
  location: UserLocation;
  isVpnSuspected: boolean;
  showIpBanner: boolean;
  rankedDealers: RankedDealer[];
  activeDealer: RankedDealer | null;
  cart: CartItem[];
  hasScrapExchange: boolean;
  dealerToken: string | null;
}

type Listener = (state: AppState, reason: string) => void;

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

const initialSavedLoc = loadJson<UserLocation>(LOC_KEY);
const initialCart = loadJson<CartItem[]>(CART_KEY) ?? [];
const initialScrap = loadJson<boolean>(SCRAP_KEY);

const state: AppState = {
  ready: false,
  siteConfig: null,
  cities: [],
  location: initialSavedLoc ?? {
    source: 'fallback',
    confidence: 'low',
    lat: DEFAULT_COORDS.lat,
    lng: DEFAULT_COORDS.lng,
    cityId: DEFAULT_COORDS.cityId,
    cityName: DEFAULT_COORDS.cityName,
    provinceName: DEFAULT_COORDS.provinceName,
    updatedAt: Date.now(),
  },
  isVpnSuspected: false,
  showIpBanner: false,
  rankedDealers: [],
  activeDealer: null,
  cart: initialCart,
  hasScrapExchange: typeof initialScrap === 'boolean' ? initialScrap : true,
  dealerToken: (() => {
    try {
      return localStorage.getItem(DEALER_TOKEN_KEY);
    } catch {
      return null;
    }
  })(),
};

const listeners = new Set<Listener>();

function emit(reason: string): void {
  for (const listener of listeners) {
    listener(state, reason);
  }
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState(): AppState {
  return state;
}

export function getDealerToken(): string | null {
  return state.dealerToken;
}

export function setDealerToken(token: string | null): void {
  state.dealerToken = token;
  try {
    if (token) localStorage.setItem(DEALER_TOKEN_KEY, token);
    else localStorage.removeItem(DEALER_TOKEN_KEY);
  } catch {
    // Ignore
  }
  emit('auth');
}

export async function bootstrapApp(): Promise<void> {
  try {
    const [citiesData, cfgData] = await Promise.all([
      api.getCities(),
      api.getSiteConfig().catch(() => null),
    ]);
    state.cities = citiesData.cities;
    if (cfgData) {
      state.siteConfig = cfgData;
      if (!initialSavedLoc && cfgData.settings.defaultCoords) {
        const dc = cfgData.settings.defaultCoords;
        state.location = {
          ...state.location,
          cityId: dc.cityId,
          cityName: dc.cityName,
          provinceName: dc.provinceName,
          lat: dc.lat,
          lng: dc.lng,
        };
      }
      emit('config');
    }
  } catch {
    state.cities = [];
  }

  if (initialSavedLoc) {
    state.location = { ...initialSavedLoc };
    await refreshDealersForLocation(true);
    state.ready = true;
    emit('bootstrap');
    return;
  }

  try {
    const resolved = await api.resolveLocation();
    state.isVpnSuspected = resolved.isVpnSuspected;
    state.location = {
      source: 'ip',
      confidence: resolved.confidence,
      isVpnSuspected: resolved.isVpnSuspected,
      lat: resolved.city.lat,
      lng: resolved.city.lng,
      cityId: resolved.city.id,
      cityName: resolved.city.nameFa,
      provinceName: resolved.city.provinceName,
      selectedDealerId: resolved.nearestDealer?.id,
      updatedAt: Date.now(),
    };
    await refreshDealersForLocation(false);
    state.ready = true;
    emit('bootstrap');

    // Reveal the soft IP confirmation banner cleanly after Hero intro completes
    window.setTimeout(() => {
      if (state.location.source === 'ip' && window.scrollY < 260 && window.location.pathname === '/') {
        state.showIpBanner = true;
        emit('banner');
      }
    }, 3600);
  } catch {
    await refreshDealersForLocation(false);
    state.ready = true;
    emit('bootstrap');
  }
}

export async function refreshDealersForLocation(preserveSelected: boolean): Promise<void> {
  try {
    const res = await api.getNearestDealers({
      lat: state.location.lat,
      lng: state.location.lng,
    });
    state.rankedDealers = res.dealers;
    const preferred = preserveSelected ? state.location.selectedDealerId : undefined;
    const found = preferred ? res.dealers.find((d) => d.id === preferred) : undefined;
    state.activeDealer = found ?? res.dealers[0] ?? null;
    if (state.activeDealer) {
      state.location.selectedDealerId = state.activeDealer.id;
    }
  } catch {
    // Keep existing dealers if transient failure
  }
}

export async function applyCitySelection(city: City): Promise<void> {
  state.location = {
    source: 'manual',
    confidence: 'high',
    isVpnSuspected: false,
    lat: city.lat,
    lng: city.lng,
    cityId: city.id,
    cityName: city.nameFa,
    provinceName: city.provinceName,
    updatedAt: Date.now(),
  };
  state.showIpBanner = false;
  saveJson(LOC_KEY, state.location);
  await refreshDealersForLocation(false);
  await reconcileCartWithActiveDealer();
  emit('location');
}

export async function applyGpsLocation(lat: number, lng: number): Promise<void> {
  let nearestCity = state.cities[0];
  let best = Infinity;
  for (const c of state.cities) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < best) {
      best = d;
      nearestCity = c;
    }
  }

  state.location = {
    source: 'gps',
    confidence: 'high',
    isVpnSuspected: false,
    lat,
    lng,
    cityId: nearestCity?.id ?? DEFAULT_COORDS.cityId,
    cityName: nearestCity?.nameFa ?? DEFAULT_COORDS.cityName,
    provinceName: nearestCity?.provinceName ?? DEFAULT_COORDS.provinceName,
    updatedAt: Date.now(),
  };
  state.showIpBanner = false;
  saveJson(LOC_KEY, state.location);
  await refreshDealersForLocation(false);
  await reconcileCartWithActiveDealer();
  emit('location');
}

export async function selectActiveDealer(dealerId: string): Promise<void> {
  const found = state.rankedDealers.find((d) => d.id === dealerId);
  if (!found) return;
  state.activeDealer = found;
  state.location = {
    ...state.location,
    selectedDealerId: found.id,
    updatedAt: Date.now(),
  };
  saveJson(LOC_KEY, state.location);
  const reconcileNotice = await reconcileCartWithActiveDealer();
  emit(reconcileNotice ? 'dealer' : 'dealer');
}

export function confirmIpBanner(): void {
  state.showIpBanner = false;
  state.location = {
    ...state.location,
    source: 'saved',
    updatedAt: Date.now(),
  };
  saveJson(LOC_KEY, state.location);
  emit('banner');
}

export function dismissIpBanner(): void {
  if (!state.showIpBanner) return;
  state.showIpBanner = false;
  emit('banner');
}

async function reconcileCartWithActiveDealer(): Promise<{ removed: number; adjusted: number } | null> {
  if (!state.activeDealer || state.cart.length === 0) return null;
  try {
    const res = await api.getProducts({
      lat: state.location.lat,
      lng: state.location.lng,
      dealerId: state.activeDealer.id,
    });
    const byId = new Map<string, Product>();
    for (const p of res.products) byId.set(p.id, p);

    const next: CartItem[] = [];
    let removed = 0;
    let adjusted = 0;
    for (const item of state.cart) {
      const p = byId.get(item.productId);
      if (!p || p.availableQty <= 0) {
        removed += 1;
        continue;
      }
      const nextQty = Math.min(item.quantity, p.availableQty);
      if (nextQty < item.quantity) adjusted += 1;
      next.push({
        ...item,
        maxStock: p.availableQty,
        basePrice: p.basePrice,
        scrapDiscountAmount: p.scrapDiscountAmount,
        quantity: nextQty,
      });
    }
    state.cart = next;
    saveJson(CART_KEY, state.cart);
    if (removed > 0 || adjusted > 0) {
      // Dynamic import avoids circular dependency with toast component
      void import('../components/toast').then(({ showToast }) => {
        const parts: string[] = [];
        if (removed > 0) parts.push(`${removed} کالا به دلیل اتمام موجودی در شعبه جدید از سبد حذف شد`);
        if (adjusted > 0) parts.push(`تعداد ${adjusted} کالا با موجودی شعبه جدید هماهنگ شد`);
        showToast(parts.join(' و ') + '.', 'warning', 5000);
      });
      return { removed, adjusted };
    }
    return null;
  } catch {
    return null;
  }
}

export function addProductToCart(product: Product): { ok: boolean; reason?: 'out_of_stock' | 'max_stock'; qty?: number } {
  if (product.availableQty <= 0) {
    return { ok: false, reason: 'out_of_stock' };
  }
  const existing = state.cart.find((i) => i.productId === product.id);
  if (existing) {
    existing.maxStock = product.availableQty;
    if (existing.quantity >= product.availableQty) {
      return { ok: false, reason: 'max_stock', qty: product.availableQty };
    }
    existing.quantity += 1;
  } else {
    state.cart.push({
      productId: product.id,
      slug: product.slug,
      nameFa: product.nameFa,
      brand: product.brand,
      amperage: product.amperage,
      basePrice: product.basePrice,
      scrapDiscountAmount: product.scrapDiscountAmount,
      imageVariant: product.imageVariant,
      imageUrl: product.imageUrl ?? null,
      quantity: 1,
      maxStock: product.availableQty,
    });
  }
  saveJson(CART_KEY, state.cart);
  emit('cart');
  return { ok: true, qty: existing ? existing.quantity : 1 };
}

export function updateCartQty(productId: string, delta: number): { capped?: boolean } {
  const existing = state.cart.find((i) => i.productId === productId);
  if (!existing) return {};
  const next = existing.quantity + delta;
  if (next <= 0) {
    state.cart = state.cart.filter((i) => i.productId !== productId);
    saveJson(CART_KEY, state.cart);
    emit('cart');
    return {};
  }
  if (next > existing.maxStock) {
    existing.quantity = existing.maxStock;
    saveJson(CART_KEY, state.cart);
    emit('cart');
    return { capped: true };
  }
  existing.quantity = next;
  saveJson(CART_KEY, state.cart);
  emit('cart');
  return {};
}

export function removeFromCart(productId: string): void {
  state.cart = state.cart.filter((i) => i.productId !== productId);
  saveJson(CART_KEY, state.cart);
  emit('cart');
}

export function clearCart(): void {
  state.cart = [];
  saveJson(CART_KEY, state.cart);
  emit('cart');
}

export function setScrapExchange(enabled: boolean): void {
  state.hasScrapExchange = enabled;
  saveJson(SCRAP_KEY, enabled);
  emit('cart');
}

export function getCartTotals() {
  let itemCount = 0;
  let subtotal = 0;
  let scrapDiscount = 0;
  for (const item of state.cart) {
    itemCount += item.quantity;
    subtotal += item.basePrice * item.quantity;
    if (state.hasScrapExchange) {
      scrapDiscount += item.scrapDiscountAmount * item.quantity;
    }
  }
  return {
    itemCount,
    subtotal,
    scrapDiscount,
    totalBeforeDelivery: Math.max(0, subtotal - scrapDiscount),
  };
}

import { t } from '../i18n';

export function getOrderStatusLabel(status: OrderStatus): string {
  const map: Record<OrderStatus, [string, string]> = {
    PENDING_PAYMENT: ['در انتظار تایید پرداخت آنلاین', 'بانتظار تأكيد الدفع الإلكتروني'],
    PAID: ['پرداخت‌شده و ارسال‌شده به نمایندگی', 'تم الدفع والإحالة إلى الوكيل'],
    ASSIGNED_TO_DEALER: ['ارجاع‌شده به نزدیک‌ترین نمایندگی', 'أُحيل إلى أقرب وكيل'],
    ACCEPTED_BY_DEALER: ['تاییدشده توسط نمایندگی', 'تم التأكيد من قبل الوكيل'],
    DISPATCHED: ['نصاب در مسیر اعزام', 'الفني في طريقه إليكم'],
    READY_FOR_PICKUP: ['آماده تحویل حضوری در شعبه', 'جاهز للاستلام من الفرع'],
    COMPLETED: ['تکمیل‌شده و نصب‌شده', 'مكتمل وتم التركيب'],
  };
  return t(map[status][0], map[status][1]);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'در انتظار تایید پرداخت آنلاین',
  PAID: 'پرداخت‌شده و ارسال‌شده به نمایندگی',
  ASSIGNED_TO_DEALER: 'ارجاع‌شده به نزدیک‌ترین نمایندگی',
  ACCEPTED_BY_DEALER: 'تاییدشده توسط نمایندگی',
  DISPATCHED: 'نصاب در مسیر اعزام',
  READY_FOR_PICKUP: 'آماده تحویل حضوری در شعبه',
  COMPLETED: 'تکمیل‌شده و نصب‌شده',
};
