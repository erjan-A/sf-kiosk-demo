import { t, tr, setLang, getLang, LANGS } from './i18n.js';
import { readLive, writeTest } from './live.js';
import { plan, upsell } from './offers.js';

const $ = (s, r = document) => r.querySelector(s);
const [menu, cfg, look, scenes] = await Promise.all(['data/menu.json', 'data/offers.json', 'data/look.json', 'data/scenes.json'].map((u) => fetch(u, { cache: 'no-store' }).then((r) => r.json())));
const { sku, products, categories } = menu;
const esc = (s) => String(s).replace(/(\d) (?=[а-яa-z])/gi, '$1\u00a0').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0₸`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const fresh = () => ({ screen: 'start', type: 'here', cat: 'home', cart: [], plan: plan(null, cfg), up: null, nudges: 0, sheet: null, number: null });
let S = fresh();
let nextNumber = 101, wait = null;

/* ---------- small pieces ---------- */
const I = {
  forward: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  basket: '<path d="M3 10h18l-2 10H5zM7 10l3-6m7 6-3-6M9 14v2m6-2v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', here: '<path d="M4 18h16M6 18a6 6 0 0112 0M12 9V7"/>', togo: '<path d="M6 8h12l-1 12H7zM9 8V7a3 3 0 016 0v1"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10.5h18M7 14.5h3"/>', desk: '<path d="M4 20V10h16v10M7 10V5h10v5M10 14h4"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2M20 14v6h-6M20 14h-1"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', restart: '<path d="M5 12a7 7 0 107-7H7M10 2L7 5l3 3"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const pic = (img, cls = '') => (img ? `<img class="pic ${cls}" src="img/p/${img}.webp" alt="" draggable="false" decoding="async">` : `<span class="pic none ${cls}"></span>`);
const cut = (img) => `<img class="pic" src="img/cut/${img}.webp" alt="" draggable="false" decoding="async">`; // no background: these overlap
const logo = '<span class="logo" role="img" aria-label="SF"></span>';
const langs = () => `<div class="langs" role="group" aria-label="Язык, тіл, language">${LANGS.map(([id, n]) => `<button lang="${id}" data-a="lang" data-v="${id}" aria-pressed="${id === getLang()}">${n}</button>`).join('')}</div>`;
const serviceArt = {
  here: '<path d="M6 47h52l-5 6H11zM11 41a21 21 0 0 1 42 0M32 20v-6m-4 0h8M20 35a14 14 0 0 1 7-7"/>',
  togo: '<path d="M13 21h38l3 33H10zM23 26V15a9 9 0 0 1 18 0v11"/><path d="M30 34c-5-2-8 0-7 3 1 2 7 1 7 5 0 3-4 4-8 2m13 1V34h8m-8 5h6"/>',
};

/* ---------- prices and order lines ---------- */
const optPrice = (s, opts) => s.groups.reduce((n, g) => n + g.options.reduce((m, o) => m + o.price * (g.max > 1 ? opts[g.id]?.[o.id] || 0 : opts[g.id] === o.id ? 1 : 0), 0), 0);
const linePrice = (l) => (sku[l.sku].price + optPrice(sku[l.sku], l.opts)) * l.qty;
const packPrice = (l) => (S.type === 'togo' ? (sku[l.sku].pack?.price || 0) * l.qty : 0);
const packing = () => S.cart.reduce((n, l) => n + packPrice(l), 0);
const total = () => S.cart.reduce((n, l) => n + linePrice(l), 0) + packing();
const count = () => S.cart.reduce((n, l) => n + l.qty, 0);
const defaults = (id) => Object.fromEntries(sku[id].groups.map((g) => [g.id, g.max > 1 ? {} : g.default ?? null]));
const missing = (id, opts) => sku[id].groups.filter((g) => (g.max > 1 ? Object.values(opts[g.id] || {}).reduce((a, b) => a + b, 0) < g.min : g.min && !opts[g.id]));
const nameOf = (id) => sku[id].name;
const optsText = (id, opts) => sku[id].groups.flatMap((g) => (g.max > 1 ? g.options.filter((o) => opts[g.id]?.[o.id]).map((o) => `${o.name} × ${opts[g.id][o.id]}`) : g.options.filter((o) => o.id === opts[g.id]).map((o) => (g.id === 'sauce' && getLang() === 'ru' && !o.name.startsWith('Без ') ? `соус ${o.name.toLowerCase()}` : tr(o.name)))));
const same = (a, b) => a.sku === b.sku && JSON.stringify(a.opts) === JSON.stringify(b.opts);
function put(line) { const l = S.cart.find((x) => same(x, line)); if (l) l.qty += line.qty; else S.cart.push(line); }
const asCart = () => S.cart.map((l) => ({ sku: l.sku, qty: l.qty, cat: sku[l.sku].cat, combo: sku[l.sku].combo }));
function take(lines) { for (const x of lines) { const i = S.cart.findIndex((l) => same(l, x)); if (i >= 0 && (S.cart[i].qty -= x.qty) < 1) S.cart.splice(i, 1); } }

/* ---------- screens ---------- */
const screens = {
  start: () => `
    <section class="start${look.start ? ' has-art' : ''}">
      <header class="start-top">
        <img class="full-logo" src="img/logo-cream.svg" alt="SF" draggable="false">
        <h1>${t('slogan')}</h1>
      </header>
      <div class="start-photo" aria-hidden="true">
        ${look.start ? `<img class="art" src="img/art/${look.start}" alt="" fetchpriority="high" draggable="false">` : `<div class="table">${['415816', '414955', '413619', '415928', '415027', '413814'].map((id, i) => pic(sku[id].img, `t${i}`)).join('')}</div>`}
      </div>
      <div class="ask">
        <h2 id="service-title">${t('where')}</h2>
        <div class="two" role="group" aria-labelledby="service-title">
          ${['here', 'togo'].map((k) => `<button data-a="begin" data-v="${k}">
            <svg class="i" viewBox="0 0 64 64" aria-hidden="true">${serviceArt[k]}</svg>
            <span>${t(k)}</span>
          </button>`).join('')}
        </div>
        ${langs()}
      </div>
    </section>`,

  menu: () => `
    <section class="menu">
      <header class="top"><button class="bare" data-a="cat" data-v="home" aria-label="${t('home')}">${logo}</button>
        <h1>${S.cat === 'home' ? t(S.plan.busy ? 'quick' : 'menu') : tr(categories.find((c) => c.id === S.cat).name)}</h1>
        <button class="pill" data-a="restart">${icon('restart')}${t('restart')}</button></header>
      <nav class="rail" aria-label="${t('menu')}"><button data-a="cat" data-v="home" aria-current="${S.cat === 'home'}"><span class="ic">${icon('home')}</span>${t('home')}</button>
        ${categories.map((c) => `<button data-a="cat" data-v="${c.id}" aria-current="${S.cat === c.id}">${pic(c.img)}<span>${tr(c.name)}</span></button>`).join('')}</nav>
      <div class="shelf" id="shelf">${S.cat === 'home' ? home() : `<div class="grid">${products.filter((id) => sku[id].cat === S.cat).map(card).join('')}</div>`}</div>
      <footer class="bar" id="bar">${bar()}</footer>
    </section>`,

  upsell: () => `
    <section class="page up">
      <header class="top"><button class="pill" data-a="go" data-v="menu">${icon('back')}${t('backMenu')}</button>${logo}</header>
      <div class="scroll"><h1>${t('extras')}</h1><div class="suggestions">${S.up.map(upCard).join('')}</div></div>
      <footer class="bar">${basket()}<button class="go" data-a="go" data-v="cart">${t('toOrder')}${icon('forward')}</button></footer>
    </section>`,

  cart: () => `
    <section class="page">
      <header class="top"><button class="pill" data-a="go" data-v="menu">${icon('back')}${t('backMenu')}</button><h1>${t('order')}</h1><span class="chip">${icon(S.type)}${t(S.type)}</span></header>
      <div class="scroll">${S.cart.length ? `<ul class="lines">${S.cart.map(row).join('')}</ul>` : `<p class="void">${t('empty')}</p>`}</div>
      <footer class="sum">${sums()}<button class="go" data-a="go" data-v="pay" ${S.cart.length ? '' : 'disabled'}>${t('pay')} ${S.cart.length ? money(total()) : ''}</button></footer>
    </section>`,

  pay: () => `
    <section class="page pay">
      <header class="top"><button class="pill" data-a="go" data-v="${S.plan.busy ? 'menu' : 'cart'}">${icon('back')}${t(S.plan.busy ? 'backMenu' : 'order')}</button>${logo}</header>
      <div class="scroll">
        <p class="big">${money(total())}</p>
        <h1>${t('howPay')}</h1>
        <div class="ways">${[['card', 'card'], ['qr', 'qr'], ['desk', 'desk']].map(([k, i]) => `<button data-a="way" data-v="${k}">${icon(i)}<span>${t(k)}</span></button>`).join('')}</div>
        ${S.plan.busy ? `<ul class="lines small">${S.cart.map(row).join('')}</ul>` : ''}
      </div>
      ${S.plan.busy && packing() ? `<footer class="sum">${sums()}</footer>` : ''}
    </section>`,

  wait: () => `
    <section class="page wait"><img class="full-logo" src="img/logo-cream.svg" alt="SF"><p class="big">${money(total())}</p>
      ${S.way === 'qr' ? '<div class="qr"><img src="img/demo-qr.svg" alt="QR"></div>' : `<div class="tap" aria-hidden="true">${icon('card')}<i></i><i></i><i></i></div>`}
      <h1>${t(S.way === 'qr' ? 'qrGo' : 'cardGo')}</h1>
      <button class="pill large" data-a="go" data-v="pay">${t('other')}</button></section>`,

  done: () => `
    <section class="done"><img class="full-logo" src="img/logo-cream.svg" alt="SF">
      <div class="ticket"><p>${t(S.way === 'desk' ? 'number' : 'paid')}</p><strong>${S.number}</strong><p>${t(S.way === 'desk' ? 'deskCall' : 'call')}</p></div>
      <button class="pill large" data-a="reset">${t('again')}</button></section>`,
};

function home() {
  const p = S.plan, offer = p.items;
  const price = offer.reduce((n, i) => n + sku[i.sku].price * i.qty, 0);
  const shots = offer.flatMap((i) => Array(Math.min(i.qty, 2)).fill(sku[i.sku].img)).slice(0, 3);
  const what = offer.length === 1 && offer[0].qty === 1 ? t(`${p.title}Text`) : offer.map((i) => `${i.qty} × ${nameOf(i.sku)}`).join(', ');
  const art = look[p.id];
  const hero = `<article class="hero ${art ? 'has-art' : `n${shots.length}`}"><button class="hit" data-a="offer" aria-label="${t(p.title)}, ${money(price)}"></button>
      <div><h2>${t(p.title).replace(' с ', ' с ')}</h2><p>${esc(what)}</p><span class="buy">${icon('plus')}${t('add')} <b>${money(price)}</b></span></div>
      ${art ? `<img class="art" src="img/art/${art}" alt="">` : `<div class="shots">${shots.map(cut).join('')}</div>`}</article>`;
  const list = p.busy
    ? `<div class="grid">${cfg.quick.map(card).join('')}</div>`
    : `<div class="wide">${p.more.map((id) => `<button class="slab" data-a="sheet" data-sku="${id}">${pic(sku[id].img)}<span><b>${esc(sku[id].name)}</b><em>${money(sku[id].price)}</em></span></button>`).join('')}</div>
       <h2>${t('signature')}</h2><div class="grid signature">${products.filter((id) => sku[id].cat === 'shaurma').map(card).join('')}</div>`;
  return hero + list;
}

// These wide photos have white space above and below the dish in the square source.
const photoClass = (s) => s.cat === 'shaurma' && /^Шаурма (?!в (?:лепёшке|багете))/.test(s.name) ? 'wrap-shot' : '';

function card(id) {
  const s = sku[id], name = esc(s.name);
  const quick = !missing(id, defaults(id)).length;
  return `<article class="card"><button class="hit" data-a="sheet" data-sku="${id}" aria-label="${name}"></button>${pic(s.img, photoClass(s))}
    <h3>${name}</h3><div class="foot"><b>${money(s.price)}</b>
    <button class="add" data-a="${quick ? 'quick' : 'sheet'}" data-sku="${id}" aria-label="${t('add')}: ${name}">${icon('plus')}</button></div></article>`;
}
function upCard(o, i) {
  const s = sku[o.sku], swap = o.type !== 'add', price = (s.price - (swap ? sku[o.from].price : 0)) * o.qty, on = !!o.lines;
  const name = o.type === 'combo' ? t('makeCombo') : o.type === 'bigger' ? t('bigger') : `${o.qty > 1 ? `${o.qty} × ` : ''}${s.name}`;
  const text = o.type === 'combo' ? t('comboWith') : o.type === 'bigger' ? nameOf(o.sku) : o.sku === cfg.upsell.kid ? t('kidText') : o.sku === cfg.upsell.main ? t('offerSoloText') : '';
  const action = on ? t('undo') : t('add');
  return `<article class="up-card" ${on ? 'data-on' : ''}>${pic(s.img)}<div><h2>${esc(name)}</h2>${text ? `<p>${esc(text)}</p>` : ''}
    <div class="up-foot"><div class="up-price"><b>${swap ? '+' : ''}${money(price)}</b>${on ? `<span>${icon('check')}${t('added')}</span>` : ''}</div>
      <button data-a="up" data-i="${i}" aria-label="${action}: ${esc(name)}">
        ${icon(on ? 'restart' : 'plus')}${action}
      </button>
    </div></div></article>`;
}
const stepper = (a, i, n, min = 0) => `<div class="step"><button data-a="${a}" data-i="${i}" data-d="-1" aria-label="${t('less')}" ${n <= min ? 'disabled' : ''}>${icon('minus')}</button><output>${n}</output><button data-a="${a}" data-i="${i}" data-d="1" aria-label="${t('more')}" ${n >= 20 ? 'disabled' : ''}>${icon('plus')}</button></div>`;
function row(l, i) {
  const sub = optsText(l.sku, l.opts).join(', '), can = sku[l.sku].groups.length;
  return `<li>${pic(sku[l.sku].img)}<div><h3>${esc(nameOf(l.sku))}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}${can ? `<button class="edit" data-a="edit" data-i="${i}">${t('edit')}</button>` : ''}</div>${stepper('qty', i, l.qty)}<b>${money(linePrice(l))}</b></li>`;
}
const sums = () => `<dl>${packing() ? `<div><dt>${t('packing')}</dt><dd>${money(packing())}</dd></div>` : ''}<div class="t"><dt>${t('total')}</dt><dd>${money(total())}</dd></div></dl>`;
function bar() {
  if (!S.cart.length) return `<p class="void">${icon('basket')}${t('empty')}</p><span class="chip">${icon(S.type)}${t(S.type)}</span>`;
  return `${basket()}
    <button class="go" data-a="go" data-v="${S.plan.busy ? 'pay' : 'cart'}">${t(S.plan.busy ? 'pay' : 'toOrder')}${icon('forward')}</button>`;
}
function basket() {
  const shots = [...new Set(S.cart.map((l) => sku[l.sku].img))].slice(-4);
  return `<div class="stack" id="basket">${shots.map((s) => pic(s)).join('')}<span class="n">${count()}</span></div><div class="bar-sum"><span>${t('total')}</span><strong>${money(total())}</strong></div>`;
}

/* ---------- the choice sheet: one dish, or a set of several ---------- */
function openSheet(parts, extra = {}) { S.sheet = { parts, qty: 1, nag: false, ...extra }; drawSheet(true); }
const part = (id, opts, n) => ({ sku: id, opts: opts || defaults(id), n });
function sheetHtml() {
  const s = S.sheet, set = s.parts.length > 1, p0 = s.parts[0], one = sku[p0.sku];
  const price = s.parts.reduce((n, p) => n + sku[p.sku].price + optPrice(sku[p.sku], p.opts), 0) * s.qty;
  const need = s.parts.flatMap((p, i) => missing(p.sku, p.opts).map((g) => ({ i, g })));
  const head = set
    ? `<div class="s-head"><h2 id="s-t">${t(s.title)}</h2></div>`
    : `<div class="s-head product"><div class="plate">${pic(one.img, photoClass(one))}</div><h2 id="s-t">${esc(nameOf(p0.sku))}</h2>${one.desc ? `<p>${esc(one.desc)}</p>` : ''}</div>`;
  return `<div class="veil" data-a="shut"></div><section class="sheet${set ? ' set' : ''}" role="dialog" aria-modal="true" aria-labelledby="s-t">
    <button class="x" data-a="shut" aria-label="${t('close')}">${icon('close')}</button>
    <div class="s-body">${head}${s.parts.map((p, i) => partHtml(p, i, set)).join('')}${!set ? comboHtml(p0) : ''}</div>
    <footer class="s-foot">${stepper('sqty', 0, s.qty, 1)}<button class="go" data-a="take">${need.length && s.nag ? `${t('choose')}: ${tr(need[0].g.label).toLowerCase()}` : `${t(s.edit != null ? 'save' : 'add')} ${money(price)}`}</button></footer></section>`;
}
function partHtml(p, i, set) {
  const s = sku[p.sku];
  const groups = s.groups.map((g) => (g.max > 1 ? counts(g, p, i) : choice(tr(g.label), g.options.map((o) => ({ attr: `data-a="opt" data-i="${i}" data-g="${g.id}" data-v="${o.id}"`, on: p.opts[g.id] === o.id, name: tr(o.name), note: o.price ? diff(o.price) : '' })), S.sheet.nag && !p.opts[g.id] && `n${i}${g.id}`)));
  const body = groups.join('');
  if (!set) return body;
  const must = s.groups.filter((g) => g.max === 1 && !g.default), line = optsText(p.sku, p.opts).join(', ');
  const ask = must.map((g) => groups[s.groups.indexOf(g)]).join('');
  return `<div class="part">${pic(s.img)}<div><div class="p-top"><div><h3>${esc(s.name)}</h3><p>${esc(line)}</p></div>${p.open || !groups.length ? '' : `<button class="pill" data-a="open" data-i="${i}">${t('edit')}</button>`}</div>${p.open ? body : ask}</div></div>`;
}
const diff = (n) => `${n > 0 ? '+' : '−'}${money(Math.abs(n))}`;
const choice = (label, opts, nag) => `<fieldset class="${nag ? 'nag' : ''}"><legend>${esc(label)}</legend><div class="opts c${opts.length < 4 ? opts.length : opts.length === 4 ? 2 : 3}">${opts.map((o) => `<button ${o.attr} aria-pressed="${!!o.on}" ${o.off ? 'disabled' : ''}>${esc(o.name)}${o.note ? `<small>${o.note}</small>` : ''}</button>`).join('')}</div></fieldset>`;
function counts(g, p, i) {
  const have = p.opts[g.id] || {}, sum = Object.values(have).reduce((a, b) => a + b, 0);
  return `<fieldset class="${S.sheet.nag && sum < g.min ? 'nag' : ''}"><legend>${esc(tr(g.label))} <small>${sum < g.min ? `${t('left')}: ${g.min - sum}` : ''}</small></legend><ul class="count">${g.options.map((o) => `<li><span>${esc(o.name)}</span><div class="step"><button data-a="cnt" data-i="${i}" data-g="${g.id}" data-v="${o.id}" data-d="-1" aria-label="${t('less')}" ${have[o.id] ? '' : 'disabled'}>${icon('minus')}</button><output>${have[o.id] || 0}</output><button data-a="cnt" data-i="${i}" data-g="${g.id}" data-v="${o.id}" data-d="1" aria-label="${t('more')}" ${sum >= g.max ? 'disabled' : ''}>${icon('plus')}</button></div></li>`).join('')}</ul></fieldset>`;
}
function comboHtml(p) {
  const up = sku[p.sku].combo;
  if (S.sheet.plain) return `<button class="combo back" data-a="uncombo">${t('noCombo')}</button>`;
  if (!up || S.plan.busy || S.sheet.edit != null) return '';
  return `<button class="combo" data-a="combo" data-sku="${up}">${pic(sku[up].img)}<span><b>${t('makeCombo')}</b>${t('comboWith')}</span><em>+${money(sku[up].price - sku[p.sku].price)}</em></button>`;
}
function drawSheet(enter) {
  const box = $('#layer'), y = $('.s-body', box)?.scrollTop || 0;
  box.innerHTML = S.sheet ? sheetHtml() : '';
  $('#stage').inert = !!S.sheet;
  if (!S.sheet) return;
  if (enter) { box.firstElementChild.classList.add('in'); $('.sheet', box).classList.add('in'); $('.x', box).focus({ preventScroll: true }); } else $('.s-body', box).scrollTop = y;
}
function dialog(title, text, yes, no, id) {
  $('#stage').inert = true;
  $('#layer').innerHTML = `<div class="veil in"></div><section class="ask-box in" role="alertdialog" aria-modal="true" aria-labelledby="d-t"><h2 id="d-t">${title}</h2><p>${text}</p><div class="two"><button class="pill large" data-a="${no[1]}">${no[0]}</button><button class="go" data-a="${yes[1]}">${yes[0]}</button></div></section>`;
  S.dialog = id; $('#layer .go').focus({ preventScroll: true });
}

/* ---------- drawing ---------- */
function draw(keep) {
  const y = keep ? [$('.shelf')?.scrollTop, $('.rail')?.scrollTop, $('.scroll')?.scrollTop] : [0, $('.rail')?.scrollTop, 0];
  const stage = $('#stage'), was = stage.dataset.screen;
  stage.dataset.screen = S.screen; stage.innerHTML = screens[S.screen]();
  if (was && was !== S.screen && !calm.matches) stage.firstElementChild.classList.add('enter');
  if ($('.shelf')) $('.shelf').scrollTop = y[0] || 0;
  if ($('.scroll')) $('.scroll').scrollTop = y[2] || 0;
  if ($('.rail')) { $('.rail').scrollTop = y[1] || 0; $('.rail [aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }
}
function go(screen) {
  clearTimeout(wait); S.screen = screen; draw();
  if (screen === 'wait') wait = setTimeout(finish, S.way === 'qr' ? 6000 : 3500);
  if (screen === 'done') wait = setTimeout(reset, 12000);
}

/* The big offer shakes to catch the eye: a second after the menu opens, then every 5 s, four times at most.
   It stops for good once the guest has something in the order, and never moves under a finger or an open window. */
let shake = null;
function nudge() {
  clearTimeout(shake);
  shake = setTimeout(() => {
    if (S.cart.length || S.nudges >= 4) return;
    const h = S.screen === 'menu' && S.cat === 'home' && !S.sheet && !S.dialog && !calm.matches && Date.now() - last > 900 && $('.hero');
    if (h && $('.shelf').scrollTop < h.offsetHeight / 2) {
      S.nudges++;
      const x = [0, -1, 1, -1, 1, -.7, .7, -.35, 0]; // rem and degrees
      h.animate(x.map((n) => ({ transform: `translateX(${n}rem) rotate(${n * .9}deg)` })), { duration: 620, easing: 'ease-in-out' });
    }
    nudge();
  }, S.nudges ? 5000 : 1100);
}
function finish() { S.number = nextNumber++; go('done'); }
function reset() { clearTimeout(wait); S = fresh(); setLang('ru'); shut(); draw(); preload(); }
function shut() { S.sheet = null; S.dialog = null; $('#layer').innerHTML = ''; $('#stage').inert = false; }
function added(from) {
  $('#bar').innerHTML = bar();
  $('#say').textContent = `${t('total')} ${money(total())}`;
  const to = $('#basket'), img = from?.closest('.card,.hero,.sheet,.slab')?.querySelector('.pic');
  if (!to || !img || calm.matches) return;
  const a = img.getBoundingClientRect(), z = to.getBoundingClientRect(), f = img.cloneNode();
  f.className = 'fly'; Object.assign(f.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(f);
  f.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${z.left - a.left}px,${z.top - a.top}px) scale(${Math.max(0.12, z.height / a.height)})`, opacity: 0.4 }], { duration: 420, easing: 'cubic-bezier(.5,0,.8,.6)' }).finished.finally(() => f.remove());
}

