// Klondike rules and solver. No page code here, so the tools and tests run it in Node.
//
// Cards are 0..51: rank = c % 13 (ace 0, king 12), suit = c / 13 (spade, heart, club, diamond), odd suits are red.
// A position never changes once made; apply() returns a new one:
//   n     cards turned at a time (1 or 3)
//   deck  waste followed by stock, w = how many of them are in the waste. deck[w-1] is the card you can play.
//   f     cards on each foundation, by suit
//   t     seven piles of { d: face down, u: face up }, top card last
// A move is { from, count, to }. Places: 0-6 piles, WASTE, HOME + suit. { draw: true } turns the stock.
(function (root) {
'use strict';
const WASTE = 7, HOME = 8, LIMIT = 6000;
const rank = c => c % 13, suit = c => c / 13 | 0, red = c => suit(c) & 1;

function deal(seed, n) {
  let a = seed >>> 0;
  const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const c = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  const t = [];
  for (let i = 0; i < 7; i++) { const d = c.splice(0, i); t.push({ d, u: c.splice(0, 1) }); }
  return { n, deck: c, w: 0, f: [0, 0, 0, 0], t };
}
const won = s => s.f[0] + s.f[1] + s.f[2] + s.f[3] === 52;
const hidden = s => s.t.reduce((a, p) => a + p.d.length, 0);
const fits = (c, p) => p.u.length ? rank(p.u[p.u.length - 1]) === rank(c) + 1 && red(p.u[p.u.length - 1]) !== red(c) : !p.d.length && rank(c) === 12;
const goesHome = (s, c) => s.f[suit(c)] === rank(c);

function cardsAt(s, from, count) { // the cards a move would lift, lowest first
  if (from === WASTE) return s.w && count === 1 ? [s.deck[s.w - 1]] : [];
  if (from >= HOME) return s.f[from - HOME] && count === 1 ? [(from - HOME) * 13 + s.f[from - HOME] - 1] : [];
  const u = s.t[from].u; return count > 0 && count <= u.length ? u.slice(-count) : [];
}
function legal(s, m) {
  if (m.draw) return s.deck.length > 0;
  const c = cardsAt(s, m.from, m.count); if (!c.length || m.from === m.to) return false;
  return m.to >= HOME ? m.from < HOME && c.length === 1 && m.to === HOME + suit(c[0]) && goesHome(s, c[0]) : m.to < WASTE && fits(c[0], s.t[m.to]);
}
function apply(s, m) {
  if (m.draw) return { ...s, w: s.w === s.deck.length ? 0 : Math.min(s.w + s.n, s.deck.length) };
  const c = cardsAt(s, m.from, m.count), r = { n: s.n, deck: s.deck, w: s.w, f: s.f, t: s.t.slice() };
  if (m.from === WASTE) { r.deck = s.deck.slice(); r.deck.splice(s.w - 1, 1); r.w--; }
  else if (m.from >= HOME) { r.f = s.f.slice(); r.f[m.from - HOME]--; }
  else {
    const p = s.t[m.from], u = p.u.slice(0, p.u.length - m.count);
    r.t[m.from] = u.length || !p.d.length ? { d: p.d, u } : { d: p.d.slice(0, -1), u: p.d.slice(-1) };
  }
  if (m.to >= HOME) { r.f = r.f.slice(); r.f[m.to - HOME]++; }
  else { const p = r.t[m.to]; r.t[m.to] = { d: p.d, u: p.u.concat(c) }; }
  return r;
}

// Where a tapped card should go: home, then onto another card, then an empty space.
function best(s, from, count) {
  const c = cardsAt(s, from, count)[0]; if (c === undefined) return null;
  const home = { from, count, to: HOME + suit(c) }; if (legal(s, home)) return home;
  const to = s.t.map((_, i) => i).filter(i => legal(s, { from, count, to: i }));
  const bare = from < WASTE && !s.t[from].d.length && s.t[from].u.length === count; // already at the bottom of its pile
  const i = to.find(i => s.t[i].u.length) ?? (bare ? undefined : to[0]);
  return i === undefined ? null : { from, count, to: i };
}

// ---------- solver ----------
// Moves worth considering. `draws` says how many times to turn the stock before the move itself.
function moves(s) {
  const out = [], { t, f, deck, n } = s, L = deck.length;
  const safe = c => { const r = rank(c), o = 1 - (suit(c) & 1); return r < 2 || (f[o] >= r && f[o + 2] >= r); };
  for (let i = 0; i < 7; i++) { // a card nothing else could still need goes straight home
    const u = t[i].u; if (!u.length) continue; const c = u[u.length - 1];
    if (goesHome(s, c)) { const m = { from: i, count: 1, to: HOME + suit(c), draws: 0 }; if (safe(c)) return [m]; out.push(m); }
  }
  const empty = t.findIndex(p => !p.u.length);
  const targets = c => { const r = []; if (rank(c) === 12) { if (empty >= 0) r.push(empty); } else for (let i = 0; i < 7; i++) if (t[i].u.length && fits(c, t[i])) r.push(i); return r; };
  for (let i = 0; i < 7; i++) {
    const { d, u } = t[i];
    for (let k = 0; k < u.length; k++) {
      if (k ? !goesHome(s, u[k - 1]) : rank(u[0]) === 12 && !d.length) continue; // part of a run only moves to free the card above
      for (const to of targets(u[k])) if (to !== i) out.push({ from: i, count: u.length - k, to, draws: 0 });
    }
  }
  const seen = new Set();
  const reach = (p, draws) => { for (;; draws++) { if (p && !seen.has(p)) { seen.add(p); const c = deck[p - 1];
    if (goesHome(s, c)) out.push({ from: WASTE, count: 1, to: HOME + suit(c), draws, p });
    for (const to of targets(c)) out.push({ from: WASTE, count: 1, to, draws, p }); }
    if (p >= L) return draws; p = Math.min(p + n, L); } };
  if (L) reach(0, reach(s.w, 0) + 1);
  for (let q = 0; q < 4; q++) if (f[q] > 2) { const c = q * 13 + f[q] - 1; for (const to of targets(c)) if (rank(c) < 12) out.push({ from: HOME + q, count: 1, to, draws: 0 }); }
  return out;
}
const go = (s, m) => apply(m.p && m.p !== s.w ? { ...s, w: m.p } : s, m);
const key = s => s.t.map(p => String.fromCharCode(48 + p.d.length, ...p.u.map(c => c + 64))).sort().join() + s.f + ':' + s.w + ':' + s.deck.length;
function distance(s) {
  let h = 0;
  for (const p of s.t) {
    h += p.d.length * 5;
    for (let i = 0; i < p.d.length; i++) for (let j = i + 1; j < p.d.length + p.u.length; j++) { // a card buried under a higher one of its suit
      const a = p.d[i], b = j < p.d.length ? p.d[j] : p.u[j - p.d.length]; if (suit(a) === suit(b) && b > a) { h += 1; break; } }
  }
  return h + (52 - s.f[0] - s.f[1] - s.f[2] - s.f[3]) * 2 + s.deck.length;
}
// Best-first search with full knowledge of the cards.
// result: 'won' (steps wins the game), 'stuck' (every line was tried and none wins) or 'unsure' (gave up at the limit).
function solve(start, limit = LIMIT) {
  const heap = [], seen = new Set([key(start)]);
  const push = x => { let i = heap.length; while (i) { const p = i - 1 >> 1; if (heap[p].v <= x.v) break; heap[i] = heap[p]; i = p; } heap[i] = x; };
  const pop = () => { const top = heap[0], x = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].v < heap[c].v) c++; if (heap[c].v >= x.v) break; heap[i] = heap[c]; i = c; } heap[i] = x; } return top; };
  push({ s: start, v: 0, g: 0, m: null, up: null });
  for (let nodes = 0; heap.length; nodes++) {
    if (nodes >= limit) return { result: 'unsure', steps: [], nodes };
    const x = pop();
    if (won(x.s)) {
      const steps = [];
      for (let y = x; y.m; y = y.up) { const { from, count, to, draws } = y.m; steps.push({ from, count, to }); for (let i = 0; i < draws; i++) steps.push({ draw: true }); }
      return { result: 'won', steps: steps.reverse(), nodes };
    }
    for (const m of moves(x.s)) {
      const s = go(x.s, m), k = key(s); if (seen.has(k)) continue; seen.add(k);
      const g = x.g + 1 + m.draws * .3 + (m.from >= HOME ? 3 : 0);
      push({ s, g, v: g * .5 + distance(s), m, up: x });
    }
  }
  return { result: 'stuck', steps: [], nodes: seen.size };
}

// ---------- saving ----------
const enc = a => String.fromCharCode(...a.map(c => c + 48)), dec = x => [...x].map(c => c.charCodeAt(0) - 48);
const pack = s => [s.n, enc(s.deck), s.w, enc(s.f), ...s.t.map(p => enc(p.d) + ',' + enc(p.u))].join('/');
function unpack(x) { const [n, deck, w, f, ...t] = x.split('/'); return { n: +n, deck: dec(deck), w: +w, f: dec(f), t: t.map(p => { const [d, u] = p.split(','); return { d: dec(d), u: dec(u) }; }) }; }

const api = { WASTE, HOME, LIMIT, rank, suit, red, deal, won, hidden, cardsAt, legal, apply, best, moves, solve, pack, unpack };
if (typeof module !== 'undefined') module.exports = api; else root.Klondike = api;
})(this);
