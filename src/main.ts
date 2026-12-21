import './style.css';
import './styles/app.css';
import { getCurrentRoute, installRouterInterceptors, onRouteChange } from './router';
import type { RouteMatch } from './router';
import { bootstrapApp, subscribe } from './state/store';
import { onLangChange, t } from './i18n';
import {
  bindGlobalOverlayEvents,
  renderGlobalOverlays,
  renderSiteFooter,
  renderSiteHeader,
  setMobileMenuOpen,
  syncShellChrome,
} from './components/shell';
import { renderHomePage } from './pages/homePage';
import { renderProductsPage } from './pages/productsPage';
import { renderProductDetailPage } from './pages/productDetailPage';
import { renderFinderPage } from './pages/finderPage';
import { renderDealersPage } from './pages/dealersPage';
import { renderWarrantyPage } from './pages/warrantyPage';
import { renderAboutPage } from './pages/aboutPage';
import { renderContactPage } from './pages/contactPage';
import { renderCheckoutPage } from './pages/checkoutPage';
import { renderOrderTrackingPage } from './pages/orderTrackingPage';
import { renderDealerPanelPage } from './pages/dealerPanelPage';
import { renderContentListPage } from './pages/contentListPage';
import { renderContentDetailPage } from './pages/contentDetailPage';

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (!appRoot) {
  throw new Error('Root element #app not found');
}

appRoot.innerHTML = `
  <div id="site-header-slot"></div>
  <main id="route-outlet" class="route-outlet"></main>
  <div id="site-footer-slot">${renderSiteFooter()}</div>
  ${renderGlobalOverlays()}
`;

const headerSlot = document.querySelector<HTMLDivElement>('#site-header-slot')!;
const outlet = document.querySelector<HTMLElement>('#route-outlet')!;

let cleanupCurrentPage: (() => void) | null = null;
let routeAnimTimer = 0;

function resolvePageTitle(pathname: string): string {
  if (pathname === '/') return t('آذر باتری — قدرتی که شما را به حرکت درمی‌آورد', 'آذر باتري — القوة التي تحركك للأمام');
  if (pathname === '/products') return t('محصولات و موجودی شعب | آذر باتری', 'المنتجات ومخزون الفروع | آذر باتري');
  if (pathname.startsWith('/products/')) return t('مشخصات فنی و موجودی شعبه | آذر باتری', 'المواصفات الفنية ومخزون الفرع | آذر باتري');
  if (pathname === '/finder') return t('یافتن باتری بر اساس خودرو | آذر باتری', 'البحث عن البطارية حسب السيارة | آذر باتري');
  if (pathname === '/dealers') return t('نقشه و نمایندگان مجاز | آذر باتری', 'الخريطة والوكلاء المعتمدون | آذر باتري');
  if (pathname === '/warranty') return t('سامانه دیجیتال گارانتی | آذر باتری', 'منظومة الضمان الرقمي | آذر باتري');
  if (pathname === '/about') return t('درباره گروه صنعتی آذر باتری', 'عن مجموعة آذر باتري الصناعية');
  if (pathname === '/contact') return t('تماس با آذر باتری و اخذ نمایندگی', 'اتصل بآذر باتري وطلب الوكالة');
  if (pathname === '/checkout') return t('تکمیل سفارش از نزدیک‌ترین نمایندگی | آذر باتری', 'إتمام الطلب من أقرب وكيل | آذر باتري');
  if (pathname === '/orders' || pathname.startsWith('/orders/')) return t('پیگیری سفارش | آذر باتری', 'تتبع الطلب | آذر باتري');
  if (pathname === '/dealer-panel') return t('پنل نمایندگان مجاز | آذر باتری', 'لوحة الوكلاء المعتمدين | آذر باتري');
  if (pathname === '/news' || pathname.startsWith('/news/')) return t('اخبار و رویدادها | آذر باتری', 'الأخبار والفعاليات | آذر باتري');
  if (pathname === '/articles' || pathname.startsWith('/articles/')) return t('مقالات تخصصی | آذر باتری', 'المقالات التخصصية | آذر باتري');
  return t('صفحه یافت نشد | آذر باتری', 'الصفحة غير موجودة | آذر باتري');
}

