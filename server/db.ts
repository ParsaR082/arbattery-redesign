import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_PATH =
  process.env.SQLITE_DB_PATH ||
  (process.env.VERCEL ? path.join('/tmp', 'azarbattery.sqlite') : path.join(DATA_DIR, 'azarbattery.sqlite'));

let instance: DatabaseSync | null = null;

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS provinces (
      id INTEGER PRIMARY KEY,
      name_fa TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cities (
      id INTEGER PRIMARY KEY,
      province_id INTEGER NOT NULL REFERENCES provinces(id),
      name_fa TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS dealers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      city_id INTEGER NOT NULL REFERENCES cities(id),
      province_id INTEGER NOT NULL REFERENCES provinces(id),
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      working_hours TEXT NOT NULL,
      open_hour REAL NOT NULL,
      close_hour REAL NOT NULL,
      supports_onsite_install INTEGER NOT NULL DEFAULT 1,
      supports_scrap_exchange INTEGER NOT NULL DEFAULT 1,
      is_headquarters INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      priority_rank INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      brand TEXT NOT NULL,
      brand_fa TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('passenger', 'heavy', 'ups', 'moto')),
      amperage INTEGER NOT NULL CHECK (amperage > 0),
      voltage INTEGER NOT NULL CHECK (voltage > 0),
      cca INTEGER NOT NULL CHECK (cca >= 0),
      polarity TEXT NOT NULL,
      dimensions TEXT NOT NULL,
      warranty_months INTEGER NOT NULL CHECK (warranty_months >= 0),
      base_price INTEGER NOT NULL CHECK (base_price >= 0),
      scrap_discount_amount INTEGER NOT NULL CHECK (scrap_discount_amount >= 0),
      badge TEXT,
      description TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      image_variant TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dealer_inventory (
      dealer_id TEXT NOT NULL REFERENCES dealers(id),
      product_id TEXT NOT NULL REFERENCES products(id),
      stock_qty INTEGER NOT NULL CHECK (stock_qty >= 0),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (dealer_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS vehicle_makes (
      id TEXT PRIMARY KEY,
      name_fa TEXT NOT NULL,
      origin TEXT NOT NULL,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_models (
      id TEXT PRIMARY KEY,
      make_id TEXT NOT NULL REFERENCES vehicle_makes(id),
      name_fa TEXT NOT NULL,
      years_label TEXT NOT NULL,
      recommended_amperage INTEGER NOT NULL,
      upgraded_amperage INTEGER NOT NULL,
      polarity TEXT NOT NULL,
      dimensions TEXT NOT NULL,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS vehicle_battery_map (
      vehicle_model_id TEXT NOT NULL REFERENCES vehicle_models(id),
      product_id TEXT NOT NULL REFERENCES products(id),
      priority_order INTEGER NOT NULL,
      is_upgrade INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (vehicle_model_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      phone TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      dealer_id TEXT NOT NULL REFERENCES dealers(id),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('onsite_install', 'pickup')),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('online', 'cod')),
      status TEXT NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'ASSIGNED_TO_DEALER', 'ACCEPTED_BY_DEALER', 'DISPATCHED', 'READY_FOR_PICKUP', 'COMPLETED')),
      delivery_address TEXT NOT NULL,
      city_name TEXT NOT NULL,
      delivery_slot TEXT NOT NULL,
      has_scrap_exchange INTEGER NOT NULL CHECK (has_scrap_exchange IN (0, 1)),
      subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
      scrap_discount INTEGER NOT NULL CHECK (scrap_discount >= 0),
      delivery_fee INTEGER NOT NULL CHECK (delivery_fee >= 0),
      total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
      warranty_code TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      brand TEXT NOT NULL,
      amperage INTEGER NOT NULL CHECK (amperage > 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price INTEGER NOT NULL CHECK (unit_price >= 0)
    );

    CREATE TABLE IF NOT EXISTS warranties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warranty_code TEXT NOT NULL UNIQUE,
      serial_number TEXT NOT NULL UNIQUE,
      product_id TEXT NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      amperage INTEGER NOT NULL CHECK (amperage > 0),
      dealer_id TEXT REFERENCES dealers(id),
      dealer_name TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      vehicle_info TEXT NOT NULL,
      activated_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      order_number TEXT,
      status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'EXPIRED', 'VOID'))
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS company_offices (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title_fa TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      address_fa TEXT NOT NULL,
      address_ar TEXT NOT NULL,
      description_fa TEXT,
      description_ar TEXT,
      phones_json TEXT NOT NULL,
      emails_json TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS holding_companies (
      id TEXT PRIMARY KEY,
      name_fa TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      role_fa TEXT NOT NULL,
      role_ar TEXT NOT NULL,
      desc_fa TEXT NOT NULL,
      desc_ar TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS battery_brands (
      id TEXT PRIMARY KEY,
      brand_en TEXT NOT NULL UNIQUE,
      name_fa TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      tag_fa TEXT NOT NULL,
      tag_ar TEXT NOT NULL,
      desc_fa TEXT NOT NULL,
      desc_ar TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL CHECK (kind IN ('news', 'article')),
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      body_text TEXT NOT NULL,
      published_date TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      source_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_dealers_city ON dealers(city_id);
    CREATE INDEX IF NOT EXISTS idx_inventory_product ON dealer_inventory(product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_dealer ON orders(dealer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
    CREATE INDEX IF NOT EXISTS idx_warranties_code ON warranties(warranty_code);
    CREATE INDEX IF NOT EXISTS idx_warranties_serial ON warranties(serial_number);
    CREATE INDEX IF NOT EXISTS idx_content_kind ON content_posts(kind);
    CREATE INDEX IF NOT EXISTS idx_content_slug ON content_posts(slug);
  `);

  const productCols = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
  if (!productCols.some((c) => c.name === 'image_url')) {
    db.exec('ALTER TABLE products ADD COLUMN image_url TEXT');
  }
  if (!productCols.some((c) => c.name === 'gallery_json')) {
    db.exec('ALTER TABLE products ADD COLUMN gallery_json TEXT');
  }
  if (!productCols.some((c) => c.name === 'is_featured')) {
    db.exec('ALTER TABLE products ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0');
  }
}

export function getDb(): DatabaseSync {
  if (instance) return instance;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  runMigrations(db);
  instance = db;
  return db;
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw err;
  }
}

export function getDbPath(): string {
  return DB_PATH;
}
