import { ASSETS, resolveProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  normalizePersian,
  toPersianDigits,
} from '../utils/persian';
import {
  applyCitySelection,
  applyGpsLocation,
  confirmIpBanner,
  dismissIpBanner,
  getCartTotals,
  getState,
  removeFromCart,
  setScrapExchange,
  updateCartQty,
} from '../state/store';
import { navigateTo } from '../router';
import { showToast } from './toast';
import { isAr, renderLangSwitcher, setLang, t } from '../i18n';
import type { Lang } from '../i18n';

export const NAV_LINKS = [
  { href: '/', label: 'خانه', ar: 'الرئيسية' },
  { href: '/products', label: 'محصولات', ar: 'المنتجات' },
  { href: '/finder', label: 'یافتن باتری', ar: 'البحث عن البطارية' },
  { href: '/dealers', label: 'نمایندگی‌ها', ar: 'الوكلاء' },
  { href: '/warranty', label: 'گارانتی', ar: 'الضمان' },
  { href: '/about', label: 'درباره ما', ar: 'من نحن' },
  { href: '/contact', label: 'تماس با ما', ar: 'اتصل بنا' },
];

export function renderNavLinks(activePath: string, className: string): string {
  return NAV_LINKS.map((link) => {
    const isActive =
      activePath === link.href ||
      (link.href !== '/' && activePath.startsWith(`${link.href}/`));
    return `<a href="${link.href}" class="${className} ${isActive ? 'is-active' : ''}">${t(link.label, link.ar)}</a>`;
  }).join('');
}

export function renderSiteHeader(activePath: string): string {
  return `
    <header class="site-header" id="site-header">
      <div class="site-header-inner">
        <a href="/" class="brand-link" aria-label="${t('آذر باتری — صفحه اصلی', 'آذر باتري — الصفحة الرئيسية')}">
          <img
            src="${ASSETS.logoImg}"
            alt="${t('لوگوی رسمی آذر باتری', 'الشعار الرسمي لآذر باتري')}"
            class="brand-logo"
            decoding="async"
          />
        </a>

        <nav class="nav-desktop" aria-label="${t('منوی اصلی', 'القائمة الرئيسية')}">
          ${renderNavLinks(activePath, 'nav-link')}
        </nav>

        <div class="header-actions">
          ${renderLangSwitcher()}
          <button
            type="button"
            class="header-location-pill"
            data-open-location
            aria-label="${t('تغییر شهر یا موقعیت مکانی', 'تغيير المدينة أو الموقع')}"
          >
            <span class="header-location-dot" data-loc-dot></span>
            <span data-loc-city>${t('ارومیه', 'أورمية')}</span>
            <span class="header-location-dist tabular" data-loc-dist></span>
          </button>

          <button
            type="button"
            class="header-cart-btn"
            data-open-cart
            aria-label="${t('سبد خرید', 'سلة التسوق')}"
          >
            ${icons.cart({ size: 18 })}
            <span class="header-cart-badge tabular" data-cart-badge>${toPersianDigits(0)}</span>
          </button>

          <button
            type="button"
            class="menu-toggle"
            data-toggle-menu
            aria-label="${t('باز کردن منوی ناوبری', 'فتح قائمة التنقل')}"
            aria-expanded="false"
            aria-controls="mobile-drawer"
          >
            <span class="menu-icon" aria-hidden="true">
              <span></span>
              <span></span>
            </span>
          </button>
        </div>
      </div>
    </header>
  `;
}

