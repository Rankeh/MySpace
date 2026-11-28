/**
 * MySpace Desktop (Fase 3) · proceso principal de Electron.
 *
 * - Dock global en el borde izquierdo de la pantalla, por encima de todas las ventanas.
 *   Ventana transparente que deja pasar el ratón salvo sobre el propio Dock.
 * - Cada app (WhatsApp, Spotify…) en su propia ventana flotante sin marco: barra de título
 *   propia de MySpace (cerrar, minimizar, ampliar, fijar encima) y el sitio oficial debajo.
 *   Sesión persistente por app; enlaces externos al navegador predeterminado.
 * - Mensajes pendientes leídos del título de cada app (mismo criterio que la extensión).
 * - Icono en la bandeja, atajo global Alt+Shift+D e inicio con Windows.
 *
 * Reutiliza sin cambios el código de la web y la extensión (css/, js/), servido mediante el
 * protocolo propio myspace:// para que los módulos ES funcionen igual que en el navegador.
 */
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const {
  app, BrowserWindow, WebContentsView, Menu, Tray, globalShortcut, ipcMain, nativeImage,
  net, protocol, screen, session, shell,
} = require('electron');

/* ---------------- configuración ---------------- */

const WEB_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..');
const ORIGIN = 'myspace://app';
const DOCK_WIDTH = 560;        // franja transparente (Dock + menús + diálogos)
let revealDelay = 350;          // ms en el borde antes de aparecer (Configuración → Dock)
const EDGE_SLACK = 28;          // tolerancia mientras se espera
const DOCK_ZONE = 150;         // a partir de aquí se considera que el cursor se aleja
const TITLEBAR = 38;           // alto de la barra de título propia
const ICON = path.join(WEB_ROOT, 'assets', 'icons', 'icon-128.png');
const SYNC_PORT = 47821;                     // igual que js/core/sync.js
const EXTENSION_ORIGIN = 'chrome-extension://ccknepahnbcfgagomjoiegemhgcaomdi'; // ID fijo de la extensión (clave en manifest.json)
const SECTIONS = ['appearance', 'general', 'dock', 'cards', 'youtube', 'apps', 'wallpaper'];

// Identificarse como Chromium estándar (Electron es Chromium): sin el sufijo "Electron/x".
app.userAgentFallback = app.userAgentFallback
  .replace(/\sElectron\/\S+/, '')
  .replace(new RegExp(`\\s${app.getName()}\\/\\S+`, 'i'), '');

protocol.registerSchemesAsPrivileged([
  { scheme: 'myspace', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (process.platform === 'win32') app.setAppUserModelId('com.rankeh.myspace');
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------------- preferencias propias del escritorio ---------------- */

const STORE_FILE = path.join(app.getPath('userData'), 'myspace-desktop.json');
const store = (() => {
  try { return { bounds: {}, pinned: {}, ...JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) }; } catch { return { bounds: {}, pinned: {} }; }
})();
let saveTimer = null;
function saveStore() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.promises.writeFile(STORE_FILE, JSON.stringify(store, null, 2)).catch(() => {}), 300);
}

/* ---------------- estado ---------------- */

let dockWin = null;
let homeWin = null;
let tray = null;
const appWindows = new Map(); // appId -> { win, view, app }
const badges = {};
let dockShown = false;

/** Igual que unreadFromTitle() de js/dock/apps.js: "(3) WhatsApp" -> 3, "• Discord" -> -1. */
function unreadFromTitle(title = '') {
  const m = title.match(/\((\d{1,4})\+?\)/);
  if (m) return parseInt(m[1], 10);
  if (/^\s*[•●]/.test(title)) return -1;
  return 0;
}

function publishRuntime() {
  const running = {};
  for (const id of appWindows.keys()) running[id] = true;
  const runtime = { running, badges: { ...badges } };
  for (const w of [dockWin, homeWin]) if (w && !w.isDestroyed()) w.webContents.send('runtime', runtime);
  const total = Object.values(badges).reduce((s, n) => s + Math.max(0, n), 0);
  tray?.setToolTip(total ? `MySpace · ${total} pendientes` : 'MySpace');
}

/* ---------------- Dock global ---------------- */

