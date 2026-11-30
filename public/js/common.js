/* global io */
export const TYPE_LABEL = {
  medical: 'Medical', fire: 'Fire / smoke', crowd: 'Crowd', security: 'Security',
  lost: 'Lost person', facilities: 'Facilities', other: 'Other',
};
export const STATUS_LABEL = {
  available: 'Available', assigned: 'Alert pending', enroute: 'On the way', onscene: 'On scene', offline: 'Offline',
};
export const PCOLOR = { 1: '#e5484d', 2: '#e58a00', 3: '#1c64ec' };

export async function api(path, body) {
  const opts = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
}

// Subscribe to live state. Returns a clock synced to the server (for countdowns).
export function live(onState) {
  let offset = 0;
  const apply = (s) => { offset = s.serverTime - Date.now(); onState(s); };
  io().on('state', apply);
  api('/api/state').then(apply).catch((e) => toast(e.message));
  return { now: () => Date.now() + offset };
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function fmtDur(ms) {
  if (ms == null) return '–';
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}
export function countdown(deadline, now) {
  const s = Math.max(0, Math.ceil((deadline - now) / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
}

let toastTimer;
export function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

export function timelineHtml(inc) {
  return `<ol class="timeline">${inc.timeline.map((e) => `<li><time>${fmtTime(e.t)}</time>${esc(e.text)}</li>`).join('')}</ol>`;
}

// Short alert sound; browsers only allow audio after the user has clicked something.
let audio;
document.addEventListener('click', () => { audio ??= new (window.AudioContext || window.webkitAudioContext)(); }, { once: true });
export function beep() {
  if (!audio) return;
  [0, 0.25].forEach((delay) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.value = 0.15;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + delay); o.stop(audio.currentTime + delay + 0.15);
  });
}
