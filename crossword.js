// The Crossword screen: one grid both players fill, a clue bar, and letter keys. Letters you type sit in the grid until
// the word is full, then it is checked by itself. Solved words glow in the colour of whoever got them.
let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const esc = (t) => ctx.esc(String(t ?? ''));
const opp = (g) => g.sides.find((s) => s !== g.you);
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const buzz = (p) => { try { navigator.vibrate?.(p); } catch {} };
export const cellsOf = (w, cols) => Array.from({ length: w.len }, (_, i) => (w.dir === 'a' ? w.r * cols + w.c + i : (w.r + i) * cols + w.c));
const live = (g) => !g.ended && !g.state.result && !g.state.done[g.you];

// what this screen remembers: the word picked, where the cursor is, letters typed but not yet checked
function mem(g) {
  if (g.cw) return g.cw;
  const st = g.state, words = st.words.map((w, i) => ({ ...w, i, cells: cellsOf(w, st.cols) })), at = {};
  for (const w of words) for (const k of w.cells) (at[k] ||= []).push(w.i);
  return (g.cw = { words, at, sel: Math.max(0, st.words.findIndex((w) => !w.by)), pos: 0, typed: {}, checking: null, seen: st.last?.n || 0, by: st.words.map((w) => w.by) });
}

function build(g, S) {
  const el = $('#duelBody'), st = g.state, key = `crossword:${g.id}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.className = 'duelBody d-crossword';
  const nums = {};
  for (const w of S.words) nums[w.cells[0]] = w.n;
  el.innerHTML = `
    <div class="cwTop"><b class="mine" id="cwMe">0</b><div class="cwBar" id="cwBar" aria-hidden="true"></div><b class="them" id="cwThem">0</b></div>
    <div class="cwStage"><div class="cwGrid" id="cwGrid" style="--r:${st.rows};--c:${st.cols}">${Array.from({ length: st.rows * st.cols }, (_, k) => (S.at[k]
    ? `<button class="cwCell" data-cw="${k}" tabindex="-1">${nums[k] ? `<small>${nums[k]}</small>` : ''}<b></b></button>` : '<i></i>')).join('')}</div></div>
    <div class="cwClue" id="cwClue"><button data-cwgo="-1" aria-label="Previous clue">‹</button><p id="cwText"></p><button data-cwgo="1" aria-label="Next clue">›</button></div>
    <div class="cwKeys" id="cwKeys">${KEYS.map((r, i) => `<div>${i === 2 ? '<button class="wide" data-cwk="hint" id="cwHint" aria-label="Show a letter, minus 10 points">💡<small>−10</small></button>' : ''}${[...r].map((c) => `<button data-cwk="${c}">${c}</button>`).join('')}${i === 2 ? '<button class="wide" data-cwk="back" aria-label="Delete">⌫</button>' : ''}</div>`).join('')}</div>`;
}

const letterAt = (g, S, k) => g.state.known[k] || S.typed[k] || '';
const openCell = (g, w, from = 0) => { for (let i = 0; i < w.cells.length; i++) { const p = (from + i) % w.cells.length; if (!letterAt(g, g.cw, w.cells[p])) return p; } return Math.min(from, w.cells.length - 1); };
function pick(g, i, pos) {
  const S = g.cw, w = S.words[i];
  S.sel = i; S.pos = pos ?? openCell(g, w);
}
function step(g, d) { // the next clue nobody has solved
  const S = g.cw, n = S.words.length;
  for (let k = 1; k <= n; k++) { const i = (S.sel + d * k + n * k) % n; if (!g.state.words[i].by) return pick(g, i); }
}

export function renderCrossword() {
  const g = game(), st = g.state, o = opp(g), S = mem(g);
  ctx.renderBars();
  build(g, S);
  // the answer to my last try
  const L = st.last;
  if (L && L.n > S.seen) {
    S.seen = L.n; S.checking = null;
    if (L.hint) { ctx.sound('card'); if (S.sel === L.i) S.pos = openCell(g, S.words[L.i], S.pos); }
    else if (L.ok) { ctx.sound('capture'); buzz([25, 30, 50]); ctx.bigPop(`+${L.points}`); }
    else {
      ctx.sound('bump'); buzz(60);
      const w = S.words[L.i];
      for (const k of w.cells) if (!st.known[k]) delete S.typed[k];
      flash(w.cells, 'no');
      if (S.sel === L.i) S.pos = openCell(g, w);
    }
  }
  // words just taken: letters flip in one after another, and a word I was on moves me along
  st.words.forEach((w, i) => {
    if (!w.by || S.by[i]) return;
    S.by[i] = w.by;
    for (const k of S.words[i].cells) delete S.typed[k];
    S.words[i].cells.forEach((k, j) => { const c = cell(k); if (c) { c.style.setProperty('--d', `${j * 0.055}s`); c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip'); } });
    if (w.by === o) { ctx.sound('card'); if (i === S.sel && live(g)) ctx.toast(`${ctx.nameOf(g, o)} got ${w.word.toUpperCase()}`); }
    if (i === S.sel) step(g, 1);
  });
  paint(g, S);
  const left = st.words.filter((w) => !w.by).length;
  $('#cwMe').textContent = st.scores[g.you]; $('#cwThem').textContent = st.scores[o];
  const bar = st.words.map((w) => `<i class="${w.by === g.you ? 'mine' : w.by ? 'them' : ''}"></i>`).join('');
  if ($('#cwBar')._h !== bar) { $('#cwBar')._h = bar; $('#cwBar').innerHTML = bar; }
  const can = live(g);
  $('#status').className = can ? 'status turnNow' : 'status';
  $('#status').textContent = g.ended || st.result ? 'Game over' : can ? `${left} ${left === 1 ? 'word' : 'words'} left` : `Finished. ${ctx.nameOf(g, o)} is still solving…`;
  ctx.renderPot();
}
const cell = (k) => $(`#cwGrid [data-cw="${k}"]`);
function flash(cells, cls) { for (const k of cells) { const c = cell(k); if (c) { c.classList.remove(cls); void c.offsetWidth; c.classList.add(cls); setTimeout(() => c.classList.remove(cls), 500); } } }

// only what changed is touched, so typing stays quick
function paint(g = game(), S = g.cw) {
  const st = g.state, w = S.words[S.sel], owner = {}, can = live(g);
  st.words.forEach((x, i) => { if (x.by) for (const k of S.words[i].cells) owner[k] = owner[k] && owner[k] !== x.by ? 'both' : x.by; });
  for (const c of $('#cwGrid').querySelectorAll('.cwCell')) {
    const k = Number(c.dataset.cw), ch = letterAt(g, S, k), by = owner[k];
    const missed = st.result && !by;
    const cls = `cwCell ${by ? (by === 'both' ? 'both' : by === g.you ? 'mine' : 'them') : missed ? 'missed' : st.hints.includes(k) ? 'hint' : ch ? 'typed' : ''} ${can && w.cells.includes(k) ? 'sel' : ''} ${can && w.cells[S.pos] === k ? 'cur' : ''} ${S.checking === S.sel && w.cells.includes(k) ? 'wait' : ''} ${c.classList.contains('flip') ? 'flip' : ''} ${c.classList.contains('no') ? 'no' : ''}`.replace(/\s+/g, ' ').trim();
    if (c.className !== cls) c.className = cls;
    const b = c.lastElementChild; if (b.textContent !== ch) b.textContent = ch;
  }
  const s = st.words[S.sel], text = st.result ? `<small>${st.words.filter((x) => x.by === g.you).length} of ${st.words.length} words were yours</small>${st.result.reason === 'crossword-full' ? 'Crossword finished' : 'Time is up'}` : `<small>${s.n} ${s.dir === 'a' ? 'Across' : 'Down'} · ${s.len} letters</small>${esc(s.clue)}`;
  if ($('#cwText')._h !== text) { $('#cwText')._h = text; $('#cwText').innerHTML = text; }
  for (const b of $('#cwKeys').querySelectorAll('button')) b.disabled = !can;
}

function type(ch) {
  const g = game(), S = g.cw, w = S.words[S.sel];
  if (!live(g) || g.state.words[S.sel].by || S.checking === S.sel) return;
  buzz(6);
  if (ch === 'back') {
    let p = S.pos;
    if (!S.typed[w.cells[p]]) { p--; while (p >= 0 && !S.typed[w.cells[p]]) p--; } // step over letters that are known
    if (p >= 0) { delete S.typed[w.cells[p]]; S.pos = p; }
    return paint(g);
  }
  let p = S.pos;
  if (g.state.known[w.cells[p]]) p = openCell(g, w, p);
  if (g.state.known[w.cells[p]]) return;
  S.typed[w.cells[p]] = ch;
  const next = w.cells.findIndex((k, i) => i > p && !g.state.known[k]);
  S.pos = next >= 0 ? next : p;
  if (w.cells.every((k) => letterAt(g, S, k))) { // full: check it
    S.checking = S.sel;
    ctx.send({ type: 'move', matchId: g.id, move: { action: 'word', i: S.sel, word: w.cells.map((k) => letterAt(g, S, k)).join('') } });
    const was = S.sel; setTimeout(() => { if (S.checking === was && game() === g) { S.checking = null; paint(g); } }, 4000); // no answer came: let them try again
  } else if (next < 0) S.pos = openCell(g, w);
  paint(g);
}
function hint() {
  const g = game(), S = g.cw;
  if (!live(g) || g.state.words[S.sel].by) return;
  const w = S.words[S.sel];
  if (w.cells.every((k) => g.state.known[k])) return ctx.toast('Every letter is showing');
  ctx.send({ type: 'move', matchId: g.id, move: { action: 'hint', i: S.sel } });
}

export function crosswordFeed(g) {
  const st = g.state, S = mem(g);
  const list = (dir) => S.words.filter((w) => w.dir === dir).map((w) => { const x = st.words[w.i]; return `<button class="cwItem ${x.by ? (x.by === g.you ? 'mine' : 'them') : ''} ${S.sel === w.i && !st.result ? 'on' : ''}" data-cwpick="${w.i}"><b>${w.n}</b><span>${esc(w.clue)}${x.word ? ` <em>${esc(x.word.toUpperCase())}</em>` : ''}</span></button>`; }).join('');
  return `<h4>Across</h4>${list('a')}<h4>Down</h4>${list('d')}`;
}

export function initCrossword(c) {
  ctx = c;
  const on = () => game()?.game === 'crossword' && ctx.app.screen === 'play';
  const body = $('#duelBody');
  // letters go in on the way down, so fast typing never waits
  body.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('[data-cwk]');
    if (!on() || !t || t.disabled) return;
    e.preventDefault();
    t.classList.add('hit'); setTimeout(() => t.classList.remove('hit'), 110);
    if (t.dataset.cwk === 'hint') hint(); else type(t.dataset.cwk);
  });
  body.addEventListener('click', (e) => {
    if (!on()) return;
    const g = game(), S = g.cw, t = e.target.closest('button');
    if (!t || !S) return;
    if (e.detail === 0 && t.dataset.cwk) return t.dataset.cwk === 'hint' ? hint() : type(t.dataset.cwk); // keyboard or a script, not a finger
    if (t.dataset.cwgo) { step(g, Number(t.dataset.cwgo)); buzz(6); return paint(g); }
    if (t.dataset.cw != null) {
      const k = Number(t.dataset.cw), here = S.at[k], open = here.filter((i) => !g.state.words[i].by);
      if (!open.length || !live(g)) return;
      // tap a square: its word; tap it again: the word going the other way
      const i = open.includes(S.sel) ? (S.words[S.sel].cells[S.pos] === k && open.length > 1 ? open.find((x) => x !== S.sel) : S.sel) : open[0];
      pick(g, i, S.words[i].cells.indexOf(k)); buzz(6); paint(g);
    }
  });
  $('#feed').addEventListener('click', (e) => {
    const t = e.target.closest('[data-cwpick]');
    if (!on() || !t || game().state.words[t.dataset.cwpick].by) return;
    pick(game(), Number(t.dataset.cwpick)); ctx.renderFeed(); paint();
  });
  addEventListener('keydown', (e) => {
    if (!on() || ctx.app.modal || e.target.closest?.('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const g = game(), S = g.cw;
    if (!S || !live(g)) return;
    if (/^[a-z]$/i.test(e.key)) { type(e.key.toLowerCase()); e.preventDefault(); } else if (e.key === 'Backspace') { type('back'); e.preventDefault(); } else if (e.key === 'Tab' || e.key === 'Enter') { step(g, e.shiftKey ? -1 : 1); paint(g); e.preventDefault(); } else if (e.key.startsWith('Arrow')) {
      const st = g.state, k = S.words[S.sel].cells[S.pos], d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -st.cols, ArrowDown: st.cols }[e.key], across = Math.abs(d) === 1;
      e.preventDefault();
      const to = k + d;
      if (!S.at[to] || (across && Math.floor(to / st.cols) !== Math.floor(k / st.cols))) return;
      const i = S.at[to].find((x) => S.words[x].dir === (across ? 'a' : 'd') && !st.words[x].by) ?? S.at[to].find((x) => !st.words[x].by);
      if (i != null) { pick(g, i, S.words[i].cells.indexOf(to)); paint(g); }
    }
  });
}
