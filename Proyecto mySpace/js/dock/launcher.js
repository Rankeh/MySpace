/**
 * Abre aplicaciones según el modo y el entorno.
 *
 *  modo    | Web (Fase 1)                   | Extensión (Fase 2)                       | Desktop (Fase 3)
 *  --------+--------------------------------+------------------------------------------+-------------------------
 *  popup   | window.open en ventana popup   | chrome.windows popup gestionada por SW   | BrowserWindow flotante
 *  tab     | window.open en pestaña         | recupera/crea pestaña (chrome.tabs)      | navegador del sistema
 *  embed   | panel flotante en la página    | panel flotante persistente entre pestañas| BrowserView
 *
 * Nunca se incrusta ni se automatiza WhatsApp Web: se abre el sitio oficial en su propia ventana,
 * que es el mecanismo compatible con sus políticas (X-Frame-Options / CSP frame-ancestors).
 */
import { env } from '../core/env.js?v=0.9.0';
import { windowProfile } from './apps.js?v=0.9.0';

const webWindows = new Map(); // appId -> Window (solo modo web)

/** Coordenadas de pantalla para colocar la ventana junto al Dock. */
export function anchorNextTo(rect, size) {
  const chromeTop = Math.max(0, window.outerHeight - window.innerHeight);
  const h = size?.h ?? 720;
  const top = window.screenY + chromeTop + Math.max(12, Math.round((window.innerHeight - h) / 2));
  return {
    left: Math.round(window.screenX + (rect ? rect.right : 90) + 14),
    top: Math.round(top),
  };
}

/** ¿Está la extensión instalada y conectada a esta página web de MySpace? */
const viaExtension = () => env.kind === 'web' && document.documentElement.dataset.myspaceExt === '1';

/**
 * Envía una orden a quien gestiona las ventanas:
 *  - extensión (service worker), directamente o a través del puente de la versión web;
 *  - app de escritorio (proceso principal de Electron).
 * Devuelve null si no hay nadie (modo web puro).
 */
export function sendToBackground(message) {
  if (env.kind === 'desktop') return window.myspaceDesktop.send(message);
  if (viaExtension()) {
    window.postMessage({ source: 'myspace-page', message }, location.origin);
    return Promise.resolve({ ok: true });
  }
  if (!env.hasChrome) return Promise.resolve(null);
  return chrome.runtime.sendMessage(message).catch((err) => {
    console.warn('[MySpace] background', err);
    return null;
  });
}

export const managed = () => env.hasChrome || env.kind === 'desktop' || viaExtension();

/**
 * @param {object} app
 * @param {{ rect?: DOMRect, wm?: import('../windows/window-manager.js?v=0.9.0').WindowManager, mode?: string }} opts
 */
export async function launch(app, { rect, wm, mode } = {}) {
  const m = mode || app.mode || 'popup';
  // En el escritorio los paneles integrados también son ventanas independientes.
  if (m === 'embed' && wm && env.kind !== 'desktop') return wm.toggle(app);

  const profile = windowProfile(app, m);
  // Sin extensión no se puede ajustar el zoom de la ventana: se abre más ancha.
  const size = managed() ? profile.size : profile.webSize;
  const anchor = anchorNextTo(rect, size);

  if (managed()) {
    return sendToBackground({ type: 'myspace:open', app, mode: m, anchor });
  }
  return m === 'tab' ? openWebTab(app) : openWebPopup(app, size, anchor);
}

function openWebTab(app) {
  const w = window.open(app.url, `myspace-tab-${app.id}`);
  w?.focus?.();
}

function openWebPopup(app, size, anchor) {
  const name = `myspace-${app.id}`;
  const known = webWindows.get(app.id);
  if (known && !known.closed) {
    known.focus();
    return;
  }
  const features = `popup=yes,width=${size.w},height=${size.h},left=${anchor.left},top=${anchor.top}`;
  // Abrir con URL vacía permite reutilizar una ventana con ese nombre ya abierta
  // (p. ej. tras recargar la página) sin recargar la conversación.
  const w = window.open('', name, features);
  if (!w) {
    window.open(app.url, '_blank', 'noopener'); // popups bloqueados: degradar a pestaña
    return;
  }
  let isFresh = false;
  try { isFresh = w.location.href === 'about:blank'; } catch { isFresh = false; } // cross-origin => ya existía
  if (isFresh) w.location.href = app.url;
  webWindows.set(app.id, w);
  w.focus();
}

export function openInTab(app) {
  if (managed()) return sendToBackground({ type: 'myspace:open', app, mode: 'tab' });
  window.open(app.url, '_blank', 'noopener');
}

export function windowAction(appId, action) {
  if (managed()) return sendToBackground({ type: 'myspace:window', appId, action });
  const w = webWindows.get(appId);
  if (!w || w.closed) return;
  if (action === 'close') { w.close(); webWindows.delete(appId); }
  if (action === 'focus') w.focus();
}

/** Ventanas popup abiertas desde esta página en modo web. */
export function webRunning() {
  const out = {};
  for (const [id, w] of webWindows) if (w && !w.closed) out[id] = true;
  return out;
}