function createDock() {
  const wa = screen.getPrimaryDisplay().workArea;
  dockWin = new BrowserWindow({
    x: wa.x, y: wa.y, width: DOCK_WIDTH, height: wa.height,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, show: false, title: 'MySpace Dock',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  dockWin.setAlwaysOnTop(true, 'floating');
  dockWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  dockWin.setIgnoreMouseEvents(true, { forward: true });
  dockWin.loadURL(`${ORIGIN}/desktop/renderer/dock.html`);
  dockWin.once('ready-to-show', () => dockWin.showInactive());

  // Reposiciona si cambia la resolución o la barra de tareas.
  screen.on('display-metrics-changed', () => {
    const a = screen.getPrimaryDisplay().workArea;
    dockWin?.setBounds({ x: a.x, y: a.y, width: DOCK_WIDTH, height: a.height });
  });

  // Aparición por proximidad al borde izquierdo (el Dock no recibe el ratón fuera de su ventana).
  let awaySince = 0;
  let atEdge = false;
  let edgeSince = 0;
  setInterval(() => {
    if (!dockWin || dockWin.isDestroyed()) return;
    const p = screen.getCursorScreenPoint();
    const a = screen.getPrimaryDisplay().workArea;
    const inY = p.y >= a.y && p.y <= a.y + a.height;
    if (inY && p.x <= a.x + 1) {
      awaySince = 0;
      // Solo si el cursor se queda en el borde (al cruzar entre monitores o ventanas no aparece).
      edgeSince ||= Date.now();
      if (!atEdge && Date.now() - edgeSince >= revealDelay) {
        atEdge = true;
        dockShown = true;
        dockWin.webContents.send('dock', 'show');
      }
      return;
    }
    if (p.x > a.x + 1 + EDGE_SLACK || !inY) edgeSince = 0;
    atEdge = false;
    if (!dockShown) return;
    if (p.x > a.x + DOCK_ZONE || !inY) {
      awaySince ||= Date.now();
      if (Date.now() - awaySince > 380) {
        dockShown = false;
        awaySince = 0;
        dockWin.webContents.send('dock', 'hide'); // el Dock no se oculta si hay un menú o diálogo abierto
      }
    } else awaySince = 0;
  }, 50);
}

/* ---------------- ventanas flotantes de apps ---------------- */

function sessionFor(appId) {
  const ses = session.fromPartition(`persist:app-${appId}`);
  if (!ses.__myspace) {
    ses.__myspace = true;
    // Solo los permisos que una app de mensajería o música necesita.
    const allowed = new Set(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen']);
    ses.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
  }
  return ses;
}

/** Igual que windowProfile() de js/dock/apps.js: WhatsApp necesita ~800 px CSS para lista + chat. */
const WINDOW_PROFILES = { 'web.whatsapp.com': { w: 720, zoom: 0.8, minW: 660 } };
function profileFor(app) {
  let host = '';
  try { host = new URL(app.url).hostname; } catch {}
  return WINDOW_PROFILES[host] || { w: 0, zoom: 1, minW: 320 };
}

function defaultBounds(app, anchor) {
  const wa = screen.getPrimaryDisplay().workArea;
  const width = Math.min(Math.max(app.size?.w || 480, profileFor(app).w), wa.width - 40);
  const height = Math.min(app.size?.h || 760, wa.height - 40);
  return {
    width, height,
    x: anchor?.left ?? wa.x + 104,
    y: anchor?.top ?? wa.y + Math.round((wa.height - height) / 2),
  };
}

function openApp(app, mode = app.mode, anchor) {
  if (mode === 'tab') { shell.openExternal(app.url); return { ok: true }; }

  const existing = appWindows.get(app.id);
  if (existing) {
    const { win } = existing;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return { ok: true, reused: true };
  }

  const profile = profileFor(app);
  const bounds = { ...(store.bounds[app.id] || defaultBounds(app, anchor)) };
  bounds.width = Math.max(bounds.width, profile.minW); // tamaños guardados de versiones anteriores
  const pinned = !!store.pinned[app.id];
  const win = new BrowserWindow({
    ...bounds,
    minWidth: profile.minW, minHeight: 260,
    frame: false, show: false, title: app.name, icon: ICON,
    backgroundColor: '#1c1c22', alwaysOnTop: pinned,
    webPreferences: { preload: path.join(__dirname, 'frame-preload.js'), contextIsolation: true, sandbox: true },
  });
  if (pinned) win.setAlwaysOnTop(true, 'floating');

  const params = new URLSearchParams({ id: app.id, name: app.name, url: app.url });
  win.loadURL(`${ORIGIN}/desktop/renderer/titlebar.html?${params}`);

  const view = new WebContentsView({
    webPreferences: { session: sessionFor(app.id), contextIsolation: true, sandbox: true },
  });
  view.setBackgroundColor('#ffffff');
  win.contentView.addChildView(view);
  const layout = () => {
    const [w, h] = win.getContentSize();
    view.setBounds({ x: 0, y: TITLEBAR, width: w, height: Math.max(0, h - TITLEBAR) });
  };
  layout();
  win.on('resize', layout);
  win.on('maximize', layout);
  win.on('unmaximize', layout);

  const wc = view.webContents;
  if (profile.zoom !== 1) wc.on('did-finish-load', () => wc.setZoomFactor(profile.zoom));
  wc.loadURL(app.url);
  // Enlaces a otros sitios: navegador predeterminado (nunca ventanas sin control dentro de la app).
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('page-title-updated', (_e, title) => {
    badges[app.id] = unreadFromTitle(title);
    publishRuntime();
    if (!win.isDestroyed()) win.webContents.send('frame:title', title);
  });

  const sendState = () => {
    if (win.isDestroyed()) return;
    win.webContents.send('frame:state', {
      pinned: win.isAlwaysOnTop(), maximized: win.isMaximized(), focused: win.isFocused(),
    });
  };
  for (const ev of ['focus', 'blur', 'maximize', 'unmaximize']) win.on(ev, sendState);
  win.webContents.on('did-finish-load', sendState);

  const remember = () => {
    if (win.isDestroyed() || win.isMaximized() || win.isMinimized()) return;
    store.bounds[app.id] = win.getBounds();
    saveStore();
  };
  win.on('moved', remember);
  win.on('resized', remember);

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    appWindows.delete(app.id);
    delete badges[app.id];
    publishRuntime();
  });

  appWindows.set(app.id, { win, view, app });
  publishRuntime();
  return { ok: true };
}

function windowAction(appId, action) {
  const entry = appWindows.get(appId);
  if (!entry) return { ok: false };
  const { win } = entry;
  if (action === 'close') win.close();
  if (action === 'minimize') win.minimize();
  if (action === 'focus') { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  return { ok: true };
}

/* ---------------- página de inicio ---------------- */

function openHome() {
  if (homeWin && !homeWin.isDestroyed()) { homeWin.show(); homeWin.focus(); return; }
  const wa = screen.getPrimaryDisplay().workArea;
  homeWin = new BrowserWindow({
    width: Math.min(1600, wa.width), height: Math.min(960, wa.height), center: true,
    title: 'MySpace', icon: ICON, backgroundColor: '#0b0d18', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  homeWin.loadURL(`${ORIGIN}/index.html`);
  homeWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Los enlaces de las tarjetas que no abren pestaña nueva también van al navegador.
  homeWin.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN)) { e.preventDefault(); shell.openExternal(url); }
  });
  homeWin.webContents.once('did-finish-load', publishRuntime);
}

