import test from 'node:test'; import assert from 'node:assert/strict';
import { Economy, openHours, shopKey, runTerms, MAX_STAKE, sells } from '../src/sim/economy.js'; import { money, currencyOf } from '../src/data/currency.js'; import { CATS } from '../src/data/businesses.js';
const cafe = { name: 'Moonbeans', cat: 'cafe' }, K = shopKey('Moonbeans', 40.7, -74), D0 = 24 * 20000;
test('shelves empty through the day and fill at the delivery', () => {
  const E = new Economy({}), r = E.round(cafe, D0 + 12), just = E.stock(cafe, K, r.last + 0.01), late = E.stock(cafe, K, r.next - 0.01), again = E.stock(cafe, K, r.next + 0.01);
  assert.ok(just.every((q) => q.left >= q.cap - 1)); assert.ok(late.every((q, i) => q.left < just[i].left)); assert.ok(again.every((q) => q.left >= q.cap - 1)); let prev = 1e9; for (let h = r.last; h < r.next; h += 0.5) { const n = E.stock(cafe, K, h)[0].left; assert.ok(n <= prev); prev = n; }
  let out = 0; for (let i = 0; i < 300; i++) { const s = { name: 'Shop ' + i, cat: 'grocery' }, q = E.round(s, D0); if (E.stock(s, 'x' + i, q.next - 0.1).some((x) => !x.left)) out++; } assert.ok(out > 5 && out < 200, String(out));
});
test('what you buy is gone, and scarce things cost more', () => {
  const E = new Economy({}), t = E.round(cafe, D0 + 12).last + 0.1, n = E.stock(cafe, K, t)[0].left; for (let i = 0; i < n; i++) assert.ok(E.buy(cafe, K, 0, t)); assert.equal(E.stock(cafe, K, t)[0].left, 0); assert.equal(E.buy(cafe, K, 0, t), false); assert.equal(E.price(4, 20, 20), 4); assert.ok(E.price(4, 1, 20) > 4.9);
  const back = new Economy(JSON.parse(JSON.stringify(E.s))); assert.equal(back.stock(cafe, K, t)[0].left, 0, 'saved');
});
test('a wrecked delivery leaves the shelves bare until someone brings goods', () => {
  const E = new Economy({}), t = E.round(cafe, D0 + 12).last + 0.1, full = E.stock(cafe, K, t)[0].left; E.lost(cafe, K, t); const bare = E.stock(cafe, K, t)[0].left; assert.ok(bare < full * 0.6, `${bare}/${full}`); E.bring(cafe, K, t, 8); assert.equal(E.stock(cafe, K, t)[0].left, Math.min(E.stock(cafe, K, t)[0].cap, bare + 8)); E.shut(K, t + 48); assert.ok(E.closed(K, t + 47) && !E.closed(K, t + 49));
});
test('shares pay by the open hour, never for more than the till holds, and nothing while shut', () => {
  const E = new Economy({}), t = E.round(cafe, D0 + 12).last + 0.1, q = E.stake(cafe, 840); assert.ok(q.price >= 40 && q.price < 1200, String(q.price)); for (let i = 0; i < MAX_STAKE; i++) assert.ok(E.invest(cafe, K, { lat: 40.7, lon: -74 }, t, 840)); assert.ok(!E.invest(cafe, K, { lat: 40.7, lon: -74 }, t, 840));
  const day = E.owed(t + 24, () => 0); assert.ok(day > 0 && day <= q.hour * MAX_STAKE * 12.6 + 0.01); assert.ok(E.owed(t + 1e6, () => 0) <= q.hour * MAX_STAKE * 72 + 0.01); const paid = E.collect(t + 1e6, () => 0); assert.ok(paid > 0); assert.equal(E.owed(t + 1e6, () => 0), 0);
  const S = new Economy({}); S.invest(cafe, K, { lat: 0, lon: 0 }, t, 840); S.shut(K, t + 30); assert.equal(S.owed(t + 24, () => 0), 0); assert.ok(S.sell(K) < q.price && S.sell(K) === 0);
});
test('opening hours, courier terms and what counts as a shop', () => { assert.equal(openHours('cafe', D0, D0 + 24), 12); assert.equal(openHours('convenience', D0, D0 + 24), 24); assert.ok(runTerms(600, 840, true).pay > runTerms(600, 840).pay && runTerms(600, 840, true).time < runTerms(600, 840).time); assert.ok(runTerms(600, 356).pay < runTerms(600, 840).pay); assert.ok(sells('cafe') && !sells('hospital') && !sells('worship') && !sells('bank')); });
test('prices are written the local way', () => { assert.equal(money(4.5, 840), '$4.50'); assert.equal(money(4.5, 392), '¥680'); assert.equal(money(4.5, 826), '£3.45'); assert.equal(money(4.5, 250), '€4.05'); assert.match(money(4.5, 704), /^₫1[01]\d,000$/); assert.equal(currencyOf(99999).sign, '$'); for (const c of Object.values(CATS)) for (const [, usd] of c.items) for (const n of [392, 356, 566, 414, 422]) assert.match(money(usd, n), /[1-9]/); });
