// Screens for the quick head-to-head duels: Word Duel, Picture Guess, Number Duel and Rock Paper Scissors.
// Each builds its table once per match (so a half-typed answer is never wiped by an update), then
// only refreshes the parts that change. app.js passes in what they need (ctx).
import { initCrossword, renderCrossword, crosswordFeed } from '/versusx/crossword.js';
import { initPieces, renderPieces, piecesFeed } from '/versusx/pieces.js';
let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const esc = (t) => ctx.esc(String(t ?? ''));
const opp = (g) => g.sides.find((s) => s !== g.you);
const who = (g, side) => (side === g.you ? 'You' : ctx.nameOf(g, side));
const status = (text, must = false) => { $('#status').className = must ? 'status turnNow' : 'status'; $('#status').textContent = text; };
// show: what the table looks like with this move made, so it's there before the server has answered
function send(move, show) {
  const g = game();
  if (!g || g.ended || g.pending) return false;
  if (show) ctx.ahead(g, { ...g.state, ...show }, { patch: show }); else g.pending = true;
  ctx.send({ type: 'move', matchId: g.id, move });
  return true;
}
// build the table once per match; returns true when it was just built
function shell(g, html) {
  const el = $('#duelBody'), key = `${g.game}:${g.id}`;
  if (el.dataset.key === key) return false;
  el.dataset.key = key;
  el.className = `duelBody d-${g.game}`;
  el.innerHTML = html;
  return true;
}
// the score strip at the top: you vs them, with whose turn it is
function scoreStrip(g, scores, { label = '', turn = null } = {}) {
  const o = opp(g);
  const side = (s) => `<div class="dsSide ${s === g.you ? 'me' : ''} ${turn === s ? 'on' : ''}"><span>${esc(who(g, s))}</span><b>${scores[s]}</b></div>`;
  return `${side(g.you)}<div class="dsMid">${esc(label)}</div>${side(o)}`;
}

// ============================== ROCK PAPER SCISSORS ==============================
// a 3D view that outlives the table it sits in: its box is moved into each new match's table
const views = {};
function view3d(name, make) {
  const v = (views[name] ||= { box: Object.assign(document.createElement('div'), { className: `d3box ${name}` }), view: null, failed: false });
  v.loading ||= ctx.sure(() => import('/versusx/duel3d.js')).then((m) => make(m, v.box)).then((x) => { v.view = x; v.failed = !x; if (x) v.ready?.(); }).catch((e) => { console.warn(`3D ${name} unavailable`, e); v.failed = true; v.ready?.(); });
  return v;
}

