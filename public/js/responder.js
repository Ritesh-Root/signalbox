import { api, live, esc, countdown, toast, beep, TYPE_LABEL, STATUS_LABEL } from './common.js';

const $ = (s) => document.querySelector(s);
const KEY = 'signalbox.responder';
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } },
};
let me = new URLSearchParams(location.search).get('id') || store.get();
let S = null;
let lastAlert = null;
const checked = new Set(); // SOP steps ticked, per incident

const clock = live((s) => { S = s; render(); });

function render() {
  const sel = $('#who');
  if (!sel.options.length) {
    sel.innerHTML = '<option value="">Choose your name…</option>' +
      S.responders.map((r) => `<option value="${r.id}">${esc(r.name)} · ${r.role}</option>`).join('');
  }
  sel.value = me ?? '';
  const r = S.responders.find((x) => x.id === me);
  if (!r) { $('#me').innerHTML = '<p class="lede">Pick your name to start receiving alerts.</p>'; $('#main').innerHTML = ''; return; }

  const inc = r.incidentId ? S.incidents.find((i) => i.id === r.incidentId) : null;
  if (inc && inc.status === 'assigned' && lastAlert !== inc.id) {
    beep();
    // Browsers only allow vibration after the user has tapped the page once.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 120, 300]);
  }
  lastAlert = inc?.id ?? null;

  const where = `<select id="where" aria-label="Your location">${S.zones.map((z) => `<option value="${z.id}" ${z.id === r.zoneId ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select>`;
  $('#me').innerHTML = `<p class="lede">Status: <b>${STATUS_LABEL[r.status]}</b>. I'm at ${where}</p>`;
  $('#main').innerHTML = inc ? alertCard(inc) : idle();
  tick();
}

function idle() {
  return '<div class="panel done"><img src="/img/bolt.svg" alt=""><div class="big">All clear</div><p class="lede">Keep this page open. New alerts beep and vibrate.</p></div>';
}

function alertCard(inc) {
  const z = S.zones.find((x) => x.id === inc.zoneId);
  const steps = S.sop[inc.type] ?? [];
  const buttons = {
    assigned: '<button class="ok" data-act="ack">On my way</button><button class="ghost" data-act="decline">Can\'t take it</button>',
    acknowledged: '<button data-act="onscene">I\'m on scene</button>',
    onscene: '<button class="ok" data-act="resolve">Resolved</button>',
  }[inc.status] ?? '';
  return `<div class="alert p${inc.priority}" data-id="${inc.id}">
    <div class="r1" style="display:flex;gap:8px;align-items:center"><span class="badge b${inc.priority}">P${inc.priority}</span><img src="/img/icon-${inc.type}.svg" alt="" style="width:30px;height:30px"><span class="muted">${inc.id}</span>
      ${inc.status === 'assigned' ? `<span class="timer" style="margin-left:auto" data-deadline="${inc.ackDeadline}"></span>` : ''}</div>
    <div class="big" style="margin-top:6px">${TYPE_LABEL[inc.type]} · ${esc(z.name)}</div>
    ${inc.text ? `<p>“${esc(inc.text)}”</p>` : ''}
    ${inc.reports > 1 ? `<p class="muted">${inc.reports} people reported this</p>` : ''}
    <h2 style="margin-top:12px">What to do</h2>
    <ul class="sop">${steps.map((s, n) => `<li><label><input type="checkbox" data-step="${inc.id}:${n}" ${checked.has(`${inc.id}:${n}`) ? 'checked' : ''}> ${esc(s)}</label></li>`).join('')}</ul>
    <div class="acts">${buttons}</div>
  </div>`;
}

function tick() {
  for (const el of document.querySelectorAll('[data-deadline]')) {
    const left = Number(el.dataset.deadline) - clock.now();
    el.textContent = `⏱ ${countdown(Number(el.dataset.deadline), clock.now())} to respond`;
    el.classList.toggle('urgent', left < 10_000);
  }
}
setInterval(tick, 250);

const run = (p) => p.catch((e) => toast(e.message));

$('#who').addEventListener('change', (e) => {
  me = e.target.value || null;
  store.set(me ?? '');
  history.replaceState(null, '', me ? `?id=${me}` : location.pathname);
  render();
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'where') run(api(`/api/responders/${me}/location`, { zoneId: e.target.value }));
  if (e.target.dataset.step) e.target.checked ? checked.add(e.target.dataset.step) : checked.delete(e.target.dataset.step);
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('[data-id]').dataset.id;
  const act = btn.dataset.act;
  if (act === 'resolve') {
    const note = prompt('What happened? (optional)');
    if (note === null) return;
    return run(api(`/api/incidents/${id}/resolve`, { responderId: me, note }));
  }
  run(api(`/api/incidents/${id}/${act}`, { responderId: me }));
});