/* ---------------- bandeja y atajos ---------------- */

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  const build = () => Menu.buildFromTemplate([
    { label: 'Abrir MySpace', click: openHome },
    { label: 'Mostrar u ocultar el Dock  (Alt+Shift+D)', click: toggleDock },
    { type: 'separator' },
    {
      label: 'Iniciar con Windows', type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
    },
    { type: 'separator' },
    { label: 'Salir', role: 'quit' },
  ]);
  tray.setContextMenu(build());
  tray.setToolTip('MySpace');
  tray.on('click', openHome);
}

function toggleDock() {
  if (!dockWin) return;
  dockShown = !dockShown;
  if (dockShown) {
    dockWin.setIgnoreMouseEvents(false);
    dockWin.focus();
  }
  dockWin.webContents.send('dock', 'toggle');
}

/* ---------------- IPC ---------------- */

ipcMain.handle('myspace:msg', (_e, msg) => {
  switch (msg?.type) {
    case 'myspace:open': return openApp(msg.app, msg.mode, msg.anchor);
    case 'myspace:window': return windowAction(msg.appId, msg.action);
    case 'myspace:dock-delay': revealDelay = Math.max(0, Math.min(2000, Number(msg.ms) || 0)); return { ok: true };
    default: return { ok: false };
  }
});

ipcMain.on('dock:ignore', (_e, ignore) => {
  if (!dockWin || dockWin.isDestroyed()) return;
  if (ignore) dockWin.setIgnoreMouseEvents(true, { forward: true });
  else dockWin.setIgnoreMouseEvents(false);
});

