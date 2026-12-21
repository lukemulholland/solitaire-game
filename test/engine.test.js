// node --test test/*.test.js
const test = require('node:test'), assert = require('node:assert'), K = require('../engine.js');
const all = s => [...s.deck, ...s.t.flatMap(p => [...p.d, ...p.u]), ...s.f.flatMap((n, q) => Array.from({ length: n }, (_, r) => q * 13 + r))].sort((a, b) => a - b);
const full = Array.from({ length: 52 }, (_, i) => i);

test('a deal is a proper Klondike layout', () => {
  const s = K.deal(7, 1);
  assert.deepEqual(all(s), full); assert.equal(s.deck.length, 24);
  s.t.forEach((p, i) => { assert.equal(p.d.length, i); assert.equal(p.u.length, 1); });
});
test('drawing goes through the pile and turns over in the same order', () => {
  for (const n of [1, 3]) { let s = K.deal(3, n); const deck = s.deck; for (let i = 0; i < 24 / n; i++) s = K.apply(s, { draw: true }); assert.equal(s.w, 24); s = K.apply(s, { draw: true }); assert.equal(s.w, 0); assert.deepEqual(s.deck, deck); }
});
test('random legal play never loses a card, breaks a run or fails to save', () => {
  for (let g = 0; g < 300; g++) {
    let s = K.deal(g, g % 2 ? 1 : 3);
    for (let i = 0; i < 150; i++) {
      const ms = [{ draw: true }];
      for (let from = 0; from < 12; from++) for (let count = 1; count < 14; count++) for (let to = 0; to < 12; to++) ms.push({ from, count, to });
      const ok = ms.filter(m => K.legal(s, m)); if (!ok.length) break;
      s = K.apply(s, ok[(i * 7919 + g * 31) % ok.length]);
      assert.deepEqual(all(s), full); assert.deepEqual(K.unpack(K.pack(s)), s);
      for (const p of s.t) { assert.ok(p.u.length || !p.d.length); p.u.forEach((c, k) => { if (k) { assert.equal(K.rank(p.u[k - 1]), K.rank(c) + 1); assert.notEqual(K.red(p.u[k - 1]), K.red(c)); } }); }
    }
  }
});
test('every solution the solver gives is legal and wins', () => {
  for (const n of [1, 3]) { let wins = 0;
    for (let g = 0; g < 100; g++) { let s = K.deal(g, n); const r = K.solve(s); if (r.result !== 'won') continue; wins++; for (const m of r.steps) { assert.ok(K.legal(s, m)); s = K.apply(s, m); } assert.ok(K.won(s)); }
    assert.ok(wins > 50); }
});
test('Finish always works once every card is face up', () => {
  let seen = 0;
  for (let g = 0; g < 200; g++) for (const n of [1, 3]) { let s = K.deal(g, n); for (const m of K.solve(s).steps) { s = K.apply(s, m); if (!K.hidden(s)) { seen++; assert.equal(K.solve(s, 20000).result, 'won'); break; } } }
  assert.ok(seen > 100);
});
