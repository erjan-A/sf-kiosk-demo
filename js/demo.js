// Presenter page: pick who stands at the kiosk and see the JSON and the result. On a phone only the controls show.
import { readLive, writeTest, hasServer, KIOSK } from './live.js';
import { plan } from './offers.js';
import { t } from './i18n.js';

const $ = (s) => document.querySelector(s);
const [cfg, scenes] = await Promise.all(['data/offers.json', 'data/scenes.json'].map((u) => fetch(u, { cache: 'no-store' }).then((r) => r.json())));
const FIELDS = [['guests', 'Гости у киоска', 12], ['kids', 'Из них дети', 12], ['line', 'Людей в очереди', 30]];
let now = null, busy = false;

$('#k').src = `./?kiosk=${KIOSK}`;
$('#url').textContent = `POST ${new URL(`kiosks/${KIOSK}/guests`, location.href)}`;
if (!(await hasServer())) { document.body.classList.add('solo'); $('#url').remove(); }
$('#scenes').innerHTML = scenes.map((s) => `<button data-s="${s.id}">${s.name}</button>`).join('');
$('#steps').innerHTML = FIELDS.map(([k, n]) => `<div><span>${n}</span><button data-k="${k}" data-d="-1" aria-label="Меньше: ${n}">−</button><output id="o-${k}"></output><button data-k="${k}" data-d="1" aria-label="Больше: ${n}">+</button></div>`).join('');

function show() {
  const d = now, cam = d?.source !== 'scene', p = plan(d, cfg, d ? Date.parse(d.at) : undefined);
  const { source, ...shown } = d || {};
  $('#json').textContent = d ? JSON.stringify(shown, null, 2) : 'null';
  for (const b of document.querySelectorAll('[data-s]')) {
    const s = scenes.find((x) => x.id === b.dataset.s).data;
    b.setAttribute('aria-pressed', s ? !cam && FIELDS.every(([k]) => d[k] === s[k]) : cam);
  }
  for (const [k, , max] of FIELDS) {
    $(`#o-${k}`).textContent = d ? d[k] : '–';
    const lim = k === 'kids' ? d?.guests ?? 0 : max;
    document.querySelector(`[data-k=${k}][data-d="1"]`).disabled = (d?.[k] ?? 0) >= lim;
    document.querySelector(`[data-k=${k}][data-d="-1"]`).disabled = !d || d[k] <= (k === 'guests' ? 1 : 0);
  }
  const first = `Первое предложение: «${t(p.title)}».`;
  $('#says').textContent = !d ? 'Когда гость нажмёт «Здесь» или «С собой», киоск спросит камеру. Если ответа нет, будет обычное меню.' : !p.known ? `Обычное меню. ${first}` : p.busy ? `Быстрый заказ в одно касание и сразу оплата, без страницы допродаж. ${first}` : `${first} Перед заказом ещё три: под гостей и под корзину.`;
}
async function set(d) {
  busy = true;
  await writeTest(d); now = await readLive(1500, true); show();
  $('#k').contentWindow?.postMessage({ sfKiosk: 'reset' }, location.origin); // the next guest walks up
  busy = false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || busy) return;
  if (b.dataset.s) return set(scenes.find((x) => x.id === b.dataset.s).data);
  const base = now || { guests: 1, kids: 0, line: 0 }, n = { guests: base.guests, kids: base.kids, line: base.line };
  if (now) n[b.dataset.k] += +b.dataset.d; else n[b.dataset.k] = Math.max(n[b.dataset.k], +b.dataset.d);
  n.kids = Math.min(n.kids, n.guests);
  set(n);
});
// Real camera readings show here too as they arrive.
setInterval(async () => { if (busy || document.hidden) return; const d = await readLive(900, true); if (busy) return; now = d; show(); }, 1000);
now = await readLive(1500, true); show();