/* ---------- actions ---------- */
const act = {
  async begin(d, el) {
    if (S.starting) return;
    S.starting = true; S.type = d.v; el.setAttribute('aria-busy', 'true');
    // The tap asks the camera system. Its answer sets the offers in the menu, the offer page and quick order.
    // One answer per guest: the menu does not change under their hands later. No answer in waitMs: the normal menu.
    S.plan = plan(await readLive(cfg.waitMs), cfg);
    S.starting = false; go('menu'); nudge();
    parent !== window && parent.postMessage({ sfKiosk: 'plan', plan: S.plan }, location.origin);
  },
  lang(d) {
    setLang(d.v);
    draw(true);
    $('.langs [aria-pressed=true]').focus({ preventScroll: true });
  },
  cat(d) { S.cat = d.v; draw(); },
  go(d) {
    // The offers come once, on the way to the order. Coming back from the menu goes straight to it.
    if (d.v === 'cart' && S.screen === 'menu' && !S.up) { S.up = upsell(asCart(), S.plan, cfg); if (S.up.length) return go('upsell'); }
    go(d.v);
  },
  up(d) {
    const o = S.up[d.i];
    if (o.lines) { take(o.lines); if (o.was) put(o.was); o.lines = o.was = null; return draw(true); }
    if (o.type === 'add') {
      if (missing(o.sku, defaults(o.sku)).length) return openSheet(Array.from({ length: o.qty }, () => part(o.sku)), { title: 'kidText', up: o });
      o.lines = [{ sku: o.sku, opts: defaults(o.sku), qty: o.qty }];
    } else { // the better dish takes the place of the one in the order
      const l = S.cart.find((x) => x.sku === o.from); if (!l) return;
      o.was = { ...l }; o.lines = [{ sku: o.sku, opts: defaults(o.sku), qty: l.qty }]; take([o.was]);
    }
    o.lines.forEach((l) => put({ ...l })); draw(true);
  },
  sheet(d) { openSheet([part(d.sku)]); },
  offer() {
    const it = S.plan.items;
    if (it.length === 1 && it[0].qty === 1) return openSheet([part(it[0].sku)]);
    openSheet(it.flatMap((i) => Array.from({ length: i.qty }, () => part(i.sku))), { title: S.plan.title });
  },
  quick(d, el) { if (missing(d.sku, defaults(d.sku)).length) return openSheet([part(d.sku)]); put({ sku: d.sku, opts: defaults(d.sku), qty: 1 }); added(el); },
  edit(d) { const l = S.cart[d.i]; openSheet([part(l.sku, structuredClone(l.opts))], { qty: l.qty, edit: +d.i }); },
  open(d) { S.sheet.parts[d.i].open = true; drawSheet(); },
  opt(d) { S.sheet.parts[d.i].opts[d.g] = d.v; drawSheet(); },
  cnt(d) { const o = S.sheet.parts[d.i].opts[d.g]; o[d.v] = (o[d.v] || 0) + +d.d; drawSheet(); },
  sqty(d) { S.sheet.qty = Math.max(1, S.sheet.qty + +d.d); drawSheet(); },
  combo(d) { S.sheet.plain = S.sheet.parts[0]; S.sheet.parts = [part(d.sku)]; drawSheet(); $('.s-body').scrollTop = 0; },
  uncombo() { S.sheet.parts = [S.sheet.plain]; S.sheet.plain = null; drawSheet(); },
  take(d, el) {
    const s = S.sheet;
    if (s.parts.some((p) => missing(p.sku, p.opts).length)) { s.nag = true; drawSheet(); $('.nag')?.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); return; }
    if (s.edit != null) { const p = s.parts[0]; S.cart.splice(s.edit, 1); const at = s.edit, line = { sku: p.sku, opts: p.opts, qty: s.qty }; if (S.cart.some((x) => same(x, line))) put(line); else S.cart.splice(at, 0, line); shut(); return draw(true); }
    for (const p of s.parts) put({ sku: p.sku, opts: p.opts, qty: s.qty });
    if (s.up) { s.up.lines = s.parts.map((p) => ({ sku: p.sku, opts: p.opts, qty: s.qty })); shut(); return draw(true); }
    added(el); shut();
  },
  shut() { shut(); },
  qty(d) { const l = S.cart[d.i]; l.qty += +d.d; if (l.qty < 1) S.cart.splice(d.i, 1); if (!S.cart.length && S.screen === 'pay') return go('menu'); draw(true); },
  way(d) { S.way = d.v; if (d.v === 'desk') finish(); else go('wait'); },
  restart() { if (S.cart.length) dialog(t('restartQ'), t('restartT'), [t('keep'), 'shut'], [t('clear'), 'reset'], 'restart'); else reset(); },
  reset() { reset(); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b.dataset, b); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (S.sheet || S.dialog)) shut(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.sfKiosk === 'reset') reset(); });

