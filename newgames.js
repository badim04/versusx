// Screens for Chess, Ludo, 8-Ball, Basketball and Tanks. app.js passes in what they need (ctx).
import * as chessRules from '/versusx/games/chess/rules.js';
import { simulate, W as PW, H as PH, R as PR, freeSpot, POCKETS } from '/versusx/games/pool/physics.js';
import { hoopX, ROUND_MS, MIN_GAP_MS } from '/versusx/games/hoops/rules.js';
import { pieceSvg, pieceUrl } from '/versusx/chess-pieces.js';
import * as poolRules from '/versusx/games/pool/rules.js';
import * as tanksRules from '/versusx/games/tanks/rules.js';
import * as ludoRules from '/versusx/games/ludo/rules.js';
import { fly, groundAt, W as TW, H as TH, COL_W, WEAPONS } from '/versusx/games/tanks/physics.js';

let ctx;
// Your own shot or move plays the moment you let go: the page works it out with the server's own rules and shows it, the
// server's answer (the same, a moment later) only confirms it. Returns false when the rules say no.
function goNow(g, rules, move, fix) {
  let next;
  try { next = rules.applyMove(g.state, move, g.you); } catch (e) { ctx.toast(e.message[0].toUpperCase() + e.message.slice(1)); return false; }
  fix?.(next);
  send(move);
  ctx.ahead(g, rules.view(next, g.you));
  return true;
}
const $ = (s) => document.querySelector(s);
const buzz = (p) => { try { navigator.vibrate?.(p); } catch {} };
const send = (move) => ctx.send({ type: 'move', matchId: ctx.app.game.id, move });
const game = () => ctx.app.game;
const mineNow = (g) => g && !g.ended && !g.pending && g.state.turn === g.you;
const status = (text, must = false) => { $('#status').className = must ? 'status turnNow' : 'status'; $('#status').textContent = text; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ============================== CHESS ==============================
// Built for speed: your move is on the board the moment you touch (the server confirms it afterwards and has the last
// word), and a move made while the other player is still thinking is kept and played the instant their move lands.
const chess = { sel: null, promo: null, pre: null, cells: [], men: [], drag: null };
// 3D (slanted) or 2D (flat, like chess.com): the player's choice, kept on this device
export const chessFlat = () => { try { return localStorage.getItem('vx.chessView') === '2d'; } catch { return false; } };
const pawnDrop = (g) => (!g.ended && chess.promo && chess.promo.id === g.id && chess.promo.ply === g.state.ply ? chess.promo : null);
const CQ = chessRules.sq, CN = chessRules.name;
const chessCol = (p) => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
const chessLive = (g) => g?.game === 'chess' && !g.ended && !g.state.result && g.mode !== 'replay' && !!g.you;
function chessLegal(g) {
  if (g.legalOf !== g.state) { g.legalOf = g.state; g.legal = mineNow(g) ? chessRules.legalMoves({ ...g.state, result: null }) : []; }
  return mineNow(g) ? g.legal : [];
}
// squares a piece could ever go to, whatever stands in the way: the board may look different when your turn comes
function chessReach(st, i, t) {
  const p = st.board[i], k = p?.toLowerCase(), white = chessCol(p) === 'w', dx = (t & 7) - (i & 7), dy = (t >> 3) - (i >> 3), ax = Math.abs(dx), ay = Math.abs(dy);
  if (!p || (!dx && !dy)) return false;
  if (k === 'n') return ax * ay === 2;
  if (k === 'b') return ax === ay;
  if (k === 'r') return !dx || !dy;
  if (k === 'q') return ax === ay || !dx || !dy;
  if (k === 'k') return (ax <= 1 && ay <= 1) || (!dy && ax === 2 && (i & 7) === 4 && st.castling.includes((dx > 0 ? 'K' : 'Q')[white ? 'toUpperCase' : 'toLowerCase']()));
  const dir = white ? -1 : 1;
  return (dy === dir && ax <= 1) || (!dx && dy === 2 * dir && (i >> 3) === (white ? 6 : 1));
}

export function renderChess() {
  const g = game(), st = g.state;
  if (chess.id !== g.id) { chess.id = g.id; chess.sel = chess.promo = chess.pre = chess.drag = null; }
  if (chess.promo && !pawnDrop(g)) { chess.promo = null; if (ctx.app.modal === 'promo') ctx.closeModal(); }
  // what you had picked up is gone (taken, or the game is over): let go of it
  const own = (nm) => nm && chessLive(g) && chessCol(st.board[CQ(nm)]) === g.you;
  if (!own(chess.sel)) chess.sel = null;
  if (chess.pre && !own(chess.pre.from)) chess.pre = null;
  ctx.renderBars();
  chessPaint();
  if (g.chessCalled != null && g.chessCalled !== st.ply) {
    if (st.result?.reason === 'checkmate') ctx.callout('Checkmate!');
    else if (st.check) ctx.callout('Check!');
  }
  g.chessCalled = st.ply;
  const mine = mineNow(g);
  status(g.ended || st.result ? 'Game over' : chess.promo ? 'Pick a piece for your pawn' : mine ? (st.check ? 'Check! Your move' : 'Your move') : `${ctx.nameOf(g, st.turn)} is thinking…`, mine);
  ctx.renderPot();
  // their move just landed and yours was waiting
  if (chess.pre && mine) {
    const p = chess.pre; chess.pre = null;
    const hits = chessLegal(g).filter((m) => m.from === CQ(p.from) && m.to === CQ(p.to));
    if (hits.length) setTimeout(() => { if (game() === g && mineNow(g)) chessSend(p.from, p.to, hits[0].promo ? 'q' : undefined); }, 60);
    else chessPaint();
  }
}

// only the board: this is all a tap has to redraw
function chessPaint() {
  const g = game(), st = g.state, flip = g.you === 'b', live = chessLive(g);
  $('#chessView').textContent = chessFlat() ? '3D' : '2D';
  const from = chess.sel != null ? CQ(chess.sel) : null, waiting = live && !mineNow(g);
  const legal = chessLegal(g);
  const dests = new Set(legal.filter((m) => m.from === from).map((m) => m.to));
  const caps = new Set(legal.filter((m) => m.from === from && (st.board[m.to] || m.enPassant)).map((m) => m.to));
  if (waiting && from != null) for (let t = 0; t < 64; t++) if (chessCol(st.board[t]) !== g.you && chessReach(st, from, t)) dests.add(t);
  const last = st.lastMove ? [st.lastMove.from, st.lastMove.to] : [], pre = chess.pre ? [chess.pre.from, chess.pre.to] : [];
  // while you choose what a pawn becomes, it already stands on the last row
  const drop = pawnDrop(g), board = [...st.board];
  if (drop) { board[CQ(drop.to)] = board[CQ(drop.from)]; board[CQ(drop.from)] = null; }
  const how = drop ? [drop.from, drop.to] : last;
  if (chessFlat() || !$('#chessTable').classList.contains('is3d')) chessFlatDraw({ g, st, flip, board, dests, caps, last, pre, how });
  if (!chessFlat()) {
    const disp = (i) => { const k = flip ? 63 - i : i; return [k >> 3, k & 7]; }, at = (nm) => disp(CQ(nm)), list = [], own = [];
    board.forEach((p, i) => { if (!p) return; const [r, c] = disp(i); list.push({ r, c, type: p.toLowerCase(), color: chessCol(p) }); if (live && chessCol(p) === g.you) own.push([r, c]); });
    chess3d({ flip, list, hint: how.length ? { path: how.map(at) } : null,
      marks: { sel: chess.sel ? at(chess.sel) : null, last: last.map(at), pre: pre.map(at), check: st.check ? at(st.check) : null, dests: [...dests].map(disp), caps: [...caps].map(disp), can: own } });
  }
  const strip = $('#chessMoves'), n = g.moveList.length;
  if (strip._n !== `${g.id}|${n}`) {
    strip._n = `${g.id}|${n}`;
    strip.innerHTML = g.moveList.map((m, i) => `${i % 2 ? '' : `<i>${i / 2 + 1}.</i>`}<b class="${i === n - 1 ? 'on' : ''}">${ctx.esc(m.san || '')}</b>`).join('');
    strip.scrollLeft = strip.scrollWidth;
  }
}

// ---------- the flat board: squares underneath, pieces in a layer above that only ever slide ----------
function chessFlatDraw({ g, st, flip, board, dests, caps, last, pre, how }) {
  const host = $('#chessBoard');
  if (!chess.layer?.isConnected) {
    host.innerHTML = `${'<button class="cSq" tabindex="-1"></button>'.repeat(64)}<div class="cMen"></div>`;
    chess.layer = host.lastElementChild; chess.cells = []; chess.men = []; chess.shape = null;
  }
  for (let k = 0; k < 64; k++) {
    const i = flip ? 63 - k : k, name = CN(i), dark = ((i >> 3) + (i & 7)) % 2 === 1;
    const cls = `cSq ${dark ? 'd' : 'l'}${last.includes(name) ? ' last' : ''}${chess.sel === name ? ' sel' : ''}${st.check === name ? ' check' : ''}${pre.includes(name) ? ' pre' : ''}${caps.has(i) ? ' cap' : dests.has(i) ? ' dest' : ''}${chess.over === name ? ' over' : ''}`;
    if (chess.cells[k] === cls + name) continue;
    const el = host.children[k];
    if (el.dataset.csq !== name) { el.dataset.csq = name; el.innerHTML = `${(k & 7) === 0 ? `<i class="rk">${name[1]}</i>` : ''}${(k >> 3) === 7 ? `<i class="fl">${name[0]}</i>` : ''}`; }
    el.className = cls; chess.cells[k] = cls + name;
  }
  // pieces: keep every one that stands still, slide the ones that moved
  const xy = (i) => { const k = flip ? 63 - i : i; return [k & 7, k >> 3]; };
  const put = (m, i) => { m.i = i; const [x, y] = xy(i); m.el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; };
  const make = (p, i) => { const el = document.createElement('div'); el.className = 'cMan'; el.style.backgroundImage = pieceUrl(p.toLowerCase(), chessCol(p)); chess.layer.appendChild(el); const m = { p, el }; put(m, i); return m; };
  const shape = `${g.id}|${flip}`, jump = chess.shape !== shape || g.chessShown == null || Math.abs(st.ply - g.chessShown) > 2;
  chess.shape = shape; g.chessShown = st.ply;
  if (jump) { chess.layer.textContent = ''; chess.men = []; board.forEach((p, i) => { if (p) chess.men.push(make(p, i)); }); return; }
  const keep = [], loose = [], open = new Set(board.flatMap((p, i) => (p ? [i] : [])));
  for (const m of chess.men) if (board[m.i] === m.p && open.has(m.i)) { open.delete(m.i); keep.push(m); } else loose.push(m);
  for (const i of open) {
    const p = board[i];
    const take = (f) => { const k = loose.findIndex(f); return k < 0 ? null : loose.splice(k, 1)[0]; };
    const m = (how[1] === CN(i) && take((x) => CN(x.i) === how[0])) || take((x) => x.p === p) || take((x) => chessCol(x.p) === chessCol(p) && x.p.toLowerCase() === 'p') || null;
    if (!m) { const n = make(p, i); n.el.classList.add('born'); keep.push(n); continue; }
    const was = m.i, held = chess.drag?.m === m || m.dropped; m.dropped = false;
    if (m.p !== p) { m.p = p; m.el.style.backgroundImage = pieceUrl(p.toLowerCase(), chessCol(p)); }
    m.el.classList.toggle('fast', !!held);
    m.el.style.zIndex = 4; clearTimeout(m.z); m.z = setTimeout(() => { m.el.style.zIndex = ''; m.el.classList.remove('fast'); }, 220);
    put(m, i); keep.push(m);
    if (!held && !reduce) chessTrail(xy(was), xy(i), chessCol(p));
  }
  for (const m of loose) { m.el.classList.add('taken'); setTimeout(() => m.el.remove(), 260); }
  chess.men = keep;
}
function chessTrail([x0, y0], [x1, y1], col) {
  const dx = x1 - x0, dy = y1 - y0, t = document.createElement('div');
  t.className = `cTrail ${col}`;
  t.style.cssText = `left:${(x0 + 0.5) * 12.5}%;top:${(y0 + 0.5) * 12.5 - 3.4}%;width:${Math.hypot(dx, dy) * 12.5}%;--a:${Math.atan2(dy, dx)}rad`;
  chess.layer.prepend(t); setTimeout(() => t.remove(), 420);
}

// The 3D board (loaded the first time a chess game is shown). Without WebGL the flat board stays.
const c3 = { view: null, loading: null, failed: false };
function chess3d(data) {
  if (c3.failed) return;
  if (c3.view) return c3.view.set(data);
  const nameAt = (r, c) => { const k = r * 8 + c; return CN(game()?.you === 'b' ? 63 - k : k); };
  c3.loading ||= ctx.sure(() => import('/versusx/board3d.js'))
    .then((m) => m.createBoard3d($('#chess3d'), {
      n: 8,
      onPress: (r, c) => chessPress(nameAt(r, c)), onLetGo: () => chessLetGo(), onDrop: (r, c) => chessDrop(nameAt(r, c)),
      labels: (flip) => ({ files: [...(flip ? 'hgfedcba' : 'abcdefgh')], ranks: flip ? ['1', '2', '3', '4', '5', '6', '7', '8'] : ['8', '7', '6', '5', '4', '3', '2', '1'] }),
    }))
    .then((v) => {
      c3.view = v;
      c3.failed = !v;
      $('#chessTable').classList.toggle('is3d', !!v && !chessFlat());
      if (game()?.game === 'chess') renderChess();
    })
    .catch((e) => { console.warn('3D chess unavailable', e); c3.failed = true; $('#chessTable').classList.remove('is3d', 'wait3d'); });
}

// ---------- playing (the same for both boards) ----------
// A finger comes down on a square. Moves happen right here, on the way down, not when the finger leaves.
// Returns true when it picked up one of your pieces (it can then be dragged).
let again = false; // the piece was already picked up: letting go without moving puts it down
function chessPress(name) {
  const g = game();
  if (!chessLive(g) || chess.promo) return false;
  const mineP = chessCol(g.state.board[CQ(name)]) === g.you;
  if (chess.sel && chess.sel !== name && !mineP && chessGo(chess.sel, name)) return false;
  again = chess.sel === name;
  chess.pre = null;
  chess.sel = mineP ? name : null;
  if (mineP && !again) ctx.sound('pick');
  chessPaint();
  return mineP;
}
function chessLetGo() { if (again && chess.sel) { chess.sel = null; chessPaint(); } again = false; }
function chessDrop(name) {
  again = false;
  if (!chess.sel) return;
  if (chess.sel === name || !chessGo(chess.sel, name)) chessPaint(); // not a move: it goes home and stays picked up
}
// play from → to, or keep it for when your turn comes. False when that piece can't go there.
function chessGo(from, to) {
  const g = game(), a = CQ(from), b = CQ(to);
  if (!mineNow(g)) {
    if (!chessReach(g.state, a, b)) return false;
    chess.pre = { from, to }; chess.sel = null; ctx.sound('place'); chessPaint();
    return true;
  }
  const legal = chessLegal(g).filter((m) => m.from === a && m.to === b);
  if (!legal.length) return false;
  if (!legal[0].promo) { chessSend(from, to); return true; }
  chess.promo = { id: g.id, ply: g.state.ply, from, to };
  chess.sel = null;
  renderChess();
  const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
  ctx.openModal('promo', `<h2>Your pawn made it!</h2><p class="muted">What should it become?</p><div class="promoPick">${Object.keys(names).map((x) =>
    `<button data-promo="${x}"><span class="cp">${pieceSvg(x, g.you)}</span><b>${names[x]}</b></button>`).join('')}</div><button class="btn ghost" data-promo="">Take it back</button>`, 'must');
  return true;
}

function chessSend(from, to, promo) {
  const g = game();
  if (!mineNow(g)) return;
  chess.sel = null;
  let next;
  try { next = chessRules.view(chessRules.applyMove({ ...g.state, result: null }, { from, to, promo })); } catch { return renderChess(); }
  send({ from, to, promo }); // (kept and sent again if the line drops)
  ctx.ahead(g, next, { from, to });
  g.moveList.push({ san: next.lastMove.san });
  ctx.sound(next.lastMove.captured ? 'capture' : 'move');
  ctx.render();
}
export const chessView = () => c3.view;

// 2D board: tap a piece then a square, or drag the piece there
function chessPointers() {
  const host = $('#chessBoard');
  // where the finger is, worked out from the board itself, so nothing on top of it can get in the way
  const under = (e) => { const b = chess.box, x = Math.floor(((e.clientX - b.left) / b.width) * 8), y = Math.floor(((e.clientY - b.top) / b.height) * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return null; const k = y * 8 + x; return CN(game().you === 'b' ? 63 - k : k); };
  const over = (nm) => { if (chess.over === nm) return; for (const [n, on] of [[chess.over, false], [nm, true]]) if (n) { const el = $(`[data-csq="${n}"]`); el?.classList.toggle('over', on); } chess.over = nm; chess.cells = []; };
  let d = null;
  host.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || game()?.game !== 'chess') return;
    e.preventDefault();
    chess.box = host.getBoundingClientRect();
    const name = under(e);
    if (!name || !chessPress(name)) return;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, m: chess.men.find((m) => CN(m.i) === name), touch: e.pointerType !== 'mouse' };
    try { host.setPointerCapture(e.pointerId); } catch {}
  });
  host.addEventListener('pointermove', (e) => {
    if (!d || d.id !== e.pointerId || !d.m) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    if (!chess.sel || CN(d.m.i) !== chess.sel) { d = null; over(null); chess.drag = null; return; } // it was taken while you held it
    if (!d.on) { d.on = true; chess.drag = d; d.m.el.classList.add('drag'); }
    const b = chess.box, sz = b.width / 8; // on a phone it rides above the finger so you can see it
    d.m.el.style.transform = `translate(${e.clientX - b.left - sz / 2}px, ${e.clientY - b.top - sz / 2 - (d.touch ? sz * 0.75 : 0)}px) scale(${d.touch ? 1.7 : 1.15})`;
    over(under(e));
  });
  const up = (e) => {
    if (!d || d.id !== e.pointerId) return;
    const was = d, to = under(e); d = null; over(null);
    if (!was.on) { if (e.type === 'pointerup') chessLetGo(); return; }
    chess.drag = null; was.m.el.classList.remove('drag');
    const i = was.m.i, k = game()?.you === 'b' ? 63 - i : i;
    was.m.dropped = true;
    if (e.type === 'pointerup' && to) chessDrop(to);
    was.m.dropped = false;
    if (was.m.i === i) was.m.el.style.transform = `translate(${(k & 7) * 100}%, ${(k >> 3) * 100}%)`; // back home
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('contextmenu', (e) => e.preventDefault());
  host.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // no made-up click afterwards
  $('#chessView').addEventListener('click', () => {
    try { localStorage.setItem('vx.chessView', chessFlat() ? '3d' : '2d'); } catch {}
    chess.cells = []; chess.shape = null;
    if (chessFlat()) $('#chessTable').classList.remove('is3d', 'wait3d');
    else if (c3.view) $('#chessTable').classList.add('is3d');
    renderChess();
  });
}

