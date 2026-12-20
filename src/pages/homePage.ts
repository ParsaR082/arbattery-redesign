import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, subscribe } from '../state/store';
import type { Product, VehicleMake, VehicleModel } from '../types';
import { ASSETS } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  getDealerMapLinks,
  toPersianDigits,
} from '../utils/persian';
import { renderHomeProductCard } from '../components/productCard';
import { openLocationModal, renderNavLinks, triggerBrowserGps } from '../components/shell';
import { showToast } from '../components/toast';

function getSourceLabel(source: string): string {
  if (source === 'gps') return 'موقعیت دقیق (GPS)';
  if (source === 'manual') return 'شهر انتخاب‌شده';
  if (source === 'saved') return 'انتخاب ذخیره‌شده';
  if (source === 'ip') return 'تشخیص از IP';
  return 'موقعیت پیش‌فرض';
}

export function renderHomePage(container: HTMLElement): () => void {
  let disposed = false;
  let productsCache: Product[] = [];
  let makesCache: VehicleMake[] = [];
  let modelsCache: VehicleModel[] = [];

  container.innerHTML = `
    <!-- ==================== HERO (100% PRESERVED DESIGN) ==================== -->
    <section class="hero" id="hero" aria-label="معرفی آذر باتری">
      <div class="studio-backdrop" aria-hidden="true">
        <video
          class="studio-bg-video"
          id="hero-bg-video"
          autoplay
          muted
          loop
          playsinline
          preload="auto"
          poster="${ASSETS.heroBgImg}"
          aria-hidden="true"
        >
          <source src="${ASSETS.heroBgVideo}" type="video/mp4" />
        </video>
      </div>
      <div class="studio-vignette" aria-hidden="true"></div>
      <div class="studio-grain" aria-hidden="true"></div>
      <div class="studio-pointer-light" aria-hidden="true"></div>
      <div class="pre-reveal-sweep" aria-hidden="true"></div>

      <header class="hero-header">
        <a href="/" class="brand-link" aria-label="آذر باتری — صفحه اصلی">
          <img
            src="${ASSETS.logoImg}"
            alt="لوگوی رسمی آذر باتری"
            class="brand-logo"
            decoding="async"
            fetchpriority="high"
          />
        </a>

        <nav class="nav-desktop" aria-label="منوی اصلی">
          ${renderNavLinks('/', 'nav-link')}
        </nav>

        <div class="header-actions">
          <button
            type="button"
            class="header-location-pill"
            data-open-location
            aria-label="تغییر شهر یا موقعیت مکانی"
          >
            <span class="header-location-dot" data-loc-dot></span>
            <span data-loc-city>${escapeHtml(getState().location.cityName)}</span>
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
      </header>

      <div class="hero-stage">
        <div class="hero-centerpiece">
          <h1 class="hero-headline-wrap">
            <span class="headline-flank flank-right"><span class="ghodrat-split">قدرتی</span> که شما را</span>
            <span class="headline-flank flank-left">به <span class="accent-red">حرکت</span> درمی‌آورد.</span>
          </h1>

          <div class="product-stage">
            <div class="studio-rim-light" aria-hidden="true"></div>
            <div class="studio-rim-orbit" aria-hidden="true"></div>
            <div class="product-shadow" aria-hidden="true"></div>
            <div class="product-reflection" aria-hidden="true">
              <img src="${ASSETS.batteryImg}" alt="" decoding="async" />
            </div>
            <div class="product-front-layer" style="--front-mask: url('${ASSETS.batteryFrontImg}')" aria-hidden="true">
              <img
                src="${ASSETS.batteryFrontImg}"
                alt=""
                class="product-image"
                loading="eager"
                decoding="async"
                fetchpriority="high"
              />
              <div class="front-sweep"></div>
            </div>
            <div class="product-frame" style="--battery-mask: url('${ASSETS.batteryImg}')">
              <img
                src="${ASSETS.batteryImg}"
                alt="باتری خودرویی TURBOmax آذر باتری"
                class="product-image"
                loading="eager"
                decoding="async"
                fetchpriority="high"
              />
              <div class="terminal-highlights" aria-hidden="true"></div>
              <div class="product-sweep" aria-hidden="true"></div>
            </div>
          </div>
        </div>

        <div class="hero-lower">
          <p class="hero-persian-copy">
            قدرتی که مسیر را ادامه میدهد.
          </p>
          <div class="hero-ctas">
            <a href="/finder" class="cta-btn cta-primary">
              پیدا کردن باتری من
            </a>
            <a href="/products" class="cta-btn cta-secondary">
              مشاهده محصولات
            </a>
          </div>
        </div>
      </div>

      <footer class="hero-footer">
        <a
          href="#home-location-bar"
          class="scroll-indicator"
          aria-label="رفتن به بخش نمایندگی و موجودی"
        >
          <span class="scroll-label">اسکرول</span>
          <span class="scroll-track" aria-hidden="true">
            <span class="scroll-pulse"></span>
          </span>
        </a>
      </footer>
    </section>

    <div class="home-after-hero">
      <div class="home-after-hero-backdrop" aria-hidden="true">
        <video
          class="home-after-hero-video"
          id="home-content-bg-video"
          muted
          loop
          playsinline
          preload="metadata"
        >
          <source src="${ASSETS.homeContentBgVideo}" type="video/mp4" />
        </video>
        <div class="home-after-hero-shade"></div>
      </div>
      <div class="home-after-hero-content">

    <!-- ==================== LIVE LOCATION BAR ==================== -->
    <div class="location-strip" id="home-location-bar">
      <div class="location-strip-inner">
        <div class="location-summary" id="home-loc-summary"></div>
        <div class="location-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="home-gps-btn">
            ${icons.crosshair({ size: 15 })}
            مکان‌یابی دقیق (GPS)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" id="home-city-btn">
            ${icons.pin({ size: 15 })}
            تغییر شهر
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== BOLD NEAREST DEALER PREVIEW ==================== -->
    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">ارسال مستقیم از <span class="accent">نزدیک‌ترین</span> نمایندگی</h2>
            <p class="section-lead">
              موجودی و سفارش شما به صورت لحظه‌ای به نزدیک‌ترین نمایندگی مجاز آذر باتری متصل است.
            </p>
          </div>
          <a href="/dealers" class="btn btn-secondary btn-sm">
            ${icons.navigation({ size: 15 })}
            مشاهده نقشه کامل و همه شعب
          </a>
        </div>

        <div class="home-dealer-grid">
          <div id="home-dealer-spotlight"></div>
          <div class="home-quick-finder" id="home-quick-finder">
            <h3 class="quick-finder-title">انتخاب سریع بر اساس خودرو</h3>
            <p class="quick-finder-sub">مدل خودروی خود را انتخاب کنید تا به صفحه سازگاری کامل بروید.</p>
            <div class="field-group">
              <label class="field-label" for="home-make">شرکت سازنده</label>
              <select class="field-select" id="home-make"></select>
            </div>
            <div class="field-group">
              <label class="field-label" for="home-model">مدل خودرو</label>
              <select class="field-select" id="home-model"></select>
            </div>
            <a href="/finder" class="btn btn-primary" id="home-finder-go">
              مشاهده باتری‌های سازگار
              ${icons.arrowLeft({ size: 16 })}
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== FEATURED IN-STOCK PRODUCTS ==================== -->
    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="home-catalog-title">پیشنهادهای آماده ارسال</h2>
            <p class="section-lead" id="home-catalog-sub"></p>
          </div>
        </div>

        <div class="catalog-grid home-featured-grid" id="home-products-grid">
          <div class="page-loading">در حال دریافت موجودی زنده از پایگاه داده...</div>
        </div>
        <div class="home-products-action">
          <a href="/products" class="btn btn-secondary">
            مشاهده تمامی محصولات
            ${icons.arrowLeft({ size: 16 })}
          </a>
        </div>
      </div>
    </section>

    <!-- ==================== OEM TRUST & WARRANTY STRIP ==================== -->
    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="about-layout">
          <div>
            <h2 class="section-title">تولید صنعتی <span class="accent">آذر باتری</span> از ۱۳۷۸</h2>
            <p class="about-body">
              گروه صنعتی آذر باتری ارومیه تامین‌کننده اصلی باتری شرکت‌های ایران‌خودرو، سایپا و ماموت است و با ۷ برند تخصصی در رده‌های سواری، سنگین، صنعتی (UPS) و موتورسیکلت در سراسر کشور فعالیت می‌کند.
            </p>
            <div class="inline-cta-row">
              <a href="/about" class="btn btn-secondary">داستان شرکت و کارخانه</a>
              <a href="/warranty" class="btn btn-ghost">استعلام و فعال‌سازی گارانتی</a>
            </div>
          </div>

          <div class="about-pillars">
            <div class="pillar-row">
              <span class="pillar-icon">${icons.store({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">اتصال مستقیم به شبکه نمایندگان</h3>
                <p class="pillar-desc">سفارش شما بی‌واسطه به نزدیک‌ترین شعبه فعال شهر ارجاع و موجودی از همان شعبه کسر می‌شود.</p>
              </div>
            </div>
            <div class="pillar-row">
              <span class="pillar-icon">${icons.wrench({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">نصب سیار و کسر باتری فرسوده</h3>
                <p class="pillar-desc">امکان تحویل حضوری یا اعزام نصاب مجاز در محل به همراه محاسبه شفاف تخفیف داغی.</p>
              </div>
            </div>
            <div class="pillar-row">
              <span class="pillar-icon">${icons.shield({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">گارانتی دیجیتال آنی</h3>
                <p class="pillar-desc">بلافاصله پس از ثبت سفارش یا خرید حضوری، کد گارانتی در سامانه قابل استعلام و فعال‌سازی است.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
      </div>
    </div>
  `;

  const heroHeader = container.querySelector<HTMLElement>('.hero-header');
  const headerSlot = container.parentElement?.querySelector<HTMLDivElement>('#site-header-slot');
  if (!heroHeader || !headerSlot) {
    throw new Error('Home hero header slot not found');
  }
  headerSlot.append(heroHeader);

  const syncHeroHeader = () => {
    heroHeader.classList.toggle('is-compact', window.scrollY > 24);
  };
  window.addEventListener('scroll', syncHeroHeader, { passive: true });
  syncHeroHeader();

  // Hero background video + pointer lighting (preserved exact behavior)
  const heroEl = container.querySelector<HTMLElement>('#hero')!;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const bgVideo = container.querySelector<HTMLVideoElement>('#hero-bg-video');
  if (bgVideo && prefersReducedMotion) bgVideo.pause();
  else if (bgVideo) bgVideo.play().catch(() => {});

  const homeContentVideo = container.querySelector<HTMLVideoElement>('#home-content-bg-video');
  const homeAfterHero = container.querySelector<HTMLElement>('.home-after-hero');
  let isHomeBackgroundActive = false;
  let syncHomeContentVideo: (() => void) | null = null;
  if (homeContentVideo && homeAfterHero) {
    syncHomeContentVideo = () => {
      const shouldBeActive =
        heroEl.getBoundingClientRect().bottom <= 0 &&
        homeAfterHero.getBoundingClientRect().bottom > 0;
      if (shouldBeActive === isHomeBackgroundActive) return;

      isHomeBackgroundActive = shouldBeActive;
      homeAfterHero.classList.toggle('is-background-active', shouldBeActive);
      if (!shouldBeActive || prefersReducedMotion) {
        homeContentVideo.pause();
        return;
      }

      void homeContentVideo.play().catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'NotAllowedError')) {
          console.error('Unable to play the homepage background video', error);
        }
      });
    };

    window.addEventListener('scroll', syncHomeContentVideo, { passive: true });
    window.addEventListener('resize', syncHomeContentVideo);
    syncHomeContentVideo();
  }

  const onPointerMove = (event: PointerEvent) => {
    const rect = heroEl.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    heroEl.style.setProperty('--pointer-x', `${x.toFixed(2)}%`);
    heroEl.style.setProperty('--pointer-y', `${y.toFixed(2)}%`);
  };
  if (!prefersReducedMotion && supportsHover) {
    heroEl.addEventListener('pointermove', onPointerMove, { passive: true });
  }

  const onMagneticPointerMove = (event: PointerEvent) => {
    if (prefersReducedMotion || !supportsHover || event.pointerType !== 'mouse') return;
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-magnetic]');
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const maxOffset = 6;
    const x = Math.max(-maxOffset, Math.min(maxOffset, (event.clientX - (rect.left + rect.width / 2)) * 0.12));
    const y = Math.max(-maxOffset, Math.min(maxOffset, (event.clientY - (rect.top + rect.height / 2)) * 0.12));
    button.style.setProperty('--magnetic-x', `${x.toFixed(2)}px`);
    button.style.setProperty('--magnetic-y', `${y.toFixed(2)}px`);
  };

  const onMagneticPointerOut = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-magnetic]');
    if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
    button.style.setProperty('--magnetic-x', '0px');
    button.style.setProperty('--magnetic-y', '0px');
  };

  function renderLocationDependent(): void {
    if (disposed) return;
    const s = getState();
    const active = s.activeDealer;

    const summary = container.querySelector<HTMLDivElement>('#home-loc-summary');
    if (summary) {
      summary.innerHTML = `
        <span class="location-source-badge is-${s.location.source}">
          <span class="dot"></span>
          ${escapeHtml(getSourceLabel(s.location.source))}
        </span>
        <span>شهر فعال: <strong class="location-city-strong">${escapeHtml(s.location.cityName)}</strong></span>
        ${
          active
            ? `<span class="location-dealer-link">نزدیک‌ترین شعبه: <strong>${escapeHtml(active.name)}</strong> <span class="tabular">(${formatDistanceKm(active.distanceKm)})</span></span>`
            : ''
        }
      `;
    }

    const spotlight = container.querySelector<HTMLDivElement>('#home-dealer-spotlight');
    if (spotlight && active) {
      const links = getDealerMapLinks(active);
      spotlight.innerHTML = `
        <article class="nearest-dealer-card">
          <div class="nearest-card-top">
            <span class="nearest-pill">${icons.pin({ size: 13 })} ${active.isNearest ? 'نزدیک‌ترین نمایندگی به شما' : 'نمایندگی انتخاب‌شده'}</span>
            <span class="status-chip ${active.isOpenNow ? '' : 'is-closed'}">${active.isOpenNow ? 'اکنون باز است' : 'اکنون بسته است'}</span>
          </div>
          <h3 class="nearest-dealer-name">${escapeHtml(active.name)}</h3>
          <p class="nearest-dealer-address">${escapeHtml(active.address)}</p>
          <div class="nearest-dealer-meta">
            <span class="tabular">${icons.navigation({ size: 14 })} فاصله: <strong>${formatDistanceKm(active.distanceKm)}</strong></span>
            <span>${icons.clock({ size: 14 })} ${escapeHtml(active.workingHours)}</span>
            <span class="tabular">${icons.store({ size: 14 })} ${toPersianDigits(active.inStockProductCount)} مدل موجود</span>
          </div>
          <div class="nearest-card-actions">
            <div class="card-action-pair">
              <a href="/products" class="btn btn-primary" style="flex:1;">
                مشاهده موجودی این شعبه
                ${icons.arrowLeft({ size: 16 })}
              </a>
              <a href="/dealers" class="btn btn-secondary">نقشه تعاملی</a>
            </div>
            <div class="routing-links">
              <a href="tel:${escapeHtml(active.phone)}" class="routing-link tabular">${icons.phone({ size: 14 })} تماس</a>
              <a href="${links.neshan}" target="_blank" rel="noopener noreferrer" class="routing-link">نشان</a>
              <a href="${links.balad}" target="_blank" rel="noopener noreferrer" class="routing-link">بلد</a>
              <a href="${links.google}" target="_blank" rel="noopener noreferrer" class="routing-link">گوگل‌مپ</a>
            </div>
          </div>
        </article>
      `;
    }

    const title = container.querySelector<HTMLHeadingElement>('#home-catalog-title');
    const sub = container.querySelector<HTMLParagraphElement>('#home-catalog-sub');
    if (title && active) {
      title.innerHTML = `موجودی آماده ارسال از <span class="accent">${escapeHtml(active.name)}</span>`;
    }
    if (sub && active) {
      sub.textContent = `${active.cityName} · ${active.address}`;
    }
  }

  function renderFinderSelects(): void {
    const makeSel = container.querySelector<HTMLSelectElement>('#home-make');
    const modelSel = container.querySelector<HTMLSelectElement>('#home-model');
    const goLink = container.querySelector<HTMLAnchorElement>('#home-finder-go');
    if (!makeSel || !modelSel || !goLink || makesCache.length === 0) return;

    const currentMake = makeSel.value || makesCache[0].id;
    if (makeSel.options.length === 0) {
      makeSel.innerHTML = makesCache
        .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nameFa)} (${escapeHtml(m.origin)})</option>`)
        .join('');
    }
    makeSel.value = currentMake;

    const filteredModels = modelsCache.filter((m) => m.makeId === currentMake);
    modelSel.innerHTML = filteredModels
      .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nameFa)}</option>`)
      .join('');
    const chosenModel = modelSel.value || filteredModels[0]?.id || '';
    goLink.href = chosenModel
      ? `/finder?make=${encodeURIComponent(currentMake)}&model=${encodeURIComponent(chosenModel)}`
      : '/finder';
  }

  async function loadData(): Promise<void> {
    const s = getState();
    try {
      const [prodRes, vehRes] = await Promise.all([
        api.getProducts({
          lat: s.location.lat,
          lng: s.location.lng,
          dealerId: s.activeDealer?.id,
        }),
        api.getVehicles({
          lat: s.location.lat,
          lng: s.location.lng,
          dealerId: s.activeDealer?.id,
        }),
      ]);
      if (disposed) return;
      productsCache = prodRes.products;
      makesCache = vehRes.makes;
      modelsCache = vehRes.models;

      const featured = productsCache.slice(0, 3);
      const grid = container.querySelector<HTMLDivElement>('#home-products-grid');
      if (grid) {
        grid.innerHTML = featured.map(renderHomeProductCard).join('');
      }
      renderFinderSelects();
      renderLocationDependent();
    } catch {
      const grid = container.querySelector<HTMLDivElement>('#home-products-grid');
      if (grid) {
        grid.innerHTML = `<div class="catalog-empty"><p>ارتباط با سرور موجودی برقرار نشد. لطفاً دوباره تلاش کنید.</p></div>`;
      }
    }
  }

  const onClick = (e: Event) => {
    const target = e.target as HTMLElement;
    if (target.closest('#home-city-btn')) {
      openLocationModal();
      return;
    }
    if (target.closest('#home-gps-btn')) {
      void triggerBrowserGps(target.closest('#home-gps-btn') as HTMLButtonElement);
      return;
    }
    const addBtn = target.closest<HTMLElement>('[data-add-cart]');
    if (addBtn) {
      const product = productsCache.find((p) => p.id === addBtn.dataset.addCart);
      if (product) {
        const res = addProductToCart(product);
        if (res.ok) showToast(`${product.nameFa} به سبد خرید اضافه شد.`, 'success');
        else if (res.reason === 'max_stock')
          showToast(`حداکثر موجودی این شعبه (${toPersianDigits(res.qty ?? 0)} عدد) در سبد است.`, 'warning');
      }
      return;
    }
    const swBtn = target.closest<HTMLElement>('[data-switch-dealer]');
    if (swBtn) {
      void selectActiveDealer(swBtn.dataset.switchDealer!).then(() => {
        showToast(`شعبه سفارش تغییر یافت: ${getState().activeDealer?.name ?? ''}`, 'success');
      });
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'home-make') {
      renderFinderSelects();
    } else if (t.id === 'home-model') {
      const makeSel = container.querySelector<HTMLSelectElement>('#home-make');
      const modelSel = container.querySelector<HTMLSelectElement>('#home-model');
      const goLink = container.querySelector<HTMLAnchorElement>('#home-finder-go');
      if (makeSel && modelSel && goLink) {
        goLink.href = `/finder?make=${encodeURIComponent(makeSel.value)}&model=${encodeURIComponent(modelSel.value)}`;
      }
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  if (supportsHover && !prefersReducedMotion) {
    container.addEventListener('pointermove', onMagneticPointerMove, { passive: true });
    container.addEventListener('pointerover', onMagneticPointerMove, { passive: true });
    container.addEventListener('pointerout', onMagneticPointerOut);
  }

  const unsub = subscribe((_, reason) => {
    if (reason === 'location' || reason === 'dealer' || reason === 'bootstrap') {
      renderLocationDependent();
      void loadData();
    }
  });

  renderLocationDependent();
  void loadData();

  return () => {
    disposed = true;
    unsub();
    window.removeEventListener('scroll', syncHeroHeader);
    if (syncHomeContentVideo) {
      window.removeEventListener('scroll', syncHomeContentVideo);
      window.removeEventListener('resize', syncHomeContentVideo);
    }
    homeContentVideo?.pause();
    heroHeader.remove();
    heroEl.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    container.removeEventListener('pointermove', onMagneticPointerMove);
    container.removeEventListener('pointerover', onMagneticPointerMove);
    container.removeEventListener('pointerout', onMagneticPointerOut);
  };
}
