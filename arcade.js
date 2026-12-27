// Screens for Block Duel, Bubble Shooter, Knockout and Sea Battle. The 3D tables live in blocks3d.js, bubbles3d.js,
// knockout3d.js and sea3d.js; this file runs the game around them: the clock, scores, what the other player is up to,
// and showing things in the right order (nothing gives away a result before you have watched it happen).
import { COLORS as BLOCK_COLORS } from '/versusx/arcade-colors.js';
import { N as BN, place } from '/versusx/games/blocks/logic.js';
import { MISSES, ROW_PER_ATTACK, MAX_ROWS } from '/versusx/games/bubbles/logic.js';
import { FLEETS, cellsOf, randomFleet } from '/versusx/games/sea/logic.js';

let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const esc = (t) => ctx.esc(String(t ?? ''));
const opp = (g) => g.sides.find((s) => s !== g.you);
const rival = (g) => ctx.nameOf(g, opp(g));
const buzz = (p) => { try { navigator.vibrate?.(p); } catch {} };
const status = (text, must = false) => { const el = $('#status'); el.className = must ? 'status turnNow' : 'status'; if (el.textContent !== text) el.textContent = text; };
const send = (g, move) => ctx.send({ type: 'move', matchId: g.id, move });
const set = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } };
export const ARCADE = new Set(['blocks', 'bubbles', 'knockout', 'sea']);
export const TIMED = new Set(['blocks', 'bubbles']); // both play at once against one clock
const PATH = { blocks: [() => import('/versusx/blocks3d.js'), 'createBlocks3d'], bubbles: [() => import('/versusx/bubbles3d.js'), 'createBubbles3d'], knockout: [() => import('/versusx/knockout3d.js'), 'createKnockout3d'], sea: [() => import('/versusx/sea3d.js'), 'createSea3d'] };

// ---------- the 3D table: made once, kept for the next match ----------
const V = {};
function table(id, handlers) {
  const v = (V[id] ||= { view: null, failed: false });
  v.loading ||= ctx.sure(PATH[id][0]).then((m) => m[PATH[id][1]]($(`#${id}3d`), handlers))
    .then((x) => { v.view = x; v.failed = !x; }).catch((e) => { console.warn(`3D ${id} unavailable`, e); v.failed = true; })
    .then(() => { $(`#${id}Table`).classList.toggle('no3d', v.failed); if (game()?.game === id) RENDER[id](); });
  return v.view;
}
export const arcadeView = (id) => V[id]?.view;

// ---------- little things every table uses ----------
// a word that jumps out over the table and gets out of the way
function pop(id, text, cls = '') {
  const el = $(`#${id}Pop`);
  el.textContent = text; el.className = 'arcPop'; void el.offsetWidth; el.className = `arcPop go ${cls}`;
}
// points roll up to their new value instead of jumping
const rolls = new Map();
function roll(sel, to) {
  const el = $(sel); if (!el) return;
  const r = rolls.get(sel) || { v: to, to };
  if (r.g !== game()) { r.v = to; r.g = game(); }
  if (to > r.to) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  r.to = to; rolls.set(sel, r); el.textContent = Math.round(r.v);
}
const bump = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// One clock for both players. The server says how long until go; the earliest answer is the closest to the truth.
function timing(S, st) {
  const at = performance.now() + st.startIn;
  S.goAt = S.goAt == null ? at : Math.min(S.goAt, at);
  S.endAt = S.goAt + st.seconds * 1000;
}
function tick() {
  for (const [sel, r] of rolls) if (r.v !== r.to) { r.v = Math.abs(r.to - r.v) < 1 ? r.to : r.v + (r.to - r.v) * 0.3; const el = $(sel); if (el) el.textContent = Math.round(r.v); }
  const g = game();
  if (!g || ctx.app.screen !== 'play' || !TIMED.has(g.game)) return;
  const S = g.arc, id = g.game; if (!S?.goAt) return;
  const now = performance.now(), wait = S.goAt - now, left = Math.min(g.state.seconds * 1000, S.endAt - now), over = g.ended || g.state.result;
  const cnt = $(`#${id}Count`), n = wait > 0 && !over ? Math.min(3, Math.ceil(wait / 1000)) : 0;
  if (n && S.count !== n && V[id]?.view) { S.count = n; cnt.textContent = n; cnt.className = 'arcCount'; void cnt.offsetWidth; cnt.className = 'arcCount go'; ctx.sound('count'); }
  if (!n && !S.gone) {
    S.gone = true;
    if (wait > -900 && !over) { cnt.textContent = 'GO!'; cnt.className = 'arcCount'; void cnt.offsetWidth; cnt.className = 'arcCount go last'; ctx.sound('go'); buzz(40); setTimeout(() => cnt.classList.add('hidden'), 700); } else cnt.className = 'arcCount hidden';
    RENDER[id]();
  }
  const el = $(`#${id}Time`), text = clock(over && S.frozen != null ? S.frozen : left);
  if (el.textContent !== text) el.textContent = text;
  const s = Math.ceil(left / 1000);
  el.classList.toggle('low', !over && s <= 10);
  if (!over && s <= 10 && s > 0 && S.sec !== s) { S.sec = s; ctx.sound('tick'); bump(el, 'beat'); }
  if (over && S.frozen == null) S.frozen = Math.max(0, left);
  if (left <= 0 && !over && !S.done) {
    V[id]?.view?.live(false);
    if (id === 'bubbles' && V[id]?.view?.busy()) return; // the last bubble still counts
    S.done = true; pop(id, "TIME'S UP!", 'big'); ctx.sound('end'); buzz([60, 50, 60]); send(g, { action: 'done' });
    status('Counting up…');
  }
}
const playing = (g, S) => !g.ended && !g.state.result && !S.done && performance.now() >= S.goAt && performance.now() < S.endAt;
// who is ahead, as a bar that gets pushed back and forth
function leadBar(id, g) {
  const a = g.state.scores[g.you], b = g.state.scores[opp(g)], el = $(`#${id}Lead`);
  el.style.setProperty('--me', `${a + b ? Math.max(6, Math.min(94, (a / (a + b)) * 100)) : 50}%`);
  el.classList.toggle('ahead', a > b); el.classList.toggle('behind', b > a);
}

