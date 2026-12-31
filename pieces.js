// The Word Pieces screen: clues with empty slots, and a tray of word pieces under them. Drag a piece into a slot, or
// tap it to drop it into the row you picked; tap a placed piece to send it back. A full row is checked by itself.
// Where your pieces sit is kept on this screen only: the server hears about a row when it is full.
let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const esc = (t) => ctx.esc(String(t ?? ''));
const opp = (g) => g.sides.find((s) => s !== g.you);
const buzz = (p) => { try { navigator.vibrate?.(p); } catch {} };
const live = (g) => !g.ended && !g.state.result && !g.state.done[g.you];
const key = (i, p) => `${i}:${p}`;

// what this screen remembers: the row picked, pieces placed but not yet checked, the row being checked
function mem(g) {
  if (g.pc) return g.pc;
  const st = g.state;
  return (g.pc = { sel: Math.max(0, st.clues.findIndex((c) => !c.mine)), place: {}, checking: null, no: null, flip: null, seen: st.last?.n || 0, theirs: [...st.got[opp(g)]], drag: null, dirty: false });
}

function build(g) {
  const el = $('#duelBody'), st = g.state, k = `pieces:${g.id}`;
  if (el.dataset.key === k) return;
  el.dataset.key = k;
  el.className = 'duelBody d-pieces';
  el.innerHTML = `
    <div class="pcTop">
      <div class="pcSide you"><b id="pcMe">0</b><div class="pcPips" id="pcPipsMe"></div></div>
      <div class="pcTheme"><span>${esc(st.icon)}</span><b>${esc(st.themeName)}</b></div>
      <div class="pcSide them"><b id="pcThem">0</b><div class="pcPips" id="pcPipsThem"></div></div>
    </div>
    <div class="pcRows" id="pcRows" style="--n:${st.clues.length}"></div>
    <div class="pcTray" id="pcTray"></div>`;
}

const placedAt = (S, pid) => Object.keys(S.place).find((k) => S.place[k] === pid) || null;
const emptySlot = (g, S, i) => { const c = g.state.clues[i]; for (let p = c.hint; p < c.n; p++) if (S.place[key(i, p)] == null) return p; return -1; };
const openRow = (g, i) => { const c = g.state.clues[i]; return !!c && !c.mine; };
function nextRow(g, S, from = S.sel) {
  const n = g.state.clues.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (openRow(g, i)) return (S.sel = i); }
}
function clearRow(S, i) { for (const k of Object.keys(S.place)) if (k.startsWith(`${i}:`)) delete S.place[k]; }

export function renderPieces() {
  const g = game(), st = g.state, o = opp(g), S = mem(g);
  ctx.renderBars();
  build(g);
  // pieces the server has since used up (a hint, a solved word) can't stay where I put them
  const used = new Set(st.pieces.filter((p) => p.used).map((p) => p.id));
  for (const k of Object.keys(S.place)) if (used.has(S.place[k])) delete S.place[k];
  // the answer to my last try
  const L = st.last;
  if (L && L.n > S.seen) {
    S.seen = L.n; S.checking = null;
    if (L.hint) { ctx.sound('card'); clearRow(S, L.i); S.sel = L.i; }
    else if (L.ok) {
      ctx.sound('capture'); buzz([25, 30, 50]); ctx.bigPop(`+${L.points}`);
      clearRow(S, L.i); S.flip = L.i;
      if (L.first && !L.all) ctx.toast('First to build it: +10');
      if (L.all && L.speed) ctx.toast(`All six with ${L.speed}s to spare: +${L.speed} for speed`);
      if (S.sel === L.i) nextRow(g, S);
    } else {
      ctx.sound('bump'); buzz(60);
      S.no = L.i;
      setTimeout(() => { if (game() !== g) return; if (S.no === L.i) S.no = null; clearRow(S, L.i); paint(g); }, 430); // shake, then the pieces go back
    }
  }
  // the other player built a word: their light comes on
  st.got[o].forEach((v, i) => { if (v && !S.theirs[i]) { S.theirs[i] = true; if (live(g)) ctx.sound('card'); } });
  if (!openRow(g, S.sel)) nextRow(g, S);
  paint(g);
  $('#pcMe').textContent = st.scores[g.you]; $('#pcThem').textContent = st.scores[o];
  const pips = (side, cls) => st.got[side].map((v, i) => `<i class="${v ? cls : ''} ${v && st.first[i] === side ? 'first' : ''}"></i>`).join('');
  for (const [id, side, cls] of [['#pcPipsMe', g.you, 'mine'], ['#pcPipsThem', o, 'them']]) { const h = pips(side, cls), e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } }
  const left = st.clues.filter((c) => !c.mine).length, can = live(g);
  $('#status').className = can ? 'status turnNow' : 'status';
  $('#status').textContent = g.ended || st.result ? 'Game over' : can ? `${left} ${left === 1 ? 'word' : 'words'} left` : `Finished. ${ctx.nameOf(g, o)} is still building…`;
  ctx.renderPot();
}

