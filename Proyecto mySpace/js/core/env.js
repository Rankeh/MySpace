/**
 * Detección del entorno de ejecución.
 *
 * El mismo código corre en tres contextos:
 *  - "web":       index.html servido como página normal (Fase 1).
 *  - "extension": páginas propias de la extensión (nueva pestaña).
 *  - "content":   script de contenido inyectado en webs de terceros (Dock persistente).
 * La Fase 3 (Electron) añadirá "desktop" a través de un preload que exponga `window.myspaceDesktop`.
 */
const hasChromeRuntime = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
const isExtensionOrigin = typeof location !== 'undefined' && location.protocol === 'chrome-extension:';

export const env = Object.freeze({
  kind: typeof window !== 'undefined' && window.myspaceDesktop
    ? 'desktop'
    : hasChromeRuntime
      ? (isExtensionOrigin ? 'extension' : 'content')
      : 'web',
  hasChrome: hasChromeRuntime,
  isExtensionPage: hasChromeRuntime && isExtensionOrigin,
  isContentScript: hasChromeRuntime && !isExtensionOrigin,
});

/** URL absoluta de un recurso empaquetado (funciona en web y en extensión). */
export function assetURL(path) {
  if (env.hasChrome) return chrome.runtime.getURL(path.replace(/^\//, ''));
  return new URL(path.replace(/^\//, ''), new URL('../../', import.meta.url)).href;
}

/**
 * Favicon de un sitio.
 * - Dentro de webs de terceros (content script) usa la API oficial `_favicon` de Chrome, que
 *   no depende de la CSP de la página.
 * - En la página de inicio usa el servicio de favicons de Google (mejor calidad aunque el sitio
 *   no esté en el historial).
 */
export function faviconURL(pageUrl, size = 64) {
  try {
    const u = new URL(pageUrl);
    if (env.isContentScript) {
      const f = new URL(chrome.runtime.getURL('/_favicon/'));
      f.searchParams.set('pageUrl', u.href);
      f.searchParams.set('size', String(size));
      return f.href;
    }
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=${size}`;
  } catch {
    return '';
  }
}

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