// ============================== BLOCK DUEL ==============================
function miniBlocks(board) {
  const cv = $('#blocksMini'), x = cv.getContext('2d'), s = cv.width / BN;
  x.clearRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < BN * BN; i++) { x.fillStyle = board[i] ? BLOCK_COLORS[board[i]] : 'rgba(255,255,255,.09)'; x.beginPath(); x.roundRect((i % BN) * s + 1, Math.floor(i / BN) * s + 1, s - 2, s - 2, 3); x.fill(); }
}
const LINES = ['', '', 'DOUBLE!', 'TRIPLE!', 'QUAD!', 'UNREAL!', 'UNREAL!'];
function dropBlock(slot, r, c) {
  const g = game(), S = g?.arc, view = V.blocks.view;
  if (g?.game !== 'blocks' || !playing(g, S)) return false;
  let res; try { res = place(S.p, slot, r, c); } catch { return false; }
  const { p, ev } = res; S.p = p;
  send(g, { action: 'place', slot, r, c });
  view.play(ev, p.board);
  const lines = ev.rows.length + ev.cols.length;
  if (lines) {
    ctx.sound('clear', ev.combo + lines - 1); buzz(lines > 1 ? [20, 30, 45] : 22);
    if (ev.perfect) { pop('blocks', 'CLEAN BOARD! +150', 'big'); ctx.sound('win'); } else if (lines > 1) pop('blocks', LINES[lines] || 'UNREAL!', 'big'); else if (ev.combo >= 3) pop('blocks', `STREAK ${ev.combo}`);
  } else { ctx.sound('place'); buzz(8); }
  if (ev.jam) jammed(S, ev.stuck);
  blocksHud(g);
  return true;
}
function jammed(S, stuck) {
  S.jamN = S.p.n;
  setTimeout(() => { if (game()?.arc !== S) return; V.blocks.view.jam(S.p.board, stuck); pop('blocks', 'NO ROOM! −50', 'bad'); ctx.sound('crack'); buzz([80, 40, 80]); }, 320);
}
function blocksHud(g) {
  const S = g.arc, p = S.p;
  roll('#blocksMe', p.score);
  const keep = 3 - p.dry;
  set($('#blocksTag'), p.combo ? `<span class="fire">🔥 ×${1 + 0.5 * Math.min(p.combo, 6)}</span><span class="pips">${[0, 1, 2].map((i) => `<i class="${i < keep ? 'on' : ''}"></i>`).join('')}</span>` : '<span class="muted">Clear lines to build a streak</span>');
}
function renderBlocks() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars(); ctx.renderPot();
  const view = table('blocks', { onDrop: dropBlock, onPick: () => { ctx.sound('pick'); buzz(6); }, sound: ctx.sound });
  const S = (g.arc ||= {}), srv = st.p[g.you], them = st.p[o];
  timing(S, st);
  if (!S.p) { S.p = structuredClone(srv); S.jamN = srv.n; S.themN = them.n; $('#blocksPop').className = 'arcPop'; $('#blocksCount').className = 'arcCount hidden'; }
  set($('#blocksThemName'), esc(rival(g)));
  if (view) {
    if (!S.shown) { S.shown = true; view.reset(S.p.board, S.p.tray); }
    if (srv.n >= S.p.n) {
      const jam = st.last[g.you]?.jam && srv.n > S.jamN;
      S.p = structuredClone(srv);
      view.tray(S.p.tray); // the next three come from the server
      if (jam) jammed(S, st.last[g.you].stuck);
    }
    view.live(playing(g, S));
  }
  // what the other player just did
  const e = st.last[o];
  if (them.n > S.themN && e) {
    S.themN = them.n;
    const lines = e.rows.length + e.cols.length;
    if (lines || e.jam) { bump($('#blocksThem'), e.jam ? 'shook' : 'hit'); set($('#blocksThemNews'), e.jam ? 'no room −50' : `+${e.pts}${lines > 1 ? ` · ${lines} lines` : ''}`); bump($('#blocksThemNews'), 'show'); if (e.pts >= 60) ctx.sound('rival'); }
  }
  miniBlocks(them.board);
  blocksHud(g); roll('#blocksThemScore', them.score); leadBar('blocks', g);
  status(g.ended || st.result ? 'Game over' : S.done || st.done[g.you] ? 'Counting up…' : performance.now() < S.goAt ? 'Get ready…' : 'Drag pieces onto the board');
}

