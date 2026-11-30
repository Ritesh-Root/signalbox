import { api, live, esc, fmtTime, fmtDur, countdown, toast, timelineHtml, TYPE_LABEL, STATUS_LABEL, PCOLOR } from './common.js';

const $ = (s) => document.querySelector(s);
const RCOLOR = { available: '#16a34a', assigned: '#e58a00', enroute: '#1c64ec', onscene: '#1c64ec', offline: '#9a98a8' };
const openTimelines = new Set();
let S = null;
let pending = null;

// Don't re-render under the user's cursor while they pick from a dropdown.
const editing = () => document.activeElement?.tagName === 'SELECT' && document.activeElement.closest('#queue');
const clock = live((s) => {
  if (editing()) { pending = s; return; }
  S = s;
  render();
});
document.addEventListener('focusout', () => setTimeout(() => {
  if (pending && !editing()) { S = pending; pending = null; render(); }
}));

const zoneOf = (id) => S.zones.find((z) => z.id === id);
const responderOf = (id) => S.responders.find((r) => r.id === id);
// [zone fill, label colour, bar colour] by how full the zone is
const occColors = (r) => (r >= 0.85 ? ['#ffc9cb', '#c4161c', '#e5484d'] : r >= 0.6 ? ['#ffe2b8', '#a65f00', '#e58a00'] : ['#c9f0d6', '#0f7a35', '#16a34a']);
const PLUM = '#4b1a6b';

function render() {
  $('#event').textContent = S.event.name;
  const sm = S.summary;
  $('#kpis').innerHTML = [
    [sm.open, 'Open incidents'], [sm.onDuty, 'On duty'], [sm.inside.toLocaleString(), 'Inside venue'],
    [sm.avgAckS == null ? '–' : `${sm.avgAckS}s`, 'Avg. time to ack'],
  ].map(([v, l]) => `<div class="kpi"><b>${v}</b>${l}</div>`).join('');
  renderMap();
  renderZones();
  renderQueue();
}

function renderMap() {
  const open = S.incidents.filter((i) => i.status !== 'resolved');
  const pinAt = {}, dotAt = {}, nPins = {}, nDots = {};
  for (const i of open) {
    const z = zoneOf(i.zoneId), k = (nPins[z.id] = (nPins[z.id] ?? 0) + 1) - 1;
    pinAt[i.id] = [z.x + z.w - 26 - (k % 6) * 34, z.y + 28 + Math.floor(k / 6) * 34];
  }
  for (const r of S.responders) {
    const z = zoneOf(r.zoneId), k = (nDots[z.id] = (nDots[z.id] ?? 0) + 1) - 1;
    const perRow = Math.max(1, Math.floor((z.w - 20) / 34));
    dotAt[r.id] = [z.x + 24 + (k % perRow) * 34, z.y + z.h - 22 - Math.floor(k / perRow) * 34];
  }
  let svg = `<defs><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="2.2" fill="#cfe0ff"/></pattern></defs>
    <rect width="1000" height="600" fill="#eef4ff"/><rect width="1000" height="600" fill="url(#dots)"/>`;
  for (const z of S.zones) {
    const ratio = z.count / z.capacity, [fill, label] = occColors(ratio);
    svg += `<rect x="${z.x + 7}" y="${z.y + 7}" width="${z.w}" height="${z.h}" rx="10" fill="${PLUM}"/>
      <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="10" fill="${fill}" stroke="${PLUM}" stroke-width="4"/>
      <text class="zname${z.w < 200 ? ' sm' : ''}" x="${z.x + 14}" y="${z.y + 40}">${esc(z.name)}</text>
      <text class="zocc${z.w < 200 ? ' sm' : ''}" x="${z.x + 14}" y="${z.y + 66}" fill="${label}">${Math.round(ratio * 100)}% full</text>`;
  }
  for (const i of open) {
    const r = responderOf(i.assigneeId);
    if (!r) continue;
    const [x1, y1] = dotAt[r.id], [x2, y2] = pinAt[i.id];
    svg += `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${PCOLOR[i.priority]}" stroke-width="4" stroke-dasharray="9 7" stroke-linecap="round" fill="none"/>`;
  }
  for (const r of S.responders) {
    const [x, y] = dotAt[r.id];
    svg += `<g><title>${esc(r.name)} · ${STATUS_LABEL[r.status]}</title><circle cx="${x}" cy="${y}" r="14" fill="${RCOLOR[r.status]}" stroke="${PLUM}" stroke-width="3"/><text class="rtext" x="${x}" y="${y + 4}" text-anchor="middle">${esc(r.id)}</text></g>`;
  }
  for (const i of open) {
    const [x, y] = pinAt[i.id];
    svg += `<g class="${i.controlRoom ? 'pulse' : ''}"><title>${esc(i.id)} · ${TYPE_LABEL[i.type]} · P${i.priority}</title><circle cx="${x + 3}" cy="${y + 3}" r="17" fill="${PLUM}"/><circle cx="${x}" cy="${y}" r="17" fill="${PCOLOR[i.priority]}" stroke="${PLUM}" stroke-width="3"/><text class="pintext" x="${x}" y="${y + 7}" text-anchor="middle">!</text></g>`;
  }
  $('#map').innerHTML = svg;
}

function renderZones() {
  $('#zones').innerHTML = S.zones.map((z) => {
    const ratio = z.count / z.capacity, [, , color] = occColors(ratio);
    return `<div class="zrow"><b>${esc(z.name)}</b>
      <div class="bar"><i style="width:${Math.min(100, ratio * 100)}%;background:${color}"></i></div>
      <span class="muted">${z.count.toLocaleString()} / ${z.capacity.toLocaleString()}</span>
      <span class="btns">${[-100, -20, 20, 100].map((d) => `<button class="ghost" data-zone="${z.id}" data-delta="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</span></div>`;
  }).join('');
}

