import { api, esc, toast } from './common.js';

const $ = (s) => document.querySelector(s);
const zoneId = decodeURIComponent(location.pathname.split('/').pop());
let type = null;

api(`/api/zones/${encodeURIComponent(zoneId)}`)
  .then((z) => { $('#zone').textContent = z.name; $('#event').textContent = z.event; })
  .catch(() => { $('#main').innerHTML = '<section class="panel done"><div class="big">This QR code is not valid</div><p class="lede">Ask the nearest volunteer, or call 112 in an emergency.</p></section>'; });

$('#types').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-type]');
  if (!btn) return;
  type = btn.dataset.type;
  for (const b of document.querySelectorAll('#types button')) b.classList.toggle('on', b === btn);
  $('#send').disabled = false;
});

$('#send').addEventListener('click', async () => {
  $('#send').disabled = true;
  try {
    const r = await api('/api/reports', { zoneId, type, text: $('#text').value });
    $('#main').innerHTML = `<section class="panel done">
      <div class="tag"><b>SENT</b><span lang="hi">भेज दिया</span></div>
      <img src="/img/starburst.svg" alt="">
      <div class="big">${r.merged ? 'Help is already on the way' : 'Help is on the way'}</div>
      <p>${r.merged ? 'Others reported this too. Your report was added to it.' : 'The nearest responder has been alerted.'}</p>
      <p class="lede">Reference <b>${esc(r.id)}</b>, priority P${r.priority}</p>
      <p class="callout">Stay where it is safe. If anyone is in danger, call <a href="tel:112"><b>112</b></a>.</p>
      <p><a href="">Report something else</a></p></section>`;
  } catch (e) {
    toast(e.message);
    $('#send').disabled = false;
  }
});
