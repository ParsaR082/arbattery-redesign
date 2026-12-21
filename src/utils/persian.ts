import { isAr, t } from '../i18n';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  if (isAr()) return String(input);
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function normalizePersian(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, ' ')
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/\s+/g, ' ');
}

export function formatPrice(amount: number): string {
  const formatted = Math.round(amount).toLocaleString('en-US');
  return toPersianDigits(formatted);
}

export function formatDistanceKm(km: number): string {
  if (km < 1) {
    const meters = Math.max(50, Math.round(km * 1000 / 10) * 10);
    return `${toPersianDigits(meters)} ${t('متر', 'متر')}`;
  }
  const rounded = km >= 10 ? Math.round(km) : Number(km.toFixed(1));
  return `${toPersianDigits(rounded)} ${t('کیلومتر', 'كم')}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeIranPhone(raw: string): string {
  const western = raw
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/\D/g, '');
  if (western.startsWith('98') && western.length === 12) {
    return `0${western.slice(2)}`;
  }
  return western;
}

export function isValidIranMobile(raw: string): boolean {
  const normalized = normalizeIranPhone(raw);
  return /^09\d{9}$/.test(normalized);
}

export function formatJalaliDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(isAr() ? 'ar-IQ' : 'fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function getDealerMapLinks(dealer: { lat: number; lng: number }) {
  return {
    neshan: `https://neshan.org/maps/@${dealer.lat},${dealer.lng},15z`,
    balad: `https://balad.ir/location?latitude=${dealer.lat}&longitude=${dealer.lng}&zoom=15`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${dealer.lat},${dealer.lng}`,
  };
}

export function getCategoryLabel(cat: 'all' | 'passenger' | 'heavy' | 'ups' | 'moto'): string {
  const map: Record<'all' | 'passenger' | 'heavy' | 'ups' | 'moto', [string, string]> = {
    all: ['همه محصولات', 'جميع المنتجات'],
    passenger: ['سواری', 'السيارات السياحية'],
    heavy: ['سنگین و نیمه‌سنگین', 'المركبات الثقيلة وشبه الثقيلة'],
    ups: ['صنعتی و UPS', 'الصناعية و UPS'],
    moto: ['موتورسیکلت', 'الدراجات النارية'],
  };
  return t(map[cat][0], map[cat][1]);
}

export const CATEGORY_LABELS: Record<'all' | 'passenger' | 'heavy' | 'ups' | 'moto', string> = {
  all: 'همه محصولات',
  passenger: 'سواری',
  heavy: 'سنگین و نیمه‌سنگین',
  ups: 'صنعتی و UPS',
  moto: 'موتورسیکلت',
};