function statusLine(i) {
  const a = responderOf(i.assigneeId);
  switch (i.status) {
    case 'assigned': return `Waiting for <b>${esc(a?.name)}</b> to acknowledge`;
    case 'acknowledged': return `<b>${esc(a?.name)}</b> is on the way`;
    case 'onscene': return `<b>${esc(a?.name)}</b> is on scene`;
    case 'escalated': return '<b>Escalated to control room</b>';
    default: return 'Dispatching…';
  }
}

function card(i) {
  const z = zoneOf(i.zoneId);
  const free = S.responders.filter((r) => r.status === 'available');
  return `<article class="inc p${i.priority} ${i.controlRoom ? 'cr' : ''}" data-id="${i.id}">
    <div class="ico"><img src="/img/icon-${i.type}.svg" alt=""></div>
    <div class="r1"><span class="badge b${i.priority}">P${i.priority}</span><b>${TYPE_LABEL[i.type]}</b><span class="muted">${esc(z.name)}</span>
      ${i.reports > 1 ? `<span class="chip">${i.reports} reports</span>` : ''}<span class="id">${i.id} · ${fmtTime(i.createdAt)}</span></div>
    ${i.text ? `<div class="txt">“${esc(i.text)}”</div>` : ''}
    <div class="r2"><span>${statusLine(i)}</span>
      ${i.status === 'assigned' ? `<span class="timer" data-deadline="${i.ackDeadline}"></span>` : ''}
      ${i.level ? `<span class="chip esc">Escalation level ${i.level}</span>` : ''}<span class="muted">via ${esc(i.source)}</span></div>
    ${i.controlRoom ? '<div class="crnote">Nobody acknowledged this alert. Assign someone below or call 108 / 112.</div>' : ''}
    <div class="acts">
      <select data-act="priority" aria-label="Priority">${[1, 2, 3].map((p) => `<option value="${p}" ${p === i.priority ? 'selected' : ''}>Set P${p}</option>`).join('')}</select>
      <select data-act="assign" aria-label="Assign"><option value="">Assign to…</option>${free.map((r) => `<option value="${r.id}">${esc(r.name)} (${r.role})</option>`).join('')}</select>
      <button class="ghost" data-act="resolve">Resolve</button>
      <button class="ghost" data-act="timeline">${openTimelines.has(i.id) ? 'Hide timeline' : 'Timeline'}</button>
    </div>
    ${openTimelines.has(i.id) ? timelineHtml(i) : ''}
  </article>`;
}

function renderQueue() {
  const open = S.incidents.filter((i) => i.status !== 'resolved')
    .sort((a, b) => b.controlRoom - a.controlRoom || a.priority - b.priority || a.createdAt - b.createdAt);
  $('#queue').innerHTML = open.length ? open.map(card).join('') : '<div class="empty">No open incidents. Scan a QR poster or run the demo scenario.</div>';
  const done = S.incidents.filter((i) => i.status === 'resolved').reverse();
  $('#resolvedCount').textContent = done.length;
  $('#resolved').innerHTML = done.map((i) => `<div class="resolved-row" data-id="${i.id}"><b>${i.id}</b> · ${TYPE_LABEL[i.type]} · ${esc(zoneOf(i.zoneId).name)} · resolved in ${fmtDur(i.resolvedAt - i.createdAt)}
    <button class="ghost" data-act="timeline" style="padding:2px 8px;font-size:12px">${openTimelines.has(i.id) ? 'Hide' : 'Timeline'}</button>${openTimelines.has(i.id) ? timelineHtml(i) : ''}</div>`).join('');
  tickTimers();
}

function tickTimers() {
  $('#clock').textContent = new Date(clock.now()).toLocaleTimeString();
  for (const el of document.querySelectorAll('[data-deadline]')) {
    const left = Number(el.dataset.deadline) - clock.now();
    el.textContent = `⏱ ${countdown(Number(el.dataset.deadline), clock.now())} to ack`;
    el.classList.toggle('urgent', left < 10_000);
  }
}
setInterval(tickTimers, 250);

const run = (p) => p.catch((e) => toast(e.message));

document.addEventListener('click', (e) => {
  const zoneBtn = e.target.closest('[data-zone]');
  if (zoneBtn) return run(api(`/api/zones/${zoneBtn.dataset.zone}/scan`, { delta: Number(zoneBtn.dataset.delta) }));
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('[data-id]')?.dataset.id;
  if (btn.dataset.act === 'timeline') {
    openTimelines.has(id) ? openTimelines.delete(id) : openTimelines.add(id);
    return renderQueue();
  }
  if (btn.dataset.act === 'resolve') {
    const note = prompt(`Close ${id} from the control room. Note (optional):`);
    if (note !== null) run(api(`/api/incidents/${id}/resolve`, { note }));
  }
});

document.addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-act]');
  if (!sel || !sel.value) return;
  const id = sel.closest('[data-id]').dataset.id;
  if (sel.dataset.act === 'priority') run(api(`/api/incidents/${id}/priority`, { priority: Number(sel.value) }));
  if (sel.dataset.act === 'assign') run(api(`/api/incidents/${id}/assign`, { responderId: sel.value }));
  sel.blur();
});

$('#demo').onclick = () => run(api('/api/demo/scenario', {}).then(() => toast('Demo scenario started: 3 reports and a crowd surge at Food Court')));
$('#reset').onclick = () => { if (confirm('Reset the demo? This clears all incidents and restores headcounts.')) run(api('/api/demo/reset', {})); };