// ============================== BUBBLE SHOOTER ==============================
const BUB = ['#000', '#ff3f5f', '#ffc21f', '#2fcf6a', '#2f9bff', '#b04bff'];
function miniBubbles(p) {
  const cv = $('#bubblesMini'), x = cv.getContext('2d'), s = cv.width / 9.2, H = cv.height / (MAX_ROWS + 1);
  x.clearRect(0, 0, cv.width, cv.height);
  x.fillStyle = 'rgba(255,84,112,.6)'; x.fillRect(0, MAX_ROWS * H, cv.width, 2);
  p.g.rows.forEach((row, r) => { const off = (r + p.g.odd) % 2 ? s / 2 : 0; row.forEach((v, c) => { if (!v) return; x.fillStyle = BUB[v]; x.beginPath(); x.arc(c * s + s / 2 + off + 1, r * H + H / 2, Math.min(s, H) * 0.47, 0, 7); x.fill(); }); });
}
function shootBubble(d) {
  const g = game(), S = g?.arc;
  if (g?.game !== 'bubbles' || !playing(g, S) || S.flying || g.state.p[g.you].n < S.n || performance.now() - (S.shotAt || 0) < 280) return false;
  S.flying = true; S.n++; S.shotAt = performance.now();
  send(g, { action: 'shoot', dx: d.dx, dy: d.dy });
  ctx.sound('launch'); buzz(8);
  return true;
}
function swapBubble() {
  const g = game(), S = g?.arc;
  if (g?.game !== 'bubbles' || !playing(g, S) || S.flying || g.state.p[g.you].n < S.n || !S.next) return;
  [S.cur, S.next] = [S.next, S.cur]; S.swapAt = performance.now();
  send(g, { action: 'swap' }); V.bubbles.view.swapped(S.cur, S.next); ctx.sound('pick');
}
let popN = 0, popAt = 0;
function bubblePop(fell) { // each pop in a chain is a note higher
  const now = performance.now(); popN = now - popAt < 260 ? popN + 1 : 0; popAt = now;
  ctx.sound(fell ? 'plop' : 'pop', popN); if (popN % 3 === 0) buzz(6);
}
function bubbleLanded(x) {
  const g = game(), S = g?.arc; if (!S) return;
  S.flying = false; S.landed = x;
  if (!x.popped) ctx.sound('land');
  if (g.game === 'bubbles') renderBubbles();
}
function renderBubbles() {
  const g = game(), st = g.state, o = opp(g), me = st.p[g.you], them = st.p[o];
  ctx.renderBars(); ctx.renderPot();
  const view = table('bubbles', { onShoot: shootBubble, onSwap: swapBubble, onPop: bubblePop, onLand: bubbleLanded });
  const S = (g.arc ||= {});
  timing(S, st);
  if (S.n == null) { Object.assign(S, { n: me.n, seen: me.n, themN: them.n, cur: me.cur, next: me.next, inc: me.incoming, flying: false }); $('#bubblesPop').className = 'arcPop'; $('#bubblesCount').className = 'arcCount hidden'; }
  set($('#bubblesThemName'), esc(rival(g)));
  if (view) {
    if (!S.shown) { S.shown = true; view.reset(me.g, me.cur, me.next); }
    if (!S.flying && me.n >= S.n) {
      const e = st.last[g.you], fresh = me.n > S.seen;
      // a swap we have just made may not have reached the server yet: keep ours until it has
      if (!fresh && S.swapAt && performance.now() - S.swapAt < 1500 && me.cur !== S.cur) { /* wait */ } else { S.cur = me.cur; S.next = me.next; if (!fresh) S.swapAt = 0; }
      if (fresh) {
        S.seen = me.n;
        view.set(me.g, { cur: S.cur, next: S.next, down: e.down });
        if (e.pts && S.landed) view.text(S.landed.at, `+${e.pts}`, e.dropped > 2 || e.popped > 5 ? 'big' : '');
        if (e.clear) { pop('bubbles', 'ALL CLEAR! +200', 'big'); ctx.sound('win'); } else if (e.sent) { pop('bubbles', e.sent > 1 ? `${e.sent} ROWS SENT!` : 'ROW SENT!', 'big'); ctx.sound('power'); buzz([20, 30, 40]); } else if (e.blocked) { pop('bubbles', 'BLOCKED!'); ctx.sound('power'); } else if (e.rows) { ctx.sound('bump', 0.6); buzz(40); } else if (e.streak >= 3) pop('bubbles', `STREAK ${e.streak}`);
      }
    }
    view.live(playing(g, S));
  }
  // rows on their way to you
  if (me.incoming > S.inc) { pop('bubbles', `${rival(g).toUpperCase().slice(0, 14)} SENT A ROW`, 'bad'); ctx.sound('alert'); buzz([50, 40, 50]); view?.shake(0.3); }
  S.inc = me.incoming;
  if (them.n > S.themN) { S.themN = them.n; const e = st.last[o]; if (e?.pts) { set($('#bubblesThemNews'), `+${e.pts}`); bump($('#bubblesThemNews'), 'show'); if (e.dropped > 2) bump($('#bubblesThem'), 'hit'); } }
  miniBubbles(them);
  if (!S.flying) {
    roll('#bubblesMe', me.score);
    set($('#bubblesTag'), `<span class="atk" title="Fill this to send a row"><i style="width:${Math.min(100, (me.attack / ROW_PER_ATTACK) * 100)}%"></i><em>send a row</em></span><span class="pips miss" title="Misses before a row drops">${Array.from({ length: MISSES }, (_, i) => `<i class="${i < MISSES - me.misses ? 'on' : ''}"></i>`).join('')}</span>`);
    const warn = $('#bubblesWarn'); warn.classList.toggle('hidden', !me.incoming || !!st.result); set(warn, `⚠ ${me.incoming} ${me.incoming === 1 ? 'row' : 'rows'} coming: keep popping`);
  }
  roll('#bubblesThemScore', them.score); leadBar('bubbles', g);
  status(g.ended || st.result ? 'Game over' : S.done || st.done[g.you] ? 'Counting up…' : performance.now() < S.goAt ? 'Get ready…' : 'Aim and let go. Tap below to swap');
}

