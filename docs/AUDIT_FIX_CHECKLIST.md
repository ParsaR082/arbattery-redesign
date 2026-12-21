# چک‌لیست اصلاحات فنی، امنیتی و دیتابیس — آذر باتری

این سند بر اساس ممیزی کامل فنی، امنیتی، پایگاه داده SQLite و ارتباط فرانت‌اند/بک‌اند تهیه شده و **تمامی موارد به ترتیب اولویت (بحرانی → مهم → متوسط → بهبود فنی) اصلاح و تست شده‌اند.**

> **قانون ثابت:** در تمام اصلاحات، ظاهر، چیدمان، تایپوگرافی، رنگ‌ها، ویدیو و انیمیشن سینمایی بخش **Hero** صفحه اصلی بدون کوچک‌ترین تغییر حفظ شده‌اند.

---

## اولویت P0 — بحرانی (Critical)

- [x] **1-1. تکرارپذیری کامل دیتابیس (Fresh Clone Seed Snapshot)**
  - اسنپ‌شات داده‌های واقعی در `server/data/seed/` (`product-media.json`، `dealer-states.json`، `content-posts.json`) ذخیره و در `server/catalogSync.ts` به‌صورت idempotent متصل شد.
  - تست با ایجاد یک فایل SQLite خام موقت انجام شد: `102` محصول با تصویر، `3` پرچمدار، `3` نمایندگی فعال رسمی از `16`، `122` خبر/مقاله، `0` خطای FK و `quick_check: ok`.

- [x] **2-1. امن‌سازی ورود پنل نمایندگان و هش رمزها**
  - Rate Limit دقیق روی `POST /api/v1/dealer/login` (هم روی IP واقعی و هم روی کد نمایندگی) اضافه شد (تست شده: پس از ۸ تلاش ناموفق → `429`).
  - `hashSecret` به `crypto.scryptSync` با Salt تصادفی ارتقا یافت و `verifySecret` هش‌های قدیمی SHA-256 را هنگام لاگین موفق به‌صورت خودکار ارتقا می‌دهد.
  - در `production`، تنظیم `DEALER_TOKEN_SECRET` اجباری است و در `development` به‌جای secret هاردکدشده، کلید تصادفی امن تولید می‌شود.
  - اندپوینت `POST /api/v1/dealer/logout` و جدول `revoked_tokens` اضافه شد (تست شده: `dashboard` پس از خروج → `401`).

- [x] **2-2. حذف Backdoor کد `1234` و افشای `devHintCode` در اجرای `npm start`**
  - فایل‌های `server/dev.mjs` و `server/prod.mjs` اضافه و اسکریپت‌های `package.json` به‌صورت cross-platform به `NODE_ENV=development` و `NODE_ENV=production` متصل شدند.
  - نمایش `devHintCode` و bypass توسعه فقط به `process.env.NODE_ENV === 'development'` محدود شد.
  - دکمه‌های حساب نمونه پنل نمایندگی فقط در `import.meta.env.DEV` رندر می‌شوند.

- [x] **2-3. رفع افشای اطلاعات شخصی مشتریان (IDOR / PII Leak)**
  - `GET /api/v1/orders/:orderNumber`: Rate Limit اضافه شد و اطلاعات حساس (نام، موبایل، آدرس، یادداشت) فقط با تایید شماره موبایل (`?phone=...`) یا توکن نمایندگی مجری سفارش نمایش داده می‌شوند.
  - `GET /api/v1/warranty/check`: Rate Limit اضافه شد، `customerName` ماسک می‌شود و `orderNumber` در پاسخ عمومی حذف گردید (تست شده: `"مه**** اح***"` و `orderNumber: null`).
  - فرم تایید شماره موبایل به `src/pages/orderTrackingPage.ts` اضافه شد.

---

## اولویت P1 — مهم (High)

