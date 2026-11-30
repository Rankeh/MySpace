/**
 * Punto de montaje del Dock. Lo usan tanto la página de inicio como el script de contenido
 * de la extensión, para que el Dock sea idéntico en todas partes.
 *
 * Se aísla en un Shadow DOM con `position: fixed`: los estilos de la web anfitriona no lo
 * afectan y el Dock nunca desplaza su contenido.
 */
import { setPageShift } from './page-shift.js?v=0.9.1';
import { env, assetURL } from '../core/env.js?v=0.9.1';
import { settings } from '../core/settings.js?v=0.9.1';
import { storage } from '../core/storage.js?v=0.9.1';
import { RUNTIME_KEY } from './apps.js?v=0.9.1';
import { startSync } from '../core/sync-client.js?v=0.9.1';
import { Dock } from './dock.js?v=0.9.1';

const TAG = 'myspace-dock';

const STYLES = ['css/tokens.css?v=0.9.1', 'css/ui.css?v=0.9.1', 'css/dock.css?v=0.9.1', 'css/windows.css?v=0.9.1'];
let sheetsPromise = null;

/**
 * Hojas de estilo construibles (adoptedStyleSheets): no dependen de la CSP `style-src`
 * de la web anfitriona y se comparten entre montajes.
 */
function loadStyles() {
  sheetsPromise ??= Promise.all(STYLES.map(async (f) => {
    const sheet = new CSSStyleSheet();
    try {
      const css = await (await fetch(assetURL(f))).text();
      sheet.replaceSync(css.replace(/@import[^;]+;/g, ''));
    } catch (err) {
      console.warn('[MySpace] estilo no disponible', f, err);
    }
    return sheet;
  }));
  return sheetsPromise;
}

export async function mountDock({ peek = false } = {}) {
  if (document.querySelector(TAG)) return null;
  const host = document.createElement(TAG);
  // Estilos mínimos en línea: el host no ocupa espacio ni recibe estilos de la página.
  host.style.cssText = 'all: initial; position: fixed; inset: 0 auto auto 0; width: 0; height: 0; z-index: 2147483646;';
  host.dataset.env = env.kind;
  const shadow = host.attachShadow({ mode: 'open' });
  (document.body || document.documentElement).append(host);

  startSync();
  const [sheets] = await Promise.all([loadStyles(), settings.ready()]);
  shadow.adoptedStyleSheets = sheets;
  const dock = new Dock(shadow, { context: env.kind });
  await dock.init();

  // Atajo de teclado (comando de la extensión) para mostrar/ocultar el Dock.
  if (env.hasChrome) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === 'myspace:toggle-dock') dock.toggle();
    });
  }
  // Versión web con la extensión instalada: estado (apps abiertas y pendientes) desde la extensión.
  if (env.kind === 'web') {
    addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== location.origin) return;
      if (e.data?.source === 'myspace-ext' && e.data.type === 'runtime') storage.set(RUNTIME_KEY, e.data.runtime);
    });
  }
  // App de escritorio: el proceso principal publica el estado y controla la aparición del Dock.
  if (env.kind === 'desktop') {
    window.myspaceDesktop.onRuntime((r) => storage.set(RUNTIME_KEY, r));
    window.myspaceDesktop.onDock((cmd) => (cmd === 'show' ? dock.show() : cmd === 'hide' ? dock.hide() : dock.toggle()));
  }
  if (peek) setTimeout(() => dock.peek(), 700);

  return {
    dock,
    unmount() {
      dock.closeOverlay();
      setPageShift(0);
      host.remove();
    },
  };
}
