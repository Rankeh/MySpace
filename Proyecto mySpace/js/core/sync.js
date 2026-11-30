/**
 * Sincronización de MySpace entre la web, la extensión y la app de Windows.
 *
 * Modelo: el estado se divide en secciones y cada una lleva la fecha de su último cambio.
 * Al intercambiar documentos se queda, por sección, la versión más reciente
 * ("gana el último cambio"). No hay servidor externo:
 *
 *   Web (GitHub Pages) ⇄ Extensión (puente del script de contenido)
 *   Extensión ⇄ MySpace para Windows (conexión local 127.0.0.1, solo nuestra extensión)
 *
 * Documento: { [sección]: { t: marca de tiempo, v: valor } }
 */
import { storage } from './storage.js?v=0.9.1';
import { DEFAULT_SETTINGS } from './settings.js?v=0.9.1';
import { DEFAULT_APPS } from '../dock/apps.js?v=0.9.1';

export const SYNC_PORT = 47821;
export const STATUS_KEY = 'sync.status';
const META_KEY = 'sync.meta';
const SETTINGS_SECTIONS = ['appearance', 'general', 'dock', 'cards', 'youtube'];
export const SECTIONS = [...SETTINGS_SECTIONS, 'apps', 'wallpaper'];
const WATCHED = ['settings', 'dock.apps', 'wallpaper.upload'];

const json = (v) => JSON.stringify(v ?? null);
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

/** La posición de reproducción de YouTube es propia de cada dispositivo: no se sincroniza. */
function strip(sec, v) {
  if (sec === 'youtube' && v && typeof v === 'object') {
    const { resume, ...rest } = v;
    return rest;
  }
  return v;
}

async function readValues() {
  const s = (await storage.get('settings')) || {};
  const out = {};
  for (const sec of SETTINGS_SECTIONS) out[sec] = strip(sec, s[sec]);
  out.apps = await storage.get('dock.apps');
  out.wallpaper = await storage.get('wallpaper.upload');
  return out;
}

function isDefault(sec, v) {
  if (v === undefined || v === null) return true;
  if (sec === 'apps') return json(v) === json(DEFAULT_APPS);
  if (sec === 'wallpaper') return !v;
  return json(v) === json(strip(sec, DEFAULT_SETTINGS[sec]));
}

let meta = null;

async function loadMeta(values) {
  // Siempre desde el almacenamiento: otros contextos (pestañas, service worker) también la cambian.
  meta = await storage.get(META_KEY, null);
  if (!meta) {
    // Primera vez: lo personalizado (t = 1) gana a los valores de fábrica (t = 0).
    const vals = values || (await readValues());
    meta = {};
    for (const sec of SECTIONS) meta[sec] = isDefault(sec, vals[sec]) ? 0 : 1;
    await storage.set(META_KEY, meta);
  }
  return meta;
}

/** Documento de sincronización con el estado local actual. */
export async function getDoc() {
  const values = await readValues();
  const m = await loadMeta(values);
  const doc = {};
  for (const sec of SECTIONS) doc[sec] = { t: m[sec] || 0, v: values[sec] ?? null };
  return doc;
}

/* ---------------- seguimiento de cambios locales ---------------- */

let snapshot = null; // sección -> JSON del valor conocido
let snapT = {};      // sección -> marca de tiempo cuando se tomó la instantánea
let onLocalChange = null;
let tracking = null;

/** Aplica las secciones remotas más recientes. Devuelve true si cambió algo. */
export async function applyDoc(remote) {
  if (!remote || typeof remote !== 'object') return false;
  const values = await readValues();
  const m = await loadMeta(values);
  const newer = SECTIONS.filter((sec) => {
    const r = remote[sec];
    return r && typeof r.t === 'number' && r.t > (m[sec] || 0) && json(strip(sec, r.v)) !== json(values[sec]);
  });
  // Misma información con fecha más nueva: solo se actualiza la fecha.
  const dateOnly = SECTIONS.filter((sec) => {
    const r = remote[sec];
    return r && typeof r.t === 'number' && r.t > (m[sec] || 0) && !newer.includes(sec);
  });
  if (!newer.length && !dateOnly.length) return false;

  const remember = (sec, value) => {
    if (snapshot) { snapshot[sec] = json(value); snapT[sec] = remote[sec].t; }
  };

  // Orden: imagen de fondo → apps → preferencias (el fondo se pinta al cambiar las preferencias).
  if (newer.includes('wallpaper')) {
    const v = remote.wallpaper.v;
    remember('wallpaper', v);
    if (v) await storage.set('wallpaper.upload', v); else await storage.remove('wallpaper.upload');
  }
  if (newer.includes('apps')) {
    const v = remote.apps.v;
    remember('apps', v);
    if (Array.isArray(v)) await storage.set('dock.apps', v); else await storage.remove('dock.apps');
  }
  const settingsSecs = newer.filter((s) => SETTINGS_SECTIONS.includes(s));
  if (settingsSecs.length) {
    const cur = (await storage.get('settings')) || clone(DEFAULT_SETTINGS);
    for (const sec of settingsSecs) {
      let v = clone(remote[sec].v);
      if (sec === 'youtube') v = { ...(v || {}), resume: cur.youtube?.resume || {} };
      cur[sec] = v;
      remember(sec, strip(sec, v));
    }
    await storage.set('settings', cur);
  }
  for (const sec of [...newer, ...dateOnly]) {
    m[sec] = remote[sec].t;
    if (snapshot && dateOnly.includes(sec)) snapT[sec] = remote[sec].t;
  }
  await storage.set(META_KEY, { ...m });
  return newer.length > 0;
}

/**
 * Empieza a vigilar los cambios locales. Cada sección modificada recibe una fecha nueva y se
 * llama a `onChange(doc)` para enviarla a los demás. Si el cambio lo trajo la sincronización
 * (otro contexto actualizó también la fecha), no se considera un cambio propio.
 */
export async function startTracking(onChange) {
  onLocalChange = onChange || onLocalChange;
  if (tracking) return tracking;
  tracking = (async () => {
    const values = await readValues();
    const m = await loadMeta(values);
    snapshot = {};
    for (const sec of SECTIONS) { snapshot[sec] = json(values[sec]); snapT[sec] = m[sec] || 0; }

    let timer = null;
    const check = async () => {
      const vals = await readValues();
      const changed = SECTIONS.filter((sec) => json(vals[sec]) !== snapshot[sec]);
      if (!changed.length) return;
      const stored = (await storage.get(META_KEY)) || {};
      const now = Date.now();
      let bumped = false;
      for (const sec of changed) {
        snapshot[sec] = json(vals[sec]);
        if ((stored[sec] || 0) !== (snapT[sec] || 0)) {
          snapT[sec] = stored[sec] || 0; // lo cambió otro contexto con su propia fecha
        } else {
          stored[sec] = now;
          snapT[sec] = now;
          bumped = true;
        }
      }
      meta = { ...meta, ...stored };
      if (bumped) {
        await storage.set(META_KEY, meta);
        onLocalChange?.(await getDoc());
      }
    };
    const schedule = () => { clearTimeout(timer); timer = setTimeout(check, 400); };
    WATCHED.forEach((k) => storage.subscribe(k, schedule));
    storage.subscribe(META_KEY, (v) => { if (v) meta = { ...v }; });
  })();
  return tracking;
}

/* ---------------- estado visible en Configuración ---------------- */

export async function setStatus(patch) {
  const cur = (await storage.get(STATUS_KEY)) || {};
  const next = { ...cur, ...patch };
  if (json(next) !== json(cur)) await storage.set(STATUS_KEY, next);
}
