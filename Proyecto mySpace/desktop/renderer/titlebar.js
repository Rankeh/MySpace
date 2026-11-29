/**
 * Barra de título de las ventanas flotantes de MySpace Desktop (estilo macOS).
 */
import { ICONS } from '../../js/core/icons.js?v=0.9.0';
import { renderThemedTile } from '../../js/core/brand-icons.js?v=0.9.0';

const params = new URLSearchParams(location.search);
const app = { id: params.get('id'), name: params.get('name') || 'App', url: params.get('url') || '' };
const $ = (id) => document.getElementById(id);

document.title = app.name;
$('name').textContent = app.name;

// Mismo tema, acento y estilo de iconos que el resto de MySpace (comparten almacenamiento).
function applyTheme() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('myspace.settings') || '{}'); } catch { s = {}; }
  const a = s.appearance || {};
  const theme = a.theme === 'light' || (a.theme === 'auto' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  if (a.accent) document.documentElement.style.setProperty('--accent', a.accent);
  $('ico').replaceChildren(renderThemedTile(app, a.iconStyle === 'mono' ? 'mono' : 'unified'));
}
applyTheme();
addEventListener('storage', (e) => { if (e.key === 'myspace.settings') applyTheme(); });

$('reload').innerHTML = ICONS.reset;
$('browser').innerHTML = ICONS.external;

const paintPin = (pinned) => {
  $('pin').innerHTML = pinned ? ICONS.pin : ICONS.pinOff;
  $('pin').classList.toggle('on', pinned);
  $('pin').title = pinned ? 'Fijada encima de las demás ventanas' : 'Mantener encima de las demás ventanas';
};
paintPin(false);

window.myspaceFrame.onState(({ pinned, maximized, focused }) => {
  paintPin(pinned);
  document.body.classList.toggle('is-blurred', !focused);
  $('bar').querySelector('.max').title = maximized ? 'Restaurar' : 'Ampliar';
});

window.myspaceFrame.onTitle((title) => {
  const m = title.match(/\((\d{1,4})\+?\)/);
  $('badge').hidden = !m;
  if (m) $('badge').textContent = m[1];
});

$('bar').addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act) window.myspaceFrame.action(act);
});
$('bar').addEventListener('dblclick', (e) => {
  if (!e.target.closest('button')) window.myspaceFrame.action('maximize');
});