const HAND = { rock: '✊', paper: '✋', scissors: '✌️' };
const NAME = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
const BEATS_TEXT = { rock: 'Rock crushes scissors', paper: 'Paper wraps rock', scissors: 'Scissors cut paper' };
function renderRps() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  const built = shell(g, `
    <div class="rpsStage" id="rpsStage">
      <div class="rpsScore"><span class="mine"><small>You</small><b id="rpsMeN">0</b></span><i id="rpsTo"></i><span class="them"><small id="rpsThemName"></small><b id="rpsThemN">0</b></span></div>
      <div class="rpsFlat" id="rpsFlat"><span id="rpsFlatMe">✊</span><span id="rpsFlatThem">✊</span></div>
      <div class="rpsVs" id="rpsVs"></div>
      <div class="rpsDots" id="rpsDots"></div>
    </div>
    <div class="rpsPicks" id="rpsPicks">${Object.keys(HAND).map((p) => `<button class="rpsPick p-${p}" data-rps="${p}" aria-label="${NAME[p]}"><span>${HAND[p]}</span><b>${NAME[p]}</b></button>`).join('')}</div>`);
  const v3 = view3d('hands', (m, box) => m.createHands(box));
  v3.ready = () => { if (game()?.game === 'rps') renderRps(); };
  if (built) $('#rpsStage').prepend(v3.box);
  $('#rpsStage').classList.toggle('has3d', !!v3.view);
  $('#rpsStage').classList.toggle('flat', v3.failed);

  const last = st.history.at(-1), seen = g.rpsSeen ?? st.history.length;
  const fresh = st.history.length > seen && last;
  g.rpsSeen = st.history.length;
  const busy = Date.now() < (g.rpsBusyUntil || 0);
  const say = (text, cls = '') => { $('#rpsVs').textContent = text; $('#rpsVs').className = `rpsVs ${cls}`; };
  // the score and the history only move once the hands have been shown
  const score = (h) => {
    const wins = Object.fromEntries(g.sides.map((s) => [s, h.filter((x) => x.winner === s).length]));
    $('#rpsMeN').textContent = wins[g.you]; $('#rpsThemN').textContent = wins[o];
    $('#rpsDots').innerHTML = h.slice(innerWidth < 420 ? -7 : -11).map((x) => `<span class="${x.winner === g.you ? 'w' : x.winner ? 'l' : 't'}">${HAND[x.picks[g.you]]}${HAND[x.picks[o]]}</span>`).join('');
  };
  $('#rpsTo').textContent = `first to ${st.target}`;
  $('#rpsThemName').textContent = ctx.nameOf(g, o);
  const reveal = () => {
    if (game() !== g) return;
    const win = last.winner === g.you, lost = last.winner && !win;
    score(st.history);
    say(!last.winner ? 'Tie! Throw again' : BEATS_TEXT[last.picks[last.winner]], win ? 'win' : lost ? 'lose' : 'tie');
    ctx.sound(win ? 'capture' : lost ? 'move' : 'card');
    try { navigator.vibrate?.(win ? [30, 40, 60] : 30); } catch {}
  };
  if (fresh) {
    const hold = 2350; // three beats, the clash, and a moment to take it in
    g.rpsBusyUntil = Date.now() + hold;
    const mine = last.picks[g.you], theirs = last.picks[o], win = last.winner === g.you ? 'me' : last.winner ? 'them' : null;
    ['ROCK…', 'PAPER…', 'SCISSORS…'].forEach((w, i) => setTimeout(() => { if (game() === g) { say(w, 'count'); ctx.sound('card'); } }, i * 260));
    let shown = false;
    const once = () => { if (!shown) { shown = true; reveal(); } };
    if (v3.view && !document.hidden) v3.view.throw(mine, theirs, win, once);
    $('#rpsFlatMe').textContent = $('#rpsFlatThem').textContent = '✊';
    $('#rpsFlat').classList.add('shake');
    setTimeout(() => { if (game() !== g) return; $('#rpsFlat').classList.remove('shake'); $('#rpsFlatMe').textContent = HAND[mine]; $('#rpsFlatThem').textContent = HAND[theirs]; once(); }, 830);
    setTimeout(() => { if (game() === g) renderRps(); }, hold + 30);
  } else if (!busy) {
    score(st.history);
    if (!st.result) {
      v3.view?.idle(st.mine, st.ready[o]);
      $('#rpsFlatMe').textContent = st.mine ? HAND[st.mine] : '✊'; $('#rpsFlatThem').textContent = '✊';
      say(st.mine ? 'Locked in' : st.ready[o] ? `${ctx.nameOf(g, o)} is ready` : 'Pick your throw', st.mine ? '' : 'ask');
    }
  }
  const can = !g.ended && !st.result && !st.mine && !g.pending && !(busy || fresh);
  $('#rpsPicks').classList.toggle('live', can);
  for (const b of document.querySelectorAll('[data-rps]')) { b.disabled = !can; b.classList.toggle('on', st.mine === b.dataset.rps); }
  status(g.ended ? 'Game over' : busy || fresh ? '' : st.mine ? `Waiting for ${ctx.nameOf(g, o)}…` : 'Your throw', can);
  ctx.renderPot();
}

