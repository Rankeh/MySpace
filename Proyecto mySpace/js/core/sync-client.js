/**
 * Arranca la sincronización según el entorno (idempotente):
 *  - Web: vigila cambios y los intercambia con la extensión a través del puente.
 *  - Extensión (pestaña nueva y Dock en webs): vigila cambios; el service worker los
 *    reparte (a la web y a la app de Windows).
 *  - Escritorio: vigila cambios y los intercambia con el proceso principal de Electron.
 */
import { env } from './env.js?v=0.9.4';
import { getDoc, applyDoc, startTracking, setStatus } from './sync.js?v=0.9.4';

let started = false;

export function startSync() {
  if (started) return;
  started = true;
  if (env.kind === 'web') startWeb();
  else if (env.kind === 'desktop') startDesktop();
  else startTracking(null);
}

/** Forzar un intercambio completo ahora (botón "Sincronizar ahora"). */
export async function syncNow() {
  if (env.kind === 'web') return sendToExtension(await getDoc());
  if (env.kind === 'desktop') return pushDesktop(await getDoc());
  if (env.hasChrome) {
    const res = await chrome.runtime.sendMessage({ type: 'myspace:sync-now' }).catch(() => null);
    if (res?.doc) await applyDoc(res.doc);
  }
}

/* ---------------- web ⇄ extensión ---------------- */

const bridged = () => document.documentElement.dataset.myspaceExt === '1';

function sendToExtension(doc) {
  if (!bridged()) return;
  window.postMessage({ source: 'myspace-page', message: { type: 'myspace:sync', doc } }, location.origin);
}

function startWeb() {
  addEventListener('message', async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.source !== 'myspace-ext') return;
    if (e.data.type === 'ready') sendToExtension(await getDoc());
    if (e.data.type === 'sync') {
      await applyDoc(e.data.doc);
      await setStatus({ extension: true, desktop: e.data.desktop ?? null, last: Date.now() });
    }
  });
  startTracking(sendToExtension).then(async () => {
    if (bridged()) sendToExtension(await getDoc());
    // Sin extensión no hay con quién sincronizar: se indica en Configuración.
    setTimeout(() => { if (!bridged()) setStatus({ extension: false, desktop: null }); }, 3000);
  });
}

/* ---------------- escritorio ⇄ proceso principal ---------------- */

async function pushDesktop(doc) {
  const res = await window.myspaceDesktop.syncPush(doc);
  if (res?.doc) await applyDoc(res.doc);
  if (res?.status) await setStatus(res.status);
}

function startDesktop() {
  window.myspaceDesktop.onSync(async ({ doc, status }) => {
    await applyDoc(doc);
    if (status) await setStatus(status);
  });
  startTracking(pushDesktop).then(async () => pushDesktop(await getDoc()));
}
