/**
 * Dock lateral inspirado en macOS.
 *
 * - Oculto por defecto; aparece al acercar el cursor al borde izquierdo y se oculta al alejarse.
 * - Ampliación de iconos según la distancia al cursor.
 * - Reordenar arrastrando, quitar arrastrando fuera (con "Deshacer"), menú contextual y diálogo de edición.
 * - Posición fija dentro de un Shadow DOM: nunca desplaza el contenido de la página.
 */
import { h, clamp, uid, normalizeURL, hostOf, monogram } from '../core/dom.js?v=0.9.4';
import { ICONS, APP_GLYPHS } from '../core/icons.js?v=0.9.4';
import { renderThemedTile } from '../core/brand-icons.js?v=0.9.4';
import { env, faviconURL, prefersReducedMotion } from '../core/env.js?v=0.9.4';
import { settings } from '../core/settings.js?v=0.9.4';
import { storage } from '../core/storage.js?v=0.9.4';
import { loadApps, saveApps, subscribeApps, APP_MODES, APP_PRESETS, RUNTIME_KEY, EMPTY_RUNTIME, defaultSize } from './apps.js?v=0.9.4';
import { launch, openInTab, windowAction, webRunning, managed } from './launcher.js?v=0.9.4';
import { WindowManager } from '../windows/window-manager.js?v=0.9.4';
import { setPageShift } from './page-shift.js?v=0.9.4';

const BASE = 46;           // tamaño base del icono (px)
const RANGE = 150;         // radio de influencia de la ampliación (px)
const EDGE = 10;           // distancia al borde que revela el Dock (px)
const HIDE_DELAY = 380;    // ms antes de ocultarse al alejarse
// Webs que dibujan su contenido y calculan la posición del ratón sin contar el desplazamiento
// de la página (Docs, Hojas de cálculo, Presentaciones): ahí la barra no aparta el contenido,
// se queda plegada en una franja fina y se abre al pasar el ratón.
const NO_SHIFT_HOSTS = ['docs.google.com'];
const RAIL = 56;           // ancho de la barra lateral (igual que --rail en dock.css)
const EDGE_SLACK = 28;     // margen de tolerancia mientras se espera para aparecer (px)

