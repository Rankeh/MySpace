/**
 * Ventanas flotantes dentro de la página (modo "Panel integrado").
 *
 * - Mover (barra de título), redimensionar (8 bordes), minimizar al Dock, maximizar, fijar y cerrar.
 * - Las ventanas FIJADAS se guardan y reaparecen en cualquier pestaña donde esté el Dock
 *   (extensión), manteniendo posición y tamaño.
 * - Solo sirve para sitios que permiten ser incrustados. WhatsApp, Discord, Gmail o Spotify
 *   lo prohíben (X-Frame-Options / frame-ancestors) y por eso usan ventanas popup reales.
 */
import { h, clamp } from '../core/dom.js?v=0.6.0';
import { ICONS } from '../core/icons.js?v=0.6.0';
import { storage } from '../core/storage.js?v=0.6.0';

const KEY = 'windows';
const MIN_W = 300;
const MIN_H = 220;
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

export class WindowManager extends EventTarget {
  /** @param {ShadowRoot|HTMLElement} root  @param {{ renderIcon:(app)=>Node, openElsewhere:(app,mode)=>void }} hooks */
  constructor(root, hooks) {
    super();
    this.root = root;
    this.hooks = hooks;
    this.layer = h('div.msw-layer');
    root.append(this.layer);
    this.windows = new Map(); // appId -> { app, el, state }
    this.saved = {};
    this.z = 10;
    this.ready = storage.get(KEY, {}).then((saved) => {
      this.saved = saved || {};
      storage.subscribe(KEY, (v) => this.#reconcile(v || {}));
    });
  }

  /** Reabre las ventanas fijadas (al cargar el Dock en otra pestaña). */
  async restore(appsById) {
    await this.ready;
    for (const [id, st] of Object.entries(this.saved)) {
      if (st.open && st.pinned && appsById[id]) this.open(appsById[id], { silent: true });
    }
  }

  isOpen(id) { return this.windows.has(id); }
  isMinimized(id) { return !!this.windows.get(id)?.state.minimized; }
  running() {
    const out = {};
    for (const id of this.windows.keys()) out[id] = true;
    return out;
  }

  toggle(app) {
    const w = this.windows.get(app.id);
    if (!w) return this.open(app);
    if (w.state.minimized) return this.restoreWindow(app.id);
    if (this.#isFront(w)) return this.minimize(app.id);
    this.#focus(w);
  }

  open(app, { silent = false } = {}) {
    if (this.windows.has(app.id)) {
      const w = this.windows.get(app.id);
      if (w.state.minimized) this.restoreWindow(app.id);
      this.#focus(w);
      return;
    }
    const prev = this.saved[app.id] || {};
    const size = app.size || { w: 420, h: 600 };
    const state = {
      w: prev.w || size.w,
      h: prev.h || size.h,
      x: prev.x ?? 92,
      y: prev.y ?? Math.max(16, Math.round((innerHeight - (prev.h || size.h)) / 2)),
      pinned: !!prev.pinned,
      minimized: false,
      maximized: false,
      open: true,
    };
    const el = this.#build(app, state);
    const w = { app, el, state };
    this.windows.set(app.id, w);
    this.layer.append(el);
    this.#fit(w);
    this.#apply(w);
    this.#focus(w);
    if (!silent) el.classList.add('is-entering');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('is-entering')));
    this.#persist(w);
    this.#changed();
  }

  close(id) {
    const w = this.windows.get(id);
    if (!w) return;
    this.windows.delete(id);
    w.el.classList.add('is-leaving');
    w.el.addEventListener('transitionend', () => w.el.remove(), { once: true });
    setTimeout(() => w.el.remove(), 400);
    w.state.open = false;
    this.#persist(w);
    this.#changed();
  }

  minimize(id) {
    const w = this.windows.get(id);
    if (!w) return;
    w.state.minimized = true;
    w.el.classList.add('is-minimized');
    this.#persist(w);
    this.#changed();
  }

  restoreWindow(id) {
    const w = this.windows.get(id);
    if (!w) return;
    w.state.minimized = false;
    w.el.classList.remove('is-minimized');
    this.#focus(w);
    this.#persist(w);
    this.#changed();
  }

  togglePin(id) {
    const w = this.windows.get(id);
    if (!w) return;
    w.state.pinned = !w.state.pinned;
    w.el.classList.toggle('is-pinned', w.state.pinned);
    const btn = w.el.querySelector('[data-act="pin"]');
    btn.innerHTML = w.state.pinned ? ICONS.pin : ICONS.pinOff;
    btn.title = w.state.pinned ? 'Fijada: te acompaña entre pestañas' : 'Fijar en todas las pestañas';
    this.#persist(w);
  }

  /* ---------- construcción ---------- */

  #build(app, state) {
    const iframe = h('iframe.msw-frame', {
      src: app.url,
      title: app.name,
      loading: 'lazy',
      referrerpolicy: 'strict-origin-when-cross-origin',
      allow: 'autoplay; clipboard-read; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
    });
    const btn = (act, cls, title, html) =>
      h(`button.msw-btn.${cls}`, { type: 'button', title, 'aria-label': title, dataset: { act }, html });

