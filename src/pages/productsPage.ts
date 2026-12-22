import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, subscribe } from '../state/store';
import type { Product, ProductCategory } from '../types';
import { ASSETS, resolveProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  getCategoryLabel,
  toPersianDigits,
} from '../utils/persian';
import { renderProductCard } from '../components/productCard';
import { openLocationModal } from '../components/shell';
import { showToast } from '../components/toast';
import { isAr, localizeProductName, t } from '../i18n';

export function renderProductsPage(container: HTMLElement, query: URLSearchParams): () => void {
  let disposed = false;
  let products: Product[] = [];
  let category: 'all' | ProductCategory = (query.get('category') as ProductCategory) || 'all';
  let brand = query.get('brand') || 'all';
  let ampRange = query.get('amp') || 'all';
  let sort = 'featured';
  let inStockOnly = false;
  let search = query.get('q') || '';
  let searchTimer = 0;
  let loadSeq = 0;
  let flagshipGallery: string[] = [];

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:18px;">
          <div>
            <h1 class="section-title">${t('محصولات و موجودی <span class="accent">آذر باتری</span>', 'المنتجات ومخزون <span class="accent">آذر باتري</span>')}</h1>
            <p class="section-lead" id="prod-dealer-lead">${t('در حال دریافت موجودی نزدیک‌ترین نمایندگی...', 'جارٍ جلب مخزون أقرب وكيل...')}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prod-change-city">
            ${icons.pin({ size: 15 })}
            ${t('تغییر شهر / نمایندگی', 'تغيير المدينة / الوكيل')}
          </button>
        </div>

        <div class="flagship-band" id="prod-flagship-band">
          <div class="flagship-copy">
            <h2 class="flagship-title" id="prod-flagship-title">${t('TURBOmax ۶۶ آمپر — پرچمدار استارت مطمئن', 'TURBOmax 66 أمبير — الطراز الرائد للتشغيل الموثوق')}</h2>
            <p class="flagship-desc" id="prod-flagship-desc">
              ${t('در حال دریافت مشخصات پرچمدار از پایگاه داده...', 'جارٍ جلب مواصفات الطراز الرائد من قاعدة البيانات...')}
            </p>
            <div class="flagship-specs" id="prod-flagship-specs">
              <span>${icons.bolt({ size: 16 })} <strong class="tabular">${toPersianDigits(580)} CCA</strong> ${t('جریان استارت سرد', 'تيار البدء البارد')}</span>
              <span>${icons.shield({ size: 16 })} <strong class="tabular">${toPersianDigits(18)} ${t('ماه', 'شهراً')}</strong> ${t('گارانتی تعویض', 'ضمان استبدال')}</span>
              <span>${icons.recycle({ size: 16 })} <strong class="tabular">${formatPrice(820000)}</strong> ${t('تومان کسر داغی', 'تومان خصم القديمة')}</span>
            </div>
            <div class="inline-cta-row">
              <a href="/products/turbomax-66ah" class="btn btn-primary" id="prod-flagship-link">
                ${t('مشاهده مشخصات و مقایسه شعب', 'عرض المواصفات ومقارنة الفروع')}
                ${icons.arrowLeft({ size: 16 })}
              </a>
            </div>
          </div>

          <div class="flagship-media">
            <img src="${ASSETS.batteryImg}" alt="${t('باتری توربومکس ۶۶ آمپر', 'بطارية توربومكس 66 أمبير')}" class="flagship-img" id="prod-flagship-img" />
            <div class="angle-switcher" id="prod-flagship-angles" role="group" aria-label="${t('تغییر زاویه نمایش باتری', 'تغيير زاوية عرض البطارية')}">
              <button type="button" class="angle-btn is-active" data-angle-idx="0">${t('نمای ۱', 'زاوية 1')}</button>
              <button type="button" class="angle-btn" data-angle-idx="1">${t('نمای ۲', 'زاوية 2')}</button>
              <button type="button" class="angle-btn" data-angle-idx="2">${t('نمای ۳', 'زاوية 3')}</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian" style="padding-top:36px;">
      <div class="section-inner">
        <div class="catalog-toolbar">
          <div class="category-tabs" id="prod-cat-tabs" role="tablist"></div>
          <div class="filter-selects">
            <div class="city-search-wrap" style="min-width:220px;">
              ${icons.search({ size: 15 })}
              <input type="text" class="city-search-input" id="prod-search" value="${escapeHtml(search)}" placeholder="${t('جستجوی مدل، برند یا آمپر...', 'ابحث عن الطراز أو العلامة أو الأمبير...')}" />
            </div>

            <select class="filter-select" id="prod-brand" aria-label="${t('فیلتر برند', 'تصفية العلامة التجارية')}">
              <option value="all">${t('همه برندها', 'جميع العلامات')}</option>
              <option value="TURBOmax">TURBOmax</option>
              <option value="Azar">${t('آذر', 'آذر')}</option>
              <option value="Sulifan">${t('سولیفان', 'سوليفان')}</option>
              <option value="Yak">${t('یاک', 'ياك')}</option>
              <option value="Vigor">${t('ویگور', 'فيغور')}</option>
              <option value="Zeus">${t('زئوس', 'زيوس')}</option>
              <option value="Filtron">${t('فیلترون', 'فيلترون')}</option>
            </select>

            <select class="filter-select" id="prod-amp" aria-label="${t('فیلتر آمپراژ', 'تصفية السعة')}">
              <option value="all">${t('همه آمپراژها', 'جميع السعات')}</option>
              <option value="small">${t('تا ۵۵ آمپر', 'حتى 55 أمبير')}</option>
              <option value="mid">${t('۶۰ تا ۶۶ آمپر', '60 إلى 66 أمبير')}</option>
              <option value="high">${t('۷۰ تا ۹۰ آمپر', '70 إلى 90 أمبير')}</option>
              <option value="heavy">${t('۱۰۰ تا ۲۲۰ آمپر', '100 إلى 220 أمبير')}</option>
            </select>

            <select class="filter-select" id="prod-sort" aria-label="${t('مرتب‌سازی', 'الترتيب')}">
              <option value="featured">${t('پیشنهاد ویژه', 'الأكثر تميزاً')}</option>
              <option value="price_asc">${t('ارزان‌ترین', 'الأقل سعراً')}</option>
              <option value="price_desc">${t('گران‌ترین', 'الأعلى سعراً')}</option>
              <option value="amp_asc">${t('کمترین آمپر', 'الأقل سعة')}</option>
              <option value="amp_desc">${t('بیشترین آمپر', 'الأعلى سعة')}</option>
            </select>
          </div>
        </div>

        <label class="stock-toggle-inline">
          <input type="checkbox" id="prod-instock" ${inStockOnly ? 'checked' : ''} />
          <span>${t('فقط محصولات موجود در شعبه فعال را نمایش بده', 'عرض المنتجات المتوفرة في الفرع النشط فقط')}</span>
        </label>

        <div class="catalog-grid" id="prod-grid">
          <div class="page-loading">${t('در حال بارگذاری محصولات...', 'جارٍ تحميل المنتجات...')}</div>
        </div>
      </div>
    </section>
  `;

  function renderTabs(): void {
    const tabs: Array<'all' | ProductCategory> = ['all', 'passenger', 'heavy', 'ups', 'moto'];
    const el = container.querySelector<HTMLDivElement>('#prod-cat-tabs');
    if (!el) return;
    el.innerHTML = tabs
      .map(
        (cat) => `
      <button type="button" role="tab" aria-selected="${category === cat}" class="category-tab ${category === cat ? 'is-active' : ''}" data-cat="${cat}">
        ${getCategoryLabel(cat)}
      </button>
    `,
      )
      .join('');
    const brandSel = container.querySelector<HTMLSelectElement>('#prod-brand');
    const cfgBrands = getState().siteConfig?.brands;
    if (brandSel && cfgBrands && cfgBrands.length > 0 && brandSel.options.length <= 8) {
      brandSel.innerHTML =
        `<option value="all">${t('همه برندها', 'جميع العلامات')}</option>` +
        cfgBrands
          .map(
            (b) =>
              `<option value="${escapeHtml(b.brandEn)}">${escapeHtml(isAr() ? b.nameAr : b.nameFa)}</option>`,
          )
          .join('');
    }
    if (brandSel) brandSel.value = brand;
    (container.querySelector('#prod-amp') as HTMLSelectElement).value = ampRange;
    (container.querySelector('#prod-sort') as HTMLSelectElement).value = sort;
  }

  function renderFlagshipFromDb(items: Product[]): void {
    const flagship = items.find((p) => p.id === 'turbomax-66') ?? items.find((p) => p.isFeatured);
    if (!flagship) return;
    const titleEl = container.querySelector<HTMLHeadingElement>('#prod-flagship-title');
    const descEl = container.querySelector<HTMLParagraphElement>('#prod-flagship-desc');
    const specsEl = container.querySelector<HTMLDivElement>('#prod-flagship-specs');
    const linkEl = container.querySelector<HTMLAnchorElement>('#prod-flagship-link');
    const imgEl = container.querySelector<HTMLImageElement>('#prod-flagship-img');
    const anglesEl = container.querySelector<HTMLDivElement>('#prod-flagship-angles');

    if (titleEl) titleEl.textContent = `${localizeProductName(flagship.nameFa)} — ${t('پرچمدار استارت مطمئن', 'الطراز الرائد للتشغيل الموثوق')}`;
    if (descEl) descEl.textContent = flagship.description;
    if (linkEl) linkEl.href = `/products/${encodeURIComponent(flagship.slug)}`;
    if (specsEl) {
      specsEl.innerHTML = `
        ${flagship.cca > 0 ? `<span>${icons.bolt({ size: 16 })} <strong class="tabular">${toPersianDigits(flagship.cca)} CCA</strong> ${t('جریان استارت سرد', 'تيار البدء البارد')}</span>` : ''}
        <span>${icons.shield({ size: 16 })} <strong class="tabular">${toPersianDigits(flagship.warrantyMonths)} ${t('ماه', 'شهراً')}</strong> ${t('گارانتی تعویض', 'ضمان استبدال')}</span>
        <span>${icons.recycle({ size: 16 })} <strong class="tabular">${formatPrice(flagship.scrapDiscountAmount)}</strong> ${t('تومان کسر داغی', 'تومان خصم القديمة')}</span>
      `;
    }
    flagshipGallery =
      flagship.galleryUrls && flagship.galleryUrls.length > 0
        ? flagship.galleryUrls
        : [resolveProductImage(flagship)];
    if (imgEl) {
      imgEl.src = flagshipGallery[0];
      imgEl.alt = localizeProductName(flagship.nameFa);
    }
    if (anglesEl) {
      anglesEl.innerHTML = flagshipGallery
        .map(
          (_, idx) => `
          <button type="button" class="angle-btn ${idx === 0 ? 'is-active' : ''}" data-angle-idx="${idx}">
            ${t('نمای', 'زاوية')} ${toPersianDigits(idx + 1)}
          </button>
        `,
        )
        .join('');
    }
  }

  async function loadProducts(): Promise<void> {
    const seq = ++loadSeq;
    const s = getState();
    renderTabs();
    const grid = container.querySelector<HTMLDivElement>('#prod-grid');
    try {
      const res = await api.getProducts({
        lat: s.location.lat,
        lng: s.location.lng,
        dealerId: s.activeDealer?.id,
        category,
        brand,
        ampRange,
        inStockOnly,
        search,
        sort,
      });
      if (disposed || seq !== loadSeq) return;
      products = res.products;
      if (flagshipGallery.length === 0) {
        renderFlagshipFromDb(products);
      }
      const lead = container.querySelector<HTMLParagraphElement>('#prod-dealer-lead');
      if (lead && res.activeDealer) {
        lead.innerHTML = t(
          `موجودی زنده از <strong>${escapeHtml(res.activeDealer.name)}</strong> (${escapeHtml(res.activeDealer.cityName)} · ${formatDistanceKm(res.activeDealer.distanceKm)}) — ${toPersianDigits(products.length)} محصول نمایش داده شد.`,
          `المخزون المباشر من <strong>${escapeHtml(res.activeDealer.name)}</strong> (${escapeHtml(res.activeDealer.cityName)} · ${formatDistanceKm(res.activeDealer.distanceKm)}) — تم عرض ${toPersianDigits(products.length)} منتج.`,
        );
      }
      if (!grid) return;
      if (products.length === 0) {
        grid.innerHTML = `
          <div class="catalog-empty">
            <p>${t('محصولی مطابق با فیلترهای انتخاب‌شده یافت نشد.', 'لم يتم العثور على منتجات مطابقة للفلاتر المختارة.')}</p>
            <button type="button" class="btn btn-secondary btn-sm" id="prod-reset">
              ${icons.refresh({ size: 14 })}
              ${t('بازنشانی فیلترها', 'إعادة ضبط الفلاتر')}
            </button>
          </div>
        `;
        return;
      }
      grid.innerHTML = products.map(renderProductCard).join('');
    } catch {
      if (grid) {
        grid.innerHTML = `<div class="catalog-empty"><p>دریافت محصولات از سرور انجام نشد.</p></div>`;
      }
    }
  }

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#prod-change-city')) {
      openLocationModal();
      return;
    }
    const catBtn = t.closest<HTMLElement>('[data-cat]');
    if (catBtn) {
      category = catBtn.dataset.cat as 'all' | ProductCategory;
      void loadProducts();
      return;
    }
    if (t.closest('#prod-reset')) {
      category = 'all';
      brand = 'all';
      ampRange = 'all';
      inStockOnly = false;
      search = '';
      (container.querySelector('#prod-search') as HTMLInputElement).value = '';
      (container.querySelector('#prod-instock') as HTMLInputElement).checked = false;
      void loadProducts();
      return;
    }
    const angleBtn = t.closest<HTMLElement>('[data-angle-idx]');
    if (angleBtn) {
      const idx = Number(angleBtn.dataset.angleIdx);
      const nextUrl = flagshipGallery[idx];
      const img = container.querySelector<HTMLImageElement>('#prod-flagship-img');
      if (img && nextUrl) {
        img.style.opacity = '0.25';
        window.setTimeout(() => {
          img.src = nextUrl;
          img.style.opacity = '1';
        }, 120);
      }
      container.querySelectorAll('.angle-btn').forEach((b) => b.classList.remove('is-active'));
      angleBtn.classList.add('is-active');
      return;
    }
    const addBtn = t.closest<HTMLElement>('[data-add-cart]');
    if (addBtn) {
      const product = products.find((p) => p.id === addBtn.dataset.addCart);
      if (product) {
        const res = addProductToCart(product);
        if (res.ok) showToast(`${product.nameFa} به سبد خرید اضافه شد.`, 'success');
        else if (res.reason === 'max_stock')
          showToast(`حداکثر موجودی این شعبه (${toPersianDigits(res.qty ?? 0)} عدد) در سبد است.`, 'warning');
      }
      return;
    }
    const swBtn = t.closest<HTMLElement>('[data-switch-dealer]');
    if (swBtn) {
      void selectActiveDealer(swBtn.dataset.switchDealer!).then(() => {
        showToast(`شعبه سفارش تغییر یافت: ${getState().activeDealer?.name ?? ''}`, 'success');
      });
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'prod-brand') brand = (t as HTMLSelectElement).value;
    else if (t.id === 'prod-amp') ampRange = (t as HTMLSelectElement).value;
    else if (t.id === 'prod-sort') sort = (t as HTMLSelectElement).value;
    else if (t.id === 'prod-instock') inStockOnly = (t as HTMLInputElement).checked;
    else return;
    void loadProducts();
  };

  const onInput = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id !== 'prod-search') return;
    search = (t as HTMLInputElement).value;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void loadProducts(), 200);
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('input', onInput);

  const unsub = subscribe((_, reason) => {
    if (reason === 'location' || reason === 'dealer' || reason === 'bootstrap') {
      void loadProducts();
    }
  });

  void loadProducts();

  return () => {
    disposed = true;
    window.clearTimeout(searchTimer);
    unsub();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    container.removeEventListener('input', onInput);
  };
}
