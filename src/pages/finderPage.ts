import { api } from '../services/api';
import { addProductToCart, getState, selectActiveDealer, subscribe } from '../state/store';
import type { Product, VehicleMake, VehicleModel } from '../types';
import { getProductImage } from '../utils/assets';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  formatDistanceKm,
  formatPrice,
  toPersianDigits,
} from '../utils/persian';
import { openLocationModal } from '../components/shell';
import { showToast } from '../components/toast';

export function renderFinderPage(container: HTMLElement, query: URLSearchParams): () => void {
  let disposed = false;
  let makes: VehicleMake[] = [];
  let models: VehicleModel[] = [];
  let selectedMakeId = query.get('make') || '';
  let selectedModelId = query.get('model') || '';
  let usageMode: 'standard' | 'upgrade' = 'standard';

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">یافتن باتری <span class="accent">دقیق</span> خودروی شما</h1>
            <p class="section-lead" id="finder-dealer-lead">بر اساس موجودی زنده نزدیک‌ترین نمایندگی به شما</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="finder-city-btn">
            ${icons.pin({ size: 15 })}
            تغییر شهر
          </button>
        </div>

        <div class="make-chips-grid" id="finder-makes-chips"></div>

        <div class="finder-shell" style="margin-top:24px;">
          <div class="finder-controls">
            <div class="field-group">
              <label class="field-label" for="fp-model">مدل خودرو</label>
              <select class="field-select" id="fp-model"></select>
            </div>

            <div class="field-group">
              <span class="field-label">میزان مصرف برقی خودرو</span>
              <div class="fulfillment-toggle">
                <button type="button" class="fulfill-btn is-active" data-usage="standard">استاندارد کارخانه</button>
                <button type="button" class="fulfill-btn" data-usage="upgrade">سیستم صوتی / آپشن</button>
              </div>
            </div>

            <div class="finder-spec-note" id="fp-note"></div>
          </div>

          <div class="finder-results" id="fp-results">
            <div class="page-loading">در حال دریافت پایگاه داده خودروها...</div>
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
      lead.innerHTML = `پیشنهادهای سازگار با موجودی واقعی <strong>${escapeHtml(active.name)}</strong> (${formatDistanceKm(active.distanceKm)})`;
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

    container.querySelector<HTMLDivElement>('#finder-makes-chips')!.innerHTML = makes
      .map(
        (m) => `
      <button type="button" class="make-chip ${m.id === selectedMakeId ? 'is-active' : ''}" data-pick-make="${escapeHtml(m.id)}">
        ${icons.car({ size: 15 })}
        <span>${escapeHtml(m.nameFa)}</span>
      </button>
    `,
      )
      .join('');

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
        <strong>مشخصات استاندارد:</strong> قطب ${escapeHtml(activeModel.polarity)} · ابعاد <span class="tabular" dir="ltr">${escapeHtml(activeModel.dimensions)}</span><br />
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
          <div class="finder-car-sub">${active ? `موجودی زنده در ${escapeHtml(active.name)}` : ''}</div>
        </div>
        <span class="finder-amp-pill tabular">
          ${icons.bolt({ size: 15 })}
          پیشنهاد: ${toPersianDigits(targetAmp)} آمپر
        </span>
      </div>

      <div class="finder-match-list">
        ${deduped
          .map((p, idx) => {
            const netPrice = Math.max(0, p.basePrice - p.scrapDiscountAmount);
            return `
              <article class="finder-match-row">
                <a href="/products/${escapeHtml(p.slug)}">
                  <img src="${getProductImage(p.imageVariant)}" alt="${escapeHtml(p.nameFa)}" class="finder-match-img" loading="eager" />
                </a>
                <div class="finder-match-body">
                  <h3 class="finder-match-title">
                    <a href="/products/${escapeHtml(p.slug)}" class="product-card-name-link">${escapeHtml(p.nameFa)}</a>
                    ${idx === 0 ? '<span class="cap-tag">پیشنهاد اول</span>' : ''}
                  </h3>
                  <div class="finder-match-specs tabular">
                    <span>${toPersianDigits(p.amperage)} آمپر</span>
                    <span>قطب ${escapeHtml(p.polarity)}</span>
                    <span>${toPersianDigits(p.warrantyMonths)} ماه گارانتی</span>
                    <span>${
                      p.availableQty > 0
                        ? `<strong style="color:#4ade80">موجود (${toPersianDigits(p.availableQty)} عدد)</strong>`
                        : `<span style="color:#fbbf24">در شعبه فعلی ناموجود</span>`
                    }</span>
                  </div>
                </div>
                <div class="finder-match-action">
                  <div class="tabular">
                    <strong class="price-value">${formatPrice(netPrice)}</strong>
                    <span class="price-unit">تومان با داغی</span>
                  </div>
                  ${
                    p.availableQty > 0
                      ? `<button type="button" class="btn btn-primary btn-sm" data-finder-add="${escapeHtml(p.id)}">
                          ${icons.cart({ size: 14 })} افزودن به سبد
                        </button>`
                      : p.alternativeDealer
                        ? `<button type="button" class="btn btn-secondary btn-sm" data-switch-dealer="${escapeHtml(p.alternativeDealer.id)}">
                            موجود در شعبه دیگر (${formatDistanceKm(p.alternativeDealer.distanceKm)})
                          </button>`
                        : `<button type="button" class="btn btn-secondary btn-sm" disabled>ناموجود</button>`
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