// what a player has taken so far, and how far ahead it puts them
export function chessTaken(st, side) {
  const val = { q: 9, r: 5, b: 3, n: 3, p: 1 }, start = { q: 1, r: 2, b: 2, n: 2, p: 8 }, count = (col, k) => st.board.filter((p) => p && p.toLowerCase() === k && chessCol(p) === col).length;
  const them = side === 'w' ? 'b' : 'w', worth = (col) => Object.keys(val).reduce((a, k) => a + val[k] * count(col, k), 0);
  const promoted = Object.keys(val).reduce((a, k) => a + (k === 'p' ? 0 : Math.max(0, count(them, k) - start[k])), 0);
  const html = Object.keys(val).reverse().map((k) => { const n = Math.max(0, start[k] - count(them, k) - (k === 'p' ? promoted : 0)); return n ? `<i>${`<u style='background-image:${pieceUrl(k, them)}'></u>`.repeat(n)}</i>` : ''; }).join('');
  const up = worth(side) - worth(them);
  return html || up > 0 ? `<span class="cTaken">${html}${up > 0 ? `<b>+${up}</b>` : ''}</span>` : '';
}

export function chessFeed(g) {
  const rows = [];
  for (let i = 0; i < g.moveList.length; i += 2) {
    rows.push(`<div class="row2"><span class="n">${i / 2 + 1}.</span><span>${ctx.esc(g.moveList[i].san || '')}</span><span>${ctx.esc(g.moveList[i + 1]?.san || '')}</span></div>`);
  }
  return `<h4>Moves</h4>${rows.join('') || '<p class="empty">White moves first. Tap a piece, then where it goes, or drag it.</p>'}`;
}

// ============================== LUDO ==============================
const LCOL = { red: '#e53935', green: '#2e9e44', yellow: '#f6c21c', blue: '#1e6fe0' }; // the classic board colours
const ORDER = ['red', 'green', 'yellow', 'blue'];
const rotC = ([x, y]) => [14 - y, x]; // a cell, a quarter turn clockwise
const rotP = ([x, y]) => [15 - y, x]; // a point
const Q0 = [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0]];
const turnN = (f, p, n) => { for (let i = 0; i < n; i++) p = f(p); return p; };
const TRACK = [0, 1, 2, 3].flatMap((q) => Q0.map((c) => turnN(rotC, c, q)));
const HOMECOL = (q) => [1, 2, 3, 4, 5].map((x) => turnN(rotC, [x, 7], q));
const YARD = (q) => [[2, 2], [4, 2], [2, 4], [4, 4]].map((p) => turnN(rotP, p, q));
const FINISH = (q, i) => turnN(rotP, [6.32, 6.75 + i * 0.5], q);
const center = ([x, y]) => [x + 0.5, y + 0.5];
function tokenPoint(q, p, i) {
  if (p === -1) return YARD(q)[i % 4];
  if (p <= 50) return center(TRACK[(q * 13 + p) % 52]);
  if (p <= 55) return center(HOMECOL(q)[p - 51]);
  return FINISH(q, i % 4);
}
// the colour (board quarter) of a token: in "2 yards each" a player's tokens 4-7 are their second colour
const quarterOf = (st, side, i) => (st.colors ? st.colors[side][Math.floor(i / st.per)] : st.quarter[side]);
const colorNames = (st, side) => (st.colors?.[side] || [st.quarter[side]]).map((q) => ORDER[q][0].toUpperCase() + ORDER[q].slice(1)).join(' + ');
const diceText = (n) => (Array.isArray(n) ? `${n[0]} and ${n[1]}` : String(n));
const star = (cx, cy, R = 0.34, r = 0.15) => Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 5, d = k % 2 ? r : R; return `${(cx + Math.cos(a) * d).toFixed(3)},${(cy + Math.sin(a) * d).toFixed(3)}`; }).join(' ');
function ludoBoard() {
  // the classic printed board: white track, bright yards with white token spots, coloured home lanes
  const parts = [`<defs>${ORDER.map((c) => `<radialGradient id="lg-${c}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${LCOL[c]}"/><stop offset="1" stop-color="${LCOL[c]}"/></radialGradient>`).join('')}</defs>`,
    '<rect width="15" height="15" rx=".3" fill="#ffffff"/>'];
  for (let q = 0; q < 4; q++) {
    const col = LCOL[ORDER[q]];
    const [yx, yy] = turnN(rotP, [0, 0], q), [ex, ey] = turnN(rotP, [6, 6], q);
    const x = Math.min(yx, ex), y = Math.min(yy, ey);
    parts.push(`<rect x="${x}" y="${y}" width="6" height="6" fill="${col}"/><rect x="${x + 0.9}" y="${y + 0.9}" width="4.2" height="4.2" rx=".45" fill="#ffffff" stroke="rgba(0,0,0,.18)" stroke-width=".05"/>`);
    for (const [cx, cy] of YARD(q)) parts.push(`<circle cx="${cx}" cy="${cy}" r=".62" fill="${col}" stroke="#ffffff" stroke-width=".1"/><circle cx="${cx}" cy="${cy}" r=".62" fill="none" stroke="rgba(0,0,0,.2)" stroke-width=".03"/>`);
    for (const [cx, cy] of HOMECOL(q)) parts.push(`<rect x="${cx}" y="${cy}" width="1" height="1" fill="${col}" stroke="#5f5f5f" stroke-width=".035"/>`);
    const [sx, sy] = TRACK[q * 13];
    parts.push(`<rect x="${sx}" y="${sy}" width="1" height="1" fill="${col}" stroke="#5f5f5f" stroke-width=".035"/>`);
    // home triangle
    const tri = [[6, 6], [7.5, 7.5], [6, 9]].map((p) => turnN(rotP, p, q).join(',')).join(' ');
    parts.push(`<polygon points="${tri}" fill="${col}" stroke="#ffffff" stroke-width=".06"/>`);
  }
  TRACK.forEach(([x, y], i) => {
    if (i % 13 !== 0) parts.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="#ffffff" stroke="#5f5f5f" stroke-width=".035"/>`);
    if (i % 13 === 8) parts.push(`<polygon points="${star(x + 0.5, y + 0.52)}" fill="#c9ced6" stroke="#8d949e" stroke-width=".03" stroke-linejoin="round"/>`);
    if (i % 13 === 0) parts.push(`<polygon points="${star(x + 0.5, y + 0.52)}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width=".05" stroke-linejoin="round"/>`);
  });
  parts.push('<rect x=".06" y=".06" width="14.88" height="14.88" rx=".3" fill="none" stroke="#14222c" stroke-width=".12"/>');
  return parts.join('');
}
const ludo = { shown: 0, anim: null };

export function renderLudo(fresh) {
  const g = game(), st = g.state;
  ctx.renderBars();
  if (fresh || !$('#ludoBoard').dataset.ready) {
    $('#ludoBoard').innerHTML = `<g id="lBase">${ludoBoard()}</g><g id="lTokens"></g>`;
    $('#ludoBoard').dataset.ready = '1';
  }
  // your own yard sits at the bottom left, nearest your thumb, whichever colour you were given
  $('#ludoBoard').style.transform = `rotate(${((3 - (st.quarter[g.you] ?? 3) + 4) % 4) * 90}deg)`;
  const lastMove = st.log.at(-1)?.action === 'move' ? st.log.at(-1) : null; // only a move that just happened walks
  const animate = lastMove && g.ludoPly != null && st.ply > g.ludoPly && !reduce;
  g.ludoPly = st.ply;
  drawTokens(animate ? lastMove : null);
  const mine = mineNow(g);
  const lastRollEntry = [...st.log].reverse().find((e) => e.action === 'roll');
  const shown = st.dice || (Array.isArray(lastRollEntry?.n) ? lastRollEntry.n : [0, 0]);
  // (the log only keeps the last few entries, so a new roll is spotted by the move number)
  const rolled = g.ludoRolls != null && st.ply !== g.ludoRolls && st.log.at(-1)?.action === 'roll' && !reduce;
  g.ludoRolls = st.ply;
  if (rolled) ctx.sound('deal');
  if (g.ludoPickFor != null && !(mine && st.phase === 'move')) g.ludoPickFor = null;
  // the die (or both dice) picked in the tray: forget it once it's used or the turn moves on
  if (g.ludoDie != null && !(mine && st.phase === 'move' && (st.options || []).some((o) => o.die === g.ludoDie))) g.ludoDie = null;
  ludoDiceShow(shown, { rolled, used: st.dice ? st.used : [false, false], canRoll: mine && st.phase === 'roll', color: LCOL[ORDER[st.quarter[st.turn]]], waiting: !!g.pending });
  const myCol = ORDER[st.quarter[g.you]];
  const last = st.log.at(-1);
  const who = (s) => (s === g.you ? 'You' : ctx.nameOf(g, s));
  const left = st.dice ? st.dice.filter((_, d) => !st.used[d]) : [];
  $('#ludoInfo').innerHTML = g.ended || st.result ? 'Game over'
    : mine && g.ludoPickFor != null ? ludoChooser(st, g.ludoPickFor)
    : mine && st.phase === 'move' ? ludoTray(st, g.ludoDie)
    : mine ? (st.phase === 'roll' ? `<b style="color:${LCOL[myCol]}">Your turn</b>: tap the dice to roll${last?.action === 'move' && last.side === g.you ? ' again' : ''}` : `You have <b>${left.join(' and ')}</b> to play: tap a glowing token`)
    : last?.action === 'roll' ? `${ctx.esc(who(last.side))} rolled <b>${diceText(last.n)}</b>${st.turn !== last.side ? ': no move' : ''}` : last?.action === 'three-sixes' ? `${ctx.esc(who(last.side))} rolled three double 6s: turn over`
    : last?.action === 'timeout' ? `${ctx.esc(who(last.side))} ran out of time: turn lost`
    : last?.action === 'move' ? `${ctx.esc(who(last.side))} ${last.from === -1 ? 'brought a token out' : `moved ${last.n}`}${last.captured?.length ? ' and ate a token! It goes home 🏠' : last.to === 56 ? ' and got a token home 🏠' : ''}`
    : `${ctx.esc(ctx.nameOf(g, st.turn))}'s turn`;
  status(g.ended ? 'Game over' : mine ? 'Your turn' : `${ctx.nameOf(g, st.turn)}'s turn`, mine);
  ctx.renderPot();
}

const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
const dieFace = (n) => `<svg viewBox="0 0 30 30"><rect x="1" y="1" width="28" height="28" rx="6" fill="#fff"/>${(PIPS[n] || []).map(([x, y]) => `<circle cx="${7.5 + x * 7.5}" cy="${7.5 + y * 7.5}" r="2.8" fill="#1a2c38"/>`).join('')}${n ? '' : '<text x="15" y="20" text-anchor="middle" font-size="13" font-weight="900" fill="#1a2c38">?</text>'}</svg>`;

// every token with its spot on the board (stacked tokens spread a little) and whether you can move it
function tokenList() {
  const g = game(), st = g.state;
  const where = {}, list = [];
  for (const side of st.sides) {
    st.tokens[side].forEach((p, i) => {
      const q = quarterOf(st, side, i), col = LCOL[ORDER[q]];
      let [x, y] = tokenPoint(q, p, i);
      const key = `${x},${y}`;
      const n = (where[key] = (where[key] || 0) + 1) - 1;
      if (n) { x += (n % 2 ? 0.22 : -0.22); y += n > 1 ? 0.22 : -0.1; }
      const can = side === g.you && mineNow(g) && (g.ludoDie != null ? (st.options || []).some((o) => o.token === i && o.die === g.ludoDie) : st.movable.includes(i));
      list.push({ key: `${side}:${i}`, side, i, x, y, col, q, can });
    });
  }
  return list;
}
// the squares a move walks through, and the tokens it sends home
function movePath(m) {
  const q = quarterOf(game().state, m.side, m.token);
  const steps = m.from === -1 ? [-1, 0] : Array.from({ length: m.to - m.from + 1 }, (_, k) => m.from + k);
  if (m.home) steps.push(56); // it ate a token: straight home
  return { key: `${m.side}:${m.token}`, pts: steps.map((p) => tokenPoint(q, p, m.token)), captured: m.captured.map((c) => `${c.side}:${c.token}`) };
}

