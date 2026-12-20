import { ASSETS, getProductImage } from '../utils/assets';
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

export const NAV_LINKS = [
  { href: '/products', label: 'محصولات' },
  { href: '/finder', label: 'یافتن باتری' },
  { href: '/dealers', label: 'نمایندگی‌ها' },
  { href: '/warranty', label: 'گارانتی' },
  { href: '/about', label: 'درباره ما' },
  { href: '/contact', label: 'تماس با ما' },
];

export function renderNavLinks(activePath: string, className: string): string {
  return NAV_LINKS.map((link) => {
    const isActive =
      activePath === link.href ||
      (link.href !== '/' && activePath.startsWith(`${link.href}/`));
    return `<a href="${link.href}" class="${className} ${isActive ? 'is-active' : ''}">${link.label}</a>`;
  }).join('');
}

export function renderSiteHeader(activePath: string): string {
  return `
    <header class="site-header" id="site-header">
      <div class="site-header-inner">
        <a href="/" class="brand-link" aria-label="آذر باتری — صفحه اصلی">
          <img
            src="${ASSETS.logoImg}"
            alt="لوگوی رسمی آذر باتری"
            class="brand-logo"
            decoding="async"
          />
        </a>

        <nav class="nav-desktop" aria-label="منوی اصلی">
          ${renderNavLinks(activePath, 'nav-link')}
        </nav>

        <div class="header-actions">
          <button
            type="button"
            class="header-location-pill"
            data-open-location
            aria-label="تغییر شهر یا موقعیت مکانی"
          >
            <span class="header-location-dot" data-loc-dot></span>
            <span data-loc-city>ارومیه</span>
            <span class="header-location-dist tabular" data-loc-dist></span>
          </button>

          <button
            type="button"
            class="header-cart-btn"
            data-open-cart
            aria-label="سبد خرید"
          >
            ${icons.cart({ size: 18 })}
            <span class="header-cart-badge tabular" data-cart-badge>۰</span>
          </button>

          <button
            type="button"
            class="menu-toggle"
            data-toggle-menu
            aria-label="باز کردن منوی ناوبری"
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
      <div class="footer-inner">
        <div>
          <a href="/" aria-label="آذر باتری">
            <img src="${ASSETS.logoImg}" alt="آذر باتری" class="footer-logo" loading="lazy" />
          </a>
          <p class="footer-about">
            گروه صنعتی آذر باتری ارومیه، تأسیس ۱۳۷۸؛ تولیدکننده باتری‌های خودروهای سواری، سنگین، صنعتی (UPS) و موتورسیکلت با شبکه نمایندگان مجاز سراسر کشور.
          </p>
        </div>

        <div>
          <h3 class="footer-heading">مسیرهای سایت</h3>
          <div class="footer-links">
            <a href="/products">محصولات و موجودی شعب</a>
            <a href="/finder">انتخاب باتری بر اساس خودرو</a>
            <a href="/dealers">نقشه و فهرست نمایندگان</a>
            <a href="/warranty">فعال‌سازی و استعلام گارانتی</a>
            <a href="/orders">پیگیری سفارش</a>
            <a href="/dealer-panel">ورود پنل نمایندگان</a>
          </div>
        </div>

        <div>
          <h3 class="footer-heading">دفاتر رسمی و کارخانه</h3>
          <p class="footer-dealer-addr">
            <strong>کارخانه ارومیه:</strong> شهرک صنعتی فاز ۱، خیابان دوم، بلوک ۲۴
          </p>
          <div class="footer-links">
            <a href="tel:04432723620" class="tabular">۰۴۴-۳۲۷۲۳۶۲۰</a>
            <a href="tel:02144994206" class="tabular">دفتر تهران: ۰۲۱-۴۴۹۹۴۲۰۶</a>
            <a href="mailto:info@azarbattery.com">info@azarbattery.com</a>
          </div>
        </div>

        <div>
          <h3 class="footer-heading">نزدیک‌ترین شعبه فعال شما</h3>
          <div id="footer-dealer-slot"></div>
        </div>
      </div>

      <div class="footer-bottom">
        <span>© ۱۴۰۵ شرکت تولیدی آذر باتری ارومیه</span>
        <span>منبع اطلاعات برند: azarbattery.com</span>
      </div>
    </footer>
  `;
}

