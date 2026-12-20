export interface RouteMatch {
  pathname: string;
  query: URLSearchParams;
  hash: string;
}

type RouteListener = (route: RouteMatch) => void;

const listeners = new Set<RouteListener>();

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
      document.querySelector(target.hash)?.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      document.querySelector(target.hash)?.scrollIntoView({ behavior: 'smooth' });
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
        el.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    if (href.startsWith('/')) {
      event.preventDefault();
      navigateTo(href);
    }
  });
}