// ---- the dice: two real cubes in the middle of the board. They are thrown up, tumble and land on the numbers
// the server rolled. Each die turns its own way and for its own time, so no two throws look alike.
const FACE_AT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }; // cube turn that brings a face to the front
const diceMem = { at: [[0, 0], [0, 0]], face: [0, 0], anims: [] };
const pipsSvg = (n) => `<svg viewBox="0 0 30 30">${(PIPS[n] || []).map(([x, y]) => `<circle cx="${7.5 + x * 7.5}" cy="${7.5 + y * 7.5}" r="${n === 1 ? 3.6 : 2.9}" fill="${n === 1 ? '#e53935' : '#16222c'}"/>`).join('')}</svg>`;
function ludoDiceShow(shown, { rolled, used, canRoll, color, waiting }) {
  const box = $('#ludoDice');
  if (!box.dataset.ready) {
    box.dataset.ready = '1';
    box.innerHTML = [0, 1].map((d) => `<span class="die3" data-d="${d}"><i class="dieShadow"></i><span class="dieLift"><span class="cube">${[1, 2, 3, 4, 5, 6].map((n) => `<b class="f f${n}">${pipsSvg(n)}</b>`).join('')}</span></span></span>`).join('') + '<em class="diceTap">TAP</em>';
  }
  const size = Math.max(22, Math.round($('#ludoBoard').getBoundingClientRect().width * 0.092));
  box.style.setProperty('--s', `${size}px`);
  box.style.setProperty('--c', color);
  box.disabled = !canRoll;
  box.classList.toggle('ready', canRoll && !waiting);
  [...box.querySelectorAll('.die3')].forEach((die, d) => {
    const n = shown[d] || diceMem.face[d] || (d ? 5 : 6), [tx, ty] = FACE_AT[n];
    const cube = die.querySelector('.cube'), lift = die.querySelector('.dieLift'), shade = die.querySelector('.dieShadow');
    die.classList.toggle('used', !!used[d]);
    const rest = `rotateX(${tx}deg) rotateY(${ty}deg)`;
    if (rolled && shown[d]) {
      diceMem.anims[d]?.forEach((a) => a.cancel());
      const [fx, fy] = diceMem.at[d], dir = d ? -1 : 1, ms = 900 + d * 140 + Math.random() * 120;
      const sx = tx + dir * 360 * (2 + Math.floor(Math.random() * 2)), sy = ty - dir * 360 * (2 + Math.floor(Math.random() * 2));
      const drift = (d ? 1 : -1) * size * (0.1 + Math.random() * 0.25), up = size * (1 + Math.random() * 0.35), tilt = (Math.random() * 50 - 25).toFixed(0);
      cube.style.transform = rest;
      diceMem.anims[d] = [
        cube.animate([{ transform: `rotateX(${fx}deg) rotateY(${fy}deg)` }, { transform: `rotateX(${sx}deg) rotateY(${sy}deg)` }], { duration: ms, easing: 'cubic-bezier(.16,.72,.3,1)' }),
        lift.animate([
          { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translate3d(${drift}px,${-up}px,0) rotate(${tilt}deg) scale(1.55)`, offset: 0.34, easing: 'cubic-bezier(.5,0,.8,.4)' },
          { transform: `translate3d(${drift * 0.5}px,0,0) rotate(${-tilt / 3}deg) scale(1)`, offset: 0.66, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translate3d(${drift * 0.2}px,${-up * 0.2}px,0) rotate(0deg) scale(1.1)`, offset: 0.8, easing: 'cubic-bezier(.5,0,.8,.4)' },
          { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', offset: 0.92 },
          { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)' },
        ], { duration: ms }),
        shade.animate([{ transform: 'scale(1)', opacity: 0.45 }, { transform: 'scale(.55)', opacity: 0.16, offset: 0.34 }, { transform: 'scale(1)', opacity: 0.45, offset: 0.66 }, { transform: 'scale(.9)', opacity: 0.35, offset: 0.8 }, { transform: 'scale(1)', opacity: 0.45 }], { duration: ms }),
      ];
      setTimeout(() => { if (game()?.game === 'ludo') { ctx.sound('bump'); buzz(12); } }, ms * 0.66); // the landing
    } else if (!diceMem.anims[d]?.some((a) => a.playState === 'running')) cube.style.transform = rest;
    diceMem.at[d] = [tx, ty]; diceMem.face[d] = n;
  });
}

// ---- the tokens: one drawing each, kept for the whole game, so every change of place is a smooth slide or hop
const tokenBody = (q) => { const c = ORDER[q]; return `<circle r=".66" fill="transparent"/><circle r=".6" fill="none" stroke="#fff" stroke-width=".1" class="ring"/><g class="lBody"><ellipse cy=".13" rx=".42" ry=".35" fill="rgba(0,0,0,.32)"/><circle r=".44" fill="#fff"/><circle r=".37" fill="url(#lg-${c})" stroke="rgba(0,0,0,.35)" stroke-width=".05"/><circle r=".17" fill="rgba(255,255,255,.92)"/><circle r=".1" fill="${LCOL[c]}"/><ellipse cx="-.14" cy="-.17" rx=".12" ry=".07" fill="#fff" opacity=".85" transform="rotate(-35 -.14 -.17)"/></g>`; };
const STEP_MS = 200;
const putToken = (el, x, y, small) => { el.style.transform = `translate(${x}px, ${y}px) scale(${small ? 0.7 : 1})`; };
function drawTokens(moving) {
  const g = game(), st = g.state, host = $('#lTokens'), list = tokenList();
  const key = `${g.id}:${list.length}`;
  if (host.dataset.key !== key) {
    host.dataset.key = key;
    clearTimeout(ludo.anim);
    host.innerHTML = list.map((t) => `<g class="lTok now" data-side="${t.side}" data-i="${t.i}">${tokenBody(t.q)}</g>`).join('');
  }
  const els = Object.fromEntries([...host.children].map((el) => [`${el.dataset.side}:${el.dataset.i}`, el]));
  const home = (t) => st.tokens[t.side][t.i] === 56;
  const walk = moving ? movePath(moving) : null;
  for (const t of list) {
    const el = els[t.key];
    el.classList.toggle('can', t.can);
    el.dataset.ltoken = t.can ? t.i : '';
    if (walk && (t.key === walk.key || walk.captured.includes(t.key))) continue; // these two are placed by the walk below
    putToken(el, t.x, t.y, home(t));
  }
  requestAnimationFrame(() => { for (const el of host.children) el.classList.remove('now'); }); // first placing: no slide
  // tokens that can move sit on top, so a tap always finds them
  for (const t of list) if (t.can) host.appendChild(els[t.key]);
  if (!walk) return;
  // walk the moved token square by square (a little hop on each), then send what it ate back home
  const el = els[walk.key], pts = walk.pts, at = Object.fromEntries(list.map((t) => [t.key, t]));
  if (!el) return;
  const hit = walk.captured.map((k) => els[k]).filter(Boolean);
  const target = pts[moving.home ? pts.length - 2 : pts.length - 1];
  for (const h of hit) { h.classList.add('now'); putToken(h, target[0], target[1]); }
  host.appendChild(el);
  el.classList.add('now'); putToken(el, pts[0][0], pts[0][1]);
  let k = 0;
  clearTimeout(ludo.anim);
  const done = () => { el.classList.remove('walking'); const t = at[walk.key]; putToken(el, t.x, t.y, home(t)); };
  const step = () => {
    k++;
    if (game() !== g) return;
    if (k >= pts.length) {
      if (!hit.length) return done();
      ctx.sound('capture'); buzz([30, 40, 60]);
      for (const h of hit) { const t = at[`${h.dataset.side}:${h.dataset.i}`]; h.classList.remove('now'); h.classList.add('eaten'); putToken(h, t.x, t.y); setTimeout(() => h.classList.remove('eaten'), 650); }
      return done();
    }
    el.classList.remove('now'); el.classList.add('walking');
    const last = k === pts.length - 1, jump = moving.home && last; // it ate a token: one long flight home
    el.style.transitionDuration = jump ? '.55s' : '';
    putToken(el, pts[k][0], pts[k][1], jump);
    el.querySelector('.lBody').animate([{ transform: 'scale(1)' }, { transform: `scale(${jump ? 1.7 : 1.32})`, offset: 0.45 }, { transform: 'scale(1)' }], { duration: jump ? 550 : STEP_MS, easing: 'ease-out' });
    ctx.sound('move');
    ludo.anim = setTimeout(step, jump ? 560 : STEP_MS);
  };
  ludo.anim = setTimeout(step, 60);
}

// You tapped a token: with one way to move it, it goes; with more (die 1, die 2, or both), you choose.
function ludoPick(token) {
  const g = game();
  if (g?.game !== 'ludo' || !mineNow(g) || g.pending || g.state.phase !== 'move') return;
  const opts = (g.state.options || []).filter((o) => o.token === token);
  if (!opts.length) return;
  // a number picked in the tray first: that token moves by it
  if (g.ludoDie != null) {
    const o = opts.find((x) => x.die === g.ludoDie);
    if (!o) return ctx.toast('That token can\'t move by that number: pick another number or token');
    const die = g.ludoDie;
    g.ludoDie = null;
    return ludoGo(token, die);
  }
  if (opts.length === 1) return ludoGo(token, opts[0].die);
  g.ludoPickFor = token;
  renderLudo();
}
function ludoGo(token, die) {
  const g = game();
  g.ludoPickFor = null;
  if (!goNow(g, ludoRules, { action: 'move', token, die })) return;
  ctx.holdTable(g, ctx.ludoHold(g.state)); // the walk is finished before the next news
  ctx.render();
}
function ludoChooser(st, token) {
  const opts = (st.options || []).filter((o) => o.token === token);
  const label = (o) => (o.die === 'both' ? `${st.dice[0]} + ${st.dice[1]} = ${st.dice[0] + st.dice[1]}` : st.tokens[st.turn][token] === -1 ? `${st.dice[o.die]}: bring it out` : `Move ${st.dice[o.die]}`);
  return `<span class="ldChoose">${opts.map((o) => `<button class="btn small" data-ldie="${o.die}" data-ltok="${token}">${label(o)}</button>`).join('')}<button class="btn small ghost" data-ldie="x">✕</button></span>`;
}

// The dice tray (like the Ludo apps): one button per die and one for both together, e.g. [6] [7] [1].
// Pick a number, then the token; or tap a token straight away.
function ludoTray(st, sel) {
  const opts = st.options || [];
  const btn = (die, label, sub) => {
    const ok = opts.some((o) => o.die === die);
    return `<button class="ldTray ${sel === die ? 'on' : ''}" data-lsel="${die}" ${ok ? '' : 'disabled'}><b>${label}</b><small>${sub}</small></button>`;
  };
  const free = [0, 1].filter((d) => !st.used[d]);
  const parts = free.map((d) => btn(d, st.dice[d], st.dice[d] === 6 && st.tokens[st.turn].includes(-1) ? 'or bring out' : 'die'));
  if (free.length === 2) parts.splice(1, 0, btn('both', st.dice[0] + st.dice[1], 'both'));
  return `<span class="ldTrayRow">${parts.join('')}</span><small class="ldHint">${sel != null ? 'Now tap a glowing token' : 'Pick a number, then a token (or tap a token)'}</small>`;
}

function ludoRoll() {
  const g = game();
  if (!mineNow(g) || g.state.phase !== 'roll') return;
  g.pending = true;
  const d = $('#ludoDice');
  d.classList.remove('ready');
  for (const die of d.querySelectorAll('.dieLift')) die.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22) rotate(8deg)' }, { transform: 'scale(1.1) rotate(-6deg)' }], { duration: 260, easing: 'ease-out' });
  ctx.sound('card');
  send({ action: 'roll' });
}

export function ludoFeed(g) {
  const who = (s) => (s === g.you ? 'You' : ctx.nameOf(g, s));
  const lines = [...g.state.log].reverse().map((e) => `<div class="line">${ctx.esc(e.action === 'roll' ? `${who(e.side)} rolled ${diceText(e.n)}`
    : e.action === 'three-sixes' ? `${who(e.side)}: three double 6s, turn over`
    : e.action === 'timeout' ? `${who(e.side)} ran out of time: turn lost`
    : `${who(e.side)} moved${e.from === -1 ? ' a token out' : ''}${e.to === 56 ? ' a token home 🏠' : ''}${e.captured.length ? ', ate a token and went home 🏠' : ''}`)}</div>`);
  return `<h4>Table</h4>${lines.join('') || '<p class="empty">Roll a 6 to bring a token out.</p>'}
    <h4 style="margin-top:10px">Rules</h4><p class="empty">A 6 brings a token out. Only a double six rolls again (three in a row lose the turn). Eat a token and yours goes straight home. ★ squares are safe${g.state.safeStart === false ? '; start squares are not, at this table' : ', and so are start squares'}. Out of time = turn lost.</p>`;
}

// ============================== 8-BALL ==============================
const BALL = { 1: '#f5c518', 2: '#1e4fd1', 3: '#d32f2f', 4: '#6a1b9a', 5: '#f57c00', 6: '#2e7d32', 7: '#7b1f1f', 8: '#111' };
const RAIL = 50;
const pool = { aim: Math.PI, power: 0.6, anim: null, drag: null, cue: null, frames: null };

function poolBalls() {
  const g = game();
  return pool.frames ? pool.frames : g.state.balls.map((b) => ({ ...b, ...(pool.rest?.[b.n] || {}) }));
}
// On phones the table stands upright (break from the bottom), like the pool games people know;
// on wide screens it lies sideways. The physics always uses the same sideways table.
const LW = PW + RAIL * 2, LH = PH + RAIL * 2; // the sideways table with its rails, in canvas pixels
const upright = () => innerWidth < 760;
function poolCanvas() {
  const cv = $('#poolCanvas'), up = upright();
  const w = up ? LH : LW, h = up ? LW : LH;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.classList.toggle('upright', up);
  const x = cv.getContext('2d');
  // draw in sideways-table coordinates; when upright, turn them a quarter turn (head of the table at the bottom)
  if (up) x.setTransform(0, -1, 1, 0, 0, LW); else x.setTransform(1, 0, 0, 1, 0, 0);
  return { cv, x, up };
}
// The 3D table (loaded the first time pool is shown); the flat table stays as the fallback and the "Flat view".
const p3 = { view: null, loading: null, failed: false };
const pool3dOn = () => !!p3.view && $('#poolTable').classList.contains('is3d');
function pool3d() {
  if (p3.view || p3.failed) return p3.view;
  p3.loading ||= ctx.sure(() => import('/versusx/pool3d.js')).then((m) => m.createPool3d($('#pool3d')))
    .then((v) => {
      p3.view = v; p3.failed = !v;
      $('#poolTable').classList.toggle('is3d', !!v && ctx.wants3d('pool'));
      if (v) { drawPool(); if (game()?.game === 'pool') poolText(); }
    })
    .catch((e) => { console.warn('3D pool unavailable', e); p3.failed = true; $('#poolTable').classList.remove('is3d', 'wait3d'); });
  return null;
}
// in 3D: behind the cue ball while you aim; overhead to watch, for ball in hand and to call the pocket
function poolCamMode() {
  const g = game(), st = g.state;
  const mine = mineNow(g) && !pool.frames;
  if (pool.striking) return 'aim'; // the cue is going through: the camera rises right after
  // ball in hand: place the ball from above first, then the close-up to aim
  return mine && !(st.ballInHand && !pool.placed) && !(st.onEight && pool.call == null) && !pool.topView ? 'aim' : 'top';
}
function drawPool3d() {
  const g = game(), st = g.state, mine = mineNow(g) && !pool.frames;
  const balls = poolBalls();
  p3.view.set({
    balls, cue: !pool.frames && st.ballInHand && pool.cue ? { ...pool.cue } : null,
    aim: pool.aim, power: pool.pulling ? pool.power : 0, aiming: mine, playing: !!pool.frames,
    strikeAt: pool.strikeAt || 0, strikePower: pool.power,
    inHand: mine && !!st.ballInHand, calling: mine && st.onEight, called: pool.call,
  });
  p3.view.mode(poolCamMode());
  // ball in hand: the button only ever says what it will do next (it used to say "Aim from here" while the table
  // was really waiting for a called pocket, and pressing it went round in circles)
  const topNow = poolCamMode() === 'top', placing = mine && !!st.ballInHand && !pool.placed;
  $('#poolCam').textContent = placing ? '✓ Aim from here' : mine && st.ballInHand ? '✥ Move the ball' : topNow ? '🎱 Cue view' : '⬆ Top view';
  $('#poolCam').classList.toggle('hidden', !mine); // only useful while it's your shot
  $('#poolCam').classList.toggle('go', placing);
  $('#poolFine').classList.toggle('off', !mine || poolCamMode() !== 'aim');
  $('#poolPull').classList.toggle('off', !mine);
}

