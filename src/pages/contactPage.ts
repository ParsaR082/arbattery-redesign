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

export function renderContactPage(container: HTMLElement): () => void {
  const s = getState();
  const active = s.activeDealer;

  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="section-head" style="margin-bottom:28px;">
          <div>
            <h1 class="section-title">تماس با <span class="accent">آذر باتری</span></h1>
            <p class="section-lead">
              ارتباط مستقیم با کارخانه مرکزی ارومیه، دفتر تهران، بخش اعطای نمایندگی و پشتیبانی خدمات پس از فروش.
            </p>
          </div>
          <a href="/dealers" class="btn btn-secondary btn-sm">
            ${icons.pin({ size: 15 })}
            نقشه نمایندگان مجاز
          </a>
        </div>

        <div class="contact-grid">
          <div class="dispatch-list">
            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.store({ size: 17 })} کارخانه مرکزی ارومیه</h2>
              <p class="dispatch-addr">ارومیه، شهرک صنعتی فاز ۱، خیابان دوم، بلوک ۲۴</p>
              <div class="dispatch-phones tabular">
                <a href="tel:04432723620">${icons.phone({ size: 14 })} ۰۴۴-۳۲۷۲۳۶۲۰</a>
                <a href="tel:04432723222">${icons.phone({ size: 14 })} ۰۴۴-۳۲۷۲۳۲۲۲</a>
                <a href="tel:04432723422">${icons.phone({ size: 14 })} ۰۴۴-۳۲۷۲۳۴۲۲</a>
              </div>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.bolt({ size: 17 })} مجتمع باتری‌های لیتیمی و سدیمی</h2>
              <p class="dispatch-addr">ارومیه، کیلومتر ۱۲ جاده شهید کلانتری</p>
              <p class="dispatch-desc">واحد توسعه فناوری و تولید نسل آینده باتری‌های صنعتی و ذخیره‌سازی انرژی.</p>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.navigation({ size: 17 })} دفتر مرکزی تهران</h2>
              <p class="dispatch-addr">تهران، بزرگراه فتح، بعد از پل اندیشه، لاین کندرو، کیلومتر ۱۹، زیر پل شهرقدس</p>
              <div class="dispatch-phones tabular">
                <a href="tel:02144994206">${icons.phone({ size: 14 })} ۰۲۱-۴۴۹۹۴۲۰۶</a>
              </div>
            </article>

            <article class="dispatch-card">
              <h2 class="dispatch-title">${icons.pin({ size: 17 })} نمایندگی رسمی فروش ارومیه (مرتاض)</h2>
              <p class="dispatch-addr">ارومیه، خیابان ولیعصر، نرسیده به باباساعی، نبش کوچه شهید پیکار</p>
              <div class="dispatch-phones tabular">
                <a href="tel:04432387610">${icons.phone({ size: 14 })} ۰۴۴-۳۲۳۸۷۶۱۰</a>
                <a href="mailto:info@azarbattery.com" dir="ltr">info@azarbattery.com</a>
              </div>
            </article>

            ${
              active
                ? `<article class="nearest-dealer-card">
                    <div class="nearest-card-top">
                      <span class="nearest-pill">${icons.pin({ size: 13 })} نزدیک‌ترین نمایندگی فعال شما</span>
                    </div>
                    <h3 class="nearest-dealer-name">${escapeHtml(active.name)}</h3>
                    <p class="nearest-dealer-address">${escapeHtml(active.address)}</p>
                    <div class="inline-cta-row" style="margin-top:4px;">
                      <a href="tel:${escapeHtml(active.phone)}" class="btn btn-primary btn-sm tabular">
                        ${icons.phone({ size: 14 })} ${toPersianDigits(active.phone)}
                      </a>
                      <a href="/dealers" class="btn btn-secondary btn-sm">مسیریابی روی نقشه</a>
                    </div>
                  </article>`
                : ''
            }
          </div>

          <div class="form-card" id="contact-form-wrap">
            <h2 class="sub-section-title">ارسال پیام یا درخواست اخذ نمایندگی</h2>
            <p class="section-lead" style="margin-top:0;font-size:0.88rem;">
              درخواست شما در سامانه ثبت شده و کد پیگیری یکتا برای پیگیری سریع صادر می‌شود.
            </p>

            <form id="contact-form" style="display:flex;flex-direction:column;gap:16px;">
              <div class="field-group">
                <label class="field-label" for="cnt-category">موضوع پیام</label>
                <select class="field-select" id="cnt-category">
                  <option value="support">پشتیبانی و خدمات پس از فروش</option>
                  <option value="dealership">درخواست اخذ نمایندگی رسمی</option>
                  <option value="fleet">تأمین عمده و ناوگان سازمانی</option>
                  <option value="feedback">پیشنهاد یا انتقاد</option>
                </select>
              </div>

              <div class="form-grid-2">
                <div class="field-group">
                  <label class="field-label" for="cnt-name">نام و نام خانوادگی</label>
                  <input type="text" class="field-input" id="cnt-name" placeholder="مثلاً سارا کریمی" required />
                </div>

                <div class="field-group">
                  <label class="field-label" for="cnt-phone">شماره موبایل</label>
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
                <label class="field-label" for="cnt-city">شهر / استان</label>
                <input
                  type="text"
                  class="field-input"
                  id="cnt-city"
                  value="${escapeHtml(s.location.cityName)}"
                  placeholder="مثلاً ارومیه"
                  required
                />
              </div>

              <div class="field-group">
                <label class="field-label" for="cnt-message">متن پیام</label>
                <textarea
                  class="field-textarea"
                  id="cnt-message"
                  rows="5"
                  placeholder="جزئیات درخواست خود را بنویسید (حداقل ۱۰ کاراکتر)..."
                  required
                ></textarea>
              </div>

              <button type="submit" class="btn btn-primary" id="cnt-submit-btn">
                ثبت پیام و دریافت کد پیگیری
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
