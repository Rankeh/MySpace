/**
 * Hace sitio a la barra lateral del Dock en las webs (extensión), como la barra de
 * Opera GX: el contenido se desplaza a la derecha en lugar de quedar tapado.
 *
 *  - Contenido normal: margen izquierdo en <html> (estilo en línea vía CSSOM, que la
 *    CSP de la página no bloquea).
 *  - Elementos fijos pegados al borde (menús laterales, cabeceras, cajones): se mueven
 *    lo justo para quedar a la derecha de la barra. Se revisan al cargar, al cambiar la
 *    página (MutationObserver, con espera) y al redimensionar.
 *  - Todo se deshace al apagarlo (estilo flotante, web excluida, extensión desactivada).
 */

let width = 0;
let observer = null;
let timer = null;
const shifted = new Map(); // elemento -> estilos en línea originales

const prop = (el, name) => [el.style.getPropertyValue(name), el.style.getPropertyPriority(name)];
const restoreProp = (el, name, [value, priority]) => {
  if (value) el.style.setProperty(name, value, priority);
  else el.style.removeProperty(name);
};

function fixFixed() {
  timer = null;
  if (!width || !document.body) return;
  const vw = document.documentElement.clientWidth || innerWidth;
  for (const el of document.body.getElementsByTagName('*')) {
    if (el.tagName === 'MYSPACE-DOCK') continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
    const r = el.getBoundingClientRect();
    if (fixOverflow(el, r, vw)) continue;
    if (cs.position !== 'fixed') continue;
    // Invisible, fuera de pantalla (cajón cerrado) o ya a la derecha de la barra.
    if (!r.width || !r.height || r.right <= 0 || r.left >= width - 1) continue;
    if (cs.left === 'auto') continue; // anclado a la derecha: no lo toca
    if (!shifted.has(el)) shifted.set(el, { left: prop(el, 'left'), width: prop(el, 'width') });
    const delta = width - r.left;
    el.style.setProperty('left', `${parseFloat(cs.left) + delta}px`, 'important');
    // A lo ancho de la ventana (cabeceras, pies con width: 100%): si ahora se sale por la
    // derecha, se estrecha lo que sobra.
    const after = el.getBoundingClientRect();
    if (after.right > vw + 1 && r.right <= vw + 1) {
      el.style.setProperty('width', `${Math.max(0, r.width - (after.right - vw))}px`, 'important');
    }
  }
}

/**
 * Menús y paneles que la web coloca con coordenadas de pantalla (p. ej. el panel de
 * apps de Google) quedan desplazados dos veces por el margen y se salen por la derecha
 * como mucho el ancho de la barra: se devuelven a su sitio con `translate`.
 */
function fixOverflow(el, r, vw) {
  const over = r.right - vw;
  if (over <= 1 || over > width + 2 || r.left < width || r.width >= vw - width) return false;
  if (!shifted.has(el)) shifted.set(el, { left: prop(el, 'left'), width: prop(el, 'width') });
  const saved = shifted.get(el);
  saved.translate ??= prop(el, 'translate');
  const cur = parseFloat(el.style.translate) || 0;
  el.style.setProperty('translate', `${cur - Math.ceil(over)}px 0`, 'important');
  return true;
}

const schedule = () => { if (!timer) timer = setTimeout(fixFixed, 120); };

function restoreAll() {
  for (const [el, saved] of shifted) {
    restoreProp(el, 'left', saved.left);
    restoreProp(el, 'width', saved.width);
    if (saved.translate) restoreProp(el, 'translate', saved.translate);
  }
  shifted.clear();
}

let htmlMargin = null;

/** Activa (px > 0) o desactiva (0) el hueco para la barra. */
export function setPageShift(px) {
  if (px === width) return;
  const root = document.documentElement;
  if (htmlMargin === null) htmlMargin = prop(root, 'margin-left');
  restoreAll();
  width = px;
  if (!px) {
    restoreProp(root, 'margin-left', htmlMargin);
    observer?.disconnect();
    observer = null;
    removeEventListener('resize', schedule);
    clearTimeout(timer);
    timer = null;
    return;
  }
  root.style.setProperty('margin-left', `${px}px`, 'important');
  if (!observer) {
    observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'open'] });
    addEventListener('resize', schedule, { passive: true });
  }
  fixFixed();
  setTimeout(fixFixed, 1200); // webs que montan su interfaz tras cargar
}
