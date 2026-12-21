(function () {
'use strict';
const K = Klondike, { WASTE, HOME } = K, $ = s => document.querySelector(s);
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const RANK_NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'], SUIT_NAMES = ['spades', 'hearts', 'clubs', 'diamonds'];
const SUITS = [ // drawn, not typed: iPhones turn the text symbols into emoji
  'M12 2C7 7 2.5 10 2.5 14c0 2.8 2 4.5 4.3 4.5 1.7 0 3.2-.8 4.1-2.2-.2 2.4-.9 4.2-2.4 5.7h7c-1.5-1.5-2.2-3.3-2.4-5.7.9 1.4 2.4 2.2 4.1 2.2 2.3 0 4.3-1.7 4.3-4.5C21.5 10 17 7 12 2Z',
  'M12 21.5C5 15.5 2 12 2 8.2 2 5.2 4.2 3 6.9 3 9.1 3 11 4.2 12 6.3 13 4.2 14.9 3 17.1 3 19.8 3 22 5.2 22 8.2 22 12 19 15.5 12 21.5Z',
  'M12 2a4.7 4.7 0 0 1 4.2 6.9 4.7 4.7 0 1 1-3 7.9c.3 2 1 3.8 2.3 5.2h-7c1.3-1.4 2-3.2 2.3-5.2a4.7 4.7 0 1 1-3-7.9A4.7 4.7 0 0 1 12 2Z',
  'M12 1.5 20.5 12 12 22.5 3.5 12Z'];
const svg = (d, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}><path d="${d}"/></svg>`;
const name = c => `${RANK_NAMES[K.rank(c)]} of ${SUIT_NAMES[K.suit(c)]}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let prefs = load('solitaire.prefs', { n: 1, sure: true });
let stats = load('solitaire.stats', { played: 0, won: 0, streak: 0, bestStreak: 0, fewest: 0 });
// G is what gets saved: hist holds every position so far, the last being the current one.
let G = null, s = null, note = '', plan = [], running = 0, checking = 0, drag = null, dropped = 0;
const save = () => store('solitaire.game', G);

// ---------- playing ----------
function newGame() {
  let seed, first, tries = 0;
  do { seed = crypto.getRandomValues(new Uint32Array(1))[0]; first = K.deal(seed, prefs.n); }
  while (prefs.sure && K.solve(first).result !== 'won' && ++tries < 60);
  if (G && G.counted && !G.won) { stats.streak = 0; store('solitaire.stats', stats); }
  G = { v: 1, seed, hist: [K.pack(first)], counted: false, won: false };
  start('Tap a card to move it, or drag it.');
}
function start(text) {
  stop(); s = K.unpack(G.hist[G.hist.length - 1]); plan = []; note = text; save();
  for (const e of cards) { e.classList.remove('move'); e.style.transform = spots[13].style.transform; }
  void $('#table').offsetWidth; render(true);
}
function play(m, text) {
  if (!K.legal(s, m)) return false;
  const step = plan[0]; plan = step && (step.draw ? m.draw : step.from === m.from && step.to === m.to && step.count === m.count) ? plan.slice(1) : [];
  s = K.apply(s, m); G.hist.push(K.pack(s)); note = text || '';
  if (!G.counted) { G.counted = true; stats.played++; store('solitaire.stats', stats); }
  if (K.won(s)) win(); else look();
  save(); render(); return true;
}
function look() { // once things go quiet, say so if there is no way left to win
  clearTimeout(checking);
  if (!running) checking = setTimeout(() => { if (!plan.length && !drag && K.solve(s, 1500).result === 'stuck') { note = 'No way to win from here. Undo a few moves, or start a new game.'; render(); } }, 500);
}
function undo() {
  if (running || drag || G.hist.length < 2 || K.won(s)) return;
  G.hist.pop(); s = K.unpack(G.hist[G.hist.length - 1]); plan = []; note = ''; clearTimeout(checking); save(); render();
}
function findPlan() { if (!plan.length) { const r = K.solve(s, 20000); plan = r.steps; return r.result; } return 'won'; }
function hint() {
  const found = findPlan();
  if (found === 'stuck') { note = 'No way to win from here. Undo a few moves, or start a new game.'; return render(); }
  let m = plan[0], sure = 'Hint: ';
  if (!m) { const x = K.moves(s).find(x => x.from < HOME); m = x && !x.draws && (x.p === undefined || x.p === s.w) ? x : { draw: true }; sure = 'No sure win in sight, but you could '; }
  let text, lit;
  if (m.draw) { text = s.w === s.deck.length ? 'turn the pile over.' : 'draw from the pile.'; lit = [s.w < s.deck.length ? cards[s.deck[s.w]] : spots[13]]; }
  else {
    const c = K.cardsAt(s, m.from, m.count), p = s.t[m.to], on = p && p.u[p.u.length - 1];
    text = `move the ${name(c[0])} ${m.to >= HOME ? 'home' : on === undefined ? 'to the empty space' : 'onto the ' + name(on)}.`;
    const f = m.to - HOME; lit = c.map(x => cards[x]).concat(on !== undefined ? cards[on] : m.to >= HOME ? (s.f[f] ? cards[f * 13 + s.f[f] - 1] : spots[m.to - 1]) : spots[m.to]);
  }
  note = sure + text; render(); lit.forEach(e => e.classList.add('glow'));
}
const canFinish = () => !K.hidden(s) && !K.won(s);
function finish() { // every card is face up: play out the rest
  if (running) return;
  if (findPlan() !== 'won') return hint();
  const step = () => { running = 0; const m = plan[0]; if (!m) return; running = 1; play(m); running = K.won(s) ? 0 : setTimeout(step, m.draw ? 70 : 130); };
  clearTimeout(checking); step();
}
function stop() { clearTimeout(running); clearTimeout(checking); running = 0; endParty(); }
function win() {
  running = 0; clearTimeout(checking); note = 'You won!'; const count = G.hist.length - 1; let record = false;
  if (!G.won) {
    G.won = true; stats.won++; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
    record = stats.fewest > 0 && count < stats.fewest; stats.fewest = stats.fewest ? Math.min(stats.fewest, count) : count; store('solitaire.stats', stats);
  }
  party(() => open('You won!', [para(`All 52 cards home in ${count} moves.${record ? ' That’s your fewest yet.' : ''}`), stats.streak > 1 ? para(`${stats.streak} wins in a row.`) : null,
    btn('New game', () => { close(); newGame(); }, 'primary'), btn('Your record', statScreen), btn('Close', close)]));
}

// ---------- drawing ----------
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids.filter(k => k != null)); return e; };
const cards = [], spots = []; // spots: 0-6 piles, 7-10 home, 13 stock
let L = {};
function build() {
  for (let i = 0; i < 7; i++) spots[i] = el('button', { className: 'spot', type: 'button', tabIndex: -1, ariaLabel: `Empty space ${i + 1}` });
  for (let q = 0; q < 4; q++) spots[7 + q] = el('button', { className: 'spot', type: 'button', tabIndex: -1, ariaLabel: `Home for ${SUIT_NAMES[q]}`, innerHTML: svg(SUITS[q]) });
  spots[13] = el('button', { className: 'spot stock', type: 'button', ariaLabel: 'Turn the pile over', innerHTML: svg('M19 12a7 7 0 1 1-2.5-5.4M17 2.5v4.5h-4.5') });
  spots.forEach((e, i) => { e.dataset.spot = i; $('#table').append(e); });
  for (let c = 0; c < 52; c++) {
    const e = cards[c] = el('button', { className: 'card' + (K.red(c) ? ' red' : ''), type: 'button', innerHTML: `<b${K.rank(c) === 9 ? ' class="ten"' : ''}>${RANKS[K.rank(c)]}</b>${svg(SUITS[K.suit(c)], 's')}${svg(SUITS[K.suit(c)], 'l')}` });
    e.dataset.c = c; $('#table').append(e);
  }
}
const put = (e, x, y) => { e.style.transform = `translate(${x}px,${y}px)`; };
function measure() {
  const W = $('#table').clientWidth, H = $('#table').clientHeight, gap = 4;
  const w = Math.floor(Math.min((W - gap * 6) / 7, H * .17)), h = Math.round(w * 1.42), step = w + Math.min(gap + 10, (W - w * 7) / 6);
  L = { w, h, H, left: (W - step * 6 - w) / 2, step, top: 3, row: h + 14 };
  document.documentElement.style.setProperty('--cw', w + 'px'); document.documentElement.style.setProperty('--ch', h + 'px');
  const X = i => L.left + i * step; L.X = X;
  for (let i = 0; i < 7; i++) put(spots[i], X(i), L.row);
  for (let q = 0; q < 4; q++) put(spots[7 + q], X(q), L.top);
  put(spots[13], X(6), L.top);
}
function layout() { // where every card sits: [card, x, y, face down, place, cards from here to the end of the pile]
  const out = [];
  for (let q = 0; q < 4; q++) for (let r = 0; r < s.f[q]; r++) out.push([q * 13 + r, L.X(q), L.top, false, HOME + q, r === s.f[q] - 1 ? 1 : 0]);
  for (let i = s.deck.length - 1; i >= s.w; i--) out.push([s.deck[i], L.X(6), L.top, true, 'stock', 0]);
  const fan = Math.min(s.n, 3);
  for (let i = 0; i < s.w; i++) out.push([s.deck[i], L.X(5) - Math.min(s.w - 1 - i, fan - 1) * L.w * .46, L.top, false, WASTE, i === s.w - 1 ? 1 : 0]);
  s.t.forEach((p, i) => {
    let dn = L.h * .17, up = L.h * .44; const need = p.d.length * dn + Math.max(0, p.u.length - 1) * up, room = L.H - L.row - L.h - 4;
    if (need > room) { const minUp = Math.min(up, L.w * .5); dn = Math.min(dn, L.h * .09); up = Math.max(Math.min(minUp, (room - p.d.length * dn) / (p.u.length - 1)), Math.min(up, (room - p.d.length * dn) / Math.max(1, p.u.length - 1))); }
    p.d.forEach((c, k) => out.push([c, L.X(i), L.row + k * dn, true, i, 0]));
    p.u.forEach((c, k) => out.push([c, L.X(i), L.row + p.d.length * dn + k * up, false, i, p.u.length - k]));
  });
  return out;
}
let where = [];
function render(dealing) {
  if (!s) return;
  const old = where; where = [];
  document.querySelectorAll('.glow').forEach(e => e.classList.remove('glow'));
  layout().forEach(([c, x, y, down, from, count], z) => {
    const e = cards[c], was = old[c]; where[c] = { x, y, from, count, down, z };
    e.classList.toggle('down', down); e.classList.remove('lift'); if (was || dealing) e.classList.add('move'); // no sliding when a saved game opens
    const moved = dealing || !was || was.x !== x || was.y !== y || e.dataset.dragged;
    delete e.dataset.dragged;
    clearTimeout(e.settle); e.style.zIndex = moved ? 100 + z : z + 1;
    if (moved) e.settle = setTimeout(() => { e.style.zIndex = z + 1; }, 230);
    e.style.transitionDelay = dealing && from < 7 ? from * 40 + 'ms' : '';
    put(e, x, y);
    e.tabIndex = count ? 0 : from === 'stock' && z === topStock() ? 0 : -1;
    e.setAttribute('aria-label', from === 'stock' ? 'Draw from the pile' : down ? 'Face-down card' : name(c)[0].toUpperCase() + name(c).slice(1));
    e.setAttribute('aria-hidden', !e.tabIndex ? 'false' : 'true');
  });
  $('#moves').textContent = G.hist.length - 1; $('#home').textContent = s.f.reduce((a, b) => a + b) + '/52';
  const end = canFinish(), over = K.won(s), empty = !s.deck.length;
  $('#status').textContent = note || (end ? 'Every card is face up. Tap Finish to send them all home.' : '');
  $('#drawBtn').textContent = over ? 'New game' : end ? 'Finish' : !empty && s.w === s.deck.length ? 'Turn over' : 'Draw';
  $('#drawBtn').disabled = !over && !end && empty || !!running;
  $('#undoBtn').disabled = G.hist.length < 2 || over || !!running; $('#hintBtn').disabled = over || !!running;
}
const topStock = () => s.f.reduce((a, b) => a + b) + s.deck.length - s.w - 1;
function draw() { if (running || drag) return; if (!play({ draw: true })) { note = 'The pile is empty.'; render(); } }

