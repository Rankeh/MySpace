/**
 * Reloj dinámico, saludo y fecha.
 * Cada dígito se anima de forma independiente al cambiar (sin repintar todo el reloj).
 */
import { h } from '../core/dom.js?v=0.8.1';
import { settings } from '../core/settings.js?v=0.8.1';

const dateFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

function greetingFor(hour) {
  if (hour >= 6 && hour < 13) return 'Buenos días';
  if (hour >= 13 && hour < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

export function initClock({ clock, greeting, date }) {
  const slots = [];
  let lastKey = '';

  const ensureSlots = (chars) => {
    if (slots.length === chars.length) return;
    clock.replaceChildren();
    slots.length = 0;
    for (const ch of chars) {
      const isSep = ch === ':';
      const slot = h(`span.${isSep ? 'sep' : 'digit'}`, { 'aria-hidden': 'true' }, h('span.cur', {}, ch));
      slots.push(slot);
      clock.append(slot);
    }
  };

  const setDigit = (slot, ch) => {
    const cur = slot.querySelector('.cur');
    if (cur.textContent === ch) return;
    if (slot.classList.contains('sep')) { cur.textContent = ch; return; }
    const next = h('span.cur.enter', {}, ch);
    cur.classList.remove('cur');
    cur.classList.add('leave');
    slot.append(next);
    requestAnimationFrame(() => next.classList.remove('enter'));
    setTimeout(() => cur.remove(), 520);
  };

  const tick = () => {
    const s = settings.state.general;
    const now = new Date();
    let hrs = now.getHours();
    let suffix = '';
    if (!s.clock24h) {
      suffix = hrs >= 12 ? 'PM' : 'AM';
      hrs = hrs % 12 || 12;
    }
    const parts = [String(hrs).padStart(2, '0'), String(now.getMinutes()).padStart(2, '0')];
    if (s.showSeconds) parts.push(String(now.getSeconds()).padStart(2, '0'));
    const chars = [...parts.join(':')];
    ensureSlots(chars);
    chars.forEach((ch, i) => setDigit(slots[i], ch));
    clock.dataset.suffix = suffix;
    clock.dateTime = now.toISOString();
    clock.setAttribute('aria-label', now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: !s.clock24h }));

    const key = `${now.toDateString()}|${greetingFor(now.getHours())}|${s.name}`;
    if (key !== lastKey) {
      lastKey = key;
      const name = s.name.trim();
      greeting.textContent = name ? `${greetingFor(now.getHours())}, ${name}` : greetingFor(now.getHours());
      const d = dateFmt.format(now);
      date.textContent = d.charAt(0).toUpperCase() + d.slice(1);
    }
  };

  // Alinea el temporizador con el inicio de cada segundo para que el cambio sea preciso.
  let timer;
  const loop = () => {
    tick();
    timer = setTimeout(loop, 1000 - (Date.now() % 1000) + 5);
  };
  loop();
  settings.subscribe(() => { lastKey = ''; tick(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { clearTimeout(timer); loop(); }
  });
}
