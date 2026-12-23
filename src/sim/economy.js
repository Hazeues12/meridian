// Shops that run out of things. Every shop has shelves that empty through its opening hours and fill when the delivery comes; when little is left the
// price goes up, and when a delivery never arrives there is nothing to sell. It follows from the shop and the clock, so only what you changed is saved:
// what you bought, deliveries that were wrecked or that you brought yourself, shops that are closed for repairs, and the shares you own.
import { CATS, PUBLIC, isOpen, seedOf, priceLevel } from '../data/businesses.js';
const H = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
export const STAKE = 0.1, MAX_STAKE = 5; // tenths of a shop, half at most
/** Hours a shop is open between two moments (hours since the start of the calendar, local time). */
export function openHours(cat, from, to) { let n = 0; for (let h = Math.floor(from); h < to; h++) if (isOpen(cat, ((h % 24) + 24) % 24)) n += Math.min(to, h + 1) - Math.max(from, h); return n; }
export const sells = (cat) => !!CATS[cat]?.items.length && !PUBLIC.has(cat);
export const shopKey = (name, lat, lon) => `${seedOf(name).toString(36)}@${lat.toFixed(3)},${lon.toFixed(3)}`;

export class Economy {
  constructor(st) { const s = st && typeof st === 'object' ? st : {}; for (const k of ['shops', 'owned', 'shut']) if (!s[k] || typeof s[k] !== 'object') s[k] = {}; s.runs = fin(s.runs); s.earned = fin(s.earned); this.s = s; }
  /** The delivery round: { every, at, k, last, next } with times in hours. */
  round(shop, now) { const s = seedOf(shop.name), every = 24 * (1 + (s % 3)), at = 5 + ((s >>> 4) % 9), k = Math.floor((now - at) / every); return { every, k, last: k * every + at, next: (k + 1) * every + at }; }
  /** What is on the shelf: [{ left, cap }] for each thing the shop sells. */
  stock(shop, key, now) {
    const r = this.round(shop, now), rec = this.s.shops[key], s = seedOf(shop.name); let from = r.last; const extra = rec?.got?.[0] === r.k ? rec.got[1] : 0, missed = rec?.miss === r.k; if (missed) from -= r.every;
    const sold = openHours(shop.cat, from, now), all = Math.max(1, openHours(shop.cat, r.last, r.next));
    return CATS[shop.cat].items.map((_, i) => { const cap = 14 + Math.floor(H(s + i * 31) * 26), pace = 0.55 + H(s + i * 57 + r.k * 13) * 0.6, bought = rec?.k === r.k ? rec.b?.[i] ?? 0 : 0; return { cap, left: Math.max(0, Math.min(cap, Math.round(cap * (1 - (sold / all) * pace)) + extra) - bought) }; }); // a good week sells out before the truck comes
  }
  /** US-dollar price: dearer when the shelf is nearly empty. */
  price(usd, left, cap) { const f = left / cap; return usd * (f < 0.3 ? 1 + (0.3 - f) : 1); }
  buy(shop, key, i, now) { const r = this.round(shop, now); if (!this.stock(shop, key, now)[i]?.left) return false; const rec = this._rec(key); if (rec.k !== r.k) { rec.k = r.k; rec.b = []; } rec.b[i] = (rec.b[i] || 0) + 1; return true; }
  _rec(key) { const S = this.s.shops, r = (S[key] ??= {}); const all = Object.keys(S); if (all.length > 160) for (const k of all.slice(0, 30)) if (k !== key && !this.s.owned[k]) delete S[k]; return r; }
  /** The truck was wrecked: this round's goods never came. */
  lost(shop, key, now) { this._rec(key).miss = this.round(shop, now).k; }
  /** Goods brought by hand (or by a truck after a wrecked one). */
  bring(shop, key, now, n = 10) { const r = this._rec(key), k = this.round(shop, now).k; r.got = [k, (r.got?.[0] === k ? r.got[1] : 0) + n]; if (r.miss === k && n >= 10) delete r.miss; }
  /** Closed for repairs until an hour. */
  shut(key, until) { this.s.shut[key] = Math.max(until, this.s.shut[key] ?? 0); }
  closed(key, now) { const t = this.s.shut[key]; if (t === undefined) return false; if (now >= t) { delete this.s.shut[key]; return false; } return true; }

  /** What a tenth of the shop costs, and earns in an hour that it is open (US$). A shop pays for itself in about two days of trading. */
  stake(shop, country) { const base = Math.max(3, ...CATS[shop.cat].items.map((i) => i[1])) ** 0.45 * 190, s = seedOf(shop.name), P = priceLevel(country), price = Math.round((base * P * (0.8 + H(s + 5) * 0.5)) / 10) * 10; return { price: Math.max(40, price), hour: Math.max(40, price) / 30 }; }
  invest(shop, key, where, now, country) { const o = this.s.owned[key]; if (o && o.n >= MAX_STAKE) return false; if (o) { this._accrue(o, key, now); o.n++; } else this.s.owned[key] = { name: shop.name, cat: shop.cat, lat: +where.lat.toFixed(5), lon: +where.lon.toFixed(5), country, n: 1, t: now, due: 0, hour: this.stake(shop, country).hour }; return true; }
  _accrue(o, key, now) { const from = Math.max(o.t, now - 96); let hours = openHours(o.cat, from, now); const t = this.s.shut[key]; if (t > from) hours -= openHours(o.cat, from, Math.min(now, t)); const shop = { name: o.name, cat: o.cat }, st = this.stock(shop, key, now), full = st.reduce((q, x) => q + (x.left ? 1 : 0), 0) / (st.length || 1); o.due = Math.min(o.hour * o.n * 72, o.due + Math.max(0, hours) * o.hour * o.n * (0.35 + 0.65 * full)); o.t = now; }
  /** Your share of every till, paid out. offset(o): that place's hours ahead of UTC. */
  owed(utc, offset) { let sum = 0; for (const [k, o] of Object.entries(this.s.owned)) { this._accrue(o, k, utc + offset(o)); sum += o.due; } return sum; }
  collect(utc, offset) { const sum = Math.floor(this.owed(utc, offset)); for (const o of Object.values(this.s.owned)) o.due = 0; this.s.earned += sum; return sum; }
  sell(key, country) { const o = this.s.owned[key]; if (!o) return 0; delete this.s.owned[key]; return Math.round(this.stake(o, country ?? o.country).price * o.n * 0.8) + Math.floor(o.due); }
}

/** A courier run between two shops: what it pays and how long you have. metres: along the straight line. */
export const runTerms = (metres, country, rushed = false) => ({ pay: Math.round((9 + metres * 0.02) * Math.max(0.5, priceLevel(country)) * (rushed ? 1.7 : 1)), time: Math.round((rushed ? 25 : 60) + metres / (rushed ? 9 : 5)) });