// ============================== KNOCKOUT ==============================
const bearIcon = (on) => `<i class="bearI ${on ? '' : 'out'}"></i>`;
function lockIn() {
  const g = game(), S = g?.arc, st = g?.state;
  if (g?.game !== 'knockout' || g.ended || st.result || st.mine || S.playing || S.sent === st.round) return;
  S.sent = st.round; S.shots = { ...V.knockout.view.shots() };
  V.knockout.view.aiming(false);
  send(g, { action: 'launch', shots: S.shots }); ctx.sound('place'); buzz(20);
  renderKnockout();
}
function renderKnockout() {
  const g = game(), st = g.state, o = opp(g);
  const view = table('knockout', { onAim: () => renderKnockout(), sound: ctx.sound });
  const S = (g.arc ||= { round: st.last?.round || 0 });
  g.shown ||= { left: { ...st.left } };
  if (view) {
    if (!S.shown) { S.shown = true; view.reset(); view.set({ you: g.you, pucks: st.pucks, round: st.round, shots: st.mine }); if (!S.round) pop('knockout', 'KNOCK THEM OFF!', 'big'); }
    if (st.last && st.last.round > S.round && !S.playing) {
      S.playing = true; S.round = st.last.round; S.busyUntil = performance.now() + st.last.ms + 3000;
      view.aiming(false);
      const last = st.last, after = st.pucks, before = { ...g.shown.left };
      (S.film ||= []).push({ last, after });
      view.launch(last, after, () => {
        if (game() !== g) return;
        S.playing = false;
        const now = g.state;
        g.shown = { left: Object.fromEntries(g.sides.map((s) => [s, after.filter((p) => p.side === s).length])) };
        const mine = before[g.you] - g.shown.left[g.you], theirs = before[o] - g.shown.left[o];
        if (now.result) { view.cheer(now.result.winner); if (now.result.winner) pop('knockout', now.result.winner === g.you ? 'LAST ONES STANDING!' : 'WIPED OUT!', now.result.winner === g.you ? 'big' : 'bad'); } else if (theirs > mine) pop('knockout', theirs > 1 ? `${theirs} OF THEM OUT!` : 'ONE OF THEM OUT!', 'big'); else if (mine > theirs) pop('knockout', mine > 1 ? `YOU LOST ${mine}` : 'YOU LOST ONE', 'bad'); else if (mine) pop('knockout', 'ONE EACH!');
        // it's over: the deciding launch once more, slowly
        if (now.result && ['knockout', 'last-in', 'standing'].includes(now.result.reason) && !S.slowDone && !document.hidden) { S.slowDone = true; S.slowSoon = true; setTimeout(() => { S.slowSoon = false; if (game() === g) slowReplay(g, null, true); }, 1500); }
        renderKnockout();
      });
    }
    if (!S.playing && !S.replaying) { const can = !g.ended && !st.result && !st.mine && S.sent !== st.round; view.set({ you: g.you, pucks: st.pucks, round: st.round, shots: st.mine || (can ? view.shots() : S.shots) }); view.aiming(can); }
  }
  ctx.renderBars(); ctx.renderPot();
  const L = g.shown.left, icons = (s) => Array.from({ length: st.each }, (_, i) => bearIcon(i < L[s])).join('');
  set($('#knockoutMe'), icons(g.you)); set($('#knockoutThem'), icons(o)); set($('#knockoutThemName'), esc(rival(g)));
  const round = S.playing ? S.round : st.round;
  set($('#knockoutRound'), `Round ${round}`);
  const can = !!view && !g.ended && !st.result && !st.mine && S.sent !== st.round && !S.playing;
  const aimed = can ? Object.values(view.shots()).filter(([x, y]) => x * x + y * y > 0.0025).length : 0;
  $('#knockoutTable').classList.toggle('slowmo', !!S.replaying);
  const btn = $('#knockoutGo'); btn.classList.toggle('hidden', !can); btn.classList.toggle('ready', aimed > 0);
  set(btn, aimed ? `Launch${aimed < L[g.you] ? ` <small>${aimed} of ${L[g.you]} aimed</small>` : ''}` : 'Stay put');
  set($('#knockoutHint'), S.replaying ? '🎬 Slow motion · tap to skip' : S.playing || g.ended || st.result ? '' : !can ? `Locked in. Waiting for ${esc(rival(g))}…` : !aimed ? 'Drag from a bear to aim it' : st.ready[o] ? `${esc(rival(g))} is ready` : 'The cracked ring breaks off after this launch');
  status(S.playing ? '' : g.ended || st.result ? 'Game over' : can ? 'Aim your bears, then launch' : `Waiting for ${rival(g)}…`, can);
}

