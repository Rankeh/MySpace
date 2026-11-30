/**
 * Tarjetas de acceso (DAM, Pokémon TCG, Herramientas) + tarjeta de YouTube.
 * Los enlaces son editables desde el lápiz de cada tarjeta.
 */
import { h, normalizeURL, hostOf, monogram } from '../core/dom.js?v=0.9.1';
import { ICONS } from '../core/icons.js?v=0.9.1';
import { faviconURL } from '../core/env.js?v=0.9.1';
import { renderThemedTile } from '../core/brand-icons.js?v=0.9.1';
import { settings } from '../core/settings.js?v=0.9.1';
import { openDialog } from './dialog.js?v=0.9.1';
import { createYouTubeCard } from './youtube.js?v=0.9.1';

export const MAX_LINKS = 24;
/** Columnas visibles a la vez; el resto se alcanza deslizando lateralmente. */
const VISIBLE_COLS = 3;

const CARD_META = {
  dam: { icon: 'cap', tint: '#0a84ff' },
  tcg: { icon: 'cards', tint: '#ffcc00' },
  tools: { icon: 'sparkles', tint: '#bf5af2' },
};

function favicon(link) {
  const style = settings.state.appearance.iconStyle;
  if (style !== 'original') return h('span.link-ico.is-tile', {}, renderThemedTile(link, style));
  const tile = h('span.link-ico');
  const src = link.url ? faviconURL(link.url, 64) : '';
  if (!src) { tile.append(monogram(link.label, 'sm')); return tile; }
  const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', draggable: false });
  img.addEventListener('error', () => img.replaceWith(monogram(link.label, 'sm')), { once: true });
  tile.append(img);
  return tile;
}

function renderLinkCard(id, data) {
  const meta = CARD_META[id];
  const newTab = settings.state.general.newTab;
  const n = data.links.length;
  // Una sola fila de mosaicos grandes: como mucho 3 a la vista, el resto deslizando.
  const list = h('ul.links', {
    role: 'list',
    dataset: { count: String(n), layout: 'wide' },
    style: { '--cols': Math.min(Math.max(n, 1), VISIBLE_COLS) },
  }, ...data.links.map((link, i) => {
    const configured = !!link.url;
    const content = [
      favicon(link),
      h('span.link-text', {}, h('strong', { title: link.label }, link.label), h('small', {}, configured ? (link.hint || hostOf(link.url)) : 'Añadir enlace')),
      h('span.link-arrow', { html: configured ? ICONS.arrow : ICONS.plus }),
    ];
    return h('li', {}, configured
      ? h('a.link', { href: link.url, target: newTab ? '_blank' : '_self', rel: 'noopener noreferrer', style: { '--i': i } }, ...content)
      : h('button.link.is-empty', { type: 'button', style: { '--i': i }, onclick: () => editCard(id) }, ...content));
  }));

  return h('article.card.glass', { dataset: { card: id }, style: { '--tint': meta.tint } },
    h('header.card-head', {},
      h('span.card-icon', { html: ICONS[meta.icon] }),
      h('div.card-titles', {}, h('h2', {}, data.title), h('p', {}, data.subtitle)),
      h('div.card-actions', {},
        data.links.length < MAX_LINKS
          ? h('button.card-edit.card-add', { type: 'button', 'aria-label': `Añadir enlace a ${data.title}`, title: 'Añadir enlace', html: ICONS.plus, onclick: () => addLink(id) })
          : null,
        h('button.card-edit', { type: 'button', 'aria-label': `Editar ${data.title}`, title: 'Editar, reordenar o borrar enlaces', html: ICONS.pencil, onclick: () => editCard(id) }),
      ),
    ),
    scroller(list),
  );
}

/**
 * Carrusel horizontal: deslizar (panel táctil o pantalla), arrastrar con el ratón,
 * rueda del ratón o flechas laterales. Ajuste magnético a cada columna.
 */
function scroller(list) {
  const prev = h('button.links-nav.prev', { type: 'button', 'aria-label': 'Enlaces anteriores', tabindex: -1, html: ICONS.chevron });
  const next = h('button.links-nav.next', { type: 'button', 'aria-label': 'Más enlaces', tabindex: -1, html: ICONS.chevron });
  const wrap = h('div.links-wrap', {}, list, prev, next);

  const page = (dir) => list.scrollBy({ left: dir * list.clientWidth * 0.9, behavior: 'smooth' });
  prev.addEventListener('click', () => page(-1));
  next.addEventListener('click', () => page(1));

  const paint = () => {
    const max = list.scrollWidth - list.clientWidth;
    wrap.classList.toggle('can-prev', list.scrollLeft > 4);
    wrap.classList.toggle('can-next', list.scrollLeft < max - 4);
  };
  list.addEventListener('scroll', paint, { passive: true });
  new ResizeObserver(paint).observe(list);

  // Rueda vertical -> desplazamiento lateral (solo si hay contenido oculto).
  list.addEventListener('wheel', (e) => {
    if (list.scrollWidth <= list.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const max = list.scrollWidth - list.clientWidth;
    if ((e.deltaY < 0 && list.scrollLeft <= 0) || (e.deltaY > 0 && list.scrollLeft >= max)) return;
    e.preventDefault();
    list.scrollBy({ left: e.deltaY, behavior: 'auto' });
  }, { passive: false });

  // Arrastrar con el ratón (en táctil el navegador ya lo hace de forma nativa).
  let drag = null;
  list.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || list.scrollWidth <= list.clientWidth) return;
    drag = { x: e.clientX, left: list.scrollLeft, moved: false, id: e.pointerId };
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      list.setPointerCapture(drag.id);
      list.classList.add('is-dragging');
    }
    list.scrollLeft = drag.left - dx;
  });
  const end = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    list.classList.remove('is-dragging');
    if (moved) {
      // Evita que soltar tras arrastrar abra el enlace.
      list.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
    }
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
  list.addEventListener('dragstart', (e) => e.preventDefault());

  requestAnimationFrame(paint);
  return wrap;
}

