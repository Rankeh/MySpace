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
          const { mountDock } = await import(chrome.runtime.getURL('js/dock/mount.js?v=0.5.0'));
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
