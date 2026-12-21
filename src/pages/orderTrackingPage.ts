import { ApiError, api } from '../services/api';
import { getDealerToken, getOrderStatusLabel } from '../state/store';
import { t } from '../i18n';
import type { OrderRecord, OrderStatus } from '../types';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatJalaliDate,
  formatPrice,
  getDealerMapLinks,
  toPersianDigits,
} from '../utils/persian';
import { navigateTo } from '../router';

function getStatusStepIndex(status: OrderStatus): number {
  if (status === 'PENDING_PAYMENT' || status === 'PAID') return 0;
  if (status === 'ASSIGNED_TO_DEALER') return 1;
  if (status === 'ACCEPTED_BY_DEALER') return 2;
  if (status === 'DISPATCHED' || status === 'READY_FOR_PICKUP') return 3;
  return 4;
}

function renderOrderView(order: OrderRecord): string {
  const stepIdx = getStatusStepIndex(order.status);
  const steps = [
    t('ثبت سفارش', 'تسجيل الطلب'),
    t('ارجاع به نمایندگی', 'الإحالة إلى الوكيل'),
    t('تایید شعبه', 'تأكيد الفرع'),
    order.fulfillmentType === 'pickup' ? t('آماده تحویل حضوری', 'جاهز للاستلام') : t('اعزام نصاب سیار', 'إرسال الفني'),
    t('تکمیل و گارانتی', 'الإتمام والضمان'),
  ];
  const links = getDealerMapLinks({ lat: order.dealerLat, lng: order.dealerLng });

  return `
    <div class="order-header-bar">
      <div>
        <div class="field-label">${t('شماره پیگیری سفارش', 'رقم متابعة الطلب')}</div>
        <div class="receipt-code tabular" dir="ltr">${escapeHtml(order.orderNumber)}</div>
      </div>
      <div class="order-header-meta">
        <span class="status-chip">${escapeHtml(getOrderStatusLabel(order.status))}</span>
        <span class="tabular" style="font-size:0.84rem;color:var(--steel-gray);">${t('تاریخ ثبت:', 'تاريخ التسجيل:')} ${escapeHtml(formatJalaliDate(order.createdAt))}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="ord-refresh-btn">
          ${icons.refresh({ size: 14 })}
          ${t('به‌روزرسانی وضعیت', 'تحديث الحالة')}
        </button>
      </div>
    </div>

    <div class="order-timeline" role="list" aria-label="مراحل پردازش سفارش">
      ${steps
        .map(
          (label, idx) => `
        <div class="timeline-step ${idx < stepIdx ? 'is-done' : idx === stepIdx ? 'is-current' : ''}" role="listitem">
          <span class="timeline-dot">${idx <= stepIdx ? icons.check({ size: 13 }) : ''}</span>
          <span class="timeline-label">${label}</span>
        </div>
      `,
        )
        .join('')}
    </div>

    <div class="checkout-grid">
      <div style="display:flex;flex-direction:column;gap:18px;">
        <article class="nearest-dealer-card">
          <div class="nearest-card-top">
            <span class="nearest-pill">${icons.pin({ size: 13 })} نمایندگی مجری سفارش شما</span>
            <span class="cap-tag tabular" dir="ltr">${escapeHtml(order.dealerCode)}</span>
          </div>
          <h2 class="nearest-dealer-name">${escapeHtml(order.dealerName)}</h2>
          <p class="nearest-dealer-address">${escapeHtml(order.dealerAddress)}</p>
          <div class="routing-links">
            <a href="tel:${escapeHtml(order.dealerPhone)}" class="routing-link tabular">
              ${icons.phone({ size: 14 })} ${toPersianDigits(order.dealerPhone)}
            </a>
            <a href="${links.neshan}" target="_blank" rel="noopener noreferrer" class="routing-link">نشان</a>
            <a href="${links.balad}" target="_blank" rel="noopener noreferrer" class="routing-link">بلد</a>
            <a href="${links.google}" target="_blank" rel="noopener noreferrer" class="routing-link">گوگل‌مپ</a>
          </div>
        </article>

        <div class="form-card">
          <h2 class="sub-section-title">اطلاعات تحویل و گارانتی دیجیتال</h2>
          ${
            order.isVerified === false
              ? `<form id="ord-verify-phone-form" class="dev-otp-hint" style="margin-bottom:14px;gap:10px;flex-wrap:wrap;">
                  <span style="font-size:0.84rem;">برای نمایش کامل نام، شماره تماس و آدرس تحویل، شماره موبایل ثبت‌شده در سفارش را تایید کنید:</span>
                  <div style="display:flex;gap:8px;width:100%;max-width:360px;">
                    <input type="tel" id="ord-verify-phone-input" class="field-input tabular" dir="ltr" placeholder="09141234567" required />
                    <button type="submit" class="btn btn-primary btn-sm">تایید</button>
                  </div>
                </form>`
              : ''
          }
          <dl class="ledger-rows">
            <div><dt>تحویل‌گیرنده</dt><dd>${escapeHtml(order.customerName)}</dd></div>
            <div><dt>شماره تماس</dt><dd class="tabular" dir="ltr">${escapeHtml(order.customerPhone)}</dd></div>
            <div><dt>روش تحویل</dt><dd>${order.fulfillmentType === 'pickup' ? 'تحویل حضوری در شعبه' : 'نصب و ارسال سیار در محل'}</dd></div>
            <div><dt>زمان‌بندی</dt><dd>${escapeHtml(order.deliverySlot)}</dd></div>
            <div><dt>آدرس تحویل</dt><dd>${escapeHtml(order.deliveryAddress)}</dd></div>
            <div><dt>روش پرداخت</dt><dd>${order.paymentMethod === 'online' ? 'پرداخت آنلاین' : 'پرداخت در محل (کارت‌خوان)'}</dd></div>
            ${order.notes ? `<div><dt>یادداشت</dt><dd>${escapeHtml(order.notes)}</dd></div>` : ''}
          </dl>

          <div class="warranty-link-box">
            <div>
              <strong>${icons.shield({ size: 16 })} کد گارانتی دیجیتال صادرشده</strong>
              <div class="tabular" dir="ltr" style="font-size:1.05rem;font-weight:800;margin-top:4px;">${escapeHtml(order.warrantyCode)}</div>
            </div>
            <a href="/warranty?code=${encodeURIComponent(order.warrantyCode)}" class="btn btn-primary btn-sm">
              مشاهده گواهی گارانتی
              ${icons.arrowLeft({ size: 14 })}
            </a>
          </div>
        </div>
      </div>

      <aside class="form-card">
        <h2 class="sub-section-title">اقلام فاکتور</h2>
        <div class="ledger-rows">
          ${order.items
            .map(
              (item) => `
            <div>
              <dt>${escapeHtml(item.nameFa)} × <span class="tabular">${toPersianDigits(item.quantity)}</span></dt>
              <dd class="tabular">${formatPrice(item.unitPrice * item.quantity)} تومان</dd>
            </div>
          `,
            )
            .join('')}
        </div>

        <div class="checkout-totals">
          <div class="summary-row tabular"><span>جمع محصولات:</span><span>${formatPrice(order.subtotal)} تومان</span></div>
          ${order.hasScrapExchange ? `<div class="summary-row is-discount tabular"><span>کسر باتری داغی:</span><span>− ${formatPrice(order.scrapDiscount)} تومان</span></div>` : ''}
          <div class="summary-row tabular"><span>هزینه ارسال و نصب:</span><span>${order.deliveryFee > 0 ? `${formatPrice(order.deliveryFee)} تومان` : 'رایگان'}</span></div>
          <div class="summary-row is-total tabular"><span>جمع کل فاکتور:</span><span>${formatPrice(order.totalAmount)} تومان</span></div>
        </div>
      </aside>
    </div>
  `;
}

