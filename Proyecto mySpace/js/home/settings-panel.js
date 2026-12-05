/**
 * Panel de configuración (hoja lateral de cristal).
 */
import { h } from '../core/dom.js?v=0.9.4';
import { ICONS } from '../core/icons.js?v=0.9.4';
import { env } from '../core/env.js?v=0.9.4';
import { settings, DEFAULT_SETTINGS } from '../core/settings.js?v=0.9.4';
import { storage } from '../core/storage.js?v=0.9.4';
import { resetApps, loadApps, saveApps } from '../dock/apps.js?v=0.9.4';
import { WALLPAPERS, UPLOAD_KEY, compressImage } from './background.js?v=0.9.4';
import { STATUS_KEY } from '../core/sync.js?v=0.9.4';
import { syncNow } from '../core/sync-client.js?v=0.9.4';

/** Suscripciones activas del panel abierto (se liberan al cerrarlo). */
let subs = [];

const ACCENTS = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#8e8e93'];

/* ---------- controles ---------- */

function row(label, control, hint) {
  return h('div.s-row', {},
    h('div.s-row-text', {}, h('span.s-row-label', {}, label), hint ? h('small', {}, hint) : null),
    control,
  );
}

function toggle(path, label, hint) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked: !!settings.get(path), 'aria-label': label });
  input.addEventListener('change', () => settings.set(path, input.checked));
  subs.push(settings.subscribe(() => { input.checked = !!settings.get(path); }));
  return row(label, h('label.switch', {}, input, h('span.switch-track')), hint);
}

function slider(path, label, min, max, unit = '', step = 1) {
  const out = h('output.s-value', {}, `${settings.get(path)}${unit}`);
  const input = h('input.s-range', { type: 'range', min, max, step, value: settings.get(path), 'aria-label': label });
  const paint = () => input.style.setProperty('--p', `${((input.value - min) / (max - min)) * 100}%`);
  input.addEventListener('input', () => { out.textContent = `${input.value}${unit}`; paint(); settings.set(path, Number(input.value)); });
  paint();
  return row(label, h('div.s-slider', {}, input, out));
}

function segmented(path, label, options) {
  const group = h('div.segmented', { role: 'radiogroup', 'aria-label': label });
  const paint = () => group.querySelectorAll('.seg').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === settings.get(path))));
  for (const [v, text] of options) {
    group.append(h('button.seg', { type: 'button', role: 'radio', dataset: { v }, onclick: () => { settings.set(path, v); paint(); } }, text));
  }
  paint();
  subs.push(settings.subscribe(paint));
  return h('div.s-block', {}, h('p.s-label', {}, label), group);
}

/** Ajustes que solo afectan al Dock flotante: se ocultan con la barra lateral. */
function floatingOnly(...rows) {
  const paint = () => rows.forEach((r) => { r.hidden = settings.get('dock.style') !== 'floating'; });
  paint();
  subs.push(settings.subscribe(paint));
  return rows;
}

function sidebarOnly(row) {
  const paint = () => { row.hidden = settings.get('dock.style') === 'floating'; };
  paint();
  subs.push(settings.subscribe(paint));
  return row;
}

function section(title, ...children) {
  return h('section.s-section', {}, h('h3', {}, title), h('div.s-group', {}, ...children));
}

/* ---------- sincronización ---------- */

function ago(ts) {
  if (!ts) return 'Nunca';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 10) return 'Ahora mismo';
  if (s < 60) return `Hace ${s} s`;
  if (s < 3600) return `Hace ${Math.round(s / 60)} min`;
  return new Date(ts).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
}

