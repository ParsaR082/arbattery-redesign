import type { Product } from '../types';
import { resolveProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  toPersianDigits,
} from '../utils/persian';
import {
  localizeBadge,
  localizeBrandFa,
  localizePolarity,
  localizeProductName,
  t,
} from '../i18n';

export function renderProductCard(product: Product): string {
  const stock = product.availableQty;
  const isLow = stock > 0 && stock <= 2;
  const name = localizeProductName(product.nameFa);
  const brandFa = localizeBrandFa(product.brandFa);
  const polarity = localizePolarity(product.polarity);
  const stockLabel =
    stock <= 0
      ? t('ناموجود در شعبه', 'غير متوفر في الفرع')
      : isLow
        ? t(`موجودی محدود (${toPersianDigits(stock)})`, `مخزون محدود (${toPersianDigits(stock)})`)
        : t(`موجود (${toPersianDigits(stock)} عدد)`, `متوفر (${toPersianDigits(stock)} قطعة)`);

  const alt = product.alternativeDealer;

  return `
    <article class="product-card" data-product-card="${escapeHtml(product.id)}">
      <div class="product-card-top">
        <span class="product-brand-tag">${escapeHtml(product.brand)} · ${escapeHtml(brandFa)}</span>
        <span class="stock-pill tabular ${stock <= 0 ? 'is-out' : isLow ? 'is-low' : ''}">
          ${stockLabel}
        </span>
      </div>

      <a href="/products/${escapeHtml(product.slug)}" class="product-card-media" aria-label="${t('جزئیات', 'تفاصيل')} ${escapeHtml(name)}">
        <img src="${escapeHtml(resolveProductImage(product))}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" />
      </a>

      <a href="/products/${escapeHtml(product.slug)}" class="product-card-name-link">
        <h3 class="product-card-name">${escapeHtml(name)}</h3>
      </a>

      <div class="product-card-specs tabular">
        <span>${toPersianDigits(product.amperage)} ${t('آمپر', 'أمبير')}</span>
        <span>${toPersianDigits(product.voltage)} ${t('ولت', 'فولت')}</span>
        <span>${t('قطب', 'قطب')} ${escapeHtml(polarity)}</span>
        <span>${toPersianDigits(product.warrantyMonths)} ${t('ماه گارانتی', 'شهراً ضمان')}</span>
      </div>

      <div class="product-card-pricing">
        <div class="price-row tabular">
          <span class="price-value">${formatPrice(product.basePrice)} <span class="price-unit">${t('تومان', 'تومان')}</span></span>
          <span class="price-scrap">${t('کسر داغی:', 'خصم القديمة:')} ${formatPrice(product.scrapDiscountAmount)}</span>
        </div>

        ${
          stock > 0
            ? `<div class="card-action-pair">
                <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-add-cart="${escapeHtml(product.id)}">
                  ${icons.cart({ size: 15 })}
                  ${t('افزودن به سبد', 'أضف إلى السلة')}
                </button>
                <a href="/products/${escapeHtml(product.slug)}" class="btn btn-secondary btn-sm">
                  ${t('جزئیات', 'التفاصيل')}
                </a>
              </div>`
            : alt
              ? `<div class="alt-dealer-box">
                  <span>${t('موجود در', 'متوفر لدى')} <strong>${escapeHtml(alt.name)}</strong> (${formatDistanceKm(alt.distanceKm)})</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(alt.id)}">
                    ${t('تغییر به این شعبه', 'التبديل إلى هذا الفرع')}
                  </button>
                </div>`
              : `<button type="button" class="btn btn-secondary btn-sm" disabled>${t('در شبکه نمایندگان ناموجود', 'غير متوفر لدى شبكة الوكلاء')}</button>`
        }
      </div>
    </article>
  `;
}

