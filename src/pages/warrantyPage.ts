import { ApiError, api } from '../services/api';
import { getState } from '../state/store';
import type { Product, WarrantyRecord } from '../types';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatJalaliDate,
  isValidIranMobile,
  normalizeIranPhone,
  toPersianDigits,
} from '../utils/persian';
import { showToast } from '../components/toast';
import { t } from '../i18n';

function renderCertificate(w: WarrantyRecord): string {
  const isActive = w.status === 'ACTIVE' && w.remainingDays > 0;
  return `
    <article class="warranty-cert ${isActive ? 'is-active' : 'is-expired'}">
      <div class="nearest-card-top">
        <span class="nearest-pill">
          ${icons.shield({ size: 14 })}
          ${t('گواهی دیجیتال گارانتی آذر باتری', 'شهادة الضمان الرقمي لآذر باتري')}
        </span>
        <span class="status-chip ${isActive ? '' : 'is-closed'}">
          ${isActive ? t(`فعال و معتبر (${toPersianDigits(w.remainingDays)} روز باقی‌مانده)`, `فعّال وساري المفعول (${toPersianDigits(w.remainingDays)} يوماً متبقية)`) : t('منقضی‌شده', 'منتهي الصلاحية')}
        </span>
      </div>

      <div class="warranty-code-row">
        <div>
          <span class="field-label">${t('کد گارانتی', 'رمز الضمان')}</span>
          <div class="receipt-code tabular" dir="ltr">${escapeHtml(w.warrantyCode)}</div>
        </div>
        <div>
          <span class="field-label">${t('شماره سریال بدنه', 'الرقم التسلسلي للهيكل')}</span>
          <div class="receipt-code tabular" dir="ltr">${escapeHtml(w.serialNumber)}</div>
        </div>
      </div>

      <dl class="warranty-meta-grid">
        <div><dt>${t('محصول', 'المنتج')}</dt><dd>${escapeHtml(w.productName)} (${toPersianDigits(w.amperage)} ${t('آمپر', 'أمبير')})</dd></div>
        <div><dt>${t('نام خریدار', 'اسم المشتري')}</dt><dd>${escapeHtml(w.customerName)}</dd></div>
        <div><dt>${t('خودرو', 'السيارة')}</dt><dd>${escapeHtml(w.vehicleInfo)}</dd></div>
        <div><dt>${t('نمایندگی صادرکننده', 'الوكيل المُصدِر')}</dt><dd>${escapeHtml(w.dealerName)}</dd></div>
        <div><dt>${t('تاریخ فعال‌سازی', 'تاريخ التفعيل')}</dt><dd class="tabular">${escapeHtml(formatJalaliDate(w.activatedAt))}</dd></div>
        <div><dt>${t('تاریخ پایان اعتبار', 'تاريخ انتهاء الصلاحية')}</dt><dd class="tabular">${escapeHtml(formatJalaliDate(w.expiresAt))}</dd></div>
      </dl>

      ${
        w.orderNumber
          ? `<div class="inline-cta-row">
              <a href="/orders/${encodeURIComponent(w.orderNumber)}" class="btn btn-secondary btn-sm">
                ${t('مشاهده فاکتور سفارش', 'عرض فاتورة الطلب')} ${escapeHtml(w.orderNumber)}
                ${icons.arrowLeft({ size: 14 })}
              </a>
            </div>`
          : ''
      }
    </article>
  `;
}