// ============================== NUMBER DUEL ==============================
const touch = matchMedia('(pointer: coarse)').matches;
function renderNum() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  const built = shell(g, `
    <div class="numCoin hidden" id="numCoin"><p id="coinText"></p></div>
    <div class="numPick" id="numPick"><h3>Hide your number</h3><p class="muted">0 to ${st.max}. ${esc(ctx.nameOf(g, o))} has to find it.</p></div>
    <div class="numCols hidden" id="numPlay">
      <div class="numCol mine"><h4>Their number is between</h4><div class="numRange" id="numRangeMe"></div><ol class="numList" id="numListMe"></ol><p class="numSay" id="numSay"></p></div>
      <div class="numCol theirs"><h4 id="numTheirsH"></h4><div class="numRange" id="numRangeThem"></div><p class="numNear" id="numNear"></p></div>
    </div>
    <div class="numEntry" id="numEntry">
      <div class="numShow"><button class="numAlt" id="numAlt" type="button"></button>
        <input id="numIn" type="text" inputmode="${touch ? 'none' : 'numeric'}" ${touch ? 'readonly' : ''} maxlength="${String(st.max).length}" placeholder="?" autocomplete="off" aria-label="Number">
        <button class="numAlt" id="numBack" type="button" data-nk="back" aria-label="Delete">⌫</button></div>
      <div class="numPad" id="numPad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', ''].map((k) => (k ? `<button type="button" data-nk="${k}">${k}</button>` : '<i></i>')).join('')}</div>
      <button class="btn big" id="numGo" type="button"></button>
    </div>
    <p class="numWait" id="numWait"></p>`);
  const v3 = view3d('coin', (m, box) => m.createCoin(box));
  if (built) $('#numCoin').prepend(v3.box);
  const picking = st.phase === 'pick';
  $('#numPick').classList.toggle('hidden', !picking);
  $('#numPlay').classList.toggle('hidden', picking);
  const busy = Date.now() < (g.numBusyUntil || 0);
  const can = !g.ended && !st.result && !g.pending && !busy && (picking ? st.mine == null : st.turn === g.you);
  $('#numEntry').classList.toggle('off', !can);
  $('#numAlt').textContent = '🎲';
  $('#numAlt').setAttribute('aria-label', picking ? 'Random number' : 'A lucky guess from what is left');
  for (const b of $('#numEntry').querySelectorAll('button')) b.disabled = !can;
  if (can && !touch && document.activeElement !== $('#numIn')) $('#numIn').focus();
  if (picking) {
    numShow();
    $('#numWait').textContent = st.mine != null ? `Yours is ${st.mine}. ${st.hidden[o] ? '' : `Waiting for ${ctx.nameOf(g, o)}…`}` : st.hidden[o] ? `${ctx.nameOf(g, o)} has hidden theirs` : '';
    status(g.ended ? 'Game over' : st.mine == null ? 'Hide your number' : `Waiting for ${ctx.nameOf(g, o)}…`, st.mine == null && !g.ended);
    ctx.renderPot();
    return;
  }
  // the coin toss, once, when guessing starts (not when you come back to a game already under way)
  if (g.numCoin !== g.id) {
    g.numCoin = g.id;
    if (!st.guesses[g.you].length && !st.guesses[o].length) {
      const c = $('#numCoin'), text = st.first === g.you ? 'You go first!' : `${ctx.nameOf(g, o)} goes first`;
      c.classList.remove('hidden');
      g.numBusyUntil = Date.now() + 2500;
      $('#coinText').textContent = 'Who goes first?';
      const land = () => { if (game() === g && $('#coinText').textContent !== text) { $('#coinText').textContent = text; ctx.sound('capture'); } };
      const go = () => v3.view?.toss('YOU', ctx.nameOf(g, o).slice(0, 10).toUpperCase(), st.first === g.you, land);
      if (v3.view) requestAnimationFrame(go); else v3.ready = go;
      setTimeout(land, 1600);
      setTimeout(() => { if (game() === g) { c.classList.add('hidden'); renderNum(); } }, 2530);
      return renderNum();
    }
  }
  const range = (b, list, secret) => {
    const lo = (b.lo / st.max) * 100, hi = ((b.hi + 1) / (st.max + 1)) * 100;
    const marks = list.filter((x) => x.n != null).map((x) => `<i class="${x.hint}" style="left:${(x.n / st.max) * 100}%"></i>`).join('');
    return `<b class="span">${b.lo >= b.hi ? `<u>${b.lo}</u>` : `<u>${b.lo}</u><em>and</em><u>${b.hi}</u>`}</b><div class="bar"><div class="left" style="left:${lo}%;width:${Math.max(1.5, hi - lo)}%"></div>${marks}${secret != null ? `<i class="secret" style="left:${(secret / st.max) * 100}%"></i>` : ''}</div>`;
  };
  const line = (x) => `<li class="${x.hint}">${x.n == null ? '<em>out of time</em>' : `<b>${x.n}</b>`}<span>${x.hint === 'higher' ? '▲ higher' : x.hint === 'lower' ? '▼ lower' : x.hint === 'right' ? '🎯' : ''}</span></li>`;
  numDraw($('#numRangeMe'), range(st.bounds[g.you], st.guesses[g.you], st.theirs));
  $('#numListMe').innerHTML = [...st.guesses[g.you]].reverse().map(line).join('');
  const mb = st.bounds[g.you], room = mb.hi - mb.lo + 1;
  $('#numSay').textContent = st.theirs != null ? `It was ${st.theirs}` : room <= 1 ? "You've got it. Say it!" : room <= 4 ? `Only ${room} left. Red hot!` : room <= 15 ? `${room} left. Getting warm` : `${room} numbers left`;
  $('#numSay').className = `numSay ${room <= 4 ? 'hot' : room <= 15 ? 'warm' : ''}`;
  $('#numTheirsH').innerHTML = `Yours is <b>${st.mine}</b>. ${esc(ctx.nameOf(g, o))} thinks it's between`;
  numDraw($('#numRangeThem'), range(st.bounds[o], st.guesses[o], st.mine));
  // how close they are getting to yours: the part that makes you sweat
  const theirLast = st.guesses[o].filter((x) => x.n != null).at(-1), gap = theirLast && Math.abs(theirLast.n - st.mine);
  $('#numNear').textContent = !theirLast ? "They haven't guessed yet" : gap === 0 ? `They said ${theirLast.n}. That's it!` : gap <= Math.max(2, st.max * 0.03) ? `They said ${theirLast.n}. So close!` : gap <= st.max * 0.12 ? `They said ${theirLast.n}. Getting warm…` : `They said ${theirLast.n}. Miles off`;
  $('#numNear').className = `numNear ${theirLast && gap <= Math.max(2, st.max * 0.03) ? 'hot' : ''}`;
  if (g.numTheirs != null && st.guesses[o].length > g.numTheirs && theirLast) { ctx.sound(gap <= Math.max(2, st.max * 0.03) ? 'alert' : 'card'); if (gap <= Math.max(2, st.max * 0.03)) { try { navigator.vibrate?.([40, 40, 40]); } catch {} } }
  g.numTheirs = st.guesses[o].length;
  numShow();
  // fresh answer to my last guess: the arrow sweeps across the range
  const myLast = st.guesses[g.you].at(-1), n = st.guesses[g.you].length;
  if (g.numSeen != null && n > g.numSeen && myLast && myLast.hint !== 'skip') { if (myLast.hint === 'right') ctx.bigPop('🎯 FOUND IT', false); else { const r = $('#numRangeMe'); r.dataset.hint = `${myLast.n} ${myLast.hint === 'higher' ? '▲ higher' : '▼ lower'}`; r.classList.remove('up', 'down'); void r.offsetWidth; r.classList.add(myLast.hint === 'higher' ? 'up' : 'down'); } ctx.sound(myLast.hint === 'right' ? 'capture' : 'move'); }
  g.numSeen = n;
  $('#numWait').textContent = '';
  status(g.ended ? 'Game over'
    : st.found === g.you ? `Found it! ${ctx.nameOf(g, o)} gets one last turn…`
    : st.found ? 'They found yours. Last chance: find theirs to draw!'
    : can ? 'Your guess' : `${ctx.nameOf(g, o)} is guessing…`, can);
  ctx.renderPot();
}
// redraw only when something changed, and let the bar glide to its new size instead of jumping
function numDraw(el, html) {
  if (el._h === html) return;
  const was = el.querySelector('.left')?.style.cssText; el._h = html; el.innerHTML = html;
  const now = el.querySelector('.left');
  if (was && now) { const to = now.style.cssText; now.style.cssText = was; void now.offsetWidth; now.style.cssText = to; }
}
const numVal = () => { const t = $('#numIn').value.replace(/\D/g, ''); return t === '' ? null : Number(t); };
// the button says exactly what it will do
function numShow() {
  const g = game(), v = numVal(), pick = g.state.phase === 'pick';
  $('#numGo').textContent = v == null ? (pick ? 'Pick a number' : 'Type your guess') : pick ? `Hide ${v}` : `Guess ${v}`;
  $('#numGo').classList.toggle('empty', v == null);
}
function numKey(k) {
  const g = game(), el = $('#numIn');
  if (k === 'back') el.value = el.value.slice(0, -1);
  else {
    const next = String(Number(el.value + k)); // no leading zeros
    if (Number(next) > g.state.max) return numNo(`The highest is ${g.state.max}`);
    el.value = next;
  }
  try { navigator.vibrate?.(8); } catch {}
  numShow();
}
function numNo(text) {
  const el = $('#numIn');
  el.classList.remove('no'); void el.offsetWidth; el.classList.add('no');
  if (text) ctx.toast(text);
}
function numGuess() {
  const g = game(), v = numVal(), pick = g.state.phase === 'pick';
  if (v == null) return numNo();
  if (v > g.state.max) return numNo(`The highest is ${g.state.max}`);
  const b = g.state.bounds[g.you];
  if (!pick && b.lo <= b.hi && (v < b.lo || v > b.hi)) return numNo(b.lo === b.hi ? `It has to be ${b.lo}` : `You already know it's between ${b.lo} and ${b.hi}`);
  if (send(pick ? { action: 'hide', n: v } : { action: 'guess', n: v }, pick ? { mine: v } : null)) { $('#numIn').value = ''; ctx.sound('move'); if (pick) return renderNum(); $('#numEntry').classList.add('off'); $('#numSay').textContent = `${v}?`; numShow(); }
}

