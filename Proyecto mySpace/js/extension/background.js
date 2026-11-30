/**
 * MySpace · service worker (Fase 2, Manifest V3).
 *
 * Responsabilidades:
 *  1. Abrir las apps del Dock como ventanas popup compactas junto al Dock (una por app),
 *     recuperarlas si ya existen y recordar su posición y tamaño.
 *  2. Publicar el estado en tiempo de ejecución (apps abiertas y mensajes pendientes) en
 *     chrome.storage para que el Dock de TODAS las pestañas lo refleje.
 *  3. Leer los mensajes pendientes del título de las pestañas de cada app ("(3) WhatsApp").
 *     Es información que el propio sitio publica; no se inyecta código en WhatsApp Web ni se
 *     usan APIs no oficiales.
 */
import { DEFAULT_APPS, matchesApp, unreadFromTitle, windowProfile } from '../dock/apps.js?v=0.9.2';
import { getDoc, applyDoc, setStatus, SYNC_PORT } from '../core/sync.js?v=0.9.2';

const K = {
  apps: 'myspace.dock.apps',
  settings: 'myspace.settings',
  runtime: 'myspace.runtime',
  bounds: 'myspace.popupBounds',
  popups: 'popups', // chrome.storage.session: appId -> windowId
};

/* ---------------- utilidades ---------------- */

async function getApps() {
  const r = await chrome.storage.local.get(K.apps);
  return Array.isArray(r[K.apps]) ? r[K.apps] : DEFAULT_APPS;
}

async function getSettings() {
  return (await chrome.storage.local.get(K.settings))[K.settings] || {};
}

async function getPopups() {
  return (await chrome.storage.session.get(K.popups))[K.popups] || {};
}

async function setPopups(p) {
  await chrome.storage.session.set({ [K.popups]: p });
  scheduleRefresh();
}

async function windowExists(id) {
  try { return await chrome.windows.get(id); } catch { return null; }
}

/* ---------------- abrir aplicaciones ---------------- */

async function openApp(app, mode = app.mode, anchor) {
  if (mode === 'tab') return openTab(app);

  const popups = await getPopups();
  const existing = popups[app.id] && (await windowExists(popups[app.id]));
  if (existing) {
    // Ya abierta: se trae al frente sin recargar (la conversación se conserva).
    await chrome.windows.update(existing.id, existing.state === 'minimized'
      ? { state: 'normal', focused: true }
      : { focused: true });
    return { ok: true, reused: true };
  }

  const saved = ((await chrome.storage.local.get(K.bounds))[K.bounds] || {})[app.id];
  const { size, zoom, minW } = windowProfile(app, mode);
  const opts = {
    url: app.url,
    type: 'popup',
    focused: true,
    width: Math.max(saved?.width ?? size.w, minW),
    height: saved?.height ?? size.h,
  };
  const pos = saved || anchor;
  if (pos) { opts.left = Math.round(pos.left); opts.top = Math.round(pos.top); }

  let win;
  try {
    win = await chrome.windows.create(opts);
  } catch {
    delete opts.left; delete opts.top; // posición fuera de pantalla (cambio de monitor)
    win = await chrome.windows.create(opts);
  }
  await setPopups({ ...(await getPopups()), [app.id]: win.id });
  if (zoom !== 1) await zoomPopup(win, zoom);
  return { ok: true };
}

/**
 * Zoom solo para la pestaña de la ventana de la app (no cambia el sitio en otras pestañas).
 * Se aplica al terminar de cargar: al navegar desde la pestaña en blanco Chrome lo reinicia.
 */
async function zoomPopup(win, zoom) {
  const tabId = win.tabs?.[0]?.id ?? (await chrome.tabs.query({ windowId: win.id }))[0]?.id;
  if (tabId == null) return;
  try {
    await chrome.tabs.setZoomSettings(tabId, { mode: 'automatic', scope: 'per-tab' });
    if ((await chrome.tabs.getZoom(tabId)) !== zoom) await chrome.tabs.setZoom(tabId, zoom);
  } catch { /* pestaña cerrada o aún sin cargar */ }
}

async function zoomIfAppPopup(tab) {
  const popups = await getPopups();
  const appId = Object.keys(popups).find((k) => popups[k] === tab.windowId);
  if (!appId) return;
  const app = (await getApps()).find((a) => a.id === appId);
  const { zoom } = app ? windowProfile(app, 'popup') : { zoom: 1 };
  if (zoom !== 1) await zoomPopup({ tabs: [tab] }, zoom);
}

async function openTab(app) {
  const tabs = await chrome.tabs.query({ windowType: 'normal' });
  const tab = tabs.find((t) => t.url && matchesApp(app, t.url));
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: app.url });
  }
  return { ok: true };
}

async function windowAction(appId, action) {
  const popups = await getPopups();
  const id = popups[appId];
  if (!id || !(await windowExists(id))) {
    if (action === 'focus') {
      const app = (await getApps()).find((a) => a.id === appId);
      if (app) return openTab(app);
    }
    return { ok: false };
  }
  if (action === 'close') await chrome.windows.remove(id);
  if (action === 'minimize') await chrome.windows.update(id, { state: 'minimized' });
  if (action === 'focus') await chrome.windows.update(id, { state: 'normal', focused: true });
  return { ok: true };
}

/* ---------------- estado: abiertas + pendientes ---------------- */

let refreshTimer = null;
let lastBadges = {};

function scheduleRefresh(delay = 250) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, delay);
}

