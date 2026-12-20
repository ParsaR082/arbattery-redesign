import type { Product } from '../types';
import { getProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  toPersianDigits,
} from '../utils/persian';

export function renderProductCard(product: Product): string {
  const stock = product.availableQty;
  const isLow = stock > 0 && stock <= 2;
  const stockLabel =
    stock <= 0
      ? 'ناموجود در شعبه'
      : isLow
        ? `موجودی محدود (${toPersianDigits(stock)})`
        : `موجود (${toPersianDigits(stock)} عدد)`;

  const alt = product.alternativeDealer;

  return `
    <article class="product-card" data-product-card="${escapeHtml(product.id)}">
      <div class="product-card-top">
        <span class="product-brand-tag">${escapeHtml(product.brand)} · ${escapeHtml(product.brandFa)}</span>
        <span class="stock-pill tabular ${stock <= 0 ? 'is-out' : isLow ? 'is-low' : ''}">
          ${stockLabel}
        </span>
      </div>

      <a href="/products/${escapeHtml(product.slug)}" class="product-card-media" aria-label="جزئیات ${escapeHtml(product.nameFa)}">
        <img src="${getProductImage(product.imageVariant)}" alt="${escapeHtml(product.nameFa)}" loading="eager" decoding="async" />
      </a>

      <a href="/products/${escapeHtml(product.slug)}" class="product-card-name-link">
        <h3 class="product-card-name">${escapeHtml(product.nameFa)}</h3>
      </a>

      <div class="product-card-specs tabular">
        <span>${toPersianDigits(product.amperage)} آمپر</span>
        <span>${toPersianDigits(product.voltage)} ولت</span>
        <span>قطب ${escapeHtml(product.polarity)}</span>
        <span>${toPersianDigits(product.warrantyMonths)} ماه گارانتی</span>
      </div>

      <div class="product-card-pricing">
        <div class="price-row tabular">
          <span class="price-value">${formatPrice(product.basePrice)} <span class="price-unit">تومان</span></span>
          <span class="price-scrap">کسر داغی: ${formatPrice(product.scrapDiscountAmount)}</span>
        </div>

        ${
          stock > 0
            ? `<div class="card-action-pair">
                <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-add-cart="${escapeHtml(product.id)}">
                  ${icons.cart({ size: 15 })}
                  افزودن به سبد
                </button>
                <a href="/products/${escapeHtml(product.slug)}" class="btn btn-secondary btn-sm">
                  جزئیات
                </a>
              </div>`
            : alt
              ? `<div class="alt-dealer-box">
                  <span>موجود در <strong>${escapeHtml(alt.name)}</strong> (${formatDistanceKm(alt.distanceKm)})</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(alt.id)}">
                    تغییر به این شعبه
                  </button>
                </div>`
              : `<button type="button" class="btn btn-secondary btn-sm" disabled>در شبکه نمایندگان ناموجود</button>`
        }
      </div>
    </article>
  `;
}
