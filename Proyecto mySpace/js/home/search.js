/**
 * Buscador de Google. Si se escribe una URL, navega directamente a ella.
 * Atajo: "/" enfoca el buscador desde cualquier punto de la página.
 */
import { ICONS } from '../core/icons.js?v=0.8.4';

const looksLikeURL = (q) => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(q) && !/\s/.test(q);

export function initSearch(form) {
  const input = form.querySelector('input');
  form.querySelector('.search-ico').innerHTML = ICONS.search;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    const target = looksLikeURL(q)
      ? (/^https?:\/\//i.test(q) ? q : `https://${q}`)
      : `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    location.assign(target);
  });

  addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      input.focus();
    }
    if (e.key === 'Escape' && document.activeElement === input) input.blur();
  });

  // En la pestaña nueva Chrome deja el foco en la barra de direcciones; en web lo damos al buscador.
  requestAnimationFrame(() => input.focus({ preventScroll: true }));
}
