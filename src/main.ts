import './style.css';
import './styles/app.css';
import { getCurrentRoute, installRouterInterceptors, onRouteChange } from './router';
import type { RouteMatch } from './router';
import { bootstrapApp, subscribe } from './state/store';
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
  if (pathname === '/') return 'آذر باتری — قدرتی که شما را به حرکت درمی‌آورد';
  if (pathname === '/products') return 'محصولات و موجودی شعب | آذر باتری';
  if (pathname.startsWith('/products/')) return 'مشخصات فنی و موجودی شعبه | آذر باتری';
  if (pathname === '/finder') return 'یافتن باتری بر اساس خودرو | آذر باتری';
  if (pathname === '/dealers') return 'نقشه و نمایندگان مجاز | آذر باتری';
  if (pathname === '/warranty') return 'سامانه دیجیتال گارانتی | آذر باتری';
  if (pathname === '/about') return 'درباره گروه صنعتی آذر باتری';
  if (pathname === '/contact') return 'تماس با آذر باتری و اخذ نمایندگی';
  if (pathname === '/checkout') return 'تکمیل سفارش از نزدیک‌ترین نمایندگی | آذر باتری';
  if (pathname === '/orders' || pathname.startsWith('/orders/')) return 'پیگیری سفارش | آذر باتری';
  if (pathname === '/dealer-panel') return 'پنل نمایندگان مجاز | آذر باتری';
  return 'صفحه یافت نشد | آذر باتری';
}

function renderNotFoundPage(container: HTMLElement): () => void {
  container.innerHTML = `
    <section class="inner-page-hero">
      <div class="section-inner">
        <div class="catalog-empty">
          <h1 class="section-title">صفحه موردنظر <span class="accent">یافت نشد</span></h1>
          <p>آدرس واردشده وجود ندارد یا جابه‌جا شده است.</p>
          <div class="inline-cta-row">
            <a href="/" class="btn btn-primary">بازگشت به صفحه اصلی</a>
            <a href="/products" class="btn btn-secondary">مشاهده محصولات</a>
          </div>
        </div>
      </div>
    </section>
  `;
  return () => {};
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

  // Subtle 180ms GPU-composited entrance animation on route switch
  window.clearTimeout(routeAnimTimer);
  outlet.classList.remove('is-route-entering');

  if (path === '/') {
    cleanupCurrentPage = renderHomePage(outlet);
  } else if (path === '/products') {
    cleanupCurrentPage = renderProductsPage(outlet, route.query);
  } else if (productDetailMatch) {
    cleanupCurrentPage = renderProductDetailPage(outlet, decodeURIComponent(productDetailMatch[1]));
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
    cleanupCurrentPage = renderOrderTrackingPage(outlet, decodeURIComponent(orderDetailMatch[1]));
  } else if (path === '/dealer-panel') {
    cleanupCurrentPage = renderDealerPanelPage(outlet);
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

  // Mount initial route immediately, then hydrate location/dealers/cities from API
  mountRoute(getCurrentRoute());
  void bootstrapApp();
}