- [x] **2-4. جلوگیری از جعل `X-Forwarded-For`، محدودیت OTP روی موبایل و پاک‌سازی حافظه Rate Limiter**
  - اعتماد به `X-Forwarded-For` و `CF-Connecting-IP` در `server/index.ts` و `server/geoip.ts` فقط با `TRUST_PROXY=true` فعال می‌شود (تست شده: جعل هدر `X-Forwarded-For` دور زدن Rate Limit را متوقف کرد).
  - محدودیت جداگانه روی شماره موبایل هدف در `POST /api/v1/auth/request-otp` (۵ درخواست در ۱۰ دقیقه) اضافه شد.
  - پاک‌سازی دوره‌ای `rateBuckets` با سقف `MAX_RATE_BUCKETS = 10_000` اضافه شد.

- [x] **2-5. رفع Partial Path Traversal، باگ `Range` در استریم MP4 و هدرهای امنیتی**
  - شرط مسیر فایل استاتیک در `serveStaticSpa` با `path.resolve` و `DIST_DIR + path.sep` ایمن شد.
  - اعتبارسنجی کامل بازه `Range` برای ویدیوهای `.mp4` با پاسخ `416 Range Not Satisfiable` پیاده‌سازی شد.
  - هدرهای امنیتی `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy` و `Permissions-Policy` روی تمام پاسخ‌ها اضافه شدند.

- [x] **3-1. رفع Race Condition در مصرف OTP، ادغام آیتم‌های تکراری سبد و کنترل روش پرداخت**
  - بررسی و حذف اتمیک `otp_codes` به داخل تراکنش `withTransaction` منتقل شد.
  - ادغام `productId`های تکراری در `POST /api/v1/orders` قبل از بررسی سقف ۲۰ عدد و موجودی انجام می‌شود.
  - سفارش با روش پرداخت `online` بدون تایید درگاه بانکی دیگر `PAID` ثبت نمی‌شود و با وضعیت `PENDING_PAYMENT` ذخیره می‌گردد.

- [x] **3-2. کنترل فاصله و قابلیت‌های نمایندگی برای نصب سیار**
  - در `POST /api/v1/orders` قابلیت `supports_onsite_install`، `supports_scrap_exchange` و شعاع سرویس نصب سیار (`MAX_ONSITE_RADIUS_KM = 80`) بررسی می‌شود (تست شده: شیراز → تهران با خطای `400 OUT_OF_ONSITE_RADIUS` رد شد).
  - در `src/pages/checkoutPage.ts` گزینه نصب سیار در فاصله بیش از ۸۰ کیلومتر به‌صورت خودکار غیرفعال و با هشدار فارسی نمایش داده می‌شود.

- [x] **3-3. اصلاح فعال‌سازی گارانتی (`POST /api/v1/warranty/activate`)**
  - شرط `is_active = 1` روی `dealerId` هنگام فعال‌سازی گارانتی اضافه شد تا ثبت گارانتی روی شعب غیرفعال مسدود شود.

- [x] **1-2. اتصال کامل محصولات واقعی جدید به جدول خودروها (`vehicle_battery_map`)**
  - در `server/catalogSync.ts` باتری‌های سواری هم‌آمپراژ به‌صورت خودکار به مدل‌های خودروی سازگار متصل شدند (تعداد محصولات متصل به خودروها از **۱۴** به **۵۹** افزایش یافت).

---

## اولویت P2 — متوسط (Medium)

- [x] **1-3. صدور گارانتی برای تمام اقلام و تعداد باتری‌های سفارش + اصلاح داده نمونه قدیمی**
  - در `POST /api/v1/orders` به ازای تمام اقلام و تعداد واحدهای هر سفارش گواهی دیجیتال مستقل در `warranties` صادر می‌شود.
  - رکورد نمونه `AZW-1405-1003` به نمایندگی فعال رسمی `dlr_urmia_valiasr` منتقل شد (هم در دیتابیس زنده و هم در `catalogSync.ts`).

