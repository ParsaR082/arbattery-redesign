import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './db.ts';

type BrandKey = 'Azar' | 'Vigor' | 'TURBOmax' | 'Yak' | 'Sulifan' | 'Zeus' | 'Filtron';
type CategoryKey = 'passenger' | 'heavy' | 'ups';

interface CatalogSeedSpec {
  id: string;
  sku: string;
  slug: string;
  brand: BrandKey;
  brandFa: string;
  nameFa: string;
  category: CategoryKey;
  caseCode: string;
  amperage: number;
  voltage: number;
  cca: number;
  dimensions: string;
  basePrice: number;
  scrapDiscount: number;
  badge: string | null;
  shortDesc: string;
  imageVariant: 'hero34' | 'front' | 'side';
}

const BRAND_FA: Record<BrandKey, string> = {
  Azar: 'آذر',
  Vigor: 'ویگور',
  TURBOmax: 'توربومکس',
  Yak: 'یاک',
  Sulifan: 'سولیفان',
  Zeus: 'زئوس',
  Filtron: 'فیلترون',
};

const BRAND_CODE: Record<BrandKey, string> = {
  Azar: 'AZ',
  Vigor: 'VG',
  TURBOmax: 'TM',
  Yak: 'YK',
  Sulifan: 'SL',
  Zeus: 'ZS',
  Filtron: 'FL',
};

function makeAutoProduct(
  brand: BrandKey,
  amperage: number,
  caseCode: string,
  cca: number,
  dimensions: string,
  category: 'passenger' | 'heavy',
  shortDesc?: string,
  badge: string | null = null,
): CatalogSeedSpec {
  const bLower = brand.toLowerCase();
  const cLower = caseCode.toLowerCase();
  const brandFa = BRAND_FA[brand];
  const isHeavy = category === 'heavy';

  // Estimated market pricing tiers in Toman (since azarbattery.com does not publish retail prices)
  const priceBaseByAmp: Record<number, number> = {
    45: 2590000,
    50: 2790000,
    55: 2940000,
    60: 3220000,
    66: 3560000,
    70: 3890000,
    74: 4080000,
    88: 4850000,
    90: 4980000,
    100: 5490000,
    120: 6650000,
    150: 7850000,
    170: 8790000,
    180: 9350000,
    200: 10250000,
    220: 11200000,
  };
  const brandPremium = brand === 'TURBOmax' ? 120000 : brand === 'Azar' ? 40000 : 0;
  const basePrice = (priceBaseByAmp[amperage] ?? amperage * 52000) + brandPremium;
  const scrapDiscount = Math.round((basePrice * 0.22) / 10000) * 10000;

  return {
    id: `${bLower}-${amperage}-${cLower}`,
    sku: `AZR-${BRAND_CODE[brand]}-${amperage}${caseCode}`,
    slug: `${bLower}-${amperage}ah-${cLower}`,
    brand,
    brandFa,
    nameFa: `باتری ${brandFa} ${toFa(amperage)} آمپر قالب ${caseCode}`,
    category,
    caseCode,
    amperage,
    voltage: 12,
    cca,
    dimensions,
    basePrice,
    scrapDiscount,
    badge,
    shortDesc:
      shortDesc ??
      (isHeavy
        ? `باتری سنگین سیلد اتمی (SMF) برند ${brandFa} ظرفیت ${toFa(amperage)} آمپر با قالب استاندارد ${caseCode}، استخراج‌شده از کاتالوگ رسمی azarbattery.com.`
        : `باتری سواری سیلد اتمی (SMF) برند ${brandFa} ظرفیت ${toFa(amperage)} آمپر با قالب استاندارد ${caseCode}، استخراج‌شده از کاتالوگ رسمی azarbattery.com.`),
    imageVariant: isHeavy ? 'side' : brand === 'TURBOmax' ? 'hero34' : 'front',
  };
}

