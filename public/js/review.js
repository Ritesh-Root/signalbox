import { live, esc, fmtTime, fmtDur, timelineHtml, TYPE_LABEL } from './common.js';

const $ = (s) => document.querySelector(s);
const open = new Set();
let S = null;

live((s) => { S = s; render(); });

function render() {
  const sm = S.summary;
  $('#tiles').innerHTML = [
    [sm.total, 'Incidents'], [sm.reports, 'Reports received'], [sm.open, 'Still open'],
    [sm.avgAckS == null ? '–' : `${sm.avgAckS}s`, 'Avg. report → ack'],
    [sm.avgResolveS == null ? '–' : fmtDur(sm.avgResolveS * 1000), 'Avg. report → resolved'],
    [sm.escalated, 'Escalated'],
  ].map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('');
  const zone = (id) => S.zones.find((z) => z.id === id)?.name ?? id;
  $('#rows').innerHTML = S.incidents.length ? S.incidents.map((i) => `
    <tr data-id="${i.id}" style="cursor:pointer"><td><b>${i.id}</b></td><td><span class="badge b${i.priority}">P${i.priority}</span> ${TYPE_LABEL[i.type]}</td>
      <td>${esc(zone(i.zoneId))}</td><td>${fmtTime(i.createdAt)}</td><td>${fmtDur(i.ackAt && i.ackAt - i.createdAt)}</td>
      <td>${fmtDur(i.resolvedAt && i.resolvedAt - i.createdAt)}</td><td>${i.level ? `Level ${i.level}` : '–'}</td><td>${i.status}</td></tr>
    ${open.has(i.id) ? `<tr><td colspan="8">${timelineHtml(i)}</td></tr>` : ''}`).join('')
    : '<tr><td colspan="8" class="empty">No incidents yet.</td></tr>';
}

$('#rows').addEventListener('click', (e) => {
  const id = e.target.closest('tr[data-id]')?.dataset.id;
  if (!id) return;
  open.has(id) ? open.delete(id) : open.add(id);
  render();
});