export function renderWarrantyPage(container: HTMLElement, query: URLSearchParams): () => void {
  let disposed = false;
  let activeTab: 'check' | 'activate' = query.get('tab') === 'activate' ? 'activate' : 'check';
  let products: Product[] = [];
  const initialCode = (query.get('code') || '').trim();

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">${t('سامانه دیجیتال <span class="accent">گارانتی آذر باتری</span>', 'منظومة الضمان الرقمي <span class="accent">لآذر باتري</span>')}</h1>
            <p class="section-lead">
              ${t(
                'استعلام لحظه‌ای اعتبار کارت گارانتی، مشاهده تاریخ انقضا و فعال‌سازی آنلاین شماره سریال حک‌شده روی باتری.',
                'الاستعلام الفوري عن صلاحية بطاقة الضمان ومشاهدة تاريخ الانتهاء وتفعيل الرقم التسلسلي المحفور على البطارية عبر الإنترنت.',
              )}
            </p>
          </div>
          <div class="category-tabs" role="tablist" aria-label="${t('عملیات گارانتی', 'عمليات الضمان')}">
            <button type="button" role="tab" class="category-tab ${activeTab === 'check' ? 'is-active' : ''}" data-war-tab="check">
              ${t('استعلام وضعیت گارانتی', 'الاستعلام عن حالة الضمان')}
            </button>
            <button type="button" role="tab" class="category-tab ${activeTab === 'activate' ? 'is-active' : ''}" data-war-tab="activate">
              ${t('ثبت و فعال‌سازی گارانتی جدید', 'تسجيل وتفعيل ضمان جديد')}
            </button>
          </div>
        </div>

        <div id="war-pane-check" class="warranty-grid" ${activeTab === 'check' ? '' : 'hidden'}>
          <form class="form-card" id="war-check-form">
            <h2 class="sub-section-title">${t('بررسی اصالت و اعتبار گارانتی', 'التحقق من أصالة وصلاحية الضمان')}</h2>
            <p class="section-lead" style="margin-top:0;font-size:0.88rem;">
              ${t(
                'کد گارانتی دیجیتال (مثلاً AZW-1405-1001) یا شماره سریال حک‌شده روی بدنه باتری را وارد کنید.',
                'أدخل رمز الضمان الرقمي (مثال: AZW-1405-1001) أو الرقم التسلسلي المحفور على هيكل البطارية.',
              )}
            </p>

            <div class="field-group">
              <label class="field-label" for="war-code-input">${t('کد گارانتی یا شماره سریال', 'رمز الضمان أو الرقم التسلسلي')}</label>
              <input
                type="text"
                class="field-input tabular"
                id="war-code-input"
                dir="ltr"
                value="${escapeHtml(initialCode)}"
                placeholder="AZW-1405-1001"
                autocomplete="off"
                required
              />
            </div>

            <button type="submit" class="btn btn-primary" id="war-check-btn">
              ${icons.search({ size: 16 })}
              ${t('استعلام اعتبار گارانتی', 'الاستعلام عن صلاحية الضمان')}
            </button>

            <div class="sample-codes-wrap">
              <span class="field-label">کدهای نمونه برای تست سریع:</span>
              <div class="sample-codes-row">
                <button type="button" class="sample-code-chip tabular" data-sample-war="AZW-1405-1001">AZW-1405-1001</button>
                <button type="button" class="sample-code-chip tabular" data-sample-war="AZW-1405-1002">AZW-1405-1002</button>
                <button type="button" class="sample-code-chip tabular" data-sample-war="AZW-1405-1003">AZW-1405-1003</button>
              </div>
            </div>
          </form>

          <div id="war-check-result" class="warranty-panel">
            <div class="catalog-empty">
              ${icons.shield({ size: 32 })}
              <p>برای مشاهده گواهی دیجیتال، کد گارانتی یا یکی از کدهای نمونه را انتخاب کنید.</p>
            </div>
          </div>
        </div>

        <div id="war-pane-activate" class="warranty-grid" ${activeTab === 'activate' ? '' : 'hidden'}>
          <form class="form-card" id="war-activate-form">
            <h2 class="sub-section-title">فعال‌سازی گارانتی خرید حضوری</h2>
            <p class="section-lead" style="margin-top:0;font-size:0.88rem;">
              اطلاعات باتری و خریدار در پایگاه داده رسمی ثبت شده و گواهی دیجیتال بلافاصله صادر می‌شود.
            </p>

            <div class="form-grid-2">
              <div class="field-group">
                <label class="field-label" for="war-prod-select">مدل باتری</label>
                <select class="field-select" id="war-prod-select" required></select>
              </div>

              <div class="field-group">
                <label class="field-label" for="war-serial">شماره سریال حک‌شده روی باتری</label>
                <input
                  type="text"
                  class="field-input tabular"
                  id="war-serial"
                  dir="ltr"
                  placeholder="مثلاً TM66-904521"
                  required
                />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="field-group">
                <label class="field-label" for="war-name">نام و نام خانوادگی خریدار</label>
                <input type="text" class="field-input" id="war-name" placeholder="مثلاً علی رضایی" required />
              </div>

              <div class="field-group">
                <label class="field-label" for="war-phone">شماره موبایل خریدار</label>
                <input
                  type="tel"
                  class="field-input tabular"
                  id="war-phone"
                  dir="ltr"
                  placeholder="09141234567"
                  required
                />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="field-group">
                <label class="field-label" for="war-vehicle">مدل خودرو</label>
                <input type="text" class="field-input" id="war-vehicle" placeholder="مثلاً دنا پلاس توربو ۱۴۰۳" />
              </div>

              <div class="field-group">
                <label class="field-label" for="war-dealer-select">نمایندگی فروشنده</label>
                <select class="field-select" id="war-dealer-select"></select>
              </div>
            </div>

            <button type="submit" class="btn btn-primary" id="war-activate-btn">
              ${icons.shield({ size: 16 })}
              ثبت و صدور گواهی گارانتی دیجیتال
            </button>
          </form>

          <div id="war-activate-result" class="warranty-panel">
            <div class="catalog-empty">
              ${icons.check({ size: 32 })}
              <p>پس از ثبت فرم، گواهی دیجیتال با تاریخ انقضای دقیق اینجا نمایش داده می‌شود.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;

  function switchTab(next: 'check' | 'activate'): void {
    activeTab = next;
    container.querySelectorAll<HTMLElement>('[data-war-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.warTab === next);
    });
    const checkPane = container.querySelector<HTMLDivElement>('#war-pane-check')!;
    const actPane = container.querySelector<HTMLDivElement>('#war-pane-activate')!;
    checkPane.hidden = next !== 'check';
    actPane.hidden = next !== 'activate';
  }

  async function runCheck(codeRaw: string): Promise<void> {
    const code = codeRaw.trim();
    const resEl = container.querySelector<HTMLDivElement>('#war-check-result');
    const btn = container.querySelector<HTMLButtonElement>('#war-check-btn');
    if (!code || !resEl) return;

    if (btn) btn.disabled = true;
    resEl.innerHTML = `<div class="page-loading">در حال استعلام از سامانه گارانتی...</div>`;
    try {
      const data = await api.checkWarranty(code);
      if (disposed) return;
      resEl.innerHTML = renderCertificate(data.warranty);
    } catch (err) {
      if (disposed) return;
      const msg = err instanceof ApiError ? err.message : 'خطا در برقراری ارتباط با سامانه گارانتی.';
      resEl.innerHTML = `
        <div class="catalog-empty">
          ${icons.alert({ size: 28 })}
          <p>${escapeHtml(msg)}</p>
        </div>
      `;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function loadActivateOptions(): Promise<void> {
    const s = getState();
    const prodSel = container.querySelector<HTMLSelectElement>('#war-prod-select');
    const dealerSel = container.querySelector<HTMLSelectElement>('#war-dealer-select');
    if (dealerSel) {
      const dealers = s.rankedDealers;
      dealerSel.innerHTML =
        `<option value="">انتخاب نمایندگی (اختیاری)</option>` +
        dealers
          .map(
            (d) =>
              `<option value="${escapeHtml(d.id)}" ${d.id === s.activeDealer?.id ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.cityName)})</option>`,
          )
          .join('');
    }
    try {
      const res = await api.getProducts({ lat: s.location.lat, lng: s.location.lng });
      if (disposed || !prodSel) return;
      products = res.products;
      prodSel.innerHTML = products
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}">${escapeHtml(p.nameFa)} — ${toPersianDigits(p.warrantyMonths)} ماه گارانتی</option>`,
        )
        .join('');
    } catch {
      if (prodSel) prodSel.innerHTML = `<option value="turbomax-66">باتری توربومکس ۶۶ آمپر سیلد</option>`;
    }
  }

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    const tabBtn = t.closest<HTMLElement>('[data-war-tab]');
    if (tabBtn) {
      switchTab(tabBtn.dataset.warTab as 'check' | 'activate');
      return;
    }
    const sampleBtn = t.closest<HTMLElement>('[data-sample-war]');
    if (sampleBtn) {
      const code = sampleBtn.dataset.sampleWar!;
      (container.querySelector('#war-code-input') as HTMLInputElement).value = code;
      void runCheck(code);
    }
  };

  const onSubmit = async (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.id === 'war-check-form') {
      e.preventDefault();
      const input = container.querySelector<HTMLInputElement>('#war-code-input')!;
      void runCheck(input.value);
      return;
    }
    if (form.id === 'war-activate-form') {
      e.preventDefault();
      const productId = (container.querySelector('#war-prod-select') as HTMLSelectElement).value;
      const serialNumber = (container.querySelector('#war-serial') as HTMLInputElement).value.trim();
      const customerName = (container.querySelector('#war-name') as HTMLInputElement).value.trim();
      const phoneRaw = (container.querySelector('#war-phone') as HTMLInputElement).value.trim();
      const customerPhone = normalizeIranPhone(phoneRaw);
      const vehicleInfo =
        (container.querySelector('#war-vehicle') as HTMLInputElement).value.trim() || 'ثبت‌نشده';
      const dealerId =
        (container.querySelector('#war-dealer-select') as HTMLSelectElement).value || undefined;

      if (!isValidIranMobile(customerPhone)) {
        showToast('شماره موبایل معتبر وارد کنید (مثلاً 09141234567).', 'warning');
        return;
      }

      const btn = container.querySelector<HTMLButtonElement>('#war-activate-btn')!;
      const resEl = container.querySelector<HTMLDivElement>('#war-activate-result')!;
      btn.disabled = true;
      try {
        const data = await api.activateWarranty({
          serialNumber,
          productId,
          dealerId,
          customerName,
          customerPhone,
          vehicleInfo,
        });
        if (disposed) return;
        resEl.innerHTML = renderCertificate(data.warranty);
        showToast(`گارانتی با کد ${data.warranty.warrantyCode} با موفقیت فعال شد.`, 'success');
        form.reset();
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'ثبت گارانتی انجام نشد.';
        showToast(msg, 'warning');
        resEl.innerHTML = `<div class="catalog-empty">${icons.alert({ size: 28 })}<p>${escapeHtml(msg)}</p></div>`;
      } finally {
        btn.disabled = false;
      }
    }
  };

  container.addEventListener('click', onClick);
  container.addEventListener('submit', onSubmit);

  void loadActivateOptions();
  if (initialCode) {
    void runCheck(initialCode);
  }

  return () => {
    disposed = true;
    container.removeEventListener('click', onClick);
    container.removeEventListener('submit', onSubmit);
  };
}
