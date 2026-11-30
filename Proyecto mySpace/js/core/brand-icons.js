/**
 * Iconos temáticos de MySpace.
 *
 * Un único lenguaje visual para todas las webs y apps (tarjetas, Dock, ventanas, sugerencias):
 * azulejo redondeado con degradado suave + glifo de trazo fino, como los iconos del sistema.
 * Los glifos son dibujos propios y genéricos (no reproducen logotipos de marca).
 *
 * Estilos (Configuración → Apariencia → Iconos):
 *  - 'unified':  degradado con el tono de cada servicio y glifo blanco.
 *  - 'mono':     cristal neutro y glifo del color del texto (se integra con cualquier fondo).
 *  - 'original': favicon real del sitio / icono de color de la app.
 */
import { h } from './dom.js?v=0.9.1';

const g = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** Catálogo: clave -> { hue, sat, glyph, hosts?, words? } */
export const THEMED = {
  whatsapp: { hue: 142, glyph: g('<path d="M20 11.6a8 8 0 0 1-11.7 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.6Z"/><path d="M9.2 8.8c.3-.5.8-.5 1-.1l.7 1.3c.2.3.1.6-.1.8l-.4.4a5 5 0 0 0 2.4 2.4l.4-.4c.2-.2.5-.3.8-.1l1.3.7c.4.2.4.7-.1 1-1 .8-2.4.6-3.9-.4a7.6 7.6 0 0 1-2.4-2.4c-1-1.5-1.2-2.9-.4-3.9Z" fill="currentColor" stroke="none"/>'), hosts: ['whatsapp.com'] },
  spotify: { hue: 150, sat: 55, light: [34, 20], glyph: g('<circle cx="12" cy="12" r="9"/><path d="M7.5 9.6c3-.9 6.4-.6 9 .9M8.2 12.6c2.5-.7 5.2-.4 7.4.8M8.9 15.4c2-.5 4-.3 5.7.6"/>'), hosts: ['spotify.com'] },
  discord: { hue: 235, glyph: g('<path d="M8.5 5.5c2.3-.6 4.7-.6 7 0 1.7 2.4 2.6 5.1 2.5 8.2-1.4 1.2-3 2-4.6 2.4l-.8-1.5M11.4 14.6l-.8 1.5C9 15.7 7.4 14.9 6 13.7c-.1-3.1.8-5.8 2.5-8.2"/><circle cx="9.6" cy="11.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.4" cy="11.2" r="1.1" fill="currentColor" stroke="none"/>'), hosts: ['discord.com', 'discord.gg'] },
  gmail: { hue: 4, glyph: g('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6.2L20.5 7"/>'), hosts: ['mail.google.com', 'gmail.com'] },
  claude: { hue: 18, glyph: g('<path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18"/>'), hosts: ['claude.ai', 'anthropic.com'] },
  chatgpt: { hue: 168, sat: 40, light: [38, 22], glyph: g('<path d="M12 3.2 19.6 7.6v8.8L12 20.8l-7.6-4.4V7.6Z"/><circle cx="12" cy="12" r="3.2"/>'), hosts: ['chatgpt.com', 'openai.com', 'chat.openai.com'] },
  github: { hue: 225, sat: 14, light: [36, 20], glyph: g('<circle cx="6.5" cy="5.5" r="2"/><circle cx="6.5" cy="18.5" r="2"/><circle cx="17.5" cy="7.5" r="2"/><path d="M6.5 7.5v9M17.5 9.5a5.5 5.5 0 0 1-5.5 5.5H8.5"/>'), hosts: ['github.com'] },
  cardmarket: { hue: 212, glyph: g('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0Z"/><circle cx="8" cy="8" r="1.6"/>'), hosts: ['cardmarket.com'] },
  limitless: { hue: 352, glyph: g('<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6h2.5a2.5 2.5 0 0 1-2.6 3.4M12 13v4M8.5 20.5h7M10 17h4"/>'), hosts: ['limitlesstcg.com', 'play.limitlesstcg.com'] },
  pokemon: { hue: 48, glyph: g('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h5.4M15.1 12h5.4"/><circle cx="12" cy="12" r="2.6"/>'), hosts: ['pokemon.com', 'tcg.pokemon.com'], words: ['pokemon', 'pokémon'] },
  youtube: { hue: 0, glyph: g('<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="m10.2 9.3 4.6 2.7-4.6 2.7Z" fill="currentColor"/>'), hosts: ['youtube.com', 'youtu.be'] },
  ytmusic: { hue: 355, glyph: g('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="m11 10.4 2.6 1.6-2.6 1.6Z" fill="currentColor"/>'), hosts: ['music.youtube.com'] },
  telegram: { hue: 200, glyph: g('<path d="M20.5 4 3.5 10.8l5.8 2.1 2.2 6.1 3-3.9 4.8 3.4Z"/><path d="m9.3 12.9 11.2-8.9"/>'), hosts: ['telegram.org', 't.me'] },
  calendar: { hue: 217, glyph: g('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none"/>'), hosts: ['calendar.google.com', 'outlook.live.com/calendar'] },
  drive: { hue: 44, glyph: g('<path d="M8.6 4h6.8l6.1 10.5-3.4 5.5H5.9l-3.4-5.5Z"/><path d="M2.5 14.5h19M8.6 4l6.7 16M15.4 4 8.7 15"/>'), hosts: ['drive.google.com'] },
  docs: { hue: 215, glyph: g('<path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v4h4M9 12h6M9 15.5h6M9 9h2"/>'), hosts: ['docs.google.com'] },
  notion: { hue: 230, sat: 8, light: [40, 22], glyph: g('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M9 16V8l6 8V8"/>'), hosts: ['notion.so', 'notion.com'] },
  outlook: { hue: 206, glyph: g('<rect x="3" y="5" width="18" height="14" rx="2.5"/><ellipse cx="9" cy="12" rx="2.6" ry="3.2"/><path d="M14 9h4M14 12h4M14 15h3"/>'), hosts: ['outlook.live.com', 'outlook.office.com'] },
  slack: { hue: 300, sat: 45, glyph: g('<path d="M9.5 3.5 7.5 20.5M16.5 3.5l-2 17M4 8.5h16.5M3.5 15.5H20"/>'), hosts: ['slack.com'] },
  teams: { hue: 245, glyph: g('<circle cx="9.5" cy="8" r="3"/><path d="M3.5 19a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.2"/><path d="M16 13.2a4.6 4.6 0 0 1 4.5 4.3"/>'), hosts: ['teams.microsoft.com', 'teams.live.com'] },
  twitch: { hue: 266, glyph: g('<path d="M4.5 3.5h15v10.5l-4 4h-4l-3 3v-3h-4Z"/><path d="M11 7.5v4M15 7.5v4"/>'), hosts: ['twitch.tv'] },
  figma: { hue: 14, glyph: g('<path d="M12 3.5H9a2.75 2.75 0 0 0 0 5.5h3ZM12 9H9a2.75 2.75 0 0 0 0 5.5h3ZM12 14.5H9A2.75 2.75 0 1 0 12 17.25ZM12 3.5h3a2.75 2.75 0 0 1 0 5.5h-3Z"/><circle cx="15" cy="11.75" r="2.75"/>'), hosts: ['figma.com'] },
  instagram: { hue: 330, glyph: g('<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".9" fill="currentColor" stroke="none"/>'), hosts: ['instagram.com'] },
  x: { hue: 220, sat: 8, light: [30, 14], glyph: g('<path d="M5 4.5 19 19.5M19 4.5 5 19.5"/>'), hosts: ['x.com', 'twitter.com'] },
  netflix: { hue: 357, sat: 70, light: [42, 24], glyph: g('<path d="M8 20V4l8 16V4"/>'), hosts: ['netflix.com'] },
  amazon: { hue: 32, glyph: g('<path d="M4 7h16l-1.5 12.5a1.5 1.5 0 0 1-1.5 1.3H7a1.5 1.5 0 0 1-1.5-1.3Z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/>'), hosts: ['amazon.es', 'amazon.com'] },
  google: { hue: 217, glyph: g('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>'), hosts: ['google.com', 'google.es'] },
  // Temáticos por nombre (enlaces de estudio, aulas virtuales…)
  code: { hue: 205, glyph: g('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="m7.5 10 2.5 2-2.5 2M12 15h4.5"/>'), words: ['entornos', 'desarrollo', 'programación', 'programacion', 'java'] },
  database: { hue: 190, glyph: g('<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>'), words: ['base de datos', 'bases de datos', 'datos', 'sql', 'database'] },
  markup: { hue: 22, glyph: g('<path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5.5l-3 13"/>'), words: ['marcas', 'html', 'xml', 'css', 'lenguaje'] },
  // Moodle: "m" de trazo redondeado con birrete (dibujo propio, no el logotipo).
  moodle: { hue: 27, sat: 88, glyph: g('<path d="M3.5 20.5v-6a3 3 0 0 1 6 0v6M9.5 14.5a3 3 0 0 1 6 0v6"/><path d="m9.8 6.4 5.7-2.7 5.7 2.7-5.7 2.7Z" fill="currentColor" stroke-width="1.4"/><path d="M21.2 6.4v4"/>'), hosts: ['moodle'], words: ['moodle'] },
  school: { hue: 28, glyph: g('<path d="m2.5 9 9.5-4.5L21.5 9 12 13.5Z"/><path d="M6.5 11v4.5c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8V11M21.5 9v5.5"/>'), hosts: ['classroom.google.com', 'educa', 'aula'], words: ['aula', 'clase', 'curso', 'campus virtual'] },
};

