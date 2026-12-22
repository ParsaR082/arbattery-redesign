import { api } from '../services/api';
import { getState, subscribe } from '../state/store';
import type { SiteConfig } from '../types';
import { ASSETS } from '../utils/assets';
import { icons } from '../utils/icons';
import { escapeHtml, toPersianDigits } from '../utils/persian';
import { isAr, t } from '../i18n';

export function renderAboutPage(container: HTMLElement): () => void {
  let disposed = false;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="about-layout">
          <div>
            <h1 class="section-title">${t('گروه صنعتی <span class="accent">آذر باتری</span> ارومیه از ۱۳۷۸', 'مجموعة <span class="accent">آذر باتري</span> الصناعية في أورمية منذ 1999')}</h1>
            <p class="about-body">
              ${t(
                'هلدینگ آذر باتری ارومیه از نخستین روزهای تأسیس خود در سال ۱۳۷۸، مسیر خود را بر پایه دانش بومی، نوآوری صنعتی و تعهد به توسعه پایدار ترسیم کرده است. این مجموعه با ظرفیت اولیه تولید <strong>۵۰ هزار باتری استارتر در سال</strong> آغاز به کار کرد و امروز با تکیه بر متخصصان و ماشین‌آلات پیشرفته جهانی، توان تولید خود را به <strong>بیش از ۱٫۵ میلیون باتری در سال</strong> رسانده است.',
                'منذ الأيام الأولى لتأسيسها عام 1999، رسمت مجموعة آذر باتري القابضة في أورمية مسارها على أساس المعرفة المحلية والابتكار الصناعي والالتزام بالتنمية المستدامة. بدأت المجموعة بطاقة إنتاجية أولية بلغت <strong>50 ألف بطارية تشغيل سنوياً</strong>، ووصلت اليوم بفضل الخبراء والآلات العالمية المتقدمة إلى <strong>أكثر من 1.5 مليون بطارية سنوياً</strong>.',
              )}
            </p>
            <p class="about-body">
              ${t(
                'در مسیر توسعه این هلدینگ، <strong>بیش از ۱٬۰۰۰ فرصت شغلی مستقیم و غیرمستقیم</strong> ایجاد شده است. واحد تحقیق و توسعه (R&amp;D) شرکت با آزمایشگاه‌های تخصصی شیمی، متالورژی، تست عملکرد و تزریق پلیمری، نسل جدید باتری‌های استارتر را با <strong>تکنولوژی نانوکربن و آلیاژ و اسید اختصاصی</strong> تولید می‌کند. محصولات این گروه به عنوان تأمین‌کننده اصلی خطوط تولید (OEM) به شرکت‌های <strong>ایران‌خودرو، سایپا و ماموت</strong> عرضه می‌شود.',
                'على مسار تطوير هذه المجموعة، تم توفير <strong>أكثر من 1,000 فرصة عمل مباشرة وغير مباشرة</strong>. تنتج وحدة البحث والتطوير (R&amp;D) عبر مختبرات الكيمياء وعلم المعادن واختبار الأداء والحقن البوليمري الجيل الجديد من بطاريات التشغيل باستخدام <strong>تقنية النانوكربون وسبائك وأحماض مخصصة</strong>، وهي المورد الرئيسي (OEM) لخطوط إنتاج <strong>إيران خودرو وسايبا وماموت</strong>.',
              )}
            </p>
            <p class="about-body">
              ${t(
                'اصل بنیادین ما <strong>«توسعه پایدار با محوریت انسان»</strong> است. در راستای اهداف کربن صفر، آذر باتری در خطوط تولید <strong>باتری‌های لیتیمی و سدیمی، پنل‌های خورشیدی و خودروهای برقی و هیبریدی</strong> سرمایه‌گذاری می‌کند تا نقشی فعال در زنجیره تأمین انرژی‌های پاک ایفا کند.',
                'مبدؤنا الأساسي هو <strong>«التنمية المستدامة المتمحورة حول الإنسان»</strong>. وفي سبيل أهداف الحياد الكربوني، تستثمر آذر باتري في خطوط إنتاج <strong>بطاريات الليثيوم والصوديوم والألواح الشمسية والمركبات الكهربائية والهجينة</strong> للمساهمة الفاعلة في سلسلة توريد الطاقة النظيفة.',
              )}
            </p>
            <div class="inline-cta-row">
              <a href="/products" class="btn btn-primary">
                ${t('مشاهده سبد محصولات', 'عرض سلة المنتجات')}
                ${icons.arrowLeft({ size: 16 })}
              </a>
              <a href="/contact" class="btn btn-secondary">${t('ارتباط با ما و اخذ نمایندگی', 'التواصل وطلب الوكالة')}</a>
            </div>
          </div>

          <div class="about-showcase-frame">
            <img src="${ASSETS.batteryImg}" alt="${t('باتری پرچمدار توربومکس تولید گروه صنعتی آذر باتری', 'بطارية توربومكس الرائدة من إنتاج مجموعة آذر باتري الصناعية')}" />
          </div>
        </div>

        <div class="stats-strip" id="about-stats-strip">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت آمار از پایگاه داده...', 'جارٍ جلب الإحصاءات من قاعدة البيانات...')}</div>
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('خانواده <span class="accent">برندهای</span> رسمی باتری', 'عائلة <span class="accent">العلامات</span> الرسمية للبطاريات')}</h2>
            <p class="section-lead" id="about-brands-lead">${t('تمامی محصولات فعال از پایگاه داده رسمی استخراج و به موجودی زنده شعب متصل شده‌اند.', 'جميع المنتجات النشطة مستخرجة من قاعدة البيانات الرسمية ومرتبطة بالمخزون المباشر للفروع.')}</p>
          </div>
        </div>

        <div class="brand-matrix" id="about-brands-grid">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت برندها از پایگاه داده...', 'جارٍ جلب العلامات من قاعدة البيانات...')}</div>
        </div>
      </div>
    </section>

    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('شرکت‌های تخصصی <span class="accent">هلدینگ آذر باتری</span>', 'الشركات التخصصية في <span class="accent">مجموعة آذر باتري</span>')}</h2>
            <p class="section-lead">${t('همکاری ساختارمند در تمامی مراحل تولید، بازیافت، تزریق پلیمری، طراحی، بازاریابی و خدمات پس از فروش.', 'تعاون منظّم في جميع مراحل الإنتاج وإعادة التدوير والحقن البوليمري والتصميم والتسويق وخدمات ما بعد البيع.')}</p>
          </div>
        </div>

        <div class="holding-grid" id="about-holding-grid">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت اطلاعات شرکت‌ها از پایگاه داده...', 'جارٍ جلب بيانات الشركات من قاعدة البيانات...')}</div>
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('زیرساخت‌های تولید و <span class="accent">نسل آینده</span> انرژی', 'البنية التحتية للإنتاج و<span class="accent">الجيل القادم</span> من الطاقة')}</h2>
            <p class="section-lead">${t('توسعه مستمر از خطوط باتری‌های سربی-اسیدی و کلسیمی تا مجتمع باتری‌های لیتیمی و سدیمی.', 'تطوير مستمر من خطوط بطاريات الرصاص والكالسيوم إلى مجمع بطاريات الليثيوم والصوديوم.')}</p>
          </div>
        </div>

        <div class="dispatch-list is-three-col" id="about-offices-grid">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت دفاتر و کارخانه‌ها از پایگاه داده...', 'جارٍ جلب المكاتب والمصانع من قاعدة البيانات...')}</div>
        </div>
      </div>
    </section>

    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('اخبار و رویدادهای <span class="accent">آذر باتری</span>', 'أخبار وفعاليات <span class="accent">آذر باتري</span>')}</h2>
            <p class="section-lead">${t('گزیده تازه‌ترین نمایشگاه‌ها، پروژه‌های توسعه‌ای و نشست‌های صنعتی خوانده‌شده از پایگاه داده.', 'مختارات من أحدث المعارض والمشاريع التطويرية واللقاءات الصناعية من قاعدة البيانات.')}</p>
          </div>
          <div class="location-actions">
            <a href="/news" class="btn btn-secondary btn-sm">${t('مشاهده همه اخبار', 'عرض جميع الأخبار')}</a>
            <a href="/articles" class="btn btn-ghost btn-sm">${t('مقالات تخصصی', 'المقالات التخصصية')}</a>
          </div>
        </div>

        <div class="editorial-strip-grid" id="about-news-strip">
          <div class="page-loading" style="grid-column:1/-1;">${t('در حال دریافت اخبار از پایگاه داده...', 'جارٍ جلب الأخبار من قاعدة البيانات...')}</div>
        </div>
      </div>
    </section>
  `;

  function renderConfig(cfg: SiteConfig): void {
    if (disposed) return;
    const ar = isAr();
    const st = cfg.settings.companyStats;

    const statsEl = container.querySelector<HTMLDivElement>('#about-stats-strip');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-cell">
          <div class="stat-value tabular">${escapeHtml(ar ? st.foundedYearAr : st.foundedYearFa)}</div>
          <div class="stat-label">${t('سال تأسیس با ظرفیت اولیه ۵۰ هزار باتری', 'سنة التأسيس بطاقة أولية 50 ألف بطارية')}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-value tabular">${escapeHtml(ar ? st.capacityAr : st.capacityFa)}</div>
          <div class="stat-label">${t('ظرفیت تولید سالانه در کارخانه ارومیه', 'الطاقة الإنتاجية السنوية في مصنع أورمية')}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-value tabular">${escapeHtml(ar ? st.jobsAr : st.jobsFa)}</div>
          <div class="stat-label">${t('فرصت شغلی مستقیم و غیرمستقیم', 'فرصة عمل مباشرة وغير مباشرة')}</div>
        </div>
        <div class="stat-cell">
          <div class="stat-value" dir="ltr">IATF 16949</div>
          <div class="stat-label">${escapeHtml(cfg.settings.standards.join(' · '))}</div>
        </div>
      `;
    }

    const brandsLead = container.querySelector<HTMLParagraphElement>('#about-brands-lead');
    if (brandsLead) {
      brandsLead.textContent = t(
        `تمامی ${toPersianDigits(cfg.liveCounts.productsCount)} محصول فعال از کاتالوگ رسمی در پایگاه داده ثبت و به موجودی زنده شعب متصل شده‌اند.`,
        `تم تسجيل جميع المنتجات الـ ${toPersianDigits(cfg.liveCounts.productsCount)} النشطة من الكتالوج الرسمي وربطها بالمخزون المباشر للفروع.`,
      );
    }

    const brandsEl = container.querySelector<HTMLDivElement>('#about-brands-grid');
    if (brandsEl) {
      brandsEl.innerHTML = cfg.brands
        .map(
          (b) => `
          <a href="/products?brand=${encodeURIComponent(b.brandEn)}" class="brand-card">
            <div class="brand-card-top">
              <strong class="brand-card-en" dir="ltr">${escapeHtml(b.brandEn)}</strong>
              <span class="cap-tag">${escapeHtml(ar ? b.nameAr : b.nameFa)}</span>
            </div>
            <div class="brand-card-role">${escapeHtml(ar ? b.tagAr : b.tagFa)}</div>
            <p class="brand-card-desc">${escapeHtml(ar ? b.descAr : b.descFa)}</p>
            <span class="brand-card-link">
              ${t('مشاهده محصولات', 'عرض المنتجات')}
              ${icons.arrowLeft({ size: 14 })}
            </span>
          </a>
        `,
        )
        .join('');
    }

    const holdingEl = container.querySelector<HTMLDivElement>('#about-holding-grid');
    if (holdingEl) {
      holdingEl.innerHTML = cfg.holdingCompanies
        .map(
          (co) => `
          <article class="dispatch-card holding-card">
            <h3 class="dispatch-title">${escapeHtml(ar ? co.nameAr : co.nameFa)}</h3>
            <div class="brand-card-role">${escapeHtml(ar ? co.roleAr : co.roleFa)}</div>
            <p class="dispatch-desc">${escapeHtml(ar ? co.descAr : co.descFa)}</p>
          </article>
        `,
        )
        .join('');
    }

    const officesEl = container.querySelector<HTMLDivElement>('#about-offices-grid');
    if (officesEl) {
      officesEl.innerHTML = cfg.offices
        .slice(0, 3)
        .map(
          (o) => `
          <article class="dispatch-card">
            <h3 class="dispatch-title">${escapeHtml(ar ? o.titleAr : o.titleFa)}</h3>
            <p class="dispatch-addr">${escapeHtml(ar ? o.addressAr : o.addressFa)}</p>
            <p class="dispatch-desc">${escapeHtml(ar ? o.descriptionAr : o.descriptionFa)}</p>
          </article>
        `,
        )
        .join('');
    }
  }

  const initialCfg = getState().siteConfig;
  if (initialCfg) {
    renderConfig(initialCfg);
  } else {
    void api.getSiteConfig().then(renderConfig).catch(() => {});
  }

  const unsub = subscribe((s, reason) => {
    if (reason === 'config' && s.siteConfig) renderConfig(s.siteConfig);
  });

  void api
    .getContentList({ kind: 'news', limit: 6 })
    .then((res) => {
      if (disposed) return;
      const strip = container.querySelector<HTMLDivElement>('#about-news-strip');
      if (!strip) return;
      strip.innerHTML = res.items
        .map(
          (item) => `
          <a href="/news/${encodeURIComponent(item.slug)}" class="brand-card editorial-card">
            <span class="cap-tag tabular" style="width:fit-content;">${item.publishedDate ? escapeHtml(item.publishedDate) : t('خبر رسمی', 'خبر رسمي')}</span>
            <h3 class="editorial-title">${escapeHtml(item.title)}</h3>
            <span class="brand-card-link">
              ${t('مشاهده خبر کامل', 'قراءة الخبر الكامل')}
              ${icons.arrowLeft({ size: 14 })}
            </span>
          </a>
        `,
        )
        .join('');
    })
    .catch(() => {
      const strip = container.querySelector<HTMLDivElement>('#about-news-strip');
      if (strip) {
        strip.innerHTML = `<div class="catalog-empty" style="grid-column:1/-1;"><p>${t('دریافت اخبار انجام نشد.', 'تعذّر جلب الأخبار.')}</p></div>`;
      }
    });

  return () => {
    disposed = true;
    unsub();
  };
}