function drawPool() {
  if (game()?.game !== 'pool') { cancelAnimationFrame(pool.anim); pool.frames = null; return; } // left the table while it was loading or playing a shot
  pool3d();
  if (pool3dOn()) return drawPool3d();
  const g = game(), st = g.state, { x, up } = poolCanvas();
  x.clearRect(-10, -10, LW + 20, LH + 20);
  // wooden rails
  const wood = x.createLinearGradient(0, 0, 0, LH);
  wood.addColorStop(0, '#7b4423'); wood.addColorStop(0.5, '#5a2f17'); wood.addColorStop(1, '#7b4423');
  x.fillStyle = wood; roundRect(x, 0, 0, LW, LH, 30); x.fill();
  x.strokeStyle = 'rgba(255,220,170,.25)'; x.lineWidth = 2; roundRect(x, 6, 6, LW - 12, LH - 12, 26); x.stroke();
  // cushions (a darker green edge) and the teal cloth
  x.fillStyle = '#0d6b63'; x.fillRect(RAIL - 12, RAIL - 12, PW + 24, PH + 24);
  const cloth = x.createRadialGradient(RAIL + PW / 2, RAIL + PH / 2, 60, RAIL + PW / 2, RAIL + PH / 2, PW * 0.65);
  cloth.addColorStop(0, '#22a397'); cloth.addColorStop(1, '#14857b');
  x.fillStyle = cloth; x.fillRect(RAIL, RAIL, PW, PH);
  // head string and foot spot
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 2; x.beginPath(); x.moveTo(RAIL + PW * 0.25, RAIL); x.lineTo(RAIL + PW * 0.25, RAIL + PH); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.arc(RAIL + PW * 0.72, RAIL + PH / 2, 3, 0, 7); x.fill();
  // pockets: black holes with a leather rim
  const calling = !pool.frames && mineNow(g) && st.onEight;
  POCKETS.forEach((p, i) => {
    x.fillStyle = '#2a1608'; x.beginPath(); x.arc(RAIL + p.x, RAIL + p.y, p.r * 1.25, 0, 7); x.fill();
    const hole = x.createRadialGradient(RAIL + p.x, RAIL + p.y, 1, RAIL + p.x, RAIL + p.y, p.r * 1.02);
    hole.addColorStop(0, '#000'); hole.addColorStop(1, '#1a1a1a');
    x.fillStyle = hole; x.beginPath(); x.arc(RAIL + p.x, RAIL + p.y, p.r * 1.02, 0, 7); x.fill();
    // on the 8: every pocket can be called; the called one gets a solid ring
    if (calling) {
      const on = pool.call === i;
      x.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,.55)'; x.lineWidth = on ? 4 : 2;
      x.setLineDash(on ? [] : [5, 5]);
      x.beginPath(); x.arc(RAIL + p.x, RAIL + p.y, p.r * 1.45, 0, 7); x.stroke(); x.setLineDash([]);
    }
  });
  // diamond sights on the rails
  x.fillStyle = '#efe6d2';
  for (let i = 1; i < 8; i++) if (i !== 4) for (const yy of [RAIL / 2, LH - RAIL / 2]) diamond(x, (LW * i) / 8, yy);
  for (let i = 1; i < 4; i++) for (const xx of [RAIL / 2, LW - RAIL / 2]) diamond(x, xx, (LH * i) / 4);
  const balls = poolBalls();
  let cue = balls.find((b) => b.n === 0);
  if (!pool.frames && st.ballInHand && pool.cue) cue = { n: 0, ...pool.cue };
  // aim line, while it's your shot
  if (!pool.frames && mineNow(g) && cue) {
    const dx = Math.cos(pool.aim), dy = Math.sin(pool.aim);
    let tHit = Infinity, hitBall = null;
    for (const b of balls) {
      if (b.n === 0) continue;
      const fx = b.x - cue.x, fy = b.y - cue.y, proj = fx * dx + fy * dy;
      if (proj <= 0) continue;
      const perp2 = fx * fx + fy * fy - proj * proj;
      if (perp2 > 4 * PR * PR) continue;
      const t = proj - Math.sqrt(4 * PR * PR - perp2);
      if (t < tHit) { tHit = t; hitBall = b; }
    }
    const len = Math.min(tHit, 1400);
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(RAIL + cue.x, RAIL + cue.y); x.lineTo(RAIL + cue.x + dx * len, RAIL + cue.y + dy * len); x.stroke();
    if (hitBall) {
      const gx = cue.x + dx * tHit, gy = cue.y + dy * tHit;
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.beginPath(); x.arc(RAIL + gx, RAIL + gy, PR, 0, 7); x.stroke();
      const nx = hitBall.x - gx, ny = hitBall.y - gy, nl = Math.sqrt(nx * nx + ny * ny) || 1;
      x.strokeStyle = 'rgba(255,255,255,.6)'; x.setLineDash([6, 6]);
      x.beginPath(); x.moveTo(RAIL + hitBall.x, RAIL + hitBall.y); x.lineTo(RAIL + hitBall.x + (nx / nl) * 90, RAIL + hitBall.y + (ny / nl) * 90); x.stroke();
      x.setLineDash([]);
    }
    // the cue stick: white tip, maple shaft, dark wrapped butt; pulled back by the power
    const back = 30 + pool.power * 90, L = 320;
    const sx0 = RAIL + cue.x - dx * (PR + back), sy0 = RAIL + cue.y - dy * (PR + back);
    x.lineCap = 'round';
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 9; x.beginPath(); x.moveTo(sx0 + 4, sy0 + 5); x.lineTo(sx0 - dx * L + 4, sy0 - dy * L + 5); x.stroke();
    const seg = (a, b, col, wdt) => { x.strokeStyle = col; x.lineWidth = wdt; x.beginPath(); x.moveTo(sx0 - dx * a, sy0 - dy * a); x.lineTo(sx0 - dx * b, sy0 - dy * b); x.stroke(); };
    seg(0, 6, '#f4f1ea', 6); seg(6, 14, '#e8e2d2', 6); seg(14, 200, '#e2c48e', 7); seg(200, 240, '#1f1a16', 8); seg(240, L, '#5a2a14', 9);
    x.lineWidth = 1;
  }
  for (const b of balls) if (b.sink != null) drawBall(x, b, up);
  for (const b of balls) if (b.sink == null && !(b.n === 0 && cue && cue !== b)) drawBall(x, b.n === 0 && cue ? cue : b, up);
  if (cue && !balls.includes(cue)) drawBall(x, cue, up);
}
function diamond(x, cx, cy) { x.beginPath(); x.moveTo(cx, cy - 5); x.lineTo(cx + 4, cy); x.lineTo(cx, cy + 5); x.lineTo(cx - 4, cy); x.closePath(); x.fill(); }
function drawBall(x, b, up) {
  let cx = RAIL + b.x, cy = RAIL + b.y, r = PR, dark = 0;
  if (b.sink != null) { // dropping into the pocket: slides to its middle, gets smaller and darker
    const p = POCKETS[b.pocket] || POCKETS[0], k = Math.min(1, b.sink);
    cx += (RAIL + p.x - cx) * k; cy += (RAIL + p.y - cy) * k;
    r = PR * (1 - 0.45 * k); dark = 0.75 * k;
  } else { x.fillStyle = 'rgba(0,0,0,.32)'; x.beginPath(); x.ellipse(cx + 3, cy + 4, PR * 1.05, PR * 0.95, 0, 0, 7); x.fill(); }
  const col = b.n === 0 ? '#f8f6ef' : BALL[b.n > 8 ? b.n - 8 : b.n];
  // rolling: the side facing up turns over in the direction of travel
  const ph = (b.roll || 0) / PR, ux = b.dx || 0, uy = b.dy || 0;
  const off = Math.sin(ph) * r * 0.62, face = Math.cos(ph);
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip();
  if (b.n > 8) {
    x.fillStyle = '#f8f6ef'; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    // the stripe is a band round the ball: seen from above it slides across as the ball rolls
    x.save(); x.translate(cx + ux * off, cy + uy * off); x.rotate(Math.atan2(uy, ux) + Math.PI / 2);
    x.fillStyle = col; x.fillRect(-r * 1.2, -r * 0.55 * Math.max(0.35, Math.abs(face)), r * 2.4, r * 1.1 * Math.max(0.35, Math.abs(face))); x.restore();
  } else { x.fillStyle = col; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
  // the number disc (the red dot on the cue ball), visible while it's on the top half
  if (face > 0.05) {
    x.save(); x.translate(cx + ux * off, cy + uy * off); x.rotate(Math.atan2(uy, ux));
    x.scale(Math.max(0.2, face), 1);
    if (b.n) {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, r * 0.48, 0, 7); x.fill();
      x.rotate(-Math.atan2(uy, ux) + (up ? Math.PI / 2 : 0)); // numbers stay upright
      x.fillStyle = '#111'; x.font = `bold ${r * 0.72}px Inter, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(b.n), 0, 0.5);
    } else { x.fillStyle = '#c62828'; x.beginPath(); x.arc(0, 0, r * 0.16, 0, 7); x.fill(); }
    x.restore();
  }
  x.restore();
  // light from above: a bright spot, and shading towards the edge
  const shine = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r);
  shine.addColorStop(0, 'rgba(255,255,255,.75)'); shine.addColorStop(0.28, 'rgba(255,255,255,0)'); shine.addColorStop(0.8, 'rgba(0,0,0,.12)'); shine.addColorStop(1, 'rgba(0,0,0,.38)');
  x.fillStyle = shine; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  if (dark) { x.fillStyle = `rgba(0,0,0,${dark})`; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
}
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

export function renderPool() {
  const g = game(), st = g.state;
  ctx.renderBars();
  // a new game: aim at the rack for the break, with nothing left over from the last table
  if (g.poolAimFor !== g.id) {
    g.poolAimFor = g.id;
    cancelAnimationFrame(pool.anim);
    Object.assign(pool, { aim: 0, call: null, topView: false, frames: null, rest: null, striking: false, strikeAt: 0, pulling: null, drag: null, cue: null, placed: false });
  }
  // a new shot came in: play it back with the same physics the server used
  if (st.lastShot && g.poolPly !== st.ply && g.poolPly != null && !reduce && !document.hidden) {
    const shot = st.lastShot, frames = [], rolled = {}, last = {}, SINK = 0.32;
    const cues = []; // sounds, by frame: the crack of the first contact, each ball that drops
    let struck = false;
    const gone = new Set();
    simulate(shot.before, shot.vx, shot.vy, {
      brk: !!shot.brk,
      onFrame: (balls, t) => { if (!struck && balls.some((b) => b.n && (b.vx || b.vy))) { struck = true; cues.push([frames.length, shot.brk ? 'break' : 'clack']); }
        for (const b of balls) if (b.in && !gone.has(b.n)) { gone.add(b.n); cues.push([frames.length, 'pot']); }
        frames.push(balls.filter((b) => !b.in || t - b.inAt < SINK).map((b) => {
        const was = last[b.n] || b, dx = b.x - was.x, dy = b.y - was.y, d = Math.hypot(dx, dy);
        const r = (rolled[b.n] ||= { roll: 0, dx: 1, dy: 0 });
        if (d > 0.01) { r.roll += d; r.dx = dx / d; r.dy = dy / d; }
        last[b.n] = { x: b.x, y: b.y };
        return { n: b.n, x: b.x, y: b.y, roll: r.roll, dx: r.dx, dy: r.dy, ...(b.in ? { sink: (t - b.inAt) / SINK, pocket: b.pocket } : {}) };
      })); },
    });
    // the table at rest keeps each ball turned the way it stopped
    pool.rest = Object.fromEntries(Object.entries(rolled).map(([n, r]) => [n, r]));
    const fromCue = pool3dOn() && shot.side === g.you && p3.view.getMode() === 'aim';
    const t0 = performance.now() + (fromCue ? 700 : 0);
    if (fromCue) { pool.striking = true; pool.strikeAt = performance.now(); setTimeout(() => { pool.striking = false; drawPool(); }, 180); }
    cancelAnimationFrame(pool.anim);
    // driven by the clock, not by frames: a hidden tab catches up instead of freezing mid-shot
    const step = () => {
      const i = Math.max(0, Math.floor(((performance.now() - t0) / 1000) * 60));
      while (cues.length && cues[0][0] <= i) { const [, k] = cues.shift(); ctx.sound(k); if (k === 'break') { p3.view?.kick?.(Math.hypot(shot.vx, shot.vy) / 2600); try { navigator.vibrate?.(40); } catch {} } }
      if (i < frames.length) { pool.frames = frames[i]; drawPool(); pool.anim = requestAnimationFrame(step); }
      else { pool.frames = null; drawPool(); afterShot(); poolText(); }
    };
    ctx.sound('move'); // the tip on the cue ball
    pool.anim = requestAnimationFrame(step);
  }
  const myTurnNow = g.poolPly !== st.ply && mineNow(g) && st.broken;
  if (g.poolPly !== st.ply && mineNow(g)) pool.topView = false;
  if (g.poolPly !== st.ply) { pool.cue = null; pool.placed = false; } // a new shot: never keep where the white ball was put last time
  g.poolPly = st.ply;
  if (st.ballInHand && !pool.cue) {
    pool.placed = !st.broken; // the break: the ball is on its spot already, go straight to the cue (Top view moves it)
    const c = st.balls.find((b) => b.n === 0);
    pool.cue = c ? { x: c.x, y: c.y } : { x: PW * 0.22, y: PH / 2 };
    if (!freeSpot(st.balls, pool.cue.x, pool.cue.y, st.ballInHand === 'kitchen')) pool.cue = findSpot(st);
  }
  if (!st.ballInHand) { pool.cue = null; pool.placed = false; }
  if (myTurnNow) aimAtNearest(st, g.you);
  if (!pool.frames) drawPool();
  poolText();
  ctx.renderPot();
}
// each turn starts with the cue pointing at your nearest ball (as the big pool games do), not wherever it was
function aimAtNearest(st, you) {
  const cue = st.ballInHand && pool.cue ? pool.cue : st.balls.find((b) => b.n === 0);
  if (!cue) return;
  const grp = st.groups?.[you];
  const mine = (b) => (grp === 'solids' ? b.n >= 1 && b.n <= 7 : grp === 'stripes' ? b.n >= 9 : b.n !== 8);
  let targets = st.balls.filter((b) => b.n !== 0 && mine(b));
  if (!targets.length) targets = st.balls.filter((b) => b.n === 8);
  let best = null;
  for (const b of targets) { const d = Math.hypot(b.x - cue.x, b.y - cue.y); if (!best || d < best.d) best = { b, d }; }
  if (best) pool.aim = Math.atan2(best.b.y - cue.y, best.b.x - cue.x);
}
function findSpot(st) {
  for (let x = PW * 0.2; x < PW; x += 25) for (let y = PH / 2; y > 20; y -= 25) {
    if (freeSpot(st.balls, x, y, st.ballInHand === 'kitchen')) return { x, y };
    if (freeSpot(st.balls, x, PH - y, st.ballInHand === 'kitchen')) return { x, y: PH - y };
  }
  return { x: PW * 0.22, y: PH / 2 };
}
// why a shot was a foul (missing a pot is never one by itself)
const POOL_FOULS = { scratch: 'cue ball potted', 'no-hit': 'no ball hit', 'wrong-ball': 'wrong ball hit first', 'no-rail': 'no ball reached a cushion', time: 'out of time', 'wrong-pocket': 'wrong pocket' };
function afterShot() {
  if (game()?.game !== 'pool') return;
  const g = game(), sh = g.state.lastShot;
  if (!sh) return;
  const foul = { scratch: 'Scratch! The cue ball went in', 'no-hit': 'Foul: no ball was hit', 'wrong-ball': 'Foul: wrong ball hit first', 'no-rail': 'Foul: nothing reached a cushion', time: 'Out of time' }[sh.foul];
  if (foul) ctx.toast(`${foul}. Ball in hand for ${sh.side === g.you ? ctx.nameOf(g, ctx.opponents(g)[0]) : 'you'}.`);
  else if (sh.potted.length) ctx.toast(`${sh.side === g.you ? 'You' : ctx.nameOf(g, sh.side)} potted ${sh.potted.join(', ')}`);
  const good = sh.potted.filter((n) => n !== 0).length;
  if (sh.side === g.you && !sh.foul && good) poolPop(good >= 2 ? 'PERFECT!' : 'NICE!');
  else if (sh.side === g.you && sh.foul) poolPop('FOUL', true);
}
function poolText() {
  if (game()?.game !== 'pool') return; // moved on to another game while a shot was playing
  const g = game(), st = g.state, mine = mineNow(g), opp = ctx.opponents(g)[0];
  const grp = (s) => (st.groups ? (st.groups[s] === 'solids' ? 'Solids (1–7)' : 'Stripes (9–15)') : 'Open table');
  const left = (s) => (st.groups ? st.balls.filter((b) => (st.groups[s] === 'solids' ? b.n >= 1 && b.n <= 7 : b.n >= 9)).length : null);
  $('#poolGroups').innerHTML = `<span>You: <b>${grp(g.you)}</b>${left(g.you) != null ? ` · ${left(g.you)} left` : ''}</span><span>${ctx.esc(ctx.nameOf(g, opp))}: <b>${grp(opp)}</b></span>`;
  $('#poolShoot').disabled = !mine || !!pool.frames;
  $('#poolInfo').textContent = g.ended || st.result ? 'Game over'
    : !mine ? (!st.broken ? `${ctx.nameOf(g, st.turn)} is breaking…` : st.opponentInHand ? `${ctx.nameOf(g, st.turn)} has ball in hand…` : `${ctx.nameOf(g, st.turn)} is shooting…`)
    : st.ballInHand && !(pool3dOn() && pool.placed) ? `Ball in hand: drag the white ball${st.ballInHand === 'kitchen' ? ' (behind the line)' : ''}${pool3dOn() ? ' and let go: then you aim from behind it' : ', then aim and shoot'}`
    : st.onEight ? (pool.call == null ? (st.ballInHand ? 'Ball placed. Now tap the pocket you are calling for the 8' : 'On the 8: tap the pocket you are calling, then aim and shoot') : 'Pocket called. Aim at the 8 and shoot (tap another pocket to change)')
    : pool3dOn() ? (poolCamMode() === 'aim' ? 'Slide to aim, roll the wheel on the left to fine-tune · pull the cue down and let go' : 'Drag on the table to aim · pull the cue down to shoot')
    : 'Drag on the table to aim · set power · Shoot';
  status(g.ended ? 'Game over' : mine ? (st.broken ? 'Your shot' : 'Your break') : 'Their shot', mine);
}
function poolPop(text, bad = false) {
  const el = $('#poolPop');
  el.textContent = text;
  el.className = `poolPop ${bad ? 'bad' : ''}`;
  void el.offsetWidth;
  el.classList.add('go');
  clearTimeout(poolPop.t);
  poolPop.t = setTimeout(() => el.classList.add('hidden'), 1400);
}
// ---- 3D input: slide to turn the cue (behind view) or point at the table (top view); ball in hand; pocket calls
function pool3dDown(e) {
  const g = game();
  if (!pool3dOn() || !mineNow(g) || pool.frames) return;
  const st = g.state, mode = p3.view.getMode();
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  const placing = !!st.ballInHand && !pool.placed && mode === 'top';
  if (st.onEight && mode === 'top' && !placing) { // the pocket is called once the white ball is down
    const i = p3.view.pocketAt(e);
    if (i >= 0) { pool.call = i; ctx.sound('move'); poolText(); return drawPool(); }
  }
  const p = p3.view.tableAt(e);
  const cue = st.ballInHand ? pool.cue : st.balls.find((b) => b.n === 0);
  if (placing && p && cue) pool.drag = 'cue'; // touch anywhere on the table: the white ball goes there
  else pool.drag = mode === 'aim' ? 'turn' : 'aim';
  pool.lastX = e.clientX;
  pool3dMove(e);
}
function pool3dMove(e) {
  const g = game();
  if (!pool.drag || !mineNow(g) || !pool3dOn()) return;
  const st = g.state;
  if (pool.drag === 'turn') { // slide sideways: the cue turns (slowly, for fine aim)
    const dx = e.clientX - (pool.lastX ?? e.clientX);
    pool.lastX = e.clientX;
    pool.aim -= dx * 0.0022;
  } else {
    const p = p3.view.tableAt(e);
    if (!p) return;
    if (pool.drag === 'cue') { if (freeSpot(st.balls, p.x, p.y, st.ballInHand === 'kitchen')) pool.cue = { x: p.x, y: p.y }; pool.dropped = true; }
    else {
      const cue = st.ballInHand ? pool.cue : st.balls.find((b) => b.n === 0);
      if (cue && (p.x - cue.x) ** 2 + (p.y - cue.y) ** 2 > 16) pool.aim = Math.atan2(p.y - cue.y, p.x - cue.x);
    }
  }
  drawPool();
}
// the power cue on the right: pull it down, let go to shoot
function poolPullDown(e) {
  const g = game();
  if (!mineNow(g) || pool.frames) return;
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  pool.pulling = { y: e.clientY };
  pool.power = 0;
}
function poolPullMove(e) {
  if (!pool.pulling) return;
  const h = $('#poolPull').getBoundingClientRect().height;
  pool.power = Math.max(0, Math.min(1, (e.clientY - pool.pulling.y) / (h * 0.8)));
  $('#ppCue').style.setProperty('--pull', pool.power);
  drawPool();
}
function poolPullUp() {
  if (!pool.pulling) return;
  pool.pulling = null;
  $('#ppCue').style.setProperty('--pull', 0);
  if (pool.power > 0.04) poolShoot();
  else drawPool();
}

function poolPoint(e) {
  const cv = $('#poolCanvas'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
  const u = (e.clientX - r.left) * k, v = (e.clientY - r.top) * k;
  // upright table: undo the quarter turn
  return upright() ? { x: LW - v - RAIL, y: u - RAIL } : { x: u - RAIL, y: v - RAIL };
}
function poolDown(e) {
  const g = game();
  if (!mineNow(g) || pool.frames) return;
  const p = poolPoint(e), st = g.state;
  if (st.onEight) {
    const i = POCKETS.findIndex((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (q.r * 2.2) ** 2);
    if (i >= 0) { pool.call = i; drawPool(); poolText(); ctx.sound('move'); return; }
  }
  const cue = st.ballInHand ? pool.cue : st.balls.find((b) => b.n === 0);
  if (st.ballInHand && cue && (p.x - cue.x) ** 2 + (p.y - cue.y) ** 2 < (PR * 3) ** 2) pool.drag = 'cue';
  else pool.drag = 'aim';
  try { e.target.setPointerCapture(e.pointerId); } catch {}
  poolMove(e);
}
function poolMove(e) {
  const g = game();
  if (!pool.drag || !mineNow(g)) return;
  const p = poolPoint(e), st = g.state;
  if (pool.drag === 'cue') {
    if (freeSpot(st.balls, p.x, p.y, st.ballInHand === 'kitchen')) pool.cue = { x: p.x, y: p.y };
  } else {
    const cue = st.ballInHand ? pool.cue : st.balls.find((b) => b.n === 0);
    if (cue && (p.x - cue.x) ** 2 + (p.y - cue.y) ** 2 > 16) pool.aim = Math.atan2(p.y - cue.y, p.x - cue.x);
  }
  drawPool();
}
function poolShoot() {
  const g = game();
  if (!mineNow(g) || pool.frames) return;
  if (g.state.onEight && pool.call == null) return ctx.toast('Tap the pocket you are calling for the 8 first');
  const shown = goNow(g, poolRules, { action: 'shoot', angle: pool.aim, power: pool.power, cue: g.state.ballInHand ? pool.cue : undefined, pocket: g.state.onEight ? pool.call : undefined });
  if (!shown) return drawPool();
  pool.call = null;
  $('#poolShoot').disabled = true;
  ctx.render();
}

// ============================== BASKETBALL ==============================
const hoops = { ball: null, zero: 0, raf: null, flash: null };
const HW = 400, HH = 640, RIM_Y = 150;
const rimX = (h) => HW / 2 + h * HW * 0.36;

// the 3D court, loaded the first time; the flat drawing stays if the phone can't do 3D
const h3 = { view: null, loading: null, failed: false };
function hoops3d() {
  if (h3.view || h3.failed) return h3.view;
  h3.loading ||= ctx.sure(() => import('/versusx/hoops3d.js')).then((m) => m.createHoops3d($('#hoops3d')))
    .then((v) => { h3.view = v; h3.failed = !v; $('#hoopsStage').classList.toggle('is3d', !!v); })
    .catch((e) => { console.warn('3D basketball unavailable', e); h3.failed = true; $('#hoopsStage').classList.remove('is3d', 'wait3d'); });
  return null;
}

export function renderHoops() {
  const g = game(), st = g.state;
  ctx.renderBars();
  hoops3d();
  if (st.elapsed != null) hoops.zero = performance.now() - st.elapsed;
  const me = st.last[g.you];
  if (me && me.at !== hoops.seenAt) {
    hoops.seenAt = me.at;
    if (hoops.ball) hoops.ball.result = me; // finish the flight with the server's verdict
    if (h3.view) { h3.view.land(me); setTimeout(() => popScore(me), 1000); }
    if (me.pts) ctx.sound(me.kind === 'swish' ? 'end' : 'capture');
  }
  const opp = ctx.opponents(g)[0];
  $('#hoopsScore').innerHTML = `You <b>${st.scores[g.you]}</b> · ${ctx.esc(ctx.nameOf(g, opp))} <b>${st.scores[opp]}</b>`;
  if (!hoops.raf) hoops.raf = requestAnimationFrame(hoopsLoop);
  status(g.ended || st.result ? 'Game over' : st.done[g.you] ? 'Time! Waiting for the final score…' : 'Swipe up to shoot!', !g.ended && !st.done[g.you]);
  ctx.renderPot();
}

function hoopsLoop() {
  const g = game();
  if (!g || g.game !== 'hoops' || ctx.app.screen !== 'play') { hoops.raf = null; return; }
  const st = g.state, now = performance.now(), ms = now - hoops.zero;
  const cv = $('#hoopsCanvas'), x = cv.getContext('2d');
  const left = Math.max(0, ROUND_MS - ms);
  $('#hoopsTime').textContent = `⏱ ${Math.ceil(left / 1000)}s`;
  $('#hoopsTime').classList.toggle('low', left < 10_000);
  const onFire = st.streak[g.you] >= 3;
  $('#hoopsFire').classList.toggle('hidden', !onFire);
  if (h3.view) {
    // the 3D court draws itself; we only tell it where the hoop is
    h3.view.setHoop(hoopX(st.made[g.you], ms));
    h3.view.setFire(onFire);
    hoops.raf = requestAnimationFrame(hoopsLoop);
    return;
  }
  // night arena: dark stands with spotlights, a glossy floor with neon lines
  const floor = x.createLinearGradient(0, 0, 0, HH);
  floor.addColorStop(0, '#07041a'); floor.addColorStop(0.42, '#1a0b40'); floor.addColorStop(0.43, '#2a1450'); floor.addColorStop(1, '#0c0626');
  x.fillStyle = floor; x.fillRect(0, 0, HW, HH);
  for (const [sx, col] of [[HW * 0.15, 'rgba(255,43,214,'], [HW * 0.85, 'rgba(34,228,255,']]) {
    const beam = x.createLinearGradient(sx, 0, HW / 2, HH * 0.75);
    beam.addColorStop(0, col + '.35)'); beam.addColorStop(1, col + '0)');
    x.fillStyle = beam; x.beginPath(); x.moveTo(sx - 10, 0); x.lineTo(sx + 10, 0); x.lineTo(HW / 2 + 90, HH * 0.75); x.lineTo(HW / 2 - 90, HH * 0.75); x.fill();
  }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${i % 2 ? '255,43,214' : '34,228,255'},.5)`; x.fillRect((i * 97) % HW, 20 + ((i * 53) % 220), 2, 2); } // crowd phone lights
  x.save(); x.shadowColor = '#22e4ff'; x.shadowBlur = 14; x.strokeStyle = '#22e4ff'; x.lineWidth = 3;
  x.beginPath(); x.ellipse(HW / 2, HH * 0.95, HW * 0.42, 70, 0, Math.PI, 0); x.stroke();
  x.strokeStyle = '#ff2bd6'; x.beginPath(); x.moveTo(0, HH * 0.43); x.lineTo(HW, HH * 0.43); x.stroke(); x.restore();
  const hx = rimX(hoopX(st.made[g.you], ms));
  // glass backboard with a neon frame, then the rim
  x.fillStyle = 'rgba(160,220,255,.16)'; roundRect(x, hx - 70, RIM_Y - 95, 140, 90, 6); x.fill();
  x.save(); x.shadowColor = '#22e4ff'; x.shadowBlur = 16; x.strokeStyle = '#7ff0ff'; x.lineWidth = 3; roundRect(x, hx - 70, RIM_Y - 95, 140, 90, 6); x.stroke();
  x.shadowColor = '#ff2bd6'; x.strokeStyle = '#ff5ce0'; x.lineWidth = 4; x.strokeRect(hx - 26, RIM_Y - 60, 52, 40); x.restore();
  x.fillStyle = '#5a6a8a'; x.fillRect(hx - 4, RIM_Y - 5, 8, 10);
  const fire = st.streak[g.you] >= 3;
  // net
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5;
  const swing = hoops.flash && now - hoops.flash < 400 ? Math.sin((now - hoops.flash) / 40) * 4 : 0;
  for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(hx - 30 + i * 10, RIM_Y); x.lineTo(hx - 18 + i * 6 + swing, RIM_Y + 46); x.stroke(); }
  for (const yy of [16, 32]) { x.beginPath(); x.moveTo(hx - 27 + yy / 4, RIM_Y + yy); x.lineTo(hx + 27 - yy / 4, RIM_Y + yy); x.stroke(); }
  x.save(); x.shadowColor = fire ? '#ff7a1a' : '#ff9a3d'; x.shadowBlur = fire ? 28 : 16;
  x.strokeStyle = fire ? '#ffb070' : '#ff8a3d'; x.lineWidth = 6;
  x.beginPath(); x.ellipse(hx, RIM_Y, 34, 7, 0, 0, Math.PI * 2); x.stroke(); x.restore();
  // the ball in flight, or waiting at the bottom
  const b = hoops.ball;
  if (b) {
    const t = Math.min(1, (now - b.t0) / 650);
    const tx = b.aimX, ty = RIM_Y - 10;
    let bx = b.x0 + (tx - b.x0) * t, by = b.y0 + (ty - b.y0) * t - Math.sin(Math.PI * t) * 260;
    let r = 30 - 12 * t;
    if (t >= 1) {
      if (!b.result) { by = ty; } // waiting for the verdict
      else {
        const u = Math.min(1, (now - (b.t1 ||= now)) / 450);
        const res = b.result;
        if (res.pts) { bx = hx + (bx - hx) * (1 - u); by = ty + u * 70; if (!b.flashed) { b.flashed = true; hoops.flash = now; } }
        else if (res.kind === 'rim') { bx += (bx < hx ? -1 : 1) * u * 60; by = ty - Math.sin(Math.PI * u) * 50 + u * 80; }
        else { by = ty + u * 140; bx += (bx - hx) * u; }
        if (u >= 1) {
          popScore(res);
          hoops.ball = null;
        }
      }
    }
    drawBasketball(x, bx, by, r, fire);
  }
  if (!hoops.ball && !st.done[g.you] && !g.ended) drawBasketball(x, HW / 2, HH - 80, 30, fire);
  hoops.raf = requestAnimationFrame(hoopsLoop);
}
function popScore(res) {
  // a miss says how it missed, so the next one can be better (0.13 = a rim's width sideways, 0.72 = the right power)
  const how = res.pts || res.x == null ? '' : [res.power - 0.72 > 0.07 ? 'too long' : res.power - 0.72 < -0.07 ? 'too short' : '',
    res.x - res.hoop > 0.09 ? 'right' : res.x - res.hoop < -0.09 ? 'left' : ''].filter(Boolean).join(', ');
  const text = res.kind === 'swish' ? `SWISH +${res.pts}` : res.pts ? `+${res.pts}` : `${res.kind === 'rim' ? 'Rim out' : 'Miss'}${how ? `: ${how}` : ''}`;
  if (res.kind === 'swish') ctx.bigPop(res.fire ? 'ON FIRE!' : 'SWISH!');
  else if (res.pts && res.fire) ctx.bigPop('ON FIRE!');
  hoops.pop = { at: performance.now(), text, color: res.pts ? '#7cf29a' : '#ff8da1' };
  const el = $('#hoopsPop');
  el.textContent = text;
  el.className = `hoopsPop ${res.pts ? 'good' : 'bad'}`;
  void el.offsetWidth;
  el.classList.add('go');
}
function drawBasketball(x, cx, cy, r, fire) {
  x.save(); x.shadowColor = fire ? '#ff7a1a' : 'rgba(255,140,60,.8)'; x.shadowBlur = fire ? 34 : 14;
  if (fire) { x.fillStyle = 'rgba(255,122,26,.35)'; x.beginPath(); x.arc(cx, cy + r * 0.3, r * 1.5, 0, 7); x.fill(); }
  const gr = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 2, cx, cy, r);
  gr.addColorStop(0, '#ffb066'); gr.addColorStop(1, '#d4631c');
  x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.strokeStyle = '#4a2205'; x.lineWidth = Math.max(1, r / 14);
  x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx + r, cy); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); x.stroke();
  x.beginPath(); x.ellipse(cx, cy, r * 0.55, r, 0, 0, 7); x.stroke();
  x.restore();
}
const swipe = { start: null };
// a ball still flying (by the clock, so a paused animation never blocks the next shot)
const ballBusy = () => (h3.view ? h3.view.busy() : hoops.ball && performance.now() - hoops.ball.t0 < 1100);
function hoopsDown(e) {
  const g = game();
  if (!g || g.game !== 'hoops' || g.ended || g.state.done?.[g.you] || ballBusy()) return;
  swipe.start = { x: e.clientX, y: e.clientY, t: performance.now() };
  try { e.target.setPointerCapture(e.pointerId); } catch {}
}
// while the finger is down: the swipe so far, as aim and power, shown as a guide and a meter
function hoopsSwipe(e) {
  const s = swipe.start, r = $('#hoopsStage').getBoundingClientRect(), k = HH / r.height;
  const dx = (e.clientX - s.x) * k, dy = (e.clientY - s.y) * k;
  return { aim: Math.max(-1.5, Math.min(1.5, dy < -10 ? (dx / -dy) * 1.25 : 0)), power: Math.max(0, -dy / (HH * 0.62)), dy };
}
function hoopsMove(e) {
  if (!swipe.start) return;
  const { aim, power } = hoopsSwipe(e);
  h3.view?.preview?.({ aim, power });
  const m = $('#hoopsMeter');
  m.classList.remove('hidden');
  m.style.setProperty('--p', Math.min(1, power / 1.2));
  m.classList.toggle('sweet', Math.abs(power - 0.72) < 0.09);
}
function hoopsUp(e) {
  const g = game(), s = swipe.start;
  swipe.start = null;
  h3.view?.preview?.(null);
  $('#hoopsMeter')?.classList.add('hidden');
  if (!s || !g || g.game !== 'hoops' || g.ended || ballBusy()) return;
  const r = $('#hoopsStage').getBoundingClientRect(), k = HH / r.height;
  const dx = (e.clientX - s.x) * k, dy = (e.clientY - s.y) * k;
  if (dy > -40) return; // not an upward swipe
  const ms = performance.now() - hoops.zero;
  if (ms - (hoops.lastShot || -1e9) < MIN_GAP_MS) return;
  hoops.lastShot = ms;
  const aim = Math.max(-1.5, Math.min(1.5, (dx / -dy) * 1.25));
  const power = -dy / (HH * 0.62);
  hoops.ball = { x0: HW / 2, y0: HH - 80, aimX: HW / 2 + aim * HW * 0.36, t0: performance.now(), result: null };
  h3.view?.shoot(aim, power);
  send({ action: 'shot', x: aim, power, t: Math.round(ms) });
}