// ---------- moving cards ----------
function run(c) { const w = where[c]; return K.cardsAt(s, w.from, w.count); }
function down(e) {
  if (drag || running || !s || K.won(s) || (e.button && e.button !== 0)) return;
  const t = e.target.closest('.card'); if (!t) return;
  const c = +t.dataset.c, w = where[c]; if (!w || !w.count) return;
  drag = { c, from: w.from, count: w.count, run: run(c), id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
}
function move(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (Math.hypot(dx, dy) < 8) return; drag.on = true; document.querySelectorAll('.glow').forEach(x => x.classList.remove('glow')); }
  drag.run.forEach((c, i) => { const el = cards[c], w = where[c]; clearTimeout(el.settle); el.classList.remove('move'); el.classList.add('lift'); el.style.zIndex = 200 + i; put(el, w.x + dx, w.y + dy); });
  drag.dx = dx; drag.dy = dy;
}
function aim(d) { // the allowed place the lifted card overlaps most
  const x = where[d.c].x + d.dx, y = where[d.c].y + d.dy; let top = 0, hit = null;
  const over = (tx, ty, th) => Math.max(0, Math.min(x, tx) + L.w - Math.max(x, tx)) * Math.max(0, Math.min(y + L.h, ty + th) - Math.max(y, ty));
  const list = s.t.map((p, i) => [i, L.X(i), L.row, L.H - L.row]);
  for (let q = 0; q < 4; q++) list.push([HOME + K.suit(d.c), L.X(q), L.top, L.h]); // any home space will do
  for (const [to, tx, ty, th] of list) { const m = { from: d.from, count: d.count, to }, a = over(tx, ty, th); if (a > top && K.legal(s, m)) { top = a; hit = m; } }
  return top > L.w * L.h * .12 ? hit : null;
}
function up(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null; if (!d.on) return; // a tap: the click handler deals with it
  dropped = Date.now(); d.run.forEach(c => { cards[c].dataset.dragged = 1; });
  const m = e.type === 'pointercancel' ? null : aim(d);
  if (!m || !play(m)) render();
}
function tap(e) {
  if (Date.now() - dropped < 350 || running || !s || K.won(s)) return;
  const spot = e.target.closest('.spot'), t = e.target.closest('.card');
  if (spot) { if (spot === spots[13]) draw(); return; }
  if (!t) return;
  const c = +t.dataset.c, w = where[c];
  if (w.from === 'stock') return draw();
  if (!w.count || w.from >= HOME) return;
  const m = K.best(s, w.from, w.count);
  if (m) return play(m);
  note = `The ${name(c)} has nowhere to go yet.`; render();
  for (const x of run(c)) { const q = cards[x]; q.classList.remove('nope'); void q.offsetWidth; q.classList.add('nope'); }
}