export function renderSiteFooter(): string {
  return `
    <footer class="site-footer" id="site-footer">
      <div class="footer-shell">
        <div class="footer-top-bar">
          <div class="footer-brand-block">
            <a href="/" class="footer-logo-link" aria-label="${t('آذر باتری — صفحه اصلی', 'آذر باتري — الصفحة الرئيسية')}">
              <img src="${ASSETS.logoImg}" alt="${t('آذر باتری', 'آذر باتري')}" class="footer-logo" loading="lazy" />
            </a>
            <p class="footer-about">
              ${t(
                'هلدینگ آذر باتری ارومیه، تأسیس ۱۳۷۸؛ تولید بیش از ۱٫۵ میلیون باتری استارتر و صنعتی در سال با ایجاد بیش از ۱٬۰۰۰ فرصت شغلی، بر پایه اصل «توسعه پایدار با محوریت انسان».',
                'مجموعة آذر باتري القابضة في أورمية، تأسست عام 1999؛ إنتاج أكثر من 1.5 مليون بطارية تشغيل وصناعية سنوياً مع توفير أكثر من 1,000 فرصة عمل، على أساس مبدأ «التنمية المستدامة المتمحورة حول الإنسان».',
              )}
            </p>
          </div>

          <div class="footer-top-actions">
            <a href="/finder" class="btn btn-primary btn-sm">
              ${icons.car({ size: 15 })}
              ${t('یافتن باتری خودرو', 'البحث عن بطارية السيارة')}
            </a>
            <a href="/dealers" class="btn btn-secondary btn-sm">
              ${icons.pin({ size: 15 })}
              ${t('نقشه نمایندگان', 'خريطة الوكلاء')}
            </a>
            <button type="button" class="btn btn-ghost btn-sm" id="footer-back-top" aria-label="${t('بازگشت به بالای صفحه', 'العودة إلى أعلى الصفحة')}">
              ${t('بازگشت به بالا', 'العودة إلى الأعلى')}
            </button>
          </div>
        </div>

        <div class="footer-inner">
          <div>
            <h3 class="footer-heading">${t('دسترسی سریع', 'روابط سريعة')}</h3>
            <div class="footer-links">
              <a href="/">${t('صفحه اصلی', 'الصفحة الرئيسية')}</a>
              <a href="/products">${t('محصولات و موجودی شعب', 'المنتجات ومخزون الفروع')}</a>
              <a href="/finder">${t('انتخاب باتری بر اساس خودرو', 'اختيار البطارية حسب السيارة')}</a>
              <a href="/dealers">${t('نقشه و فهرست نمایندگان', 'خريطة وقائمة الوكلاء')}</a>
              <a href="/news">${t('اخبار و رویدادها', 'الأخبار والفعاليات')}</a>
              <a href="/articles">${t('مقالات تخصصی', 'المقالات التخصصية')}</a>
              <a href="/about">${t('درباره گروه صنعتی', 'عن المجموعة الصناعية')}</a>
              <a href="/contact">${t('تماس و اخذ نمایندگی', 'الاتصال وطلب الوكالة')}</a>
            </div>
          </div>

          <div>
            <h3 class="footer-heading">${t('خانواده برندها', 'عائلة العلامات التجارية')}</h3>
            <div class="footer-links" id="footer-brands-list">
              <a href="/products">${t('مشاهده همه برندها', 'عرض جميع العلامات')}</a>
            </div>
          </div>

          <div>
            <h3 class="footer-heading">${t('خدمات مشتریان', 'خدمات العملاء')}</h3>
            <div class="footer-links">
              <a href="/warranty">${t('استعلام گارانتی دیجیتال', 'الاستعلام عن الضمان الرقمي')}</a>
              <a href="/warranty?tab=activate">${t('فعال‌سازی گارانتی جدید', 'تفعيل ضمان جديد')}</a>
              <a href="/orders">${t('پیگیری سفارش', 'تتبع الطلب')}</a>
              <a href="/checkout">${t('سبد خرید و تکمیل سفارش', 'سلة التسوق وإتمام الطلب')}</a>
              <a href="/dealer-panel">${t('ورود پنل نمایندگان مجاز', 'دخول لوحة الوكلاء المعتمدين')}</a>
            </div>
          </div>

          <div>
            <h3 class="footer-heading">${t('دفاتر رسمی و کارخانه', 'المكاتب الرسمية والمصنع')}</h3>
            <div class="footer-offices" id="footer-offices-slot"></div>
          </div>

          <div class="footer-dealer-col">
            <h3 class="footer-heading">${t('نزدیک‌ترین شعبه فعال شما', 'أقرب فرع نشط إليك')}</h3>
            <div id="footer-dealer-slot"></div>
          </div>
        </div>

        <div class="footer-standards-row" aria-label="${t('استانداردها و گواهی‌های کیفی', 'المعايير وشهادات الجودة')}">
          <div class="footer-standards-list" id="footer-standards-list"></div>
          <span class="footer-oem-note">${t('تأمین‌کننده رسمی خطوط تولید ایران‌خودرو، سایپا و گروه صنعتی ماموت', 'المورد الرسمي لخطوط إنتاج إيران خودرو وسايبا ومجموعة ماموت الصناعية')}</span>
        </div>

        <div class="footer-bottom">
          <span>${t('© ۱۴۰۵ گروه صنعتی آذر باتری ارومیه — تمامی حقوق محفوظ است.', '© 2026 مجموعة آذر باتري الصناعية في أورمية — جميع الحقوق محفوظة.')}</span>
          <div class="footer-bottom-links">
            ${renderLangSwitcher('lang-switcher footer-lang-switcher')}
            <span aria-hidden="true">·</span>
            <button type="button" class="footer-inline-btn" data-open-location>${t('تغییر شهر فعال', 'تغيير المدينة النشطة')}</button>
            <span aria-hidden="true">·</span>
            <a href="https://azarbattery.com/" target="_blank" rel="noopener noreferrer" dir="ltr">azarbattery.com</a>
          </div>
        </div>
      </div>
    </footer>
  `;
}