// ============================== WORD DUEL ==============================
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
function renderWord() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  shell(g, `
    <div class="dStrip" id="wdStrip"></div>
    <div class="wdClue" id="wdClue"></div>
    <div class="wdTiles" id="wdTiles"></div>
    <p class="wdNews" id="wdNews"></p>
    <div class="wdKeys" id="wdKeys">${KEYS.map((r) => `<div>${[...r].map((c) => `<button data-wdk="${c}">${c}</button>`).join('')}</div>`).join('')}</div>
    <form class="wdSolve" id="wdSolve" autocomplete="off"><input id="wdIn" placeholder="Know it? Type the whole word" aria-label="Solve the word" maxlength="20" autocapitalize="off" spellcheck="false"><button class="btn" id="wdGo">Solve</button></form>
    <p class="wdPts">Right letter +10 each · wrong −5 · solve +30, +5 per hidden letter · wrong solve −15</p>`);
  $('#wdStrip').innerHTML = scoreStrip(g, st.scores, { label: st.result ? 'Final' : `Word ${Math.min(st.n + 1, st.total)} of ${st.total}`, turn: st.turn });
  // a word was just finished: show it for a moment
  const done = st.done.at(-1);
  if (g.wdDone != null && st.done.length > g.wdDone && done) {
    ctx.bigPop(done.by === g.you ? 'YOU GOT IT!' : done.by ? 'THEY GOT IT' : 'NOBODY GOT IT', done.by && done.by !== g.you);
    ctx.sound(done.by === g.you ? 'capture' : 'move');
    g.wdHold = Date.now() + 1900; // read the word before the next one starts
    setTimeout(() => { if (game() === g) renderWord(); }, 1930);
  }
  g.wdDone = st.done.length;
  const holding = Date.now() < (g.wdHold || 0);
  if (st.pattern && !holding) {
    $('#wdClue').innerHTML = `<small>${st.length} letters</small><b>${esc(st.clue)}</b>`;
    // only the letters that have just been found flip over
    const was = g.wdWas?.n === st.n ? g.wdWas.p : '_'.repeat(st.pattern.length); let k = 0;
    if (g.wdWas?.p !== st.pattern || g.wdWas?.n !== st.n) $('#wdTiles').innerHTML = [...st.pattern].map((c, i) => `<span class="${c === '_' ? '' : `got ${was[i] === '_' ? 'flip' : ''}`}" ${c !== '_' && was[i] === '_' ? `style="animation-delay:${k++ * 0.12}s"` : ''}>${c === '_' ? '' : c}</span>`).join('');
    g.wdWas = { n: st.n, p: st.pattern };
    $('#wdTiles').style.setProperty('--len', st.pattern.length);
    $('#wdGo').innerHTML = `Solve <small>+${30 + 5 * [...st.pattern].filter((c) => c === '_').length}</small>`;
  } else if (done) {
    $('#wdClue').innerHTML = `<small>That was</small><b>${esc(done.clue)}</b>`; g.wdWas = null; $('#wdTiles').style.setProperty('--len', done.word.length);
    $('#wdTiles').innerHTML = [...done.word].map((c, i) => `<span class="got ${g.wdFlip === done.word ? '' : 'flip'}" style="animation-delay:${i * 0.07}s">${c}</span>`).join('');
    g.wdFlip = done.word;
  }
  const e = st.log.at(-1);
  $('#wdNews').innerHTML = !e ? `${st.turn === g.you ? 'You start' : `${esc(ctx.nameOf(g, st.turn))} starts`}. Guess a letter, or solve it.`
    : e.action === 'skip' ? `${esc(who(g, e.side))} ran out of time`
    : e.action === 'letter' ? `${esc(who(g, e.side))} tried <b>${e.letter.toUpperCase()}</b>: ${e.count ? `<span class="ok">${e.count} found, +${e.points}</span>` : '<span class="bad">not in it, −5</span>'}`
    : `${esc(who(g, e.side))} said <b>${esc(e.word.toUpperCase())}</b>: ${e.right ? `<span class="ok">right! +${e.points}</span>` : '<span class="bad">wrong, −15</span>'}`;
  if (e && g.wdPly !== st.ply && e.side !== g.you) ctx.sound(e.count || e.right ? 'capture' : 'card');
  g.wdPly = st.ply;
  const mine = !g.ended && !st.result && st.turn === g.you && !g.pending && !!st.pattern && !holding;
  for (const b of document.querySelectorAll('[data-wdk]')) {
    const c = b.dataset.wdk, tried = st.guessed.includes(c), wrong = st.wrong.includes(c);
    b.className = tried ? (wrong ? 'no' : 'yes') : '';
    b.disabled = !mine || tried;
  }
  $('#wdIn').disabled = !mine; $('#wdGo').disabled = !mine;
  status(g.ended ? 'Game over' : mine ? 'Your turn: pick a letter or solve' : `${ctx.nameOf(g, o)} is guessing…`, mine);
  ctx.renderPot();
}

