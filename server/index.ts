import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDb, getDbPath, withTransaction } from './db.ts';
import { seedIfEmpty } from './seed.ts';
import { syncOfficialCatalog } from './catalogSync.ts';
import { resolveIpLocation } from './geoip.ts';
import {
  calculateDistanceKm,
  findAlternativeDealer,
  getRankedDealers,
  checkIsOpenNow,
} from './spatial.ts';
import {
  createDealerToken,
  generateOtpCode,
  hashSecret,
  isDevelopmentMode,
  verifyDealerToken,
  verifySecret,
} from './auth.ts';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ONSITE_RADIUS_KM = 80;
const MAX_RATE_BUCKETS = 10_000;
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const db = getDb();
seedIfEmpty(db);
syncOfficialCatalog(db);

// Simple in-memory rate limiter with periodic expiry cleanup & cap
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneRateBuckets(now = Date.now()): void {
  for (const [k, v] of rateBuckets) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    const overflow = rateBuckets.size - MAX_RATE_BUCKETS;
    let removed = 0;
    for (const k of rateBuckets.keys()) {
      rateBuckets.delete(k);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

setInterval(() => pruneRateBuckets(), 60_000).unref();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    pruneRateBuckets(now);
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
};

function isTokenRevoked(jti: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM revoked_tokens WHERE jti = ? AND expires_at > ?')
    .get(jti, Date.now());
  return Boolean(row);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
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
  if (process.env.TRUST_PROXY === 'true') {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf === 'string' && cf.trim()) return cf.trim();
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'local';
}

function safeDecodeParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'INVALID_URL_ENCODING', 'نشانی درخواست نامعتبر است.');
  }
}

function maskName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'خریدار';
  return parts
    .map((p) => (p.length <= 2 ? `${p[0]}*` : `${p.slice(0, 2)}${'*'.repeat(Math.min(4, p.length - 2))}`))
    .join(' ');
}

function maskPhone(phone: string): string {
  if (phone.length < 7) return '***';
  return `${phone.slice(0, 4)}***${phone.slice(-2)}`;
}

function maskAddress(address: string): string {
  const trimmed = address.trim();
  if (trimmed.length <= 8) return 'برای مشاهده آدرس کامل شماره موبایل خریدار را تایید کنید.';
  return `${trimmed.slice(0, 10)} ... (برای نمایش کامل شماره موبایل را تایید کنید)`;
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
  image_url?: string | null;
  gallery_json?: string | null;
  is_featured?: number | null;
}