// Draw the rows and the tray. Pieces that changed place glide from where they were.
function paint(g = game(), S = g.pc) {
  if (S.drag?.moved) { S.dirty = true; return; } // never pull the board from under a finger
  const st = g.state, can = live(g), rows = $('#pcRows'), tray = $('#pcTray');
  if (!rows) return;
  const was = new Map();
  for (const e of document.querySelectorAll('#duelBody [data-pid]')) if (!e.classList.contains('gone')) was.set(e.dataset.pid, e.getBoundingClientRect());
  const text = Object.fromEntries(st.pieces.map((p) => [p.id, p.t]));
  rows.innerHTML = st.clues.map((c, i) => {
    const cls = `pcRow ${c.mine ? 'solved' : st.result ? 'missed' : ''} ${can && S.sel === i && !c.mine ? 'sel' : ''} ${S.checking === i ? 'wait' : ''} ${S.no === i ? 'no' : ''} ${S.flip === i ? 'flip' : ''}`.replace(/\s+/g, ' ').trim();
    const slots = Array.from({ length: c.n }, (_, p) => {
      if (c.mine || st.result) return `<span class="pcPiece done" style="--d:${p * 0.07}s">${esc(c.parts[p])}</span>`;
      if (p < c.hint) return `<span class="pcPiece fixed">${esc(c.parts[p])}</span>`;
      const pid = S.place[key(i, p)];
      return `<span class="pcSlot ${pid != null ? 'full' : ''}" data-slot="${key(i, p)}">${pid != null ? `<button class="pcPiece" data-pid="${pid}" tabindex="-1">${esc(text[pid])}</button>` : ''}</span>`;
    }).join('');
    return `<div class="${cls}" data-row="${i}"><p>${c.mine ? '<em>✓</em>' : ''}${esc(c.clue)}</p><div class="pcSlots">${slots}</div></div>`;
  }).join('');
  S.flip = null;
  const placed = new Set(Object.values(S.place));
  tray.innerHTML = st.pieces.filter((p) => !p.used).map((p) => `<button class="pcPiece ${placed.has(p.id) ? 'gone' : ''}" data-pid="${p.id}" style="--tilt:${((p.id * 37) % 7) - 3}deg" tabindex="-1" ${can ? '' : 'disabled'}>${esc(p.t)}</button>`).join('')
    + (st.result ? '' : `<button class="pcHint" id="pcHint" ${can && openRow(g, S.sel) ? '' : 'disabled'} aria-label="Put the next piece in for me, minus 10 points">💡<small>−10</small></button>`);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const e of document.querySelectorAll('#duelBody [data-pid]')) {
    const a = was.get(e.dataset.pid);
    if (!a || e.classList.contains('gone')) continue;
    const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) + Math.abs(dy) > 2) e.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.08)`, zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

// put a piece in a slot: whatever was there swaps back to where this one came from, or to the tray
function placeAt(g, S, pid, i, p) {
  const c = g.state.clues[i];
  if (!live(g) || !c || c.mine || p < c.hint || p >= c.n || S.checking === i) return false;
  const from = placedAt(S, pid), to = key(i, p), there = S.place[to];
  if (from === to) return true;
  if (from) delete S.place[from];
  if (there != null && from && S.checking !== Number(from.split(':')[0])) S.place[from] = there;
  S.place[to] = pid;
  S.sel = i;
  ctx.sound('move'); buzz(8);
  check(g, S, i);
  return true;
}
function back(g, S, pid) {
  const from = placedAt(S, pid);
  if (!from || S.checking === Number(from.split(':')[0])) return;
  delete S.place[from];
  ctx.sound('card'); buzz(5);
}
// a full row is sent off to be checked
function check(g, S, i) {
  const c = g.state.clues[i];
  if (S.checking != null || emptySlot(g, S, i) >= 0) return;
  const text = Object.fromEntries(g.state.pieces.map((p) => [p.id, p.t]));
  const word = Array.from({ length: c.n }, (_, p) => (p < c.hint ? c.parts[p] : text[S.place[key(i, p)]])).join('');
  S.checking = i;
  ctx.send({ type: 'move', matchId: g.id, move: { action: 'word', i, word } });
  setTimeout(() => { if (S.checking === i && game() === g) { S.checking = null; paint(g); } }, 4000); // no answer came: let them try again
}
function tap(g, S, pid) {
  if (!live(g)) return;
  if (placedAt(S, pid)) { back(g, S, pid); return paint(g); }
  if (!openRow(g, S.sel) || emptySlot(g, S, S.sel) < 0) { const n = g.state.clues.findIndex((c, i) => !c.mine && emptySlot(g, S, i) >= 0); if (n < 0) return; S.sel = n; }
  placeAt(g, S, pid, S.sel, emptySlot(g, S, S.sel));
  paint(g);
}
function hint() {
  const g = game(), S = g.pc;
  if (!live(g) || !openRow(g, S.sel) || S.checking != null) return;
  ctx.send({ type: 'move', matchId: g.id, move: { action: 'hint', i: S.sel } });
}

export function piecesFeed(g) {
  const st = g.state, o = opp(g);
  const list = st.clues.map((c, i) => `<div class="pcItem ${c.mine ? 'mine' : ''}"><span>${esc(c.clue)}</span><em>${c.mine || st.result ? esc(c.parts.join('').toUpperCase()) : st.got[o][i] ? `${esc(ctx.nameOf(g, o))} has it` : '·'}</em></div>`).join('');
  return `<h4>${esc(st.icon)} ${esc(st.themeName)}</h4>${list}<h4 style="margin-top:10px">How it works</h4><p class="empty">Drag the pieces into the slots to build each answer, or tap a piece to drop it into the row you picked. A full row is checked by itself. +10 a piece, +10 for building a word first, +20 for finishing first plus a point for every second left, so be quick. Wrong word −5. 💡 puts the next piece in for 10 points.</p>`;
}

export function initPieces(c) {
  ctx = c;
  const on = () => game()?.game === 'pieces' && ctx.app.screen === 'play';
  const body = $('#duelBody');
  const under = (x, y) => { const e = document.elementFromPoint(x, y); return { slot: e?.closest?.('[data-slot]'), row: e?.closest?.('[data-row]'), tray: e?.closest?.('#pcTray') }; };
  const mark = (t) => { for (const e of body.querySelectorAll('.over')) e.classList.remove('over'); (t.slot || t.row)?.classList.add('over'); };
  function end(e, drop) {
    const g = game(), S = g?.pc, d = S?.drag;
    if (!d || (e && e.pointerId !== d.id)) return;
    S.drag = null;
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
    d.ghost?.remove();
    for (const x of body.querySelectorAll('.over, .lift')) x.classList.remove('over', 'lift');
    if (!on() || !live(g)) return;
    if (!d.moved) { if (drop) tap(g, S, d.pid); return; }
    if (drop) {
      const t = under(e.clientX, e.clientY);
      if (t.slot) { const [i, p] = t.slot.dataset.slot.split(':').map(Number); placeAt(g, S, d.pid, i, p); }
      else if (t.row) { const i = Number(t.row.dataset.row), p = openRow(g, i) ? emptySlot(g, S, i) : -1; if (p >= 0) placeAt(g, S, d.pid, i, p); }
      else back(g, S, d.pid); // dropped on the tray or outside: back it goes
    }
    S.dirty = false;
    paint(g);
  }
  const up = (e) => end(e, true), cancel = (e) => end(e, false);
  function move(e) {
    const g = game(), d = g?.pc?.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      const el = body.querySelector(`[data-pid="${d.pid}"]:not(.gone)`);
      if (!el) return end(e, false);
      const r = el.getBoundingClientRect();
      d.moved = true; d.dx = d.x - r.left; d.dy = d.y - r.top;
      d.ghost = el.cloneNode(true);
      d.ghost.className = 'pcPiece pcGhost'; d.ghost.removeAttribute('data-pid');
      d.ghost.style.width = `${r.width}px`; d.ghost.style.height = `${r.height}px`; d.ghost.style.fontSize = getComputedStyle(el).fontSize;
      document.body.append(d.ghost);
      el.classList.add('lift');
      buzz(8);
    }
    d.ghost.style.transform = `translate(${e.clientX - d.dx}px, ${e.clientY - d.dy - 6}px) rotate(-4deg) scale(1.12)`;
    mark(under(e.clientX, e.clientY));
    e.preventDefault();
  }
  body.addEventListener('pointerdown', (e) => {
    if (!on() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const g = game(), S = g.pc, t = e.target.closest('.pcPiece[data-pid]');
    if (!S || !t || t.disabled || !live(g) || S.drag) return;
    e.preventDefault();
    S.drag = { id: e.pointerId, pid: Number(t.dataset.pid), x: e.clientX, y: e.clientY, moved: false };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  });
  body.addEventListener('click', (e) => {
    if (!on()) return;
    const g = game(), S = g.pc;
    if (!S) return;
    if (e.target.closest('#pcHint')) return hint();
    const piece = e.target.closest('.pcPiece[data-pid]');
    if (piece) { if (e.detail === 0 && !piece.disabled) tap(g, S, Number(piece.dataset.pid)); return; } // a finger is handled on the way down; this is a keyboard or a script
    const row = e.target.closest('[data-row]');
    if (row && live(g) && openRow(g, Number(row.dataset.row))) { S.sel = Number(row.dataset.row); buzz(5); paint(g); }
  });
}