export function renderHomeProductCard(product: Product): string {
  const stock = product.availableQty;
  const isLow = stock > 0 && stock <= 2;
  const name = localizeProductName(product.nameFa);
  const brandFa = localizeBrandFa(product.brandFa);
  const badge = localizeBadge(product.badge);
  const stockLabel =
    stock <= 0
      ? t('ناموجود در شعبه', 'غير متوفر في الفرع')
      : isLow
        ? t(`موجودی محدود (${toPersianDigits(stock)})`, `مخزون محدود (${toPersianDigits(stock)})`)
        : t(`موجود (${toPersianDigits(stock)} عدد)`, `متوفر (${toPersianDigits(stock)} قطعة)`);
  const alt = product.alternativeDealer;

  return `
    <article class="home-featured-card" data-product-card="${escapeHtml(product.id)}">
      <a
        href="/products/${escapeHtml(product.slug)}"
        class="home-featured-media"
        aria-label="${t('جزئیات', 'تفاصيل')} ${escapeHtml(name)}"
      >
        <span class="home-featured-stock stock-pill tabular ${stock <= 0 ? 'is-out' : isLow ? 'is-low' : ''}">
          ${stockLabel}
        </span>
        <span class="home-featured-price tabular" aria-label="${t('قیمت', 'السعر')} ${formatPrice(product.basePrice)} ${t('تومان', 'تومان')}">
          <strong>${formatPrice(product.basePrice)}</strong>
          <small>${t('تومان', 'تومان')}</small>
        </span>
        <img
          class="home-featured-image"
          src="${escapeHtml(resolveProductImage(product))}"
          alt="${escapeHtml(name)}"
          loading="eager"
          decoding="async"
        />
      </a>

      <div class="home-featured-details">
        <div class="home-featured-copy">
          <div class="home-featured-brand">
            <span>${escapeHtml(brandFa)}</span>
            ${badge ? `<span class="home-featured-badge">${escapeHtml(badge)}</span>` : ''}
          </div>
          <a href="/products/${escapeHtml(product.slug)}" class="home-featured-title-link">
            <h3 class="home-featured-title">${escapeHtml(name)}</h3>
          </a>
          <p class="home-featured-description">${escapeHtml(product.description)}</p>
          <span class="home-featured-scrap tabular">
            ${t('کسر داغی:', 'خصم البطارية القديمة:')} ${formatPrice(product.scrapDiscountAmount)} ${t('تومان', 'تومان')}
          </span>
        </div>

        <span class="home-featured-divider" aria-hidden="true"></span>

        <ul class="home-featured-facts tabular" aria-label="${t('مشخصات باتری', 'مواصفات البطارية')}">
          <li>
            <span>${t('ظرفیت', 'السعة')}</span>
            <strong>${toPersianDigits(product.amperage)} ${t('آمپر', 'أمبير')}</strong>
          </li>
          <li>
            <span>${t('جریان استارت', 'تيار البدء')}</span>
            <strong>${toPersianDigits(product.cca)} CCA</strong>
          </li>
          <li>
            <span>${t('گارانتی', 'الضمان')}</span>
            <strong>${toPersianDigits(product.warrantyMonths)} ${t('ماه', 'شهراً')}</strong>
          </li>
        </ul>
      </div>

      <div class="home-featured-action">
        ${
          stock > 0
            ? `<button type="button" class="btn btn-primary home-featured-add" data-magnetic data-add-cart="${escapeHtml(product.id)}">
                ${icons.cart({ size: 16 })}
                ${t('افزودن به سبد خرید', 'أضف إلى سلة التسوق')}
              </button>`
            : alt
              ? `<div class="home-featured-alt">
                  <span>${t('موجود در', 'متوفر لدى')} ${escapeHtml(alt.name)} (${formatDistanceKm(alt.distanceKm)})</span>
                  <button type="button" class="btn btn-secondary home-featured-add" data-magnetic data-switch-dealer="${escapeHtml(alt.id)}">
                    ${t('تغییر نمایندگی', 'تغيير الوكيل')}
                  </button>
                </div>`
              : `<button type="button" class="btn btn-secondary home-featured-add" disabled>
                  ${t('در شبکه نمایندگان ناموجود', 'غير متوفر لدى شبكة الوكلاء')}
                </button>`
        }
      </div>
    </article>
  `;
}
