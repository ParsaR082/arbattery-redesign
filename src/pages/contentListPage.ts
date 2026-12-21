import { api } from '../services/api';
import type { ContentPost } from '../types';
import { icons } from '../utils/icons';
import { escapeHtml, toPersianDigits } from '../utils/persian';
import { t } from '../i18n';

export function renderContentListPage(
  container: HTMLElement,
  kind: 'news' | 'article',
): () => void {
  let disposed = false;
  let search = '';
  let offset = 0;
  let total = 0;
  let items: ContentPost[] = [];
  let searchTimer = 0;
  const pageSize = 12;

  const isNews = kind === 'news';
  const heading = isNews
    ? t('اخبار و رویدادهای <span class="accent">آذر باتری</span>', 'أخبار وفعاليات <span class="accent">آذر باتري</span>')
    : t('مقالات و دانشنامه <span class="accent">تخصصی</span>', 'المقالات والموسوعة <span class="accent">التخصصية</span>');
  const lead = isNews
    ? t(
        'مجموعه کامل اخبار نمایشگاه‌ها، پروژه‌های توسعه‌ای و نشست‌های صنعتی استخراج‌شده از azarbattery.com',
        'المجموعة الكاملة لأخبار المعارض والمشاريع التطويرية واللقاءات الصناعية من azarbattery.com',
      )
    : t(
        'مجموعه کامل مقالات فنی باتری‌های خودرویی، صنعتی (UPS) و فناوری‌های نوین انرژی از azarbattery.com',
        'المجموعة الكاملة للمقالات الفنية حول بطاريات السيارات والصناعية (UPS) وتقنيات الطاقة الحديثة من azarbattery.com',
      );
  const basePath = isNews ? '/news' : '/articles';

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:24px;">
          <div>
            <h1 class="section-title">${heading}</h1>
            <p class="section-lead" id="content-list-lead">${lead}</p>
          </div>
          <div class="category-tabs" role="tablist" aria-label="${t('بخش‌های محتوا', 'أقسام المحتوى')}">
            <a href="/news" class="category-tab ${isNews ? 'is-active' : ''}" style="text-decoration:none;">${t('اخبار', 'الأخبار')}</a>
            <a href="/articles" class="category-tab ${!isNews ? 'is-active' : ''}" style="text-decoration:none;">${t('مقالات', 'المقالات')}</a>
          </div>
        </div>

        <div class="catalog-toolbar" style="margin-bottom:24px;">
          <div class="city-search-wrap" style="min-width:260px;max-width:420px;width:100%;">
            ${icons.search({ size: 15 })}
            <input
              type="text"
              class="city-search-input"
              id="content-search-input"
              placeholder="${t('جستجو در عنوان یا خلاصه مطالب...', 'ابحث في العنوان أو ملخص المحتوى...')}"
              autocomplete="off"
            />
          </div>
          <span class="tabular" id="content-total-badge" style="color:var(--steel-gray);font-size:0.86rem;"></span>
        </div>

        <div class="content-cards-grid" id="content-cards-grid">
          <div class="page-loading">${t('در حال دریافت اطلاعات از پایگاه داده...', 'جارٍ تحميل البيانات من قاعدة البيانات...')}</div>
        </div>

        <div class="home-products-action" id="content-load-more-wrap" hidden>
          <button type="button" class="btn btn-secondary" id="content-load-more-btn">
            ${t('نمایش مطالب بیشتر', 'عرض المزيد')}
          </button>
        </div>
      </div>
    </section>
  `;

  function renderCards(): void {
    const grid = container.querySelector<HTMLDivElement>('#content-cards-grid');
    const badge = container.querySelector<HTMLSpanElement>('#content-total-badge');
    const moreWrap = container.querySelector<HTMLDivElement>('#content-load-more-wrap');
    if (badge) badge.textContent = `${toPersianDigits(total)} ${isNews ? t('خبر', 'خبر') : t('مقاله', 'مقال')}`;
    if (moreWrap) moreWrap.hidden = items.length >= total;
    if (!grid) return;

    if (items.length === 0) {
      grid.innerHTML = `<div class="catalog-empty"><p>${t('مطلبی مطابق جستجوی شما یافت نشد.', 'لم يتم العثور على محتوى يطابق بحثك.')}</p></div>`;
      return;
    }

    grid.innerHTML = items
      .map(
        (post) => `
        <a href="${basePath}/${encodeURIComponent(post.slug)}" class="brand-card content-post-card">
          ${
            post.imageUrl
              ? `<div class="content-card-media"><img src="${escapeHtml(post.imageUrl)}" alt="${escapeHtml(post.title)}" loading="lazy" decoding="async" /></div>`
              : ''
          }
          <div class="content-card-body">
            <span class="cap-tag tabular" style="width:fit-content;">
              ${isNews ? t('خبر', 'خبر') : t('مقاله', 'مقال')}${post.publishedDate ? ` · ${escapeHtml(post.publishedDate)}` : ''}
            </span>
            <h2 class="editorial-title">${escapeHtml(post.title)}</h2>
            <p class="brand-card-desc">${escapeHtml(post.excerpt)}</p>
            <span class="brand-card-link">
              ${t('مشاهده متن کامل', 'قراءة النص الكامل')}
              ${icons.arrowLeft({ size: 14 })}
            </span>
          </div>
        </a>
      `,
      )
      .join('');
  }

  async function load(append = false): Promise<void> {
    if (!append) offset = 0;
    try {
      const res = await api.getContentList({
        kind,
        search: search || undefined,
        limit: pageSize,
        offset,
      });
      if (disposed) return;
      total = res.total;
      items = append ? [...items, ...res.items] : res.items;
      offset = items.length;
      renderCards();
    } catch {
      const grid = container.querySelector<HTMLDivElement>('#content-cards-grid');
      if (grid && !append) {
        grid.innerHTML = `<div class="catalog-empty"><p>دریافت اطلاعات از سرور انجام نشد.</p></div>`;
      }
    }
  }

  const onInput = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.id !== 'content-search-input') return;
    search = (t as HTMLInputElement).value.trim();
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void load(false), 220);
  };

  const onClick = (e: Event) => {
    const t = e.target as HTMLElement;
    if (t.closest('#content-load-more-btn')) {
      void load(true);
    }
  };

  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  void load(false);

  return () => {
    disposed = true;
    window.clearTimeout(searchTimer);
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
  };
}