// ============================== TANKS ==============================
const tank = { angle: 45, power: 60, weapon: 'shell', anim: null, view: null };
const ty = (y) => TH - y; // the game counts height up from the ground; the canvas counts down
// the 3D battlefield (tanks3d.js), loaded the first time Tanks is shown; the flat canvas is only the fallback
const t3 = { view: null, loading: null, failed: false };
const tanks3dOn = () => !!t3.view && $('#tanksTable').classList.contains('is3d');
function tanks3d() {
  if (t3.view || t3.failed) return;
  t3.loading ||= ctx.sure(() => import('/versusx/tanks3d.js')).then((m) => m.createTanks3d($('#tanks3d')))
    .then((v) => { t3.view = v; t3.failed = !v; $('#tanksTable').classList.toggle('is3d', !!v); if (v && game()?.game === 'tanks') renderTanks(); })
    .catch((e) => { console.warn('3D tanks unavailable', e); t3.failed = true; $('#tanksTable').classList.remove('is3d', 'wait3d'); });
}
// the big word after your shot lands
function shotPop(shot) {
  if (shot.side !== game()?.you) return;
  const total = Object.entries(shot.damage).filter(([s]) => s !== shot.side).reduce((a, [, n]) => a + n, 0);
  if (shot.hits.some((h) => h.hit === 'tank') && total) ctx.bigPop('DIRECT HIT!');
  else if (total >= 15) ctx.bigPop('BOOM!');
  else if (!total) ctx.bigPop('MISSED', true);
}
function tanksGuide() {
  const g = game(), st = g.state;
  if (!tanks3dOn()) return;
  const me = st.tanks.find((t) => t.side === g.you);
  t3.view.aim(g.you, tank.angle);
  t3.view.guide(mineNow(g) && !tank.anim && me ? { x0: me.x, y0: me.y + 14, angle: tank.angle, power: tank.power } : null);
}