// The game again in slow motion: every launch in order, or only the last one. Tap the table to skip.
export function slowReplay(g, done, lastOnly = false) {
  const S = g?.arc, view = V.knockout?.view, film = lastOnly ? S?.film?.slice(-1) : S?.film;
  if (!film?.length || !view || S.replaying) return done?.();
  S.replaying = true;
  const finish = () => {
    S.replaying = false;
    if (game() !== g) return;
    const w = g.state.result?.winner; if (w) view.cheer(w);
    renderKnockout(); done?.();
  };
  const next = (i) => {
    if (game() !== g || S.stop || i >= film.length) { S.stop = false; return finish(); }
    pop('knockout', i === film.length - 1 ? 'THE FINAL LAUNCH' : `ROUND ${film[i].last.round}`);
    view.launch(film[i].last, film[i].after, () => next(i + 1), { slow: true });
  };
  renderKnockout();
  next(0);
}
// something is still being shown on the table
export const arcadeBusy = (g) => g?.game === 'knockout' && !!V.knockout?.view && !!(g.arc?.playing || g.arc?.replaying || g.arc?.slowSoon);

// ============================== SEA BATTLE ==============================
const withSunk = (ships, marks, n) => ships.map((s) => ({ ...s, sunk: cellsOf(s).every(([r, c]) => marks[r * n + c] === 3) }));
function fleetIcons(n, left) { // longest first; the ones that are gone are crossed out
  const have = [...left];
  return FLEETS[n].map((len) => { const i = have.indexOf(len), on = i >= 0; if (on) have.splice(i, 1); return `<i class="shipI ${on ? '' : 'out'}" style="--n:${len}"></i>`; }).join('');
}
function miniSea(g, S) {
  const cv = $('#seaMini'), x = cv.getContext('2d'), n = g.state.n, s = cv.width / n, marks = g.shown.shots[opp(g)];
  x.clearRect(0, 0, cv.width, cv.height); x.fillStyle = 'rgba(8,60,104,.9)'; x.fillRect(0, 0, cv.width, cv.height);
  x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 1; for (let i = 1; i < n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, cv.height); x.moveTo(0, i * s); x.lineTo(cv.width, i * s); x.stroke(); }
  for (const sh of S.ships) { x.fillStyle = '#b9d3e6'; x.beginPath(); x.roundRect(sh.c * s + s * 0.14, sh.r * s + s * 0.14, (sh.v ? 1 : sh.len) * s - s * 0.28, (sh.v ? sh.len : 1) * s - s * 0.28, s * 0.34); x.fill(); }
  marks.forEach((v, k) => { if (!v || v === 4) return; x.fillStyle = v === 1 ? 'rgba(255,255,255,.75)' : '#ff4a2e'; x.beginPath(); x.arc((k % n) * s + s / 2, Math.floor(k / n) * s + s / 2, v === 1 ? s * 0.15 : s * 0.3, 0, 7); x.fill(); });
}
function seaTarget(k, kind) {
  const g = game(), S = g?.arc, st = g?.state;
  if (g?.game !== 'sea' || !seaMine(g, S)) return;
  if (kind === 'up') { const go = S.again; S.again = false; if (go) seaFire(); return; }
  const same = S.target && S.target.r === k.r && S.target.c === k.c;
  if (kind === 'down') { S.again = !!same; if (same) return; }
  if (same) return;
  S.again = false;
  if (st.shots[g.you][k.r * st.n + k.c]) { if (kind === 'down') ctx.sound('nope'); return; }
  S.target = k; V.sea.view.target(k); ctx.sound('tickSoft'); buzz(5); seaHud(g, S);
}
function seaFire() {
  const g = game(), S = g?.arc;
  if (g?.game !== 'sea' || !S.target || !seaMine(g, S)) return;
  const { r, c } = S.target;
  g.pending = { undo() { V.sea.view?.unshoot(); } }; S.fired = performance.now();
  V.sea.view?.shoot({ b: 'E', r, c, wait: true }); V.sea.view?.target(null); // it leaves the barrel now; what it hits comes with the answer
  send(g, { action: 'fire', r, c }); ctx.sound('place'); buzz(15);
  seaHud(g, S);
}
const seaMine = (g, S) => g.state.phase === 'battle' && !g.ended && !g.state.result && !g.pending && !S.busy && !S.q.length && g.state.turn === g.you;
function seaBoards(g, S, st) {
  const view = V.sea.view, n = st.n;
  view.setBoard('E', withSunk(st.theirs, st.shots[g.you], n), st.shots[g.you]);
  view.setBoard('M', withSunk(S.ships, st.shots[opp(g)], n), st.shots[opp(g)]);
}
function seaNext(g, S) {
  if (game() !== g || S.busy) return;
  const st = S.q.shift(), view = V.sea.view;
  if (!st) return;
  const e = st.last;
  if (e.skip) { pop('sea', e.side === g.you ? 'OUT OF TIME' : `${rival(g).toUpperCase().slice(0, 14)} RAN OUT OF TIME`, e.side === g.you ? 'bad' : ''); g.shown = { left: st.left, shots: st.shots }; setTimeout(() => { renderSea(); }, 700); return; }
  S.busy = true; S.target = null; view.target(null);
  const mine = e.side === g.you;
  view.shoot({
    b: mine ? 'E' : 'M', r: e.r, c: e.c, hit: e.hit, sunk: e.sunk,
    onHit() {
      if (game() !== g) return;
      g.shown = { left: st.left, shots: st.shots }; seaBoards(g, S, { ...st, theirs: st.result ? st.theirs.filter((s) => cellsOf(s).every(([r, c]) => st.shots[g.you][r * st.n + c] === 3)) : st.theirs });
      buzz(e.sunk ? [60, 40, 120] : e.hit ? 50 : 10);
      ctx.renderBars(); seaHud(g, S);
    },
    after() {
      if (game() !== g) return;
      S.busy = false;
      if (e.sunk) pop('sea', mine ? 'SHIP SUNK!' : 'THEY SANK ONE', mine ? 'big' : 'bad'); else if (mine && e.hit) pop('sea', 'HIT! GO AGAIN');
      if (st.result) seaBoards(g, S, st); // now their hidden ships can be seen
      if (S.q.length) seaNext(g, S); else renderSea();
    },
  });
}
function seaHud(g, S) {
  const st = g.state, o = opp(g), placing = st.phase === 'place', mine = seaMine(g, S);
  set($('#seaMe'), fleetIcons(st.n, g.shown.left[g.you])); set($('#seaThem'), fleetIcons(st.n, g.shown.left[o])); set($('#seaThemName'), esc(rival(g)));
  $('#seaPlace').classList.toggle('hidden', !placing || st.ready[g.you] || g.ended);
  $('#seaAim').classList.toggle('hidden', placing || g.ended || !!st.result);
  const btn = $('#seaFire'); btn.classList.toggle('ready', mine && !!S.target); btn.disabled = !mine || !S.target;
  const col = S.target && `${'ABCDEFGHIJ'[S.target.c]}${S.target.r + 1}`;
  set(btn, mine ? (S.target ? `Fire at ${col}` : 'Pick a square') : g.pending || S.busy ? 'Fire!' : 'Their turn');
  if (!placing) miniSea(g, S);
  const hint = placing ? (st.ready[g.you] ? `Fleet hidden. Waiting for ${esc(rival(g))}…` : 'Drag to move a ship, tap to turn it') : '';
  set($('#seaHint'), hint);
  status(S.busy || S.q.length ? '' : g.ended || st.result ? 'Game over' : placing ? (st.ready[g.you] ? `Waiting for ${rival(g)}…` : 'Hide your fleet') : mine ? 'Your shot: find their ships' : g.pending ? '' : `${rival(g)} is taking aim…`, mine || (placing && !st.ready[g.you]));
}
function renderSea() {
  const g = game(), st = g.state;
  const view = table('sea', { onTarget: seaTarget, onMoved: (ships) => { const G = game(); if (G?.arc) G.arc.ships = ships; }, sound: ctx.sound });
  const S = (g.arc ||= { q: [], busy: false, seen: st.last?.n || 0, ships: st.mine, phase: st.phase });
  g.shown ||= { left: st.left, shots: st.shots };
  if (st.last && st.last.n > S.seen) { S.seen = st.last.n; S.q.push(st); if (st.last.side === g.you) g.pending = null; }
  if (st.phase === 'battle') S.ships = st.mine;
  if (view) {
    if (!S.shown) { S.shown = true; view.setN(st.n); view.reset(); seaBoards(g, S, st); }
    if (S.phase === 'place' && st.phase === 'battle') { S.phase = 'battle'; seaBoards(g, S, st); pop('sea', st.first === g.you ? 'YOU FIRE FIRST' : `${rival(g).toUpperCase().slice(0, 14)} FIRES FIRST`, 'big'); ctx.sound('go'); }
    view.placing(st.phase === 'place' && !st.ready[g.you] && !g.ended);
    if (S.q.length && !S.busy) seaNext(g, S);
    else if (!S.busy) {
      view.look(st.phase === 'place' ? 'M' : st.result ? (st.result.winner === g.you ? 'E' : 'E') : st.turn === g.you ? 'E' : 'M');
      if (!S.busy && !S.q.length) g.shown = { left: st.left, shots: st.shots };
    }
  }
  ctx.renderBars(); ctx.renderPot(); seaHud(g, S);
}

