# معماری فنی کامل — آذر باتری (Full-Stack Multi-Page Architecture)

این سند معماری پیاده‌سازی‌شده پروژه **آذر باتری** را در لایه‌های فرانت‌اند، بک‌اند، پایگاه داده، احراز هویت و امنیت تشریح می‌کند.

## ۱. نمای کلی استک فنی
- **Frontend:** TypeScript `strict` + Vite + روتر اختصاصی HTML5 History API (`src/router.ts`) + Leaflet (بارگذاری تنبل برای نقشه تعاملی تیره با تایل OpenStreetMap).
- **Backend API:** Node.js `v22` HTTP Server (`server/index.ts`) اجراشده با `--experimental-strip-types` روی `http://127.0.0.1:3001` (با Proxy مسیر `/api` در `vite.config.ts` و پشتیبانی از سرو استاتیک `dist/` + HTTP 206 Byte-Range برای ویدیوی `.mp4`).
- **Database:** پایگاه داده دائمی داخلی **SQLite (`node:sqlite` / `DatabaseSync`)** در حالت `WAL` با `PRAGMA foreign_keys = ON` در مسیر `server/data/azarbattery.sqlite` (بدون نیاز به Docker یا سرور جانبی در محیط محلی).
- **Auth & Security:** توکن‌های امضاشده **HMAC-SHA256** با انقضای ۱۲ ساعته برای پنل نمایندگان (`server/auth.ts`)، هش **SHA-256** برای PIN و OTP، محدودکننده نرخ درخواست (Rate Limiting)، اعتبارسنجی ورودی‌ها، کوئری‌های پارامتریک و تراکنش اتمیک `BEGIN IMMEDIATE`.

## ۲. ساختار پوشه‌های پروژه
```text
آذرباتری/
├── docs/
│   ├── PROJECT_OVERVIEW.md
│   ├── ARCHITECTURE.md
│   └── AGENT_EXECUTION_PLAN.md
├── server/
│   ├── auth.ts          # تولید/بررسی توکن HMAC-SHA256، هش PIN/OTP و کد ۴ رقمی
│   ├── db.ts            # راه‌اندازی node:sqlite (WAL)، اسکیمای ۱۲ جدولی و withTransaction
│   ├── geoip.ts         # تشخیص شهر از IP، تشخیص VPN و Fallback محلی ارومیه
│   ├── index.ts         # پیاده‌سازی ۱۶ اندپوینت REST و سرور استاتیک SPA
│   ├── seed.ts          # Seed تکرارپذیر (۱۷ استان، ۲۰ شهر، ۱۶ نمایندگی، ۱۶ محصول، ۹ برند خودرو، ۳ گارانتی)
│   └── spatial.ts       # محاسبه فاصله Haversine، بررسی ساعت کاری تهران و شعبه جایگزین
└── src/
    ├── components/
    │   ├── map/dealerMap.ts
    │   ├── productCard.ts
    │   ├── shell.ts     # هدر داخلی، فوتر، منوی موبایل، مودال موقعیت، سبد خرید و بنر IP
    │   └── toast.ts
    ├── pages/           # ۱۱ ماژول صفحه مستقل (Home, Products, PDP, Finder, Dealers, Warranty, About, Contact, Checkout, Orders, DealerPanel)
    ├── services/api.ts  # کلاینت تایپ‌شده برای تمامی اندپوینت‌های /api/v1/*
    ├── state/store.ts   # استور واکنش‌گرا با ماندگاری موقعیت، سبد، تخفیف داغی و توکن نماینده
    ├── styles/app.css   # استایل کامل سیستم و صفحات داخلی
    ├── style.css        # استایل اصلی و حفظ‌شده Hero (دست‌نخورده)
    ├── router.ts        # روتر HTML5 History API
    └── main.ts          # نقطه ورود چندصفحه‌ای
```

