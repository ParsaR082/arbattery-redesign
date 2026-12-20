import { ASSETS } from '../utils/assets';
import { icons } from '../utils/icons';
import { escapeHtml } from '../utils/persian';

const BRANDS = [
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
    tag: 'صنعتی، UPS و موتورسیکلت',
    desc: 'تأمین انرژی پیوسته برای سامانه‌های برق اضطراری و باتری‌های کامپکت موتورسیکلت.',
  },
];

export function renderAboutPage(container: HTMLElement): () => void {
  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="about-layout">
          <div>
            <h1 class="section-title">مهندسی و تولید صنعتی <span class="accent">آذر باتری</span> از ۱۳۷۸</h1>
            <p class="about-body">
              گروه صنعتی آذر باتری ارومیه یکی از تولیدکنندگان پیشرو باتری‌های خودرویی و صنعتی در ایران است که به صورت یک هلدینگ صنعتی یکپارچه شامل خطوط تولید باتری، صنایع ذوب و بازیافت فلزات، تزریق پلاستیک مهندسی و آزمایشگاه‌های کنترل کیفیت و تحقیق و توسعه (R&amp;D) فعالیت می‌کند.
            </p>
            <p class="about-body">
              محصولات این گروه به عنوان تأمین‌کننده اصلی خطوط تولید (OEM) به شرکت‌های <strong>ایران‌خودرو، سایپا و گروه صنعتی ماموت</strong> عرضه می‌شود و از طریق شبکه نمایندگان مجاز در سراسر کشور همراه با گارانتی دیجیتال در دسترس مصرف‌کنندگان است.
            </p>
            <div class="inline-cta-row">
              <a href="/products" class="btn btn-primary">
                مشاهده سبد محصولات
                ${icons.arrowLeft({ size: 16 })}
              </a>
              <a href="/contact" class="btn btn-secondary">درخواست همکاری و نمایندگی</a>
            </div>
          </div>

          <div class="about-showcase-frame">
            <img src="${ASSETS.batteryImg}" alt="باتری پرچمدار توربومکس تولید گروه صنعتی آذر باتری" />
          </div>
        </div>

        <div class="stats-strip">
          <div class="stat-cell">
            <div class="stat-value tabular">۱۳۷۸</div>
            <div class="stat-label">سال تأسیس کارخانه در ارومیه</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value tabular">۷ برند</div>
            <div class="stat-label">سبد تخصصی از سواری تا صنعتی</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value tabular">۴ رده</div>
            <div class="stat-label">سواری، سنگین، UPS و موتورسیکلت</div>
          </div>
          <div class="stat-cell">
            <div class="stat-value" dir="ltr">ISO/TS 16949</div>
            <div class="stat-label">استاندارد ISIRI · IQNet · CSQ AUTO</div>
          </div>
        </div>
      </div>
    </section>

    <section class="page-section is-obsidian">
      <div class="section-inner">
        <div class="section-head">
          <div>
            <h2 class="section-title">خانواده <span class="accent">۷ برند</span> رسمی آذر باتری</h2>
            <p class="section-lead">برای مشاهده محصولات و موجودی زنده هر برند در نزدیک‌ترین شعبه، روی برند موردنظر کلیک کنید.</p>
          </div>
        </div>

        <div class="brand-matrix">
          ${BRANDS.map(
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
            <h2 class="section-title">زیرساخت‌های تولید و <span class="accent">نسل آینده</span> انرژی</h2>
            <p class="section-lead">توسعه مستمر از خطوط باتری‌های سربی-اسیدی و کلسیمی تا سرمایه‌گذاری در مجتمع باتری‌های لیتیمی و سدیمی.</p>
          </div>
        </div>

        <div class="dispatch-list is-three-col">
          <article class="dispatch-card">
            <h3 class="dispatch-title">کارخانه مرکزی ارومیه</h3>
            <p class="dispatch-addr">ارومیه، شهرک صنعتی فاز ۱، خیابان دوم، بلوک ۲۴</p>
            <p class="dispatch-desc">مرکز تولید باتری‌های سیلد و استاندارد، آزمایشگاه‌های تست استارت سرد، ذوب فلزات و تزریق بدنه پلیمری.</p>
          </article>

          <article class="dispatch-card">
            <h3 class="dispatch-title">مجتمع باتری‌های لیتیمی و سدیمی</h3>
            <p class="dispatch-addr">ارومیه، کیلومتر ۱۲ جاده شهید کلانتری</p>
            <p class="dispatch-desc">پروژه توسعه‌ای نسل جدید ذخیره‌سازی انرژی با تمرکز بر سلول‌های لیتیمی و سدیمی برای کاربردهای مدرن و صنعتی.</p>
          </article>

          <article class="dispatch-card">
            <h3 class="dispatch-title">دفتر مرکزی تهران</h3>
            <p class="dispatch-addr">تهران، بزرگراه فتح، بعد از پل اندیشه، لاین کندرو، کیلومتر ۱۹، زیر پل شهرقدس</p>
            <p class="dispatch-desc">هماهنگی تأمین OEM خودروسازان، پشتیبانی کلان نمایندگان کشور و مدیریت شبکه توزیع مرکزی.</p>
          </article>
        </div>
      </div>
    </section>
  `;

  return () => {};
}
