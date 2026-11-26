/**
 * Iconografía de interfaz (trazo fino, estilo SF Symbols) como SVG en línea.
 * Al ser SVG en el DOM no dependen de la CSP de la página anfitriona.
 */
const svg = (body, { fill = false, size = 20, sw = 1.8 } = {}) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" ` +
  (fill
    ? `fill="currentColor">`
    : `fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">`) +
  `${body}</svg>`;

export const ICONS = {
  gear: svg('<path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  pencil: svg('<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  arrow: svg('<path d="M7 17 17 7M8 7h9v9"/>'),
  chevron: svg('<path d="m9 6 6 6-6 6"/>'),
  pin: svg('<path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3Z"/>'),
  pinOff: svg('<path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3Z" opacity=".45"/><path d="m3 3 18 18"/>'),
  expand: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  external: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  play: svg('<path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z"/>', { fill: true }),
  pause: svg('<rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/>', { fill: true }),
  prev: svg('<path d="M6 5v14"/><path d="M19 5.8v12.4a.8.8 0 0 1-1.2.7L9 12.7a.8.8 0 0 1 0-1.4l8.8-6.2a.8.8 0 0 1 1.2.7Z" fill="currentColor"/>'),
  next: svg('<path d="M18 5v14"/><path d="M5 5.8v12.4a.8.8 0 0 0 1.2.7l8.8-6.2a.8.8 0 0 0 0-1.4L6.2 5.1A.8.8 0 0 0 5 5.8Z" fill="currentColor"/>'),
  volume: svg('<path d="M11 5 6 9H3v6h3l5 4Z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  muted: svg('<path d="M11 5 6 9H3v6h3l5 4Z" fill="currentColor"/><path d="m16 9 6 6M22 9l-6 6"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  grip: svg('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>', { sw: 2.2 }),
  cap: svg('<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6"/>'),
  cards: svg('<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/><circle cx="8.5" cy="13.5" r="2.5"/>'),
  sparkles: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  youtube: svg('<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3Z" fill="currentColor"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
  download: svg('<path d="M12 4v12M7 11l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
  reset: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  eyeOff: svg('<path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3 3.6M6.6 6.6C4.3 8.1 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.8-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>'),
  moon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>'),
  window: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/>'),
  tab: svg('<path d="M3 20V8a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9Z"/>'),
  panel: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><rect x="12" y="8" width="6" height="8" rx="1.5" fill="currentColor" stroke="none"/>'),
};

/**
 * Iconos de las aplicaciones iniciales del Dock.
 * Glifos estilizados propios (no reproducen los logotipos oficiales) sobre el color de cada marca.
 */
export const APP_GLYPHS = {
  whatsapp: {
    bg: 'linear-gradient(160deg,#5BE584 0%,#25D366 45%,#12A150 100%)',
    svg: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 9.5c-8 0-14.5 6.2-14.5 13.9 0 2.8.9 5.4 2.4 7.6L10 38l7.4-2.2c2 1 4.2 1.5 6.6 1.5 8 0 14.5-6.2 14.5-13.9S32 9.5 24 9.5Z" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M19.2 17.2c.4-.4 1.1-.4 1.4.1l1.5 2.4c.3.4.2 1-.2 1.4l-.9.8c.9 1.9 2.4 3.4 4.3 4.3l.8-.9c.4-.4 1-.5 1.4-.2l2.4 1.5c.5.3.5 1 .1 1.4l-1.1 1.1c-.8.8-2 1-3 .6a14.6 14.6 0 0 1-7.8-7.8c-.4-1-.2-2.2.6-3Z" fill="#fff"/></svg>`,
  },
  spotify: {
    bg: 'linear-gradient(160deg,#2a2a2a 0%,#121212 100%)',
    svg: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="15" fill="#1ED760"/><path d="M15.5 19.2c5.8-1.7 12.2-1.1 17.3 1.8M16.6 24.4c4.8-1.3 10-.8 14.2 1.6M17.8 29.2c3.8-1 7.7-.6 11 1.2" fill="none" stroke="#121212" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  },
  discord: {
    bg: 'linear-gradient(160deg,#7983F5 0%,#5865F2 50%,#4450D6 100%)',
    svg: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15.5 14.5c2.4-1.1 5-1.8 7.4-2l.7 1.3h.8l.7-1.3c2.4.2 5 .9 7.4 2 3.2 4.6 4.6 9.6 4.2 15.2-2.6 1.9-5.2 3.1-7.7 3.8l-1.6-2.6c1-.4 1.9-.9 2.8-1.4-3.3 1.6-7.2 2.2-10.4 1.1-1.2-.3-2.3-.7-3.4-1.1.9.5 1.8 1 2.8 1.4l-1.6 2.6c-2.5-.7-5.1-1.9-7.7-3.8-.4-5.6 1-10.6 4.2-15.2Z" fill="#fff"/><ellipse cx="19.4" cy="23.6" rx="2.4" ry="2.7" fill="#5865F2"/><ellipse cx="28.6" cy="23.6" rx="2.4" ry="2.7" fill="#5865F2"/></svg>`,
  },
  gmail: {
    bg: 'linear-gradient(160deg,#ffffff 0%,#eef1f5 100%)',
    svg: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 17v17.5c0 1 .8 1.5 1.5 1.5H16V22l-6-5Z" fill="#4285F4"/><path d="M38 17v17.5c0 1-.8 1.5-1.5 1.5H32V22l6-5Z" fill="#34A853"/><path d="M32 13.5V22l6-5v-2.4c0-1.9-2.1-3-3.6-1.9L32 13.5Z" fill="#FBBC04"/><path d="M16 22v-8.5l8 6 8-6V22l-8 6Z" fill="#EA4335"/><path d="M10 14.6V17l6 5v-8.5l-2.4-1.8c-1.5-1.1-3.6 0-3.6 1.9Z" fill="#C5221F"/></svg>`,
  },
};
