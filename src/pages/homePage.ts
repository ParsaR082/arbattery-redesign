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
import { isAr, localizeOrigin, renderLangSwitcher, t } from '../i18n';

function getSourceLabel(source: string): string {
  if (source === 'gps') return t('موقعیت دقیق (GPS)', 'موقع دقيق (GPS)');
  if (source === 'manual') return t('شهر انتخاب‌شده', 'المدينة المختارة');
  if (source === 'saved') return t('انتخاب ذخیره‌شده', 'الاختيار المحفوظ');
  if (source === 'ip') return t('تشخیص از IP', 'تحديد عبر IP');
  return t('موقعیت پیش‌فرض', 'الموقع الافتراضي');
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
          ${renderLangSwitcher()}
          <button
            type="button"
            class="header-location-pill"
            data-open-location
            aria-label="${t('تغییر شهر یا موقعیت مکانی', 'تغيير المدينة أو الموقع')}"
          >
            <span class="header-location-dot" data-loc-dot></span>
            <span data-loc-city>${escapeHtml(getState().location.cityName)}</span>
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
      </header>

      <div class="hero-stage">
        <div class="hero-centerpiece">
          <h1 class="hero-headline-wrap">
            ${
              isAr()
                ? `<span class="headline-flank flank-right"><span class="accent-red">القوة</span> التي</span>
                   <span class="headline-flank flank-left"><span class="accent-red">تحركك</span> للأمام.</span>`
                : `<span class="headline-flank flank-right"><span class="ghodrat-split">قدرتی</span> که شما را</span>
                   <span class="headline-flank flank-left">به <span class="accent-red">حرکت</span> درمی‌آورد.</span>`
            }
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
            ${t('قدرتی که مسیر را ادامه میدهد.', 'القوة التي تواصل الطريق.')}
          </p>
          <div class="hero-ctas">
            <a href="/finder" class="cta-btn cta-primary">
              ${t('پیدا کردن باتری من', 'ابحث عن بطاريتي')}
            </a>
            <a href="/products" class="cta-btn cta-secondary">
              ${t('مشاهده محصولات', 'عرض المنتجات')}
            </a>
          </div>
        </div>
      </div>

      <footer class="hero-footer">
        <a
          href="#home-location-bar"
          class="scroll-indicator"
          aria-label="${t('رفتن به بخش نمایندگی و موجودی', 'الانتقال إلى قسم الوكلاء والمخزون')}"
        >
          <span class="scroll-label">${t('اسکرول', 'تمرير')}</span>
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
            ${t('مکان‌یابی دقیق (GPS)', 'تحديد الموقع بدقة (GPS)')}
          </button>
          <button type="button" class="btn btn-ghost btn-sm" id="home-city-btn">
            ${icons.pin({ size: 15 })}
            ${t('تغییر شهر', 'تغيير المدينة')}
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== BOLD NEAREST DEALER PREVIEW ==================== -->
    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('ارسال مستقیم از <span class="accent">نزدیک‌ترین</span> نمایندگی', 'الشحن المباشر من <span class="accent">أقرب</span> وكيل')}</h2>
            <p class="section-lead">
              ${t('موجودی و سفارش شما به صورت لحظه‌ای به نزدیک‌ترین نمایندگی مجاز آذر باتری متصل است.', 'مخزونك وطلبك متصلان لحظياً بأقرب وكيل معتمد لآذر باتري.')}
            </p>
          </div>
          <a href="/dealers" class="btn btn-secondary btn-sm">
            ${icons.navigation({ size: 15 })}
            ${t('مشاهده نقشه کامل و همه شعب', 'عرض الخريطة الكاملة وجميع الفروع')}
          </a>
        </div>

        <div class="home-dealer-grid">
          <div id="home-dealer-spotlight"></div>
          <div class="home-quick-finder" id="home-quick-finder">
            <h3 class="quick-finder-title">${t('انتخاب سریع بر اساس خودرو', 'الاختيار السريع حسب السيارة')}</h3>
            <p class="quick-finder-sub">${t('مدل خودروی خود را انتخاب کنید تا به صفحه سازگاری کامل بروید.', 'اختر طراز سيارتك للانتقال إلى صفحة التوافق الكامل.')}</p>
            <div class="field-group">
              <label class="field-label" for="home-make">${t('شرکت سازنده', 'الشركة المصنعة')}</label>
              <select class="field-select" id="home-make"></select>
            </div>
            <div class="field-group">
              <label class="field-label" for="home-model">${t('مدل خودرو', 'طراز السيارة')}</label>
              <select class="field-select" id="home-model"></select>
            </div>
            <a href="/finder" class="btn btn-primary" id="home-finder-go">
              ${t('مشاهده باتری‌های سازگار', 'عرض البطاريات المتوافقة')}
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
            <h2 class="section-title" id="home-catalog-title">${t('پیشنهادهای آماده ارسال', 'عروض جاهزة للشحن')}</h2>
            <p class="section-lead" id="home-catalog-sub"></p>
          </div>
        </div>

        <div class="catalog-grid home-featured-grid" id="home-products-grid">
          <div class="page-loading">${t('در حال دریافت موجودی زنده از پایگاه داده...', 'جارٍ جلب المخزون المباشر من قاعدة البيانات...')}</div>
        </div>
        <div class="home-products-action">
          <a href="/products" class="btn btn-secondary home-products-cta" data-magnetic="strong">
            <span>${t('مشاهده تمامی محصولات', 'عرض جميع المنتجات')}</span>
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
            <h2 class="section-title">${t('تولید صنعتی <span class="accent">آذر باتری</span> از ۱۳۷۸', 'التصنيع الصناعي في <span class="accent">آذر باتري</span> منذ 1999')}</h2>
            <p class="about-body">
              ${t(
                'هلدینگ آذر باتری ارومیه از سال ۱۳۷۸ با ظرفیت اولیه ۵۰ هزار باتری آغاز به کار کرد و امروز با بیش از ۱٬۰۰۰ فرصت شغلی مستقیم و غیرمستقیم و ظرفیت بیش از <strong>۱٫۵ میلیون باتری در سال</strong>، تأمین‌کننده اصلی ایران‌خودرو، سایپا و ماموت است.',
                'انطلقت مجموعة آذر باتري القابضة في أورمية عام 1999 بطاقة أولية بلغت 50 ألف بطارية، واليوم توفر أكثر من 1,000 فرصة عمل مباشرة وغير مباشرة وبطاقة إنتاجية تتجاوز <strong>1.5 مليون بطارية سنوياً</strong>، وهي المورد الرئيسي لإيران خودرو وسايبا وماموت.',
              )}
            </p>
            <div class="inline-cta-row">
              <a href="/about" class="btn btn-secondary">${t('داستان شرکت و هلدینگ', 'قصة الشركة والمجموعة')}</a>
              <a href="/warranty" class="btn btn-ghost">${t('استعلام و فعال‌سازی گارانتی', 'الاستعلام عن الضمان وتفعيله')}</a>
            </div>
          </div>

          <div class="about-pillars">
            <div class="pillar-row">
              <span class="pillar-icon">${icons.store({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">${t('تولید بیش از ۱٫۵ میلیون باتری در سال', 'إنتاج أكثر من 1.5 مليون بطارية سنوياً')}</h3>
                <p class="pillar-desc">${t('۷ برند تخصصی و ۱۰۲ محصول فعال در رده‌های سواری، سنگین و صنعتی (UPS) متصل به شبکه نمایندگان.', '7 علامات تجارية تخصصية و102 منتج نشط في فئات السياحية والثقيلة والصناعية (UPS) مرتبطة بشبكة الوكلاء.')}</p>
              </div>
            </div>
            <div class="pillar-row">
              <span class="pillar-icon">${icons.wrench({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">${t('واحد R&amp;D و تکنولوژی نانوکربن', 'وحدة البحث والتطوير وتقنية النانوكربون')}</h3>
                <p class="pillar-desc">${t('آزمایشگاه‌های شیمی، متالورژی، تست عملکرد و تزریق پلیمری در راستای استانداردهای ISO 9001:2015 و IATF 16949.', 'مختبرات الكيمياء وعلم المعادن واختبار الأداء والحقن البوليمري وفق معايير ISO 9001:2015 و IATF 16949.')}</p>
              </div>
            </div>
            <div class="pillar-row">
              <span class="pillar-icon">${icons.shield({ size: 18 })}</span>
              <div>
                <h3 class="pillar-title">${t('توسعه پایدار و مجتمع لیتیمی', 'التنمية المستدامة ومجمع الليثيوم')}</h3>
                <p class="pillar-desc">${t('بازیافت مسئولانه ضایعات باتری و سرمایه‌گذاری در خطوط باتری‌های لیتیمی، سدیمی و انرژی‌های پاک.', 'إعادة التدوير المسؤولة لمخلفات البطاريات والاستثمار في خطوط بطاريات الليثيوم والصوديوم والطاقة النظيفة.')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== OFFICIAL NEWS & ARTICLES STRIP ==================== -->
    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('تازه‌ترین <span class="accent">مقالات و اخبار</span> رسمی', 'أحدث <span class="accent">المقالات والأخبار</span> الرسمية')}</h2>
            <p class="section-lead">${t('گزیده مطالب فنی و رویدادهای نمایشگاهی برگرفته از وب‌سایت رسمی آذر باتری.', 'مختارات من المقالات الفنية وفعاليات المعارض من الموقع الرسمي لآذر باتري.')}</p>
          </div>
          <div class="location-actions">
            <a href="/news" class="btn btn-secondary btn-sm">${t('همه اخبار', 'جميع الأخبار')}</a>
            <a href="/articles" class="btn btn-ghost btn-sm">${t('همه مقالات', 'جميع المقالات')}</a>
          </div>
        </div>

        <div class="editorial-strip-grid" id="home-content-strip">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت اخبار و مقالات از پایگاه داده...', 'جارٍ تحميل الأخبار والمقالات من قاعدة البيانات...')}</div>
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
    const button = event.target.closest<HTMLElement>('[data-magnetic]');
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const isStrong = button.dataset.magnetic === 'strong';
    const maxOffset = isStrong ? 9 : 6;
    const strength = isStrong ? 0.2 : 0.12;
    const x = Math.max(-maxOffset, Math.min(maxOffset, (event.clientX - (rect.left + rect.width / 2)) * strength));
    const y = Math.max(-maxOffset, Math.min(maxOffset, (event.clientY - (rect.top + rect.height / 2)) * strength));
    button.style.setProperty('--magnetic-x', `${x.toFixed(2)}px`);
    button.style.setProperty('--magnetic-y', `${y.toFixed(2)}px`);
  };

  const onMagneticPointerOut = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('[data-magnetic]');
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
        <span>${t('شهر فعال:', 'المدينة النشطة:')} <strong class="location-city-strong">${escapeHtml(s.location.cityName)}</strong></span>
        ${
          active
            ? `<span class="location-dealer-link">${t('نزدیک‌ترین شعبه:', 'أقرب فرع:')} <strong>${escapeHtml(active.name)}</strong> <span class="tabular">(${formatDistanceKm(active.distanceKm)})</span></span>`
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
            <span class="nearest-pill">${icons.pin({ size: 13 })} ${active.isNearest ? t('نزدیک‌ترین نمایندگی به شما', 'أقرب وكيل إليك') : t('نمایندگی انتخاب‌شده', 'الوكيل المختار')}</span>
            <span class="status-chip ${active.isOpenNow ? '' : 'is-closed'}">${active.isOpenNow ? t('اکنون باز است', 'مفتوح الآن') : t('اکنون بسته است', 'مغلق الآن')}</span>
          </div>
          <h3 class="nearest-dealer-name">${escapeHtml(active.name)}</h3>
          <p class="nearest-dealer-address">${escapeHtml(active.address)}</p>
          <div class="nearest-dealer-meta">
            <span class="tabular">${icons.navigation({ size: 14 })} ${t('فاصله:', 'المسافة:')} <strong>${formatDistanceKm(active.distanceKm)}</strong></span>
            <span>${icons.clock({ size: 14 })} ${escapeHtml(active.workingHours)}</span>
            <span class="tabular">${icons.store({ size: 14 })} ${toPersianDigits(active.inStockProductCount)} ${t('مدل موجود', 'طراز متوفر')}</span>
          </div>
          <div class="nearest-card-actions">
            <div class="card-action-pair">
              <a href="/products" class="btn btn-primary" style="flex:1;">
                ${t('مشاهده موجودی این شعبه', 'عرض مخزون هذا الفرع')}
                ${icons.arrowLeft({ size: 16 })}
              </a>
              <a href="/dealers" class="btn btn-secondary">${t('نقشه تعاملی', 'الخريطة التفاعلية')}</a>
            </div>
            <div class="routing-links">
              <a href="tel:${escapeHtml(active.phone)}" class="routing-link tabular">${icons.phone({ size: 14 })} ${t('تماس', 'اتصال')}</a>
              <a href="${links.neshan}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('نشان', 'نشان')}</a>
              <a href="${links.balad}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('بلد', 'بلد')}</a>
              <a href="${links.google}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('گوگل‌مپ', 'خرائط جوجل')}</a>
            </div>
          </div>
        </article>
      `;
    }

    const title = container.querySelector<HTMLHeadingElement>('#home-catalog-title');
    const sub = container.querySelector<HTMLParagraphElement>('#home-catalog-sub');
    if (title && active) {
      title.innerHTML = t(
        `پرفروش‌ترین محصولات آماده ارسال از <span class="accent">${escapeHtml(active.name)}</span>`,
        `المنتجات الأكثر مبيعاً الجاهزة للشحن من <span class="accent">${escapeHtml(active.name)}</span>`,
      );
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
        .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nameFa)} (${escapeHtml(localizeOrigin(m.origin))})</option>`)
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

  let loadSeq = 0;

  async function loadData(): Promise<void> {
    const seq = ++loadSeq;
    const s = getState();
    try {
      const [prodRes, vehRes] = await Promise.all([
        api.getProducts({
          lat: s.location.lat,
          lng: s.location.lng,
          dealerId: s.activeDealer?.id,
          sort: 'featured',
          featuredOnly: true,
        }),
        api.getVehicles({
          lat: s.location.lat,
          lng: s.location.lng,
          dealerId: s.activeDealer?.id,
        }),
      ]);
      if (disposed || seq !== loadSeq) return;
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

  async function loadHomeContentStrip(): Promise<void> {
    const strip = container.querySelector<HTMLDivElement>('#home-content-strip');
    if (!strip) return;
    try {
      const [newsRes, artRes] = await Promise.all([
        api.getContentList({ kind: 'news', limit: 2 }),
        api.getContentList({ kind: 'article', limit: 1 }),
      ]);
      if (disposed) return;
      const merged = [...artRes.items, ...newsRes.items].slice(0, 3);
      if (merged.length === 0) {
        strip.innerHTML = `<div class="catalog-empty" style="grid-column:1/-1;"><p>مطلبی ثبت نشده است.</p></div>`;
        return;
      }
      strip.innerHTML = merged
        .map((post) => {
          const isNews = post.kind === 'news';
          const href = `/${isNews ? 'news' : 'articles'}/${encodeURIComponent(post.slug)}`;
          return `
            <a href="${href}" class="brand-card editorial-card">
              <span class="cap-tag tabular" style="width:fit-content;">
                ${isNews ? t('خبر', 'خبر') : t('مقاله', 'مقال')}${post.publishedDate ? ` · ${escapeHtml(post.publishedDate)}` : ''}
              </span>
              <h3 class="editorial-title">${escapeHtml(post.title)}</h3>
              <span class="brand-card-link">${t('مطالعه متن کامل', 'قراءة النص الكامل')} ${icons.arrowLeft({ size: 14 })}</span>
            </a>
          `;
        })
        .join('');
    } catch {
      strip.innerHTML = `<div class="catalog-empty" style="grid-column:1/-1;"><p>دریافت اخبار و مقالات انجام نشد.</p></div>`;
    }
  }

  renderLocationDependent();
  void loadData();
  void loadHomeContentStrip();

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