export function renderTanks() {
  const g = game(), st = g.state;
  // health and wind on screen change only once the shell has landed
  const flying = tanks3dOn() && !document.hidden && (!!tank.anim || (g.tankFresh === g.id && g.tankPly != null && st.ply !== g.tankPly && !!st.lastShot));
  if (!flying || !g.shown) g.shown = { hp: st.hp, wind: st.wind };
  ctx.renderBars();
  if (g.tankFresh !== g.id) {
    g.tankFresh = g.id;
    const me = st.tanks.find((t) => t.side === g.you), foe = st.tanks.find((t) => t.side !== g.you);
    tank.angle = foe.x < me.x ? 135 : 45;
    tank.power = 60;
    tank.weapon = 'shell';
    tank.anim = null;
    t3.view?.reset();
  }
  tanks3d();
  const fresh = g.tankPly != null && st.ply !== g.tankPly && !document.hidden;
  if (tanks3dOn()) {
    const v = t3.view;
    if (fresh && st.lastShot) {
      tank.anim = true;
      const shot = st.lastShot;
      // the state after THIS shot (a later shot may arrive while this one is still flying)
      const after = { terrain: st.terrain, tanks: st.tanks.map((t) => ({ ...t })) };
      v.shot(shot, after, { onImpact: () => shotPop(shot), done: () => { tank.anim = v.busy() ? true : null; if (!tank.anim && game()?.game === 'tanks') renderTanks(); } });
    } else if (fresh && st.lastDrive) {
      tank.anim = true;
      v.drive(st.lastDrive, () => { tank.anim = v.busy() ? true : null; if (!tank.anim && game()?.game === 'tanks') renderTanks(); });
    }
    const opp = st.sides.find((s) => s !== g.you), theirs = st.lastShot?.side === opp ? st.lastShot.shells[0] : null;
    const oppTank = st.tanks.find((t) => t.side === opp);
    v.set({
      terrain: st.terrain, tanks: st.tanks, hp: st.hp, you: g.you, turn: g.ended || st.result ? null : st.turn, wind: st.wind,
      names: Object.fromEntries(st.sides.map((s) => [s, s === g.you ? 'You' : ctx.nameOf(g, s)])),
      aim: { [g.you]: tank.angle, ...(theirs ? { [opp]: (Math.atan2(theirs.vy, theirs.vx) * 180) / Math.PI } : oppTank && g.tankFreshAim !== g.id ? { [opp]: oppTank.x > TW / 2 ? 135 : 45 } : {}) },
    });
    g.tankFreshAim = g.id;
    tanksGuide();
  } else if (st.lastShot && fresh && !reduce) playShot(st.lastShot);
  else if (st.lastDrive && fresh && !reduce) playDrive(st.lastDrive);
  else if (!tank.anim) drawTanks();
  g.tankPly = st.ply;
  const { wind } = g.shown;
  $('#tWind').textContent = `💨 Wind ${wind > 0 ? '→' : wind < 0 ? '←' : ''} ${Math.abs(wind)}`;
  $('#tPull').classList.toggle('off', !mineNow(g) || !!tank.anim);
  $('#tpVal').textContent = Math.round(tank.power);
  $('#tAngle').value = Math.round(tank.angle);
  $('#tPower').value = Math.round(tank.power);
  $('#tAngleV').textContent = `${Math.round(tank.angle)}°`;
  $('#tPowerV').textContent = Math.round(tank.power);
  tanksLast(g);
  const ammo = st.ammo[g.you];
  $('#tWeapons').innerHTML = Object.entries(WEAPONS).map(([k, w]) => {
    const left = k === 'shell' ? '∞' : ammo[k];
    return `<button data-tweapon="${k}" class="${tank.weapon === k ? 'on' : ''}" ${left === 0 ? 'disabled' : ''}>${w.name}<small>${left}</small></button>`;
  }).join('');
  const mine = mineNow(g);
  $('#tFire').disabled = !mine || !!tank.anim;
  for (const b of document.querySelectorAll('[data-tstep]')) b.disabled = !mine || !!tank.anim;
  const movesLeft = st.moves?.[g.you] ?? 0;
  for (const b of document.querySelectorAll('[data-tdrive]')) b.disabled = !mine || !!tank.anim || movesLeft <= 0;
  $('#tMoves').textContent = `${movesLeft} move${movesLeft === 1 ? '' : 's'} left`;
  const opp = ctx.opponents(g)[0];
  $('#tInfo').textContent = g.ended || st.result ? 'Game over'
    : `Shots left: you ${st.shotsLeft[g.you]}, ${ctx.nameOf(g, opp)} ${st.shotsLeft[opp]} · Wind ${wind > 0 ? '→' : wind < 0 ? '←' : ''} ${Math.abs(wind)}`;
  status(g.ended ? 'Game over' : mine ? (tanks3dOn() ? 'Your shot: aim, then pull or Fire' : 'Your shot: drag on the field to aim') : `${ctx.nameOf(g, st.turn)} is aiming…`, mine);
  ctx.renderPot();
}

// ---- drawing: a layered landscape with depth, shaded tanks that sit on the slope, and effects ----
const fx = { parts: [], shake: 0, recoil: {}, settle: null, drive: null };
let tankBg = null;
function tanksBackground() {
  if (tankBg) return tankBg;
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, TH);
  sky.addColorStop(0, '#5aa7e6'); sky.addColorStop(0.55, '#b9dcf5'); sky.addColorStop(0.8, '#f3ead6'); sky.addColorStop(1, '#f6e3c0');
  x.fillStyle = sky; x.fillRect(0, 0, TW, TH);
  const sun = x.createRadialGradient(780, 90, 10, 780, 90, 160);
  sun.addColorStop(0, 'rgba(255,250,225,.95)'); sun.addColorStop(0.2, 'rgba(255,240,190,.6)'); sun.addColorStop(1, 'rgba(255,240,190,0)');
  x.fillStyle = sun; x.fillRect(0, 0, TW, TH);
  // soft clouds, lit from above
  for (const [cx, cy, k] of [[150, 80, 1.1], [430, 55, 1.4], [640, 120, 0.8], [900, 70, 1]]) {
    for (let n = 0; n < 6; n++) {
      const ex = cx + (n - 2.5) * 24 * k, ey = cy + Math.sin(n * 1.7) * 7 * k, rx = (30 + (n % 3) * 8) * k, ry = (17 + (n % 2) * 5) * k;
      const g = x.createLinearGradient(0, ey - ry, 0, ey + ry);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(214,226,238,.9)');
      x.fillStyle = g; x.beginPath(); x.ellipse(ex, ey, rx, ry, 0, 0, 7); x.fill();
    }
  }
  // far mountains (hazy blue, snow on top), then nearer green hills
  const ridge = (base, amp, f1, f2, ph, fillTop, fillBot) => {
    const g = x.createLinearGradient(0, base - amp, 0, TH);
    g.addColorStop(0, fillTop); g.addColorStop(1, fillBot);
    x.fillStyle = g; x.beginPath(); x.moveTo(0, TH);
    for (let gx = 0; gx <= TW; gx += 8) x.lineTo(gx, base - Math.abs(Math.sin(gx / f1 + ph)) * amp - Math.sin(gx / f2) * amp * 0.25);
    x.lineTo(TW, TH); x.fill();
  };
  ridge(TH * 0.5, 110, 140, 47, 0.3, '#9fb3c9', '#c8d6e2');
  ridge(TH * 0.62, 60, 90, 33, 1.7, '#7fa77a', '#a9c79a');
  ridge(TH * 0.7, 34, 60, 23, 4.1, '#5f9258', '#86b276');
  x.fillStyle = 'rgba(246,227,192,.25)'; x.fillRect(0, TH * 0.45, TW, TH * 0.55); // haze over the distance
  tankBg = c;
  return c;
}

