/**
 * Diálogo modal reutilizable para la página de inicio (cristal, foco atrapado, Escape para cerrar).
 */
import { h } from '../core/dom.js?v=0.8.0';
import { ICONS } from '../core/icons.js?v=0.8.0';

export function openDialog({ title, body, submitLabel = 'Aceptar', onSubmit, wide = false }) {
  const previouslyFocused = document.activeElement;
  const form = h(`form.ms-dialog.glass${wide ? '.wide' : ''}`, { 'aria-label': title, role: 'dialog', 'aria-modal': 'true', novalidate: true },
    h('header.dialog-head', {},
      h('h2', {}, title),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', html: ICONS.close, onclick: () => close() }),
    ),
    ...[].concat(body),
    h('footer.dialog-foot', {},
      h('button.btn', { type: 'button', onclick: () => close() }, 'Cancelar'),
      h('button.btn.primary', { type: 'submit' }, submitLabel),
    ),
  );
  const backdrop = h('div.ms-backdrop', {}, form);
  backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) close(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (onSubmit?.() !== false) close();
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      const focusables = [...form.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled);
      const first = focusables[0];
      const last = focusables.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.body.append(backdrop);
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    form.querySelector('input, button.btn')?.focus();
  });

  function close() {
    backdrop.classList.remove('is-open');
    setTimeout(() => backdrop.remove(), 240);
    previouslyFocused?.focus?.({ preventScroll: true });
  }
  return { close };
}
