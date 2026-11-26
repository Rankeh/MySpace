/**
 * Tarjetas de acceso (DAM, Pokémon TCG, Herramientas) + tarjeta de YouTube.
 * Los enlaces son editables desde el lápiz de cada tarjeta.
 */
import { h, normalizeURL, hostOf, monogram } from '../core/dom.js';
import { ICONS } from '../core/icons.js';
import { faviconURL } from '../core/env.js';
import { renderThemedTile } from '../core/brand-icons.js';
import { settings } from '../core/settings.js';
import { openDialog } from './dialog.js';
import { createYouTubeCard } from './youtube.js';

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
  const list = h('ul.links', { role: 'list' }, ...data.links.map((link, i) => {
    const configured = !!link.url;
    const content = [
      favicon(link),
      h('span.link-text', {}, h('strong', {}, link.label), h('small', {}, configured ? (link.hint || hostOf(link.url)) : 'Añadir enlace')),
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
      h('button.card-edit', { type: 'button', 'aria-label': `Editar ${data.title}`, title: 'Editar enlaces', html: ICONS.pencil, onclick: () => editCard(id) }),
    ),
    list,
  );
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
  const sync = () => { addBtn.disabled = rows.children.length >= 4; };
  data.links.forEach(addRow);

  openDialog({
    title: `Editar ${data.title}`,
    body: [
      h('div.two-col', {}, title, subtitle),
      h('p.label', {}, 'Enlaces (máx. 4)'),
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