- [x] **1-4. افزودن قیدهای `CHECK` به اسکیمای SQLite**
  - قیدهای `CHECK` روی `products` (`category`, `amperage`, `voltage`, `cca`, `warranty_months`, `base_price`, `scrap_discount_amount`)، `orders` (`fulfillment_type`, `payment_method`, `status`, مبالغ `>= 0`)، `order_items` (`amperage > 0`, `quantity > 0`, `unit_price >= 0`) و `warranties` (`amperage > 0`, `status`) در `server/db.ts` اضافه شدند.

- [x] **3-4. تفکیک نوع محتوا (`news`/`article`) و بهینه‌سازی کوئری SQL در `/api/v1/content`**
  - فیلتر `WHERE`، شمارش `COUNT(*)` و `LIMIT/OFFSET` در `GET /api/v1/content` به SQL منتقل شدند.
  - پارامتر `?kind=news|article` به `GET /api/v1/content/:slug` و `src/pages/contentDetailPage.ts` اضافه شد (تست شده: باز کردن مقاله با `?kind=news` → `404`).

- [x] **3-5. رفع تداخل مختصات در `selectActiveDealer` و اطلاع‌رسانی حذف کالا در سبد**
  - `selectActiveDealer` دیگر نام شهر کاربر را با مختصات قبلی ناهماهنگ نمی‌کند.
  - `reconcileCartWithActiveDealer` در صورت حذف یا کاهش تعداد کالا پس از تغییر شعبه، Toast فارسی واضح نمایش می‌دهد.

- [x] **4-1. مدیریت ایمن `decodeURIComponent` در کلاینت و سرور**
  - توابع `safeDecodeParam` (سرور) و `safeDecodeSegment` (کلاینت) جایگزین فراخوانی مستقیم `decodeURIComponent` شدند (تست شده: `/api/v1/products/%E0%A4%A` → `400`).

- [x] **4-2. جلوگیری از Race Condition در فرانت‌اند**
  - شمارنده ترتیبی درخواست (`loadSeq`) به `productsPage.ts`، `dealersPage.ts` و `homePage.ts` اضافه شد تا پاسخ‌های قدیمی روی وضعیت جدید ننشینند.

- [x] **4-3. همگام‌سازی بنر پرچمدار و فیلترهای صفحه `/products` با دیتابیس واقعی**
  - بنر پرچمدار (`turbomax-66`) در `productsPage.ts` اکنون از دیتابیس واقعی و گالری ۳ زاویه `.webp` تغذیه می‌شود.
  - برچسب فیلتر آمپراژ سنگین به «۱۰۰ تا ۲۲۰ آمپر» اصلاح شد.

---

## اولویت P3 — بهبود فنی و زیرساختی (Low / Polish)

- [x] **4-4. اصلاح تقویم کاری (جمعه)، ماشین وضعیت سفارش و تنظیمات استقرار سرور**
  - `checkIsOpenNow` در `server/spatial.ts` روز **جمعه** را به وقت `Asia/Tehran` برای شعب «شنبه تا پنج‌شنبه» به‌عنوان بسته تشخیص می‌دهد.
  - گذارهای وضعیت سفارش در `PATCH /api/v1/dealer/orders/:orderNumber/status` و دکمه‌های `dealerPanelPage.ts` یکنوا (Monotonic) شدند تا سفارش `COMPLETED` یا مرحله‌ی بعدی به عقب برنگردد.
  - هدرهای بهینه `Cache-Control` (Immutable یک‌ساله برای `dist/assets/*` و کش روزانه برای تصاویر/ویدیوها) و متغیر محیطی `HOST` قابل تنظیم در `server/index.ts` اضافه شدند.

---

## نتایج تایید نهایی

- `npm run build` (`tsc && tsc -p tsconfig.server.json && vite build`): **موفق (exit code `0`)**
- تست دیتابیس خام موقت (Fresh Clone Test): **`102` محصول، `102` تصویر، `3` نمایندگی فعال رسمی، `122` خبر/مقاله، `59` محصول متصل به خودروها، `0` خطای FK، `quick_check: ok`**
- تست‌های امنیتی زنده روی `http://127.0.0.1:3001`: **همه با موفقیت پاس شدند.**