export function renderGlobalOverlays(): string {
  return `
    <div class="mobile-drawer" id="mobile-drawer" aria-hidden="true">
      <nav class="mobile-drawer-list" aria-label="منوی موبایل">
        ${NAV_LINKS.map(
          (l) => `
          <a href="${l.href}" class="mobile-nav-link" data-drawer-close>
            <span>${l.label}</span>
            <span class="mobile-nav-link-arrow" aria-hidden="true">${icons.arrowLeft({ size: 18 })}</span>
          </a>
        `,
        ).join('')}
        <a href="/orders" class="mobile-nav-link" data-drawer-close>
          <span>پیگیری سفارش</span>
          <span class="mobile-nav-link-arrow" aria-hidden="true">${icons.arrowLeft({ size: 18 })}</span>
        </a>
        <a href="/dealer-panel" class="mobile-nav-link" data-drawer-close>
          <span>پنل نمایندگان</span>
          <span class="mobile-nav-link-arrow" aria-hidden="true">${icons.arrowLeft({ size: 18 })}</span>
        </a>
      </nav>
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
          <h2 class="modal-title" id="location-modal-title">انتخاب شهر و یافتن نزدیک‌ترین نمایندگی</h2>
          <button type="button" class="icon-btn" id="location-modal-close" aria-label="بستن پنجره">
            ${icons.close({ size: 18 })}
          </button>
        </div>
        <div class="modal-body">
          <div class="gps-cta-card">
            <div class="gps-cta-text">
              <strong>دقیق‌ترین نتیجه با موقعیت مکانی (GPS)</strong>
              <div>فاصله واقعی شما تا تمامی نمایندگی‌های مجاز محاسبه می‌شود.</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="modal-gps-btn">
              ${icons.crosshair({ size: 15 })}
              استفاده از موقعیت من
            </button>
          </div>

          <div class="gps-feedback" id="modal-gps-feedback" hidden></div>

          <div class="field-group">
            <label class="field-label" for="city-search-input">یا شهر محل سکونت خود را انتخاب کنید:</label>
            <div class="city-search-wrap">
              ${icons.search({ size: 16 })}
              <input
                type="text"
                class="city-search-input"
                id="city-search-input"
                placeholder="جستجوی نام شهر یا استان (مثلاً ارومیه، تهران، تبریز...)"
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
        <h2 class="cart-title" id="cart-title">سبد خرید</h2>
        <button type="button" class="icon-btn" id="cart-close-btn" aria-label="بستن سبد خرید">
          ${icons.close({ size: 18 })}
        </button>
      </div>
      <div class="cart-dealer-strip" id="cart-dealer-strip"></div>
      <div class="cart-body" id="cart-body"></div>
      <div class="cart-footer" id="cart-footer"></div>
    </aside>

    <aside class="ip-banner" id="ip-banner" aria-label="تایید شهر تشخیص‌داده‌شده">
      <div class="ip-banner-head">
        <p class="ip-banner-text" id="ip-banner-text"></p>
        <button type="button" class="icon-btn" id="ip-banner-close" aria-label="بستن اعلان">
          ${icons.close({ size: 15 })}
        </button>
      </div>
      <div class="ip-banner-actions">
        <button type="button" class="btn btn-primary btn-sm" id="ip-banner-confirm">تایید همین شهر</button>
        <button type="button" class="btn btn-secondary btn-sm" id="ip-banner-gps">
          ${icons.crosshair({ size: 14 })}
          دقیق‌تر با GPS
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="ip-banner-change">تغییر شهر</button>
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

  const footerSlot = document.querySelector<HTMLDivElement>('#footer-dealer-slot');
  if (footerSlot && active) {
    footerSlot.innerHTML = `
      <p class="footer-dealer-addr">
        <strong>${escapeHtml(active.name)}</strong><br />
        ${escapeHtml(active.address)}
      </p>
      <div class="footer-links">
        <a href="tel:${escapeHtml(active.phone)}" class="tabular">${toPersianDigits(active.phone)}</a>
        <a href="/dealers">مشاهده روی نقشه</a>
      </div>
    `;
  }

  const ipBanner = document.querySelector<HTMLElement>('#ip-banner');
  const ipText = document.querySelector<HTMLParagraphElement>('#ip-banner-text');
  if (ipBanner && ipText) {
    if (s.showIpBanner && active) {
      const vpnNote = s.isVpnSuspected
        ? ' (به نظر می‌رسد از VPN استفاده می‌کنید؛ لطفاً شهر خود را تایید یا با GPS دقیق کنید.)'
        : '';
      ipText.innerHTML = `
        شهر شما <strong>${escapeHtml(s.location.cityName)}</strong> تشخیص داده شد${escapeHtml(vpnNote)}.
        نزدیک‌ترین شعبه: <strong>${escapeHtml(active.name)}</strong>.
      `;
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
    list.innerHTML = `<div style="grid-column:1/-1;color:var(--steel-gray);font-size:0.86rem;padding:12px 0;">شهری با عبارت «${escapeHtml(input.value)}» یافت نشد.</div>`;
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
  if (drawer) {
    drawer.setAttribute('aria-hidden', String(!open));
    drawer.classList.toggle('is-open', open);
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
    ? `<strong>${icons.pin({ size: 13 })} نمایندگی مجری: ${escapeHtml(active.name)}</strong><span>${escapeHtml(active.address)}</span>`
    : `<span>در حال بارگذاری نمایندگی...</span>`;

  if (s.cart.length === 0) {
    body.innerHTML = `
      <div class="cart-empty">
        ${icons.cart({ size: 36 })}
        <p>سبد خرید شما خالی است.</p>
        <a href="/products" class="btn btn-primary btn-sm" id="cart-browse-link">مشاهده محصولات و موجودی</a>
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
        <img src="${getProductImage(item.imageVariant)}" alt="${escapeHtml(item.nameFa)}" class="cart-item-img" />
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