export function renderGlobalOverlays(): string {
  return `
    <div class="mobile-drawer" id="mobile-drawer" aria-hidden="true">
      <div class="mobile-drawer-inner">
        <div class="mobile-drawer-top">
          ${renderLangSwitcher('lang-switcher mobile-lang-switcher')}
          <button type="button" class="mobile-drawer-city" data-open-location data-drawer-close>
            <span class="header-location-dot" data-loc-dot></span>
            <span data-loc-city>${escapeHtml(getState().location.cityName)}</span>
            <span class="mobile-city-change">${t('تغییر شهر', 'تغيير المدينة')}</span>
          </button>
        </div>

        <nav class="mobile-drawer-list" aria-label="${t('منوی موبایل', 'قائمة الجوال')}">
          ${NAV_LINKS.map(
            (l, idx) => `
            <a href="${l.href}" class="mobile-nav-link" data-drawer-close data-mobile-nav="${l.href}" style="--nav-i:${idx}">
              <span class="mobile-nav-label">${t(l.label, l.ar)}</span>
              <span class="mobile-nav-link-arrow" aria-hidden="true">${icons.arrowLeft({ size: 16 })}</span>
            </a>
          `,
          ).join('')}
        </nav>

        <div class="mobile-drawer-footer">
          <div class="mobile-drawer-utils">
            <a href="/orders" class="mobile-util-link" data-drawer-close data-mobile-nav="/orders">
              ${icons.store({ size: 15 })}
              <span>${t('پیگیری سفارش', 'تتبع الطلب')}</span>
            </a>
            <a href="/dealer-panel" class="mobile-util-link" data-drawer-close data-mobile-nav="/dealer-panel">
              ${icons.shield({ size: 15 })}
              <span>${t('پنل نمایندگان', 'لوحة الوكلاء')}</span>
            </a>
          </div>
          <a href="/finder" class="btn btn-primary mobile-drawer-cta" data-drawer-close>
            ${icons.car({ size: 16 })}
            ${t('پیدا کردن باتری مناسب خودرو', 'البحث عن البطارية المناسبة لسيارتك')}
          </a>
          <a href="tel:04432723620" class="mobile-drawer-phone tabular">
            ${icons.phone({ size: 14 })}
            <span>${t('پشتیبانی و کارخانه:', 'الدعم والمصنع:')} ${toPersianDigits('044-32723620')}</span>
          </a>
        </div>
      </div>
    </div>

    <div
      class="overlay-backdrop"
      id="location-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
      aria-hidden="true"
    >
      <div class="modal-panel">
        <div class="modal-head">
          <h2 class="modal-title" id="location-modal-title">${t('انتخاب شهر و یافتن نزدیک‌ترین نمایندگی', 'اختر المدينة وابحث عن أقرب وكيل')}</h2>
          <button type="button" class="icon-btn" id="location-modal-close" aria-label="${t('بستن پنجره', 'إغلاق النافذة')}">
            ${icons.close({ size: 18 })}
          </button>
        </div>
        <div class="modal-body">
          <div class="gps-cta-card">
            <div class="gps-cta-text">
              <strong>${t('دقیق‌ترین نتیجه با موقعیت مکانی (GPS)', 'أدق نتيجة باستخدام تحديد الموقع (GPS)')}</strong>
              <div>${t('فاصله واقعی شما تا تمامی نمایندگی‌های مجاز محاسبه می‌شود.', 'يتم حساب المسافة الفعلية بينك وبين جميع الوكلاء المعتمدين.')}</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="modal-gps-btn">
              ${icons.crosshair({ size: 15 })}
              ${t('استفاده از موقعیت من', 'استخدام موقعي')}
            </button>
          </div>

          <div class="gps-feedback" id="modal-gps-feedback" hidden></div>

          <div class="field-group">
            <label class="field-label" for="city-search-input">${t('یا شهر محل سکونت خود را انتخاب کنید:', 'أو اختر مدينة إقامتك:')}</label>
            <div class="city-search-wrap">
              ${icons.search({ size: 16 })}
              <input
                type="text"
                class="city-search-input"
                id="city-search-input"
                placeholder="${t('جستجوی نام شهر یا استان (مثلاً ارومیه، تهران، تبریز...)', 'ابحث عن اسم المدينة أو المحافظة (مثل أورمية، طهران...)')}"
                autocomplete="off"
              />
            </div>
          </div>

          <div class="quick-cities" id="quick-cities"></div>
          <div class="city-list" id="city-list"></div>
        </div>
      </div>
    </div>

    <div class="drawer-backdrop" id="cart-backdrop" aria-hidden="true"></div>
    <aside
      class="cart-drawer"
      id="cart-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-title"
      aria-hidden="true"
    >
      <div class="cart-head">
        <h2 class="cart-title" id="cart-title">${t('سبد خرید', 'سلة التسوق')}</h2>
        <button type="button" class="icon-btn" id="cart-close-btn" aria-label="${t('بستن سبد خرید', 'إغلاق السلة')}">
          ${icons.close({ size: 18 })}
        </button>
      </div>
      <div class="cart-dealer-strip" id="cart-dealer-strip"></div>
      <div class="cart-body" id="cart-body"></div>
      <div class="cart-footer" id="cart-footer"></div>
    </aside>

    <aside class="ip-banner" id="ip-banner" aria-label="${t('تایید شهر تشخیص‌داده‌شده', 'تأكيد المدينة المكتشفة')}">
      <div class="ip-banner-head">
        <p class="ip-banner-text" id="ip-banner-text"></p>
        <button type="button" class="icon-btn" id="ip-banner-close" aria-label="${t('بستن اعلان', 'إغلاق الإشعار')}">
          ${icons.close({ size: 15 })}
        </button>
      </div>
      <div class="ip-banner-actions">
        <button type="button" class="btn btn-primary btn-sm" id="ip-banner-confirm">${t('تایید همین شهر', 'تأكيد هذه المدينة')}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="ip-banner-gps">
          ${icons.crosshair({ size: 14 })}
          ${t('دقیق‌تر با GPS', 'دقة أعلى عبر GPS')}
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="ip-banner-change">${t('تغییر شهر', 'تغيير المدينة')}</button>
      </div>
    </aside>
  `;
}