## ۳. مدل داده (۱۲ جدول SQLite)
- `provinces`, `cities`: مختصات جغرافیایی ۱۷ استان و ۲۰ شهر ایران.
- `dealers`: ۱۶ نمایندگی مجاز با کد (`URM-101`, `URM-100`, `TEH-200`...)، مختصات، ساعت کاری، نصب سیار، هش PIN و وضعیت فعال.
- `products`: ۱۶ باتری در ۷ برند رسمی با آمپراژ، CCA، قطب، ابعاد، مدت گارانتی، قیمت پایه و مبلغ کسر داغی.
- `dealer_inventory`: کلید مرکب `(dealer_id, product_id)` با موجودی زنده هر شعبه.
- `vehicle_makes`, `vehicle_models`, `vehicle_battery_map`: ۹ سازنده، ۱۴ مدل خودرو و نگاشت استاندارد/ارتقا.
- `orders`, `order_items`: سفارش‌های متصل به `dealer_id` با وضعیت‌های `PAID`, `ASSIGNED_TO_DEALER`, `ACCEPTED_BY_DEALER`, `DISPATCHED`, `READY_FOR_PICKUP`, `COMPLETED`.
- `warranties`: گواهی‌های دیجیتال با کد `AZW-1405-...` و شماره سریال یکتا.
- `otp_codes`: کدهای تایید ۴ رقمی موقت با محدودیت تلاش.
- `contact_messages`: پیام‌ها و درخواست‌های نمایندگی با کد رهگیری `MSG-...`.

## ۴. فهرست اندپوینت‌های REST (`/api/v1/*`)
| متد | مسیر | توضیح |
| --- | --- | --- |
| `GET` | `/health` | وضعیت سلامت سرور و تعداد رکوردهای SQLite |
| `GET` | `/cities` | لیست استان‌ها و شهرهای پشتیبانی‌شده |
| `GET` | `/location/resolve` | تشخیص شهر کاربر بر اساس IP (با پشتیبانی `?ip=` در محیط توسعه) |
| `GET` | `/dealers/nearest` | رتبه‌بندی نمایندگان بر اساس فاصله Haversine و فیلتر شهر/نصب سیار/جستجو |
| `GET` | `/dealers/:id` | اطلاعات یک شعبه به همراه موجودی کامل |
| `GET` | `/products` | کاتالوگ غنی‌شده با موجودی شعبه فعال و `alternativeDealer` |
| `GET` | `/products/:slug` | جزئیات کامل محصول، خودروهای سازگار و مقایسه موجودی ۶ شعبه نزدیک |
| `GET` | `/vehicles` | لیست خودروها و باتری‌های سازگار استاندارد/ارتقا با موجودی زنده |
| `POST` | `/auth/request-otp` | تولید و ذخیره کد ۴ رقمی OTP (`devHintCode` در محیط غیرپروداکشن) |
| `POST` | `/orders` | تایید OTP، کسر اتمیک موجودی شعبه، ثبت سفارش و صدور خودکار گارانتی |
| `GET` | `/orders/:orderNumber` | استعلام رسید و وضعیت سفارش |
| `GET` | `/warranty/check` | استعلام اعتبار گارانتی با کد گارانتی یا شماره سریال |
| `POST` | `/warranty/activate` | ثبت و فعال‌سازی آنلاین گارانتی خرید حضوری |
| `POST` | `/contact` | ثبت پیام پشتیبانی یا درخواست نمایندگی |
| `POST` | `/dealer/login` | ورود نماینده با کد و PIN و دریافت توکن HMAC-SHA256 |
| `GET` | `/dealer/dashboard` | داشبورد محافظت‌شده شعبه (موجودی و صف سفارش‌های متعلق به همان شعبه) |
| `PATCH` | `/dealer/inventory/:productId` | ویرایش زنده موجودی انبار شعبه |
| `PATCH` | `/dealer/orders/:orderNumber/status` | تغییر وضعیت سفارش متعلق به شعبه (دارای کنترل مالکیت `403 FORBIDDEN`) |