function syncSection() {
  const pill = () => h('span.s-pill');
  const ext = pill();
  const desk = pill();
  const last = h('span.s-value.s-wide');
  const set = (el, state, on, off) => {
    el.textContent = state === true ? on : state === false ? off : 'Sin datos';
    el.dataset.state = state === true ? 'on' : state === false ? 'off' : 'unknown';
  };
  const paint = (st = {}) => {
    set(ext, env.hasChrome ? true : st.extension, env.hasChrome ? 'Esta extensión' : 'Conectada', env.kind === 'web' ? 'No instalada' : 'No detectada');
    set(desk, env.kind === 'desktop' ? true : st.desktop, env.kind === 'desktop' ? 'Esta app' : 'Conectada', 'No detectada');
    last.textContent = ago(st.last);
  };
  storage.get(STATUS_KEY, {}).then(paint);
  subs.push(storage.subscribe(STATUS_KEY, (v) => paint(v || {})));
  const timer = setInterval(() => storage.get(STATUS_KEY, {}).then(paint), 10000);
  subs.push(() => clearInterval(timer));

  const now = h('button.btn', { type: 'button', onclick: async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Sincronizando…';
    await syncNow();
    setTimeout(() => { b.disabled = false; b.textContent = 'Sincronizar ahora'; }, 900);
  } }, 'Sincronizar ahora');

  const hint = env.kind === 'web'
    ? 'Esta página se sincroniza a través de la extensión de Chrome. Instálala para compartir tus enlaces, Dock y fondo con la pestaña nueva y con MySpace para Windows.'
    : env.kind === 'desktop'
      ? 'Se sincroniza con la extensión de Chrome de este PC (y, a través de ella, con la versión web). Chrome debe estar abierto.'
      : 'Comparte enlaces, Dock, fondo y ajustes con la versión web y con MySpace para Windows de este PC.';

  return section('Sincronización',
    row('Extensión de Chrome', ext),
    row('MySpace para Windows', desk),
    row('Última sincronización', last),
    h('div.s-block', {}, h('small.s-hint', {}, hint), h('div', {}, now)),
  );
}

/* ---------- panel ---------- */