let lastFocus: HTMLElement | null = null;

export function syncShellChrome(): void {
  const s = getState();
  const active = s.activeDealer;
  const totals = getCartTotals();

  document.querySelectorAll<HTMLElement>('[data-loc-dot]').forEach((el) => {
    el.className = `header-location-dot is-${s.location.source}`;
  });
  document.querySelectorAll<HTMLElement>('[data-loc-city]').forEach((el) => {
    el.textContent = s.location.cityName;
  });
  document.querySelectorAll<HTMLElement>('[data-loc-dist]').forEach((el) => {
    el.textContent = active ? `· ${formatDistanceKm(active.distanceKm)}` : '';
  });
  document.querySelectorAll<HTMLElement>('[data-cart-badge]').forEach((el) => {
    el.textContent = toPersianDigits(totals.itemCount);
    el.classList.toggle('has-items', totals.itemCount > 0);
  });

  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  document.querySelectorAll<HTMLAnchorElement>('[data-mobile-nav]').forEach((el) => {
    const href = el.dataset.mobileNav ?? '';
    const isActive =
      currentPath === href || (href !== '/' && currentPath.startsWith(`${href}/`));
    el.classList.toggle('is-active', isActive);
  });

  const cfg = s.siteConfig;
  if (cfg) {
    const ar = isAr();
    const brandsSlot = document.querySelector<HTMLDivElement>('#footer-brands-list');
    if (brandsSlot) {
      brandsSlot.innerHTML = cfg.brands
        .map(
          (b) =>
            `<a href="/products?brand=${encodeURIComponent(b.brandEn)}">${escapeHtml(ar ? b.nameAr : b.nameFa)} <span class="footer-en-tag" dir="ltr">${escapeHtml(b.brandEn)}</span></a>`,
        )
        .join('');
    }
    const officesSlot = document.querySelector<HTMLDivElement>('#footer-offices-slot');
    if (officesSlot) {
      const socials = cfg.settings.socialLinks;
      officesSlot.innerHTML =
        cfg.offices
          .slice(0, 3)
          .map(
            (o, idx) => `
            <p class="footer-dealer-addr" ${idx > 0 ? 'style="margin-top:10px;"' : ''}>
              <strong>${escapeHtml(ar ? o.titleAr : o.titleFa)}:</strong> ${escapeHtml(ar ? o.addressAr : o.addressFa)}
            </p>
            ${
              o.phones.length > 0 || o.emails.length > 0
                ? `<div class="footer-phone-list tabular">
                    ${o.phones.map((ph) => `<a href="tel:${escapeHtml(ph.replace(/\D/g, ''))}">${icons.phone({ size: 13 })} ${toPersianDigits(ph)}</a>`).join('')}
                    ${idx === 0 ? o.emails.slice(0, 2).map((em) => `<a href="mailto:${escapeHtml(em)}" dir="ltr">${escapeHtml(em)}</a>`).join('') : ''}
                  </div>`
                : ''
            }
          `,
          )
          .join('') +
        (socials.length > 0
          ? `<div class="footer-phone-list" style="margin-top:6px;">
              ${socials.map((sc) => `<a href="${escapeHtml(sc.url)}" target="_blank" rel="noopener noreferrer" dir="ltr">${escapeHtml(sc.label)}</a>`).join('')}
            </div>`
          : '');
    }
    const stdSlot = document.querySelector<HTMLDivElement>('#footer-standards-list');
    if (stdSlot) {
      stdSlot.innerHTML = cfg.settings.standards
        .map((st) => `<span class="footer-std-pill" dir="ltr">${escapeHtml(st)}</span>`)
        .join('');
    }
    const primaryPhone = cfg.offices.find((o) => o.isPrimary)?.phones[0];
    if (primaryPhone) {
      const mobPhone = document.querySelector<HTMLAnchorElement>('.mobile-drawer-phone');
      if (mobPhone) {
        mobPhone.href = `tel:${primaryPhone.replace(/\D/g, '')}`;
        const span = mobPhone.querySelector('span');
        if (span) {
          span.textContent = `${t('پشتیبانی و کارخانه:', 'الدعم والمصنع:')} ${toPersianDigits(primaryPhone)}`;
        }
      }
    }
  }

  const footerSlot = document.querySelector<HTMLDivElement>('#footer-dealer-slot');
  if (footerSlot && active) {
    footerSlot.innerHTML = `
      <div class="footer-dealer-card">
        <div class="footer-dealer-top">
          <span class="status-chip ${active.isOpenNow ? '' : 'is-closed'}">${active.isOpenNow ? t('اکنون باز است', 'مفتوح الآن') : t('اکنون بسته است', 'مغلق الآن')}</span>
          <span class="tabular footer-dealer-dist">${formatDistanceKm(active.distanceKm)}</span>
        </div>
        <strong class="footer-dealer-name">${escapeHtml(active.name)}</strong>
        <p class="footer-dealer-addr">${escapeHtml(active.address)}</p>
        <div class="footer-dealer-actions">
          <a href="tel:${escapeHtml(active.phone)}" class="footer-dealer-phone tabular">
            ${icons.phone({ size: 13 })}
            ${toPersianDigits(active.phone)}
          </a>
          <a href="/dealers" class="footer-dealer-map">
            ${icons.navigation({ size: 13 })}
            ${t('مسیریابی روی نقشه', 'التوجيه عبر الخريطة')}
          </a>
        </div>
      </div>
    `;
  }

  const ipBanner = document.querySelector<HTMLElement>('#ip-banner');
  const ipText = document.querySelector<HTMLParagraphElement>('#ip-banner-text');
  if (ipBanner && ipText) {
    if (s.showIpBanner && active) {
      const vpnNote = s.isVpnSuspected
        ? t(
            ' (به نظر می‌رسد از VPN استفاده می‌کنید؛ لطفاً شهر خود را تایید یا با GPS دقیق کنید.)',
            ' (يبدو أنك تستخدم VPN؛ يرجى تأكيد مدينتك أو تحديدها بدقة عبر GPS.)',
          )
        : '';
      ipText.innerHTML = t(
        `شهر شما <strong>${escapeHtml(s.location.cityName)}</strong> تشخیص داده شد${escapeHtml(vpnNote)}. نزدیک‌ترین شعبه: <strong>${escapeHtml(active.name)}</strong>.`,
        `تم تحديد مدينتك: <strong>${escapeHtml(s.location.cityName)}</strong>${escapeHtml(vpnNote)}. أقرب فرع: <strong>${escapeHtml(active.name)}</strong>.`,
      );
      ipBanner.classList.add('is-open');
    } else {
      ipBanner.classList.remove('is-open');
    }
  }

  syncCartDrawerContent();
}

