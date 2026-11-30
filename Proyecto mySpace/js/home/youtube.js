/**
 * Reproductor compacto de YouTube.
 *
 * - Campo "Pega la URL del vídeo" siempre visible en la cabecera de la tarjeta.
 *   También se puede pegar (Ctrl+V) o arrastrar un enlace sobre la tarjeta.
 * - Usa el reproductor oficial incrustado (iframe) y su protocolo postMessage documentado
 *   (`enablejsapi=1`), sin cargar scripts remotos: compatible con la CSP de Manifest V3.
 * - "Fachada" ligera: hasta pulsar reproducir solo se muestra la miniatura.
 * - Cola de vídeos, controles propios, progreso, volumen, directos y reanudación.
 */
import { h } from '../core/dom.js?v=0.9.2';
import { ICONS } from '../core/icons.js?v=0.9.2';
import { settings } from '../core/settings.js?v=0.9.2';

const ORIGIN_EMBED = 'https://www.youtube-nocookie.com';
const RETIRED_DEFAULTS = ['jfKfPfyJRdk']; // vídeo por defecto de la primera versión (ya no disponible)
const meta = new Map(); // videoId -> { title, author }

export function parseYouTubeId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(/^https?:/i.test(s) ? s : `https://${s}`);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    if (host === 'youtu.be') return u.pathname.slice(1, 12) || null;
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v').slice(0, 11);
      const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/);
      if (m) return m[2];
    }
  } catch { /* no es una URL */ }
  return null;
}

const fmt = (t) => {
  if (!Number.isFinite(t) || t < 0) return '0:00';
  t = Math.floor(t);
  const hh = Math.floor(t / 3600);
  const mm = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};

async function fetchMeta(id) {
  if (meta.has(id)) return meta.get(id);
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const m = { title: j.title, author: j.author_name };
    meta.set(id, m);
    return m;
  } catch {
    return { title: 'Vídeo de YouTube', author: '' };
  }
}