export function renderOrderTrackingPage(
  container: HTMLElement,
  orderNumberParam?: string,
): () => void {
  let disposed = false;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">پیگیری <span class="accent">سفارش</span> و رسید نمایندگی</h1>
            <p class="section-lead">شماره سفارش خود را وارد کنید تا وضعیت تایید شعبه، آدرس نمایندگی مجری و کد گارانتی دیجیتال نمایش داده شود.</p>
          </div>
        </div>

        <form id="ord-lookup-form" class="ord-lookup-bar">
          <input
            type="text"
            class="field-input tabular"
            id="ord-lookup-input"
            dir="ltr"
            value="${escapeHtml(orderNumberParam ?? '')}"
            placeholder="مثلاً AZR-123456"
            required
          />
          <button type="submit" class="btn btn-primary" id="ord-lookup-btn">
            ${icons.search({ size: 16 })}
            پیگیری سفارش
          </button>
        </form>

        <div id="ord-result-area"></div>
      </div>
    </section>
  `;

  async function loadOrder(orderNumber: string, phone?: string): Promise<void> {
    const target = container.querySelector<HTMLDivElement>('#ord-result-area');
    if (!target) return;
    target.innerHTML = `<div class="page-loading">در حال دریافت اطلاعات سفارش...</div>`;
    try {
      const res = await api.getOrder(orderNumber, {
        phone,
        dealerToken: getDealerToken(),
      });
      if (disposed) return;
      target.innerHTML = renderOrderView(res.order);
    } catch (err) {
      if (disposed) return;
      const msg = err instanceof ApiError ? err.message : 'دریافت اطلاعات سفارش انجام نشد.';
      target.innerHTML = `
        <div class="catalog-empty">
          ${icons.alert({ size: 28 })}
          <p>${escapeHtml(msg)}</p>
        </div>
      `;
    }
  }

  const onSubmit = (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.id === 'ord-verify-phone-form' && orderNumberParam) {
      e.preventDefault();
      const phone = (container.querySelector('#ord-verify-phone-input') as HTMLInputElement).value.trim();
      if (phone) void loadOrder(orderNumberParam, phone);
      return;
    }
    if (form.id !== 'ord-lookup-form') return;
    e.preventDefault();
    const code = (container.querySelector('#ord-lookup-input') as HTMLInputElement).value.trim();
    if (!code) return;
    navigateTo(`/orders/${encodeURIComponent(code)}`);
  };

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#ord-refresh-btn') && orderNumberParam) {
      void loadOrder(orderNumberParam);
    }
  };

  container.addEventListener('submit', onSubmit);
  container.addEventListener('click', onClick);

  if (orderNumberParam) {
    void loadOrder(orderNumberParam);
  } else {
    container.querySelector<HTMLDivElement>('#ord-result-area')!.innerHTML = `
      <div class="catalog-empty">
        ${icons.store({ size: 32 })}
        <p>برای مشاهده رسید، شماره پیگیری سفارش خود را در کادر بالا وارد کنید.</p>
        <a href="/products" class="btn btn-secondary btn-sm">مشاهده محصولات و ثبت سفارش جدید</a>
      </div>
    `;
  }

  return () => {
    disposed = true;
    container.removeEventListener('submit', onSubmit);
    container.removeEventListener('click', onClick);
  };
}