export function renderCityModalList(): void {
  const s = getState();
  const input = document.querySelector<HTMLInputElement>('#city-search-input');
  const quick = document.querySelector<HTMLDivElement>('#quick-cities');
  const list = document.querySelector<HTMLDivElement>('#city-list');
  if (!input || !quick || !list) return;

  const query = normalizePersian(input.value);
  quick.innerHTML = s.cities
    .filter((c) => c.isFeatured)
    .map(
      (c) => `
      <button type="button" class="city-chip ${c.id === s.location.cityId ? 'is-active' : ''}" data-pick-city="${c.id}">
        ${escapeHtml(c.nameFa)}
      </button>
    `,
    )
    .join('');

  const filtered = s.cities.filter((c) => {
    if (!query) return true;
    return (
      normalizePersian(c.nameFa).includes(query) ||
      normalizePersian(c.provinceName).includes(query)
    );
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div style="grid-column:1/-1;color:var(--steel-gray);font-size:0.86rem;padding:12px 0;">${t(`شهری با عبارت «${escapeHtml(input.value)}» یافت نشد.`, `لم يتم العثور على مدينة باسم «${escapeHtml(input.value)}».`)}</div>`;
    return;
  }

  list.innerHTML = filtered
    .map(
      (c) => `
      <button type="button" class="city-option ${c.id === s.location.cityId ? 'is-active' : ''}" data-pick-city="${c.id}">
        <span>${escapeHtml(c.nameFa)}</span>
        <small>${escapeHtml(c.provinceName)}</small>
      </button>
    `,
    )
    .join('');
}

export function openLocationModal(): void {
  const modal = document.querySelector<HTMLDivElement>('#location-modal');
  const fb = document.querySelector<HTMLDivElement>('#modal-gps-feedback');
  const input = document.querySelector<HTMLInputElement>('#city-search-input');
  if (!modal) return;
  lastFocus = document.activeElement as HTMLElement | null;
  if (fb) fb.hidden = true;
  if (input) input.value = '';
  renderCityModalList();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  window.setTimeout(() => input?.focus(), 60);
}

export function closeLocationModal(): void {
  const modal = document.querySelector<HTMLDivElement>('#location-modal');
  if (!modal?.classList.contains('is-open')) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  lastFocus?.focus();
}

export function openCartDrawer(): void {
  const backdrop = document.querySelector<HTMLDivElement>('#cart-backdrop');
  const drawer = document.querySelector<HTMLElement>('#cart-drawer');
  if (!backdrop || !drawer) return;
  lastFocus = document.activeElement as HTMLElement | null;
  syncCartDrawerContent();
  backdrop.classList.add('is-open');
  drawer.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
  drawer.setAttribute('aria-hidden', 'false');
  window.setTimeout(() => document.querySelector<HTMLButtonElement>('#cart-close-btn')?.focus(), 70);
}

export function closeCartDrawer(): void {
  const backdrop = document.querySelector<HTMLDivElement>('#cart-backdrop');
  const drawer = document.querySelector<HTMLElement>('#cart-drawer');
  if (!drawer?.classList.contains('is-open')) return;
  backdrop?.classList.remove('is-open');
  drawer.classList.remove('is-open');
  backdrop?.setAttribute('aria-hidden', 'true');
  drawer.setAttribute('aria-hidden', 'true');
  lastFocus?.focus();
}

export function setMobileMenuOpen(open: boolean): void {
  const drawer = document.querySelector<HTMLDivElement>('#mobile-drawer');
  document.querySelectorAll<HTMLButtonElement>('[data-toggle-menu]').forEach((btn) => {
    btn.setAttribute('aria-expanded', String(open));
  });
  document.body.classList.toggle('has-mobile-menu', open);
  if (drawer) {
    drawer.setAttribute('aria-hidden', String(!open));
    drawer.classList.toggle('is-open', open);
    if (open) drawer.scrollTop = 0;
  }
}

export function syncCartDrawerContent(): void {
  const s = getState();
  const active = s.activeDealer;
  const totals = getCartTotals();
  const strip = document.querySelector<HTMLDivElement>('#cart-dealer-strip');
  const body = document.querySelector<HTMLDivElement>('#cart-body');
  const footer = document.querySelector<HTMLDivElement>('#cart-footer');
  if (!strip || !body || !footer) return;

  strip.innerHTML = active
    ? `<strong>${icons.pin({ size: 13 })} ${t('نمایندگی مجری:', 'الوكيل المنفّذ:')} ${escapeHtml(active.name)}</strong><span>${escapeHtml(active.address)}</span>`
    : `<span>${t('در حال بارگذاری نمایندگی...', 'جارٍ تحميل الوكيل...')}</span>`;

  if (s.cart.length === 0) {
    body.innerHTML = `
      <div class="cart-empty">
        ${icons.cart({ size: 36 })}
        <p>${t('سبد خرید شما خالی است.', 'سلة التسوق فارغة.')}</p>
        <a href="/products" class="btn btn-primary btn-sm" id="cart-browse-link">${t('مشاهده محصولات و موجودی', 'عرض المنتجات والمخزون')}</a>
      </div>
    `;
    footer.innerHTML = '';
    return;
  }

  body.innerHTML = `
    ${s.cart
      .map(
        (item) => `
      <div class="cart-item">
        <img src="${escapeHtml(resolveProductImage(item))}" alt="${escapeHtml(item.nameFa)}" class="cart-item-img" />
        <div>
          <div class="cart-item-top">
            <a href="/products/${escapeHtml(item.slug)}" class="cart-item-name" data-close-cart>${escapeHtml(item.nameFa)}</a>
            <button type="button" class="icon-btn" style="width:28px;height:28px;" data-remove-cart="${escapeHtml(item.productId)}" aria-label="حذف از سبد">
              ${icons.trash({ size: 14 })}
            </button>
          </div>
          <div class="cart-item-controls">
            <div class="qty-stepper">
              <button type="button" class="qty-btn" data-qty-delta="1" data-qty-id="${escapeHtml(item.productId)}" aria-label="افزایش">${icons.plus({ size: 14 })}</button>
              <span class="qty-val tabular">${toPersianDigits(item.quantity)}</span>
              <button type="button" class="qty-btn" data-qty-delta="-1" data-qty-id="${escapeHtml(item.productId)}" aria-label="کاهش">${icons.minus({ size: 14 })}</button>
            </div>
            <span class="tabular" style="font-weight:700;font-size:0.88rem;">${formatPrice(item.basePrice * item.quantity)} تومان</span>
          </div>
          <div style="font-size:0.72rem;color:var(--steel-gray);margin-top:4px;" class="tabular">موجودی شعبه: ${toPersianDigits(item.maxStock)} عدد</div>
        </div>
      </div>
    `,
      )
      .join('')}

    <label class="scrap-toggle">
      <input type="checkbox" id="drawer-scrap-checkbox" ${s.hasScrapExchange ? 'checked' : ''} />
      <span>
        <strong>تحویل باتری فرسوده (داغی)</strong><br />
        <small style="color:var(--muted-silver);">مبلغ ${formatPrice(
          s.cart.reduce((acc, i) => acc + i.scrapDiscountAmount * i.quantity, 0),
        )} تومان از فاکتور کسر می‌شود.</small>
      </span>
    </label>
  `;

  footer.innerHTML = `
    <div class="summary-row tabular"><span>جمع محصولات:</span><span>${formatPrice(totals.subtotal)} تومان</span></div>
    ${s.hasScrapExchange ? `<div class="summary-row is-discount tabular"><span>کسر باتری داغی:</span><span>− ${formatPrice(totals.scrapDiscount)} تومان</span></div>` : ''}
    <div class="summary-row is-total tabular"><span>جمع نهایی (پیش از ارسال):</span><span>${formatPrice(totals.totalBeforeDelivery)} تومان</span></div>
    <button type="button" class="btn btn-primary" id="cart-go-checkout">ادامه و ثبت سفارش از این نمایندگی</button>
  `;
}

export async function triggerBrowserGps(sourceBtn?: HTMLButtonElement): Promise<void> {
  const fb = document.querySelector<HTMLDivElement>('#modal-gps-feedback');
  if (!('geolocation' in navigator)) {
    const msg = 'مرورگر شما از موقعیت‌یابی خودکار پشتیبانی نمی‌کند.';
    if (fb) {
      fb.textContent = msg;
      fb.hidden = false;
    }
    showToast(msg, 'warning');
    openLocationModal();
    return;
  }

  const orig = sourceBtn?.innerHTML;
  if (sourceBtn) {
    sourceBtn.disabled = true;
    sourceBtn.textContent = 'در حال دریافت...';
  }

  await new Promise<void>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await applyGpsLocation(pos.coords.latitude, pos.coords.longitude);
        const active = getState().activeDealer;
        closeLocationModal();
        showToast(
          active
            ? `موقعیت دقیق ثبت شد · نزدیک‌ترین شعبه: ${active.name}`
            : 'موقعیت مکانی شما ثبت شد.',
          'success',
        );
        resolve();
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'دسترسی به موقعیت مکانی رد شد. می‌توانید شهر خود را از لیست زیر انتخاب کنید.'
            : 'دریافت موقعیت مکانی ناموفق بود. لطفاً شهر خود را دستی انتخاب کنید.';
        if (fb) {
          fb.textContent = msg;
          fb.hidden = false;
        }
        showToast(msg, 'warning', 4500);
        if (!document.querySelector('#location-modal')?.classList.contains('is-open')) {
          openLocationModal();
        }
        resolve();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  });

  if (sourceBtn && orig) {
    sourceBtn.disabled = false;
    sourceBtn.innerHTML = orig;
  }
}

export function bindGlobalOverlayEvents(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;

    const langBtn = target.closest<HTMLElement>('[data-set-lang]');
    if (langBtn) {
      const next = langBtn.dataset.setLang as Lang;
      if (next === 'fa' || next === 'ar') {
        setLang(next);
      }
      return;
    }

    if (target.closest('[data-toggle-menu]')) {
      const open = document.querySelector('#mobile-drawer')?.classList.contains('is-open') !== true;
      setMobileMenuOpen(open);
      return;
    }
    if (target.closest('[data-drawer-close]')) {
      setMobileMenuOpen(false);
    }
    if (target.closest('[data-open-location]')) {
      openLocationModal();
      return;
    }
    if (target.closest('#footer-back-top')) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' as ScrollBehavior : 'smooth' });
      return;
    }
    if (target.closest('#location-modal-close') || target === document.querySelector('#location-modal')) {
      closeLocationModal();
      return;
    }
    if (target.closest('[data-open-cart]')) {
      openCartDrawer();
      return;
    }
    if (target.closest('#cart-close-btn') || target === document.querySelector('#cart-backdrop') || target.closest('[data-close-cart]') || target.closest('#cart-browse-link')) {
      closeCartDrawer();
      return;
    }
    if (target.closest('#cart-go-checkout')) {
      closeCartDrawer();
      navigateTo('/checkout');
      return;
    }
    if (target.closest('#modal-gps-btn')) {
      void triggerBrowserGps(target.closest('#modal-gps-btn') as HTMLButtonElement);
      return;
    }
    if (target.closest('#ip-banner-gps')) {
      dismissIpBanner();
      void triggerBrowserGps(target.closest('#ip-banner-gps') as HTMLButtonElement);
      return;
    }
    if (target.closest('#ip-banner-confirm')) {
      confirmIpBanner();
      showToast(`شهر ${getState().location.cityName} تایید شد.`, 'success');
      return;
    }
    if (target.closest('#ip-banner-change')) {
      dismissIpBanner();
      openLocationModal();
      return;
    }
    if (target.closest('#ip-banner-close')) {
      dismissIpBanner();
      return;
    }

    const pickCity = target.closest<HTMLElement>('[data-pick-city]');
    if (pickCity) {
      const id = Number(pickCity.dataset.pickCity);
      const city = getState().cities.find((c) => c.id === id);
      if (city) {
        void applyCitySelection(city).then(() => {
          closeLocationModal();
          const d = getState().activeDealer;
          showToast(
            d ? `شهر روی ${city.nameFa} تنظیم شد · نزدیک‌ترین شعبه: ${d.name}` : `شهر روی ${city.nameFa} تنظیم شد.`,
            'success',
          );
        });
      }
      return;
    }

    const qtyBtn = target.closest<HTMLElement>('[data-qty-delta]');
    if (qtyBtn) {
      const res = updateCartQty(qtyBtn.dataset.qtyId!, Number(qtyBtn.dataset.qtyDelta));
      if (res.capped) showToast('به حداکثر موجودی این شعبه رسیدید.', 'warning');
      return;
    }
    const remBtn = target.closest<HTMLElement>('[data-remove-cart]');
    if (remBtn) {
      removeFromCart(remBtn.dataset.removeCart!);
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target as HTMLElement;
    if (t.id === 'city-search-input') {
      renderCityModalList();
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target as HTMLElement;
    if (t.id === 'drawer-scrap-checkbox') {
      setScrapExchange((t as HTMLInputElement).checked);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeCartDrawer();
      closeLocationModal();
      setMobileMenuOpen(false);
    }
  });

  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollY > 280 && getState().showIpBanner) {
        dismissIpBanner();
      }
    },
    { passive: true },
  );
}
