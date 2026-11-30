/**
 * MySpace · página de inicio (web y pestaña nueva de la extensión).
 */
import { settings } from './core/settings.js?v=0.9.2';
import { initBackground, initThemeToggle } from './home/background.js?v=0.9.2';
import { initClock } from './home/clock.js?v=0.9.2';
import { initSearch } from './home/search.js?v=0.9.2';
import { initCards } from './home/cards.js?v=0.9.2';
import { initSettingsPanel } from './home/settings-panel.js?v=0.9.2';
import { startSync } from './core/sync-client.js?v=0.9.2';
import { mountDock } from './dock/mount.js?v=0.9.2';

const $ = (id) => document.getElementById(id);

async function boot() {
  await settings.ready();
  initBackground();
  initClock({ clock: $('clock'), greeting: $('greeting'), date: $('date') });
  initSearch($('search'));
  initCards($('cards'));
  initThemeToggle($('theme-toggle'));
  initSettingsPanel($('open-settings'), $('settings-root'));

  // Entrada escalonada cuando todo está listo (evita parpadeos).
  requestAnimationFrame(() => document.body.classList.remove('is-loading'));

  // El Dock se monta después para no retrasar el primer pintado.
  // En MySpace Desktop el Dock es global (fuera de esta ventana); aquí solo se sincroniza.
  if (window.myspaceDesktop) { startSync(); return; }
  const peeked = sessionStorage.getItem('myspace.peeked');
  mountDock({ peek: !peeked }).then(() => sessionStorage.setItem('myspace.peeked', '1'));
}

boot().catch((err) => {
  console.error('[MySpace]', err);
  document.body.classList.remove('is-loading');
});