const hostIndex = [];
for (const [key, v] of Object.entries(THEMED)) for (const host of v.hosts || []) hostIndex.push([host, key]);
// Las coincidencias más específicas primero (music.youtube.com antes que youtube.com).
hostIndex.sort((a, b) => b[0].length - a[0].length);

/** Busca el glifo temático que corresponde a una URL y/o nombre. */
export function themedKey(url = '', name = '') {
  let host = '';
  let full = '';
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, '');
    full = host + u.pathname;
  } catch { /* sin URL */ }
  let byHost = null;
  if (host) {
    for (const [needle, key] of hostIndex) {
      if (needle.includes('/') ? full.startsWith(needle) : (host === needle || host.endsWith('.' + needle) || (!needle.includes('.') && host.includes(needle)))) { byHost = key; break; }
    }
  }
  // Plataformas genéricas (aula virtual, Moodle…): el nombre del enlace es más descriptivo.
  if (byHost && byHost !== 'school' && byHost !== 'moodle') return byHost;
  const n = String(name).toLowerCase();
  const inMoodle = byHost === 'moodle' || /(^|\/)moodle(\/|$)/i.test(full); // p. ej. centro.es/moodle/
  for (const [key, v] of Object.entries(THEMED)) {
    if (v.words?.some((w) => n.includes(w))) return key === 'school' && inMoodle ? 'moodle' : key;
  }
  return inMoodle ? 'moodle' : byHost;
}

