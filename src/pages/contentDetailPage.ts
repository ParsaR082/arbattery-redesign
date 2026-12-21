import { api } from '../services/api';
import type { ContentPost } from '../types';
import { icons } from '../utils/icons';
import { escapeHtml } from '../utils/persian';
import { t } from '../i18n';

export function renderContentDetailPage(
  container: HTMLElement,
  kind: 'news' | 'article',
  slug: string,
): () => void {
  let disposed = false;
  const isNews = kind === 'news';
  const basePath = isNews ? '/news' : '/articles';
  const listLabel = isNews ? t('اخبار و رویدادها', 'الأخبار والفعاليات') : t('مقالات تخصصی', 'المقالات التخصصية');

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner" id="content-detail-root">
        <div class="page-loading">${t('در حال بارگذاری متن کامل...', 'جارٍ تحميل النص الكامل...')}</div>
      </div>
    </section>
  `;

  async function load(): Promise<void> {
    const root = container.querySelector<HTMLDivElement>('#content-detail-root');
    if (!root) return;
    try {
      const { post, related } = await api.getContentDetail(slug, kind);
      if (disposed) return;

      const paragraphs = (post.bodyText || post.excerpt)
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

      root.innerHTML = `
        <nav class="breadcrumbs" aria-label="${t('مسیر صفحه', 'مسار الصفحة')}">
          <a href="/">${t('خانه', 'الرئيسية')}</a>
          <span>/</span>
          <a href="${basePath}">${listLabel}</a>
          <span>/</span>
          <span>${escapeHtml(post.title)}</span>
        </nav>

        <article class="content-article-shell">
          <div class="pdp-meta-row">
            <span class="nearest-pill">${post.kind === 'news' ? t('خبر رسمی', 'خبر رسمي') : t('مقاله تخصصی', 'مقال تخصصي')}</span>
            ${post.publishedDate ? `<span class="cap-tag tabular">${escapeHtml(post.publishedDate)}</span>` : ''}
          </div>

          <h1 class="content-article-title">${escapeHtml(post.title)}</h1>

          ${
            post.imageUrl
              ? `<div class="content-article-cover">
                  <img src="${escapeHtml(post.imageUrl)}" alt="${escapeHtml(post.title)}" />
                </div>`
              : ''
          }

          <div class="content-article-body">
            ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>

          <div class="inline-cta-row" style="margin-top:24px;">
            <a href="${basePath}" class="btn btn-secondary btn-sm">${t('بازگشت به', 'العودة إلى')} ${listLabel}</a>
            ${
              post.sourceUrl
                ? `<a href="${escapeHtml(post.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">
                    ${t('مشاهده نسخه اصلی در azarbattery.com', 'عرض النسخة الأصلية على azarbattery.com')}
                    ${icons.arrowLeft({ size: 14 })}
                  </a>`
                : ''
            }
          </div>
        </article>

        ${
          related.length > 0
            ? `<div style="margin-top:44px;">
                <h2 class="sub-section-title" style="margin-bottom:16px;">${t('مطالب مرتبط', 'مواضيع ذات صلة')}</h2>
                <div class="editorial-strip-grid">
                  ${related
                    .map(
                      (r: ContentPost) => `
                    <a href="/${r.kind === 'news' ? 'news' : 'articles'}/${encodeURIComponent(r.slug)}" class="brand-card editorial-card">
                      <span class="cap-tag tabular" style="width:fit-content;">${r.kind === 'news' ? t('خبر', 'خبر') : t('مقاله', 'مقال')}${r.publishedDate ? ` · ${escapeHtml(r.publishedDate)}` : ''}</span>
                      <h3 class="editorial-title">${escapeHtml(r.title)}</h3>
                      <span class="brand-card-link">${t('مطالعه مطلب', 'قراءة المقال')} ${icons.arrowLeft({ size: 14 })}</span>
                    </a>
                  `,
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
      `;
    } catch {
      root.innerHTML = `
        <div class="catalog-empty">
          <p>${t('مطلب درخواستی یافت نشد.', 'لم يتم العثور على المحتوى المطلوب.')}</p>
          <a href="${basePath}" class="btn btn-primary btn-sm">${t('بازگشت به', 'العودة إلى')} ${listLabel}</a>
        </div>
      `;
    }
  }

  void load();

  return () => {
    disposed = true;
  };
}
