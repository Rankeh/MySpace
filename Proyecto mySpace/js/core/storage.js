/**
 * Capa de persistencia unificada.
 *
 * - Extensión / content script: chrome.storage.local (compartido entre todas las pestañas).
 * - Web: localStorage + evento `storage` (sincroniza otras pestañas del mismo origen).
 * - Desktop (Fase 3): el preload de Electron podrá exponer el mismo contrato.
 *
 * Contrato: get(key, fallback) · set(key, value) · remove(key) · subscribe(key, cb) -> unsubscribe
 */
import { env } from './env.js?v=0.9.4';

const PREFIX = 'myspace.';
const listeners = new Map(); // key -> Set<cb>

function emit(key, value) {
  listeners.get(key)?.forEach((cb) => {
    try { cb(value); } catch (err) { console.error('[MySpace] storage listener', err); }
  });
}

const chromeBackend = {
  async get(key) {
    const k = PREFIX + key;
    const res = await chrome.storage.local.get(k);
    return res[k];
  },
  async set(key, value) {
    await chrome.storage.local.set({ [PREFIX + key]: value });
  },
  async remove(key) {
    await chrome.storage.local.remove(PREFIX + key);
  },
  init() {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      for (const [k, { newValue }] of Object.entries(changes)) {
        if (k.startsWith(PREFIX)) emit(k.slice(PREFIX.length), newValue);
      }
    });
  },
};

const webBackend = {
  async get(key) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  },
  async set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (err) {
      console.warn('[MySpace] No se pudo guardar', key, err);
      throw err;
    }
    emit(key, value); // misma pestaña (el evento `storage` solo llega a las demás)
  },
  async remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch { /* sin almacenamiento */ }
    emit(key, undefined);
  },
  init() {
    addEventListener('storage', (e) => {
      if (!e.key?.startsWith(PREFIX)) return;
      let value;
      try { value = e.newValue == null ? undefined : JSON.parse(e.newValue); } catch { value = undefined; }
      emit(e.key.slice(PREFIX.length), value);
    });
  },
};

const backend = env.hasChrome ? chromeBackend : webBackend;
backend.init();

export const storage = {
  async get(key, fallback) {
    const v = await backend.get(key);
    return v === undefined ? fallback : v;
  },
  set: (key, value) => backend.set(key, value),
  remove: (key) => backend.remove(key),
  subscribe(key, cb) {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(cb);
    return () => listeners.get(key)?.delete(cb);
  },
};