    const bar = h('header.msw-bar', {},
      h('div.msw-lights', {},
        btn('close', 'l-close', 'Cerrar', ''),
        btn('min', 'l-min', 'Minimizar al Dock', ''),
        btn('max', 'l-max', 'Ampliar', ''),
      ),
      h('div.msw-title', {}, h('span.msw-ico', {}, this.hooks.renderIcon(app)), h('span', {}, app.name)),
      h('div.msw-tools', {},
        btn('popup', 'tool', 'Abrir en ventana independiente', ICONS.window),
        btn('pin', 'tool', state.pinned ? 'Fijada: te acompaña entre pestañas' : 'Fijar en todas las pestañas', state.pinned ? ICONS.pin : ICONS.pinOff),
      ),
    );

    const el = h('section.msw.glass', { role: 'dialog', 'aria-label': app.name, dataset: { id: app.id } },
      bar,
      h('div.msw-body', {}, iframe, h('div.msw-shield')),
      ...EDGES.map((e) => h(`div.msw-rz.rz-${e}`, { dataset: { edge: e } })),
    );
    el.classList.toggle('is-pinned', state.pinned);

    el.addEventListener('pointerdown', () => this.#focus(this.windows.get(app.id)), true);
    bar.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'close') this.close(app.id);
      if (act === 'min') this.minimize(app.id);
      if (act === 'max') this.#toggleMax(app.id);
      if (act === 'pin') this.togglePin(app.id);
      if (act === 'popup') { this.close(app.id); this.hooks.openElsewhere(app, 'popup'); }
    });
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.#toggleMax(app.id); });
    this.#dragBehaviour(app.id, bar, el);
    return el;
  }

  #dragBehaviour(id, bar, el) {
    const start = (e, edge) => {
      if (e.button !== 0) return;
      const w = this.windows.get(id);
      if (!w || w.state.maximized && edge) return;
      e.preventDefault();
      const s0 = { ...w.state, px: e.clientX, py: e.clientY };
      if (w.state.maximized && !edge) {
        // Arrastrar una ventana ampliada la restaura bajo el cursor (como macOS).
        w.state.maximized = false;
        el.classList.remove('is-max');
        s0.x = clamp(e.clientX - s0.w / 2, 0, innerWidth - s0.w);
        s0.y = 8;
      }
      el.classList.add('is-dragging');
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = ev.clientX - s0.px;
        const dy = ev.clientY - s0.py;
        const st = w.state;
        if (!edge) {
          st.x = clamp(s0.x + dx, -st.w + 120, innerWidth - 120);
          st.y = clamp(s0.y + dy, 0, innerHeight - 44);
        } else {
          if (edge.includes('e')) st.w = Math.max(MIN_W, s0.w + dx);
          if (edge.includes('s')) st.h = Math.max(MIN_H, s0.h + dy);
          if (edge.includes('w')) { st.w = Math.max(MIN_W, s0.w - dx); st.x = s0.x + (s0.w - st.w); }
          if (edge.includes('n')) { st.h = Math.max(MIN_H, s0.h - dy); st.y = Math.max(0, s0.y + (s0.h - st.h)); }
        }
        this.#apply(w);
      };
      const end = () => {
        target.removeEventListener('pointermove', move);
        el.classList.remove('is-dragging');
        this.#persist(w);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', end, { once: true });
      target.addEventListener('pointercancel', end, { once: true });
    };
    bar.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) start(e, null); });
    el.querySelectorAll('.msw-rz').forEach((rz) => rz.addEventListener('pointerdown', (e) => start(e, rz.dataset.edge)));
  }

  #toggleMax(id) {
    const w = this.windows.get(id);
    if (!w) return;
    w.state.maximized = !w.state.maximized;
    w.el.classList.toggle('is-max', w.state.maximized);
    this.#apply(w);
  }

  #apply(w) {
    const { el, state: s } = w;
    if (s.maximized) {
      Object.assign(el.style, { transform: 'translate(16px, 16px)', width: `${innerWidth - 32}px`, height: `${innerHeight - 32}px` });
      return;
    }
    Object.assign(el.style, { transform: `translate(${s.x}px, ${s.y}px)`, width: `${s.w}px`, height: `${s.h}px` });
  }

  #fit(w) {
    const s = w.state;
    s.w = Math.min(s.w, innerWidth - 24);
    s.h = Math.min(s.h, innerHeight - 24);
    s.x = clamp(s.x, 0, Math.max(0, innerWidth - s.w));
    s.y = clamp(s.y, 0, Math.max(0, innerHeight - s.h));
  }

  #focus(w) {
    if (!w) return;
    w.el.style.zIndex = String(++this.z);
    this.windows.forEach((o) => o.el.classList.toggle('is-front', o === w));
  }

  #isFront(w) { return w.el.classList.contains('is-front'); }

  #persist(w) {
    const { x, y, w: width, h: height, pinned, minimized, open } = w.state;
    this.saved = { ...this.saved, [w.app.id]: { x, y, w: width, h: height, pinned, minimized, open: open && pinned } };
    this.#writing = true;
    storage.set(KEY, this.saved).finally(() => { this.#writing = false; });
  }

  #writing = false;

  /** Sincroniza ventanas fijadas abiertas/cerradas desde otras pestañas. */
  #reconcile(next) {
    this.saved = next;
    if (this.#writing) return;
    for (const [id, w] of this.windows) {
      const st = next[id];
      if (w.state.pinned && st && !st.open) {
        this.windows.delete(id);
        w.el.remove();
        this.#changed();
      }
    }
    this.dispatchEvent(new CustomEvent('sync', { detail: next }));
  }

  #changed() {
    this.dispatchEvent(new CustomEvent('change'));
  }
}
