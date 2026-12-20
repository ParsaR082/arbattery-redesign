import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, subscribe } from '../state/store';
import type { Product, ProductCategory } from '../types';
import { ASSETS, getProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  CATEGORY_LABELS,
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  toPersianDigits,
} from '../utils/persian';
import { renderProductCard } from '../components/productCard';
import { openLocationModal } from '../components/shell';
import { showToast } from '../components/toast';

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

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:18px;">
          <div>
            <h1 class="section-title">محصولات و موجودی <span class="accent">آذر باتری</span></h1>
            <p class="section-lead" id="prod-dealer-lead">در حال دریافت موجودی نزدیک‌ترین نمایندگی...</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prod-change-city">
            ${icons.pin({ size: 15 })}
            تغییر شهر / نمایندگی
          </button>
        </div>

        <div class="flagship-band">
          <div class="flagship-copy">
            <h2 class="flagship-title">TURBOmax ۶۶ آمپر — پرچمدار استارت مطمئن</h2>
            <p class="flagship-desc">
              ساخته‌شده با صفحات کلسیمی ضدسولفاته، طراحی کاملاً سیلد (اتمی) و مقاوم در برابر دمای بالا و سرمای صبحگاهی.
            </p>
            <div class="flagship-specs">
              <span>${icons.bolt({ size: 16 })} <strong class="tabular">۵۸۰ CCA</strong> جریان استارت سرد</span>
              <span>${icons.shield({ size: 16 })} <strong class="tabular">۱۸ ماه</strong> گارانتی تعویض</span>
              <span>${icons.recycle({ size: 16 })} <strong class="tabular">${formatPrice(820000)}</strong> تومان کسر داغی</span>
            </div>
            <div class="inline-cta-row">
              <a href="/products/turbomax-66ah" class="btn btn-primary">
                مشاهده مشخصات و مقایسه شعب
                ${icons.arrowLeft({ size: 16 })}
              </a>
            </div>
          </div>

          <div class="flagship-media">
            <img src="${ASSETS.batteryImg}" alt="باتری توربومکس ۶۶ آمپر" class="flagship-img" id="prod-flagship-img" />
            <div class="angle-switcher" role="group" aria-label="تغییر زاویه نمایش باتری">
              <button type="button" class="angle-btn is-active" data-angle="hero34">سه‌رخ</button>
              <button type="button" class="angle-btn" data-angle="front">روبرو</button>
              <button type="button" class="angle-btn" data-angle="side">بغل</button>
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
              <input type="text" class="city-search-input" id="prod-search" value="${escapeHtml(search)}" placeholder="جستجوی مدل، برند یا آمپر..." />
            </div>

            <select class="filter-select" id="prod-brand" aria-label="فیلتر برند">
              <option value="all">همه برندها</option>
              <option value="TURBOmax">TURBOmax</option>
              <option value="Azar">آذر</option>
              <option value="Sulifan">سولیفان</option>
              <option value="Yak">یاک</option>
              <option value="Vigor">ویگور</option>
              <option value="Zeus">زئوس</option>
              <option value="Filtron">فیلترون</option>
            </select>

            <select class="filter-select" id="prod-amp" aria-label="فیلتر آمپراژ">
              <option value="all">همه آمپراژها</option>
              <option value="small">تا ۵۵ آمپر</option>
              <option value="mid">۶۰ تا ۶۶ آمپر</option>
              <option value="high">۷۰ تا ۷۴ آمپر</option>
              <option value="heavy">۱۰۰ تا ۲۰۰ آمپر</option>
            </select>

            <select class="filter-select" id="prod-sort" aria-label="مرتب‌سازی">
              <option value="featured">پیشنهاد ویژه</option>
              <option value="price_asc">ارزان‌ترین</option>
              <option value="price_desc">گران‌ترین</option>
              <option value="amp_asc">کمترین آمپر</option>
              <option value="amp_desc">بیشترین آمپر</option>
            </select>
          </div>
        </div>

        <label class="stock-toggle-inline">
          <input type="checkbox" id="prod-instock" ${inStockOnly ? 'checked' : ''} />
          <span>فقط محصولات موجود در شعبه فعال را نمایش بده</span>
        </label>

        <div class="catalog-grid" id="prod-grid">
          <div class="page-loading">در حال بارگذاری محصولات...</div>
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
        ${CATEGORY_LABELS[cat]}
      </button>
    `,
      )
      .join('');
    (container.querySelector('#prod-brand') as HTMLSelectElement).value = brand;
    (container.querySelector('#prod-amp') as HTMLSelectElement).value = ampRange;
    (container.querySelector('#prod-sort') as HTMLSelectElement).value = sort;
  }

  async function loadProducts(): Promise<void> {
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
      if (disposed) return;
      products = res.products;
      const lead = container.querySelector<HTMLParagraphElement>('#prod-dealer-lead');
      if (lead && res.activeDealer) {
        lead.innerHTML = `موجودی زنده از <strong>${escapeHtml(res.activeDealer.name)}</strong> (${escapeHtml(res.activeDealer.cityName)} · ${formatDistanceKm(res.activeDealer.distanceKm)}) — ${toPersianDigits(products.length)} محصول نمایش داده شد.`;
      }
      if (!grid) return;
      if (products.length === 0) {
        grid.innerHTML = `
          <div class="catalog-empty">
            <p>محصولی مطابق با فیلترهای انتخاب‌شده یافت نشد.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="prod-reset">
              ${icons.refresh({ size: 14 })}
              بازنشانی فیلترها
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
    const angleBtn = t.closest<HTMLElement>('[data-angle]');
    if (angleBtn) {
      const img = container.querySelector<HTMLImageElement>('#prod-flagship-img')!;
      img.style.opacity = '0.25';
      window.setTimeout(() => {
        img.src = getProductImage(angleBtn.dataset.angle as Product['imageVariant']);
        img.style.opacity = '1';
      }, 120);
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
