import { ApiError, api } from '../services/api';
import { getState } from '../state/store';
import { icons } from '../utils/icons';
import {
  escapeHtml,
  isValidIranMobile,
  normalizeIranPhone,
  toPersianDigits,
} from '../utils/persian';
import { showToast } from '../components/toast';
import { t } from '../i18n';

export function renderContactPage(container: HTMLElement): () => void {
  const s = getState();
  const active = s.activeDealer;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:28px;">
          <div>
            <h1 class="section-title">${t('تماس با <span class="accent">آذر باتری</span>', 'اتصل بـ <span class="accent">آذر باتري</span>')}</h1>
            <p class="section-lead">
              ${t(
                'ارتباط مستقیم با کارخانه مرکزی ارومیه، دفتر تهران، بخش اعطای نمایندگی و پشتیبانی خدمات پس از فروش.',
                'التواصل المباشر مع المصنع المركزي في أورمية ومكتب طهران وقسم منح الوكالات ودعم خدمات ما بعد البيع.',
              )}
            </p>
          </div>
          <a href="/dealers" class="btn btn-secondary btn-sm">
            ${icons.pin({ size: 15 })}
            ${t('نقشه نمایندگان مجاز', 'خريطة الوكلاء المعتمدين')}
          </a>
        </div>

        <div class="contact-grid">
          <div class="dispatch-list">
            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.store({ size: 17 })} ${t('کارخانه مرکزی ارومیه', 'المصنع المركزي في أورمية')}</h2>
              <p class="dispatch-addr">${t('ارومیه، شهرک صنعتی فاز ۱، خیابان دوم، بلوک ۲۴', 'أورمية، المدينة الصناعية المرحلة 1، الشارع الثاني، بلوك 24')}</p>
              <div class="dispatch-phones tabular">
                <a href="tel:04432723620">${icons.phone({ size: 14 })} ${toPersianDigits('044-32723620')}</a>
                <a href="tel:04432723222">${icons.phone({ size: 14 })} ${toPersianDigits('044-32723222')}</a>
                <a href="tel:04432723422">${icons.phone({ size: 14 })} ${toPersianDigits('044-32723422')}</a>
              </div>
              <div class="dispatch-phones">
                <a href="mailto:info@azarbattery.com" dir="ltr">info@azarbattery.com</a>
                <a href="mailto:info@azarbattery.ir" dir="ltr">info@azarbattery.ir</a>
                <a href="mailto:azarbattery.co@gmail.com" dir="ltr">azarbattery.co@gmail.com</a>
              </div>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.bolt({ size: 17 })} ${t('مجتمع باتری‌های لیتیمی و سدیمی', 'مجمع بطاريات الليثيوم والصوديوم')}</h2>
              <p class="dispatch-addr">${t('ارومیه، کیلومتر ۱۲ جاده شهید کلانتری', 'أورمية، كيلومتر 12 طريق الشهيد كلانتري')}</p>
              <p class="dispatch-desc">${t('واحد توسعه فناوری و تولید نسل آینده باتری‌های صنعتی و ذخیره‌سازی انرژی.', 'وحدة تطوير التقنية وإنتاج الجيل القادم من البطاريات الصناعية وتخزين الطاقة.')}</p>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.navigation({ size: 17 })} ${t('دفتر مرکزی تهران', 'المكتب الرئيسي في طهران')}</h2>
              <p class="dispatch-addr">${t('تهران، بزرگراه فتح، بعد از پل اندیشه، لاین کندرو، کیلومتر ۱۹، زیر پل شهرقدس', 'طهران، أوتوستراد فتح، بعد جسر أنديشه، المسار البطيء، كيلومتر 19، تحت جسر شهر قدس')}</p>
              <div class="dispatch-phones tabular">
                <a href="tel:02144994206">${icons.phone({ size: 14 })} ${toPersianDigits('021-44994206')}</a>
              </div>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.pin({ size: 17 })} ${t('نمایندگی رسمی فروش ارومیه (مرتاض)', 'الوكيل الرسمي للمبيعات في أورمية (مرتاض)')}</h2>
              <p class="dispatch-addr">${t('ارومیه، خیابان ولیعصر، نرسیده به باباساعی، نبش کوچه شهید پیکار', 'أورمية، شارع وليعصر، قبل باباساعي، زاوية زقاق الشهيد بيكار')}</p>
              <div class="dispatch-phones tabular">
                <a href="tel:04432387610">${icons.phone({ size: 14 })} ${toPersianDigits('044-32387610')}</a>
                <a href="https://www.instagram.com/azarbattery.co/" target="_blank" rel="noopener noreferrer" dir="ltr">Instagram: @azarbattery.co</a>
                <a href="https://www.aparat.com/azarbattery_urmia" target="_blank" rel="noopener noreferrer" dir="ltr">Aparat: azarbattery_urmia</a>
              </div>
            </article>

            ${
              active
                ? `<article class="nearest-dealer-card">
                    <div class="nearest-card-top">
                      <span class="nearest-pill">${icons.pin({ size: 13 })} ${t('نزدیک‌ترین نمایندگی فعال شما', 'أقرب وكيل نشط إليك')}</span>
                    </div>
                    <h3 class="nearest-dealer-name">${escapeHtml(active.name)}</h3>
                    <p class="nearest-dealer-address">${escapeHtml(active.address)}</p>
                    <div class="inline-cta-row" style="margin-top:4px;">
                      <a href="tel:${escapeHtml(active.phone)}" class="btn btn-primary btn-sm tabular">
                        ${icons.phone({ size: 14 })} ${toPersianDigits(active.phone)}
                      </a>
                      <a href="/dealers" class="btn btn-secondary btn-sm">${t('مسیریابی روی نقشه', 'التوجيه عبر الخريطة')}</a>
                    </div>
                  </article>`
                : ''
            }
          </div>

          <div class="form-card" id="contact-form-wrap">
            <h2 class="sub-section-title">${t('ارسال پیام یا درخواست اخذ نمایندگی', 'إرسال رسالة أو طلب وكالة رسمية')}</h2>
            <p class="section-lead" style="margin-top:0;font-size:0.88rem;">
              ${t('درخواست شما در سامانه ثبت شده و کد پیگیری یکتا برای پیگیری سریع صادر می‌شود.', 'يتم تسجيل طلبك في المنظومة وإصدار رمز متابعة فريد للمتابعة السريعة.')}
            </p>

            <form id="contact-form" style="display:flex;flex-direction:column;gap:16px;">
              <div class="field-group">
                <label class="field-label" for="cnt-category">${t('موضوع پیام', 'موضوع الرسالة')}</label>
                <select class="field-select" id="cnt-category">
                  <option value="support">${t('خدمات پس از فروش و پشتیبانی', 'خدمات ما بعد البيع والدعم الفني')}</option>
                  <option value="management">${t('ارتباط با مدیریت', 'التواصل مع الإدارة')}</option>
                  <option value="dealership">${t('درخواست اخذ نمایندگی رسمی', 'طلب الحصول على وكالة رسمية')}</option>
                  <option value="fleet">${t('تأمین عمده و ناوگان سازمانی', 'التوريد بالجملة وأساطيل الشركات')}</option>
                  <option value="feedback">${t('پیشنهادات و انتقادات', 'المقترحات والملاحظات')}</option>
                  <option value="other">${t('سایر موارد', 'مواضيع أخرى')}</option>
                </select>
              </div>

              <div class="form-grid-2">
                <div class="field-group">
                  <label class="field-label" for="cnt-name">${t('نام و نام خانوادگی', 'الاسم الكامل')}</label>
                  <input type="text" class="field-input" id="cnt-name" placeholder="${t('مثلاً سارا کریمی', 'مثال: سارة كريمي')}" required />
                </div>

                <div class="field-group">
                  <label class="field-label" for="cnt-phone">${t('شماره موبایل', 'رقم الجوال')}</label>
                  <input
                    type="tel"
                    class="field-input tabular"
                    id="cnt-phone"
                    dir="ltr"
                    placeholder="09141234567"
                    required
                  />
                </div>
              </div>

              <div class="field-group">
                <label class="field-label" for="cnt-city">${t('شهر / استان', 'المدينة / المحافظة')}</label>
                <input
                  type="text"
                  class="field-input"
                  id="cnt-city"
                  value="${escapeHtml(s.location.cityName)}"
                  placeholder="${t('مثلاً ارومیه', 'مثال: أورمية')}"
                  required
                />
              </div>

              <div class="field-group">
                <label class="field-label" for="cnt-message">${t('متن پیام', 'نص الرسالة')}</label>
                <textarea
                  class="field-textarea"
                  id="cnt-message"
                  rows="5"
                  placeholder="${t('جزئیات درخواست خود را بنویسید (حداقل ۱۰ کاراکتر)...', 'اكتب تفاصيل طلبك (10 أحرف على الأقل)...')}"
                  required
                ></textarea>
              </div>

              <button type="submit" class="btn btn-primary" id="cnt-submit-btn">
                ${t('ثبت پیام و دریافت کد پیگیری', 'إرسال الرسالة واستلام رمز المتابعة')}
                ${icons.arrowLeft({ size: 16 })}
              </button>
            </form>

            <div id="cnt-receipt-slot"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  const onSubmit = async (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.id !== 'contact-form') return;
    e.preventDefault();

    const category = (container.querySelector('#cnt-category') as HTMLSelectElement).value;
    const fullName = (container.querySelector('#cnt-name') as HTMLInputElement).value.trim();
    const phoneRaw = (container.querySelector('#cnt-phone') as HTMLInputElement).value.trim();
    const phone = normalizeIranPhone(phoneRaw);
    const cityName = (container.querySelector('#cnt-city') as HTMLInputElement).value.trim();
    const message = (container.querySelector('#cnt-message') as HTMLTextAreaElement).value.trim();

    if (!isValidIranMobile(phone)) {
      showToast('شماره موبایل معتبر وارد کنید (مثلاً 09141234567).', 'warning');
      return;
    }
    if (message.length < 10) {
      showToast('متن پیام باید حداقل ۱۰ کاراکتر باشد.', 'warning');
      return;
    }

    const btn = container.querySelector<HTMLButtonElement>('#cnt-submit-btn')!;
    const receiptSlot = container.querySelector<HTMLDivElement>('#cnt-receipt-slot')!;
    btn.disabled = true;

    try {
      const res = await api.sendContact({ category, fullName, phone, cityName, message });
      receiptSlot.innerHTML = `
        <div class="order-receipt">
          <div class="receipt-badge">${icons.check({ size: 18 })} پیام شما با موفقیت در پایگاه داده ثبت شد</div>
          <div style="font-size:0.86rem;color:var(--muted-silver);">کد پیگیری درخواست:</div>
          <div class="receipt-code tabular" dir="ltr">${escapeHtml(res.trackingCode)}</div>
          <p style="font-size:0.82rem;color:var(--steel-gray);">کارشناسان گروه صنعتی آذر باتری در اولین ساعت کاری با شما تماس می‌گیرند.</p>
        </div>
      `;
      form.reset();
      (container.querySelector('#cnt-city') as HTMLInputElement).value = getState().location.cityName;
      showToast(`پیام شما با کد ${res.trackingCode} ثبت شد.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ثبت پیام انجام نشد.', 'warning');
    } finally {
      btn.disabled = false;
    }
  };

  container.addEventListener('submit', onSubmit);

  return () => {
    container.removeEventListener('submit', onSubmit);
  };
}