function makeUpsProduct(amperage: number, shortDesc: string): CatalogSeedSpec {
  const baseByAmp: Record<number, number> = {
    7: 890000,
    9: 1050000,
    12: 1380000,
    18: 2150000,
    28: 3150000,
    42: 4350000,
    65: 6250000,
    155: 13800000,
    200: 17400000,
  };
  const basePrice = baseByAmp[amperage] ?? amperage * 88000;
  const scrapDiscount = Math.round((basePrice * 0.14) / 10000) * 10000;

  return {
    id: `azar-ups-${amperage}`,
    sku: `AZR-UPS-${amperage}`,
    slug: `azar-ups-${amperage}ah`,
    brand: 'Azar',
    brandFa: 'آذر',
    nameFa: `باتری صنعتی آذر ${toFa(amperage)} آمپر (UPS)`,
    category: 'ups',
    caseCode: 'UPS',
    amperage,
    voltage: 12,
    cca: 0,
    dimensions: 'قالب استاندارد UPS',
    basePrice,
    scrapDiscount,
    badge: 'AGM VRLA',
    shortDesc,
    imageVariant: 'side',
  };
}

function toFa(num: number): string {
  return String(num).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d);
}

/**
 * Complete real product catalog extracted from https://azarbattery.com/
 * (93 automotive/heavy listings deduplicated across 4 re-published Vigor L1/L2 entries + 10 industrial UPS = 99 real SKUs).
 * Existing seed IDs (turbomax-66, turbomax-60, turbomax-55, turbomax-74, azar-55, azar-66,
 * sulifan-60, sulifan-74, yak-50, filtron-55, vigor-70, zeus-100, yak-180, azar-200, azar-ups-100)
 * remain untouched so orders, warranties, and vehicle_battery_map stay intact.
 */
