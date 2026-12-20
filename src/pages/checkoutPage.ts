import { ApiError, api } from '../services/api';
import {
  clearCart,
  getCartTotals,
  getState,
  removeFromCart,
  setScrapExchange,
  subscribe,
  updateCartQty,
} from '../state/store';
import type { FulfillmentType, PaymentMethod } from '../types';
import { getProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  isValidIranMobile,
  normalizeIranPhone,
  toPersianDigits,
} from '../utils/persian';
import { navigateTo } from '../router';
import { openLocationModal } from '../components/shell';
import { showToast } from '../components/toast';

const DELIVERY_FEE = 150000;

export function renderCheckoutPage(container: HTMLElement): () => void {
  let fulfillmentType: FulfillmentType = 'onsite_install';
  let paymentMethod: PaymentMethod = 'online';
  let otpRequested = false;
  let devHintCode = '';

  let formDraft = {
    name: '',
    phone: '',
    address: '',
    slot: 'ارسال فوری (۲ تا ۳ ساعت آینده)',
    notes: '',
    otp: '',
  };

  function captureDraft(): void {
    const nameEl = container.querySelector<HTMLInputElement>('#chk-name');
    if (nameEl) formDraft.name = nameEl.value;
    const phoneEl = container.querySelector<HTMLInputElement>('#chk-phone');
    if (phoneEl) formDraft.phone = phoneEl.value;
    const addrEl = container.querySelector<HTMLInputElement>('#chk-address');
    if (addrEl) formDraft.address = addrEl.value;
    const slotEl = container.querySelector<HTMLSelectElement>('#chk-slot');
    if (slotEl) formDraft.slot = slotEl.value;
    const notesEl = container.querySelector<HTMLTextAreaElement>('#chk-notes');
    if (notesEl) formDraft.notes = notesEl.value;
    const otpEl = container.querySelector<HTMLInputElement>('#chk-otp-input');
    if (otpEl) formDraft.otp = otpEl.value;
  }

  function render(): void {
    captureDraft();
    const s = getState();
    const active = s.activeDealer;
    const totals = getCartTotals();
    const deliveryFee = fulfillmentType === 'onsite_install' ? DELIVERY_FEE : 0;
    const grandTotal = totals.totalBeforeDelivery + deliveryFee;

    if (s.cart.length === 0) {
      container.innerHTML = `
        <section class="inner-page-hero">
          <div class="section-inner">
            <h1 class="section-title" style="margin-bottom:24px;">تکمیل سفارش از <span class="accent">نزدیک‌ترین نمایندگی</span></h1>
            <div class="catalog-empty">
              ${icons.cart({ size: 40 })}
              <p>سبد خرید شما در حال حاضر خالی است.</p>
              <div class="inline-cta-row">
                <a href="/products" class="btn btn-primary">مشاهده محصولات و موجودی</a>
                <a href="/finder" class="btn btn-secondary">یافتن باتری بر اساس خودرو</a>
              </div>
            </div>
          </div>
        </section>
      `;
      return;
    }

    container.innerHTML = `
      <section class="inner-page-hero">
        <div class="section-inner">
          <nav class="breadcrumbs" aria-label="مسیر صفحه">
            <a href="/">صفحه اصلی</a>
            <span>/</span>
            <a href="/products">محصولات</a>
            <span>/</span>
            <span>ثبت و نهایی‌سازی سفارش</span>
          </nav>

          <h1 class="section-title" style="margin-bottom:28px;">تکمیل سفارش مستقیم از <span class="accent">نمایندگی</span></h1>

          <div class="checkout-grid">
            <form id="checkout-form" class="checkout-form-col">
              ${
                active
                  ? `<article class="nearest-dealer-card">
                      <div class="nearest-card-top">
                        <span class="nearest-pill">${icons.pin({ size: 13 })} نمایندگی مجری سفارش شما</span>
                        <span class="status-chip ${active.isOpenNow ? '' : 'is-closed'}">${active.isOpenNow ? 'اکنون باز است' : 'اکنون بسته است'}</span>
                      </div>
                      <h2 class="nearest-dealer-name">${escapeHtml(active.name)}</h2>
                      <p class="nearest-dealer-address">${escapeHtml(active.address)}</p>
                      <div class="nearest-dealer-meta">
                        <span class="tabular">${icons.navigation({ size: 14 })} فاصله: ${formatDistanceKm(active.distanceKm)}</span>
                        <span class="tabular">${icons.phone({ size: 14 })} ${toPersianDigits(active.phone)}</span>
                      </div>
                      <div class="inline-cta-row" style="margin-top:4px;">
                        <button type="button" class="btn btn-secondary btn-sm" id="chk-change-city">تغییر شهر</button>
                        <a href="/dealers" class="btn btn-ghost btn-sm">انتخاب شعبه دیگر از روی نقشه</a>
                      </div>
                    </article>`
                  : `<div class="catalog-empty"><p>در حال بارگذاری نمایندگی فعال...</p></div>`
              }

              <div class="form-card">
                <h2 class="sub-section-title">روش تحویل و نصب</h2>
                <div class="fulfillment-toggle">
                  <button type="button" class="fulfill-btn ${fulfillmentType === 'onsite_install' ? 'is-active' : ''}" data-fulfill="onsite_install">
                    ${icons.wrench({ size: 15 })}
                    ارسال و نصب سیار (${formatPrice(DELIVERY_FEE)} تومان)
                  </button>
                  <button type="button" class="fulfill-btn ${fulfillmentType === 'pickup' ? 'is-active' : ''}" data-fulfill="pickup">
                    ${icons.store({ size: 15 })}
                    تحویل حضوری در شعبه (رایگان)
                  </button>
                </div>

                <h2 class="sub-section-title" style="margin-top:8px;">مشخصات خریدار</h2>
                <div class="form-grid-2">
                  <div class="field-group">
                    <label class="field-label" for="chk-name">نام و نام خانوادگی</label>
                    <input type="text" class="field-input" id="chk-name" value="${escapeHtml(formDraft.name)}" placeholder="مثلاً مهدی جلالی" required />
                  </div>
                  <div class="field-group">
                    <label class="field-label" for="chk-phone">شماره موبایل (برای کد تایید و گارانتی)</label>
                    <input type="tel" class="field-input tabular" id="chk-phone" dir="ltr" value="${escapeHtml(formDraft.phone)}" placeholder="09141234567" required />
                  </div>
                </div>

                ${
                  fulfillmentType === 'onsite_install'
                    ? `<div class="field-group">
                        <label class="field-label" for="chk-address">آدرس دقیق محل نصب در ${escapeHtml(s.location.cityName)}</label>
                        <input type="text" class="field-input" id="chk-address" value="${escapeHtml(formDraft.address)}" placeholder="خیابان، کوچه، پلاک یا لوکیشن پارک خودرو..." required />
                      </div>
                      <div class="field-group">
                        <label class="field-label" for="chk-slot">بازه زمانی اعزام نصاب</label>
                        <select class="field-select" id="chk-slot">
                          <option value="ارسال فوری (۲ تا ۳ ساعت آینده)" ${formDraft.slot === 'ارسال فوری (۲ تا ۳ ساعت آینده)' ? 'selected' : ''}>ارسال فوری (۲ تا ۳ ساعت آینده)</option>
                          <option value="عصر امروز (۱۶:۰۰ تا ۲۰:۰۰)" ${formDraft.slot === 'عصر امروز (۱۶:۰۰ تا ۲۰:۰۰)' ? 'selected' : ''}>عصر امروز (۱۶:۰۰ تا ۲۰:۰۰)</option>
                          <option value="فردا صبح (۰۹:۰۰ تا ۱۳:۰۰)" ${formDraft.slot === 'فردا صبح (۰۹:۰۰ تا ۱۳:۰۰)' ? 'selected' : ''}>فردا صبح (۰۹:۰۰ تا ۱۳:۰۰)</option>
                        </select>
                      </div>`
                    : ''
                }

                <div class="field-group">
                  <label class="field-label" for="chk-notes">توضیحات تکمیلی (اختیاری)</label>
                  <textarea class="field-textarea" id="chk-notes" rows="2" placeholder="مثلاً مدل خودرو یا هماهنگی ورود به پارکینگ...">${escapeHtml(formDraft.notes)}</textarea>
                </div>

                <h2 class="sub-section-title" style="margin-top:8px;">روش پرداخت</h2>
                <div class="fulfillment-toggle">
                  <button type="button" class="fulfill-btn ${paymentMethod === 'online' ? 'is-active' : ''}" data-payment="online">
                    ${icons.shield({ size: 15 })}
                    پرداخت آنلاین و صدور آنی
                  </button>
                  <button type="button" class="fulfill-btn ${paymentMethod === 'cod' ? 'is-active' : ''}" data-payment="cod">
                    ${icons.check({ size: 15 })}
                    پرداخت در محل (کارت‌خوان)
                  </button>
                </div>

                <label class="scrap-toggle">
                  <input type="checkbox" id="chk-scrap" ${s.hasScrapExchange ? 'checked' : ''} />
                  <span>
                    <strong>تحویل باتری فرسوده (داغی)</strong>
                    <small style="display:block;color:var(--muted-silver);">
                      مبلغ ${formatPrice(s.cart.reduce((acc, i) => acc + i.scrapDiscountAmount * i.quantity, 0))} تومان از فاکتور کسر می‌شود.
                    </small>
                  </span>
                </label>

                ${
                  !otpRequested
                    ? `<button type="button" class="btn btn-primary" id="chk-request-otp">
                        دریافت کد تایید پیامکی و ادامه
                        ${icons.arrowLeft({ size: 16 })}
                      </button>`
                    : `<div class="otp-box">
                        <div class="field-group">
                          <label class="field-label" for="chk-otp-input">کد تایید ۴ رقمی پیامک‌شده به <span dir="ltr" class="tabular">${escapeHtml(normalizeIranPhone(formDraft.phone))}</span></label>
                          <input
                            type="text"
                            inputmode="numeric"
                            maxlength="4"
                            class="field-input tabular"
                            id="chk-otp-input"
                            dir="ltr"
                            value="${escapeHtml(formDraft.otp)}"
                            placeholder="----"
                            required
                          />
                        </div>

                        ${
                          devHintCode
                            ? `<div class="dev-otp-hint">
                                <span>کد آزمایشی محیط توسعه: <strong class="tabular" dir="ltr">${escapeHtml(devHintCode)}</strong></span>
                                <button type="button" class="btn btn-secondary btn-sm" id="chk-fill-otp">درج خودکار کد آزمایشی</button>
                              </div>`
                            : ''
                        }

                        <div class="card-action-pair">
                          <button type="submit" class="btn btn-primary" style="flex:1;" id="chk-submit-order">
                            تایید کد و ثبت نهایی سفارش
                            ${icons.check({ size: 16 })}
                          </button>
                          <button type="button" class="btn btn-ghost btn-sm" id="chk-resend-otp">ارسال مجدد</button>
                        </div>
                      </div>`
                }
              </div>
            </form>

            <aside class="form-card checkout-summary-col">
              <h2 class="sub-section-title">خلاصه فاکتور</h2>
              <div class="checkout-items">
                ${s.cart
                  .map(
                    (item) => `
                  <div class="cart-item">
                    <img src="${getProductImage(item.imageVariant)}" alt="${escapeHtml(item.nameFa)}" class="cart-item-img" />
                    <div>
                      <div class="cart-item-top">
                        <a href="/products/${escapeHtml(item.slug)}" class="cart-item-name">${escapeHtml(item.nameFa)}</a>
                        <button type="button" class="icon-btn" style="width:28px;height:28px;" data-chk-remove="${escapeHtml(item.productId)}" aria-label="حذف از سبد">
                          ${icons.trash({ size: 14 })}
                        </button>
                      </div>
                      <div class="cart-item-controls">
                        <div class="qty-stepper">
                          <button type="button" class="qty-btn" data-chk-qty="1" data-chk-id="${escapeHtml(item.productId)}" aria-label="افزایش">${icons.plus({ size: 14 })}</button>
                          <span class="qty-val tabular">${toPersianDigits(item.quantity)}</span>
                          <button type="button" class="qty-btn" data-chk-qty="-1" data-chk-id="${escapeHtml(item.productId)}" aria-label="کاهش">${icons.minus({ size: 14 })}</button>
                        </div>
                        <span class="tabular" style="font-weight:700;font-size:0.88rem;">${formatPrice(item.basePrice * item.quantity)} تومان</span>
                      </div>
                    </div>
                  </div>
                `,
                  )
                  .join('')}
              </div>

              <div class="checkout-totals">
                <div class="summary-row tabular"><span>جمع محصولات (${toPersianDigits(totals.itemCount)} عدد):</span><span>${formatPrice(totals.subtotal)} تومان</span></div>
                ${s.hasScrapExchange ? `<div class="summary-row is-discount tabular"><span>کسر باتری داغی:</span><span>− ${formatPrice(totals.scrapDiscount)} تومان</span></div>` : ''}
                <div class="summary-row tabular"><span>هزینه ارسال و نصب سیار:</span><span>${deliveryFee > 0 ? `${formatPrice(deliveryFee)} تومان` : 'رایگان'}</span></div>
                <div class="summary-row is-total tabular"><span>مبلغ قابل پرداخت:</span><span>${formatPrice(grandTotal)} تومان</span></div>
              </div>

              <p class="demo-disclaimer" style="margin-top:0;">
                موجودی سفارش به صورت اتمیک در پایگاه داده SQLite از انبار <strong>${escapeHtml(active?.name ?? 'شعبه فعال')}</strong> کسر شده و گواهی گارانتی دیجیتال صادر می‌شود.
              </p>
            </aside>
          </div>
        </div>
      </section>
    `;
  }

  async function handleRequestOtp(): Promise<void> {
    captureDraft();
    const phone = normalizeIranPhone(formDraft.phone);
    if (formDraft.name.trim().length < 2) {
      showToast('ابتدا نام و نام خانوادگی خود را وارد کنید.', 'warning');
      return;
    }
    if (!isValidIranMobile(phone)) {
      showToast('شماره موبایل معتبر وارد کنید (مثلاً 09141234567).', 'warning');
      return;
    }
    if (fulfillmentType === 'onsite_install' && formDraft.address.trim().length < 6) {
      showToast('آدرس دقیق محل نصب را وارد کنید.', 'warning');
      return;
    }

    const btn = container.querySelector<HTMLButtonElement>('#chk-request-otp') ?? container.querySelector<HTMLButtonElement>('#chk-resend-otp');
    if (btn) btn.disabled = true;
    try {
      const res = await api.requestOtp(phone);
      otpRequested = true;
      devHintCode = res.devHintCode ?? '';
      showToast('کد تایید ارسال شد.', 'success');
      render();
      window.setTimeout(() => container.querySelector<HTMLInputElement>('#chk-otp-input')?.focus(), 40);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ارسال کد تایید ناموفق بود.', 'warning');
      if (btn) btn.disabled = false;
    }
  }

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#chk-change-city')) {
      openLocationModal();
      return;
    }
    const fulfillBtn = t.closest<HTMLElement>('[data-fulfill]');
    if (fulfillBtn) {
      fulfillmentType = fulfillBtn.dataset.fulfill as FulfillmentType;
      render();
      return;
    }
    const payBtn = t.closest<HTMLElement>('[data-payment]');
    if (payBtn) {
      paymentMethod = payBtn.dataset.payment as PaymentMethod;
      render();
      return;
    }
    if (t.closest('#chk-request-otp') || t.closest('#chk-resend-otp')) {
      void handleRequestOtp();
      return;
    }
    if (t.closest('#chk-fill-otp')) {
      const input = container.querySelector<HTMLInputElement>('#chk-otp-input');
      if (input && devHintCode) {
        input.value = devHintCode;
        formDraft.otp = devHintCode;
      }
      return;
    }
    const qtyBtn = t.closest<HTMLElement>('[data-chk-qty]');
    if (qtyBtn) {
      const res = updateCartQty(qtyBtn.dataset.chkId!, Number(qtyBtn.dataset.chkQty));
      if (res.capped) showToast('به حداکثر موجودی این شعبه رسیدید.', 'warning');
      return;
    }
    const remBtn = t.closest<HTMLElement>('[data-chk-remove]');
    if (remBtn) {
      removeFromCart(remBtn.dataset.chkRemove!);
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'chk-scrap') {
      setScrapExchange((t as HTMLInputElement).checked);
    }
  };

  const onSubmit = async (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.id !== 'checkout-form') return;
    e.preventDefault();
    captureDraft();

    const s = getState();
    const active = s.activeDealer;
    if (!active) {
      showToast('نمایندگی مجری سفارش مشخص نیست.', 'warning');
      return;
    }
    if (!otpRequested) {
      void handleRequestOtp();
      return;
    }

    const otpCode = formDraft.otp.trim();
    if (!otpCode) {
      showToast('کد تایید ۴ رقمی را وارد کنید.', 'warning');
      return;
    }

    const btn = container.querySelector<HTMLButtonElement>('#chk-submit-order');
    if (btn) btn.disabled = true;

    try {
      const res = await api.createOrder({
        dealerId: active.id,
        customerName: formDraft.name.trim(),
        customerPhone: normalizeIranPhone(formDraft.phone),
        otpCode,
        fulfillmentType,
        paymentMethod,
        deliveryAddress: fulfillmentType === 'onsite_install' ? formDraft.address.trim() : active.address,
        cityName: s.location.cityName,
        deliverySlot: formDraft.slot,
        hasScrapExchange: s.hasScrapExchange,
        notes: formDraft.notes.trim() || undefined,
        items: s.cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      });

      clearCart();
      showToast(`سفارش ${res.order.orderNumber} با موفقیت ثبت و به نمایندگی ارجاع شد.`, 'success', 5000);
      navigateTo(`/orders/${encodeURIComponent(res.order.orderNumber)}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ثبت سفارش انجام نشد.', 'warning');
      if (btn) btn.disabled = false;
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('submit', onSubmit);

  const unsub = subscribe((_, reason) => {
    if (reason === 'cart' || reason === 'location' || reason === 'dealer' || reason === 'bootstrap') {
      render();
    }
  });

  render();

  return () => {
    unsub();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    container.removeEventListener('submit', onSubmit);
  };
}
