import { api } from '../services/api';
import { getState, selectActiveDealer, subscribe } from '../state/store';
import type { RankedDealer } from '../types';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  getDealerMapLinks,
  toPersianDigits,
} from '../utils/persian';
import { DealerMapController } from '../components/map/dealerMap';
import { openLocationModal, triggerBrowserGps } from '../components/shell';
import { showToast } from '../components/toast';
import { localizeWorkingHours, t } from '../i18n';

export function renderDealersPage(container: HTMLElement): () => void {
  let disposed = false;
  let dealers: RankedDealer[] = [];
  let cityFilter = 'all';
  let onsiteOnly = false;
  let search = '';
  let searchTimer = 0;
  let loadSeq = 0;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">${t('نقشه و شبکه <span class="accent">نمایندگان مجاز</span>', 'خريطة وشبكة <span class="accent">الوكلاء المعتمدين</span>')}</h1>
            <p class="section-lead" id="dealers-page-lead">${t('در حال محاسبه فاصله تا نزدیک‌ترین نمایندگی‌های رسمی آذر باتری...', 'جارٍ حساب المسافة إلى أقرب الوكلاء الرسميين لآذر باتري...')}</p>
          </div>
          <div class="location-actions">
            <button type="button" class="btn btn-primary btn-sm" id="dealers-gps-btn">
              ${icons.crosshair({ size: 15 })}
              ${t('مکان‌یابی دقیق (GPS)', 'تحديد الموقع بدقة (GPS)')}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="dealers-city-btn">
              ${icons.pin({ size: 15 })}
              ${t('تغییر شهر', 'تغيير المدينة')}
            </button>
          </div>
        </div>

        <div class="catalog-toolbar">
          <div class="filter-selects" style="flex:1;">
            <div class="city-search-wrap" style="min-width:250px;flex:1;max-width:380px;">
              ${icons.search({ size: 15 })}
              <input
                type="text"
                class="city-search-input"
                id="dealers-search"
                placeholder="${t('جستجوی نام شعبه، خیابان یا شهر...', 'ابحث عن اسم الفرع أو الشارع أو المدينة...')}"
                autocomplete="off"
              />
            </div>

            <select class="filter-select" id="dealers-city-filter" aria-label="${t('فیلتر شهر نمایندگی', 'تصفية مدينة الوكيل')}">
              <option value="all">${t('همه شهرها بر اساس فاصله از شما', 'جميع المدن حسب المسافة عنك')}</option>
            </select>
          </div>

          <label class="stock-toggle-inline" style="margin-bottom:0;">
            <input type="checkbox" id="dealers-onsite-only" />
            <span>${t('فقط شعب دارای نصب و ارسال سیار', 'الفروع التي توفر التركيب والتوصيل المتنقل فقط')}</span>
          </label>
        </div>

        <div class="dealers-layout">
          <div class="dealers-sidebar">
            <div id="dealers-bold-card">
              <div class="page-loading">${t('در حال دریافت مشخصات نزدیک‌ترین شعبه...', 'جارٍ جلب بيانات أقرب فرع...')}</div>
            </div>

            <div class="dealers-list-wrap">
              <div class="dealers-list-head">
                <span>${t('فهرست نمایندگی‌های مجاز', 'قائمة الوكلاء المعتمدين')}</span>
                <span class="tabular" id="dealers-count-label">${toPersianDigits(0)} ${t('شعبه', 'فرع')}</span>
              </div>
              <div class="dealers-list" id="dealers-directory-list"></div>
            </div>
          </div>

          <div class="dealer-map-shell">
            <div class="dealer-map-canvas is-loading" id="dealers-map-canvas" aria-label="نقشه تعاملی نمایندگان آذر باتری"></div>
            <div class="map-fallback-note">نقشه در حالت آفلاین · موقعیت شعب نمایش داده شده است</div>
          </div>
        </div>
      </div>
    </section>
  `;

  const mapCanvas = container.querySelector<HTMLDivElement>('#dealers-map-canvas')!;
  const mapCtrl = new DealerMapController({
    container: mapCanvas,
    onSelectDealer: (dealerId: string) => {
      void handleSelectDealer(dealerId);
    },
  });

  function populateCityFilter(): void {
    const sel = container.querySelector<HTMLSelectElement>('#dealers-city-filter');
    if (!sel) return;
    const cities = getState().cities;
    if (sel.options.length > 1 || cities.length === 0) return;
    sel.innerHTML =
      `<option value="all">همه شهرها بر اساس فاصله از شما</option>` +
      cities
        .map(
          (c) =>
            `<option value="${c.id}">${escapeHtml(c.nameFa)} (${escapeHtml(c.provinceName)})</option>`,
        )
        .join('');
    sel.value = cityFilter;
  }

  function getDisplayedActiveDealer(): RankedDealer | null {
    const storeActiveId = getState().activeDealer?.id;
    return dealers.find((d) => d.id === storeActiveId) ?? dealers[0] ?? null;
  }

  function renderBoldCard(dealer: RankedDealer | null): void {
    const target = container.querySelector<HTMLDivElement>('#dealers-bold-card');
    if (!target) return;
    if (!dealer) {
      target.innerHTML = `
        <div class="catalog-empty">
          <p>نمایندگی مطابقی با فیلترهای انتخاب‌شده پیدا نشد.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="dealers-reset-btn">
            ${icons.refresh({ size: 14 })}
            نمایش همه شعب
          </button>
        </div>
      `;
      return;
    }

    const links = getDealerMapLinks(dealer);
    target.innerHTML = `
      <article class="nearest-dealer-card">
        <div class="nearest-card-top">
          <span class="nearest-pill">
            ${icons.pin({ size: 13 })}
            ${dealer.isNearest ? t('نزدیک‌ترین نمایندگی به شما', 'أقرب وكيل إليك') : t('نمایندگی انتخاب‌شده', 'الوكيل المختار')}
          </span>
          <span class="status-chip ${dealer.isOpenNow ? '' : 'is-closed'}">
            ${dealer.isOpenNow ? t('اکنون باز است', 'مفتوح الآن') : t('اکنون بسته است', 'مغلق الآن')}
          </span>
        </div>

        <h2 class="nearest-dealer-name">${escapeHtml(dealer.name)}</h2>
        <p class="nearest-dealer-address">${escapeHtml(dealer.address)}</p>

        <div class="nearest-dealer-meta">
          <span class="tabular">${icons.navigation({ size: 14 })} ${t('فاصله:', 'المسافة:')} <strong>${formatDistanceKm(dealer.distanceKm)}</strong></span>
          <span>${icons.clock({ size: 14 })} ${escapeHtml(localizeWorkingHours(dealer.workingHours))}</span>
          <span class="tabular">${icons.store({ size: 14 })} ${toPersianDigits(dealer.inStockProductCount)} ${t('مدل موجود', 'طراز متوفر')}</span>
          <span class="tabular">${icons.shield({ size: 14 })} ${t('کد شعبه:', 'رمز الفرع:')} <strong dir="ltr">${escapeHtml(dealer.code)}</strong></span>
        </div>

        <div class="nearest-dealer-capabilities">
          ${dealer.supportsOnsiteInstall ? `<span class="cap-tag">${icons.wrench({ size: 13 })} ${t('نصب سیار در محل', 'تركيب متنقل في الموقع')}</span>` : ''}
          ${dealer.supportsScrapExchange ? `<span class="cap-tag">${icons.recycle({ size: 13 })} ${t('تعویض باتری داغی', 'استبدال البطارية القديمة')}</span>` : ''}
          ${dealer.isHeadquarters ? `<span class="cap-tag">${icons.bolt({ size: 13 })} ${t('شعبه مرکزی / کارخانه', 'الفرع الرئيسي / المصنع')}</span>` : ''}
        </div>

        <div class="nearest-card-actions">
          <a href="/products" class="btn btn-primary">
            ${t('مشاهده موجودی و خرید از این شعبه', 'عرض المخزون والشراء من هذا الفرع')}
            ${icons.arrowLeft({ size: 16 })}
          </a>
          <div class="routing-links">
            <a href="tel:${escapeHtml(dealer.phone)}" class="routing-link tabular">
              ${icons.phone({ size: 14 })}
              ${toPersianDigits(dealer.phone)}
            </a>
            <a href="${links.neshan}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('نشان', 'نشان')}</a>
            <a href="${links.balad}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('بلد', 'بلد')}</a>
            <a href="${links.google}" target="_blank" rel="noopener noreferrer" class="routing-link">${t('گوگل‌مپ', 'خرائط جوجل')}</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderList(activeId: string | undefined): void {
    const countLabel = container.querySelector<HTMLSpanElement>('#dealers-count-label');
    const listEl = container.querySelector<HTMLDivElement>('#dealers-directory-list');
    if (countLabel) countLabel.textContent = `${toPersianDigits(dealers.length)} شعبه`;
    if (!listEl) return;

    if (dealers.length === 0) {
      listEl.innerHTML = `<div style="padding:18px;font-size:0.84rem;color:var(--steel-gray);text-align:center;">نتیجه‌ای یافت نشد.</div>`;
      return;
    }

    listEl.innerHTML = dealers
      .map(
        (d) => `
        <button
          type="button"
          class="dealer-row ${d.id === activeId ? 'is-active' : ''}"
          data-pick-dealer="${escapeHtml(d.id)}"
        >
          <div class="dealer-row-info">
            <span class="dealer-row-name">
              ${escapeHtml(d.name)}
              ${d.isNearest ? '<span class="nearest-inline-tag">نزدیک‌ترین</span>' : ''}
            </span>
            <span class="dealer-row-addr">${escapeHtml(d.address)}</span>
          </div>
          <div class="dealer-row-right">
            <span class="dealer-row-dist tabular">${formatDistanceKm(d.distanceKm)}</span>
            <span class="dealer-row-state">${d.id === activeId ? 'شعبه فعال' : d.isOpenNow ? 'باز' : 'بسته'}</span>
          </div>
        </button>
      `,
      )
      .join('');
  }

  async function handleSelectDealer(dealerId: string): Promise<void> {
    const targetDealer = dealers.find((d) => d.id === dealerId);
    if (!targetDealer) return;
    await selectActiveDealer(dealerId);
    if (disposed) return;
    renderBoldCard(targetDealer);
    renderList(targetDealer.id);
    mapCtrl.update(dealers, targetDealer.id, getState().location, false);
    mapCtrl.focusDealer(targetDealer);
    showToast(`شعبه فعال روی «${targetDealer.name}» تنظیم شد.`, 'success');
  }

  async function loadDealers(animateCamera = true): Promise<void> {
    const seq = ++loadSeq;
    const s = getState();
    populateCityFilter();

    try {
      const cityIdNum = cityFilter !== 'all' ? Number(cityFilter) : undefined;
      const res = await api.getNearestDealers({
        lat: s.location.lat,
        lng: s.location.lng,
        cityId: cityIdNum && Number.isFinite(cityIdNum) ? cityIdNum : undefined,
        onsiteOnly,
        search: search || undefined,
      });
      if (disposed || seq !== loadSeq) return;

      dealers = res.dealers;
      const active = getDisplayedActiveDealer();
      const lead = container.querySelector<HTMLParagraphElement>('#dealers-page-lead');
      if (lead) {
        const nearestRef = dealers[0] ?? s.activeDealer;
        lead.innerHTML = nearestRef
          ? `موقعیت فعال: <strong>${escapeHtml(s.location.cityName)}</strong> · نزدیک‌ترین نمایندگی: <strong>${escapeHtml(nearestRef.name)}</strong> (<span class="tabular">${formatDistanceKm(nearestRef.distanceKm)}</span>)`
          : `موقعیت فعال: <strong>${escapeHtml(s.location.cityName)}</strong>`;
      }

      renderBoldCard(active);
      renderList(active?.id);

      await mapCtrl.ensureReady();
      if (disposed) return;
      mapCtrl.update(dealers, active?.id ?? '', s.location, animateCamera);
    } catch {
      const target = container.querySelector<HTMLDivElement>('#dealers-bold-card');
      if (target) {
        target.innerHTML = `<div class="catalog-empty"><p>دریافت فهرست نمایندگان از سرور ناموفق بود.</p></div>`;
      }
    }
  }

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#dealers-gps-btn')) {
      void triggerBrowserGps(t.closest('#dealers-gps-btn') as HTMLButtonElement);
      return;
    }
    if (t.closest('#dealers-city-btn')) {
      openLocationModal();
      return;
    }
    if (t.closest('#dealers-reset-btn')) {
      cityFilter = 'all';
      onsiteOnly = false;
      search = '';
      (container.querySelector('#dealers-search') as HTMLInputElement).value = '';
      (container.querySelector('#dealers-city-filter') as HTMLSelectElement).value = 'all';
      (container.querySelector('#dealers-onsite-only') as HTMLInputElement).checked = false;
      void loadDealers(true);
      return;
    }
    const pick = t.closest<HTMLElement>('[data-pick-dealer]');
    if (pick) {
      void handleSelectDealer(pick.dataset.pickDealer!);
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'dealers-city-filter') {
      cityFilter = (t as HTMLSelectElement).value;
      void loadDealers(true);
    } else if (t.id === 'dealers-onsite-only') {
      onsiteOnly = (t as HTMLInputElement).checked;
      void loadDealers(true);
    }
  };

  const onInput = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id !== 'dealers-search') return;
    search = (t as HTMLInputElement).value.trim();
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void loadDealers(true), 220);
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('input', onInput);

  const unsub = subscribe((_, reason) => {
    if (reason === 'location' || reason === 'bootstrap') {
      void loadDealers(true);
    } else if (reason === 'dealer') {
      const active = getDisplayedActiveDealer();
      renderBoldCard(active);
      renderList(active?.id);
      if (active) mapCtrl.update(dealers, active.id, getState().location, false);
    }
  });

  void loadDealers(true);

  return () => {
    disposed = true;
    window.clearTimeout(searchTimer);
    unsub();
    mapCtrl.destroy();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    container.removeEventListener('input', onInput);
  };
}
