export type Lang = 'fa' | 'ar';

const LANG_KEY = 'azar_lang_v1';

type LangListener = (lang: Lang) => void;
const listeners = new Set<LangListener>();

function loadInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ar' || saved === 'fa') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'fa';
}

let currentLang: Lang = loadInitialLang();

function applyDocumentLang(lang: Lang): void {
  document.documentElement.lang = lang;
  document.documentElement.dir = 'rtl';
  document.documentElement.dataset.lang = lang;
}

applyDocumentLang(currentLang);

export function getLang(): Lang {
  return currentLang;
}

export function isAr(): boolean {
  return currentLang === 'ar';
}

export function setLang(next: Lang): void {
  if (next === currentLang) return;
  currentLang = next;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // Ignore storage errors
  }
  applyDocumentLang(next);
  for (const listener of listeners) {
    listener(next);
  }
}

export function onLangChange(listener: LangListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Inline bilingual selector: returns exact Persian or Arabic text. */
export function t(fa: string, ar: string): string {
  return currentLang === 'ar' ? ar : fa;
}

/** Common brand names localized accurately to Arabic when active. */
const BRAND_FA_TO_AR: Record<string, string> = {
  'توربومکس': 'توربومكس',
  'آذر': 'آذر',
  'سولیفان': 'سوليفان',
  'یاک': 'ياك',
  'ویگور': 'فيغور',
  'زئوس': 'زيوس',
  'فیلترون': 'فيلترون',
};

export function localizeBrandFa(brandFa: string): string {
  if (currentLang === 'fa') return brandFa;
  return BRAND_FA_TO_AR[brandFa] ?? brandFa;
}

/** Localizes common Persian product/spec phrases from SQLite DB for Arabic UI. */
export function localizeProductName(nameFa: string): string {
  if (currentLang === 'fa') return nameFa;
  return nameFa
    .replace(/باتری صنعتی آذر/g, 'بطارية آذر الصناعية')
    .replace(/باتری/g, 'بطارية')
    .replace(/توربومکس/g, 'توربومكس')
    .replace(/سولیفان/g, 'سوليفان')
    .replace(/ویگور/g, 'فيغور')
    .replace(/فیلترون/g, 'فيلترون')
    .replace(/زئوس/g, 'زيوس')
    .replace(/یاک/g, 'ياك')
    .replace(/آمپر/g, 'أمبير')
    .replace(/سیلد اتمی/g, 'مغلقة (SMF)')
    .replace(/سیلد/g, 'مغلقة')
    .replace(/قالب/g, 'قالب')
    .replace(/پایه کوتاه/g, 'قاعدة منخفضة')
    .replace(/پایه بلند/g, 'قاعدة مرتفعة')
    .replace(/سنگین/g, 'للشاحنات والمركبات الثقيلة')
    .replace(/سواری/g, 'للسيارات السياحية')
    .replace(/قطب چپ/g, 'قطب يسار')
    .replace(/قطب راست/g, 'قطب يمين')
    .replace(/چپ/g, 'يسار')
    .replace(/راست/g, 'يمين');
}

export function localizePolarity(polarity: string): string {
  if (currentLang === 'fa') return polarity;
  if (polarity.includes('چپ')) return 'يسار';
  if (polarity.includes('راست')) return 'يمين';
  return polarity;
}

export function localizeWorkingHours(hours: string): string {
  if (currentLang === 'fa') return hours;
  return hours
    .replace(/شنبه تا پنج‌شنبه/g, 'من السبت إلى الخميس')
    .replace(/شنبه تا پنجشنبه/g, 'من السبت إلى الخميس')
    .replace(/همه روزه/g, 'يومياً')
    .replace(/تا/g, 'إلى')
    .replace(/صبح/g, 'صباحاً')
    .replace(/عصر/g, 'مساءً')
    .replace(/شب/g, 'ليلاً');
}

export function localizeBadge(badge: string | null): string | null {
  if (!badge || currentLang === 'fa') return badge;
  const map: Record<string, string> = {
    'پرچمدار': 'الطراز الرائد',
    'پرفروش': 'الأكثر مبيعاً',
    'ویژه': 'مميز',
    'جدید': 'جديد',
    'پیشنهاد ویژه': 'عرض خاص',
  };
  return map[badge] ?? badge;
}

export function localizeOrigin(origin: string): string {
  if (currentLang === 'fa') return origin;
  const map: Record<string, string> = {
    'ایران': 'إيران',
    'چین': 'الصين',
    'ژاپن': 'اليابان',
    'کره جنوبی': 'كوريا الجنوبية',
    'فرانسه': 'فرنسا',
    'ایتالیا': 'إيطاليا',
    'آلمان': 'ألمانيا',
    'سایر برندها': 'علامات أخرى',
  };
  return map[origin] ?? origin;
}

export function renderLangSwitcher(className = 'lang-switcher'): string {
  const lang = currentLang;
  return `
    <div class="${className}" role="group" aria-label="${t('تغییر زبان', 'تغيير اللغة')}">
      <button type="button" class="lang-btn ${lang === 'fa' ? 'is-active' : ''}" data-set-lang="fa" aria-pressed="${lang === 'fa'}">فارسی</button>
      <button type="button" class="lang-btn ${lang === 'ar' ? 'is-active' : ''}" data-set-lang="ar" aria-pressed="${lang === 'ar'}">العربية</button>
    </div>
  `;
}