export function initSettingsPanel(trigger, root) {
  trigger.innerHTML = ICONS.gear;
  let panel = null;

  const build = () => {
    // Fondo
    const wpGrid = h('div.wp-grid', { role: 'radiogroup', 'aria-label': 'Fondo' });
    const paintWp = () => {
      const wp = settings.get('appearance.wallpaper');
      wpGrid.querySelectorAll('.wp').forEach((b) => b.setAttribute('aria-checked', String(
        (wp.type === 'preset' && b.dataset.v === wp.value) || (wp.type !== 'preset' && b.dataset.v === wp.type),
      )));
    };
    for (const [key, w] of Object.entries(WALLPAPERS)) {
      wpGrid.append(h('button.wp', {
        type: 'button', role: 'radio', title: w.name, 'aria-label': w.name, dataset: { v: key },
        style: { backgroundImage: w.css },
        onclick: () => {
          settings.set('appearance.wallpaper', { type: 'preset', value: key });
          paintWp();
        },
      }, h('span', {}, w.name)));
    }
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const data = await compressImage(f);
        await storage.set(UPLOAD_KEY, data);
        settings.set('appearance.wallpaper', { type: 'upload', value: f.name, stamp: Date.now() }, { immediate: true });
        paintWp();
      } catch {
        alert('No se ha podido usar esa imagen.');
      }
      file.value = '';
    });
    wpGrid.append(h('button.wp.wp-upload', { type: 'button', role: 'radio', 'aria-label': 'Subir imagen', dataset: { v: 'upload' }, onclick: () => file.click() },
      h('i', { html: ICONS.upload }), h('span', {}, 'Tu imagen')), file);
    paintWp();

    const urlField = h('input.field', { type: 'url', placeholder: 'https://… (URL de una imagen)', spellcheck: false,
      value: settings.get('appearance.wallpaper').type === 'url' ? settings.get('appearance.wallpaper').value : '' });
    urlField.addEventListener('change', () => {
      const v = urlField.value.trim();
      if (/^https?:\/\//i.test(v)) { settings.set('appearance.wallpaper', { type: 'url', value: v }); paintWp(); }
    });

    // Acento
    const accents = h('div.accents', { role: 'radiogroup', 'aria-label': 'Color de acento' });
    const paintAccent = () => accents.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === settings.get('appearance.accent'))));
    ACCENTS.forEach((c) => accents.append(h('button.accent', { type: 'button', role: 'radio', 'aria-label': c, dataset: { v: c }, style: { background: c },
      onclick: () => { settings.set('appearance.accent', c); paintAccent(); } })));
    paintAccent();

    // General
    const name = h('input.field', { type: 'text', placeholder: 'Tu nombre', maxlength: 30, value: settings.get('general.name') });
    name.addEventListener('input', () => settings.set('general.name', name.value));

    // Datos
    const exportBtn = h('button.btn', { type: 'button', onclick: async () => {
      const data = { settings: settings.state, apps: await loadApps(), exportedAt: new Date().toISOString(), app: 'MySpace' };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `myspace-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } }, h('span', { html: ICONS.download }), 'Exportar');
    const importFile = h('input', { type: 'file', accept: 'application/json', hidden: true });
    importFile.addEventListener('change', async () => {
      try {
        const data = JSON.parse(await importFile.files[0].text());
        if (data.app !== 'MySpace') throw new Error();
        await settings.replace(data.settings);
        if (Array.isArray(data.apps)) await saveApps(data.apps);
        close();
      } catch {
        alert('El archivo no es una copia de seguridad válida de MySpace.');
      }
    });
    const importBtn = h('button.btn', { type: 'button', onclick: () => importFile.click() }, h('span', { html: ICONS.upload }), 'Importar');
    const resetBtn = h('button.btn.danger', { type: 'button', onclick: async () => {
      if (!confirm('¿Restablecer toda la configuración y el Dock?')) return;
      await settings.replace(DEFAULT_SETTINGS);
      await resetApps();
      await storage.remove(UPLOAD_KEY);
      close();
    } }, h('span', { html: ICONS.reset }), 'Restablecer');

    const blocked = settings.get('dock.blockedHosts');

    return h('div.sheet-backdrop', { onpointerdown: (e) => { if (e.target.classList.contains('sheet-backdrop')) close(); } },
      h('aside.sheet.glass', { id: 'settings', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Configuración' },
        h('header.sheet-head', {},
          h('h2', {}, 'Configuración'),
          h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', html: ICONS.close, onclick: () => close() }),
        ),
        h('div.sheet-body', {},
          section('Apariencia',
            segmented('appearance.theme', 'Tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']]),
            h('div.s-block', {}, h('p.s-label', {}, 'Fondo'), wpGrid, urlField),
            slider('appearance.dim', 'Oscurecer fondo', 0, 60, ' %'),
            slider('appearance.glass', 'Desenfoque del cristal', 0, 60, ' px'),
            h('div.s-block', {}, h('p.s-label', {}, 'Color de acento'), accents),
            segmented('appearance.iconStyle', 'Iconos de webs y apps', [['unified', 'Unificados'], ['mono', 'Cristal'], ['original', 'Originales']]),
          ),
          section('General',
            row('Nombre para el saludo', name),
            toggle('general.clock24h', 'Formato de 24 horas'),
            toggle('general.showSeconds', 'Mostrar segundos'),
            toggle('general.newTab', 'Abrir enlaces en otra pestaña'),
          ),
          section('Dock',
            segmented('dock.style', 'Estilo', [['sidebar', 'Barra lateral'], ['floating', 'Flotante']]),
            ...floatingOnly(
              toggle('dock.alwaysVisible', 'Mostrar siempre', 'Si está desactivado, aparece al acercar el cursor al borde izquierdo.'),
              slider('dock.magnification', 'Ampliación de iconos', 0, 100, ' %'),
              slider('dock.revealDelay', 'Espera al acercar el cursor', 0, 1000, ' ms', 50),
            ),
            env.hasChrome ? sidebarOnly(toggle('dock.pushContent', 'Apartar el contenido de las webs', 'La web se desplaza para dejar sitio a la barra y no queda nada tapado.')) : null,
            env.hasChrome ? toggle('dock.showOnWebsites', 'Dock en todas las webs', 'Acompaña tu navegación en las páginas compatibles.') : null,
            env.hasChrome ? toggle('dock.notify', 'Avisos de mensajes', 'Notificación del sistema cuando una app del Dock tenga mensajes nuevos.') : null,
            env.hasChrome && blocked.length
              ? row('Webs sin Dock', h('button.btn', { type: 'button', onclick: (e) => { settings.set('dock.blockedHosts', []); e.currentTarget.textContent = 'Listo'; } }, `Restaurar ${blocked.length}`))
              : null,
            row('Aplicaciones', h('button.btn', { type: 'button', onclick: async (e) => { await resetApps(); e.currentTarget.textContent = 'Listo'; } }, 'Restablecer'),
              'Clic derecho sobre un icono para editarlo; arrástralo para reordenarlo o fuera para quitarlo.'),
          ),
          syncSection(),
          section('Datos',
            h('div.s-actions', {}, exportBtn, importBtn, resetBtn, importFile),
          ),
          h('p.s-footer', {}, `MySpace ${env.hasChrome ? chrome.runtime.getManifest().version + ' · Extensión' : '· Web'}`),
        ),
      ),
    );
  };

  const open = () => {
    if (panel) return;
    panel = build();
    root.append(panel);
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      panel.classList.add('is-open');
      panel.querySelector('.icon-btn')?.focus({ preventScroll: true });
    });
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  };

  const close = () => {
    if (!panel) return;
    const p = panel;
    panel = null;
    subs.forEach((off) => off());
    subs = [];
    p.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    setTimeout(() => p.remove(), 360);
    trigger.focus({ preventScroll: true });
  };

  trigger.addEventListener('click', () => (panel ? close() : open()));
  addEventListener('keydown', (e) => {
    if (e.key === ',' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); panel ? close() : open(); }
  });
}