// ============================== PICTURE GUESS ==============================
function renderPic() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  shell(g, `
    <div class="dStrip" id="picStrip"></div>
    <div class="picCard" id="picCard"><div class="picPics" id="picPics"></div><div class="picTime"><i id="picTime"></i></div></div>
    <div class="picSlots" id="picSlots"></div>
    <form class="picForm" id="picForm" autocomplete="off"><input id="picIn" placeholder="What does it say?" aria-label="Your answer" maxlength="24" autocapitalize="off" spellcheck="false"><button class="btn" id="picGo">Guess</button></form>
    <div class="picTries" id="picTries"></div>
    <div class="picRow"><button class="btn ghost small" id="picPass" type="button">Give up this one</button><small>First right answer +10 (+5 inside 10 s) · a small typo is fine · wrong guess −2</small></div>
    <div class="picPast" id="picPast"></div>`);
  $('#picStrip').innerHTML = scoreStrip(g, st.scores, { label: st.result ? 'Final' : `Picture ${Math.min(st.n + 1, st.rounds)} of ${st.rounds}` });
  const last = st.past.at(-1);
  if (g.picPast != null && st.past.length > g.picPast && last) {
    ctx.bigPop(last.by === g.you ? '✔ YOU GOT IT' : last.by ? `${ctx.nameOf(g, o).toUpperCase()} GOT IT` : 'NOBODY GOT IT', last.by && last.by !== g.you);
    ctx.sound(last.by === g.you ? 'capture' : 'move');
    g.picRevealUntil = Date.now() + 2300;
  }
  g.picPast = st.past.length;
  const revealing = last && Date.now() < (g.picRevealUntil || 0);
  if (revealing || !(st.pics || st.svg)) {
    const p = last;
    $('#picPics').innerHTML = !p ? '' : p.svg ? `<div class="rebus">${p.svg}</div>`
      : p.pics.map((x, i) => `<span class="pp">${x}<small>${esc(p.parts[i])}</small></span>`).join('<b class="plus">+</b>');
    $('#picSlots').innerHTML = p ? (p.show || p.answer).split(/\s+/).map((w) => `<span class="word">${[...w].map((c) => `<span class="got">${esc(c)}</span>`).join('')}</span>`).join('') : '';
    $('#picCard').classList.add('reveal');
    if (revealing) setTimeout(() => { if (game() === g) renderPic(); }, Math.max(50, g.picRevealUntil - Date.now()));
  } else {
    $('#picCard').classList.remove('reveal');
    if (g.picShown !== `${g.id}:${st.n}`) {
      g.picShown = `${g.id}:${st.n}`;
      g.picT0 = performance.now();
      $('#picPics').innerHTML = st.svg ? `<div class="rebus in">${st.svg}</div>` : st.pics.map((x) => `<span class="pp in">${x}</span>`).join('<b class="plus">+</b>');
      $('#picIn').value = '';
      const bar = $('#picTime');
      bar.style.transition = 'none'; bar.style.width = '100%';
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `width ${st.roundMs / 1000}s linear`; bar.style.width = '0%'; }));
    }
    // a box for every letter, words apart; the first letter shown
    $('#picSlots').innerHTML = (st.shape || [st.length]).map((n, w) => `<span class="word">${Array.from({ length: n }, (_, i) => (w === 0 && i === 0 ? `<span class="got">${st.first}</span>` : '<span></span>')).join('')}</span>`).join('');
  }
  const wrongs = st.tries.filter((t) => !t.right);
  $('#picTries').innerHTML = `${wrongs.map((t) => `<span class="no">✗ ${esc(t.text)}</span>`).join('')}${st.theirTries ? `<span class="them">${esc(ctx.nameOf(g, o))}: ${st.theirTries} wrong</span>` : ''}`;
  $('#picPast').innerHTML = st.past.length ? `<h4>Answers</h4>${st.past.map((p) => `<div><span>${p.svg ? '🖼️' : p.pics.join(' + ')}</span><b>${esc(p.show || p.answer)}</b><em class="${p.by === g.you ? 'me' : p.by ? 'them' : ''}">${p.by ? `${esc(who(g, p.by))}${p.ms != null ? ` · ${(p.ms / 1000).toFixed(1)}s` : ''}` : 'nobody'}</em></div>`).join('')}` : '';
  const can = !g.ended && !st.result && !st.done[g.you] && !g.pending && !revealing && !!(st.pics || st.svg);
  $('#picIn').disabled = !can && !g.pending; $('#picGo').disabled = !can; $('#picPass').disabled = !can;
  if (can && document.activeElement !== $('#picIn') && matchMedia('(pointer: fine)').matches) $('#picIn').focus();
  status(g.ended ? 'Game over' : st.done[g.you] ? `Waiting for ${ctx.nameOf(g, o)}…` : st.svg ? 'What does the picture say?' : 'What word do they make?', can);
  ctx.renderPot();
}