function formatProduct(row: ProductRow) {
  let highlights: string[] = [];
  try {
    highlights = JSON.parse(row.highlights_json) as string[];
  } catch {
    highlights = [];
  }
  let galleryUrls: string[] = [];
  if (row.gallery_json) {
    try {
      const parsed = JSON.parse(row.gallery_json);
      if (Array.isArray(parsed)) galleryUrls = parsed.filter((u): u is string => typeof u === 'string' && u.length > 0);
    } catch {
      galleryUrls = [];
    }
  }
  if (galleryUrls.length === 0 && row.image_url) {
    galleryUrls = [row.image_url];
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
    imageUrl: row.image_url ?? null,
    galleryUrls,
    isFeatured: Boolean(row.is_featured),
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

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    fail(res, 400, 'INVALID_PATH', 'مسیر درخواستی معتبر نیست.');
    return;
  }

  const candidate = path.resolve(DIST_DIR, `.${path.sep}${decodedPath}`);
  const isInsideDist =
    candidate === DIST_DIR || candidate.startsWith(`${DIST_DIR}${path.sep}`);

  if (
    isInsideDist &&
    decodedPath !== '/' &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
    const stat = fs.statSync(candidate);
    const isHashedAsset = candidate.startsWith(`${path.join(DIST_DIR, 'assets')}${path.sep}`);
    const cacheControl = isHashedAsset
      ? 'public, max-age=31536000, immutable'
      : ext === '.html'
        ? 'no-cache'
        : 'public, max-age=86400';

    if (ext === '.mp4' && req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range.trim());
      if (!match || (match[1] === '' && match[2] === '')) {
        res.writeHead(416, { ...SECURITY_HEADERS, 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const start = match[1] === '' ? Math.max(0, stat.size - Number(match[2])) : Number(match[1]);
      const end =
        match[1] === ''
          ? stat.size - 1
          : match[2] === ''
            ? stat.size - 1
            : Math.min(Number(match[2]), stat.size - 1);

      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end < start ||
        start >= stat.size
      ) {
        res.writeHead(416, { ...SECURITY_HEADERS, 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        ...SECURITY_HEADERS,
        'Content-Type': mime,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': cacheControl,
      });
      fs.createReadStream(candidate, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Accept-Ranges': ext === '.mp4' ? 'bytes' : 'none',
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(candidate).pipe(res);
    return;
  }

  const html = fs.readFileSync(indexFile);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(html);
}

const VALID_DEALER_TRANSITIONS = new Set([
  'ACCEPTED_BY_DEALER',
  'DISPATCHED',
  'READY_FOR_PICKUP',
  'COMPLETED',
]);

const ORDER_ALLOWED_NEXT: Record<string, Set<string>> = {
  PENDING_PAYMENT: new Set(['ACCEPTED_BY_DEALER']),
  PAID: new Set(['ACCEPTED_BY_DEALER']),
  ASSIGNED_TO_DEALER: new Set(['ACCEPTED_BY_DEALER']),
  ACCEPTED_BY_DEALER: new Set(['DISPATCHED', 'READY_FOR_PICKUP', 'COMPLETED']),
  DISPATCHED: new Set(['COMPLETED']),
  READY_FOR_PICKUP: new Set(['COMPLETED']),
  COMPLETED: new Set(),
};

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const method = req.method ?? 'GET';
  const pathname = url.pathname;

function getSiteSetting<T>(key: string, fallback: T): T {
  try {
    const row = db
      .prepare('SELECT value_json FROM site_settings WHERE key = ?')
      .get(key) as { value_json: string } | undefined;
    if (!row) return fallback;
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

function loadSiteConfigDto() {
  const settingsRows = db
    .prepare('SELECT key, value_json FROM site_settings')
    .all() as Array<{ key: string; value_json: string }>;
  const settingsMap: Record<string, unknown> = {};
  for (const r of settingsRows) {
    try {
      settingsMap[r.key] = JSON.parse(r.value_json);
    } catch {
      settingsMap[r.key] = null;
    }
  }

  const officeRows = db
    .prepare('SELECT * FROM company_offices ORDER BY sort_order ASC')
    .all() as Array<Record<string, unknown>>;
  const offices = officeRows.map((o) => ({
    id: String(o.id),
    slug: String(o.slug),
    titleFa: String(o.title_fa),
    titleAr: String(o.title_ar),
    addressFa: String(o.address_fa),
    addressAr: String(o.address_ar),
    descriptionFa: o.description_fa ? String(o.description_fa) : '',
    descriptionAr: o.description_ar ? String(o.description_ar) : '',
    phones: (() => {
      try { return JSON.parse(String(o.phones_json)) as string[]; } catch { return []; }
    })(),
    emails: (() => {
      try { return JSON.parse(String(o.emails_json)) as string[]; } catch { return []; }
    })(),
    isPrimary: Boolean(o.is_primary),
    sortOrder: Number(o.sort_order),
  }));

  const holdingCompanies = (
    db.prepare('SELECT * FROM holding_companies ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((c) => ({
    id: String(c.id),
    nameFa: String(c.name_fa),
    nameAr: String(c.name_ar),
    roleFa: String(c.role_fa),
    roleAr: String(c.role_ar),
    descFa: String(c.desc_fa),
    descAr: String(c.desc_ar),
    sortOrder: Number(c.sort_order),
  }));

  const brands = (
    db.prepare('SELECT * FROM battery_brands ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((b) => ({
    id: String(b.id),
    brandEn: String(b.brand_en),
    nameFa: String(b.name_fa),
    nameAr: String(b.name_ar),
    tagFa: String(b.tag_fa),
    tagAr: String(b.tag_ar),
    descFa: String(b.desc_fa),
    descAr: String(b.desc_ar),
    sortOrder: Number(b.sort_order),
  }));

  const liveCounts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM products) AS productsCount,
         (SELECT COUNT(*) FROM dealers WHERE is_active = 1) AS activeDealersCount,
         (SELECT COUNT(*) FROM vehicle_models) AS vehiclesCount,
         (SELECT COUNT(*) FROM content_posts) AS contentCount`,
    )
    .get() as {
      productsCount: number;
      activeDealersCount: number;
      vehiclesCount: number;
      contentCount: number;
    };

  return {
    settings: {
      deliveryFeeToman: Number(settingsMap.delivery_fee_toman ?? 150000),
      maxOnsiteRadiusKm: Number(settingsMap.max_onsite_radius_km ?? MAX_ONSITE_RADIUS_KM),
      defaultCoords: settingsMap.default_coords ?? {
        cityId: 41,
        provinceName: 'آذربایجان غربی',
        cityName: 'ارومیه',
        lat: 37.5527,
        lng: 45.0761,
      },
      deliverySlots: Array.isArray(settingsMap.delivery_slots) ? settingsMap.delivery_slots : [],
      companyStats: settingsMap.company_stats ?? {
        foundedYearFa: '۱۳۷۸',
        foundedYearAr: '1999',
        capacityFa: '۱٫۵+ میلیون',
        capacityAr: '+1.5 مليون',
        jobsFa: '۱٬۰۰۰+',
        jobsAr: '+1,000',
      },
      standards: Array.isArray(settingsMap.standards) ? settingsMap.standards : [],
      socialLinks: Array.isArray(settingsMap.social_links) ? settingsMap.social_links : [],
      sampleWarrantyCodes: Array.isArray(settingsMap.sample_warranty_codes)
        ? settingsMap.sample_warranty_codes
        : [],
    },
    offices,
    holdingCompanies,
    brands,
    liveCounts,
  };
}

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

  // 1b. Site Configuration, Offices, Holding Companies, Brands & Settings (DB-driven)
  if (method === 'GET' && pathname === '/api/v1/site-config') {
    ok(res, loadSiteConfigDto());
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
    const id = safeDecodeParam(dealerMatch[1]);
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
        isOpenNow: checkIsOpenNow(
          Number(dealer.openHour),
          Number(dealer.closeHour),
          String(dealer.workingHours ?? ''),
        ),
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
    const featuredOnly = url.searchParams.get('featuredOnly') === 'true';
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
      if (ampRange === 'high' && (p.amperage < 70 || p.amperage > 90)) return false;
      if (ampRange === 'heavy' && p.amperage < 100) return false;
      if (inStockOnly && p.availableQty <= 0) return false;
      if (featuredOnly && !p.isFeatured) return false;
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
      // Featured: DB-flagged best-sellers/flagships first, then TURBOmax, then in-stock items
      items.sort((a, b) => {
        const aScore = (a.isFeatured ? 50 : 0) + (a.brand === 'TURBOmax' ? 10 : 0) + (a.availableQty > 0 ? 5 : 0);
        const bScore = (b.isFeatured ? 50 : 0) + (b.brand === 'TURBOmax' ? 10 : 0) + (b.availableQty > 0 ? 5 : 0);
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
    const key = safeDecodeParam(productMatch[1]);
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

  // 9. Request OTP (per-IP and per-phone rate limits)
  if (method === 'POST' && pathname === '/api/v1/auth/request-otp') {
    if (!checkRateLimit(`otp:ip:${getClientKey(req)}`, 15, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌های کد تایید بیش از حد مجاز است.');
      return;
    }
    const body = await readJsonBody<{ phone?: string }>(req);
    const phone = normalizePhone(String(body.phone ?? ''));
    if (!isValidIranMobile(phone)) {
      fail(res, 400, 'INVALID_PHONE', 'شماره موبایل معتبر وارد کنید (مثلاً 09141234567).');
      return;
    }
    if (!checkRateLimit(`otp:phone:${phone}`, 5, 10 * 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'برای این شماره موبایل بیش از حد کد تایید درخواست شده است. لطفاً کمی بعد تلاش کنید.');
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
      ...(isDevelopmentMode() ? { devHintCode: code } : {}),
    });
    return;
  }

  // 10. Create Order (Atomic SQLite Transaction + OTP Verify + Inventory Decrement + Auto Warranties)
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
      userLat?: number;
      userLng?: number;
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
    const userLat = Number.isFinite(Number(body.userLat)) ? Number(body.userLat) : null;
    const userLng = Number.isFinite(Number(body.userLng)) ? Number(body.userLng) : null;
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

    // Merge duplicate productIds before validating quantity cap & inventory
    const mergedItemsMap = new Map<string, number>();
    for (const entry of rawItems) {
      const productId = String(entry.productId ?? '').trim();
      const qty = Math.floor(Number(entry.quantity ?? 0));
      if (!productId || !Number.isFinite(qty) || qty < 1) {
        fail(res, 400, 'INVALID_ITEM', 'تعداد یا شناسه محصول نامعتبر است.');
        return;
      }
      const nextQty = (mergedItemsMap.get(productId) ?? 0) + qty;
      if (nextQty > 20) {
        fail(res, 400, 'INVALID_ITEM', 'حداکثر تعداد مجاز برای هر محصول در یک سفارش ۲۰ عدد است.');
        return;
      }
      mergedItemsMap.set(productId, nextQty);
    }

    const devBypass = isDevelopmentMode() && otpCode === '1234';

    const orderDto = withTransaction(db, () => {
      // Atomic OTP verification & consumption inside transaction (prevents race condition)
      if (!devBypass) {
        const otpRow = db
          .prepare('SELECT code_hash, expires_at, attempts FROM otp_codes WHERE phone = ?')
          .get(customerPhone) as { code_hash: string; expires_at: number; attempts: number } | undefined;

        if (!otpRow || Date.now() > otpRow.expires_at) {
          throw new HttpError(400, 'OTP_EXPIRED', 'کد تایید منقضی شده یا درخواست نشده است.');
        }
        if (otpRow.attempts >= 5) {
          throw new HttpError(429, 'OTP_LOCKED', 'تعداد تلاش‌های اشتباه زیاد است. دوباره کد تایید بگیرید.');
        }
        const check = verifySecret(otpCode, otpRow.code_hash);
        if (!check.valid) {
          db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?').run(customerPhone);
          throw new HttpError(400, 'OTP_INVALID', 'کد تایید واردشده نادرست است.');
        }
      }

      const dealer = db
        .prepare(
          `SELECT d.id, d.name, d.address, d.phone, d.lat, d.lng,
                  d.supports_onsite_install, d.supports_scrap_exchange,
                  c.name_fa AS city_name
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
          supports_onsite_install: number;
          supports_scrap_exchange: number;
          city_name: string;
        } | undefined;

      if (!dealer) {
        throw new HttpError(404, 'DEALER_NOT_FOUND', 'نمایندگی انتخاب‌شده یافت نشد.');
      }

      if (fulfillmentType === 'onsite_install') {
        if (!dealer.supports_onsite_install) {
          throw new HttpError(
            400,
            'ONSITE_NOT_SUPPORTED',
            'نمایندگی انتخاب‌شده سرویس نصب سیار ندارد. لطفاً تحویل حضوری را انتخاب کنید.',
          );
        }
        if (userLat !== null && userLng !== null) {
          const maxRadiusKm = getSiteSetting<number>('max_onsite_radius_km', MAX_ONSITE_RADIUS_KM);
          const distKm = calculateDistanceKm(userLat, userLng, dealer.lat, dealer.lng);
          if (distKm > maxRadiusKm) {
            throw new HttpError(
              400,
              'OUT_OF_ONSITE_RADIUS',
              `فاصله موقعیت شما تا ${dealer.name} (${Math.round(distKm)} کیلومتر) خارج از محدوده پوشش نصب سیار است. لطفاً تحویل حضوری یا شعبه نزدیک‌تر را انتخاب کنید.`,
            );
          }
        }
      }

      if (hasScrapExchange && !dealer.supports_scrap_exchange) {
        throw new HttpError(
          400,
          'SCRAP_NOT_SUPPORTED',
          'نمایندگی انتخاب‌شده امکان تحویل باتری فرسوده (داغی) ندارد.',
        );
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

      for (const [productId, qty] of mergedItemsMap.entries()) {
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

      const configuredDeliveryFee = getSiteSetting<number>('delivery_fee_toman', 150000);
      const deliveryFee = fulfillmentType === 'onsite_install' ? configuredDeliveryFee : 0;
      const totalAmount = Math.max(0, subtotal - scrapDiscount) + deliveryFee;
      const nowIso = new Date().toISOString();
      const rand = crypto.randomInt(100000, 999999);
      const orderNumber = `AZR-${rand}`;
      const warrantyCode = `AZW-1405-${crypto.randomInt(2000, 9999)}${String(rand).slice(-2)}`;
      // Never mark unverified online payments as PAID without a real payment gateway callback
      const status = paymentMethod === 'online' ? 'PENDING_PAYMENT' : 'ASSIGNED_TO_DEALER';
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

      // Issue digital warranty certificates for EVERY battery unit in the order
      const insertWarranty = db.prepare(
        `INSERT INTO warranties (
           warranty_code, serial_number, product_id, product_name, amperage,
           dealer_id, dealer_name, customer_name, customer_phone, vehicle_info,
           activated_at, expires_at, order_number, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      );
      let unitSeq = 0;
      for (const item of validatedItems) {
        for (let u = 0; u < item.quantity; u += 1) {
          const itemWarrantyCode =
            unitSeq === 0
              ? warrantyCode
              : `AZW-1405-${crypto.randomInt(2000, 9999)}${String(rand).slice(-2)}-${unitSeq + 1}`;
          const serialNumber = `${item.brand.slice(0, 2).toUpperCase()}${item.amperage}-${rand}-${unitSeq + 1}`;
          const expiresAt = new Date();
          expiresAt.setMonth(expiresAt.getMonth() + item.warrantyMonths);
          insertWarranty.run(
            itemWarrantyCode,
            serialNumber,
            item.productId,
            item.productName,
            item.amperage,
            dealer.id,
            dealer.name,
            customerName,
            customerPhone,
            'ثبت‌شده هم‌زمان با سفارش آنلاین',
            nowIso,
            expiresAt.toISOString(),
            orderNumber,
          );
          unitSeq += 1;
        }
      }

      // Clear used OTP inside the same transaction
      db.prepare('DELETE FROM otp_codes WHERE phone = ?').run(customerPhone);

      const createdRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as Record<string, unknown>;
      return getOrderDto(createdRow);
    });

    ok(res, { order: orderDto }, 201);
    return;
  }

  // 11. Track Order (rate-limited; masks PII unless verified with phone or authorized dealer token)
  const orderMatch = pathname.match(/^\/api\/v1\/orders\/([^/]+)$/);
  if (method === 'GET' && orderMatch) {
    if (!checkRateLimit(`order-get:${getClientKey(req)}`, 20, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌های پیگیری سفارش بیش از حد مجاز است.');
      return;
    }
    const orderNumber = safeDecodeParam(orderMatch[1]).trim().toUpperCase();
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?')
      .get(orderNumber) as Record<string, unknown> | undefined;

    if (!row) {
      fail(res, 404, 'ORDER_NOT_FOUND', 'سفارشی با این کد پیگیری یافت نشد.');
      return;
    }

    const dto = getOrderDto(row);
    const dealerAuth = verifyDealerToken(req.headers.authorization, isTokenRevoked);
    const isAuthorizedDealer = dealerAuth !== null && dealerAuth.dealerId === dto.dealerId;
    const providedPhone = url.searchParams.get('phone');
    const isPhoneVerified =
      Boolean(providedPhone) && normalizePhone(providedPhone!) === dto.customerPhone;

    if (isAuthorizedDealer || isPhoneVerified) {
      ok(res, { order: { ...dto, isVerified: true } });
      return;
    }

    ok(res, {
      order: {
        ...dto,
        customerName: maskName(dto.customerName),
        customerPhone: maskPhone(dto.customerPhone),
        deliveryAddress: maskAddress(dto.deliveryAddress),
        notes: '',
        isVerified: false,
      },
    });
    return;
  }

  // 12. Warranty Check (rate-limited; masks customer PII for public queries)
  if (method === 'GET' && pathname === '/api/v1/warranty/check') {
    if (!checkRateLimit(`warranty-get:${getClientKey(req)}`, 20, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌های استعلام گارانتی بیش از حد مجاز است.');
      return;
    }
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
        customerName: maskName(String(row.customer_name)),
        vehicleInfo: String(row.vehicle_info),
        activatedAt: String(row.activated_at),
        expiresAt: String(row.expires_at),
        orderNumber: null,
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
    let resolvedDealerId: string | null = null;
    if (dealerId) {
      const dealer = db
        .prepare('SELECT id, name FROM dealers WHERE id = ? AND is_active = 1')
        .get(dealerId) as { id: string; name: string } | undefined;
      if (!dealer) {
        fail(res, 400, 'DEALER_NOT_FOUND', 'نمایندگی انتخاب‌شده معتبر یا فعال نیست.');
        return;
      }
      dealerName = dealer.name;
      resolvedDealerId = dealer.id;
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
      resolvedDealerId,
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
    const clientKey = getClientKey(req);
    if (!checkRateLimit(`dealer-login:ip:${clientKey}`, 10, 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً یک دقیقه صبر کنید.');
      return;
    }
    const body = await readJsonBody<{ code?: string; pin?: string }>(req);
    const code = String(body.code ?? '').trim().toUpperCase();
    const pin = String(body.pin ?? '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .trim();

    if (code && !checkRateLimit(`dealer-login:code:${code}`, 8, 5 * 60_000)) {
      fail(res, 429, 'RATE_LIMITED', 'به دلیل تلاش‌های ناموفق متعدد، ورود این شعبه موقتاً محدود شده است.');
      return;
    }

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

    const secretCheck = dealer ? verifySecret(pin, dealer.pin_hash) : { valid: false, needsUpgrade: false };
    if (!dealer || !secretCheck.valid) {
      fail(res, 401, 'INVALID_CREDENTIALS', 'کد نمایندگی یا رمز عبور اشتباه است.');
      return;
    }

    // Transparently upgrade legacy SHA-256 PIN hashes to salted scrypt on successful login
    if (secretCheck.needsUpgrade) {
      db.prepare('UPDATE dealers SET pin_hash = ? WHERE id = ?').run(hashSecret(pin), dealer.id);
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

  if (method === 'POST' && pathname === '/api/v1/dealer/logout') {
    const auth = verifyDealerToken(req.headers.authorization, isTokenRevoked);
    if (auth?.jti) {
      db.prepare(
        'INSERT OR REPLACE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)',
      ).run(auth.jti, auth.exp);
      db.prepare('DELETE FROM revoked_tokens WHERE expires_at <= ?').run(Date.now());
    }
    ok(res, { loggedOut: true });
    return;
  }

  if (method === 'GET' && pathname === '/api/v1/dealer/dashboard') {
    const auth = verifyDealerToken(req.headers.authorization, isTokenRevoked);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }

    const dealer = db
      .prepare(
        `SELECT d.id, d.code, d.name, d.address, d.phone, c.name_fa AS cityName
         FROM dealers d
         JOIN cities c ON c.id = d.city_id
         WHERE d.id = ? AND d.is_active = 1`,
      )
      .get(auth.dealerId);

    if (!dealer) {
      fail(res, 401, 'UNAUTHORIZED', 'حساب نمایندگی غیرفعال است.');
      return;
    }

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
    const auth = verifyDealerToken(req.headers.authorization, isTokenRevoked);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }
    const productId = safeDecodeParam(invPatchMatch[1]);
    const body = await readJsonBody<{ stockQty?: number }>(req);
    const stockQty = Math.floor(Number(body.stockQty));
    if (!Number.isFinite(stockQty) || stockQty < 0 || stockQty > 500) {
      fail(res, 400, 'INVALID_STOCK', 'مقدار موجودی باید عددی بین ۰ تا ۵۰۰ باشد.');
      return;
    }

    const updated = db
      .prepare(
        `UPDATE dealer_inventory SET stock_qty = ?, updated_at = ?
         WHERE dealer_id = ? AND product_id = ?
           AND EXISTS (SELECT 1 FROM dealers WHERE id = ? AND is_active = 1)`,
      )
      .run(stockQty, new Date().toISOString(), auth.dealerId, productId, auth.dealerId);

    if (updated.changes === 0) {
      fail(res, 404, 'INVENTORY_NOT_FOUND', 'رکورد موجودی برای این نمایندگی یافت نشد.');
      return;
    }

    ok(res, { productId, stockQty });
    return;
  }

  const statusPatchMatch = pathname.match(/^\/api\/v1\/dealer\/orders\/([^/]+)\/status$/);
  if (method === 'PATCH' && statusPatchMatch) {
    const auth = verifyDealerToken(req.headers.authorization, isTokenRevoked);
    if (!auth) {
      fail(res, 401, 'UNAUTHORIZED', 'ابتدا وارد پنل نمایندگی شوید.');
      return;
    }
    const orderNumber = safeDecodeParam(statusPatchMatch[1]).toUpperCase();
    const body = await readJsonBody<{ status?: string }>(req);
    const nextStatus = String(body.status ?? '').trim().toUpperCase();
    if (!VALID_DEALER_TRANSITIONS.has(nextStatus)) {
      fail(res, 400, 'INVALID_STATUS', 'وضعیت انتخاب‌شده معتبر نیست.');
      return;
    }

    const existing = db
      .prepare('SELECT id, dealer_id, status FROM orders WHERE UPPER(order_number) = ?')
      .get(orderNumber) as { id: number; dealer_id: string; status: string } | undefined;

    if (!existing) {
      fail(res, 404, 'ORDER_NOT_FOUND', 'سفارش یافت نشد.');
      return;
    }
    if (existing.dealer_id !== auth.dealerId) {
      fail(res, 403, 'FORBIDDEN', 'این سفارش متعلق به نمایندگی شما نیست.');
      return;
    }
    if (existing.status !== nextStatus) {
      const allowed = ORDER_ALLOWED_NEXT[existing.status];
      if (!allowed || !allowed.has(nextStatus)) {
        fail(
          res,
          409,
          'INVALID_TRANSITION',
          'امکان تغییر وضعیت سفارش به مرحله قبلی یا تغییر سفارش تکمیل‌شده وجود ندارد.',
        );
        return;
      }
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

  // 16. Official News & Articles (SQL WHERE + LIMIT/OFFSET + optional kind guard)
  if (method === 'GET' && pathname === '/api/v1/content') {
    const kindParam = (url.searchParams.get('kind') || 'all').trim().toLowerCase();
    const search = normalizeFa(url.searchParams.get('search') || '');
    const limit = Math.max(1, Math.min(100, Math.floor(parseNumber(url.searchParams.get('limit'), 12))));
    const offset = Math.max(0, Math.floor(parseNumber(url.searchParams.get('offset'), 0)));

    const whereClauses: string[] = [];
    const params: Array<string | number> = [];

    if (kindParam === 'news' || kindParam === 'article') {
      whereClauses.push('kind = ?');
      params.push(kindParam);
    }
    if (search) {
      const likePattern = `%${search}%`;
      whereClauses.push(
        "(LOWER(REPLACE(REPLACE(REPLACE(title, 'ي', 'ی'), 'ى', 'ی'), 'ك', 'ک')) LIKE ? OR LOWER(REPLACE(REPLACE(REPLACE(excerpt, 'ي', 'ی'), 'ى', 'ی'), 'ك', 'ک')) LIKE ?)",
      );
      params.push(likePattern, likePattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const totalRow = db
      .prepare(`SELECT COUNT(*) AS total FROM content_posts ${whereSql}`)
      .get(...params) as { total: number };

    const items = db
      .prepare(
        `SELECT id, slug, kind, title, excerpt, published_date AS publishedDate,
                image_url AS imageUrl, source_url AS sourceUrl
         FROM content_posts
         ${whereSql}
         ORDER BY published_date DESC, id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    ok(res, {
      total: Number(totalRow.total),
      kind: kindParam,
      items,
    });
    return;
  }

  const contentDetailMatch = pathname.match(/^\/api\/v1\/content\/([^/]+)$/);
  if (method === 'GET' && contentDetailMatch) {
    const slug = safeDecodeParam(contentDetailMatch[1]).trim();
    const expectedKind = (url.searchParams.get('kind') || '').trim().toLowerCase();
    const post = db
      .prepare(
        `SELECT id, slug, kind, title, excerpt, body_text AS bodyText,
                published_date AS publishedDate, image_url AS imageUrl, source_url AS sourceUrl
         FROM content_posts WHERE slug = ?`,
      )
      .get(slug) as {
        id: number;
        slug: string;
        kind: string;
        title: string;
        excerpt: string;
        bodyText: string;
        publishedDate: string;
        imageUrl: string | null;
        sourceUrl: string | null;
      } | undefined;

    if (!post || ((expectedKind === 'news' || expectedKind === 'article') && post.kind !== expectedKind)) {
      fail(res, 404, 'CONTENT_NOT_FOUND', 'مطلب یا خبر درخواستی یافت نشد.');
      return;
    }

    const related = db
      .prepare(
        `SELECT id, slug, kind, title, excerpt, published_date AS publishedDate,
                image_url AS imageUrl, source_url AS sourceUrl
         FROM content_posts
         WHERE kind = ? AND id != ?
         ORDER BY published_date DESC, id ASC
         LIMIT 3`,
      )
      .all(post.kind, post.id);

    ok(res, { post, related });
    return;
  }

  fail(res, 404, 'ENDPOINT_NOT_FOUND', 'آدرس API درخواستی وجود ندارد.');
}

export async function handleNodeRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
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
}

if (!process.env.VERCEL) {
  const server = http.createServer(handleNodeRequest);
  server.listen(PORT, HOST, () => {
    console.log(`Azar Battery API running on http://${HOST}:${PORT} (DB: ${getDbPath()}, env: ${process.env.NODE_ENV || 'unset'})`);
  });
}
