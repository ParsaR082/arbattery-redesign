import { escapeHtml } from '../utils/persian';
import { icons } from '../utils/icons';

export type ToastTone = 'info' | 'success' | 'warning';

let containerEl: HTMLDivElement | null = null;

function ensureContainer(): HTMLDivElement {
  if (containerEl) return containerEl;
  containerEl = document.createElement('div');
  containerEl.className = 'toast-container';
  containerEl.setAttribute('role', 'status');
  containerEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(containerEl);
  return containerEl;
}

export function showToast(message: string, tone: ToastTone = 'info', durationMs = 3400): void {
  const container = ensureContainer();
  const el = document.createElement('div');
  el.className = `toast toast-${tone}`;

  const iconSvg =
    tone === 'success'
      ? icons.check({ size: 16 })
      : tone === 'warning'
        ? icons.alert({ size: 16 })
        : icons.pin({ size: 16 });

  el.innerHTML = `
    <span class="toast-icon">${iconSvg}</span>
    <span class="toast-text">${escapeHtml(message)}</span>
  `;

  container.appendChild(el);

  // Trigger transition from starting state
  requestAnimationFrame(() => {
    el.classList.add('is-visible');
  });

  // Cap stack to 3 simultaneous toasts
  while (container.children.length > 3) {
    container.firstElementChild?.remove();
  }

  const remove = () => {
    el.classList.remove('is-visible');
    el.classList.add('is-leaving');
    window.setTimeout(() => el.remove(), 320);
  };

  window.setTimeout(remove, durationMs);
}