export function renderAppIcon(app) {
  const style = settings.get('appearance.iconStyle') || 'unified';
  if (style !== 'original' && app.icon?.type !== 'url') return renderThemedTile(app, style);
  const tile = h('span.app-tile');
  const glyph = app.icon?.type === 'builtin' && APP_GLYPHS[app.icon.key];
  if (glyph) {
    tile.style.background = glyph.bg;
    tile.innerHTML = glyph.svg;
    return tile;
  }
  const src = app.icon?.type === 'url' ? app.icon.src : faviconURL(app.url, 64);
  tile.classList.add('is-favicon');
  if (!src) { tile.append(monogram(app.name)); return tile; }
  const img = h('img', { src, alt: '', draggable: false, decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(monogram(app.name)), { once: true });
  tile.append(img);
  return tile;
}

export class Dock {
  /** @param {ShadowRoot} root */
  constructor(root, { context = env.kind } = {}) {
    this.root = root;
    this.context = context;
    this.apps = [];
    this.runtime = { ...EMPTY_RUNTIME };
    this.visible = false;
    this.forced = false;       // mostrado por atajo de teclado
    this.hideTimer = null;
    this.drag = null;
    this.suppressClick = false;
    this.overlay = null;       // menú o diálogo abierto

    this.wm = new WindowManager(root, {
      renderIcon: renderAppIcon,
      openElsewhere: (app, mode) => launch(app, { mode, rect: this.shelf.getBoundingClientRect() }),
    });
    this.wm.addEventListener('change', () => this.#paintState());
    this.wm.addEventListener('sync', (e) => this.#syncWindows(e.detail));

    this.#build();
  }

  async init() {
    await settings.ready();
    this.apps = await loadApps();
    this.#render();
    this.#applySettings(settings.state);
    settings.subscribe((s) => this.#applySettings(s));
    subscribeApps((apps) => { this.apps = apps; this.#render(); });
    this.runtime = await storage.get(RUNTIME_KEY, { ...EMPTY_RUNTIME });
    storage.subscribe(RUNTIME_KEY, (r) => { this.runtime = r || { ...EMPTY_RUNTIME }; this.#paintState(); });
    this.#paintState();
    await this.wm.restore(this.#byId());
    this.#bindReveal();
    return this;
  }

  /* ---------------- estructura ---------------- */

  #build() {
    this.list = h('ul.dock-list', { role: 'list' });
    this.addBtn = h('button.dock-add', {
      type: 'button', title: 'Añadir aplicación', 'aria-label': 'Añadir aplicación', html: ICONS.plus,
      onclick: () => this.openEditor(),
    });
    this.shelf = h('div.dock-shelf.glass', {}, this.list, h('div.dock-sep'), this.addBtn);
    this.el = h('nav.dock', { 'aria-label': 'Dock de MySpace' }, this.shelf);
    this.toast = h('div.ms-toast.glass', { role: 'status', 'aria-live': 'polite' });
    this.root.append(this.el, this.toast);

    this.shelf.addEventListener('pointermove', (e) => this.#magnify(e.clientY));
    this.shelf.addEventListener('pointerleave', () => this.#magnify(null));
    this.el.addEventListener('focusin', () => this.show());
    this.el.addEventListener('focusout', (e) => { if (!this.el.contains(e.relatedTarget)) this.#scheduleHide(); });
    this.el.addEventListener('keydown', (e) => this.#keyNav(e));
  }

  #render() {
    const frag = document.createDocumentFragment();
    for (const app of this.apps) {
      const btn = h('button.dock-icon', { type: 'button', 'aria-label': app.name },
        renderAppIcon(app),
        h('span.dock-badge', { 'aria-hidden': 'true' }),
      );
      const li = h('li.dock-item', { dataset: { id: app.id } },
        btn,
        h('span.dock-dot', { 'aria-hidden': 'true' }),
        h('span.dock-label', {}, app.name),
      );
      btn.addEventListener('click', (e) => this.#onClick(e, app));
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); this.openMenu(app, btn); });
      btn.addEventListener('pointerdown', (e) => this.#dragStart(e, li, app));
      frag.append(li);
    }
    this.list.replaceChildren(frag);
    this.#paintState();
  }

  #byId() {
    return Object.fromEntries(this.apps.map((a) => [a.id, a]));
  }

  #running() {
    return { ...webRunning(), ...(this.runtime.running || {}), ...this.wm.running() };
  }

  #paintState() {
    const running = this.#running();
    const badges = this.runtime.badges || {};
    for (const li of this.list.children) {
      const id = li.dataset.id;
      li.classList.toggle('is-running', !!running[id]);
      li.classList.toggle('is-minimized', this.wm.isMinimized(id));
      const n = badges[id] || 0;
      const badge = li.querySelector('.dock-badge');
      badge.textContent = n > 0 ? (n > 99 ? '99+' : String(n)) : '';
      li.classList.toggle('has-badge', n !== 0);
      const app = this.apps.find((a) => a.id === id);
      li.querySelector('.dock-icon').setAttribute('aria-label',
        app.name + (n > 0 ? `, ${n} pendientes` : n < 0 ? ', con novedades' : '') + (running[id] ? ', abierta' : ''));
    }
  }

  #applySettings(s) {
    const d = s.dock;
    this.maxScale = 1 + clamp(d.magnification, 0, 100) / 100;
    // Barra lateral fija (estilo navegador); en MySpace para Windows siempre flotante,
    // porque una barra fija taparía el borde de las demás aplicaciones.
    this.sidebar = d.style !== 'floating' && this.context !== 'desktop';
    if (this.sidebar) this.maxScale = 1;
    // Plegada: webs donde no se puede apartar el contenido (Google Docs…). Queda una pestaña
    // en el borde y se abre al llevar el ratón al borde (eventos de la página, no :hover,
    // para que funcione aunque la web ponga capas encima).
    this.compact = this.sidebar && d.pushContent !== false && this.context === 'content'
      && NO_SHIFT_HOSTS.includes(location.hostname);
    this.alwaysVisible = this.sidebar ? !this.compact : !!d.alwaysVisible;
    this.revealDelay = this.compact ? 120 : clamp(d.revealDelay ?? 350, 0, 2000);
    const host = this.root.host;
    if (host) {
      host.dataset.theme = s.appearance.theme === 'auto'
        ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
        : s.appearance.theme;
      host.style.setProperty('--accent', s.appearance.accent);
      host.style.setProperty('--blur', `${s.appearance.glass}px`);
      host.dataset.layout = this.sidebar ? 'sidebar' : 'floating';
    }
    // En otras webs, el contenido se aparta para no quedar tapado por la barra.
    if (this.context === 'content') {
      const push = this.sidebar && d.pushContent !== false;
      if (host) host.toggleAttribute('data-compact', this.compact);
      setPageShift(push && !this.compact ? RAIL : 0);
    }
    // En la página de inicio de MySpace la barra reserva su espacio con CSS.
    if (this.context !== 'content' && this.context !== 'desktop') {
      document.documentElement.dataset.dockLayout = this.sidebar ? 'sidebar' : 'floating';
    }
    if (this.iconStyle !== undefined && this.iconStyle !== s.appearance.iconStyle) this.#render();
    this.iconStyle = s.appearance.iconStyle;
    if (this.alwaysVisible) this.show(); else if (!this.forced) this.#scheduleHide(0);
  }

  /* ---------------- aparición ---------------- */

  #bindReveal() {
    // Aparece solo si el cursor se queda un momento en el borde: al cruzar de una ventana a
    // otra (p. ej. dos ventanas en paralelo) el cursor pasa por el borde sin detenerse.
    const cancelReveal = () => { clearTimeout(this.revealTimer); this.revealTimer = null; };
    const armReveal = () => {
      if (this.visible) return;
      if (!this.revealDelay) { this.show(); return; }
      this.revealTimer ??= setTimeout(() => { this.revealTimer = null; this.show(); }, this.revealDelay);
    };
    const onMove = (e) => {
      if (this.drag) return;
      if (e.clientX <= EDGE) { armReveal(); return; }
      if (this.revealTimer && e.clientX > EDGE + EDGE_SLACK) cancelReveal();
      if (!this.visible || this.alwaysVisible || this.forced || this.overlay) return;
      const r = this.shelf.getBoundingClientRect();
      const near = e.clientX < r.right + 56 && e.clientY > r.top - 80 && e.clientY < r.bottom + 80;
      if (near) clearTimeout(this.hideTimer); else this.#scheduleHide();
    };
    addEventListener('pointermove', onMove, { passive: true, capture: true });
    // El cursor sale de la ventana (hacia otra app): no se muestra nada.
    document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) cancelReveal(); }, { passive: true });
    addEventListener('blur', () => { cancelReveal(); if (!this.overlay) this.#scheduleHide(600); });
  }

  show() {
    clearTimeout(this.hideTimer);
    if (this.visible) return;
    this.visible = true;
    this.el.classList.add('is-visible');
  }

  hide() {
    if (this.alwaysVisible || this.overlay || this.drag) return;
    this.visible = false;
    this.forced = false;
    this.el.classList.remove('is-visible');
    this.#magnify(null);
  }

  toggle() {
    if (this.visible && !this.alwaysVisible) { this.forced = false; this.hide(); return; }
    this.forced = true;
    this.show();
    this.list.querySelector('.dock-icon')?.focus({ preventScroll: true });
  }

  /** Muestra el Dock un instante para que se descubra (primera visita a la página de inicio). */
  peek(ms = 1500) {
    this.show();
    this.#scheduleHide(ms);
  }

  #scheduleHide(delay = HIDE_DELAY) {
    if (this.alwaysVisible) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), delay);
  }

  /* ---------------- ampliación ---------------- */

  #magnify(y) {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      const items = [...this.list.children, this.addBtn];
      if (y == null || this.drag || this.maxScale <= 1 || prefersReducedMotion()) {
        items.forEach((it) => it.style.removeProperty('--size'));
        return;
      }
      for (const it of items) {
        const r = it.getBoundingClientRect();
        const d = Math.abs(y - (r.top + r.height / 2));
        const f = d < RANGE ? (1 + Math.cos(Math.PI * d / RANGE)) / 2 : 0;
        it.style.setProperty('--size', `${(BASE * (1 + (this.maxScale - 1) * f)).toFixed(1)}px`);
      }
    });
  }

  /* ---------------- interacción ---------------- */

  #onClick(e, app) {
    if (this.suppressClick) { this.suppressClick = false; return; }
    const li = e.currentTarget.closest('.dock-item');
    li.classList.remove('is-bouncing');
    void li.offsetWidth;
    if (!this.#running()[app.id] && app.mode !== 'tab') li.classList.add('is-bouncing');
    launch(app, { rect: this.shelf.getBoundingClientRect(), wm: this.wm });
  }

  #keyNav(e) {
    const icons = [...this.el.querySelectorAll('.dock-icon, .dock-add')];
    const i = icons.indexOf(this.root.activeElement);
    if (e.key === 'Escape') { this.forced = false; this.root.activeElement?.blur(); this.hide(); }
    if (i < 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); icons[(i + 1) % icons.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); icons[(i - 1 + icons.length) % icons.length].focus(); }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const id = icons[i].closest('.dock-item')?.dataset.id;
      const app = this.apps.find((a) => a.id === id);
      if (app) { e.preventDefault(); this.openMenu(app, icons[i]); }
    }
  }

  /* ---------------- reordenar / quitar ---------------- */

  #dragStart(e, li, app) {
    if (e.button !== 0) return;
    const btn = e.currentTarget;
    const start = { x: e.clientX, y: e.clientY };
    let active = false;
    let items, slot, from, to, removing = false;

    const move = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!active) {
        if (Math.hypot(dx, dy) < 6) return;
        active = true;
        this.drag = { id: app.id };
        this.#magnify(null);
        btn.setPointerCapture(ev.pointerId);
        items = [...this.list.children];
        from = to = items.indexOf(li);
        const rects = items.map((it) => it.getBoundingClientRect());
        slot = rects.length > 1 ? rects[1].top - rects[0].top : BASE + 10;
        this.el.classList.add('is-sorting');
        li.classList.add('is-dragging');
      }
      removing = dx > 110;
      li.classList.toggle('is-removing', removing);
      li.style.transform = `translate(${Math.max(0, dx)}px, ${dy}px)`;
      to = clamp(Math.round(from + dy / slot), 0, items.length - 1);
      items.forEach((it, i) => {
        if (it === li) return;
        let shift = 0;
        if (!removing) {
          if (from < to && i > from && i <= to) shift = -slot;
          if (from > to && i < from && i >= to) shift = slot;
        }
        it.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };

    const end = () => {
      btn.removeEventListener('pointermove', move);
      if (!active) return;
      this.suppressClick = true;
      setTimeout(() => { this.suppressClick = false; }, 0);
      this.el.classList.remove('is-sorting');
      items.forEach((it) => { it.style.transform = ''; });
      li.classList.remove('is-dragging', 'is-removing');
      this.drag = null;
      if (removing) { this.removeApp(app.id); return; }
      if (from !== to) {
        const next = [...this.apps];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        this.apps = next;
        this.#render();
        saveApps(next);
      }
    };

    btn.addEventListener('pointermove', move);
    btn.addEventListener('pointerup', end, { once: true });
    btn.addEventListener('pointercancel', end, { once: true });
  }

  removeApp(id) {
    const idx = this.apps.findIndex((a) => a.id === id);
    if (idx < 0) return;
    const removed = this.apps[idx];
    const prev = [...this.apps];
    const li = this.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
    li?.classList.add('is-poof');
    setTimeout(() => {
      this.apps = this.apps.filter((a) => a.id !== id);
      this.#render();
      saveApps(this.apps);
    }, 220);
    this.wm.close(id);
    this.notify(`${removed.name} se ha quitado del Dock`, {
      label: 'Deshacer',
      run: () => { this.apps = prev; this.#render(); saveApps(prev); },
    });
  }

  notify(text, action) {
    clearTimeout(this.toastTimer);
    this.toast.replaceChildren(h('span', {}, text));
    if (action) {
      this.toast.append(h('button', { type: 'button', onclick: () => { action.run(); this.toast.classList.remove('is-visible'); } }, action.label));
    }
    this.toast.classList.add('is-visible');
    this.toastTimer = setTimeout(() => this.toast.classList.remove('is-visible'), 5000);
  }

  /* ---------------- menú contextual ---------------- */

  openMenu(app, anchor) {
    this.closeOverlay();
    const running = !!this.#running()[app.id];
    const embedded = this.wm.isOpen(app.id);
    const item = (icon, label, run, cls = '') =>
      h(`button.menu-item${cls ? '.' + cls : ''}`, { type: 'button', role: 'menuitem', onclick: () => { this.closeOverlay(); run(); } },
        h('span.menu-ico', { html: ICONS[icon] }), h('span', {}, label));

    const entries = [
      h('div.menu-head', {}, renderAppIcon(app), h('div', {}, h('strong', {}, app.name), h('small', {}, hostOf(app.url)))),
      item('window', running ? 'Mostrar' : 'Abrir', () => launch(app, { rect: this.shelf.getBoundingClientRect(), wm: this.wm })),
    ];
    if (running && embedded) {
      entries.push(item('minus', 'Minimizar', () => this.wm.minimize(app.id)));
      entries.push(item('close', 'Cerrar', () => this.wm.close(app.id)));
    } else if (running) {
      if (managed()) entries.push(item('minus', 'Minimizar', () => windowAction(app.id, 'minimize')));
      entries.push(item('close', 'Cerrar ventana', () => windowAction(app.id, 'close')));
    }
    if (app.mode !== 'tab') entries.push(item('tab', 'Abrir en pestaña', () => openInTab(app)));
    entries.push(h('div.menu-sep'));
    entries.push(item('pencil', 'Editar…', () => this.openEditor(app)));
    entries.push(item('trash', 'Quitar del Dock', () => this.removeApp(app.id), 'danger'));
    if (this.context === 'content') {
      entries.push(h('div.menu-sep'));
      entries.push(item('eyeOff', `Ocultar Dock en ${location.hostname.replace(/^www\./, '')}`, () => {
        const list = new Set(settings.get('dock.blockedHosts'));
        list.add(location.hostname);
        settings.set('dock.blockedHosts', [...list], { immediate: true });
      }));
    }

    const menu = h('div.ms-menu.glass', { role: 'menu', 'aria-label': `Opciones de ${app.name}` }, ...entries);
    const r = anchor.getBoundingClientRect();
    menu.style.left = `${Math.round(this.shelf.getBoundingClientRect().right + 12)}px`;
    menu.style.top = `${Math.round(r.top)}px`;
    this.#openOverlay(menu, () => {
      const mr = menu.getBoundingClientRect();
      if (mr.bottom > innerHeight - 12) menu.style.top = `${Math.max(12, innerHeight - mr.height - 12)}px`;
      menu.querySelector('.menu-item')?.focus({ preventScroll: true });
    });
  }

  /* ---------------- editor (añadir / editar) ---------------- */

  openEditor(app = null) {
    this.closeOverlay();
    const editing = !!app;
    const draft = app ? { ...app } : { name: '', url: '', mode: 'popup' };

    const name = h('input.field', { type: 'text', placeholder: 'Nombre', value: draft.name, maxlength: 40, required: true, autocomplete: 'off' });
    const url = h('input.field', { type: 'url', placeholder: 'https://…', value: draft.url, required: true, autocomplete: 'off', spellcheck: false });
    const preview = h('div.editor-preview');
    const hint = h('p.editor-hint');
    const modes = h('div.segmented', { role: 'radiogroup', 'aria-label': 'Cómo se abre' });

    const paintPreview = () => {
      const u = normalizeURL(url.value);
      const temp = { ...draft, name: name.value || hostOf(u) || 'App', url: u || 'https://example.com', icon: draft.icon?.type === 'builtin' && u === app?.url ? draft.icon : { type: 'favicon' } };
      preview.replaceChildren(renderAppIcon(temp));
      hint.textContent = APP_MODES[draft.mode].hint;
    };
    for (const [key, m] of Object.entries(APP_MODES)) {
      const b = h('button.seg', { type: 'button', role: 'radio', 'aria-checked': String(draft.mode === key), dataset: { mode: key } },
        h('span', { html: ICONS[key === 'popup' ? 'window' : key === 'tab' ? 'tab' : 'panel'] }), m.label);
      b.addEventListener('click', () => {
        draft.mode = key;
        modes.querySelectorAll('.seg').forEach((s) => s.setAttribute('aria-checked', String(s === b)));
        paintPreview();
      });
      modes.append(b);
    }
    name.addEventListener('input', paintPreview);
    url.addEventListener('input', () => {
      if (!editing && !name.dataset.touched) {
        const host = hostOf(normalizeURL(url.value));
        if (host) name.value = host.split('.').slice(-2, -1)[0]?.replace(/^./, (c) => c.toUpperCase()) || '';
      }
      paintPreview();
    });
    name.addEventListener('keydown', () => { name.dataset.touched = '1'; });

    const presets = editing ? null : h('div.presets', {},
      h('p.label', {}, 'Sugerencias'),
      h('div.preset-grid', {}, ...APP_PRESETS
        .filter((p) => !this.apps.some((a) => hostOf(a.url) === hostOf(p.url)))
        .map((p) => h('button.preset', {
          type: 'button', title: p.name,
          onclick: () => this.#saveApp({ ...p, id: uid('app'), icon: { type: 'favicon' }, size: p.size || defaultSize(p.mode) }),
        }, renderAppIcon({ ...p, icon: { type: 'favicon' } }), h('span', {}, p.name)))),
    );

    const error = h('p.editor-error', { role: 'alert' });
    const form = h('form.ms-dialog.glass', { 'aria-label': editing ? `Editar ${app.name}` : 'Añadir aplicación', novalidate: true },
      h('header.dialog-head', {},
        h('h2', {}, editing ? 'Editar aplicación' : 'Añadir al Dock'),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', html: ICONS.close, onclick: () => this.closeOverlay() }),
      ),
      h('div.editor-row', {}, preview, h('div.editor-fields', {}, name, url)),
      h('p.label', {}, 'Cómo se abre'),
      modes,
      hint,
      error,
      presets,
      h('footer.dialog-foot', {},
        h('button.btn', { type: 'button', onclick: () => this.closeOverlay() }, 'Cancelar'),
        h('button.btn.primary', { type: 'submit' }, editing ? 'Guardar' : 'Añadir'),
      ),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const u = normalizeURL(url.value);
      if (!u) { error.textContent = 'Introduce una dirección web válida (http o https).'; url.focus(); return; }
      const keepBuiltin = draft.icon?.type === 'builtin' && hostOf(u) === hostOf(app?.url || '');
      this.#saveApp({
        ...draft,
        id: draft.id || uid('app'),
        name: name.value.trim() || hostOf(u),
        url: u,
        icon: keepBuiltin ? draft.icon : (draft.icon?.type === 'url' ? draft.icon : { type: 'favicon' }),
        size: draft.size && draft.mode === app?.mode ? draft.size : defaultSize(draft.mode),
      });
    });

    paintPreview();
    const backdrop = h('div.ms-backdrop', { onclick: (e) => { if (e.target === backdrop) this.closeOverlay(); } }, form);
    this.#openOverlay(backdrop, () => (editing ? name : url).focus());
  }

  #saveApp(app) {
    const exists = this.apps.some((a) => a.id === app.id);
    this.apps = exists ? this.apps.map((a) => (a.id === app.id ? app : a)) : [...this.apps, app];
    this.#render();
    saveApps(this.apps);
    this.closeOverlay();
    if (!exists) this.notify(`${app.name} añadida al Dock`);
  }

  /* ---------------- capas ---------------- */

  #openOverlay(el, onMount) {
    this.overlay = el;
    this.show();
    this.el.classList.add('has-overlay');
    this.root.append(el);
    requestAnimationFrame(() => { el.classList.add('is-open'); onMount?.(); });
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.closeOverlay(); } };
    const onDown = (e) => { if (!e.composedPath().includes(el)) this.closeOverlay(); };
    el.addEventListener('keydown', onKey);
    setTimeout(() => addEventListener('pointerdown', onDown, true), 0);
    this.overlayCleanup = () => removeEventListener('pointerdown', onDown, true);
  }

  closeOverlay() {
    if (!this.overlay) return;
    const el = this.overlay;
    this.overlay = null;
    this.overlayCleanup?.();
    this.el.classList.remove('has-overlay');
    el.classList.remove('is-open');
    setTimeout(() => el.remove(), 220);
    this.#scheduleHide(900);
  }

  /** Abre aquí las ventanas fijadas que se abrieron en otra pestaña. */
  #syncWindows(saved) {
    const byId = this.#byId();
    for (const [id, st] of Object.entries(saved)) {
      if (st.open && st.pinned && byId[id] && !this.wm.isOpen(id)) this.wm.open(byId[id], { silent: true });
    }
    this.#paintState();
  }
}