/* ---------- presenter: hold the SF logo on the start screen to pick a test scene ---------- */
let hold = 0;
document.addEventListener('pointerdown', (e) => { if (S.screen === 'start' && e.target.closest('.full-logo')) hold = setTimeout(async () => {
  const now = await readLive(cfg.waitMs, true);
  $('#stage').inert = true; S.dialog = 'scene';
  $('#layer').innerHTML = `<div class="veil in" data-a="shut"></div><section class="ask-box in" role="dialog" aria-modal="true" aria-labelledby="d-t"><h2 id="d-t">Кто у киоска</h2><div class="scene">${scenes.map((s) => `<button data-a="scene" data-v="${s.id}" aria-pressed="${s.data ? now?.source === 'scene' && ['guests', 'kids', 'line'].every((k) => now[k] === s.data[k]) : now?.source !== 'scene'}">${s.name}</button>`).join('')}</div></section>`;
}, 1200); });
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => clearTimeout(hold));
act.scene = async (d) => { await writeTest(scenes.find((s) => s.id === d.v).data); shut(); };

/* ---------- nobody there: warn at 50 s, start over at 60 s ---------- */
let last = Date.now();
for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(ev, (e) => { last = Date.now(); if (S.dialog === 'idle' && !e.target.closest?.('.ask-box')) shut(); }, { passive: true, capture: true });
setInterval(() => {
  if (['start', 'wait', 'done'].includes(S.screen)) { last = Date.now(); return; }
  const left = 60 - Math.floor((Date.now() - last) / 1000);
  if (left <= 0) return reset();
  if (left <= 10) { if (S.dialog !== 'idle') { S.sheet = null; dialog(t('idleQ'), `${t('idleT')} <b id="left">${left}</b> ${t('sec')}`, [t('keep'), 'shut'], [t('restart'), 'reset'], 'idle'); } else $('#left').textContent = left; }
}, 500);

/* ---------- photos are ready before the first tap ---------- */
function preload() {
  if (!preload.all) { preload.all = [...new Set([...categories.map((c) => c.img), ...Object.values(sku).map((s) => s.img)])]; const next = () => { const i = preload.all.shift(); if (i) { const im = new Image(); im.onload = im.onerror = () => setTimeout(next, 20); im.src = `img/p/${i}.webp`; } }; setTimeout(() => { next(); next(); }, 1500); }
  for (const id of [...new Set([...cfg.offers.flatMap((o) => [...o.items.map((i) => i.sku), ...o.more]), ...cfg.quick])]) new Image().src = `img/p/${sku[id].img}.webp`;
  new Image().src = 'img/demo-qr.svg';
  for (const o of cfg.offers) for (const i of o.items) new Image().src = `img/cut/${sku[i.sku].img}.webp`; }
setLang('ru'); draw(); preload();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
