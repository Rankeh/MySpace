/**
 * Preferencias del usuario: valores por defecto + estado reactivo persistido.
 */
import { storage } from './storage.js?v=0.9.3';

export const SETTINGS_VERSION = 1;

export const DEFAULT_SETTINGS = Object.freeze({
  version: SETTINGS_VERSION,
  appearance: {
    theme: 'dark',            // 'auto' | 'light' | 'dark'
    accent: '#0a84ff',
    glass: 28,                // desenfoque en px
    wallpaper: { type: 'preset', value: 'aurora' }, // preset | url | upload
    dim: 18,                  // oscurecimiento del fondo (0-60 %)
    iconStyle: 'unified',     // 'unified' | 'mono' | 'original'
  },
  general: {
    name: '',
    clock24h: true,
    showSeconds: false,
    newTab: true,             // abrir enlaces en pestaña nueva
  },
  dock: {
    style: 'sidebar',         // 'sidebar' (barra fija en el lateral) | 'floating' (aparece al acercar el cursor)
    alwaysVisible: false,     // solo estilo flotante
    pushContent: true,        // barra lateral en webs: apartar el contenido en vez de taparlo
    magnification: 60,        // % de ampliación máxima
    revealDelay: 350,         // ms con el cursor en el borde antes de aparecer
    showOnWebsites: true,     // solo extensión
    blockedHosts: [],
    notify: false,            // notificación del sistema al recibir mensajes (extensión)
  },
  cards: {
    dam: {
      title: 'DAM',
      subtitle: 'Desarrollo de Aplicaciones Multiplataforma',
      links: [
        { label: 'Entornos de Desarrollo', hint: 'Aula virtual', url: '' },
        { label: 'Lenguaje de Marcas', hint: 'Aula virtual', url: '' },
      ],
    },
    tcg: {
      title: 'Pokémon TCG',
      subtitle: 'Mercado y competitivo',
      links: [
        { label: 'Cardmarket', hint: 'Compra y venta de cartas', url: 'https://www.cardmarket.com/es/Pokemon' },
        { label: 'Limitless', hint: 'Torneos y mazos', url: 'https://limitlesstcg.com/' },
      ],
    },
    tools: {
      title: 'Herramientas',
      subtitle: 'IA y desarrollo',
      links: [
        { label: 'Claude', hint: 'claude.ai', url: 'https://claude.ai/' },
        { label: 'ChatGPT', hint: 'chatgpt.com', url: 'https://chatgpt.com/' },
        { label: 'GitHub', hint: 'github.com', url: 'https://github.com/' },
      ],
    },
  },
  youtube: {
    queue: [],
    index: 0,
    volume: 70,
    resume: {},               // videoId -> segundos
  },
});

const KEY = 'settings';
const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Fusión profunda: conserva claves nuevas de los valores por defecto tras actualizar la app. */
export function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? clone(base) : clone(over);
  const out = clone(base);
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : clone(v);
  }
  return out;
}

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

class SettingsStore {
  #state = clone(DEFAULT_SETTINGS);
  #subs = new Set();
  #ready;
  #saveTimer = null;

  constructor() {
    this.#ready = storage.get(KEY).then((saved) => {
      if (saved) this.#state = deepMerge(DEFAULT_SETTINGS, saved);
      storage.subscribe(KEY, (v) => {
        this.#state = deepMerge(DEFAULT_SETTINGS, v || {});
        this.#notify();
      });
      return this.#state;
    });
  }

  ready() { return this.#ready; }
  get state() { return this.#state; }
  get(path) { return getPath(this.#state, path); }

  /** Cambia una ruta ("dock.magnification") y persiste con debounce. */
  set(path, value, { immediate = false } = {}) {
    setPath(this.#state, path, value);
    this.#notify();
    clearTimeout(this.#saveTimer);
    const save = () => storage.set(KEY, this.#state).catch(() => {});
    if (immediate) save();
    else this.#saveTimer = setTimeout(save, 250);
  }

  replace(next) {
    this.#state = deepMerge(DEFAULT_SETTINGS, next || {});
    this.#notify();
    return storage.set(KEY, this.#state);
  }

  reset() { return this.replace({}); }

  subscribe(cb) {
    this.#subs.add(cb);
    return () => this.#subs.delete(cb);
  }

  #notify() {
    this.#subs.forEach((cb) => cb(this.#state));
  }
}

export const settings = new SettingsStore();
