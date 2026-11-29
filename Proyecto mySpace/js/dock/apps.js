/**
 * Modelo de aplicaciones del Dock. Módulo puro (sin DOM) para poder usarlo
 * también desde el service worker de la extensión.
 *
 * App = {
 *   id, name, url,
 *   mode: 'popup' | 'tab' | 'embed',   // ventana flotante · pestaña · panel integrado en la página
 *   icon: { type: 'builtin', key } | { type: 'favicon' } | { type: 'url', src },
 *   size: { w, h }                     // tamaño inicial de la ventana
 * }
 */
import { storage } from '../core/storage.js?v=0.9.0';

export const APP_MODES = {
  popup: { label: 'Ventana flotante', hint: 'Ventana compacta junto al Dock. Compatible con WhatsApp, Discord, Gmail…' },
  tab: { label: 'Pestaña', hint: 'Abre o recupera la pestaña de la app.' },
  embed: { label: 'Panel integrado', hint: 'Panel dentro de la página. Solo para sitios que permiten integrarse.' },
};

export const DEFAULT_APPS = Object.freeze([
  { id: 'whatsapp', name: 'WhatsApp', url: 'https://web.whatsapp.com/', mode: 'popup', icon: { type: 'builtin', key: 'whatsapp' }, size: { w: 720, h: 780 } },
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com/', mode: 'popup', icon: { type: 'builtin', key: 'spotify' }, size: { w: 860, h: 720 } },
  { id: 'discord', name: 'Discord', url: 'https://discord.com/app', mode: 'popup', icon: { type: 'builtin', key: 'discord' }, size: { w: 1040, h: 740 } },
  { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com/mail/u/0/#inbox', mode: 'popup', icon: { type: 'builtin', key: 'gmail' }, size: { w: 980, h: 740 } },
]);

/** Sugerencias rápidas en el diálogo "Añadir aplicación". */
export const APP_PRESETS = [
  { name: 'Telegram', url: 'https://web.telegram.org/a/', mode: 'popup', size: { w: 480, h: 760 } },
  { name: 'Google Calendar', url: 'https://calendar.google.com/', mode: 'popup', size: { w: 1000, h: 740 } },
  { name: 'Google Drive', url: 'https://drive.google.com/', mode: 'tab' },
  { name: 'Notion', url: 'https://www.notion.so/', mode: 'tab' },
  { name: 'Outlook', url: 'https://outlook.live.com/mail/', mode: 'popup', size: { w: 1000, h: 740 } },
  { name: 'Slack', url: 'https://app.slack.com/client', mode: 'popup', size: { w: 1040, h: 740 } },
  { name: 'Teams', url: 'https://teams.microsoft.com/', mode: 'popup', size: { w: 1040, h: 740 } },
  { name: 'YouTube Music', url: 'https://music.youtube.com/', mode: 'popup', size: { w: 900, h: 720 } },
  { name: 'Twitch', url: 'https://www.twitch.tv/', mode: 'tab' },
  { name: 'Figma', url: 'https://www.figma.com/files', mode: 'tab' },
];

const KEY = 'dock.apps';
const clone = (v) => JSON.parse(JSON.stringify(v));

export async function loadApps() {
  const saved = await storage.get(KEY);
  return Array.isArray(saved) ? saved : clone(DEFAULT_APPS);
}

export function saveApps(apps) {
  return storage.set(KEY, apps);
}

export function subscribeApps(cb) {
  return storage.subscribe(KEY, (v) => cb(Array.isArray(v) ? v : clone(DEFAULT_APPS)));
}

export function resetApps() {
  return storage.set(KEY, clone(DEFAULT_APPS));
}

/**
 * Ajustes de ventana para sitios que no caben en una ventana compacta.
 * WhatsApp Web necesita ~800 px CSS de ancho para mostrar la lista de chats y la
 * conversación a la vez; con zoom 0,8 eso cabe en una ventana de ~700 px.
 * (El zoom es solo de esa pestaña/ventana: no afecta a WhatsApp abierto en otras pestañas.)
 */
const WINDOW_PROFILES = [
  { host: 'web.whatsapp.com', size: { w: 720, h: 780 }, zoom: 0.8, minW: 660, webSize: { w: 900, h: 780 } },
];

/** { size, zoom, minW, webSize } para la app (también corrige apps guardadas con tamaños antiguos). */
export function windowProfile(app, mode = app.mode) {
  let host = '';
  try { host = new URL(app.url).hostname; } catch {}
  const p = WINDOW_PROFILES.find((x) => x.host === host);
  const base = app.size || defaultSize(mode);
  if (!p) return { size: base, zoom: 1, minW: 0, webSize: base };
  const size = { w: Math.max(base.w, p.size.w), h: base.h || p.size.h };
  return { size, zoom: p.zoom, minW: p.minW, webSize: { w: Math.max(base.w, p.webSize.w), h: size.h } };
}

export function defaultSize(mode) {
  return mode === 'embed' ? { w: 420, h: 600 } : { w: 960, h: 720 };
}

/** ¿Pertenece esta URL a la app? (para badges y para recuperar pestañas existentes). */
export function matchesApp(app, url) {
  try {
    const a = new URL(app.url).hostname.replace(/^www\./, '');
    const b = new URL(url).hostname.replace(/^www\./, '');
    return a === b || b.endsWith('.' + a);
  } catch {
    return false;
  }
}

/**
 * Lee mensajes pendientes del título de la pestaña: mecanismo público y autorizado
 * (el propio sitio publica el contador en su título). Ej.: "(3) WhatsApp", "Recibidos (12) - Gmail".
 * Devuelve un número, -1 si solo hay indicador sin cifra ("• Discord") o 0.
 */
export function unreadFromTitle(title = '') {
  const m = title.match(/\((\d{1,4})\+?\)/);
  if (m) return parseInt(m[1], 10);
  if (/^\s*[•●]/.test(title)) return -1;
  return 0;
}

/* Estado en tiempo de ejecución publicado por el service worker (extensión). */
export const RUNTIME_KEY = 'runtime';
export const EMPTY_RUNTIME = Object.freeze({ running: {}, badges: {} });
