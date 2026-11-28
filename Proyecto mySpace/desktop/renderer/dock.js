/**
 * Dock global de MySpace Desktop: el mismo Dock de la web y la extensión, en una ventana
 * transparente siempre encima. Solo captura el ratón cuando está sobre el Dock (o sobre un
 * menú/diálogo suyo); el resto de la franja deja pasar los clics al escritorio.
 */
import { mountDock } from '../../js/dock/mount.js?v=0.8.4';
import { settings } from '../../js/core/settings.js?v=0.8.4';

const HOST = 'MYSPACE-DOCK';
let ignoring = true;

function update(x, y) {
  const over = document.elementFromPoint(x, y)?.tagName === HOST;
  if (over === !ignoring) return;
  ignoring = !over;
  window.myspaceDesktop.setIgnoreMouse(ignoring);
}

addEventListener('mousemove', (e) => update(e.clientX, e.clientY), { passive: true });
addEventListener('mouseleave', () => { if (!ignoring) { ignoring = true; window.myspaceDesktop.setIgnoreMouse(true); } });

await mountDock();

// El proceso principal vigila el cursor: le pasamos la espera configurada antes de aparecer.
const sendDelay = () => window.myspaceDesktop.send({ type: 'myspace:dock-delay', ms: settings.get('dock.revealDelay') ?? 350 });
sendDelay();
settings.subscribe(sendDelay);