// ---------- winning ----------
let partyEnd = null;
function endParty() { if (partyEnd) partyEnd(true); }
function party(done) { // the cards bounce off the table
  const cv = $('#party'), timer = calm.matches ? setTimeout(() => partyEnd(), 500) : 0;
  let frame = 0;
  partyEnd = quiet => { partyEnd = null; clearTimeout(timer); cancelAnimationFrame(frame); cv.hidden = true; cv.onclick = null; if (!quiet) done(); };
  if (calm.matches) return;
  const g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), box = $('#table').getBoundingClientRect(), W = innerWidth, H = innerHeight, paths = SUITS.map(d => new Path2D(d));
  cv.hidden = false; cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr); cv.onclick = () => partyEnd && partyEnd();
  const queue = []; for (let r = 12; r >= 0; r--) for (let q = 0; q < 4; q++) queue.push(q * 13 + r);
  const face = (c, x, y) => {
    g.fillStyle = '#fffdf4'; g.strokeStyle = '#0b2420'; g.lineWidth = 1; g.beginPath(); if (g.roundRect) g.roundRect(x, y, L.w, L.h, L.w * .13); else g.rect(x, y, L.w, L.h); g.fill(); g.stroke();
    g.fillStyle = K.red(c) ? '#c0201c' : '#16211d'; g.font = `800 ${L.w * .47}px ui-rounded,-apple-system,sans-serif`; g.textBaseline = 'top'; g.fillText(RANKS[K.rank(c)], x + L.w * .07, y + L.w * .1);
    g.save(); g.translate(x + L.w * .24, y + L.h * .93 - L.w * .52); g.scale(L.w * .52 / 24, L.w * .52 / 24); g.fill(paths[K.suit(c)]); g.restore();
  };
  const live = []; let t0 = 0, last = 0, next = 0;
  const tick = t => {
    if (!t0) { t0 = last = t; }
    const dt = Math.min(t - last, 40) / 16.7; last = t;
    if (queue.length && t - t0 > 350 + next * 95) { const c = queue.shift(); next++; const dir = Math.random() < .3 ? -1 : 1; live.push({ c, x: box.left + L.X(K.suit(c)), y: box.top + L.top, vx: dir * (1.5 + Math.random() * 4), vy: -Math.random() * 5 }); }
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; p.vy += .5 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > H - L.h) { p.y = H - L.h; p.vy *= -.78; }
      face(p.c, p.x, p.y); if (p.x < -L.w || p.x > W) live.splice(i, 1);
    }
    if (!queue.length && !live.length || t - t0 > 9000) return partyEnd && partyEnd();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

