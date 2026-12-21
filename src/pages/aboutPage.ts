import { api } from '../services/api';
import { ASSETS } from '../utils/assets';
import { icons } from '../utils/icons';
import { escapeHtml } from '../utils/persian';
import { t } from '../i18n';

const HOLDING_COMPANIES = [
  {
    name: 'آذر باتری',
    role: 'هسته تولید باتری‌های خودرویی و صنعتی',
    desc: 'تولید بیش از ۱٫۵ میلیون باتری استارتر و صنعتی در سال با تکنولوژی نانوکربن، آلیاژ و اسید اختصاصی.',
  },
  {
    name: 'ذوب فلزات رنگین آذر',
    role: 'بازیافت مسئولانه و کاهش آلایندگی',
    desc: 'بازیافت ضایعات باتری با استاندارد بهینه‌سازی‌شده و حرکت به‌سوی فناوری‌های ترکیبی هیدرومتالورژی و پیرومتالورژی.',
  },
  {
    name: 'دریا پلاستیک',
    role: 'تولید جعبه باتری و تزریق پلیمری',
    desc: 'طراحی قالب و تولید بدنه‌های پلیمری مقاوم مطابق استانداردهای حرارتی و ضربه‌ای صنعت خودرو.',
  },
  {
    name: 'رادین تجارت رامان',
    role: 'بازرگانی، پخش و زنجیره تأمین',
    desc: 'پشتیبانی از تأمین مواد اولیه، صادرات و توسعه شبکه فروش در بازارهای داخلی و منطقه‌ای.',
  },
  {
    name: 'آذر محرکه',
    role: 'توسعه فناوری‌های محرکه و انرژی نو',
    desc: 'همراهی با زنجیره تأمین انرژی پاک و فناوری‌های مرتبط با خودروهای برقی و هیبریدی.',
  },
  {
    name: 'نگین طراحان آذر پویا',
    role: 'طراحی، برندینگ و ارتباطات گروه',
    desc: 'مدیریت یکپارچه طراحی صنعتی، بسته‌بندی، بازاریابی و تجربه مشتری در سطح هلدینگ.',
  },
  {
    name: 'آنیل طب آذران',
    role: 'حوزه تخصصی تجهیزات و خدمات وابسته',
    desc: 'یکی از هفت بازوی تخصصی گروه در راستای تکمیل سبد فعالیت‌ها و توسعه پایدار منطقه‌ای.',
  },
];

