import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDb, getDbPath, withTransaction } from './db.ts';
import { seedIfEmpty } from './seed.ts';
import { resolveIpLocation } from './geoip.ts';
import { findAlternativeDealer, getRankedDealers, checkIsOpenNow } from './spatial.ts';
import { createDealerToken, generateOtpCode, hashSecret, verifyDealerToken } from './auth.ts';

const PORT = Number(process.env.PORT || 3001);
const MAX_BODY_BYTES = 64 * 1024;
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const db = getDb();
seedIfEmpty(db);

// Simple in-memory rate limiter for auth/write endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function ok(res: ServerResponse, data: unknown, status = 200): void {
  sendJson(res, status, { ok: true, data });
}

function fail(res: ServerResponse, status: number, code: string, message: string): void {
  sendJson(res, status, { ok: false, error: { code, message } });
}

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', 'حجم درخواست بیش از حد مجاز است.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({} as T);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as T);
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', 'قالب اطلاعات ارسالی معتبر نیست.'));
      }
    });
    req.on('error', () => {
      reject(new HttpError(400, 'READ_ERROR', 'خطا در دریافت اطلاعات درخواست.'));
    });
  });
}

function normalizeFa(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, ' ')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, ' ');
}

function normalizePhone(raw: string): string {
  const digits = raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\D/g, '');
  if (digits.startsWith('98') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function isValidIranMobile(raw: string): boolean {
  return /^09\d{9}$/.test(normalizePhone(raw));
}

function parseNumber(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function getClientKey(req: IncomingMessage): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.socket.remoteAddress ?? 'local';
}

interface ProductRow {
  id: string;
  sku: string;
  slug: string;
  brand: string;
  brand_fa: string;
  name_fa: string;
  category: string;
  amperage: number;
  voltage: number;
  cca: number;
  polarity: string;
  dimensions: string;
  warranty_months: number;
  base_price: number;
  scrap_discount_amount: number;
  badge: string | null;
  description: string;
  highlights_json: string;
  image_variant: string;
}

function formatProduct(row: ProductRow) {
  let highlights: string[] = [];
  try {
    highlights = JSON.parse(row.highlights_json) as string[];
  } catch {
    highlights = [];
  }
  return {
    id: row.id,
    sku: row.sku,
    slug: row.slug,
    brand: row.brand,
    brandFa: row.brand_fa,
    nameFa: row.name_fa,
    category: row.category,
    amperage: row.amperage,
    voltage: row.voltage,
    cca: row.cca,
    polarity: row.polarity,
    dimensions: row.dimensions,
    warrantyMonths: row.warranty_months,
    basePrice: row.base_price,
    scrapDiscountAmount: row.scrap_discount_amount,
    badge: row.badge,
    description: row.description,
    highlights,
    imageVariant: row.image_variant,
  };
}

function getStockMapForDealer(dealerId: string): Map<string, number> {
  const rows = db
    .prepare('SELECT product_id, stock_qty FROM dealer_inventory WHERE dealer_id = ?')
    .all(dealerId) as Array<{ product_id: string; stock_qty: number }>;
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.product_id, Number(r.stock_qty));
  return map;
}

function resolveCoordsFromQuery(url: URL): { lat: number; lng: number; dealerId?: string } {
  const dealerId = url.searchParams.get('dealerId')?.trim() || undefined;
  let lat = parseNumber(url.searchParams.get('lat'), NaN);
  let lng = parseNumber(url.searchParams.get('lng'), NaN);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const cityId = parseNumber(url.searchParams.get('cityId'), NaN);
    if (Number.isFinite(cityId)) {
      const city = db
        .prepare('SELECT lat, lng FROM cities WHERE id = ?')
        .get(cityId) as { lat: number; lng: number } | undefined;
      if (city) {
        lat = city.lat;
        lng = city.lng;
      }
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    lat = 37.5527;
    lng = 45.0761;
  }

  return { lat, lng, dealerId };
}

function getOrderDto(orderRow: Record<string, unknown>) {
  const items = db
    .prepare(
      `SELECT product_id, product_name, brand, amperage, quantity, unit_price
       FROM order_items WHERE order_id = ?`,
    )
    .all(Number(orderRow.id)) as Array<{
      product_id: string;
      product_name: string;
      brand: string;
      amperage: number;
      quantity: number;
      unit_price: number;
    }>;

  const dealer = db
    .prepare('SELECT name, address, phone, lat, lng, code FROM dealers WHERE id = ?')
    .get(String(orderRow.dealer_id)) as {
      name: string;
      address: string;
      phone: string;
      lat: number;
      lng: number;
      code: string;
    };

  return {
    orderNumber: String(orderRow.order_number),
    status: String(orderRow.status),
    createdAt: String(orderRow.created_at),
    updatedAt: String(orderRow.updated_at),
    dealerId: String(orderRow.dealer_id),
    dealerCode: dealer.code,
    dealerName: dealer.name,
    dealerAddress: dealer.address,
    dealerPhone: dealer.phone,
    dealerLat: dealer.lat,
    dealerLng: dealer.lng,
    customerName: String(orderRow.customer_name),
    customerPhone: String(orderRow.customer_phone),
    fulfillmentType: String(orderRow.fulfillment_type),
    paymentMethod: String(orderRow.payment_method),
    deliveryAddress: String(orderRow.delivery_address),
    cityName: String(orderRow.city_name),
    deliverySlot: String(orderRow.delivery_slot),
    hasScrapExchange: Boolean(orderRow.has_scrap_exchange),
    subtotal: Number(orderRow.subtotal),
    scrapDiscount: Number(orderRow.scrap_discount),
    deliveryFee: Number(orderRow.delivery_fee),
    totalAmount: Number(orderRow.total_amount),
    warrantyCode: String(orderRow.warranty_code),
    notes: orderRow.notes ? String(orderRow.notes) : '',
    items: items.map((i) => ({
      productId: i.product_id,
      nameFa: i.product_name,
      brand: i.brand,
      amperage: i.amperage,
      quantity: i.quantity,
      unitPrice: i.unit_price,
    })),
  };
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function serveStaticSpa(req: IncomingMessage, res: ServerResponse, pathname: string): void {
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexFile)) {
    fail(res, 404, 'NOT_FOUND', 'مسیر درخواستی یافت نشد.');
    return;
  }

  const normalized = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(DIST_DIR, normalized);

  if (
    candidate.startsWith(DIST_DIR) &&
    pathname !== '/' &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    const stat = fs.statSync(candidate);

    if (ext === '.mp4' && req.headers.range) {
      const match = /bytes=(\d+)-(\d*)/.exec(req.headers.range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        res.writeHead(206, {
          'Content-Type': mime,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
        });
        fs.createReadStream(candidate, { start, end }).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Accept-Ranges': ext === '.mp4' ? 'bytes' : 'none',
    });
    fs.createReadStream(candidate).pipe(res);
    return;
  }

  const html = fs.readFileSync(indexFile);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