function drawGround(x, terrain) {
  const path = () => { x.beginPath(); x.moveTo(0, TH); terrain.forEach((h, c) => x.lineTo(c * COL_W + COL_W / 2, ty(h))); x.lineTo(TW, ty(terrain.at(-1))); x.lineTo(TW, TH); x.closePath(); };
  path();
  const soil = x.createLinearGradient(0, TH * 0.35, 0, TH);
  soil.addColorStop(0, '#9a6a3c'); soil.addColorStop(0.5, '#7a5230'); soil.addColorStop(1, '#4a311c');
  x.fillStyle = soil; x.fill();
  x.save(); path(); x.clip();
  // rock layers that follow the surface, and stones
  for (const [d, col] of [[38, 'rgba(60,38,20,.35)'], [80, 'rgba(120,86,50,.35)'], [130, 'rgba(50,32,18,.35)']]) {
    x.strokeStyle = col; x.lineWidth = 5; x.beginPath();
    terrain.forEach((h, c) => { const px = c * COL_W, py = ty(h) + d + Math.sin(c / 7) * 4; c ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.stroke();
  }
  for (let k = 0; k < 160; k++) {
    const sx = (k * 97.3) % TW, sy = TH * 0.4 + ((k * 53.7) % (TH * 0.6)), r = 1.5 + (k % 4);
    x.fillStyle = k % 3 ? 'rgba(45,28,14,.35)' : 'rgba(190,150,100,.35)'; x.beginPath(); x.ellipse(sx, sy, r * 1.3, r, 0, 0, 7); x.fill();
  }
  x.restore();
  // grass: a thick green top with a lit edge, and little tufts
  x.lineJoin = 'round';
  const top = () => { x.beginPath(); terrain.forEach((h, c) => { const px = c * COL_W + COL_W / 2; c ? x.lineTo(px, ty(h) + 4) : x.moveTo(0, ty(h) + 4); }); };
  x.strokeStyle = '#3f7d2a'; x.lineWidth = 11; top(); x.stroke();
  x.strokeStyle = '#6cb846'; x.lineWidth = 6; top(); x.stroke();
  x.strokeStyle = 'rgba(210,255,160,.55)'; x.lineWidth = 2; x.beginPath(); terrain.forEach((h, c) => { const px = c * COL_W + COL_W / 2; c ? x.lineTo(px, ty(h)) : x.moveTo(0, ty(h)); }); x.stroke();
  x.strokeStyle = 'rgba(96,170,62,.85)'; x.lineWidth = 1.4;
  for (let c = 3; c < terrain.length; c += 9) {
    const px = c * COL_W, py = ty(terrain[c]);
    x.beginPath(); x.moveTo(px, py + 2); x.lineTo(px - 2, py - 5); x.moveTo(px, py + 2); x.lineTo(px + 1, py - 7); x.moveTo(px, py + 2); x.lineTo(px + 3, py - 4); x.stroke();
  }
}

// a tank: shadow, tracks with wheels, a sloped hull, a domed turret and the barrel, tilted to the ground
function drawTank(x, t, angDeg, mine, terrain, recoil = 0) {
  const lx = groundAt(terrain, t.x - 11), rx = groundAt(terrain, t.x + 11);
  const tilt = Math.atan2(rx - lx, 22);
  const body = mine ? ['#6b8f3a', '#4a6a26', '#2f4417'] : ['#c9a26a', '#9c7a47', '#6b522c'];
  x.save();
  x.translate(t.x, ty(t.y));
  x.scale(1.45, 1.45); // drawn a little larger than its footprint so it reads on a phone
  x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(0, 2, 19, 4, 0, 0, 7); x.fill(); // shadow
  x.rotate(-tilt);
  // barrel (drawn first, behind the turret), pulled back by the recoil
  const a = (angDeg * Math.PI) / 180 + tilt, bl = 24 - recoil * 7;
  x.save(); x.translate(0, -15); x.rotate(-a);
  const bg = x.createLinearGradient(0, -3, 0, 3); bg.addColorStop(0, body[0]); bg.addColorStop(1, body[2]);
  x.fillStyle = bg; x.fillRect(2, -2.6, bl, 5.2);
  x.fillStyle = body[2]; x.fillRect(bl - 1, -3.4, 5, 6.8); // muzzle brake
  x.restore();
  // tracks and road wheels
  const tr = x.createLinearGradient(0, -8, 0, 0); tr.addColorStop(0, '#3a3a3a'); tr.addColorStop(1, '#151515');
  x.fillStyle = tr; roundRect(x, -17, -8, 34, 8, 4); x.fill();
  for (let w = -12; w <= 12; w += 6) {
    x.fillStyle = '#5b5b5b'; x.beginPath(); x.arc(w, -4, 2.8, 0, 7); x.fill();
    x.fillStyle = '#8a8a8a'; x.beginPath(); x.arc(w - 0.6, -4.6, 1.1, 0, 7); x.fill();
  }
  // hull: a sloped body, lighter on top
  const hg = x.createLinearGradient(0, -15, 0, -7); hg.addColorStop(0, body[0]); hg.addColorStop(1, body[1]);
  x.fillStyle = hg; x.beginPath(); x.moveTo(-16, -7); x.lineTo(-13, -14); x.lineTo(13, -14); x.lineTo(17, -7); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 1; x.stroke();
  // turret dome with a hatch
  const dg = x.createRadialGradient(-3, -19, 1, 0, -15, 9); dg.addColorStop(0, body[0]); dg.addColorStop(1, body[2]);
  x.fillStyle = dg; x.beginPath(); x.ellipse(0, -14, 8.5, 6.5, 0, Math.PI, 0); x.fill();
  x.fillStyle = body[2]; x.beginPath(); x.ellipse(-1, -19, 2.6, 1.2, 0, 0, 7); x.fill();
  x.restore();
}

function addParts(list) { fx.parts.push(...list); }
function explode(px, py, radius) {
  fx.shake = Math.min(18, 6 + radius * 0.22);
  const parts = [{ kind: 'flash', x: px, y: py, r: radius * 1.6, life: 0.18, max: 0.18 }];
  for (let i = 0; i < 10; i++) parts.push({ kind: 'fire', x: px + (Math.random() - 0.5) * radius * 0.6, y: py + (Math.random() - 0.3) * radius * 0.5, vx: (Math.random() - 0.5) * 60, vy: 30 + Math.random() * 60, r: radius * (0.3 + Math.random() * 0.4), life: 0.55, max: 0.55 });
  for (let i = 0; i < 9; i++) parts.push({ kind: 'smoke', x: px + (Math.random() - 0.5) * radius, y: py + Math.random() * radius * 0.4, vx: (Math.random() - 0.5) * 30, vy: 25 + Math.random() * 35, r: radius * (0.35 + Math.random() * 0.3), life: 1.6, max: 1.6, delay: 0.15 });
  for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI, sp = 120 + Math.random() * 260; parts.push({ kind: 'dirt', x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.5 + Math.random() * 3, life: 1.1, max: 1.1 }); }
  addParts(parts);
}
function stepParts(dt) {
  fx.shake = Math.max(0, fx.shake - dt * 30);
  for (const p of fx.parts) {
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.life -= dt;
    if (p.vx != null) { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.kind === 'dirt') p.vy -= 520 * dt;
    if (p.kind === 'smoke' || p.kind === 'trail') { p.r += dt * 14; p.vx *= 0.98; }
    if (p.kind === 'num') p.y += dt * 40;
  }
  fx.parts = fx.parts.filter((p) => p.life > 0);
}
function drawParts(x) {
  for (const p of fx.parts) {
    if (p.delay > 0) continue;
    const k = Math.max(0, p.life / p.max), X = p.x, Y = ty(p.y);
    if (p.kind === 'flash') { const g = x.createRadialGradient(X, Y, 1, X, Y, p.r); g.addColorStop(0, `rgba(255,255,230,${k})`); g.addColorStop(1, 'rgba(255,220,120,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, p.r, 0, 7); x.fill(); }
    else if (p.kind === 'fire') { const g = x.createRadialGradient(X, Y, 1, X, Y, p.r * (1.3 - k * 0.3)); g.addColorStop(0, `rgba(255,236,160,${k})`); g.addColorStop(0.45, `rgba(255,128,32,${k * 0.85})`); g.addColorStop(1, 'rgba(160,40,10,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, p.r * (1.3 - k * 0.3), 0, 7); x.fill(); }
    else if (p.kind === 'smoke' || p.kind === 'trail') { x.fillStyle = `rgba(${p.kind === 'trail' ? '235,235,235' : '70,66,62'},${k * (p.kind === 'trail' ? 0.45 : 0.55)})`; x.beginPath(); x.arc(X, Y, p.r, 0, 7); x.fill(); }
    else if (p.kind === 'dirt') { x.fillStyle = `rgba(92,60,32,${Math.min(1, k * 1.5)})`; x.fillRect(X - p.r, Y - p.r, p.r * 2, p.r * 2); }
    else if (p.kind === 'muzzle') { x.save(); x.translate(X, Y); x.rotate(-p.a); x.fillStyle = `rgba(255,220,120,${k})`; x.beginPath(); x.moveTo(0, -6); x.lineTo(26 * (0.6 + k), 0); x.lineTo(0, 6); x.fill(); x.restore(); }
    else if (p.kind === 'num') { x.globalAlpha = Math.min(1, k * 2); x.font = '900 30px Inter, sans-serif'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#ffffff'; x.fillStyle = '#c62828'; x.strokeText(p.text, X, Y); x.fillText(p.text, X, Y); x.globalAlpha = 1; }
  }
}

function windSock(x, wind) {
  const cx = TW / 2, cy = 34, n = Math.min(5, Math.round(Math.abs(wind) / 12)), dir = Math.sign(wind) || 1;
  x.fillStyle = 'rgba(15,33,46,.6)'; roundRect(x, cx - 100, cy - 22, 200, 46, 12); x.fill();
  x.fillStyle = '#ffffff'; x.font = '800 17px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(`WIND ${Math.abs(wind)}`, cx, cy - 4);
  for (let i = 0; i < 5; i++) { // strength bars, pointing the way it blows
    x.fillStyle = i < n ? '#ffd23f' : 'rgba(255,255,255,.25)';
    const bx = cx + dir * (i - 2) * 16;
    x.beginPath(); x.moveTo(bx - dir * 5, cy + 4); x.lineTo(bx + dir * 5, cy + 9); x.lineTo(bx - dir * 5, cy + 14); x.fill();
  }
}

function drawTanks(over = {}) {
  const g = game(), st = g.state, cv = $('#tanksCanvas'), x = cv.getContext('2d');
  const terrain = over.terrain || st.terrain, tanks = over.tanks || st.tanks;
  x.save();
  if (fx.shake > 0) x.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  x.drawImage(tanksBackground(), 0, 0);
  drawGround(x, terrain);
  for (const t of tanks) {
    const mine = t.side === g.you;
    const theirs = st.lastShot?.side === t.side ? st.lastShot.shells[0] : null; // point their barrel where they last fired
    const ang = over.aim?.[t.side] ?? (mine ? tank.angle : theirs ? (Math.atan2(theirs.vy, theirs.vx) * 180) / Math.PI : t.x > TW / 2 ? 135 : 45);
    drawTank(x, t, ang, mine, terrain, fx.recoil[t.side] || 0);
    // name and health above the tank
    const hp = st.hp[t.side];
    x.fillStyle = 'rgba(15,33,46,.7)'; roundRect(x, t.x - 42, ty(t.y + 78), 84, 30, 9); x.fill();
    x.fillStyle = 'rgba(255,255,255,.2)'; roundRect(x, t.x - 36, ty(t.y + 58), 72, 7, 3.5); x.fill();
    x.fillStyle = hp > 50 ? '#2fd067' : hp > 25 ? '#f2b705' : '#e53935'; roundRect(x, t.x - 36, ty(t.y + 58), (72 * hp) / 100, 7, 3.5); x.fill();
    x.fillStyle = '#ffffff'; x.font = '800 15px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(mine ? 'You' : ctx.nameOf(g, t.side).slice(0, 10), t.x, ty(t.y + 62));
  }
  windSock(x, st.wind);
  // aiming: dotted path for the first part of the shot, and the power around the turret
  if (mineNow(g) && !tank.anim && !over.shells) {
    const me = st.tanks.find((t) => t.side === g.you), a = (tank.angle * Math.PI) / 180, p = tank.power / 100;
    const f = fly(st.terrain, [], me.x, me.y + 14, Math.cos(a) * 620 * p, Math.sin(a) * 620 * p, 0);
    f.path.slice(3, 40).forEach(([px, py], i) => { if (i % 3 === 0) { x.fillStyle = `rgba(255,255,255,${0.95 - i / 45})`; x.beginPath(); x.arc(px, ty(py), 3 - i / 25, 0, 7); x.fill(); } });
    x.strokeStyle = 'rgba(255,210,63,.9)'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.arc(me.x, ty(me.y + 22), 50, -a - 0.25 * p, -a + 0.25 * p); x.stroke();
  }
  // shells in the air: a glowing core
  for (const sp of over.shells || []) {
    const gx = x.createRadialGradient(sp[0], ty(sp[1]), 1, sp[0], ty(sp[1]), 9);
    gx.addColorStop(0, 'rgba(255,255,220,1)'); gx.addColorStop(0.4, 'rgba(255,170,60,.9)'); gx.addColorStop(1, 'rgba(255,120,30,0)');
    x.fillStyle = gx; x.beginPath(); x.arc(sp[0], ty(sp[1]), 9, 0, 7); x.fill();
    x.fillStyle = '#2a2a2a'; x.beginPath(); x.arc(sp[0], ty(sp[1]), 3.5, 0, 7); x.fill();
  }
  drawParts(x);
  x.restore();
}

// a shot: the barrel turns, recoils with a flash, the shell flies trailing smoke, then the blast, debris,
// a shake, the crater, the tanks settling onto the new ground, and the damage rising off them
function playShot(shot) {
  const paths = shot.shells.map((s) => fly(shot.before.terrain, shot.before.tanks, shot.x0, shot.y0, s.vx, s.vy, shot.wind, { from: shot.side }).path);
  const longest = Math.max(...paths.map((p) => p.length));
  const radius = WEAPONS[shot.weapon].radius;
  const angle = (Math.atan2(shot.shells[0].vy, shot.shells[0].vx) * 180) / Math.PI;
  cancelAnimationFrame(tank.anim);
  fx.parts = []; fx.recoil = {};
  const t0 = performance.now();
  let last = t0, phase = 'turn', impactAt = 0, booms = false;
  const startAng = shot.side === game().you ? tank.angle : angle;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    stepParts(dt);
    fx.recoil[shot.side] = Math.max(0, (fx.recoil[shot.side] || 0) - dt * 5);
    const aim = { [shot.side]: phase === 'turn' ? startAng + (angle - startAng) * Math.min(1, t / 0.3) : angle };
    if (phase === 'turn' && t >= 0.3) {
      phase = 'fly';
      fx.recoil[shot.side] = 1;
      const a = (angle * Math.PI) / 180, mx = shot.x0 + Math.cos(a) * 40, my = shot.y0 + 8 + Math.sin(a) * 40;
      addParts([{ kind: 'muzzle', x: mx, y: my, a, life: 0.12, max: 0.12 }, ...Array.from({ length: 5 }, () => ({ kind: 'trail', x: mx, y: my, vx: (Math.random() - 0.5) * 40 + Math.cos(a) * 30, vy: Math.random() * 30 + Math.sin(a) * 30, r: 5, life: 0.9, max: 0.9 }))]);
      ctx.sound('move');
    }
    if (phase === 'fly') {
      const i = Math.floor((t - 0.3) * 60); // one path point per 1/60 s
      const shells = paths.map((p) => p[Math.min(i, p.length - 1)]).filter((_, k) => i < paths[k].length);
      for (const sp of shells) if (Math.random() < 0.7) addParts([{ kind: 'trail', x: sp[0], y: sp[1], vx: 0, vy: 6, r: 2.5, life: 0.7, max: 0.7 }]);
      if (i < longest) { drawTanks({ terrain: shot.before.terrain, tanks: shot.before.tanks, shells, aim }); tank.anim = requestAnimationFrame(step); return; }
      phase = 'boom'; impactAt = t;
    }
    if (phase === 'boom') {
      if (!booms) {
        booms = true;
        ctx.sound('capture');
        for (const h of shot.hits) if (h.hit !== 'off') explode(h.x, h.y, radius);
        shotPop(shot);
        const g = game();
        for (const [side, n] of Object.entries(shot.damage)) if (n > 0) { const tk = g.state.tanks.find((x) => x.side === side); addParts([{ kind: 'num', text: `-${n}`, x: tk.x, y: tk.y + 90, life: 1.4, max: 1.4, delay: 0.25 }]); }
      }
      // the crater shows once the fireball covers it; tanks drop onto the new ground
      const k = Math.min(1, (t - impactAt) / 0.5);
      const g = game();
      const tanks = shot.before.tanks.map((b) => { const a2 = g.state.tanks.find((x) => x.side === b.side) || b; const e = k < 1 ? k * k : 1; return { ...a2, y: b.y + (a2.y - b.y) * e }; });
      drawTanks({ terrain: t - impactAt < 0.12 ? shot.before.terrain : g.state.terrain, tanks, aim });
      if (fx.parts.length || t - impactAt < 0.6) { tank.anim = requestAnimationFrame(step); return; }
      tank.anim = null;
      renderTanks();
    }
  };
  tank.anim = requestAnimationFrame(step);
}

// driving: the tank rolls along the ground to its new place, kicking up dust
function playDrive(d) {
  cancelAnimationFrame(tank.anim);
  const g = game(), t0 = performance.now();
  let last = t0;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = Math.min(1, (now - t0) / 650), e = k * k * (3 - 2 * k);
    const px = d.from + (d.to - d.from) * e;
    if (Math.random() < 0.5) addParts([{ kind: 'smoke', x: px - Math.sign(d.to - d.from) * 16, y: groundAt(g.state.terrain, px) + 2, vx: -Math.sign(d.to - d.from) * 20, vy: 12, r: 3, life: 0.6, max: 0.6 }]);
    stepParts(dt);
    drawTanks({ tanks: g.state.tanks.map((t) => (t.side === d.side ? { ...t, x: px, y: groundAt(g.state.terrain, px) } : t)) });
    if (k < 1 || fx.parts.length) { tank.anim = requestAnimationFrame(step); return; }
    tank.anim = null;
    renderTanks();
  };
  tank.anim = requestAnimationFrame(step);
}

function tanksAim(e) {
  const g = game();
  if (!mineNow(g) || tank.anim) return;
  const r = $('#tanksCanvas').getBoundingClientRect(), k = TW / r.width;
  const px = (e.clientX - r.left) * k, py = TH - (e.clientY - r.top) * k;
  const me = g.state.tanks.find((t) => t.side === g.you);
  const dx = px - me.x, dy = py - (me.y + 14);
  tank.angle = Math.max(0, Math.min(180, (Math.atan2(Math.max(0, dy), dx) * 180) / Math.PI));
  tank.power = Math.max(5, Math.min(100, Math.sqrt(dx * dx + dy * dy) / 4));
  $('#tAngle').value = Math.round(tank.angle);
  $('#tPower').value = Math.round(tank.power);
  $('#tAngleV').textContent = `${Math.round(tank.angle)}°`;
  $('#tPowerV').textContent = Math.round(tank.power);
  drawTanks();
}

// 3D: the finger turns the barrel towards it; the pull bar sets the power and fires on release
function tanks3dAim(e) {
  const g = game();
  if (!mineNow(g) || tank.anim || !tanks3dOn()) return;
  const p = t3.view.fieldAt(e), me = g.state.tanks.find((t) => t.side === g.you);
  if (!p || !me) return;
  tank.angle = Math.round(Math.max(0, Math.min(180, (Math.atan2(Math.max(0, p.y - (me.y + 14)), p.x - me.x) * 180) / Math.PI)));
  $('#tAngle').value = tank.angle;
  $('#tAngleV').textContent = `${tank.angle}°`;
  tanksGuide();
}
// your last shots this game, newest first: tap one to set the same angle and power again
function tanksLast(g) {
  const list = (g.tankShots ||= []);
  $('#tLast').innerHTML = list.length ? `<span>Your shots:</span>${list.map((x, i) => {
    const on = x.angle === Math.round(tank.angle) && x.power === Math.round(tank.power);
    return `<button data-tlast="${i}" class="${on ? 'on' : ''}" ${!mineNow(g) || tank.anim ? 'disabled' : ''}>↺ ${x.angle}° · ${x.power}</button>`;
  }).join('')}` : '';
}
function tanksSet({ angle = tank.angle, power = tank.power }) {
  tank.angle = Math.max(0, Math.min(180, Math.round(angle)));
  tank.power = Math.max(5, Math.min(100, Math.round(power)));
  $('#tAngle').value = tank.angle; $('#tPower').value = tank.power;
  $('#tAngleV').textContent = `${tank.angle}°`; $('#tPowerV').textContent = tank.power; $('#tpVal').textContent = tank.power;
  if (game()?.game !== 'tanks') return;
  tanksLast(game());
  if (tanks3dOn()) tanksGuide(); else drawTanks();
}
function tanksFire() {
  const g = game();
  if (!mineNow(g) || tank.anim) return;
  tank.angle = Math.round(tank.angle); tank.power = Math.round(tank.power);
  const list = (g.tankShots ||= []);
  const shot = { angle: tank.angle, power: tank.power };
  g.tankShots = [shot, ...list.filter((x) => x.angle !== shot.angle || x.power !== shot.power)].slice(0, 4);
  t3.view?.guide(null);
  if (!goNow(g, tanksRules, { action: 'fire', angle: tank.angle, power: tank.power, weapon: tank.weapon }, (s) => { s.wind = g.state.wind; })) return renderTanks(); // (the new wind comes from the server)
  $('#tFire').disabled = true;
  $('#tPull').classList.add('off');
  ctx.render();
}
function tPullDown(e) {
  if (!mineNow(game()) || tank.anim) return;
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  tank.pulling = { y: e.clientY, k: 0 };
}
function tPullMove(e) {
  if (!tank.pulling) return;
  const h = $('#tPull').getBoundingClientRect().height;
  const k = Math.max(0, Math.min(1, (e.clientY - tank.pulling.y) / Math.max(h * 0.85, 165))); // a short bar still gets a long, precise pull
  tank.pulling.k = k;
  tank.power = Math.round(5 + k * 95);
  $('#tpFill').style.setProperty('--p', k);
  $('#tpVal').textContent = tank.power;
  tanksGuide();
}
function tPullUp() {
  if (!tank.pulling) return;
  const k = tank.pulling.k;
  tank.pulling = null;
  $('#tpFill').style.setProperty('--p', 0);
  if (k > 0.03) { ctx.sound('move'); tanksFire(); }
}

// ============================== wiring ==============================
export function initNewGames(c) {
  ctx = c;
  // turning the phone or resizing: redraw the pool table the right way round
  addEventListener('resize', () => { if (game()?.game === 'pool' && !pool.frames) drawPool(); });
  chessPointers();
  $('#ludoBoard').addEventListener('click', (e) => {
    const t = e.target.closest('[data-ltoken]');
    const g = game();
    if (!t || t.dataset.ltoken === '' || !mineNow(g)) return;
    ludoPick(Number(t.dataset.ltoken));
  });
  $('#ludoInfo').addEventListener('click', (e) => {
    const sel = e.target.closest('[data-lsel]');
    if (sel && !sel.disabled) {
      const g = game(), d = sel.dataset.lsel === 'both' ? 'both' : Number(sel.dataset.lsel);
      g.ludoDie = g.ludoDie === d ? null : d;
      // only one token can use it: just move it
      const toks = [...new Set((g.state.options || []).filter((o) => o.die === g.ludoDie).map((o) => o.token))];
      if (g.ludoDie != null && toks.length === 1) return ludoPick(toks[0]);
      return renderLudo();
    }
    const b = e.target.closest('[data-ldie]');
    if (!b) return;
    if (b.dataset.ldie === 'x') { game().ludoPickFor = null; return renderLudo(); }
    ludoGo(Number(b.dataset.ltok), b.dataset.ldie === 'both' ? 'both' : Number(b.dataset.ldie));
  });
  $('#ludoDice').addEventListener('click', ludoRoll);
  const pc = $('#poolCanvas');
  pc.addEventListener('pointerdown', poolDown);
  pc.addEventListener('pointermove', poolMove);
  pc.addEventListener('pointerup', () => { pool.drag = null; });
  $('#poolPower').addEventListener('input', (e) => { pool.power = Number(e.target.value) / 100; drawPool(); });
  $('#poolShoot').addEventListener('click', poolShoot);
  const p3h = $('#pool3d');
  p3h.addEventListener('pointerdown', pool3dDown);
  p3h.addEventListener('pointermove', pool3dMove);
  p3h.addEventListener('pointerup', () => { if (pool.drag === 'cue') pool.dropped = true; pool.drag = null; });
  const pull = $('#poolPull');
  // letting go of the cue ball (ball in hand) places it: on to the close-up to aim
  p3h.addEventListener('pointerup', () => { if (pool.dropped) { pool.dropped = false; pool.placed = true; aimAtNearest(game().state, game().you); drawPool(); poolText(); } });
  // fine aim: the wheel on the left turns the cue a hair at a time, like the big pool games
  const fine = $('#poolFine');
  fine.addEventListener('pointerdown', (e) => { if (!mineNow(game()) || pool.frames) return; try { fine.setPointerCapture(e.pointerId); } catch {} pool.fineY = e.clientY; });
  fine.addEventListener('pointermove', (e) => {
    if (pool.fineY == null) return;
    pool.aim += (e.clientY - pool.fineY) * 0.0006;
    fine.style.setProperty('--roll', `${(parseFloat(fine.style.getPropertyValue('--roll')) || 0) + (e.clientY - pool.fineY)}px`);
    pool.fineY = e.clientY;
    drawPool();
  });
  for (const ev of ['pointerup', 'pointercancel']) fine.addEventListener(ev, () => { pool.fineY = null; });
  pull.addEventListener('pointerdown', poolPullDown);
  pull.addEventListener('pointermove', poolPullMove);
  pull.addEventListener('pointerup', poolPullUp);
  pull.addEventListener('pointercancel', poolPullUp);
  $('#poolCam').addEventListener('click', () => {
    const st = game().state;
    if (st.ballInHand && mineNow(game())) { pool.placed = !pool.placed; pool.topView = false; if (pool.placed) aimAtNearest(st, game().you); }
    else pool.topView = poolCamMode() !== 'top';
    drawPool(); poolText();
  });
  const hc = $('#hoopsStage'); // swipes on the 3D court or the flat one
  hc.addEventListener('pointerdown', hoopsDown);
  hc.addEventListener('pointerup', hoopsUp);
  hc.addEventListener('pointermove', hoopsMove);
  hc.addEventListener('pointercancel', () => { swipe.start = null; });
  const tc = $('#tanksCanvas');
  let aiming = false;
  tc.addEventListener('pointerdown', (e) => { aiming = true; try { tc.setPointerCapture(e.pointerId); } catch {} tanksAim(e); });
  tc.addEventListener('pointermove', (e) => { if (aiming) tanksAim(e); });
  tc.addEventListener('pointerup', () => { aiming = false; });
  $('#tAngle').addEventListener('input', (e) => tanksSet({ angle: Number(e.target.value) }));
  $('#tPower').addEventListener('input', (e) => tanksSet({ power: Number(e.target.value) }));
  $('#tFire').addEventListener('click', tanksFire);
  const t3h = $('#tanks3d');
  let aim3 = false;
  t3h.addEventListener('pointerdown', (e) => { aim3 = true; try { t3h.setPointerCapture(e.pointerId); } catch {} tanks3dAim(e); });
  t3h.addEventListener('pointermove', (e) => { if (aim3) tanks3dAim(e); });
  t3h.addEventListener('pointerup', () => { aim3 = false; });
  const tp = $('#tPull');
  tp.addEventListener('pointerdown', tPullDown);
  tp.addEventListener('pointermove', tPullMove);
  tp.addEventListener('pointerup', tPullUp);
  tp.addEventListener('pointercancel', tPullUp);
  document.addEventListener('click', (e) => {
    const w = e.target.closest('[data-tweapon]');
    if (w) { tank.weapon = w.dataset.tweapon; renderTanks(); }
    const stp = e.target.closest('[data-tstep]');
    if (stp && mineNow(game()) && !tank.anim) { const [k, d] = stp.dataset.tstep.split(':'); tanksSet({ [k]: tank[k] + Number(d) }); }
    const last = e.target.closest('[data-tlast]');
    if (last && mineNow(game()) && !tank.anim) { const x = game().tankShots?.[Number(last.dataset.tlast)]; if (x) tanksSet(x); }
    const d = e.target.closest('[data-tdrive]');
    if (d) { const g = game(); if (mineNow(g) && !tank.anim) { if (goNow(g, tanksRules, { action: 'drive', dir: Number(d.dataset.tdrive) })) ctx.render(); } }
    const p = e.target.closest('[data-promo]');
    if (p) { const d = chess.promo; chess.promo = null; ctx.closeModal(); if (d && p.dataset.promo && game()?.id === d.id) chessSend(d.from, d.to, p.dataset.promo); if (game()?.game === 'chess') renderChess(); }
  });
}

export const NEW_RENDER = { chess: renderChess, ludo: renderLudo, pool: renderPool, hoops: renderHoops, tanks: renderTanks };
export function newFeed(g) {
  if (g.game === 'chess') return chessFeed(g);
  if (g.game === 'ludo') return ludoFeed(g);
  if (g.game === 'pool') {
    const lines = [...g.state.log].reverse().map((e) => `<div class="line">${ctx.esc(`${e.side === g.you ? 'You' : ctx.nameOf(g, e.side)}: ${e.potted.length ? `potted ${e.potted.filter((n) => n).join(', ') || 'the cue ball'}` : 'no pot'}${e.foul ? ` · foul: ${POOL_FOULS[e.foul] || e.foul}` : ''}`)}</div>`);
    return `<h4>Shots</h4>${lines.join('') || '<p class="empty">Break from behind the line.</p>'}<h4 style="margin-top:10px">Rules</h4><p class="empty">Pot your group, then the 8. Hit your own balls first. Scratch = ball in hand for them.</p>`;
  }
  if (g.game === 'tanks') {
    const who = (side) => (side === g.you ? 'You' : ctx.nameOf(g, side));
    const lines = [...g.state.log].reverse().map((e) => `<div class="line">${ctx.esc(!WEAPONS[e.weapon]
      ? `${who(e.side)} ran out of time: shot lost` // a timeout, not a weapon
      : `${who(e.side)} fired ${WEAPONS[e.weapon].name}: ${Object.entries(e.damage || {}).filter(([, n]) => n).map(([s, n]) => `${s === g.you ? 'you' : ctx.nameOf(g, s)} −${n}`).join(', ') || 'missed'}`)}</div>`);
    return `<h4>Shots</h4>${lines.join('') || '<p class="empty">Drag on the field to aim, then Fire.</p>'}`;
  }
  if (g.game === 'hoops') {
    const opp = ctx.opponents(g)[0], st = g.state;
    return `<h4>Score</h4><div class="line">You ${st.scores[g.you]} (${st.made[g.you]}/${st.shots[g.you]})</div><div class="line">${ctx.esc(ctx.nameOf(g, opp))} ${st.scores[opp]} (${st.made[opp]}/${st.shots[opp]})</div>
      <h4 style="margin-top:10px">Tips</h4><p class="empty">Swipe straight up toward the hoop, about halfway up the screen. Swish = 3, basket = 2, three in a row = on fire (+1).</p>`;
  }
  return '';
}