const BATTERY_BRANDS = [
  {
    brand: 'TURBOmax',
    nameFa: 'توربومکس',
    tag: 'پرچمدار سیلد کلسیمی',
    desc: 'مهندسی‌شده برای خودروهای توربوشارژ و آپشن‌دار با توان استارت سرد بالا و دوام چرخه‌ای طولانی.',
  },
  {
    brand: 'Azar',
    nameFa: 'آذر',
    tag: 'خودرویی، سنگین و UPS',
    desc: 'محصول اصیل و شناخته‌شده کارخانه ارومیه با سبد کامل از سواری تا ناوگان تجاری و صنعتی.',
  },
  {
    brand: 'Sulifan',
    nameFa: 'سولیفان',
    tag: 'کلسیمی اقتصادی و پایدار',
    desc: 'گزینه‌ای قابل‌اعتماد برای ترددهای روزمره شهری و شرایط آب‌وهوایی سردسیر شمال‌غرب کشور.',
  },
  {
    brand: 'Yak',
    nameFa: 'یاک',
    tag: 'قدرت صنعتی و سنگین',
    desc: 'مقاوم در برابر لرزش، دمای بالا و تخلیه‌های عمیق برای کامیون‌ها، اتوبوس‌ها و ماشین‌آلات راهسازی.',
  },
  {
    brand: 'Vigor',
    nameFa: 'ویگور',
    tag: 'عملکرد متوازن شهری',
    desc: 'پایداری ولتاژ قابل‌اتکا در ترافیک شهری و خودروهای سدان و هاچ‌بک داخلی و مونتاژی.',
  },
  {
    brand: 'Zeus',
    nameFa: 'زئوس',
    tag: 'مقاوم برای اقلیم گرم و سرد',
    desc: 'طراحی بدنه و شبکه صفحات تقویت‌شده برای عملکرد بی‌وقفه در سفرهای طولانی بین‌شهری.',
  },
  {
    brand: 'Filtron',
    nameFa: 'فیلترون',
    tag: 'سواری و کاربری پایدار',
    desc: 'تأمین انرژی مطمئن و پایدار در قالب‌های پرکاربرد سواری L1، L2، D23 و L3.',
  },
];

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

        <div class="stats-strip">
          <div class="stat-cell">
            <div class="stat-value tabular">${t('۱۳۷۸', '1999')}</div>
            <div class="stat-label">${t('سال تأسیس با ظرفیت اولیه ۵۰ هزار باتری', 'سنة التأسيس بطاقة أولية 50 ألف بطارية')}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value tabular">${t('۱٫۵+ میلیون', '+1.5 مليون')}</div>
            <div class="stat-label">${t('ظرفیت تولید سالانه در کارخانه ارومیه', 'الطاقة الإنتاجية السنوية في مصنع أورمية')}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value tabular">${t('۱٬۰۰۰+', '+1,000')}</div>
            <div class="stat-label">${t('فرصت شغلی مستقیم و غیرمستقیم', 'فرصة عمل مباشرة وغير مباشرة')}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value" dir="ltr">IATF 16949</div>
            <div class="stat-label">ISO 9001:2015 · ISIRI · IQNet · CSQ AUTO</div>
          </div>
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">${t('خانواده <span class="accent">۷ برند</span> رسمی باتری', 'عائلة <span class="accent">7 علامات</span> رسمية للبطاريات')}</h2>
            <p class="section-lead">${t('تمامی ۱۰۲ محصول فعال از کاتالوگ رسمی azarbattery.com استخراج و با موجودی زنده شعب متصل شده‌اند.', 'جميع المنتجات الـ 102 النشطة مستخرجة من الكتالوج الرسمي لـ azarbattery.com ومرتبطة بالمخزون المباشر للفروع.')}</p>
          </div>
        </div>

        <div class="brand-matrix">
          ${BATTERY_BRANDS.map(
            (b) => `
            <a href="/products?brand=${encodeURIComponent(b.brand)}" class="brand-card">
              <div class="brand-card-top">
                <strong class="brand-card-en" dir="ltr">${escapeHtml(b.brand)}</strong>
                <span class="cap-tag">${escapeHtml(b.nameFa)}</span>
              </div>
              <div class="brand-card-role">${escapeHtml(b.tag)}</div>
              <p class="brand-card-desc">${escapeHtml(b.desc)}</p>
              <span class="brand-card-link">
                مشاهده محصولات
                ${icons.arrowLeft({ size: 14 })}
              </span>
            </a>
          `,
          ).join('')}
        </div>
      </div>
    </section>

    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">۷ شرکت تخصصی <span class="accent">هلدینگ آذر باتری</span></h2>
            <p class="section-lead">همکاری ساختارمند در تمامی مراحل تولید، بازیافت، تزریق پلیمری، طراحی، بازاریابی و خدمات پس از فروش.</p>
          </div>
        </div>

        <div class="holding-grid">
          ${HOLDING_COMPANIES.map(
            (co) => `
            <article class="dispatch-card holding-card">
              <h3 class="dispatch-title">${escapeHtml(co.name)}</h3>
              <div class="brand-card-role">${escapeHtml(co.role)}</div>
              <p class="dispatch-desc">${escapeHtml(co.desc)}</p>
            </article>
          `,
          ).join('')}
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">زیرساخت‌های تولید و <span class="accent">نسل آینده</span> انرژی</h2>
            <p class="section-lead">توسعه مستمر از خطوط باتری‌های سربی-اسیدی و کلسیمی تا مجتمع باتری‌های لیتیمی و سدیمی.</p>
          </div>
        </div>

        <div class="dispatch-list is-three-col">
          <article class="dispatch-card">
            <h3 class="dispatch-title">کارخانه مرکزی ارومیه</h3>
            <p class="dispatch-addr">ارومیه، شهرک صنعتی فاز ۱، خیابان دوم، بلوک ۲۴</p>
            <p class="dispatch-desc">مرکز تولید باتری‌های سیلد و استاندارد، آزمایشگاه‌های تست استارت سرد، شیمی، متالورژی و تزریق بدنه پلیمری.</p>
          </article>

          <article class="dispatch-card">
            <h3 class="dispatch-title">مجتمع باتری‌های لیتیمی و سدیمی</h3>
            <p class="dispatch-addr">ارومیه، کیلومتر ۱۲ جاده شهید کلانتری</p>
            <p class="dispatch-desc">پروژه توسعه‌ای نسل جدید ذخیره‌سازی انرژی با تمرکز بر سلول‌های لیتیمی و سدیمی در مسیر اهداف کربن صفر.</p>
          </article>

          <article class="dispatch-card">
            <h3 class="dispatch-title">دفتر مرکزی تهران</h3>
            <p class="dispatch-addr">تهران، بزرگراه فتح، بعد از پل اندیشه، لاین کندرو، کیلومتر ۱۹، زیر پل شهرقدس</p>
            <p class="dispatch-desc">هماهنگی تأمین OEM خودروسازان، پشتیبانی کلان نمایندگان کشور و مدیریت شبکه توزیع مرکزی.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="page-section">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">اخبار و رویدادهای <span class="accent">آذر باتری</span></h2>
            <p class="section-lead">گزیده تازه‌ترین نمایشگاه‌ها، پروژه‌های توسعه‌ای و نشست‌های صنعتی خوانده‌شده از پایگاه داده.</p>
          </div>
          <div class="location-actions">
            <a href="/news" class="btn btn-secondary btn-sm">مشاهده همه اخبار</a>
            <a href="/articles" class="btn btn-ghost btn-sm">مقالات تخصصی</a>
          </div>
        </div>

        <div class="editorial-strip-grid" id="about-news-strip">
          <div class="page-loading" style="grid-column:1/-1;">در حال دریافت اخبار از پایگاه داده...</div>
        </div>
      </div>
    </section>
  `;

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
            <span class="cap-tag tabular" style="width:fit-content;">${item.publishedDate ? escapeHtml(item.publishedDate) : 'خبر رسمی'}</span>
            <h3 class="editorial-title">${escapeHtml(item.title)}</h3>
            <span class="brand-card-link">
              مشاهده خبر کامل
              ${icons.arrowLeft({ size: 14 })}
            </span>
          </a>
        `,
        )
        .join('');
    })
    .catch(() => {});

  return () => {
    disposed = true;
  };
}