const RENDER = { blocks: renderBlocks, bubbles: renderBubbles, knockout: renderKnockout, sea: renderSea };
export const ARCADE_RENDER = RENDER;

// how long to wait after the last move before calling the game (so its ending has been seen)
export function arcadeSettle(g) {
  if (g.result?.reason === 'aborted' || g.result?.reason === 'resign') return 900;
  if (g.game === 'knockout') return 900; // (onEnd waits for the table first, see arcadeBusy)
  if (g.game === 'sea') return 2600 + (g.arc?.q.length || 0) * 1800;
  return g.game === 'bubbles' && g.state.result?.reason === 'overflow' ? 1900 : 1300;
}
export function arcadeDetail(g, side) {
  if (TIMED.has(g.game)) return `${g.state.scores[side]} pts`;
  if (g.game === 'knockout') { const n = (g.shown?.left || g.state.left)[side]; return `${n} ${n === 1 ? 'bear' : 'bears'} on the ice`; }
  if (g.state.phase === 'place') return g.state.ready[side] ? 'Fleet hidden' : 'Hiding the fleet…';
  const n = (g.shown?.left || g.state.left)[side].length; return `${n} ${n === 1 ? 'ship' : 'ships'} afloat`;
}
export function arcadeRows(g, row) {
  const st = g.state, seats = [g.you, opp(g)];
  if (g.game === 'blocks') return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.p[s].lines} lines${st.p[s].jams ? ` · out of room ${st.p[s].jams}×` : ''}`));
  if (g.game === 'bubbles') return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.p[s].popped} popped · ${st.p[s].sent} ${st.p[s].sent === 1 ? 'row' : 'rows'} sent${st.p[s].out ? ' · crossed the line' : ''}`));
  if (g.game === 'knockout') return seats.map((s) => row(s, `${st.left[s]} left`, `${st.each - st.left[s]} in the water`));
  return seats.map((s) => { const sh = st.shots[s].filter((v) => v >= 1 && v <= 3), hit = sh.filter((v) => v > 1).length; return row(s, `${st.left[s].length} afloat`, sh.length ? `${hit} hits from ${sh.length} shots (${Math.round((hit / sh.length) * 100)}%)` : ''); });
}
export function arcadeFeed(g) {
  const st = g.state, how = (t) => `<h4>How it works</h4><p class="empty">${t}</p>`;
  if (g.game === 'blocks') return how('You both get the same pieces. Fill a row or a column to clear it. Two or more at once pay far more, and clearing something every few drops builds a streak that multiplies your points. Nothing fits? The board bursts and you lose 50. Most points when time runs out wins.');
  if (g.game === 'bubbles') return how('You both get the same bubbles. Join three of a colour to pop them; whatever hangs below falls and counts double. Big pops send rows down on the other player, and cancel rows on their way to you. Five misses bring a row down. Cross the red line and you are out.');
  if (g.game === 'knockout') return `${how('Drag from each of your bears to aim it: longer is faster. Everyone launches at the same moment. After each launch the cracked outer ring breaks off with anyone still standing on it. Last team on the ice wins.')}
    ${st.log.filter((l) => l.round < (g.arc?.playing ? g.arc.round : 99)).reverse().map((l) => `<div class="line">Round ${l.round}: ${l.falls.length ? `${l.falls.filter((f) => f.side !== g.you).length} of theirs, ${l.falls.filter((f) => f.side === g.you).length} of yours in the water` : 'everyone stayed on'}</div>`).join('')}`;
  const lines = g.arc?.busy || g.arc?.q.length ? st.log.slice(0, -1) : st.log;
  return `<h4>Shots</h4>${[...lines].reverse().map((e) => `<div class="line">${esc(e.side === g.you ? 'You' : rival(g))}: ${e.skip ? 'out of time' : `${'ABCDEFGHIJ'[e.c]}${e.r + 1} ${e.sunk ? '💥 sunk' : e.hit ? '🔥 hit' : 'miss'}`}</div>`).join('') || '<p class="empty">A hit gives you another shot. A miss passes the turn. Ships never touch each other, so the water around a sunk ship is marked for you.</p>'}`;
}

export function initArcade(c) {
  ctx = c;
  setInterval(tick, 50);
  $('#knockoutGo').addEventListener('click', lockIn);
  $('#knockoutTable').addEventListener('pointerdown', () => { const S = game()?.arc; if (game()?.game === 'knockout' && S?.replaying) { S.stop = true; V.knockout.view.skip(); } });
  $('#seaFire').addEventListener('click', seaFire);
  $('#seaShuffle').addEventListener('click', () => {
    const g = game(), S = g?.arc; if (g?.game !== 'sea' || g.state.phase !== 'place' || g.state.ready[g.you]) return;
    S.ships = randomFleet(g.state.n); V.sea.view?.setBoard('M', S.ships, g.state.shots[opp(g)]); ctx.sound('deal'); buzz(10);
  });
  $('#seaReady').addEventListener('click', () => {
    const g = game(), S = g?.arc; if (g?.game !== 'sea' || g.pending || g.state.phase !== 'place' || g.state.ready[g.you]) return;
    g.pending = true; send(g, { action: 'ready', ships: S.ships.map(({ r, c, len, v }) => ({ r, c, len, v })) }); ctx.sound('place'); buzz(20);
  });
}