function hashHue(text) {
  let hash = 0;
  for (const ch of String(text)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

/**
 * Azulejo temático.
 * @param {{ url?: string, name?: string, label?: string }} item
 * @param {'unified'|'mono'} style
 */
export function renderThemedTile(item, style = 'unified', extraClass = '') {
  const name = item.name || item.label || '';
  const key = themedKey(item.url, name);
  const def = key ? THEMED[key] : null;
  const hue = def ? def.hue : hashHue(name || item.url);
  const sat = def?.sat ?? 68;
  const [l1, l2] = def?.light ?? [58, 42];

  const tile = h(`span.app-tile.is-themed.is-${style}${extraClass ? '.' + extraClass : ''}`);
  if (style === 'unified') {
    tile.style.setProperty('--tile-a', `hsl(${hue} ${sat}% ${l1}%)`);
    tile.style.setProperty('--tile-b', `hsl(${(hue + 12) % 360} ${sat}% ${l2}%)`);
  } else {
    tile.style.setProperty('--tile-tint', `hsl(${hue} ${Math.min(sat, 70)}% 60%)`);
  }
  if (def) {
    tile.innerHTML = def.glyph;
  } else {
    tile.append(h('span.tile-letter', {}, (name.trim()[0] || '?').toUpperCase()));
  }
  return tile;
}
