/**
 * Fondo, tema, acento y cristal de la página de inicio.
 */
import { settings } from '../core/settings.js?v=0.8.1';
import { ICONS } from '../core/icons.js?v=0.8.1';
import { storage } from '../core/storage.js?v=0.8.1';

/** Fondos predefinidos: degradados propios, ligeros (sin imágenes) y nítidos a cualquier resolución. */
export const WALLPAPERS = {
  aurora: {
    name: 'Aurora',
    css: 'radial-gradient(60% 80% at 15% 20%, #5b3df5 0%, transparent 60%), radial-gradient(50% 70% at 85% 15%, #ff5ea8 0%, transparent 55%), radial-gradient(70% 90% at 70% 90%, #00b3ff 0%, transparent 60%), linear-gradient(160deg, #1a1442 0%, #0b0d24 100%)',
  },
  atardecer: {
    name: 'Atardecer',
    css: 'radial-gradient(70% 90% at 20% 100%, #ff7a3d 0%, transparent 60%), radial-gradient(60% 70% at 85% 30%, #c2367d 0%, transparent 60%), radial-gradient(50% 60% at 40% 10%, #4b2a8c 0%, transparent 60%), linear-gradient(170deg, #2a1033 0%, #120a1d 100%)',
  },
  oceano: {
    name: 'Océano',
    css: 'radial-gradient(60% 80% at 80% 80%, #00c6a7 0%, transparent 60%), radial-gradient(70% 80% at 10% 30%, #1e5bff 0%, transparent 60%), radial-gradient(40% 50% at 60% 20%, #5fd4ff 0%, transparent 60%), linear-gradient(160deg, #04183a 0%, #031024 100%)',
  },
  bosque: {
    name: 'Bosque',
    css: 'radial-gradient(60% 80% at 20% 80%, #2f9e6b 0%, transparent 60%), radial-gradient(60% 70% at 85% 25%, #c7d36f 0%, transparent 55%), radial-gradient(50% 60% at 50% 50%, #145a4a 0%, transparent 70%), linear-gradient(160deg, #0d2a22 0%, #07150f 100%)',
  },
  grafito: {
    name: 'Grafito',
    css: 'radial-gradient(70% 70% at 25% 20%, #4a4f5c 0%, transparent 60%), radial-gradient(60% 70% at 80% 80%, #2b2f3a 0%, transparent 60%), linear-gradient(160deg, #1c1e24 0%, #0d0e12 100%)',
  },
  amanecer: {
    name: 'Amanecer',
    light: true,
    css: 'radial-gradient(60% 80% at 15% 15%, #ffd6a5 0%, transparent 60%), radial-gradient(60% 70% at 85% 25%, #bdb2ff 0%, transparent 60%), radial-gradient(70% 80% at 60% 95%, #a0e7e5 0%, transparent 60%), linear-gradient(160deg, #fdf0f5 0%, #e8ecff 100%)',
  },
};

export const UPLOAD_KEY = 'wallpaper.upload';
const layer = () => document.getElementById('wallpaper');

let mediaListener = null;
let lastWallpaper = '';

export async function applyAppearance(s) {
  const root = document.documentElement;
  const a = s.appearance;

  // Tema
  const resolve = () => (a.theme === 'auto'
    ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : a.theme);
  root.dataset.theme = resolve();
  if (mediaListener) matchMedia('(prefers-color-scheme: light)').removeEventListener('change', mediaListener);
  if (a.theme === 'auto') {
    mediaListener = () => { root.dataset.theme = resolve(); };
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', mediaListener);
  }

  root.style.setProperty('--accent', a.accent);
  root.style.setProperty('--blur', `${a.glass}px`);
  root.style.setProperty('--dim', String(a.dim / 100));

  // Fondo (solo se recalcula si cambia)
  const wp = a.wallpaper || {};
  const sig = `${wp.type}:${wp.value}:${wp.stamp || ''}`;
  if (sig === lastWallpaper) return;
  lastWallpaper = sig;
  const el = layer();
  let image = '';
  if (wp.type === 'url' && wp.value) image = `url("${wp.value.replace(/["\\\n]/g, encodeURIComponent)}")`;
  else if (wp.type === 'upload') {
    const data = await storage.get(UPLOAD_KEY);
    if (data) image = `url("${data}")`;
  }
  el.style.backgroundImage = image || (WALLPAPERS[wp.value] || WALLPAPERS.aurora).css;
}

/** Redimensiona y comprime una imagen subida (máx. 2560 px, JPEG) para no agotar el almacenamiento. */
export function compressImage(file, max = 2560, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen no válida')); };
    img.src = url;
  });
}

/** Tema efectivo ahora mismo (resuelve "Automático"). */
export function resolvedTheme(theme = settings.state.appearance.theme) {
  if (theme !== 'auto') return theme;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Botón sol/luna de la barra superior: alterna entre claro y oscuro. */
export function initThemeToggle(btn) {
  const paint = () => {
    const dark = resolvedTheme() === 'dark';
    btn.innerHTML = dark ? ICONS.sun : ICONS.moon;
    const label = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  };
  btn.addEventListener('click', () => {
    const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.add('theme-anim');
    settings.set('appearance.theme', next, { immediate: true });
    btn.classList.remove('is-spinning');
    void btn.offsetWidth;
    btn.classList.add('is-spinning');
    setTimeout(() => document.documentElement.classList.remove('theme-anim'), 700);
  });
  paint();
  settings.subscribe(paint);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', paint);
}

export function initBackground() {
  applyAppearance(settings.state);
  settings.subscribe(applyAppearance);
}
