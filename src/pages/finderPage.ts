import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, subscribe } from '../state/store';
import type { Product, VehicleMake, VehicleModel } from '../types';
import { resolveProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  normalizePersian,
  toPersianDigits,
} from '../utils/persian';
import { openLocationModal } from '../components/shell';
import { showToast } from '../components/toast';
import { localizePolarity, localizeProductName, t } from '../i18n';

function formatShortMakeName(nameFa: string): string {
  if (nameFa.includes('کشنده و سنگین')) {
    return t('کشنده و سنگین', 'الشاحنات والثقيلة');
  }
  return nameFa;
}

export function renderFinderPage(container: HTMLElement, query: URLSearchParams): () => void {
  let disposed = false;
  let makes: VehicleMake[] = [];
  let models: VehicleModel[] = [];
  let selectedMakeId = query.get('make') || '';
  let selectedModelId = query.get('model') || '';
  let makeSearch = '';
  let usageMode: 'standard' | 'upgrade' = 'standard';

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">${t('یافتن باتری <span class="accent">دقیق</span> خودروی شما', 'العثور على البطارية <span class="accent">الدقيقة</span> لسيارتك')}</h1>
            <p class="section-lead" id="finder-dealer-lead">${t('بر اساس موجودی زنده نزدیک‌ترین نمایندگی به شما', 'بناءً على المخزون المباشر لدى أقرب وكيل إليك')}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="finder-city-btn">
            ${icons.pin({ size: 15 })}
            ${t('تغییر شهر', 'تغيير المدينة')}
          </button>
        </div>

        <div class="finder-make-panel">
          <div class="finder-make-head">
            <div class="finder-make-title-wrap">
              <span class="finder-make-title">${t('انتخاب برند خودرو', 'اختر العلامة التجارية للسيارة')}</span>
              <span class="finder-make-count tabular" id="finder-make-stats"></span>
            </div>
            <div class="city-search-wrap finder-make-search">
              ${icons.search({ size: 15 })}
              <input
                type="text"
                class="city-search-input"
                id="fp-make-search"
                placeholder="${t('جستجوی برند یا مدل خودرو...', 'ابحث عن العلامة أو الطراز...')}"
                autocomplete="off"
              />
            </div>
          </div>
          <div class="make-chips-grid" id="finder-makes-chips"></div>
        </div>

        <div class="finder-shell" style="margin-top:24px;">
          <div class="finder-controls">
            <div class="field-group">
              <label class="field-label" for="fp-model">${t('مدل خودرو', 'طراز السيارة')}</label>
              <select class="field-select" id="fp-model"></select>
            </div>

            <div class="field-group">
              <span class="field-label">${t('میزان مصرف برقی خودرو', 'مستوى الاستهلاك الكهربائي للسيارة')}</span>
              <div class="fulfillment-toggle">
                <button type="button" class="fulfill-btn is-active" data-usage="standard">${t('استاندارد کارخانه', 'قياسي من المصنع')}</button>
                <button type="button" class="fulfill-btn" data-usage="upgrade">${t('سیستم صوتی / آپشن', 'نظام صوتي / إضافات')}</button>
              </div>
            </div>

            <div class="finder-spec-note" id="fp-note"></div>
          </div>

          <div class="finder-results" id="fp-results">
            <div class="page-loading">${t('در حال دریافت پایگاه داده خودروها...', 'جارٍ تحميل قاعدة بيانات السيارات...')}</div>
          </div>
        </div>
      </div>
    </section>
  `;

  function renderUI(): void {
    const s = getState();
    const active = s.activeDealer;
    const lead = container.querySelector<HTMLParagraphElement>('#finder-dealer-lead');
    if (lead && active) {
      lead.innerHTML = t(
        `پیشنهادهای سازگار با موجودی واقعی <strong>${escapeHtml(active.name)}</strong> (${formatDistanceKm(active.distanceKm)})`,
        `اقتراحات متوافقة مع المخزون الفعلي لدى <strong>${escapeHtml(active.name)}</strong> (${formatDistanceKm(active.distanceKm)})`,
      );
    }

    if (makes.length === 0) return;

    if (!selectedMakeId && selectedModelId) {
      const targetModel = models.find((m) => m.id === selectedModelId);
      if (targetModel) selectedMakeId = targetModel.makeId;
    }
    if (!makes.some((m) => m.id === selectedMakeId)) {
      selectedMakeId = makes[0].id;
    }

    const modelsForMake = models.filter((m) => m.makeId === selectedMakeId);
    const activeModel =
      modelsForMake.find((m) => m.id === selectedModelId) ?? modelsForMake[0];
    selectedModelId = activeModel.id;

    const statsEl = container.querySelector<HTMLSpanElement>('#finder-make-stats');
    if (statsEl) {
      statsEl.textContent = t(
        `${toPersianDigits(makes.length)} برند · ${toPersianDigits(models.length)} مدل خودرو`,
        `${toPersianDigits(makes.length)} علامة · ${toPersianDigits(models.length)} طراز`,
      );
    }

    const q = normalizePersian(makeSearch);
    const filteredMakes = q
      ? makes.filter(
          (mk) =>
            normalizePersian(mk.nameFa).includes(q) ||
            models.some((md) => md.makeId === mk.id && normalizePersian(md.nameFa).includes(q)),
        )
      : makes;

    const chipsEl = container.querySelector<HTMLDivElement>('#finder-makes-chips')!;
    if (filteredMakes.length === 0) {
      chipsEl.innerHTML = `<div class="make-empty-note">${t('برند یا مدلی مطابق جستجوی شما یافت نشد.', 'لم يتم العثور على علامة أو طراز مطابق لبحثك.')}</div>`;
    } else {
      chipsEl.innerHTML = filteredMakes
        .map((m) => {
          const count = models.filter((md) => md.makeId === m.id).length;
          return `
            <button type="button" class="make-chip ${m.id === selectedMakeId ? 'is-active' : ''}" data-pick-make="${escapeHtml(m.id)}" title="${escapeHtml(m.nameFa)}">
              <span class="make-chip-main">
                ${icons.car({ size: 15 })}
                <span class="make-chip-name">${escapeHtml(formatShortMakeName(m.nameFa))}</span>
              </span>
              <span class="make-chip-count tabular">${toPersianDigits(count)}</span>
            </button>
          `;
        })
        .join('');
    }

    const modelSel = container.querySelector<HTMLSelectElement>('#fp-model')!;
    modelSel.innerHTML = modelsForMake
      .map(
        (m) => `<option value="${escapeHtml(m.id)}" ${m.id === activeModel.id ? 'selected' : ''}>${escapeHtml(m.nameFa)} (${escapeHtml(m.yearsLabel)})</option>`,
      )
      .join('');

    container.querySelectorAll<HTMLElement>('[data-usage]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.usage === usageMode);
    });

    const targetAmp =
      usageMode === 'upgrade' ? activeModel.upgradedAmperage : activeModel.recommendedAmperage;

    container.querySelector<HTMLDivElement>('#fp-note')!.innerHTML = `
      ${icons.bolt({ size: 16 })}
      <span>
        <strong>${t('مشخصات استاندارد:', 'المواصفات القياسية:')}</strong> ${t('قطب', 'قطب')} ${escapeHtml(localizePolarity(activeModel.polarity))} · ${t('ابعاد', 'الأبعاد')} <span class="tabular" dir="ltr">${escapeHtml(activeModel.dimensions)}</span><br />
        ${escapeHtml(activeModel.note ?? '')}
      </span>
    `;

    const primaryList: Product[] =
      usageMode === 'upgrade' && activeModel.upgradeBatteries.length > 0
        ? [...activeModel.upgradeBatteries, ...activeModel.standardBatteries]
        : [...activeModel.standardBatteries, ...activeModel.upgradeBatteries];

    const seen = new Set<string>();
    const deduped = primaryList.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    container.querySelector<HTMLDivElement>('#fp-results')!.innerHTML = `
      <div class="finder-result-banner">
        <div>
          <div class="finder-car-title">${escapeHtml(activeModel.nameFa)}</div>
          <div class="finder-car-sub">${active ? `${t('موجودی زنده در', 'المخزون المباشر لدى')} ${escapeHtml(active.name)}` : ''}</div>
        </div>
        <span class="finder-amp-pill tabular">
          ${icons.bolt({ size: 15 })}
          ${t('پیشنهاد:', 'الاقتراح:')} ${toPersianDigits(targetAmp)} ${t('آمپر', 'أمبير')}
        </span>
      </div>

      <div class="finder-match-list">
        ${deduped
          .map((p, idx) => {
            const netPrice = Math.max(0, p.basePrice - p.scrapDiscountAmount);
            const pName = localizeProductName(p.nameFa);
            return `
              <article class="finder-match-row">
                <a href="/products/${escapeHtml(p.slug)}">
                  <img src="${escapeHtml(resolveProductImage(p))}" alt="${escapeHtml(pName)}" class="finder-match-img" loading="lazy" />
                </a>
                <div class="finder-match-body">
                  <h3 class="finder-match-title">
                    <a href="/products/${escapeHtml(p.slug)}" class="product-card-name-link">${escapeHtml(pName)}</a>
                    ${idx === 0 ? `<span class="cap-tag">${t('پیشنهاد اول', 'الاقتراح الأول')}</span>` : ''}
                  </h3>
                  <div class="finder-match-specs tabular">
                    <span>${toPersianDigits(p.amperage)} ${t('آمپر', 'أمبير')}</span>
                    <span>${t('قطب', 'قطب')} ${escapeHtml(localizePolarity(p.polarity))}</span>
                    <span>${toPersianDigits(p.warrantyMonths)} ${t('ماه گارانتی', 'شهراً ضمان')}</span>
                    <span>${
                      p.availableQty > 0
                        ? `<strong style="color:#4ade80">${t(`موجود (${toPersianDigits(p.availableQty)} عدد)`, `متوفر (${toPersianDigits(p.availableQty)} قطعة)`)}</strong>`
                        : `<span style="color:#fbbf24">${t('در شعبه فعلی ناموجود', 'غير متوفر في الفرع الحالي')}</span>`
                    }</span>
                  </div>
                </div>
                <div class="finder-match-action">
                  <div class="tabular">
                    <strong class="price-value">${formatPrice(netPrice)}</strong>
                    <span class="price-unit">${t('تومان با داغی', 'تومان مع القديمة')}</span>
                  </div>
                  ${
                    p.availableQty > 0
                      ? `<button type="button" class="btn btn-primary btn-sm" data-finder-add="${escapeHtml(p.id)}">
                          ${icons.cart({ size: 14 })} ${t('افزودن به سبد', 'أضف إلى السلة')}
                        </button>`
                      : p.alternativeDealer
                        ? `<button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(p.alternativeDealer.id)}">
                            ${t('موجود در شعبه دیگر', 'متوفر في فرع آخر')} (${formatDistanceKm(p.alternativeDealer.distanceKm)})
                          </button>`
                        : `<button type="button" class="btn btn-secondary btn-sm" disabled>${t('ناموجود', 'غير متوفر')}</button>`
                  }
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  async function load(): Promise<void> {
    const s = getState();
    try {
      const data = await api.getVehicles({
        lat: s.location.lat,
        lng: s.location.lng,
        dealerId: s.activeDealer?.id,
      });
      if (disposed) return;
      makes = data.makes;
      models = data.models;
      renderUI();
    } catch {
      container.querySelector<HTMLDivElement>('#fp-results')!.innerHTML =
        `<div class="catalog-empty"><p>دریافت اطلاعات خودروها انجام نشد.</p></div>`;
    }
  }

  const findProductById = (id: string): Product | undefined => {
    for (const m of models) {
      const found = [...m.standardBatteries, ...m.upgradeBatteries].find((p) => p.id === id);
      if (found) return found;
    }
    return undefined;
  };

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#finder-city-btn')) {
      openLocationModal();
      return;
    }
    const mk = t.closest<HTMLElement>('[data-pick-make]');
    if (mk) {
      selectedMakeId = mk.dataset.pickMake!;
      selectedModelId = models.find((m) => m.makeId === selectedMakeId)?.id || '';
      renderUI();
      return;
    }
    const us = t.closest<HTMLElement>('[data-usage]');
    if (us) {
      usageMode = us.dataset.usage as 'standard' | 'upgrade';
      renderUI();
      return;
    }
    const addBtn = t.closest<HTMLElement>('[data-finder-add]');
    if (addBtn) {
      const product = findProductById(addBtn.dataset.finderAdd!);
      if (product) {
        const res = addProductToCart(product);
        if (res.ok) showToast(`${product.nameFa} به سبد خرید اضافه شد.`, 'success');
        else if (res.reason === 'max_stock')
          showToast(`حداکثر موجودی این شعبه (${toPersianDigits(res.qty ?? 0)} عدد) در سبد است.`, 'warning');
      }
      return;
    }
    const sw = t.closest<HTMLElement>('[data-switch-dealer]');
    if (sw) {
      void selectActiveDealer(sw.dataset.switchDealer!).then(() => {
        showToast(`شعبه سفارش تغییر یافت: ${getState().activeDealer?.name ?? ''}`, 'success');
      });
    }
  };

  const onChange = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id === 'fp-model') {
      selectedModelId = (t as HTMLSelectElement).value;
      renderUI();
    }
  };

  const onInput = (e: Event) => {
    const tEl = e.target as HTMLElement;
    if (tEl.id !== 'fp-make-search') return;
    makeSearch = (tEl as HTMLInputElement).value;
    const q = normalizePersian(makeSearch);
    if (q) {
      const matchedModel = models.find((md) => normalizePersian(md.nameFa).includes(q));
      if (matchedModel) {
        selectedMakeId = matchedModel.makeId;
        selectedModelId = matchedModel.id;
      }
    }
    renderUI();
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('input', onInput);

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
    container.removeEventListener('input', onInput);
  };
}
