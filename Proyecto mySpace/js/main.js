/**
 * MySpace · página de inicio (web y pestaña nueva de la extensión).
 */
import { settings } from './core/settings.js';
import { initBackground } from './home/background.js';
import { initClock } from './home/clock.js';
import { initSearch } from './home/search.js';
import { initCards } from './home/cards.js';
import { initSettingsPanel } from './home/settings-panel.js';
import { mountDock } from './dock/mount.js';

const $ = (id) => document.getElementById(id);

async function boot() {
  await settings.ready();
  initBackground();
  initClock({ clock: $('clock'), greeting: $('greeting'), date: $('date') });
  initSearch($('search'));
  initCards($('cards'));
  initSettingsPanel($('open-settings'), $('settings-root'));

  // Entrada escalonada cuando todo está listo (evita parpadeos).
  requestAnimationFrame(() => document.body.classList.remove('is-loading'));

  // El Dock se monta después para no retrasar el primer pintado.
  const peeked = sessionStorage.getItem('myspace.peeked');
  mountDock({ peek: !peeked }).then(() => sessionStorage.setItem('myspace.peeked', '1'));
}

boot().catch((err) => {
  console.error('[MySpace]', err);
  document.body.classList.remove('is-loading');
});
