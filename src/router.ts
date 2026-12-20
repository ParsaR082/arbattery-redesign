export interface RouteMatch {
  pathname: string;
  query: URLSearchParams;
  hash: string;
}

type RouteListener = (route: RouteMatch) => void;

const listeners = new Set<RouteListener>();
let cancelActiveScroll: (() => void) | null = null;

function getScrollEasing(): (progress: number) => number {
  const timingFunction = getComputedStyle(document.documentElement)
    .getPropertyValue('--ease-in-out')
    .trim();
  const values = timingFunction.match(/-?\d*\.?\d+/g)?.map(Number);
  if (!values || values.length !== 4) {
    throw new Error(`Invalid --ease-in-out timing function: ${timingFunction}`);
  }

  const [x1, y1, x2, y2] = values;
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) {
    throw new Error(`Invalid --ease-in-out timing function: ${timingFunction}`);
  }

  const sample = (t: number, p1: number, p2: number): number => {
    const inverse = 1 - t;
    return 3 * inverse * inverse * t * p1 + 3 * inverse * t * t * p2 + t * t * t;
  };

  return (progress: number): number => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 12; i += 1) {
      const t = (low + high) / 2;
      if (sample(t, x1, x2) < progress) low = t;
      else high = t;
    }
    return sample((low + high) / 2, y1, y2);
  };
}

function scrollToPosition(targetY: number): void {
  cancelActiveScroll?.();

  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const destination = Math.max(0, Math.min(targetY, maxScroll));
  const start = window.scrollY;
  const distance = destination - start;
  if (Math.abs(distance) < 1) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: destination, behavior: 'instant' as ScrollBehavior });
    return;
  }

  const duration = Math.min(900, Math.max(520, Math.abs(distance) * 0.65));
  const ease = getScrollEasing();
  let startTime: number | null = null;
  let frame = 0;

  const cleanup = (): void => {
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', cancel, true);
    window.removeEventListener('touchstart', cancel, true);
    window.removeEventListener('pointerdown', cancel, true);
    window.removeEventListener('keydown', cancel, true);
    if (cancelActiveScroll === cleanup) cancelActiveScroll = null;
  };

  const cancel = (): void => cleanup();
  const animate = (time: number): void => {
    startTime ??= time;
    const progress = Math.min(1, (time - startTime) / duration);
    window.scrollTo({
      top: start + distance * ease(progress),
      behavior: 'instant' as ScrollBehavior,
    });
    if (progress < 1) frame = requestAnimationFrame(animate);
    else cleanup();
  };

  cancelActiveScroll = cleanup;
  window.addEventListener('wheel', cancel, true);
  window.addEventListener('touchstart', cancel, true);
  window.addEventListener('pointerdown', cancel, true);
  window.addEventListener('keydown', cancel, true);
  frame = requestAnimationFrame(animate);
}

function scrollToElement(element: Element): void {
  const marginTop = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  scrollToPosition(element.getBoundingClientRect().top + window.scrollY - marginTop);
}

export function getCurrentRoute(): RouteMatch {
  return {
    pathname: window.location.pathname.replace(/\/+$/, '') || '/',
    query: new URLSearchParams(window.location.search),
    hash: window.location.hash,
  };
}

export function navigateTo(url: string, options: { replace?: boolean } = {}): void {
  const target = new URL(url, window.location.origin);
  const current = window.location.pathname + window.location.search + window.location.hash;
  const next = target.pathname + target.search + target.hash;

  if (current === next && !options.replace) {
    if (target.hash) {
      const element = document.querySelector(target.hash);
      if (element) scrollToElement(element);
    } else {
      scrollToPosition(0);
    }
    return;
  }

  if (options.replace) {
    window.history.replaceState({}, '', next);
  } else {
    window.history.pushState({}, '', next);
  }

  if (target.hash) {
    emitRoute();
    window.setTimeout(() => {
      const element = document.querySelector(target.hash);
      if (element) scrollToElement(element);
    }, 60);
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    emitRoute();
  }
}

function emitRoute(): void {
  const match = getCurrentRoute();
  for (const listener of listeners) {
    listener(match);
  }
}

export function onRouteChange(listener: RouteListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function installRouterInterceptors(): void {
  window.addEventListener('popstate', emitRoute);

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = event.target as HTMLElement | null;
    const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

    const href = anchor.getAttribute('href');
    if (!href) return;
    if (
      href.startsWith('http://') ||
      href.startsWith('https://') ||
      href.startsWith('tel:') ||
      href.startsWith('mailto:') ||
      href.startsWith('javascript:')
    ) {
      return;
    }

    // Pure same-page hash link
    if (href.startsWith('#')) {
      const el = document.querySelector(href);
      if (el) {
        event.preventDefault();
        scrollToElement(el);
      }
      return;
    }

    if (href.startsWith('/')) {
      event.preventDefault();
      navigateTo(href);
    }
  });
}