const VALID_DEALER_TRANSITIONS = new Set([
  'ACCEPTED_BY_DEALER',
  'DISPATCHED',
  'READY_FOR_PICKUP',
  'COMPLETED',
]);

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const method = req.method ?? 'GET';
  const pathname = url.pathname;

  // 1. Health
  if (method === 'GET' && pathname === '/api/v1/health') {
    const counts = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM cities) AS cities,
           (SELECT COUNT(*) FROM dealers WHERE is_active = 1) AS dealers,
           (SELECT COUNT(*) FROM products) AS products,
           (SELECT COUNT(*) FROM orders) AS orders,
           (SELECT COUNT(*) FROM warranties) AS warranties`,
      )
      .get();
    ok(res, { status: 'healthy', engine: 'node:sqlite (WAL)', dbPath: path.basename(getDbPath()), counts });
    return;
  }

  // 2. Cities & Provinces
  if (method === 'GET' && pathname === '/api/v1/cities') {
    const provinces = db
      .prepare('SELECT id, name_fa AS nameFa, slug, lat, lng FROM provinces ORDER BY name_fa')
      .all();
    const cities = db
      .prepare(
        `SELECT c.id, c.province_id AS provinceId, p.name_fa AS provinceName,
                c.name_fa AS nameFa, c.slug, c.lat, c.lng, c.is_featured AS isFeatured
         FROM cities c
         JOIN provinces p ON p.id = c.province_id
         ORDER BY c.is_featured DESC, c.id ASC`,
      )
      .all() as Array<Record<string, unknown>>;

    ok(res, {
      provinces,
      cities: cities.map((c) => ({ ...c, isFeatured: Boolean(c.isFeatured) })),
    });
    return;
  }

  // 3. Tier 1 IP Location Resolve
  if (method === 'GET' && pathname === '/api/v1/location/resolve') {
    const resolved = resolveIpLocation(db, req, url.searchParams.get('ip'));
    const ranked = getRankedDealers(db, resolved.city.lat, resolved.city.lng);
    ok(res, {
      ...resolved,
      nearestDealer: ranked[0] ?? null,
    });
    return;
  }

  // 4. Nearest Dealers
  if (method === 'GET' && pathname === '/api/v1/dealers/nearest') {
    const { lat, lng } = resolveCoordsFromQuery(url);
    const cityIdParam = parseNumber(url.searchParams.get('cityId'), NaN);
    const onsiteOnly = url.searchParams.get('onsiteOnly') === 'true';
    const search = url.searchParams.get('search')?.trim() || undefined;
    const dealers = getRankedDealers(db, lat, lng, {
      cityId: Number.isFinite(cityIdParam) ? cityIdParam : undefined,
      onsiteOnly,
      search,
    });
    ok(res, { dealers, center: { lat, lng } });
    return;
  }

  // 5. Single Dealer + Full Inventory
  const dealerMatch = pathname.match(/^\/api\/v1\/dealers\/([^/]+)$/);
  if (method === 'GET' && dealerMatch) {
    const id = decodeURIComponent(dealerMatch[1]);
    const dealer = db
      .prepare(
        `SELECT d.id, d.code, d.city_id AS cityId, d.province_id AS provinceId,
                c.name_fa AS cityName, p.name_fa AS provinceName,
                d.name, d.address, d.phone, d.lat, d.lng,
                d.working_hours AS workingHours, d.open_hour AS openHour, d.close_hour AS closeHour,
                d.supports_onsite_install AS supportsOnsiteInstall,
                d.supports_scrap_exchange AS supportsScrapExchange,
                d.is_headquarters AS isHeadquarters
         FROM dealers d
         JOIN cities c ON c.id = d.city_id
         JOIN provinces p ON p.id = d.province_id
         WHERE d.id = ? AND d.is_active = 1`,
      )
      .get(id) as Record<string, unknown> | undefined;

    if (!dealer) {
      fail(res, 404, 'DEALER_NOT_FOUND', 'نمایندگی موردنظر یافت نشد.');
      return;
    }

    const inventory = db
      .prepare(
        `SELECT p.*, di.stock_qty AS availableQty
         FROM dealer_inventory di
         JOIN products p ON p.id = di.product_id
         WHERE di.dealer_id = ?
         ORDER BY p.category, p.amperage`,
      )
      .all(id) as unknown as Array<ProductRow & { availableQty: number }>;

    ok(res, {
      dealer: {
        ...dealer,
        supportsOnsiteInstall: Boolean(dealer.supportsOnsiteInstall),
        supportsScrapExchange: Boolean(dealer.supportsScrapExchange),
        isHeadquarters: Boolean(dealer.isHeadquarters),
        isOpenNow: checkIsOpenNow(Number(dealer.openHour), Number(dealer.closeHour)),
      },
      inventory: inventory.map((row) => ({
        ...formatProduct(row),
        availableQty: Number(row.availableQty),
      })),
    });
    return;
  }

  // 6. Products Catalog (enriched with active dealer stock & alternative fallback)
  if (method === 'GET' && pathname === '/api/v1/products') {
    const { lat, lng, dealerId } = resolveCoordsFromQuery(url);
    const ranked = getRankedDealers(db, lat, lng);
    const activeDealer =
      (dealerId ? ranked.find((d) => d.id === dealerId) : undefined) ?? ranked[0];

    const category = url.searchParams.get('category') || 'all';
    const brand = url.searchParams.get('brand') || 'all';
    const ampRange = url.searchParams.get('ampRange') || 'all';
    const inStockOnly = url.searchParams.get('inStockOnly') === 'true';
    const search = normalizeFa(url.searchParams.get('search') || '');
    const sort = url.searchParams.get('sort') || 'featured';

    const stockMap = activeDealer ? getStockMapForDealer(activeDealer.id) : new Map<string, number>();
    const rows = db.prepare('SELECT * FROM products').all() as unknown as ProductRow[];

    let items = rows.map((row) => {
      const p = formatProduct(row);
      const availableQty = stockMap.get(p.id) ?? 0;
      const alternativeDealer =
        availableQty <= 0 && activeDealer
          ? findAlternativeDealer(db, p.id, activeDealer.id, lat, lng)
          : null;
      return { ...p, availableQty, alternativeDealer };
    });

    items = items.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (brand !== 'all' && p.brand.toLowerCase() !== brand.toLowerCase()) return false;
      if (ampRange === 'small' && p.amperage > 55) return false;
      if (ampRange === 'mid' && (p.amperage < 60 || p.amperage > 66)) return false;
      if (ampRange === 'high' && (p.amperage < 70 || p.amperage > 74)) return false;
      if (ampRange === 'heavy' && p.amperage < 100) return false;
      if (inStockOnly && p.availableQty <= 0) return false;
      if (search) {
        const hay = normalizeFa(`${p.nameFa} ${p.brand} ${p.brandFa} ${p.sku} ${p.amperage} آمپر`);
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    if (sort === 'price_asc') items.sort((a, b) => a.basePrice - b.basePrice);
    else if (sort === 'price_desc') items.sort((a, b) => b.basePrice - a.basePrice);
    else if (sort === 'amp_asc') items.sort((a, b) => a.amperage - b.amperage);
    else if (sort === 'amp_desc') items.sort((a, b) => b.amperage - a.amperage);
    else {
      // Featured: TURBOmax first, then in-stock items
      items.sort((a, b) => {
        const aScore = (a.brand === 'TURBOmax' ? 10 : 0) + (a.availableQty > 0 ? 5 : 0);
        const bScore = (b.brand === 'TURBOmax' ? 10 : 0) + (b.availableQty > 0 ? 5 : 0);
        if (bScore !== aScore) return bScore - aScore;
        return b.amperage - a.amperage;
      });
    }

    ok(res, { activeDealer, products: items });
    return;
  }

  // 7. Single Product Detail Page (by slug or id)
  const productMatch = pathname.match(/^\/api\/v1\/products\/([^/]+)$/);
  if (method === 'GET' && productMatch) {
    const key = decodeURIComponent(productMatch[1]);
    const row = db
      .prepare('SELECT * FROM products WHERE slug = ? OR id = ?')
      .get(key, key) as ProductRow | undefined;

    if (!row) {
      fail(res, 404, 'PRODUCT_NOT_FOUND', 'محصول موردنظر یافت نشد.');
      return;
    }

    const { lat, lng, dealerId } = resolveCoordsFromQuery(url);
    const ranked = getRankedDealers(db, lat, lng);
    const activeDealer =
      (dealerId ? ranked.find((d) => d.id === dealerId) : undefined) ?? ranked[0];

    const dealerAvailability = ranked.slice(0, 6).map((d) => {
      const inv = db
        .prepare('SELECT stock_qty FROM dealer_inventory WHERE dealer_id = ? AND product_id = ?')
        .get(d.id, row.id) as { stock_qty: number } | undefined;
      return {
        dealerId: d.id,
        dealerName: d.name,
        cityName: d.cityName,
        address: d.address,
        phone: d.phone,
        distanceKm: d.distanceKm,
        isNearest: d.isNearest,
        isActive: activeDealer ? d.id === activeDealer.id : false,
        isOpenNow: d.isOpenNow,
        supportsOnsiteInstall: d.supportsOnsiteInstall,
        stockQty: Number(inv?.stock_qty ?? 0),
      };
    });

    const compatibleVehicles = db
      .prepare(
        `SELECT vm.id, vm.name_fa AS nameFa, vm.years_label AS yearsLabel,
                mk.name_fa AS makeNameFa, vbm.is_upgrade AS isUpgrade
         FROM vehicle_battery_map vbm
         JOIN vehicle_models vm ON vm.id = vbm.vehicle_model_id
         JOIN vehicle_makes mk ON mk.id = vm.make_id
         WHERE vbm.product_id = ?
         ORDER BY vbm.is_upgrade ASC, mk.sort_order ASC`,
      )
      .all(row.id) as Array<Record<string, unknown>>;

    const activeStockRow = activeDealer
      ? (db
          .prepare('SELECT stock_qty FROM dealer_inventory WHERE dealer_id = ? AND product_id = ?')
          .get(activeDealer.id, row.id) as { stock_qty: number } | undefined)
      : undefined;
    const availableQty = Number(activeStockRow?.stock_qty ?? 0);
    const alternativeDealer =
      availableQty <= 0 && activeDealer
        ? findAlternativeDealer(db, row.id, activeDealer.id, lat, lng)
        : null;

    ok(res, {
      product: { ...formatProduct(row), availableQty, alternativeDealer },
      activeDealer,
      dealerAvailability,
      compatibleVehicles: compatibleVehicles.map((v) => ({
        ...v,
        isUpgrade: Boolean(v.isUpgrade),
      })),
    });
    return;
  }

  // 8. Vehicles & Compatible Batteries
  if (method === 'GET' && pathname === '/api/v1/vehicles') {
    const { lat, lng, dealerId } = resolveCoordsFromQuery(url);
    const ranked = getRankedDealers(db, lat, lng);
    const activeDealer =
      (dealerId ? ranked.find((d) => d.id === dealerId) : undefined) ?? ranked[0];
    const stockMap = activeDealer ? getStockMapForDealer(activeDealer.id) : new Map<string, number>();

    const makes = db
      .prepare('SELECT id, name_fa AS nameFa, origin FROM vehicle_makes ORDER BY sort_order')
      .all();
    const models = db
      .prepare(
        `SELECT id, make_id AS makeId, name_fa AS nameFa, years_label AS yearsLabel,
                recommended_amperage AS recommendedAmperage, upgraded_amperage AS upgradedAmperage,
                polarity, dimensions, note
         FROM vehicle_models`,
      )
      .all() as Array<Record<string, unknown>>;

    const maps = db
      .prepare(
        `SELECT vbm.vehicle_model_id, vbm.is_upgrade, p.*
         FROM vehicle_battery_map vbm
         JOIN products p ON p.id = vbm.product_id
         ORDER BY vbm.priority_order ASC`,
      )
      .all() as unknown as Array<ProductRow & { vehicle_model_id: string; is_upgrade: number }>;

    const byModel = new Map<
      string,
      { standard: Array<Record<string, unknown>>; upgrade: Array<Record<string, unknown>> }
    >();

    for (const row of maps) {
      const entry = byModel.get(row.vehicle_model_id) ?? { standard: [], upgrade: [] };
      const p = formatProduct(row);
      const availableQty = stockMap.get(p.id) ?? 0;
      const alternativeDealer =
        availableQty <= 0 && activeDealer
          ? findAlternativeDealer(db, p.id, activeDealer.id, lat, lng)
          : null;
      const item = { ...p, availableQty, alternativeDealer };
      if (row.is_upgrade) entry.upgrade.push(item);
      else entry.standard.push(item);
      byModel.set(row.vehicle_model_id, entry);
    }

    ok(res, {
      activeDealer,
      makes,
      models: models.map((m) => {
        const grouped = byModel.get(String(m.id)) ?? { standard: [], upgrade: [] };
        return {
          ...m,
          standardBatteries: grouped.standard,
          upgradeBatteries: grouped.upgrade,
        };
      }),
    });
    return;
  }

  // 9. Request OTP
  if (method === 'POST' && pathname === '/api/v1/auth/request-otp') {
    if (!checkRateLimit(`otp:${getClientKey(req)}`, 20, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌های کد تایید بیش از حد مجاز است.');
      return;
    }
    const body = await readJsonBody<{ phone?: string }>(req);
    const phone = normalizePhone(String(body.phone ?? ''));
    if (!isValidIranMobile(phone)) {
      fail(res, 400, 'INVALID_PHONE', 'شماره موبایل معتبر وارد کنید (مثلاً 09141234567).');
      return;
    }
    const code = generateOtpCode();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    db.prepare(
      `INSERT INTO otp_codes (phone, code_hash, expires_at, attempts)
       VALUES (?, ?, ?, 0)
       ON CONFLICT(phone) DO UPDATE SET
         code_hash = excluded.code_hash,
         expires_at = excluded.expires_at,
         attempts = 0`,
    ).run(phone, hashSecret(code), expiresAt);

    ok(res, {
      sent: true,
      expiresInSec: 300,
      ...(process.env.NODE_ENV !== 'production' ? { devHintCode: code } : {}),
    });
    return;
  }

  // 10. Create Order (Atomic SQLite Transaction + Inventory Decrement + Auto Warranty)
  if (method === 'POST' && pathname === '/api/v1/orders') {
    if (!checkRateLimit(`order:${getClientKey(req)}`, 15, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست ثبت سفارش بیش از حد مجاز است.');
      return;
    }
    const body = await readJsonBody<{
      dealerId?: string;
      customerName?: string;
      customerPhone?: string;
      otpCode?: string;
      fulfillmentType?: string;
      paymentMethod?: string;
      deliveryAddress?: string;
      cityName?: string;
      deliverySlot?: string;
      hasScrapExchange?: boolean;
      notes?: string;
      items?: Array<{ productId?: string; quantity?: number }>;
    }>(req);

    const dealerId = String(body.dealerId ?? '').trim();
    const customerName = String(body.customerName ?? '').trim();
    const customerPhone = normalizePhone(String(body.customerPhone ?? ''));
    const otpCode = String(body.otpCode ?? '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .trim();
    const fulfillmentType = body.fulfillmentType === 'pickup' ? 'pickup' : 'onsite_install';
    const paymentMethod = body.paymentMethod === 'online' ? 'online' : 'cod';
    const deliveryAddress = String(body.deliveryAddress ?? '').trim();
    const cityName = String(body.cityName ?? '').trim();
    const deliverySlot = String(body.deliverySlot ?? '').trim() || 'ارسال فوری (۲ تا ۳ ساعت آینده)';
    const hasScrapExchange = Boolean(body.hasScrapExchange);
    const notes = String(body.notes ?? '').trim().slice(0, 400);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!dealerId) {
      fail(res, 400, 'DEALER_REQUIRED', 'انتخاب نمایندگی مجری سفارش الزامی است.');
      return;
    }
    if (customerName.length < 2) {
      fail(res, 400, 'INVALID_NAME', 'لطفاً نام و نام خانوادگی معتبر وارد کنید.');
      return;
    }
    if (!isValidIranMobile(customerPhone)) {
      fail(res, 400, 'INVALID_PHONE', 'شماره موبایل معتبر وارد کنید.');
      return;
    }
    if (fulfillmentType === 'onsite_install' && deliveryAddress.length < 6) {
      fail(res, 400, 'ADDRESS_REQUIRED', 'لطفاً آدرس دقیق محل نصب را وارد کنید.');
      return;
    }
    if (rawItems.length === 0) {
      fail(res, 400, 'EMPTY_CART', 'سبد خرید خالی است.');
      return;
    }

    // Verify OTP
    const otpRow = db
      .prepare('SELECT code_hash, expires_at, attempts FROM otp_codes WHERE phone = ?')
      .get(customerPhone) as { code_hash: string; expires_at: number; attempts: number } | undefined;

    const devBypass = process.env.NODE_ENV !== 'production' && otpCode === '1234';
    if (!devBypass) {
      if (!otpRow || Date.now() > otpRow.expires_at) {
        fail(res, 400, 'OTP_EXPIRED', 'کد تایید منقضی شده یا درخواست نشده است.');
        return;
      }
      if (otpRow.attempts >= 5) {
        fail(res, 429, 'OTP_LOCKED', 'تعداد تلاش‌های اشتباه زیاد است. دوباره کد تایید بگیرید.');
        return;
      }
      if (hashSecret(otpCode) !== otpRow.code_hash) {
        db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?').run(customerPhone);
        fail(res, 400, 'OTP_INVALID', 'کد تایید واردشده نادرست است.');
        return;
      }
    }

    const orderDto = withTransaction(db, () => {
      const dealer = db
        .prepare(
          `SELECT d.id, d.name, d.address, d.phone, d.lat, d.lng, c.name_fa AS city_name
           FROM dealers d
           JOIN cities c ON c.id = d.city_id
           WHERE d.id = ? AND d.is_active = 1`,
        )
        .get(dealerId) as {
          id: string;
          name: string;
          address: string;
          phone: string;
          lat: number;
          lng: number;
          city_name: string;
        } | undefined;

      if (!dealer) {
        throw new HttpError(404, 'DEALER_NOT_FOUND', 'نمایندگی انتخاب‌شده یافت نشد.');
      }

      let subtotal = 0;
      let scrapDiscount = 0;
      const validatedItems: Array<{
        productId: string;
        productName: string;
        brand: string;
        amperage: number;
        warrantyMonths: number;
        quantity: number;
        unitPrice: number;
      }> = [];

      for (const entry of rawItems) {
        const productId = String(entry.productId ?? '').trim();
        const qty = Math.floor(Number(entry.quantity ?? 0));
        if (!productId || !Number.isFinite(qty) || qty < 1 || qty > 20) {
          throw new HttpError(400, 'INVALID_ITEM', 'تعداد یا شناسه محصول نامعتبر است.');
        }

        const product = db
          .prepare('SELECT * FROM products WHERE id = ?')
          .get(productId) as ProductRow | undefined;
        if (!product) {
          throw new HttpError(404, 'PRODUCT_NOT_FOUND', `محصول ${productId} یافت نشد.`);
        }

        const inv = db
          .prepare('SELECT stock_qty FROM dealer_inventory WHERE dealer_id = ? AND product_id = ?')
          .get(dealer.id, product.id) as { stock_qty: number } | undefined;
        const available = Number(inv?.stock_qty ?? 0);

        if (available < qty) {
          throw new HttpError(
            409,
            'INSUFFICIENT_STOCK',
            `موجودی «${product.name_fa}» در ${dealer.name} کافی نیست (موجودی فعلی: ${available} عدد).`,
          );
        }

        db.prepare(
          'UPDATE dealer_inventory SET stock_qty = stock_qty - ?, updated_at = ? WHERE dealer_id = ? AND product_id = ?',
        ).run(qty, new Date().toISOString(), dealer.id, product.id);

        subtotal += product.base_price * qty;
        if (hasScrapExchange) {
          scrapDiscount += product.scrap_discount_amount * qty;
        }
        validatedItems.push({
          productId: product.id,
          productName: product.name_fa,
          brand: product.brand,
          amperage: product.amperage,
          warrantyMonths: product.warranty_months,
          quantity: qty,
          unitPrice: product.base_price,
        });
      }

      const deliveryFee = fulfillmentType === 'onsite_install' ? 150000 : 0;
      const totalAmount = Math.max(0, subtotal - scrapDiscount) + deliveryFee;
      const nowIso = new Date().toISOString();
      const rand = crypto.randomInt(100000, 999999);
      const orderNumber = `AZR-${rand}`;
      const warrantyCode = `AZW-1405-${crypto.randomInt(2000, 9999)}${String(rand).slice(-2)}`;
      const status = paymentMethod === 'online' ? 'PAID' : 'ASSIGNED_TO_DEALER';
      const resolvedAddress =
        fulfillmentType === 'onsite_install' ? deliveryAddress : dealer.address;

      const insertRes = db
        .prepare(
          `INSERT INTO orders (
             order_number, dealer_id, customer_name, customer_phone,
             fulfillment_type, payment_method, status, delivery_address,
             city_name, delivery_slot, has_scrap_exchange, subtotal,
             scrap_discount, delivery_fee, total_amount, warranty_code,
             notes, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          orderNumber,
          dealer.id,
          customerName,
          customerPhone,
          fulfillmentType,
          paymentMethod,
          status,
          resolvedAddress,
          cityName || dealer.city_name,
          fulfillmentType === 'onsite_install' ? deliverySlot : 'تحویل حضوری در شعبه',
          hasScrapExchange ? 1 : 0,
          subtotal,
          scrapDiscount,
          deliveryFee,
          totalAmount,
          warrantyCode,
          notes || null,
          nowIso,
          nowIso,
        );

      const orderId = Number(insertRes.lastInsertRowid);
      const insertItem = db.prepare(
        `INSERT INTO order_items (
           order_id, product_id, product_name, brand, amperage, quantity, unit_price
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of validatedItems) {
        insertItem.run(
          orderId,
          item.productId,
          item.productName,
          item.brand,
          item.amperage,
          item.quantity,
          item.unitPrice,
        );
      }

      // Auto-create digital warranty certificate for primary battery in the order
      const mainItem = validatedItems[0];
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + mainItem.warrantyMonths);
      const serialNumber = `${mainItem.brand.slice(0, 2).toUpperCase()}${mainItem.amperage}-${rand}`;
      db.prepare(
        `INSERT INTO warranties (
           warranty_code, serial_number, product_id, product_name, amperage,
           dealer_id, dealer_name, customer_name, customer_phone, vehicle_info,
           activated_at, expires_at, order_number, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      ).run(
        warrantyCode,
        serialNumber,
        mainItem.productId,
        mainItem.productName,
        mainItem.amperage,
        dealer.id,
        dealer.name,
        customerName,
        customerPhone,
        'ثبت‌شده هم‌زمان با سفارش آنلاین',
        nowIso,
        expiresAt.toISOString(),
        orderNumber,
      );

      // Clear used OTP
      db.prepare('DELETE FROM otp_codes WHERE phone = ?').run(customerPhone);

      const createdRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as Record<string, unknown>;
      return getOrderDto(createdRow);
    });

    ok(res, { order: orderDto }, 201);
    return;
  }

  // 11. Track Order
  const orderMatch = pathname.match(/^\/api\/v1\/orders\/([^/]+)$/);
  if (method === 'GET' && orderMatch) {
    const orderNumber = decodeURIComponent(orderMatch[1]).trim().toUpperCase();
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?')
      .get(orderNumber) as Record<string, unknown> | undefined;

    if (!row) {
      fail(res, 404, 'ORDER_NOT_FOUND', 'سفارشی با این کد پیگیری یافت نشد.');
      return;
    }

    ok(res, { order: getOrderDto(row) });
    return;
  }

  // 12. Warranty Check
  if (method === 'GET' && pathname === '/api/v1/warranty/check') {
    const rawCode = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (!rawCode) {
      fail(res, 400, 'CODE_REQUIRED', 'کد گارانتی یا شماره سریال را وارد کنید.');
      return;
    }

    const row = db
      .prepare(
        `SELECT * FROM warranties
         WHERE UPPER(warranty_code) = ? OR UPPER(serial_number) = ?`,
      )
      .get(rawCode, rawCode) as Record<string, unknown> | undefined;

    if (!row) {
      fail(res, 404, 'WARRANTY_NOT_FOUND', 'گارانتی فعالی با این کد یا شماره سریال پیدا نشد.');
      return;
    }

    const expiresMs = new Date(String(row.expires_at)).getTime();
    const remainingDays = Math.max(0, Math.ceil((expiresMs - Date.now()) / (24 * 60 * 60 * 1000)));
    ok(res, {
      warranty: {
        warrantyCode: String(row.warranty_code),
        serialNumber: String(row.serial_number),
        productId: String(row.product_id),
        productName: String(row.product_name),
        amperage: Number(row.amperage),
        dealerName: String(row.dealer_name),
        customerName: String(row.customer_name),
        vehicleInfo: String(row.vehicle_info),
        activatedAt: String(row.activated_at),
        expiresAt: String(row.expires_at),
        orderNumber: row.order_number ? String(row.order_number) : null,
        status: remainingDays > 0 ? String(row.status) : 'EXPIRED',
        remainingDays,
      },
    });
    return;
  }

  // 13. Warranty Activate
  if (method === 'POST' && pathname === '/api/v1/warranty/activate') {
    if (!checkRateLimit(`warranty:${getClientKey(req)}`, 15, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌ها بیش از حد مجاز است.');
      return;
    }
    const body = await readJsonBody<{
      serialNumber?: string;
      productId?: string;
      dealerId?: string;
      customerName?: string;
      customerPhone?: string;
      vehicleInfo?: string;
    }>(req);

    const serialNumber = String(body.serialNumber ?? '').trim().toUpperCase();
    const productId = String(body.productId ?? '').trim();
    const dealerId = String(body.dealerId ?? '').trim() || null;
    const customerName = String(body.customerName ?? '').trim();
    const customerPhone = normalizePhone(String(body.customerPhone ?? ''));
    const vehicleInfo = String(body.vehicleInfo ?? '').trim() || 'ثبت‌نشده';

    if (serialNumber.length < 5) {
      fail(res, 400, 'INVALID_SERIAL', 'شماره سریال حک‌شده روی باتری باید حداقل ۵ کاراکتر باشد.');
      return;
    }
    if (customerName.length < 2) {
      fail(res, 400, 'INVALID_NAME', 'نام و نام خانوادگی خریدار الزامی است.');
      return;
    }
    if (!isValidIranMobile(customerPhone)) {
      fail(res, 400, 'INVALID_PHONE', 'شماره موبایل معتبر وارد کنید.');
      return;
    }

    const product = db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(productId) as ProductRow | undefined;
    if (!product) {
      fail(res, 400, 'PRODUCT_NOT_FOUND', 'مدل باتری انتخاب‌شده معتبر نیست.');
      return;
    }

    const existing = db
      .prepare('SELECT id FROM warranties WHERE UPPER(serial_number) = ?')
      .get(serialNumber);
    if (existing) {
      fail(res, 409, 'SERIAL_ALREADY_ACTIVE', 'گارانتی این شماره سریال قبلاً فعال شده است.');
      return;
    }

    let dealerName = 'شبکه نمایندگان مجاز آذر باتری';
    if (dealerId) {
      const dealer = db
        .prepare('SELECT name FROM dealers WHERE id = ?')
        .get(dealerId) as { name: string } | undefined;
      if (dealer) dealerName = dealer.name;
    }

    const now = new Date();
    const expires = new Date(now.getTime());
    expires.setMonth(expires.getMonth() + product.warranty_months);
    const warrantyCode = `AZW-1405-${crypto.randomInt(100000, 999999)}`;

    db.prepare(
      `INSERT INTO warranties (
         warranty_code, serial_number, product_id, product_name, amperage,
         dealer_id, dealer_name, customer_name, customer_phone, vehicle_info,
         activated_at, expires_at, order_number, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'ACTIVE')`,
    ).run(
      warrantyCode,
      serialNumber,
      product.id,
      product.name_fa,
      product.amperage,
      dealerId,
      dealerName,
      customerName,
      customerPhone,
      vehicleInfo,
      now.toISOString(),
      expires.toISOString(),
    );

    const remainingDays = Math.ceil((expires.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
    ok(
      res,
      {
        warranty: {
          warrantyCode,
          serialNumber,
          productId: product.id,
          productName: product.name_fa,
          amperage: product.amperage,
          dealerName,
          customerName,
          vehicleInfo,
          activatedAt: now.toISOString(),
          expiresAt: expires.toISOString(),
          orderNumber: null,
          status: 'ACTIVE',
          remainingDays,
        },
      },
      201,
    );
    return;
  }

  // 14. Contact / Dealership Request
  if (method === 'POST' && pathname === '/api/v1/contact') {
    if (!checkRateLimit(`contact:${getClientKey(req)}`, 10, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌ها بیش از حد مجاز است.');
      return;
    }
    const body = await readJsonBody<{
      category?: string;
      fullName?: string;
      phone?: string;
      cityName?: string;
      message?: string;
    }>(req);

    const category = String(body.category ?? 'support').trim();
    const fullName = String(body.fullName ?? '').trim();
    const phone = normalizePhone(String(body.phone ?? ''));
    const cityName = String(body.cityName ?? '').trim() || 'ثبت‌نشده';
    const message = String(body.message ?? '').trim();

    if (fullName.length < 2) {
      fail(res, 400, 'INVALID_NAME', 'نام و نام خانوادگی را وارد کنید.');
      return;
    }
    if (!isValidIranMobile(phone)) {
      fail(res, 400, 'INVALID_PHONE', 'شماره تماس معتبر وارد کنید.');
      return;
    }
    if (message.length < 10) {
      fail(res, 400, 'MESSAGE_TOO_SHORT', 'متن پیام باید حداقل ۱۰ کاراکتر باشد.');
      return;
    }

    const trackingCode = `MSG-${crypto.randomInt(100000, 999999)}`;
    db.prepare(
      `INSERT INTO contact_messages (tracking_code, category, full_name, phone, city_name, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(trackingCode, category, fullName, phone, cityName, message.slice(0, 2000), new Date().toISOString());

    ok(res, { trackingCode }, 201);
    return;
  }

  // 15. Dealer Auth & Protected Portal API
  if (method === 'POST' && pathname === '/api/v1/dealer/login') {
    const body = await readJsonBody<{ code?: string; pin?: string }>(req);
    const code = String(body.code ?? '').trim().toUpperCase();
    const pin = String(body.pin ?? '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .trim();

    const dealer = db
      .prepare(
        `SELECT d.id, d.code, d.pin_hash, d.name, d.address, d.phone, c.name_fa AS city_name
         FROM dealers d
         JOIN cities c ON c.id = d.city_id
         WHERE UPPER(d.code) = ? AND d.is_active = 1`,
      )
      .get(code) as {
        id: string;
        code: string;
        pin_hash: string;
        name: string;
        address: string;
        phone: string;
        city_name: string;
      } | undefined;

    if (!dealer || hashSecret(pin) !== dealer.pin_hash) {
      fail(res, 401, 'INVALID_CREDENTIALS', 'کد نمایندگی یا رمز عبور اشتباه است.');
      return;
    }

    const token = createDealerToken(dealer.id, dealer.code);
    ok(res, {
      token,
      dealer: {
        id: dealer.id,
        code: dealer.code,
        name: dealer.name,
        address: dealer.address,
        phone: dealer.phone,
        cityName: dealer.city_name,
      },
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/v1/dealer/dashboard') {
    const auth = verifyDealerToken(req.headers.authorization);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }

    const dealer = db
      .prepare(
        `SELECT d.id, d.code, d.name, d.address, d.phone, c.name_fa AS cityName
         FROM dealers d
         JOIN cities c ON c.id = d.city_id
         WHERE d.id = ?`,
      )
      .get(auth.dealerId);

    const inventory = db
      .prepare(
        `SELECT p.id, p.sku, p.slug, p.brand, p.brand_fa AS brandFa, p.name_fa AS nameFa,
                p.category, p.amperage, p.base_price AS basePrice, di.stock_qty AS stockQty,
                di.updated_at AS updatedAt
         FROM dealer_inventory di
         JOIN products p ON p.id = di.product_id
         WHERE di.dealer_id = ?
         ORDER BY p.category, p.amperage`,
      )
      .all(auth.dealerId);

    const orderRows = db
      .prepare('SELECT * FROM orders WHERE dealer_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(auth.dealerId) as Array<Record<string, unknown>>;

    ok(res, {
      dealer,
      inventory,
      orders: orderRows.map(getOrderDto),
    });
    return;
  }

  const invPatchMatch = pathname.match(/^\/api\/v1\/dealer\/inventory\/([^/]+)$/);
  if (method === 'PATCH' && invPatchMatch) {
    const auth = verifyDealerToken(req.headers.authorization);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }
    const productId = decodeURIComponent(invPatchMatch[1]);
    const body = await readJsonBody<{ stockQty?: number }>(req);
    const stockQty = Math.floor(Number(body.stockQty));
    if (!Number.isFinite(stockQty) || stockQty < 0 || stockQty > 500) {
      fail(res, 400, 'INVALID_STOCK', 'مقدار موجودی باید عددی بین ۰ تا ۵۰۰ باشد.');
      return;
    }

    const updated = db
      .prepare(
        `UPDATE dealer_inventory SET stock_qty = ?, updated_at = ?
         WHERE dealer_id = ? AND product_id = ?`,
      )
      .run(stockQty, new Date().toISOString(), auth.dealerId, productId);

    if (updated.changes === 0) {
      fail(res, 404, 'INVENTORY_NOT_FOUND', 'رکورد موجودی برای این نمایندگی یافت نشد.');
      return;
    }

    ok(res, { productId, stockQty });
    return;
  }

  const statusPatchMatch = pathname.match(/^\/api\/v1\/dealer\/orders\/([^/]+)\/status$/);
  if (method === 'PATCH' && statusPatchMatch) {
    const auth = verifyDealerToken(req.headers.authorization);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }
    const orderNumber = decodeURIComponent(statusPatchMatch[1]).toUpperCase();
    const body = await readJsonBody<{ status?: string }>(req);
    const nextStatus = String(body.status ?? '').trim().toUpperCase();
    if (!VALID_DEALER_TRANSITIONS.has(nextStatus)) {
      fail(res, 400, 'INVALID_STATUS', 'وضعیت انتخاب‌شده معتبر نیست.');
      return;
    }

    const existing = db
      .prepare('SELECT id, dealer_id FROM orders WHERE UPPER(order_number) = ?')
      .get(orderNumber) as { id: number; dealer_id: string } | undefined;

    if (!existing) {
      fail(res, 404, 'ORDER_NOT_FOUND', 'سفارش یافت نشد.');
      return;
    }
    if (existing.dealer_id !== auth.dealerId) {
      fail(res, 403, 'FORBIDDEN', 'این سفارش متعلق به نمایندگی شما نیست.');
      return;
    }

    db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      new Date().toISOString(),
      existing.id,
    );

    const updatedRow = db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .get(existing.id) as Record<string, unknown>;
    ok(res, { order: getOrderDto(updatedRow) });
    return;
  }

  fail(res, 404, 'ENDPOINT_NOT_FOUND', 'آدرس API درخواستی وجود ندارد.');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`);

  if (url.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, url);
    } catch (err) {
      if (err instanceof HttpError) {
        fail(res, err.status, err.code, err.message);
        return;
      }
      console.error('[API ERROR]', err);
      fail(res, 500, 'INTERNAL_ERROR', 'خطای داخلی سرور رخ داد.');
    }
    return;
  }

  serveStaticSpa(req, res, url.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Azar Battery API running on http://127.0.0.1:${PORT} (DB: ${getDbPath()})`);
});