// ============================== the feed beside the table ==============================
export function duelFeed(g) {
  const st = g.state;
  if (g.game === 'crossword') return crosswordFeed(g);
  if (g.game === 'pieces') return piecesFeed(g);
  if (g.game === 'rps') return `<h4>How it works</h4><p class="empty">Both throw at the same time. Rock beats scissors, scissors beats paper, paper beats rock. A tie is thrown again. First to ${st.target} wins. Out of time: a throw is made for you at random.</p>`;
  if (g.game === 'numduel') return `<h4>How it works</h4><p class="empty">Both hide a number from 0 to ${st.max}. A coin flip picks who guesses first, then you take turns. Each guess tells you higher or lower. First to find it wins. If the first player finds it, the other still gets that turn: find yours too and it's a draw.</p>`;
  if (g.game === 'wordduel') {
    const lines = [...st.log].reverse().map((e) => `<div class="line">${esc(e.action === 'skip' ? `${who(g, e.side)}: out of time`
      : e.action === 'letter' ? `${who(g, e.side)}: ${e.letter.toUpperCase()} ${e.count ? `✔ ${e.points > 0 ? '+' : ''}${e.points}` : '✗ −5'}`
      : `${who(g, e.side)}: ${e.word.toUpperCase()} ${e.right ? `✔ +${e.points}` : '✗ −15'}`)}</div>`);
    return `<h4>Guesses</h4>${lines.join('') || '<p class="empty">Tap a letter to start.</p>'}${st.done.length ? `<h4 style="margin-top:10px">Words</h4>${st.done.map((d) => `<div class="line">${esc(d.word.toUpperCase())} · ${esc(d.by ? who(g, d.by) : 'nobody')}</div>`).join('')}` : ''}`;
  }
  if (g.game === 'picture') return `<h4>How it works</h4><p class="empty">We drop a picture; first to type what it says wins the round. Word pictures: SON on rising steps = STEP SON, MIND over MATTER = MIND OVER MATTER. Emoji pairs: ☀️ + 🌸 = SUNFLOWER. Spaces, capitals and a small typo don't matter.</p>`;
  return '';
}

