import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, setScrapExchange, subscribe } from '../state/store';
import type { CompatibleVehicleRef, DealerStockRow, Product } from '../types';
import { getProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  getDealerMapLinks,
  toPersianDigits,
} from '../utils/persian';
import { navigateTo } from '../router';
import { showToast } from '../components/toast';

export function renderProductDetailPage(container: HTMLElement, slug: string): () => void {
  let disposed = false;
  let currentProduct: Product | null = null;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner" id="pdp-root">
        <div class="page-loading">در حال دریافت مشخصات کامل و موجودی شعب...</div>
      </div>
    </section>
  `;

  async function load(): Promise<void> {
    const s = getState();
    const root = container.querySelector<HTMLDivElement>('#pdp-root');
    if (!root) return;

    try {
      const data = await api.getProductDetail(slug, {
        lat: s.location.lat,
        lng: s.location.lng,
        dealerId: s.activeDealer?.id,
      });
      if (disposed) return;

      const p = data.product;
      const active = data.activeDealer;
      currentProduct = p;
      const withScrap = s.hasScrapExchange;
      const displayPrice = withScrap
        ? Math.max(0, p.basePrice - p.scrapDiscountAmount)
        : p.basePrice;

      root.innerHTML = `
        <nav class="breadcrumbs" aria-label="مسیر صفحه">
          <a href="/">صفحه اصلی</a>
          <span>/</span>
          <a href="/products">محصولات</a>
          <span>/</span>
          <span>${escapeHtml(p.nameFa)}</span>
        </nav>

        <div class="pdp-grid">
          <div class="pdp-gallery">
            <div class="pdp-stage">
              <img src="${getProductImage(p.imageVariant)}" alt="${escapeHtml(p.nameFa)}" id="pdp-main-img" />
            </div>
            <div class="angle-switcher" role="group" aria-label="زوایای محصول">
              <button type="button" class="angle-btn ${p.imageVariant === 'hero34' ? 'is-active' : ''}" data-pdp-angle="hero34">سه‌رخ</button>
              <button type="button" class="angle-btn ${p.imageVariant === 'front' ? 'is-active' : ''}" data-pdp-angle="front">روبرو</button>
              <button type="button" class="angle-btn ${p.imageVariant === 'side' ? 'is-active' : ''}" data-pdp-angle="side">بغل</button>
            </div>
          </div>

          <div class="pdp-info">
            <div class="pdp-meta-row">
              <span class="cap-tag">${escapeHtml(p.brand)} · ${escapeHtml(p.brandFa)}</span>
              <span class="cap-tag tabular">کد کالا: ${escapeHtml(p.sku)}</span>
              ${p.badge ? `<span class="nearest-pill">${escapeHtml(p.badge)}</span>` : ''}
            </div>

            <h1 class="pdp-title">${escapeHtml(p.nameFa)}</h1>
            <p class="pdp-desc">${escapeHtml(p.description)}</p>

            <ul class="pdp-highlights">
              ${p.highlights.map((h) => `<li>${icons.check({ size: 15 })}<span>${escapeHtml(h)}</span></li>`).join('')}
            </ul>

            <div class="pdp-buy-box">
              <div class="pdp-price-head">
                <div>
                  <div class="pdp-price-big tabular">${formatPrice(displayPrice)} <span>تومان</span></div>
                  <div class="pdp-price-note tabular">
                    ${withScrap ? `با احتساب کسر ${formatPrice(p.scrapDiscountAmount)} تومان باتری فرسوده` : 'قیمت بدون تحویل باتری فرسوده'}
                  </div>
                </div>
                <span class="stock-pill tabular ${p.availableQty <= 0 ? 'is-out' : p.availableQty <= 2 ? 'is-low' : ''}">
                  ${p.availableQty > 0 ? `موجود در شعبه (${toPersianDigits(p.availableQty)} عدد)` : 'ناموجود در شعبه فعال'}
                </span>
              </div>

              <label class="scrap-toggle">
                <input type="checkbox" id="pdp-scrap-check" ${withScrap ? 'checked' : ''} />
                <span>
                  <strong>محاسبه کسر باتری فرسوده (داغی)</strong>
                  <small style="display:block;color:var(--muted-silver);">مبلغ ${formatPrice(p.scrapDiscountAmount)} تومان کسر می‌شود.</small>
                </span>
              </label>

              ${
                p.availableQty > 0
                  ? `<div class="card-action-pair">
                      <button type="button" class="btn btn-primary" style="flex:1;" id="pdp-add-btn">
                        ${icons.cart({ size: 16 })}
                        افزودن به سبد خرید
                      </button>
                      <button type="button" class="btn btn-secondary" id="pdp-buynow-btn">خرید فوری</button>
                    </div>`
                  : p.alternativeDealer
                    ? `<div class="alt-dealer-box">
                        <span>این محصول در شعبه فعال ناموجود است، اما در <strong>${escapeHtml(p.alternativeDealer.name)}</strong> (${formatDistanceKm(p.alternativeDealer.distanceKm)}) موجود است.</span>
                        <button type="button" class="btn btn-primary btn-sm" data-switch-dealer="${escapeHtml(p.alternativeDealer.id)}">
                          انتخاب شعبه جایگزین و خرید
                        </button>
                      </div>`
                    : `<button type="button" class="btn btn-secondary" disabled>در شبکه نمایندگان ناموجود</button>`
              }

              <div class="pdp-dealer-ref">
                ${icons.pin({ size: 14 })}
                <span>ارسال از: <strong>${escapeHtml(active.name)}</strong> (${formatDistanceKm(active.distanceKm)})</span>
              </div>
            </div>
          </div>
        </div>

        <div class="pdp-sections-grid">
          <div class="spec-ledger">
            <h2 class="sub-section-title">مشخصات فنی</h2>
            <dl class="ledger-rows">
              <div><dt>برند سازنده</dt><dd>${escapeHtml(p.brand)} (${escapeHtml(p.brandFa)})</dd></div>
              <div><dt>ظرفیت اسمی</dt><dd class="tabular">${toPersianDigits(p.amperage)} آمپر ساعت</dd></div>
              <div><dt>ولتاژ</dt><dd class="tabular">${toPersianDigits(p.voltage)} ولت</dd></div>
              ${p.cca > 0 ? `<div><dt>جریان استارت سرد (CCA)</dt><dd class="tabular">${toPersianDigits(p.cca)} آمپر</dd></div>` : ''}
              <div><dt>جهت قطب</dt><dd>قطب ${escapeHtml(p.polarity)}</dd></div>
              <div><dt>ابعاد فیزیکی</dt><dd class="tabular" dir="ltr">${escapeHtml(p.dimensions)}</dd></div>
              <div><dt>مدت گارانتی</dt><dd class="tabular">${toPersianDigits(p.warrantyMonths)} ماه تعویض معتبر</dd></div>
            </dl>
          </div>

          <div class="spec-ledger">
            <h2 class="sub-section-title">خودروهای سازگار</h2>
            ${
              data.compatibleVehicles.length > 0
                ? `<div class="compat-chips">
                    ${data.compatibleVehicles
                      .map(
                        (v: CompatibleVehicleRef) => `
                      <a href="/finder?model=${encodeURIComponent(v.id)}" class="compat-chip">
                        ${icons.car({ size: 14 })}
                        <span>${escapeHtml(v.nameFa)}</span>
                        ${v.isUpgrade ? '<small>ارتقا</small>' : ''}
                      </a>
                    `,
                      )
                      .join('')}
                  </div>`
                : `<p style="color:var(--steel-gray);font-size:0.88rem;">مناسب کاربری‌های تجاری، صنعتی یا موتورسیکلت مطابق مشخصات فنی.</p>`
            }
          </div>
        </div>

        <div class="dealer-stock-table-wrap">
          <div class="section-head" style="margin-bottom:16px;">
            <h2 class="sub-section-title">موجودی زنده در نزدیک‌ترین نمایندگی‌ها</h2>
            <a href="/dealers" class="btn btn-ghost btn-sm">مشاهده نقشه کامل</a>
          </div>
          <div class="dealer-stock-list">
            ${data.dealerAvailability
              .map((row: DealerStockRow) => {
                const links = getDealerMapLinks({ lat: active.lat, lng: active.lng });
                void links;
                return `
                  <div class="dealer-stock-row ${row.isActive ? 'is-bold-row' : ''}">
                    <div>
                      <strong class="dealer-row-name">
                        ${escapeHtml(row.dealerName)}
                        ${row.isNearest ? '<span class="nearest-inline-tag">نزدیک‌ترین</span>' : ''}
                      </strong>
                      <div class="dealer-row-addr">${escapeHtml(row.address)}</div>
                    </div>
                    <div class="tabular dealer-stock-meta">
                      <span>${formatDistanceKm(row.distanceKm)}</span>
                      <span class="stock-pill ${row.stockQty <= 0 ? 'is-out' : row.stockQty <= 2 ? 'is-low' : ''}">
                        ${row.stockQty > 0 ? `${toPersianDigits(row.stockQty)} عدد` : 'ناموجود'}
                      </span>
                      ${
                        row.isActive
                          ? '<span class="active-branch-text">شعبه فعال</span>'
                          : `<button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(row.dealerId)}">انتخاب شعبه</button>`
                      }
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } catch {
      root.innerHTML = `
        <div class="catalog-empty">
          <p>محصول درخواستی یافت نشد.</p>
          <a href="/products" class="btn btn-primary btn-sm">بازگشت به کاتالوگ محصولات</a>
        </div>
      `;
    }
  }

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    const angleBtn = t.closest<HTMLElement>('[data-pdp-angle]');
    if (angleBtn) {
      const img = container.querySelector<HTMLImageElement>('#pdp-main-img')!;
      img.style.opacity = '0.25';
      window.setTimeout(() => {
        img.src = getProductImage(angleBtn.dataset.pdpAngle as Product['imageVariant']);
        img.style.opacity = '1';
      }, 120);
      container.querySelectorAll('[data-pdp-angle]').forEach((b) => b.classList.remove('is-active'));
      angleBtn.classList.add('is-active');
      return;
    }

    if (t.closest('#pdp-add-btn') && currentProduct) {
      const res = addProductToCart(currentProduct);
      if (res.ok) showToast(`${currentProduct.nameFa} به سبد خرید اضافه شد.`, 'success');
      else if (res.reason === 'max_stock')
        showToast(`حداکثر موجودی این شعبه (${toPersianDigits(res.qty ?? 0)} عدد) در سبد است.`, 'warning');
      return;
    }

    if (t.closest('#pdp-buynow-btn') && currentProduct) {
      const res = addProductToCart(currentProduct);
      if (res.ok || res.reason === 'max_stock') {
        navigateTo('/checkout');
      }
      return;
    }

    const sw = t.closest<HTMLElement>('[data-switch-dealer]');
    if (sw) {
      void selectActiveDealer(sw.dataset.switchDealer!).then(() => {
        showToast(`شعبه فعال تغییر کرد: ${getState().activeDealer?.name ?? ''}`, 'success');
      });
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'pdp-scrap-check') {
      setScrapExchange((t as HTMLInputElement).checked);
      void load();
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);

  const unsub = subscribe((_, reason) => {
    if (reason === 'location' || reason === 'dealer' || reason === 'bootstrap') {
      void load();
    }
  });

  void load();

  return () => {
    disposed = true;
    unsub();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
  };
}