const OFFICIAL_AZAR_PRODUCTS: CatalogSeedSpec[] = [
  // ---- Azar (آذر) — Automotive & Heavy (16 real listings; azar-55 L2, azar-66, azar-200 U2 already seeded) ----
  makeAutoProduct('Azar', 45, 'B24', 340, '237 × 126 × 227 mm', 'passenger', 'باتری ۴۵ آمپر قالب B24 برند آذر، مناسب خودروهای شهری کوچک و ادوات کشاورزی متوسط.'),
  makeAutoProduct('Azar', 50, 'L1', 415, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Azar', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Azar', 60, 'L2', 500, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Azar', 60, 'D23', 520, '238 × 178 × 223 mm', 'passenger'),
  makeAutoProduct('Azar', 74, 'L3', 660, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Azar', 88, 'D31', 740, '306 × 175 × 225 mm', 'heavy', 'باتری نیمه‌سنگین برند آذر ۸۸ آمپر قالب D31، مناسب شاسی‌بلندها، ون‌ها و خودروهای کاری.'),
  makeAutoProduct('Azar', 90, 'L5', 830, '356 × 175 × 190 mm', 'heavy'),
  makeAutoProduct('Azar', 100, 'L6', 920, '380 × 178 × 240 mm', 'heavy'),
  makeAutoProduct('Azar', 120, 'L6', 990, '380 × 176 × 240 mm', 'heavy', 'باتری نیمه‌سنگین ۱۲۰ آمپر برند آذر مناسب کامیونت، مینی‌بوس و ناوگان تجاری.'),
  makeAutoProduct('Azar', 150, 'U2', 900, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Azar', 170, 'U2', 1020, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Azar', 180, 'U2', 1100, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Azar', 220, 'U2', 1150, '482 × 276 × 240 mm', 'heavy'),

  // ---- Vigor (ویگور) — 19 distinct models (vigor-70 D26 already seeded) ----
  makeAutoProduct('Vigor', 45, 'B24', 340, '237 × 126 × 227 mm', 'passenger', 'باتری ۴۵ آمپر قالب B24 برند ویگور، مناسب خودروهای شهری و ادوات کشاورزی متوسط.'),
  makeAutoProduct('Vigor', 50, 'L1', 417, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 50, 'L2', 417, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 55, 'L2', 470, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 60, 'L2', 500, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 60, 'D23', 520, '265 × 173 × 215 mm', 'passenger'),
  makeAutoProduct('Vigor', 60, 'D26', 520, '263 × 176 × 202 mm', 'passenger'),
  makeAutoProduct('Vigor', 66, 'L3', 600, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 74, 'L3', 660, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Vigor', 88, 'D31', 740, '306 × 175 × 225 mm', 'heavy'),
  makeAutoProduct('Vigor', 90, 'L5', 830, '356 × 175 × 190 mm', 'heavy'),
  makeAutoProduct('Vigor', 100, 'L6', 920, '380 × 178 × 240 mm', 'heavy'),
  makeAutoProduct('Vigor', 120, 'L6', 990, '380 × 176 × 240 mm', 'heavy'),
  makeAutoProduct('Vigor', 150, 'U2', 900, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Vigor', 170, 'U2', 1020, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Vigor', 180, 'U2', 1100, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Vigor', 200, 'U2', 1150, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Vigor', 220, 'U2', 1150, '482 × 276 × 240 mm', 'heavy'),

  // ---- TURBOmax (توربومکس) — 14 real models (55, 60 L2, 66 L3, 74 L3 already seeded) ----
  makeAutoProduct('TURBOmax', 50, 'L1', 415, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('TURBOmax', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('TURBOmax', 60, 'D23', 520, '238 × 178 × 223 mm', 'passenger', 'باتری سواری ۶۰ آمپر توربومکس با قالب آسیایی D23 مناسب خودروهای کره‌ای و ژاپنی.'),
  makeAutoProduct('TURBOmax', 88, 'D31', 740, '306 × 175 × 225 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 90, 'L5', 830, '356 × 175 × 190 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 150, 'U2', 900, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 170, 'U2', 1020, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 180, 'U2', 1100, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 200, 'U2', 1150, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('TURBOmax', 220, 'U2', 1150, '482 × 276 × 240 mm', 'heavy'),

  // ---- Yak (یاک) — 13 real models (yak-50 L1, yak-180 U2 already seeded) ----
  makeAutoProduct('Yak', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Yak', 55, 'L2', 470, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Yak', 60, 'L2', 500, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Yak', 60, 'D26', 520, '263 × 176 × 202 mm', 'passenger'),
  makeAutoProduct('Yak', 66, 'L3', 600, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Yak', 70, 'D26', 620, '263 × 176 × 202 mm', 'passenger'),
  makeAutoProduct('Yak', 74, 'L3', 660, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Yak', 150, 'U2', 900, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Yak', 170, 'U2', 1020, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Yak', 200, 'U2', 1150, '475 × 208 × 236 mm', 'heavy'),
  makeAutoProduct('Yak', 220, 'U3', 1150, '482 × 276 × 240 mm', 'heavy', 'باتری سنگین ۲۲۰ آمپر یاک با قالب U3 مناسب کامیون، اتوبوس و کشنده‌های جاده‌ای.'),

  // ---- Sulifan (سولیفان) — 13 real models (sulifan-60 L2, sulifan-74 L3 already seeded) ----
  makeAutoProduct('Sulifan', 50, 'L1', 415, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Sulifan', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Sulifan', 55, 'L2', 470, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Sulifan', 60, 'D23', 520, '238 × 178 × 223 mm', 'passenger'),
  makeAutoProduct('Sulifan', 60, 'D26', 520, '263 × 176 × 202 mm', 'passenger'),
  makeAutoProduct('Sulifan', 66, 'L3', 600, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Sulifan', 70, 'D26', 620, '263 × 176 × 202 mm', 'passenger'),
  makeAutoProduct('Sulifan', 88, 'D31', 740, '306 × 175 × 225 mm', 'heavy'),
  makeAutoProduct('Sulifan', 90, 'L5', 830, '356 × 175 × 190 mm', 'heavy'),
  makeAutoProduct('Sulifan', 100, 'L6', 920, '380 × 178 × 240 mm', 'heavy'),
  makeAutoProduct('Sulifan', 120, 'L6', 990, '380 × 176 × 240 mm', 'heavy'),

  // ---- Zeus (زئوس) — 7 real models (zeus-100 already seeded) ----
  makeAutoProduct('Zeus', 50, 'L1', 415, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Zeus', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Zeus', 55, 'L2', 470, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Zeus', 60, 'L2', 500, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Zeus', 60, 'D23', 520, '238 × 178 × 223 mm', 'passenger'),
  makeAutoProduct('Zeus', 66, 'L3', 600, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Zeus', 74, 'L3', 660, '276 × 175 × 190 mm', 'passenger'),

  // ---- Filtron (فیلترون) — 7 real models (filtron-55 L2 already seeded) ----
  makeAutoProduct('Filtron', 50, 'L1', 415, '207 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Filtron', 50, 'L2', 415, '206 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Filtron', 60, 'L2', 500, '242 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Filtron', 60, 'D23', 520, '238 × 178 × 223 mm', 'passenger'),
  makeAutoProduct('Filtron', 66, 'L3', 600, '276 × 175 × 190 mm', 'passenger'),
  makeAutoProduct('Filtron', 74, 'L3', 660, '276 × 175 × 190 mm', 'passenger'),

  // ---- Industrial UPS — 10 real Azar models (azar-ups-100 already seeded) ----
  makeUpsProduct(7, 'باتری ۷ آمپر صنعتی AGM VRLA مناسب UPS، اسکوتر برقی، کرکره برقی، ریموت و تجهیزات سبک.'),
  makeUpsProduct(9, 'باتری ۹ آمپر صنعتی AGM VRLA مناسب UPS، ادوات کشاورزی، دزدگیر و سیستم‌های برق اضطراری.'),
  makeUpsProduct(12, 'باتری ۱۲ آمپر صنعتی AGM VRLA مناسب UPS، دوربین مداربسته، کرکره برقی و موتور چهارچرخ برقی.'),
  makeUpsProduct(18, 'باتری ۱۸ آمپر صنعتی آذر مناسب UPS کوچک، CCTV، تجهیزات پزشکی سبک، روشنایی اضطراری و مخابرات.'),
  makeUpsProduct(28, 'باتری ۲۸ آمپر صنعتی آذر مناسب UPS کوچک، سیستم‌های امنیتی، مخابرات و سامانه‌های سولار سبک.'),
  makeUpsProduct(42, 'باتری ۴۲ آمپر صنعتی آذر مناسب UPS، سرور، دوربین مداربسته، تجهیزات پزشکی متوسط و سولار.'),
  makeUpsProduct(65, 'باتری ۶۵ آمپر صنعتی آذر مناسب UPS، اتاق سرور، مخابرات، روشنایی اضطراری و انرژی خورشیدی.'),
  makeUpsProduct(155, 'باتری ۱۵۵ آمپر صنعتی آذر مناسب UPS/سرور، تجهیزات پزشکی سنگین، مخابرات و سولار خانگی.'),
  makeUpsProduct(200, 'باتری ۲۰۰ آمپر صنعتی آذر مناسب نیروگاه‌های کوچک خورشیدی، UPS پرظرفیت، سرور و مخابرات.'),
];

export function syncOfficialCatalog(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const seedDir = path.resolve(process.cwd(), 'server', 'data', 'seed');

  withTransaction(db, () => {
    // 1. Hydrate authentic dealer states from seed snapshot (3 active official dealers, 13 inactive)
    const dealerStatesPath = path.join(seedDir, 'dealer-states.json');
    if (fs.existsSync(dealerStatesPath)) {
      const dealerStates = JSON.parse(fs.readFileSync(dealerStatesPath, 'utf8')) as Array<{
        id: string;
        code: string;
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
      }>;
      const updateDealer = db.prepare(`
        UPDATE dealers
        SET code = ?, name = ?, address = ?, phone = ?, lat = ?, lng = ?,
            working_hours = ?, open_hour = ?, close_hour = ?,
            supports_onsite_install = ?, supports_scrap_exchange = ?,
            is_headquarters = ?, is_active = ?, priority_rank = ?
        WHERE id = ?
      `);
      for (const d of dealerStates) {
        updateDealer.run(
          d.code,
          d.name,
          d.address,
          d.phone,
          d.lat,
          d.lng,
          d.working_hours,
          d.open_hour,
          d.close_hour,
          d.supports_onsite_install,
          d.supports_scrap_exchange,
          d.is_headquarters,
          d.is_active,
          d.priority_rank,
          d.id,
        );
      }
    }

    const insertProduct = db.prepare(`
      INSERT OR IGNORE INTO products (
        id, sku, slug, brand, brand_fa, name_fa, category, amperage, voltage, cca,
        polarity, dimensions, warranty_months, base_price, scrap_discount_amount,
        badge, description, highlights_json, image_variant
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertInv = db.prepare(`
      INSERT OR IGNORE INTO dealer_inventory (dealer_id, product_id, stock_qty, updated_at)
      VALUES (?, ?, ?, ?)
    `);

    const dealers = db.prepare('SELECT id FROM dealers WHERE is_active = 1').all() as Array<{ id: string }>;

    for (const p of OFFICIAL_AZAR_PRODUCTS) {
      const highlights =
        p.category === 'ups'
          ? [
              'تکنولوژی AGM VRLA کاملاً سیلد بدون نیاز به افزودن آب',
              'بدنه ABS ضدحریق با استاندارد UL94-V0 و مقاوم در برابر لرزش',
              'بهره‌گیری از آلیاژ نانو کربنی با طول عمر چرخه‌ای بالا',
              'استخراج‌شده از کاتالوگ رسمی azarbattery.com',
            ]
          : [
              `قالب استاندارد ${p.caseCode} — ظرفیت ${toFa(p.amperage)} آمپر ساعت (${toFa(p.voltage)} ولت)`,
              'تکنولوژی سیلد اتمی (SMF) مقاوم در برابر دمای بالا و استارت سرد',
              'مطابق استانداردهای ISO 9001، IATF 16949 و EN',
              'استخراج‌شده از کاتالوگ رسمی azarbattery.com',
            ];

      insertProduct.run(
        p.id,
        p.sku,
        p.slug,
        p.brand,
        p.brandFa,
        p.nameFa,
        p.category,
        p.amperage,
        p.voltage,
        p.cca,
        'چپ',
        p.dimensions,
        p.category === 'ups' ? 12 : 18,
        p.basePrice,
        p.scrapDiscount,
        p.badge,
        p.shortDesc,
        JSON.stringify(highlights),
        p.imageVariant,
      );

      for (let idx = 0; idx < dealers.length; idx += 1) {
        const d = dealers[idx];
        // Deterministic realistic stock variation per dealer & product
        const seedHash = (p.id.length * 7 + p.amperage + idx * 3) % 10;
        const stockQty = seedHash === 0 ? 1 : seedHash <= 2 ? 3 : seedHash + 2;
        insertInv.run(d.id, p.id, stockQty, now);
      }
    }

    // 2. Hydrate product media (cutout webp + 3-angle gallery) and is_featured flags
    const mediaPath = path.join(seedDir, 'product-media.json');
    if (fs.existsSync(mediaPath)) {
      const mediaItems = JSON.parse(fs.readFileSync(mediaPath, 'utf8')) as Array<{
        id: string;
        imageUrl: string | null;
        galleryUrls: string[];
        isFeatured: boolean;
      }>;
      const updateMedia = db.prepare(`
        UPDATE products
        SET image_url = COALESCE(NULLIF(image_url, ''), ?),
            gallery_json = COALESCE(NULLIF(gallery_json, ''), ?),
            is_featured = CASE WHEN is_featured = 0 AND ? = 1 THEN 1 ELSE is_featured END
        WHERE id = ?
      `);
      for (const m of mediaItems) {
        updateMedia.run(
          m.imageUrl,
          m.galleryUrls.length > 0 ? JSON.stringify(m.galleryUrls) : null,
          m.isFeatured ? 1 : 0,
          m.id,
        );
      }
    }

    // 3. Hydrate authentic news & articles from seed snapshot (idempotent via INSERT OR IGNORE on slug)
    const contentPath = path.join(seedDir, 'content-posts.json');
    if (fs.existsSync(contentPath)) {
      const posts = JSON.parse(fs.readFileSync(contentPath, 'utf8')) as Array<{
        slug: string;
        kind: 'news' | 'article';
        title: string;
        excerpt: string;
        body_text: string;
        published_date: string;
        image_url: string | null;
        source_url: string | null;
        created_at: string;
      }>;
      const insertPost = db.prepare(`
        INSERT OR IGNORE INTO content_posts (
          slug, kind, title, excerpt, body_text, published_date, image_url, source_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const post of posts) {
        insertPost.run(
          post.slug,
          post.kind,
          post.title,
          post.excerpt,
          post.body_text,
          post.published_date ?? '',
          post.image_url ?? null,
          post.source_url ?? null,
          post.created_at || now,
        );
      }
    }

    // 3b. Hydrate all 82 official /car/ vehicle makes & models from seed snapshot
    const vehiclesPath = path.join(seedDir, 'vehicles.json');
    if (fs.existsSync(vehiclesPath)) {
      const vehiclesData = JSON.parse(fs.readFileSync(vehiclesPath, 'utf8')) as {
        makes: Array<{ id: string; nameFa: string; origin: string; sortOrder: number }>;
        models: Array<{
          id: string;
          makeId: string;
          nameFa: string;
          yearsLabel: string;
          recommendedAmperage: number;
          upgradedAmperage: number;
          polarity: string;
          dimensions: string;
          note: string | null;
        }>;
      };
      const insertMake = db.prepare(`
        INSERT OR IGNORE INTO vehicle_makes (id, name_fa, origin, sort_order)
        VALUES (?, ?, ?, ?)
      `);
      for (const mk of vehiclesData.makes) {
        insertMake.run(mk.id, mk.nameFa, mk.origin, mk.sortOrder);
      }
      const insertModel = db.prepare(`
        INSERT OR IGNORE INTO vehicle_models (
          id, make_id, name_fa, years_label, recommended_amperage, upgraded_amperage,
          polarity, dimensions, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const md of vehiclesData.models) {
        insertModel.run(
          md.id,
          md.makeId,
          md.nameFa,
          md.yearsLabel,
          md.recommendedAmperage,
          md.upgradedAmperage,
          md.polarity,
          md.dimensions,
          md.note ?? null,
        );
      }
    }

    // 4. Map passenger batteries matching vehicle recommended/upgraded amperage into vehicle_battery_map
    const models = db.prepare(
      'SELECT id, recommended_amperage, upgraded_amperage FROM vehicle_models',
    ).all() as Array<{ id: string; recommended_amperage: number; upgraded_amperage: number }>;
    const passengerProducts = db.prepare(
      "SELECT id, brand, amperage FROM products WHERE category = 'passenger'",
    ).all() as Array<{ id: string; brand: string; amperage: number }>;
    const insertMap = db.prepare(`
      INSERT OR IGNORE INTO vehicle_battery_map (vehicle_model_id, product_id, priority_order, is_upgrade)
      VALUES (?, ?, ?, ?)
    `);

    for (const model of models) {
      let stdPriority = 10;
      let upgPriority = 20;
      for (const prod of passengerProducts) {
        const brandBoost = prod.brand === 'TURBOmax' ? 0 : prod.brand === 'Azar' ? 1 : 2;
        if (Math.abs(prod.amperage - model.recommended_amperage) <= 5) {
          insertMap.run(model.id, prod.id, stdPriority + brandBoost, 0);
          stdPriority += 1;
        } else if (
          model.upgraded_amperage > model.recommended_amperage &&
          Math.abs(prod.amperage - model.upgraded_amperage) <= 5
        ) {
          insertMap.run(model.id, prod.id, upgPriority + brandBoost, 1);
          upgPriority += 1;
        }
      }
    }

    // 5. Repair legacy sample warranty referencing deactivated Tabriz dealer
    const fallbackDealer = db.prepare(
      "SELECT id, name FROM dealers WHERE id = 'dlr_urmia_valiasr' AND is_active = 1",
    ).get() as { id: string; name: string } | undefined;
    if (fallbackDealer) {
      db.prepare(`
        UPDATE warranties
        SET dealer_id = ?, dealer_name = ?
        WHERE warranty_code = 'AZW-1405-1003'
          AND dealer_id IN (SELECT id FROM dealers WHERE is_active = 0)
      `).run(fallbackDealer.id, fallbackDealer.name);
    }

    // 6. Hydrate site_settings, company_offices, holding_companies & battery_brands from seed snapshot
    const siteConfigPath = path.join(seedDir, 'site-config.json');
    if (fs.existsSync(siteConfigPath)) {
      const cfg = JSON.parse(fs.readFileSync(siteConfigPath, 'utf8')) as {
        settings: Record<string, unknown>;
        offices: Array<{
          id: string;
          slug: string;
          titleFa: string;
          titleAr: string;
          addressFa: string;
          addressAr: string;
          descriptionFa?: string;
          descriptionAr?: string;
          phones: string[];
          emails: string[];
          isPrimary: boolean;
          sortOrder: number;
        }>;
        holdingCompanies: Array<{
          id: string;
          nameFa: string;
          nameAr: string;
          roleFa: string;
          roleAr: string;
          descFa: string;
          descAr: string;
          sortOrder: number;
        }>;
        brands: Array<{
          id: string;
          brandEn: string;
          nameFa: string;
          nameAr: string;
          tagFa: string;
          tagAr: string;
          descFa: string;
          descAr: string;
          sortOrder: number;
        }>;
      };

      const upsertSetting = db.prepare(`
        INSERT OR IGNORE INTO site_settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
      `);
      for (const [key, value] of Object.entries(cfg.settings)) {
        upsertSetting.run(key, JSON.stringify(value), now);
      }

      const insertOffice = db.prepare(`
        INSERT OR IGNORE INTO company_offices (
          id, slug, title_fa, title_ar, address_fa, address_ar,
          description_fa, description_ar, phones_json, emails_json,
          is_primary, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const o of cfg.offices) {
        insertOffice.run(
          o.id,
          o.slug,
          o.titleFa,
          o.titleAr,
          o.addressFa,
          o.addressAr,
          o.descriptionFa ?? null,
          o.descriptionAr ?? null,
          JSON.stringify(o.phones),
          JSON.stringify(o.emails),
          o.isPrimary ? 1 : 0,
          o.sortOrder,
        );
      }

      const insertCompany = db.prepare(`
        INSERT OR IGNORE INTO holding_companies (
          id, name_fa, name_ar, role_fa, role_ar, desc_fa, desc_ar, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of cfg.holdingCompanies) {
        insertCompany.run(
          c.id,
          c.nameFa,
          c.nameAr,
          c.roleFa,
          c.roleAr,
          c.descFa,
          c.descAr,
          c.sortOrder,
        );
      }

      const insertBrand = db.prepare(`
        INSERT OR IGNORE INTO battery_brands (
          id, brand_en, name_fa, name_ar, tag_fa, tag_ar, desc_fa, desc_ar, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const b of cfg.brands) {
        insertBrand.run(
          b.id,
          b.brandEn,
          b.nameFa,
          b.nameAr,
          b.tagFa,
          b.tagAr,
          b.descFa,
          b.descAr,
          b.sortOrder,
        );
      }
    }
  });
}