// ---------- dialogs ----------
const dlg = $('#dlg');
function open(title, kids) { $('#dlgBody').replaceChildren(el('h2', { id: 'dlgTitle' }, title), ...kids.filter(Boolean)); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const close = () => { if (dlg.open) dlg.close(); };
dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
const btn = (text, fn, cls) => el('button', { type: 'button', className: 'btn ' + (cls || ''), onclick: fn }, text);
const para = (t, cls) => el('p', { className: cls || '' }, t);
function newScreen() {
  let { n, sure } = prefs; const body = el('div');
  const seg = (opts, cur, set) => el('div', { className: 'seg' }, ...opts.map(([k, v]) => { const b = el('button', { type: 'button', onclick: () => { set(k); show(); } }, v); b.setAttribute('aria-pressed', k === cur); return b; }));
  function show() {
    body.replaceChildren(para('Cards to draw', 'label'), seg([[1, 'One'], [3, 'Three']], n, k => n = k), para(n === 1 ? 'The easier game: every card in the pile is within reach.' : 'Harder: you can only use the top card of each three.', 'note'),
      para('Deals', 'label'), seg([[true, 'Can be won'], [false, 'Pure luck']], sure, k => sure = k), para(sure ? 'Every deal is checked first, so there’s always a way to win.' : 'Shuffled and dealt. Some can’t be won.', 'note'));
  }
  show();
  const going = G && G.hist.length > 1 && !K.won(s);
  open('New game', [going ? para('This replaces the game in progress.') : null, body, btn('Deal', () => { prefs = { n, sure }; store('solitaire.prefs', prefs); close(); newGame(); }, 'primary'), btn('Cancel', close)]);
}
function restart() { G.hist = G.hist.slice(0, 1); close(); start('Same cards, from the start.'); }
function statScreen() {
  const row = (a, b) => el('li', {}, el('span', {}, a), el('b', {}, String(b)));
  open('Your record', [el('ul', { className: 'list' }, row('Played', stats.played), row('Won', stats.won), row('Wins in a row', stats.streak), row('Most in a row', stats.bestStreak), row('Fewest moves to win', stats.fewest || 'None yet')), btn('Done', close)]);
}
function helpScreen() {
  open('How to play', [para('Get all 52 cards home: the four spaces at the top left, one for each suit, from ace up to king.'),
    para('In the seven piles, cards go down in order and swap colour each time, so a red 6 goes on a black 7. You can move a whole run at once. Only a king can go in an empty space.'),
    para('Tap a card and it goes to the best place it fits. To choose the place yourself, drag it.'),
    para('Tap Draw, or the pile at the top right, for more cards. When it runs out, turn it over and go again as often as you like.'),
    para('Undo goes back as far as you want. Hint shows a good next move. Once every card is face up, Finish plays out the rest.'), btn('Done', close)]);
}
const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
let offline = false;
function menu() {
  open('Solitaire', [offline ? para('✓ Saved on this phone. Works in flight mode.', 'note') : para('Not saved for offline play yet. Keep this open for a moment with internet on.', 'note'),
    standalone() ? null : para('To install on iPhone: in Safari tap Share, then Add to Home Screen. Open it from the new icon once before you fly.', 'note'),
    btn('Back to the game', close, 'primary'), btn('New game', newScreen), G.hist.length > 1 ? btn('Start this deal again', restart) : null, btn('Your record', statScreen), btn('How to play', helpScreen)]);
}

// ---------- start ----------
build(); measure();
$('#table').addEventListener('pointerdown', down); $('#table').addEventListener('click', tap);
addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
document.addEventListener('gesturestart', e => e.preventDefault());
new ResizeObserver(() => { measure(); render(); }).observe($('#table'));
$('#menuBtn').onclick = menu; $('#undoBtn').onclick = undo; $('#hintBtn').onclick = hint;
$('#newBtn').onclick = () => { if (!running) newScreen(); };
$('#drawBtn').onclick = () => K.won(s) ? newGame() : canFinish() ? finish() : draw();
G = load('solitaire.game', null);
try { if (G && G.v === 1) { s = K.unpack(G.hist[G.hist.length - 1]); render(); } else G = null; } catch { G = null; }
if (!G) newGame();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { offline = true; if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); }).catch(() => {});
}
})();