function renderNotFoundPage(container: HTMLElement): () => void {
  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="catalog-empty">
          <h1 class="section-title">${t('صفحه موردنظر <span class="accent">یافت نشد</span>', 'الصفحة المطلوبة <span class="accent">غير موجودة</span>')}</h1>
          <p>${t('آدرس واردشده وجود ندارد یا جابه‌جا شده است.', 'الرابط المُدخل غير موجود أو تم نقله.')}</p>
          <div class="inline-cta-row">
            <a href="/" class="btn btn-primary">${t('بازگشت به صفحه اصلی', 'العودة إلى الرئيسية')}</a>
            <a href="/products" class="btn btn-secondary">${t('مشاهده محصولات', 'عرض المنتجات')}</a>
          </div>
        </div>
      </div>
    </section>
  `;
  return () => {};
}

function safeDecodeSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function mountRoute(route: RouteMatch): void {
  if (cleanupCurrentPage) {
    cleanupCurrentPage();
    cleanupCurrentPage = null;
  }

  setMobileMenuOpen(false);

  const path = route.pathname;
  document.title = resolvePageTitle(path);

  // Preserve the home hero's built-in overlay header on "/"; mount sticky header on inner pages
  if (path === '/') {
    headerSlot.innerHTML = '';
  } else {
    headerSlot.innerHTML = renderSiteHeader(path);
  }

  const productDetailMatch = path.match(/^\/products\/([^/]+)$/);
  const orderDetailMatch = path.match(/^\/orders\/([^/]+)$/);
  const newsDetailMatch = path.match(/^\/news\/([^/]+)$/);
  const articleDetailMatch = path.match(/^\/articles\/([^/]+)$/);

  // Subtle 180ms GPU-composited entrance animation on route switch
  window.clearTimeout(routeAnimTimer);
  outlet.classList.remove('is-route-entering');

  if (path === '/') {
    cleanupCurrentPage = renderHomePage(outlet);
  } else if (path === '/products') {
    cleanupCurrentPage = renderProductsPage(outlet, route.query);
  } else if (productDetailMatch) {
    const slug = safeDecodeSegment(productDetailMatch[1]);
    cleanupCurrentPage = slug ? renderProductDetailPage(outlet, slug) : renderNotFoundPage(outlet);
  } else if (path === '/finder') {
    cleanupCurrentPage = renderFinderPage(outlet, route.query);
  } else if (path === '/dealers') {
    cleanupCurrentPage = renderDealersPage(outlet);
  } else if (path === '/warranty') {
    cleanupCurrentPage = renderWarrantyPage(outlet, route.query);
  } else if (path === '/about') {
    cleanupCurrentPage = renderAboutPage(outlet);
  } else if (path === '/contact') {
    cleanupCurrentPage = renderContactPage(outlet);
  } else if (path === '/checkout') {
    cleanupCurrentPage = renderCheckoutPage(outlet);
  } else if (path === '/orders') {
    cleanupCurrentPage = renderOrderTrackingPage(outlet);
  } else if (orderDetailMatch) {
    const ord = safeDecodeSegment(orderDetailMatch[1]);
    cleanupCurrentPage = ord ? renderOrderTrackingPage(outlet, ord) : renderNotFoundPage(outlet);
  } else if (path === '/dealer-panel') {
    cleanupCurrentPage = renderDealerPanelPage(outlet);
  } else if (path === '/news') {
    cleanupCurrentPage = renderContentListPage(outlet, 'news');
  } else if (newsDetailMatch) {
    const slug = safeDecodeSegment(newsDetailMatch[1]);
    cleanupCurrentPage = slug ? renderContentDetailPage(outlet, 'news', slug) : renderNotFoundPage(outlet);
  } else if (path === '/articles') {
    cleanupCurrentPage = renderContentListPage(outlet, 'article');
  } else if (articleDetailMatch) {
    const slug = safeDecodeSegment(articleDetailMatch[1]);
    cleanupCurrentPage = slug ? renderContentDetailPage(outlet, 'article', slug) : renderNotFoundPage(outlet);
  } else {
    cleanupCurrentPage = renderNotFoundPage(outlet);
  }

  // Trigger route entrance cleanly only on inner pages so Hero phase 01 timing stays untouched
  if (path !== '/') {
    void outlet.offsetWidth;
    outlet.classList.add('is-route-entering');
    routeAnimTimer = window.setTimeout(() => {
      outlet.classList.remove('is-route-entering');
    }, 220);
  }

  syncShellChrome();
}

installInitialApp();

function installInitialApp(): void {
  subscribe(() => {
    syncShellChrome();
  });

  bindGlobalOverlayEvents();
  installRouterInterceptors();
  onRouteChange((route) => mountRoute(route));
  onLangChange(() => {
    const footerSlot = document.querySelector<HTMLDivElement>('#site-footer-slot');
    if (footerSlot) footerSlot.innerHTML = renderSiteFooter();
    const drawer = document.querySelector('#mobile-drawer');
    const locModal = document.querySelector('#location-modal');
    const cartBackdrop = document.querySelector('#cart-backdrop');
    const cartDrawer = document.querySelector('#cart-drawer');
    const ipBanner = document.querySelector('#ip-banner');
    drawer?.remove();
    locModal?.remove();
    cartBackdrop?.remove();
    cartDrawer?.remove();
    ipBanner?.remove();
    appRoot!.insertAdjacentHTML('beforeend', renderGlobalOverlays());
    mountRoute(getCurrentRoute());
  });

  // Mount initial route immediately, then hydrate location/dealers/cities from API
  mountRoute(getCurrentRoute());
  void bootstrapApp();
}