export const DUEL_RENDER = { rps: renderRps, numduel: renderNum, wordduel: renderWord, picture: renderPic, crossword: renderCrossword, pieces: renderPieces };
export const DUELS = new Set(Object.keys(DUEL_RENDER));

export function initDuels(c) {
  ctx = c;
  initCrossword(c);
  initPieces(c);
  const body = $('#duelBody');
  body.addEventListener('click', (e) => {
    const g = game();
    if (!g || g.ended) return;
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.rps) { if (send({ action: 'throw', pick: t.dataset.rps }, { mine: t.dataset.rps })) { ctx.sound('move'); renderRps(); } return; }
    if (t.dataset.wdk) { if (send({ action: 'letter', letter: t.dataset.wdk })) { t.classList.add('sent'); try { navigator.vibrate?.(8); } catch {} } return; }
    if (t.dataset.nk) return numKey(t.dataset.nk);
    if (t.id === 'numAlt') { const b = g.state.bounds[g.you], m = g.state.max; $('#numIn').value = g.state.phase === 'pick' ? Math.floor(Math.random() * (m + 1)) : b.lo + Math.floor(Math.random() * (b.hi - b.lo + 1)); ctx.sound('deal'); return numShow(); }
    if (t.id === 'numGo') return numGuess();
    if (t.id === 'picPass') { send({ action: 'pass' }); return; }
  });
  body.addEventListener('submit', (e) => {
    e.preventDefault();
    const g = game();
    if (!g || g.ended) return;
    if (e.target.id === 'wdSolve') {
      const w = $('#wdIn').value.trim();
      if (w.length < 2) return ctx.toast('Type the whole word');
      if (send({ action: 'solve', word: w })) $('#wdIn').value = '';
    }
    if (e.target.id === 'picForm') {
      const w = $('#picIn').value.trim();
      if (w.length < 2) return;
      if (send({ action: 'guess', text: w })) { $('#picIn').value = ''; ctx.sound('move'); }
    }
  });
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'numIn') { e.preventDefault(); numGuess(); } });
  body.addEventListener('input', (e) => { if (e.target.id === 'numIn') { e.target.value = e.target.value.replace(/\D/g, ''); numShow(); } });
  // typing a letter on a keyboard plays it in Word Duel (not while typing in a box)
  addEventListener('keydown', (e) => {
    const g = game();
    if (g?.game !== 'wordduel' || ctx.app.screen !== 'play' || e.target.closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (/^[a-z]$/.test(k)) document.querySelector(`[data-wdk="${k}"]:not(:disabled)`)?.click();
  });
}