ipcMain.on('frame:action', (e, action) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const entry = [...appWindows.values()].find((x) => x.win === win);
  if (!win || !entry) return;
  switch (action) {
    case 'close': win.close(); break;
    case 'minimize': win.minimize(); break;
    case 'maximize': win.isMaximized() ? win.unmaximize() : win.maximize(); break;
    case 'pin': {
      const next = !win.isAlwaysOnTop();
      win.setAlwaysOnTop(next, 'floating');
      store.pinned[entry.app.id] = next;
      saveStore();
      win.webContents.send('frame:state', { pinned: next, maximized: win.isMaximized(), focused: win.isFocused() });
      break;
    }
    case 'reload': entry.view.webContents.reload(); break;
    case 'browser': shell.openExternal(entry.view.webContents.getURL() || entry.app.url); break;
    default: break;
  }
});

/* ---------------- sincronización ---------------- */
/*
 * Este proceso es el centro de sincronización del PC: guarda la versión más reciente de cada
 * sección y la reparte a sus ventanas (Dock e inicio) y a la extensión de Chrome, que se conecta
 * por 127.0.0.1. Solo se aceptan peticiones de la extensión de MySpace (cabecera Origin).
 */
const SYNC_FILE = path.join(app.getPath('userData'), 'myspace-sync.json');
let hub = (() => { try { return JSON.parse(fs.readFileSync(SYNC_FILE, 'utf8')); } catch { return {}; } })();
let lastExtensionContact = 0;
let syncSaveTimer = null;

function syncStatus() {
  return { desktop: true, extension: Date.now() - lastExtensionContact < 90_000, last: Date.now() };
}

/** Fusiona un documento en el centro (por sección, gana la fecha más reciente). */
function mergeIntoHub(doc, fromWebContents) {
  if (!doc || typeof doc !== 'object') return false;
  let changed = false;
  for (const sec of SECTIONS) {
    const r = doc[sec];
    if (!r || typeof r.t !== 'number') continue;
    if (!hub[sec] || r.t > hub[sec].t) { hub[sec] = { t: r.t, v: r.v ?? null }; changed = true; }
  }
  if (changed) {
    clearTimeout(syncSaveTimer);
    syncSaveTimer = setTimeout(() => fs.promises.writeFile(SYNC_FILE, JSON.stringify(hub)).catch(() => {}), 300);
    for (const w of [dockWin, homeWin]) {
      if (w && !w.isDestroyed() && w.webContents !== fromWebContents) w.webContents.send('sync', { doc: hub, status: syncStatus() });
    }
  }
  return changed;
}

ipcMain.handle('sync:push', (e, doc) => {
  mergeIntoHub(doc, e.sender);
  return { doc: hub, status: syncStatus() };
});

function startSyncServer() {
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin || '';
    if (origin !== EXTENSION_ORIGIN) { res.writeHead(403).end(); return; }
    const cors = {
      'Access-Control-Allow-Origin': EXTENSION_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
    if (req.method !== 'POST' || req.url !== '/sync') { res.writeHead(404, cors).end(); return; }
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 20 * 1024 * 1024) req.destroy(); // límite: 20 MB (fondo de pantalla incluido)
      else chunks.push(c);
    });
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        lastExtensionContact = Date.now();
        mergeIntoHub(body.doc, null);
        res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ doc: hub }));
      } catch {
        res.writeHead(400, cors).end();
      }
    });
  });
  server.on('error', (err) => console.warn('[MySpace] Sincronización local no disponible:', err.code));
  server.listen(SYNC_PORT, '127.0.0.1');
}

/* ---------------- arranque ---------------- */

app.whenReady().then(() => {
  protocol.handle('myspace', (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(WEB_ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(WEB_ROOT)) return new Response('Prohibido', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  startSyncServer();
  createDock();
  createTray();
  if (!process.argv.includes('--hidden')) openHome();

  globalShortcut.register('Alt+Shift+D', toggleDock);
});

app.on('second-instance', openHome);
app.on('window-all-closed', (e) => e.preventDefault?.()); // sigue en la bandeja
app.on('will-quit', () => globalShortcut.unregisterAll());

// Acceso para pruebas automatizadas (no se usa en la app).
module.exports = { openApp, windowAction, toggleDock, openHome, getDock: () => dockWin, getApps: () => appWindows };