export function createYouTubeCard() {
  const yt = () => settings.state.youtube;

  // Limpia el vídeo de ejemplo de versiones anteriores.
  if (yt().queue.some((id) => RETIRED_DEFAULTS.includes(id))) {
    const q = yt().queue.filter((id) => !RETIRED_DEFAULTS.includes(id));
    settings.set('youtube.queue', q);
    settings.set('youtube.index', 0);
  }

  let iframe = null;
  let handshake = null;
  let ready = false;
  const st = { playing: false, buffering: false, live: false, time: 0, duration: 0, muted: false, volume: yt().volume, at: 0 };

  /* ---------- estructura ---------- */
  const btn = (cls, label, icon, onclick) =>
    h(`button.yt-btn.${cls}`, { type: 'button', 'aria-label': label, title: label, html: ICONS[icon], onclick });

  // Cabecera: campo para pegar la URL
  const urlInput = h('input.yt-input', {
    type: 'text', placeholder: 'Pega la URL del vídeo', spellcheck: false, autocomplete: 'off',
    'aria-label': 'URL del vídeo de YouTube', enterkeyhint: 'go',
  });
  const loadForm = h('form.yt-load', {},
    h('span.yt-load-ico', { html: ICONS.link }),
    urlInput,
    h('button.yt-add', { type: 'submit', 'aria-label': 'Reproducir', title: 'Reproducir', html: ICONS.play }),
  );

  // Escenario
  const thumb = h('img.yt-thumb', { alt: '', decoding: 'async' });
  thumb.addEventListener('error', () => { thumb.style.opacity = '0'; });
  thumb.addEventListener('load', () => { thumb.style.opacity = ''; });
  const bigPlay = h('button.yt-bigplay', { type: 'button', 'aria-label': 'Reproducir', html: ICONS.play, onclick: () => play() });
  const errorBox = h('div.yt-error', { hidden: true });
  const empty = h('button.yt-empty', { type: 'button', onclick: () => urlInput.focus() },
    h('span.yt-empty-ico', { html: ICONS.youtube }),
    h('strong', {}, 'Ningún vídeo'),
    h('small', {}, 'Pega un enlace arriba, o pulsa Ctrl+V aquí'),
  );
  const stage = h('div.yt-stage', {}, thumb, bigPlay, errorBox, empty);

  // Lateral
  const title = h('strong.yt-title', {}, 'YouTube');
  const author = h('small.yt-author', {}, '');
  const cur = h('span.yt-time', {}, '0:00');
  const dur = h('span.yt-time.yt-dur', {}, '0:00');
  const seek = h('input.yt-range.yt-seek', { type: 'range', min: 0, max: 1000, value: 0, step: 1, 'aria-label': 'Progreso' });
  const prevBtn = btn('prev', 'Anterior', 'prev', () => step(-1));
  const playBtn = btn('play', 'Reproducir', 'play', () => (st.playing ? pause() : play()));
  const nextBtn = btn('next', 'Siguiente', 'next', () => step(1));
  const muteBtn = btn('mute', 'Silenciar', 'volume', () => toggleMute());
  const volume = h('input.yt-range.yt-vol', { type: 'range', min: 0, max: 100, value: yt().volume, 'aria-label': 'Volumen' });
  const position = h('span.yt-pos');
  const openLink = h('a.card-edit.yt-open', { target: '_blank', rel: 'noopener noreferrer', title: 'Abrir en YouTube', 'aria-label': 'Abrir en YouTube', html: ICONS.external });

  const el = h('article.card.glass.yt-card', { dataset: { card: 'youtube' }, style: { '--tint': '#ff3b30' } },
    h('header.card-head', {},
      h('span.card-icon', { html: ICONS.youtube }),
      h('div.card-titles', {}, h('h2', {}, 'YouTube'), h('p', {}, position)),
      loadForm,
      openLink,
    ),
    h('div.yt-body', {},
      stage,
      h('div.yt-side', {},
        h('div.yt-meta', {}, title, author),
        h('div.yt-progress', {}, cur, seek, dur),
        h('div.yt-controls', {}, prevBtn, playBtn, nextBtn, h('span.yt-spacer'), muteBtn, volume),
      ),
    ),
  );

  /* ---------- estado ---------- */
  const currentId = () => yt().queue[yt().index] ?? yt().queue[0] ?? null;

  function paintMeta() {
    const id = currentId();
    const q = yt().queue;
    el.classList.toggle('is-empty', !id);
    if (!id) {
      title.textContent = 'Sin vídeo';
      author.textContent = 'Pega la URL de un vídeo para empezar';
      position.textContent = 'Reproductor compacto';
      openLink.removeAttribute('href');
      thumb.removeAttribute('src');
      return;
    }
    thumb.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    openLink.href = `https://www.youtube.com/watch?v=${id}`;
    position.textContent = q.length > 1 ? `${yt().index + 1} de ${q.length} en la cola` : 'Reproductor compacto';
    if (meta.has(id)) {
      const m = meta.get(id);
      title.textContent = m.title;
      author.textContent = m.author;
    } else {
      title.textContent = 'Cargando…';
      author.textContent = '';
    }
    fetchMeta(id).then((m) => {
      if (id !== currentId()) return;
      title.textContent = m.title;
      title.title = m.title;
      author.textContent = m.author;
    });
  }

  function paintControls() {
    const hasVideo = !!currentId();
    playBtn.innerHTML = st.playing ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-label', st.playing ? 'Pausar' : 'Reproducir');
    playBtn.title = st.playing ? 'Pausar' : 'Reproducir';
    playBtn.disabled = !hasVideo;
    muteBtn.innerHTML = st.muted || st.volume === 0 ? ICONS.muted : ICONS.volume;
    el.classList.toggle('is-playing', st.playing);
    el.classList.toggle('is-buffering', st.buffering);
    el.classList.toggle('is-live', st.live);
    const many = yt().queue.length > 1;
    prevBtn.disabled = !many;
    nextBtn.disabled = !many;
    seek.disabled = st.live || !st.duration;
  }

  function paintTime() {
    if (st.live) {
      cur.textContent = '';
      dur.textContent = 'EN DIRECTO';
      return;
    }
    const t = st.playing ? st.time + (performance.now() - st.at) / 1000 : st.time;
    cur.textContent = fmt(Math.min(t, st.duration || t));
    dur.textContent = fmt(st.duration);
    if (!seek.matches(':active')) seek.value = st.duration ? String(Math.round((t / st.duration) * 1000)) : '0';
    seek.style.setProperty('--p', `${seek.value / 10}%`);
  }

  // Interpolación del tiempo entre actualizaciones del reproductor.
  let raf = 0;
  const loop = () => { paintTime(); raf = st.playing ? requestAnimationFrame(loop) : 0; };
  const kick = () => { if (!raf && st.playing) raf = requestAnimationFrame(loop); };

  /* ---------- comunicación con el reproductor oficial ---------- */
  function send(func, args = []) {
    iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), ORIGIN_EMBED);
  }

  function mount(id, autoplay) {
    unmount();
    if (!id) return;
    const start = Math.floor(yt().resume?.[id] || 0);
    const params = new URLSearchParams({
      enablejsapi: '1', autoplay: autoplay ? '1' : '0', playsinline: '1', rel: '0', iv_load_policy: '3',
      modestbranding: '1', origin: location.origin, ...(start > 5 ? { start: String(start) } : {}),
    });
    iframe = h('iframe.yt-frame', {
      src: `${ORIGIN_EMBED}/embed/${id}?${params}`,
      title: 'Reproductor de YouTube',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      referrerpolicy: 'strict-origin-when-cross-origin',
      allowfullscreen: true,
    });
    iframe.addEventListener('load', () => {
      let tries = 0;
      clearInterval(handshake);
      handshake = setInterval(() => {
        if (ready || ++tries > 40) return clearInterval(handshake);
        iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), ORIGIN_EMBED);
      }, 250);
    });
    stage.append(iframe);
    el.classList.add('has-frame');
    st.buffering = true;
    paintControls();
  }

  function unmount() {
    clearInterval(handshake);
    iframe?.remove();
    iframe = null;
    ready = false;
    st.playing = false;
    st.buffering = false;
    el.classList.remove('has-frame');
  }

  addEventListener('message', (e) => {
    if (!iframe || e.source !== iframe.contentWindow || e.origin !== ORIGIN_EMBED) return;
    let data;
    try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!data?.event) return;
    if (data.event === 'onReady' || data.event === 'initialDelivery') {
      ready = true;
      send('setVolume', [st.volume]);
    }
    if (data.event === 'onError') return showError(data.info);
    const info = data.event === 'onStateChange' ? { playerState: data.info } : data.info;
    if (!info || typeof info !== 'object') return;
    if ('playerState' in info) {
      const s = info.playerState;
      st.playing = s === 1;
      st.buffering = s === 3;
      if (s === 0) onEnded();
    }
    if (typeof info.currentTime === 'number') { st.time = info.currentTime; st.at = performance.now(); maybeSaveResume(); }
    if (typeof info.duration === 'number' && info.duration > 0) st.duration = info.duration;
    if (typeof info.muted === 'boolean') st.muted = info.muted;
    if (typeof info.volume === 'number') st.volume = info.volume;
    if (info.videoData) {
      // En los directos YouTube informa como "duración" el tiempo total de emisión.
      st.live = !!info.videoData.isLive || st.duration > 12 * 3600;
      if (info.videoData.title) {
        meta.set(info.videoData.video_id, { title: info.videoData.title, author: info.videoData.author });
        title.textContent = info.videoData.title;
        title.title = info.videoData.title;
        author.textContent = info.videoData.author;
      }
    }
    paintControls();
    paintTime();
    kick();
  });

  function showError(code) {
    const id = currentId();
    errorBox.hidden = false;
    errorBox.replaceChildren(
      h('p', {}, [101, 150, 152, 153].includes(code)
        ? 'El autor no permite reproducir este vídeo fuera de YouTube.'
        : 'Este vídeo no está disponible.'),
      h('div.yt-error-actions', {},
        h('a.btn', { href: `https://www.youtube.com/watch?v=${id}`, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir en YouTube'),
        h('button.btn', { type: 'button', onclick: () => removeCurrent() }, 'Quitar'),
      ),
    );
    unmount();
    paintControls();
  }

  /* ---------- acciones ---------- */
  function play() {
    if (!currentId()) { urlInput.focus(); return; }
    errorBox.hidden = true;
    if (!iframe) return mount(currentId(), true);
    send('playVideo');
  }

  function pause() { send('pauseVideo'); }

  function toggleMute() {
    if (!iframe) return;
    send(st.muted ? 'unMute' : 'mute');
    st.muted = !st.muted;
    paintControls();
  }

  function resetProgress() {
    st.time = 0; st.duration = 0; st.live = false;
    errorBox.hidden = true;
  }

  function go(index, autoplay = !!iframe) {
    const q = yt().queue;
    if (!q.length) return;
    settings.set('youtube.index', (index + q.length) % q.length);
    resetProgress();
    paintMeta();
    paintTime();
    if (autoplay) {
      if (iframe && ready) {
        const id = currentId();
        send('loadVideoById', [id, Math.floor(yt().resume?.[id] || 0)]);
      } else mount(currentId(), true);
    } else unmount();
    paintControls();
  }

  function step(dir) { go(yt().index + dir); }

  function removeCurrent() {
    const q = [...yt().queue];
    q.splice(yt().index, 1);
    settings.set('youtube.queue', q);
    settings.set('youtube.index', Math.min(yt().index, Math.max(0, q.length - 1)));
    unmount();
    resetProgress();
    paintMeta();
    paintTime();
    paintControls();
  }

  function onEnded() {
    const id = currentId();
    const resume = { ...yt().resume };
    delete resume[id];
    settings.set('youtube.resume', resume);
    if (yt().queue.length > 1) step(1);
  }

  let lastSave = 0;
  function maybeSaveResume() {
    const now = Date.now();
    if (st.live || now - lastSave < 8000 || st.time < 5) return;
    lastSave = now;
    const entries = Object.entries({ ...yt().resume, [currentId()]: Math.floor(st.time) }).slice(-12);
    settings.set('youtube.resume', Object.fromEntries(entries));
  }

  /** Añade un vídeo a la cola (después del actual) y lo reproduce. */
  function enqueue(raw) {
    const id = parseYouTubeId(raw);
    if (!id) {
      loadForm.classList.remove('is-invalid');
      void loadForm.offsetWidth;
      loadForm.classList.add('is-invalid');
      urlInput.focus();
      return false;
    }
    loadForm.classList.remove('is-invalid');
    urlInput.value = '';
    const q = yt().queue.filter((v) => v !== id);
    const at = q.length ? Math.min(yt().index + 1, q.length) : 0;
    q.splice(at, 0, id);
    settings.set('youtube.queue', q.slice(0, 25));
    go(at, true);
    return true;
  }

  /* ---------- eventos de la interfaz ---------- */
  loadForm.addEventListener('submit', (e) => { e.preventDefault(); enqueue(urlInput.value); });
  urlInput.addEventListener('input', () => loadForm.classList.remove('is-invalid'));
  // Al pegar una URL válida en el campo se reproduce directamente.
  urlInput.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text') || '';
    if (parseYouTubeId(text)) { e.preventDefault(); enqueue(text); }
  });
  // Pegar (Ctrl+V) con la tarjeta enfocada, o arrastrar un enlace sobre ella.
  el.addEventListener('paste', (e) => {
    if (e.target === urlInput) return;
    const text = e.clipboardData?.getData('text') || '';
    if (parseYouTubeId(text)) { e.preventDefault(); enqueue(text); }
  });
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('is-drop'); });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('is-drop'); });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('is-drop');
    enqueue(e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text') || '');
  });

  seek.addEventListener('input', () => {
    seek.style.setProperty('--p', `${seek.value / 10}%`);
    cur.textContent = fmt((seek.value / 1000) * st.duration);
  });
  seek.addEventListener('change', () => {
    if (!iframe || !st.duration) return;
    st.time = (seek.value / 1000) * st.duration;
    st.at = performance.now();
    send('seekTo', [st.time, true]);
  });
  volume.addEventListener('input', () => {
    st.volume = Number(volume.value);
    st.muted = st.volume === 0;
    volume.style.setProperty('--p', `${st.volume}%`);
    send('setVolume', [st.volume]);
    if (st.volume > 0) send('unMute');
    paintControls();
  });
  volume.addEventListener('change', () => settings.set('youtube.volume', st.volume));
  volume.style.setProperty('--p', `${st.volume}%`);

  el.addEventListener('keydown', (e) => {
    if (e.target === urlInput) return;
    if (e.key === 'k') { e.preventDefault(); st.playing ? pause() : play(); }
  });

  paintMeta();
  paintControls();
  paintTime();

  return { el };
}
