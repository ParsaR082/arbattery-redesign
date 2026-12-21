import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, setScrapExchange, subscribe } from '../state/store';
import type { CompatibleVehicleRef, DealerStockRow, Product } from '../types';
import { resolveProductImage } from '../utils/assets';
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
import {
  localizeBadge,
  localizeBrandFa,
  localizePolarity,
  localizeProductName,
  t,
} from '../i18n';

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
      const pName = localizeProductName(p.nameFa);
      const pBrandFa = localizeBrandFa(p.brandFa);
      const pBadge = localizeBadge(p.badge);
      const pPolarity = localizePolarity(p.polarity);
      const withScrap = s.hasScrapExchange;
      const displayPrice = withScrap
        ? Math.max(0, p.basePrice - p.scrapDiscountAmount)
        : p.basePrice;

      root.innerHTML = `
        <nav class="breadcrumbs" aria-label="${t('مسیر صفحه', 'مسار الصفحة')}">
          <a href="/">${t('صفحه اصلی', 'الرئيسية')}</a>
          <span>/</span>
          <a href="/products">${t('محصولات', 'المنتجات')}</a>
          <span>/</span>
          <span>${escapeHtml(pName)}</span>
        </nav>

        <div class="pdp-grid">
          <div class="pdp-gallery">
            <div class="pdp-stage" id="pdp-stage-box">
              <img src="${escapeHtml(p.galleryUrls?.[0] ?? resolveProductImage(p))}" alt="${escapeHtml(pName)}" id="pdp-main-img" />
            </div>
            ${
              (p.galleryUrls?.length ?? 0) > 1
                ? `<div class="angle-switcher pdp-gallery-thumbs" role="group" aria-label="${t('زوایای واقعی محصول', 'الزوايا الحقيقية للمنتج')}">
                    ${p.galleryUrls!
                      .map(
                        (url, idx) => `
                        <button type="button" class="angle-btn pdp-thumb-btn ${idx === 0 ? 'is-active' : ''}" data-pdp-gallery="${escapeHtml(url)}" aria-label="${t('نمای', 'زاوية')} ${toPersianDigits(idx + 1)}">
                          <img src="${escapeHtml(url)}" alt="${escapeHtml(pName)} — ${t('نمای', 'زاوية')} ${toPersianDigits(idx + 1)}" loading="lazy" />
                        </button>
                      `,
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>

          <div class="pdp-info">
            <div class="pdp-meta-row">
              <span class="cap-tag">${escapeHtml(p.brand)} · ${escapeHtml(pBrandFa)}</span>
              <span class="cap-tag tabular">${t('کد کالا:', 'رمز المنتج:')} ${escapeHtml(p.sku)}</span>
              ${pBadge ? `<span class="nearest-pill">${escapeHtml(pBadge)}</span>` : ''}
            </div>

            <h1 class="pdp-title">${escapeHtml(pName)}</h1>
            <p class="pdp-desc">${escapeHtml(p.description)}</p>

            <ul class="pdp-highlights">
              ${p.highlights.map((h) => `<li>${icons.check({ size: 15 })}<span>${escapeHtml(h)}</span></li>`).join('')}
            </ul>

            <div class="pdp-buy-box">
              <div class="pdp-price-head">
                <div>
                  <div class="pdp-price-big tabular">${formatPrice(displayPrice)} <span>${t('تومان', 'تومان')}</span></div>
                  <div class="pdp-price-note tabular">
                    ${
                      withScrap
                        ? t(
                            `با احتساب کسر ${formatPrice(p.scrapDiscountAmount)} تومان باتری فرسوده`,
                            `شامل خصم ${formatPrice(p.scrapDiscountAmount)} تومان للبطارية القديمة`,
                          )
                        : t('قیمت بدون تحویل باتری فرسوده', 'السعر بدون تسليم البطارية القديمة')
                    }
                  </div>
                </div>
                <span class="stock-pill tabular ${p.availableQty <= 0 ? 'is-out' : p.availableQty <= 2 ? 'is-low' : ''}">
                  ${
                    p.availableQty > 0
                      ? t(`موجود در شعبه (${toPersianDigits(p.availableQty)} عدد)`, `متوفر في الفرع (${toPersianDigits(p.availableQty)} قطعة)`)
                      : t('ناموجود در شعبه فعال', 'غير متوفر في الفرع النشط')
                  }
                </span>
              </div>

              <label class="scrap-toggle">
                <input type="checkbox" id="pdp-scrap-check" ${withScrap ? 'checked' : ''} />
                <span>
                  <strong>${t('محاسبه کسر باتری فرسوده (داغی)', 'احتساب خصم البطارية القديمة')}</strong>
                  <small style="display:block;color:var(--muted-silver);">${t(`مبلغ ${formatPrice(p.scrapDiscountAmount)} تومان کسر می‌شود.`, `يتم خصم مبلغ ${formatPrice(p.scrapDiscountAmount)} تومان.`)}</small>
                </span>
              </label>

              ${
                p.availableQty > 0
                  ? `<div class="card-action-pair">
                      <button type="button" class="btn btn-primary" style="flex:1;" id="pdp-add-btn">
                        ${icons.cart({ size: 16 })}
                        ${t('افزودن به سبد خرید', 'أضف إلى سلة التسوق')}
                      </button>
                      <button type="button" class="btn btn-secondary" id="pdp-buynow-btn">${t('خرید فوری', 'شراء فوري')}</button>
                    </div>`
                  : p.alternativeDealer
                    ? `<div class="alt-dealer-box">
                        <span>${t(
                          `این محصول در شعبه فعال ناموجود است، اما در <strong>${escapeHtml(p.alternativeDealer.name)}</strong> (${formatDistanceKm(p.alternativeDealer.distanceKm)}) موجود است.`,
                          `هذا المنتج غير متوفر في الفرع النشط، ولكنه متوفر لدى <strong>${escapeHtml(p.alternativeDealer.name)}</strong> (${formatDistanceKm(p.alternativeDealer.distanceKm)}).`,
                        )}</span>
                        <button type="button" class="btn btn-primary btn-sm" data-switch-dealer="${escapeHtml(p.alternativeDealer.id)}">
                          ${t('انتخاب شعبه جایگزین و خرید', 'اختيار الفرع البديل والشراء')}
                        </button>
                      </div>`
                    : `<button type="button" class="btn btn-secondary" disabled>${t('در شبکه نمایندگان ناموجود', 'غير متوفر لدى شبكة الوكلاء')}</button>`
              }

              <div class="pdp-dealer-ref">
                ${icons.pin({ size: 14 })}
                <span>${t('ارسال از:', 'الشحن من:')} <strong>${escapeHtml(active.name)}</strong> (${formatDistanceKm(active.distanceKm)})</span>
              </div>
            </div>
          </div>
        </div>

        <div class="pdp-sections-grid">
          <div class="spec-ledger">
            <h2 class="sub-section-title">${t('مشخصات فنی', 'المواصفات الفنية')}</h2>
            <dl class="ledger-rows">
              <div><dt>${t('برند سازنده', 'العلامة المصنعة')}</dt><dd>${escapeHtml(p.brand)} (${escapeHtml(pBrandFa)})</dd></div>
              <div><dt>${t('ظرفیت اسمی', 'السعة الاسمية')}</dt><dd class="tabular">${toPersianDigits(p.amperage)} ${t('آمپر ساعت', 'أمبير ساعة')}</dd></div>
              <div><dt>${t('ولتاژ', 'الجهد')}</dt><dd class="tabular">${toPersianDigits(p.voltage)} ${t('ولت', 'فولت')}</dd></div>
              ${p.cca > 0 ? `<div><dt>${t('جریان استارت سرد (CCA)', 'تيار البدء البارد (CCA)')}</dt><dd class="tabular">${toPersianDigits(p.cca)} ${t('آمپر', 'أمبير')}</dd></div>` : ''}
              <div><dt>${t('جهت قطب', 'اتجاه القطب')}</dt><dd>${t('قطب', 'قطب')} ${escapeHtml(pPolarity)}</dd></div>
              <div><dt>${t('ابعاد فیزیکی', 'الأبعاد الفيزيائية')}</dt><dd class="tabular" dir="ltr">${escapeHtml(p.dimensions)}</dd></div>
              <div><dt>${t('مدت گارانتی', 'مدة الضمان')}</dt><dd class="tabular">${toPersianDigits(p.warrantyMonths)} ${t('ماه تعویض معتبر', 'شهراً ضمان استبدال معتمد')}</dd></div>
            </dl>
          </div>

          <div class="spec-ledger">
            <h2 class="sub-section-title">${t('خودروهای سازگار', 'السيارات المتوافقة')}</h2>
            ${
              data.compatibleVehicles.length > 0
                ? `<div class="compat-chips">
                    ${data.compatibleVehicles
                      .map(
                        (v: CompatibleVehicleRef) => `
                      <a href="/finder?model=${encodeURIComponent(v.id)}" class="compat-chip">
                        ${icons.car({ size: 14 })}
                        <span>${escapeHtml(v.nameFa)}</span>
                        ${v.isUpgrade ? `<small>${t('ارتقا', 'ترقية')}</small>` : ''}
                      </a>
                    `,
                      )
                      .join('')}
                  </div>`
                : `<p style="color:var(--steel-gray);font-size:0.88rem;">${t('مناسب کاربری‌های تجاری، صنعتی یا موتورسیکلت مطابق مشخصات فنی.', 'مناسبة للاستخدامات التجارية أو الصناعية وفق المواصفات الفنية.')}</p>`
            }
          </div>
        </div>

        <div class="dealer-stock-table-wrap">
          <div class="section-head" style="margin-bottom:16px;">
            <h2 class="sub-section-title">${t('موجودی زنده در نزدیک‌ترین نمایندگی‌ها', 'المخزون المباشر لدى أقرب الوكلاء')}</h2>
            <a href="/dealers" class="btn btn-ghost btn-sm">${t('مشاهده نقشه کامل', 'عرض الخريطة الكاملة')}</a>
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
                        ${row.isNearest ? `<span class="nearest-inline-tag">${t('نزدیک‌ترین', 'الأقرب')}</span>` : ''}
                      </strong>
                      <div class="dealer-row-addr">${escapeHtml(row.address)}</div>
                    </div>
                    <div class="tabular dealer-stock-meta">
                      <span>${formatDistanceKm(row.distanceKm)}</span>
                      <span class="stock-pill ${row.stockQty <= 0 ? 'is-out' : row.stockQty <= 2 ? 'is-low' : ''}">
                        ${row.stockQty > 0 ? t(`${toPersianDigits(row.stockQty)} عدد`, `${toPersianDigits(row.stockQty)} قطعة`) : t('ناموجود', 'غير متوفر')}
                      </span>
                      ${
                        row.isActive
                          ? `<span class="active-branch-text">${t('شعبه فعال', 'الفرع النشط')}</span>`
                          : `<button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(row.dealerId)}">${t('انتخاب شعبه', 'اختيار الفرع')}</button>`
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
    const galleryBtn = t.closest<HTMLElement>('[data-pdp-gallery]');
    if (galleryBtn) {
      const img = container.querySelector<HTMLImageElement>('#pdp-main-img')!;
      const nextUrl = galleryBtn.dataset.pdpGallery!;
      img.style.opacity = '0.2';
      window.setTimeout(() => {
        img.src = nextUrl;
        img.style.opacity = '1';
      }, 120);
      container.querySelectorAll('[data-pdp-gallery]').forEach((b) => b.classList.remove('is-active'));
      galleryBtn.classList.add('is-active');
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