async function refresh() {
  const [apps, tabs, popups, settings] = await Promise.all([
    getApps(), chrome.tabs.query({}), getPopups(), getSettings(),
  ]);

  const running = {};
  const badges = {};
  for (const app of apps) {
    for (const t of tabs) {
      if (!t.url || !matchesApp(app, t.url)) continue;
      running[app.id] = true;
      const n = unreadFromTitle(t.title);
      if (n > 0) badges[app.id] = Math.max(0, badges[app.id] || 0) + n;
      else if (n < 0 && !badges[app.id]) badges[app.id] = -1;
    }
    if (popups[app.id]) running[app.id] = true;
  }

  const prev = (await chrome.storage.local.get(K.runtime))[K.runtime];
  const next = { running, badges };
  if (JSON.stringify(prev) !== JSON.stringify(next)) {
    await chrome.storage.local.set({ [K.runtime]: next });
  }

  const total = Object.values(badges).reduce((s, n) => s + Math.max(0, n), 0);
  chrome.action.setBadgeBackgroundColor({ color: '#ff3b30' });
  chrome.action.setBadgeText({ text: total ? (total > 99 ? '99+' : String(total)) : '' });

  if (settings.dock?.notify) {
    for (const app of apps) {
      const n = badges[app.id] || 0;
      if (n > 0 && n > (lastBadges[app.id] || 0)) notify(app, n);
    }
  }
  lastBadges = badges;
}

function notify(app, n) {
  chrome.notifications.create(`myspace:${app.id}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('assets/icons/icon-128.png'),
    title: app.name,
    message: n === 1 ? 'Tienes 1 mensaje sin leer' : `Tienes ${n} mensajes sin leer`,
    priority: 0,
  });
}

/* ---------------- sincronización con MySpace para Windows ---------------- */

const DESKTOP_URL = `http://127.0.0.1:${SYNC_PORT}/sync`;
let desktopOnline = null;
let syncing = null;

/** Intercambia el documento con la app de Windows (si está abierta en este PC). */
async function syncDesktop() {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const res = await fetch(DESKTOP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc: await getDoc() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { doc } = await res.json();
      await applyDoc(doc);
      desktopOnline = true;
    } catch {
      desktopOnline = false;
    }
    await setStatus({ extension: true, desktop: desktopOnline, last: Date.now() });
  })().finally(() => { syncing = null; });
  return syncing;
}

let syncTimer = null;
function scheduleSync(delay = 600) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncDesktop, delay);
}

chrome.alarms.create('myspace-sync', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'myspace-sync') syncDesktop(); });

/* ---------------- eventos ---------------- */

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg?.type?.startsWith('myspace:')) return false;
  const run = async () => {
    switch (msg.type) {
      case 'myspace:where': {
        const win = sender.tab && (await windowExists(sender.tab.windowId));
        return { popup: win?.type === 'popup' || win?.type === 'app' };
      }
      case 'myspace:open': return openApp(msg.app, msg.mode, msg.anchor);
      case 'myspace:window': return windowAction(msg.appId, msg.action);
      case 'myspace:sync': {
        // Documento de la versión web: se fusiona y se devuelve el resultado.
        if (await applyDoc(msg.doc)) scheduleSync(100);
        return { doc: await getDoc(), desktop: desktopOnline };
      }
      case 'myspace:sync-get': return { doc: await getDoc(), desktop: desktopOnline };
      case 'myspace:sync-now': await syncDesktop(); return { doc: await getDoc(), desktop: desktopOnline };
      default: return { ok: false };
    }
  };
  run().then(reply, (err) => reply({ ok: false, error: String(err) }));
  return true; // respuesta asíncrona
});

chrome.windows.onRemoved.addListener(async (windowId) => {
  const popups = await getPopups();
  const entry = Object.entries(popups).find(([, id]) => id === windowId);
  if (!entry) return scheduleRefresh();
  delete popups[entry[0]];
  await setPopups(popups);
});

chrome.windows.onBoundsChanged.addListener(async (win) => {
  const popups = await getPopups();
  const appId = Object.keys(popups).find((k) => popups[k] === win.id);
  if (!appId || win.state !== 'normal') return;
  const all = (await chrome.storage.local.get(K.bounds))[K.bounds] || {};
  all[appId] = { left: win.left, top: win.top, width: win.width, height: win.height };
  await chrome.storage.local.set({ [K.bounds]: all });
});

chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (change.status === 'complete') zoomIfAppPopup(tab);
  if ('title' in change || 'url' in change || change.status === 'complete') scheduleRefresh();
});
chrome.tabs.onRemoved.addListener(() => scheduleRefresh());
chrome.tabs.onCreated.addListener(() => scheduleRefresh());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[K.apps]) scheduleRefresh();
  if (changes['myspace.sync.meta']) scheduleSync(); // algo cambió en la extensión o llegó de la web
});

chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith('myspace:')) return;
  const app = (await getApps()).find((a) => a.id === id.slice(8));
  if (app) openApp(app);
  chrome.notifications.clear(id);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-dock') return;
  const msg = { type: 'myspace:toggle-dock' };
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id != null) chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
  chrome.runtime.sendMessage(msg).catch(() => {}); // página de inicio de la extensión
});

chrome.action.onClicked.addListener(() => chrome.tabs.create({}));

chrome.runtime.onStartup.addListener(async () => {
  await chrome.storage.session.remove(K.popups);
  scheduleRefresh(0);
});

chrome.runtime.onInstalled.addListener(() => { scheduleRefresh(0); scheduleSync(0); });
chrome.runtime.onStartup.addListener(() => scheduleSync(0));
