import { ApiError, api } from '../services/api';
import { getDealerToken, getOrderStatusLabel, setDealerToken } from '../state/store';
import { t as tr } from '../i18n';
import type { DealerDashboardPayload, OrderStatus } from '../types';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatJalaliDate,
  formatPrice,
  normalizePersian,
  toPersianDigits,
} from '../utils/persian';
import { showToast } from '../components/toast';

export function renderDealerPanelPage(container: HTMLElement): () => void {
  let disposed = false;
  let dashboard: DealerDashboardPayload | null = null;
  let invSearch = '';

  function renderLogin(): void {
    container.innerHTML = `
      <section class="inner-page-hero">
        <div class="section-inner">
          <div class="dealer-login-shell">
            <h1 class="section-title" style="text-align:center;">${tr('ورود به <span class="accent">پنل نمایندگان</span>', 'دخول إلى <span class="accent">لوحة الوكلاء</span>')}</h1>
            <p class="section-lead" style="text-align:center;margin:8px auto 24px;">
              ${tr(
                'مدیریت زنده موجودی انبار شعبه و پردازش سفارش‌های ارجاع‌شده از پایگاه داده مرکزی آذر باتری.',
                'الإدارة المباشرة لمخزون مستودع الفرع ومعالجة الطلبات المحالة من قاعدة البيانات المركزية لآذر باتري.',
              )}
            </p>

            <form class="form-card" id="dlr-login-form">
              <div class="field-group">
                <label class="field-label" for="dlr-code-input">${tr('کد نمایندگی', 'رمز الوكالة')}</label>
                <input
                  type="text"
                  class="field-input tabular"
                  id="dlr-code-input"
                  dir="ltr"
                  placeholder="URM-101"
                  required
                />
              </div>

              <div class="field-group">
                <label class="field-label" for="dlr-pin-input">${tr('رمز عبور (PIN)', 'الرمز السري (PIN)')}</label>
                <input
                  type="password"
                  class="field-input tabular"
                  id="dlr-pin-input"
                  dir="ltr"
                  placeholder="1234"
                  required
                />
              </div>

              <button type="submit" class="btn btn-primary" id="dlr-login-btn">
                ${tr('ورود به داشبورد شعبه', 'دخول إلى لوحة الفرع')}
                ${icons.arrowLeft({ size: 16 })}
              </button>

              ${
                import.meta.env.DEV
                  ? `<div class="sample-codes-wrap">
                      <span class="field-label">حساب‌های نمونه جهت تست در محیط توسعه:</span>
                      <div class="sample-codes-row">
                        <button type="button" class="sample-code-chip tabular" data-demo-dealer="URM-101">URM-101 (ارومیه ولیعصر)</button>
                        <button type="button" class="sample-code-chip tabular" data-demo-dealer="URM-100">URM-100 (کارخانه ارومیه)</button>
                        <button type="button" class="sample-code-chip tabular" data-demo-dealer="TEH-200">TEH-200 (تهران فتح)</button>
                      </div>
                    </div>`
                  : ''
              }
            </form>
          </div>
        </div>
      </section>
    `;
  }

  function renderInventoryRows(): string {
    if (!dashboard) return '';
    const q = normalizePersian(invSearch);
    const items = dashboard.inventory.filter((item) => {
      if (!q) return true;
      return normalizePersian(`${item.nameFa} ${item.brand} ${item.sku} ${item.amperage}`).includes(q);
    });

    if (items.length === 0) {
      return `<div style="padding:20px;color:var(--steel-gray);text-align:center;">محصولی مطابق جستجو یافت نشد.</div>`;
    }

    return items
      .map(
        (item) => `
        <div class="portal-inv-row" data-inv-row="${escapeHtml(item.id)}">
          <div class="portal-inv-info">
            <strong>${escapeHtml(item.nameFa)}</strong>
            <span class="tabular" style="font-size:0.78rem;color:var(--steel-gray);">
              ${escapeHtml(item.brand)} · <span dir="ltr">${escapeHtml(item.sku)}</span> · ${formatPrice(item.basePrice)} تومان
            </span>
          </div>
          <div class="portal-inv-controls">
            <div class="qty-stepper">
              <button type="button" class="qty-btn" data-inv-step="1" data-inv-id="${escapeHtml(item.id)}" aria-label="افزایش موجودی">${icons.plus({ size: 14 })}</button>
              <input
                type="number"
                min="0"
                max="500"
                class="portal-qty-input tabular"
                dir="ltr"
                value="${item.stockQty}"
                data-inv-input="${escapeHtml(item.id)}"
                aria-label="موجودی ${escapeHtml(item.nameFa)}"
              />
              <button type="button" class="qty-btn" data-inv-step="-1" data-inv-id="${escapeHtml(item.id)}" aria-label="کاهش موجودی">${icons.minus({ size: 14 })}</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-inv-save="${escapeHtml(item.id)}">
              ذخیره
            </button>
          </div>
        </div>
      `,
      )
      .join('');
  }

  function renderDashboard(): void {
    if (!dashboard) return;
    const totalUnits = dashboard.inventory.reduce((acc, i) => acc + i.stockQty, 0);

    container.innerHTML = `
      <section class="inner-page-hero">
        <div class="section-inner">
          <div class="section-head" style="margin-bottom:22px;">
            <div>
              <h1 class="section-title">${escapeHtml(dashboard.dealer.name)}</h1>
              <p class="section-lead">
                <span class="cap-tag tabular" dir="ltr">${escapeHtml(dashboard.dealer.code)}</span>
                &nbsp;${escapeHtml(dashboard.dealer.cityName)} · ${escapeHtml(dashboard.dealer.address)}
              </p>
            </div>
            <div class="location-actions">
              <button type="button" class="btn btn-secondary btn-sm" id="dlr-refresh-btn">
                ${icons.refresh({ size: 14 })}
                به‌روزرسانی
              </button>
              <button type="button" class="btn btn-ghost btn-sm" id="dlr-logout-btn">
                خروج از پنل
              </button>
            </div>
          </div>

          <div class="stats-strip" style="margin-top:0;margin-bottom:32px;grid-template-columns:repeat(3,minmax(0,1fr));">
            <div class="stat-cell">
              <div class="stat-value tabular">${toPersianDigits(dashboard.inventory.length)}</div>
              <div class="stat-label">تنوع محصولات تعریف‌شده</div>
            </div>
            <div class="stat-cell">
              <div class="stat-value tabular">${toPersianDigits(totalUnits)} عدد</div>
              <div class="stat-label">مجموع موجودی فیزیکی انبار</div>
            </div>
            <div class="stat-cell">
              <div class="stat-value tabular">${toPersianDigits(dashboard.orders.length)}</div>
              <div class="stat-label">سفارش‌های ارجاع‌شده به شعبه</div>
            </div>
          </div>

          <div class="dealer-portal-grid">
            <section class="form-card">
              <h2 class="sub-section-title">صف سفارش‌های ارجاع‌شده</h2>
              ${
                dashboard.orders.length === 0
                  ? `<div class="catalog-empty"><p>هنوز سفارشی برای این نمایندگی ثبت نشده است.</p></div>`
                  : `<div class="portal-orders-list">
                      ${dashboard.orders
                        .map((ord) => {
                          const midAction: { status: OrderStatus; label: string } =
                            ord.fulfillmentType === 'pickup'
                              ? { status: 'READY_FOR_PICKUP', label: 'آماده تحویل' }
                              : { status: 'DISPATCHED', label: 'اعزام نصاب' };
                          return `
                          <article class="portal-order-card">
                            <div class="nearest-card-top">
                              <a href="/orders/${encodeURIComponent(ord.orderNumber)}" class="receipt-code tabular" dir="ltr" style="font-size:0.95rem;text-decoration:none;">
                                ${escapeHtml(ord.orderNumber)}
                              </a>
                              <span class="status-chip">${escapeHtml(getOrderStatusLabel(ord.status))}</span>
                            </div>

                            <div class="portal-order-meta">
                              <span><strong>${escapeHtml(ord.customerName)}</strong> · <span class="tabular" dir="ltr">${escapeHtml(ord.customerPhone)}</span></span>
                              <span class="tabular">${escapeHtml(formatJalaliDate(ord.createdAt))} · ${formatPrice(ord.totalAmount)} تومان</span>
                            </div>

                            <div style="font-size:0.82rem;color:var(--muted-silver);">
                              ${ord.items.map((i) => `${escapeHtml(i.nameFa)} × ${toPersianDigits(i.quantity)}`).join(' ، ')}
                            </div>

                            <div style="font-size:0.8rem;color:var(--steel-gray);">
                              ${ord.fulfillmentType === 'pickup' ? 'تحویل حضوری در شعبه' : `نصب سیار: ${escapeHtml(ord.deliveryAddress)}`}
                            </div>

                            <div class="portal-status-actions">
                              <button type="button" class="btn ${ord.status === 'ACCEPTED_BY_DEALER' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-ord-status="ACCEPTED_BY_DEALER" data-ord-num="${escapeHtml(ord.orderNumber)}" ${['ACCEPTED_BY_DEALER', 'DISPATCHED', 'READY_FOR_PICKUP', 'COMPLETED'].includes(ord.status) ? 'disabled' : ''}>
                                تایید شعبه
                              </button>
                              <button type="button" class="btn ${ord.status === midAction.status ? 'btn-primary' : 'btn-secondary'} btn-sm" data-ord-status="${midAction.status}" data-ord-num="${escapeHtml(ord.orderNumber)}" ${['DISPATCHED', 'READY_FOR_PICKUP', 'COMPLETED'].includes(ord.status) || ord.status !== 'ACCEPTED_BY_DEALER' ? 'disabled' : ''}>
                                ${midAction.label}
                              </button>
                              <button type="button" class="btn ${ord.status === 'COMPLETED' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-ord-status="COMPLETED" data-ord-num="${escapeHtml(ord.orderNumber)}" ${ord.status === 'COMPLETED' || !['ACCEPTED_BY_DEALER', 'DISPATCHED', 'READY_FOR_PICKUP'].includes(ord.status) ? 'disabled' : ''}>
                                تکمیل سفارش
                              </button>
                            </div>
                          </article>
                        `;
                        })
                        .join('')}
                    </div>`
              }
            </section>

            <section class="form-card">
              <div class="section-head" style="margin-bottom:12px;">
                <h2 class="sub-section-title">مدیریت زنده موجودی انبار</h2>
              </div>
              <div class="city-search-wrap">
                ${icons.search({ size: 15 })}
                <input
                  type="text"
                  class="city-search-input"
                  id="dlr-inv-search"
                  value="${escapeHtml(invSearch)}"
                  placeholder="جستجوی مدل، برند یا کد کالا..."
                />
              </div>
              <div class="portal-table-wrap" id="dlr-inv-list">
                ${renderInventoryRows()}
              </div>
            </section>
          </div>
        </div>
      </section>
    `;
  }

  async function loadDashboard(): Promise<void> {
    const token = getDealerToken();
    if (!token) {
      renderLogin();
      return;
    }
    container.innerHTML = `<section class="inner-page-hero"><div class="section-inner"><div class="page-loading">در حال بارگذاری داشبورد نمایندگی...</div></div></section>`;
    try {
      dashboard = await api.dealerDashboard(token);
      if (disposed) return;
      renderDashboard();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setDealerToken(null);
        dashboard = null;
        renderLogin();
        return;
      }
      container.innerHTML = `<section class="inner-page-hero"><div class="section-inner"><div class="catalog-empty"><p>دریافت اطلاعات پنل انجام نشد.</p></div></div></section>`;
    }
  }

  const onSubmit = async (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.id !== 'dlr-login-form') return;
    e.preventDefault();
    const code = (container.querySelector('#dlr-code-input') as HTMLInputElement).value.trim();
    const pin = (container.querySelector('#dlr-pin-input') as HTMLInputElement).value.trim();
    const btn = container.querySelector<HTMLButtonElement>('#dlr-login-btn')!;
    btn.disabled = true;

    try {
      const res = await api.dealerLogin(code, pin);
      setDealerToken(res.token);
      showToast(`خوش آمدید — ${res.dealer.name}`, 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ورود ناموفق بود.', 'warning');
      btn.disabled = false;
    }
  };

  const onClick = async (e: Event) => {
    const t = e.target as HTMLElement;
    const demoBtn = t.closest<HTMLElement>('[data-demo-dealer]');
    if (demoBtn) {
      (container.querySelector('#dlr-code-input') as HTMLInputElement).value = demoBtn.dataset.demoDealer!;
      (container.querySelector('#dlr-pin-input') as HTMLInputElement).value = '1234';
      return;
    }
    if (t.closest('#dlr-logout-btn')) {
      const token = getDealerToken();
      if (token) {
        void api.dealerLogout(token).catch(() => {});
      }
      setDealerToken(null);
      dashboard = null;
      renderLogin();
      showToast('از پنل نمایندگی خارج شدید.', 'info');
      return;
    }
    if (t.closest('#dlr-refresh-btn')) {
      void loadDashboard();
      return;
    }

    const stepBtn = t.closest<HTMLElement>('[data-inv-step]');
    if (stepBtn) {
      const id = stepBtn.dataset.invId!;
      const delta = Number(stepBtn.dataset.invStep);
      const input = container.querySelector<HTMLInputElement>(`[data-inv-input="${CSS.escape(id)}"]`);
      if (input) {
        const next = Math.max(0, Math.min(500, Math.floor(Number(input.value || 0)) + delta));
        input.value = String(next);
      }
      return;
    }

    const saveBtn = t.closest<HTMLButtonElement>('[data-inv-save]');
    if (saveBtn) {
      const token = getDealerToken();
      const id = saveBtn.dataset.invSave!;
      const input = container.querySelector<HTMLInputElement>(`[data-inv-input="${CSS.escape(id)}"]`);
      if (!token || !input) return;
      const qty = Math.max(0, Math.min(500, Math.floor(Number(input.value || 0))));
      saveBtn.disabled = true;
      try {
        await api.dealerUpdateInventory(token, id, qty);
        if (dashboard) {
          const item = dashboard.inventory.find((i) => i.id === id);
          if (item) item.stockQty = qty;
        }
        showToast(`موجودی به ${toPersianDigits(qty)} عدد به‌روزرسانی شد.`, 'success');
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'ذخیره موجودی انجام نشد.', 'warning');
      } finally {
        saveBtn.disabled = false;
      }
      return;
    }

    const statusBtn = t.closest<HTMLButtonElement>('[data-ord-status]');
    if (statusBtn) {
      const token = getDealerToken();
      const orderNumber = statusBtn.dataset.ordNum!;
      const status = statusBtn.dataset.ordStatus as OrderStatus;
      if (!token) return;
      statusBtn.disabled = true;
      try {
        const res = await api.dealerUpdateOrderStatus(token, orderNumber, status);
        if (dashboard) {
          const idx = dashboard.orders.findIndex((o) => o.orderNumber === orderNumber);
          if (idx >= 0) dashboard.orders[idx] = res.order;
          renderDashboard();
        }
        showToast(tr(`وضعیت سفارش ${orderNumber} به «${getOrderStatusLabel(status)}» تغییر یافت.`, `تم تحديث حالة الطلب ${orderNumber} إلى «${getOrderStatusLabel(status)}».`), 'success');
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'تغییر وضعیت سفارش انجام نشد.', 'warning');
        statusBtn.disabled = false;
      }
    }
  };

  const onInput = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id !== 'dlr-inv-search') return;
    invSearch = (t as HTMLInputElement).value;
    const list = container.querySelector<HTMLDivElement>('#dlr-inv-list');
    if (list) list.innerHTML = renderInventoryRows();
  };

  container.addEventListener('submit', onSubmit);
  container.addEventListener('click', onClick);
  container.addEventListener('input', onInput);

  void loadDashboard();

  return () => {
    disposed = true;
    container.removeEventListener('submit', onSubmit);
    container.removeEventListener('click', onClick);
    container.removeEventListener('input', onInput);
  };
}
