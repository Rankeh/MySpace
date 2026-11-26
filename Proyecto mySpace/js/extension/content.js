/**
 * MySpace · script de contenido (Fase 2).
 *
 * Carga el Dock en las webs compatibles. Es un script clásico mínimo: el resto del código
 * (módulos ES compartidos con la página de inicio) se importa de forma dinámica y solo
 * cuando el Dock está activado para este sitio.
 *
 * No se ejecuta en:
 *  - iframes (solo en el documento principal),
 *  - ventanas popup sin barra de herramientas (p. ej. la ventana flotante de WhatsApp),
 *  - páginas internas de Chrome o de la Chrome Web Store (restricción del navegador).
 */
(() => {
  if (window.top !== window) return;
  if (window.toolbar && !window.toolbar.visible) return;

  /*
   * Puente con la versión web de MySpace (GitHub Pages / local): esa página ya tiene su
   * propio Dock, pero con la extensión instalada sus apps se abren a través de ella
   * (ventana compacta junto al Dock, reutilizable y con contador de pendientes).
   * Solo en orígenes de confianza y solo mensajes de la propia página.
   */
  const BRIDGE_ORIGINS = ['https://rankeh.github.io', 'http://localhost', 'http://127.0.0.1'];
  const trusted = BRIDGE_ORIGINS.some((o) => location.origin === o || location.origin.startsWith(o + ':'));
  if (trusted && document.querySelector('meta[name="myspace-app"]')) {
    document.documentElement.dataset.myspaceExt = '1';
    addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.source !== 'myspace-page') return;
      const msg = e.data.message;
      if (!msg || !['myspace:open', 'myspace:window'].includes(msg.type)) return;
      chrome.runtime.sendMessage(msg).catch(() => {});
    });
    const RT = 'myspace.runtime';
    const relay = (runtime) => window.postMessage({ source: 'myspace-ext', type: 'runtime', runtime: runtime || { running: {}, badges: {} } }, location.origin);
    chrome.storage.local.get(RT).then((r) => relay(r[RT]));
    chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[RT]) relay(c[RT].newValue); });
    return;
  }

  const KEY = 'myspace.settings';
  let handle = null;
  let queue = Promise.resolve();

  const allowed = (s) => {
    const d = (s && s.dock) || {};
    return d.showOnWebsites !== false && !(d.blockedHosts || []).includes(location.hostname);
  };

  const sync = (s) => {
    queue = queue.then(async () => {
      try {
        if (allowed(s) && !handle) {
          const { mountDock } = await import(chrome.runtime.getURL('js/dock/mount.js?v=0.7.0'));
          handle = await mountDock();
        } else if (!allowed(s) && handle) {
          handle.unmount();
          handle = null;
        }
      } catch (err) {
        // La extensión se ha recargado o actualizado: este script quedó huérfano.
        if (!chrome.runtime?.id) return;
        console.warn('[MySpace] No se pudo cargar el Dock', err);
      }
    });
  };

  chrome.storage.local.get(KEY).then((r) => sync(r[KEY]));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) sync(changes[KEY].newValue);
  });
})();