/** Añadir un enlace rápido a una tarjeta (p. ej. "Base de datos" en DAM). */
function addLink(id) {
  const data = settings.state.cards[id];
  const label = h('input.field', { placeholder: 'Nombre (p. ej. Base de datos)', maxlength: 40, 'aria-label': 'Nombre del enlace', autocomplete: 'off' });
  const url = h('input.field', { placeholder: 'https://…', type: 'url', spellcheck: false, 'aria-label': 'Dirección', autocomplete: 'off' });
  const hint = h('input.field', { placeholder: 'Descripción (opcional)', maxlength: 40, 'aria-label': 'Descripción', autocomplete: 'off' });
  const preview = h('span.add-preview');
  const error = h('p.editor-error', { role: 'alert' });
  const paint = () => preview.replaceChildren(favicon({ label: label.value || '?', url: normalizeURL(url.value) }));
  label.addEventListener('input', paint);
  url.addEventListener('input', () => {
    if (!label.value.trim()) label.placeholder = hostOf(normalizeURL(url.value)) || 'Nombre (p. ej. Base de datos)';
    paint();
  });
  paint();

  openDialog({
    title: `Añadir a ${data.title}`,
    body: [h('div.add-link', {}, preview, h('div.add-link-fields', {}, label, url, hint)), error],
    submitLabel: 'Añadir',
    onSubmit: () => {
      const u = url.value.trim() ? normalizeURL(url.value) : '';
      if (url.value.trim() && !u) { error.textContent = 'Esa dirección no es válida.'; url.focus(); return false; }
      const name = label.value.trim() || hostOf(u);
      if (!name) { error.textContent = 'Escribe un nombre o una dirección.'; label.focus(); return false; }
      const links = [...settings.state.cards[id].links, { label: name, url: u, hint: hint.value.trim() }].slice(0, MAX_LINKS);
      settings.set(`cards.${id}.links`, links, { immediate: true });
      // Lleva el carrusel hasta el enlace recién añadido.
      requestAnimationFrame(() => {
        const list = document.querySelector(`[data-card="${id}"] .links`);
        list?.scrollTo({ left: list.scrollWidth, behavior: 'smooth' });
      });
      return true;
    },
  });
}

/** Diálogo de edición de los enlaces de una tarjeta. */
function editCard(id) {
  const data = structuredClone(settings.state.cards[id]);
  const title = h('input.field', { value: data.title, maxlength: 32, 'aria-label': 'Título de la tarjeta' });
  const subtitle = h('input.field', { value: data.subtitle, maxlength: 60, 'aria-label': 'Subtítulo' });
  const rows = h('div.link-rows');
  const error = h('p.editor-error', { role: 'alert' });

  const addRow = (link = { label: '', url: '', hint: '' }) => {
    const label = h('input.field', { value: link.label, placeholder: 'Nombre', maxlength: 40, 'aria-label': 'Nombre del enlace' });
    const url = h('input.field', { value: link.url, placeholder: 'https://…', type: 'url', spellcheck: false, 'aria-label': 'Dirección' });
    const hint = h('input.field', { value: link.hint || '', placeholder: 'Descripción (opcional)', maxlength: 40, 'aria-label': 'Descripción' });
    const row = h('div.link-row', {},
      h('div.link-row-fields', {}, label, url, hint),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Eliminar enlace', html: ICONS.trash, onclick: () => { row.remove(); sync(); } }),
    );
    row.read = () => ({ label: label.value.trim(), url: url.value.trim(), hint: hint.value.trim() });
    rows.append(row);
    sync();
    return row;
  };
  const addBtn = h('button.btn', { type: 'button', onclick: () => addRow().querySelector('input').focus() }, '+ Añadir enlace');
  const sync = () => { addBtn.disabled = rows.children.length >= MAX_LINKS; };
  data.links.forEach(addRow);

  openDialog({
    title: `Editar ${data.title}`,
    body: [
      h('div.two-col', {}, title, subtitle),
      h('p.label', {}, `Enlaces (máx. ${MAX_LINKS})`),
      rows,
      addBtn,
      error,
    ],
    submitLabel: 'Guardar',
    onSubmit: () => {
      const links = [];
      for (const row of rows.children) {
        const l = row.read();
        if (!l.label && !l.url) continue;
        const url = l.url ? normalizeURL(l.url) : '';
        if (l.url && !url) { error.textContent = `«${l.url}» no es una dirección válida.`; return false; }
        links.push({ label: l.label || hostOf(url), url, hint: l.hint });
      }
      settings.set(`cards.${id}`, { title: title.value.trim() || data.title, subtitle: subtitle.value.trim(), links }, { immediate: true });
      return true;
    },
  });
}

export function initCards(container) {
  const yt = createYouTubeCard();
  const render = () => {
    const c = settings.state.cards;
    const order = [renderLinkCard('dam', c.dam), renderLinkCard('tcg', c.tcg), renderLinkCard('tools', c.tools)];
    container.replaceChildren(...order, yt.el);
  };
  render();
  let last = JSON.stringify([settings.state.cards, settings.state.general.newTab, settings.state.appearance.iconStyle]);
  settings.subscribe((s) => {
    const next = JSON.stringify([s.cards, s.general.newTab, s.appearance.iconStyle]);
    if (next !== last) { last = next; render(); }
  });
}
