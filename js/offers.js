// Pure rules: camera reading in, what the kiosk shows out. No DOM, so tests can run it.

/** A reading counts only when it is complete, fresh and sure enough. Otherwise the normal menu shows. */
export function usable(d, cfg, now = Date.now()) {
  if (!d || !Number.isInteger(d.guests) || d.guests < 1) return null;
  if ((d.confidence ?? 1) < cfg.minConfidence) return null;
  const age = (now - Date.parse(d.at)) / 1000;
  if (!(age < cfg.maxAgeSec && age > -cfg.maxAgeSec)) return null;
  const kids = Math.min(d.kids || 0, d.guests);
  return { guests: d.guests, kids, adults: d.guests - kids, line: d.line || 0 };
}

const fits = (ctx, when) => Object.entries(when).every(([k, [lo, hi]]) => ctx[k] >= lo && ctx[k] <= hi);

/** @returns {{id,title,busy,known,items:{sku,qty}[],more:string[]}} */
export function plan(reading, cfg, now) {
  const seen = usable(reading, cfg, now);
  const ctx = seen || { guests: 1, kids: 0, adults: 1, line: 0 };
  // A child alone at the kiosk gets the normal menu, never a kids' offer.
  const o = cfg.offers.find((x) => fits(ctx, x.when)) || cfg.offers.at(-1);
  return {
    id: o.id, title: o.title, known: !!seen, busy: ctx.line >= cfg.busyLine, guests: ctx.guests, adults: ctx.adults, kids: ctx.adults ? ctx.kids : 0,
    items: o.items.map((i) => ({ sku: i.sku, qty: i.per ? Math.min(ctx[i.per], i.max) : 1 })),
    more: o.more,
  };
}

/**
 * Three offers for the page before the order, or none when the line is long.
 * cart: [{ sku, qty, cat, combo }]. Order of thought: is there food for everyone, can a dish become
 * a better one, then extras that fit this group and are not in the order yet.
 * @returns {{type:'add'|'combo'|'bigger', sku:string, qty:number, from?:string}[]}
 */
export function upsell(cart, p, cfg) {
  const u = cfg.upsell, out = [];
  if (p.busy || !cart.length) return out;
  const add = (o) => { if (out.length < 3 && !out.some((x) => x.sku === o.sku)) out.push({ type: 'add', qty: 1, ...o }); };
  const kidsFed = cart.filter((l) => l.cat === 'kids').reduce((n, l) => n + l.qty, 0);
  const fed = cart.reduce((n, l) => n + (u.serves[l.cat] || 0) * l.qty, 0);
  if (p.known) {
    // Food left over from the adults' dishes counts for the children too: a family set of three feeds three.
    const spare = Math.max(0, fed - p.adults), kids = Math.max(0, p.kids - kidsFed - spare), adults = Math.max(0, p.adults - fed);
    if (kids) add({ sku: u.kid, qty: Math.min(kids, 3) });
    if (adults) add({ sku: u.main, qty: Math.min(adults, 4) });
  }
  const up = cart.find((l) => l.combo);
  if (up) add({ type: 'combo', sku: up.combo, from: up.sku, qty: up.qty });
  const small = p.guests > 1 && cart.find((l) => u.bigger[l.sku]);
  if (small) add({ type: 'bigger', sku: u.bigger[small.sku], from: small.sku, qty: small.qty });
  const has = new Set(), kinds = { drinks: 'drink', hot: 'drink', sides: 'side', wings: 'side', sauces: 'sauce', desserts: 'sweet' };
  for (const l of cart) {
    if (kinds[l.cat]) has.add(kinds[l.cat]);
    if (l.cat === 'combo') ['drink', 'side', 'sauce'].forEach((k) => has.add(k));
  }
  const list = u.extras[p.id].filter((x) => !cart.some((l) => l.sku === x.sku));
  for (const x of [...list.filter((y) => !has.has(y.kind)), ...list.filter((y) => has.has(y.kind))]) add({ sku: x.sku, qty: x.per ? Math.max(1, Math.min(p[x.per], x.max)) : 1 });
  return out;
}
