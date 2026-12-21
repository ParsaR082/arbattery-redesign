import type { DatabaseSync } from 'node:sqlite';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function checkIsOpenNow(
  openHour: number,
  closeHour: number,
  workingHours = '',
): boolean {
  // Use Asia/Tehran wall clock time and respect Friday closure for Sat–Thu branches
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tehran',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
    const closedOnFriday =
      !workingHours ||
      workingHours.includes('پنج‌شنبه') ||
      workingHours.includes('پنجشنبه') ||
      workingHours.includes('شنبه تا');
    if (weekday === 'Fri' && closedOnFriday) {
      return false;
    }
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const dec = (h === 24 ? 0 : h) + m / 60;
    return dec >= openHour && dec < closeHour;
  } catch {
    const now = new Date();
    if (now.getDay() === 5) return false;
    const dec = now.getHours() + now.getMinutes() / 60;
    return dec >= openHour && dec < closeHour;
  }
}

export interface DealerRow {
  id: string;
  code: string;
  city_id: number;
  province_id: number;
  city_name: string;
  province_name: string;
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  working_hours: string;
  open_hour: number;
  close_hour: number;
  supports_onsite_install: number;
  supports_scrap_exchange: number;
  is_headquarters: number;
  is_active: number;
  priority_rank: number;
  in_stock_product_count: number;
  total_units: number;
}

export interface RankedDealerDto {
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

function normalizeFa(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getRankedDealers(
  db: DatabaseSync,
  lat: number,
  lng: number,
  options: { cityId?: number; onsiteOnly?: boolean; search?: string } = {},
): RankedDealerDto[] {
  const rows = db
    .prepare(
      `SELECT
         d.id, d.code, d.city_id, d.province_id,
         c.name_fa AS city_name, p.name_fa AS province_name,
         d.name, d.address, d.phone, d.lat, d.lng,
         d.working_hours, d.open_hour, d.close_hour,
         d.supports_onsite_install, d.supports_scrap_exchange,
         d.is_headquarters, d.is_active, d.priority_rank,
         COALESCE(SUM(CASE WHEN di.stock_qty > 0 THEN 1 ELSE 0 END), 0) AS in_stock_product_count,
         COALESCE(SUM(di.stock_qty), 0) AS total_units
       FROM dealers d
       JOIN cities c ON c.id = d.city_id
       JOIN provinces p ON p.id = d.province_id
       LEFT JOIN dealer_inventory di ON di.dealer_id = d.id
       WHERE d.is_active = 1
       GROUP BY d.id`,
    )
    .all() as unknown as DealerRow[];

  const normalizedSearch = options.search ? normalizeFa(options.search) : '';

  const mapped: RankedDealerDto[] = rows
    .filter((r) => {
      if (options.cityId && r.city_id !== options.cityId) return false;
      if (options.onsiteOnly && !r.supports_onsite_install) return false;
      if (normalizedSearch) {
        const hay = normalizeFa(`${r.name} ${r.address} ${r.city_name} ${r.province_name} ${r.code}`);
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    })
    .map((r) => ({
      id: r.id,
      code: r.code,
      cityId: r.city_id,
      provinceId: r.province_id,
      cityName: r.city_name,
      provinceName: r.province_name,
      name: r.name,
      address: r.address,
      phone: r.phone,
      lat: r.lat,
      lng: r.lng,
      workingHours: r.working_hours,
      openHour: r.open_hour,
      closeHour: r.close_hour,
      supportsOnsiteInstall: Boolean(r.supports_onsite_install),
      supportsScrapExchange: Boolean(r.supports_scrap_exchange),
      isHeadquarters: Boolean(r.is_headquarters),
      priorityRank: r.priority_rank,
      distanceKm: calculateDistanceKm(lat, lng, r.lat, r.lng),
      isNearest: false,
      isOpenNow: checkIsOpenNow(r.open_hour, r.close_hour, r.working_hours),
      inStockProductCount: Number(r.in_stock_product_count),
      totalUnits: Number(r.total_units),
    }));

  mapped.sort((a, b) => {
    if (Math.abs(a.distanceKm - b.distanceKm) < 0.08) {
      return a.priorityRank - b.priorityRank;
    }
    return a.distanceKm - b.distanceKm;
  });

  if (mapped.length > 0) {
    mapped[0].isNearest = true;
  }

  return mapped;
}

export function findAlternativeDealer(
  db: DatabaseSync,
  productId: string,
  excludeDealerId: string,
  lat: number,
  lng: number,
): { id: string; name: string; cityName: string; distanceKm: number; stockQty: number } | null {
  const rows = db
    .prepare(
      `SELECT d.id, d.name, c.name_fa AS city_name, d.lat, d.lng, di.stock_qty
       FROM dealer_inventory di
       JOIN dealers d ON d.id = di.dealer_id
       JOIN cities c ON c.id = d.city_id
       WHERE di.product_id = ? AND di.dealer_id != ? AND d.is_active = 1 AND di.stock_qty > 0`,
    )
    .all(productId, excludeDealerId) as unknown as Array<{
      id: string;
      name: string;
      city_name: string;
      lat: number;
      lng: number;
      stock_qty: number;
    }>;

  if (rows.length === 0) return null;

  const ranked = rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      cityName: r.city_name,
      distanceKm: calculateDistanceKm(lat, lng, r.lat, r.lng),
      stockQty: Number(r.stock_qty),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return ranked[0];
}
