// Screens for the quick head-to-head duels: Word Duel, Picture Guess, Number Duel and Rock Paper Scissors.
// Each builds its table once per match (so a half-typed answer is never wiped by an update), then
// only refreshes the parts that change. app.js passes in what they need (ctx).
let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const esc = (t) => ctx.esc(String(t ?? ''));
const opp = (g) => g.sides.find((s) => s !== g.you);
const who = (g, side) => (side === g.you ? 'You' : ctx.nameOf(g, side));
const status = (text, must = false) => { $('#status').className = must ? 'status turnNow' : 'status'; $('#status').textContent = text; };
function send(move) {
  const g = game();
  if (!g || g.ended || g.pending) return false;
  g.pending = true;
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
const HAND = { rock: '✊', paper: '✋', scissors: '✌️' };
const NAME = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
function renderRps() {
  const g = game(), st = g.state;
  ctx.renderBars();
  shell(g, `
    <div class="dStrip" id="rpsStrip"></div>
    <div class="rpsArena">
      <div class="rpsHand me" id="rpsMe"><span>?</span><small>You</small></div>
      <div class="rpsVs" id="rpsVs">VS</div>
      <div class="rpsHand them" id="rpsThem"><span>?</span><small id="rpsThemName"></small></div>
    </div>
    <div class="rpsPicks" id="rpsPicks">${Object.keys(HAND).map((p) => `<button class="rpsPick" data-rps="${p}"><span>${HAND[p]}</span><b>${NAME[p]}</b></button>`).join('')}</div>
    <div class="rpsDots" id="rpsDots"></div>`);
  const o = opp(g), last = st.history.at(-1);
  $('#rpsStrip').innerHTML = scoreStrip(g, st.wins, { label: `First to ${st.target}` });
  // a throw just finished: count it in (rock… paper… scissors…), then show both hands
  const seen = g.rpsSeen ?? st.history.length;
  const fresh = st.history.length > seen && last;
  g.rpsSeen = st.history.length;
  const showHands = (h) => {
    const mine = h.picks[g.you], theirs = h.picks[o];
    $('#rpsMe').innerHTML = `<span>${HAND[mine]}</span><small>You · ${NAME[mine]}</small>`;
    $('#rpsThem').innerHTML = `<span>${HAND[theirs]}</span><small>${esc(ctx.nameOf(g, o))} · ${NAME[theirs]}</small>`;
    $('#rpsMe').className = `rpsHand me ${h.winner === g.you ? 'win' : h.winner ? 'lose' : 'tie'}`;
    $('#rpsThem').className = `rpsHand them ${h.winner === o ? 'win' : h.winner ? 'lose' : 'tie'}`;
    $('#rpsVs').textContent = h.winner === g.you ? 'WIN' : h.winner ? 'LOSS' : 'TIE';
    $('#rpsVs').className = `rpsVs ${h.winner === g.you ? 'win' : h.winner ? 'lose' : ''}`;
  };
  if (fresh) {
    // count it in, then show both hands for a moment
    g.rpsBusyUntil = Date.now() + 820 + 1700;
    $('#rpsMe').className = 'rpsHand me shake'; $('#rpsThem').className = 'rpsHand them shake';
    $('#rpsMe').innerHTML = '<span>✊</span><small>You</small>'; $('#rpsThem').innerHTML = `<span>✊</span><small>${esc(ctx.nameOf(g, o))}</small>`;
    ['ROCK…', 'PAPER…', 'SCISSORS!'].forEach((w, i) => setTimeout(() => { if (game() === g) { $('#rpsVs').textContent = w; $('#rpsVs').className = 'rpsVs count'; } }, i * 260));
    setTimeout(() => {
      if (game() !== g) return;
      showHands(last);
      ctx.sound(last.winner === g.you ? 'capture' : last.winner ? 'move' : 'card');
      if (!st.result) ctx.bigPop(last.winner === g.you ? 'YOU WIN THE THROW' : last.winner ? 'THEY WIN THE THROW' : 'TIE: THROW AGAIN', !!last.winner && last.winner !== g.you);
    }, 820);
    setTimeout(() => { if (game() === g && !g.state.result) renderRps(); }, 820 + 1750);
  } else if (Date.now() >= (g.rpsBusyUntil || 0)) {
    // waiting for the next throw: your hand shows your choice, theirs a question mark (or a tick when ready)
    if (st.result && last) showHands(last);
    else {
      $('#rpsMe').className = 'rpsHand me'; $('#rpsThem').className = `rpsHand them ${st.ready[o] ? 'ready' : ''}`;
      $('#rpsMe').innerHTML = `<span>${st.mine ? HAND[st.mine] : '?'}</span><small>${st.mine ? `You · ${NAME[st.mine]}` : 'You'}</small>`;
      $('#rpsThem').innerHTML = `<span>${st.ready[o] ? '✔' : '?'}</span><small>${esc(ctx.nameOf(g, o))}${st.ready[o] ? ' · ready' : ''}</small>`;
      $('#rpsVs').textContent = 'VS'; $('#rpsVs').className = 'rpsVs';
    }
  }
  const can = !g.ended && !st.result && !st.mine && !g.pending;
  for (const b of document.querySelectorAll('[data-rps]')) { b.disabled = !can; b.classList.toggle('on', st.mine === b.dataset.rps); }
  $('#rpsDots').innerHTML = st.history.map((h, i) => `<span class="${h.winner === g.you ? 'w' : h.winner ? 'l' : 't'}" title="Throw ${i + 1}">${HAND[h.picks[g.you]]}</span>`).join('');
  status(g.ended ? 'Game over' : st.mine ? `You threw ${NAME[st.mine]}. Waiting for ${ctx.nameOf(g, o)}…` : 'Pick your throw', !st.mine && !g.ended);
  ctx.renderPot();
}

// ============================== NUMBER DUEL ==============================
function renderNum() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  shell(g, `
    <div class="dStrip" id="numStrip"></div>
    <div class="numCoin hidden" id="numCoin"><div class="coin" id="coinFace">🪙</div><p id="coinText"></p></div>
    <div class="numPick" id="numPick">
      <h3>Hide your number</h3><p class="muted">Pick any whole number from 0 to ${st.max}. ${esc(ctx.nameOf(g, o))} has to find it.</p>
      <div class="numRow"><input id="numHide" type="number" inputmode="numeric" min="0" max="${st.max}" placeholder="0 – ${st.max}" aria-label="Your secret number">
        <button class="btn ghost small" id="numRand" type="button">🎲 Random</button></div>
      <button class="btn big" id="numHideBtn">Hide it</button>
      <p class="numWait" id="numPickWait"></p>
    </div>
    <div class="numPlay hidden" id="numPlay">
      <div class="numCols">
        <div class="numCol mine"><h4>Find their number</h4><div class="numRange" id="numRangeMe"></div><ol class="numList" id="numListMe"></ol></div>
        <div class="numCol theirs"><h4 id="numTheirsH"></h4><div class="numRange" id="numRangeThem"></div><ol class="numList" id="numListThem"></ol></div>
      </div>
      <div class="numGuess" id="numGuessBox">
        <input id="numIn" type="number" inputmode="numeric" min="0" max="${st.max}" aria-label="Your guess">
        <button class="btn" id="numGo">Guess</button>
        <button class="btn ghost small" id="numMid" type="button">Middle</button>
      </div>
    </div>`);
  $('#numStrip').innerHTML = scoreStrip(g, Object.fromEntries(g.sides.map((s) => [s, st.guesses[s].filter((x) => x.hint !== 'skip').length])), { label: `0 to ${st.max} · guesses`, turn: st.turn });
  const picking = st.phase === 'pick';
  $('#numPick').classList.toggle('hidden', !picking);
  $('#numPlay').classList.toggle('hidden', picking);
  if (picking) {
    $('#numHideBtn').disabled = st.mine != null || g.ended || g.pending;
    $('#numHide').disabled = st.mine != null || g.ended;
    $('#numPickWait').textContent = st.mine != null
      ? `Your number is ${st.mine}. ${st.hidden[o] ? '' : `Waiting for ${ctx.nameOf(g, o)} to hide theirs…`}`
      : st.hidden[o] ? `${ctx.nameOf(g, o)} has hidden theirs.` : '';
    status(g.ended ? 'Game over' : st.mine == null ? 'Hide your number' : `Waiting for ${ctx.nameOf(g, o)}…`, st.mine == null && !g.ended);
    ctx.renderPot();
    return;
  }
  // the coin flip, once, when guessing starts
  if (g.numCoin !== g.id) {
    g.numCoin = g.id;
    const c = $('#numCoin');
    c.classList.remove('hidden');
    $('#coinFace').className = 'coin flip';
    $('#coinText').textContent = 'Flipping a coin for who goes first…';
    setTimeout(() => { if (game() === g) { $('#coinText').textContent = st.first === g.you ? 'You go first!' : `${ctx.nameOf(g, o)} goes first`; ctx.sound('card'); } }, 1100);
    setTimeout(() => { if (game() === g) c.classList.add('hidden'); }, 2600);
  }
  const range = (b, list, secret) => {
    const lo = (b.lo / st.max) * 100, hi = ((b.hi + 1) / (st.max + 1)) * 100;
    const marks = list.filter((x) => x.n != null).map((x) => `<i class="${x.hint}" style="left:${(x.n / st.max) * 100}%"></i>`).join('');
    return `<div class="bar"><div class="left" style="left:${lo}%;width:${Math.max(0.6, hi - lo)}%"></div>${marks}${secret != null ? `<i class="secret" style="left:${(secret / st.max) * 100}%"></i>` : ''}</div>
      <div class="ends"><span>0</span><b>${b.lo > b.hi ? '—' : b.lo === b.hi ? b.lo : `${b.lo} – ${b.hi}`}</b><span>${st.max}</span></div>`;
  };
  const line = (x) => `<li class="${x.hint}">${x.n == null ? '<em>out of time</em>' : `<b>${x.n}</b>`}<span>${x.hint === 'higher' ? '⬆ higher' : x.hint === 'lower' ? '⬇ lower' : x.hint === 'right' ? '🎯 found it' : ''}</span></li>`;
  $('#numRangeMe').innerHTML = range(st.bounds[g.you], st.guesses[g.you], st.theirs);
  $('#numListMe').innerHTML = [...st.guesses[g.you]].reverse().map(line).join('') || '<li class="empty">No guesses yet</li>';
  $('#numTheirsH').textContent = `${ctx.nameOf(g, o)} looking for your ${st.mine}`;
  $('#numRangeThem').innerHTML = range(st.bounds[o], st.guesses[o], st.mine);
  $('#numListThem').innerHTML = [...st.guesses[o]].reverse().map(line).join('') || '<li class="empty">No guesses yet</li>';
  const mine = !g.ended && !st.result && st.turn === g.you && !g.pending;
  $('#numGuessBox').classList.toggle('off', !mine);
  for (const el of ['#numIn', '#numGo', '#numMid']) $(el).disabled = !mine;
  if (mine && document.activeElement !== $('#numIn') && matchMedia('(pointer: fine)').matches) $('#numIn').focus();
  // fresh hint for my last guess: a quick pop
  const myLast = st.guesses[g.you].at(-1), n = st.guesses[g.you].length;
  if (g.numSeen != null && n > g.numSeen && myLast && myLast.hint !== 'skip') ctx.bigPop(myLast.hint === 'right' ? '🎯 FOUND IT' : myLast.hint === 'higher' ? '⬆ HIGHER' : '⬇ LOWER', false);
  g.numSeen = n;
  status(g.ended ? 'Game over'
    : st.found === g.you ? `You found it! ${ctx.nameOf(g, o)} gets one last turn to draw level…`
    : st.found ? `${ctx.nameOf(g, o)} found your number. Last chance: find theirs to draw!`
    : mine ? 'Your guess' : `${ctx.nameOf(g, o)} is guessing…`, mine);
  ctx.renderPot();
}
function numGuess() {
  const g = game(), v = Number($('#numIn').value);
  if ($('#numIn').value === '' || !Number.isInteger(v) || v < 0 || v > g.state.max) return ctx.toast(`Type a whole number from 0 to ${g.state.max}`);
  if (send({ action: 'guess', n: v })) $('#numIn').value = '';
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
    ctx.bigPop(done.by === g.you ? `YOU GOT ${done.word.toUpperCase()}` : `IT WAS ${done.word.toUpperCase()}`, done.by && done.by !== g.you);
    ctx.sound(done.by === g.you ? 'capture' : 'move');
  }
  g.wdDone = st.done.length;
  if (st.pattern) {
    $('#wdClue').innerHTML = `Clue: <b>${esc(st.clue)}</b> · ${st.length} letters`;
    $('#wdTiles').innerHTML = [...st.pattern].map((c) => `<span class="${c === '_' ? '' : 'got'}">${c === '_' ? '' : c}</span>`).join('');
  } else if (done) {
    $('#wdClue').innerHTML = `Last word (${esc(done.clue)})`;
    $('#wdTiles').innerHTML = [...done.word].map((c) => `<span class="got">${c}</span>`).join('');
  }
  const e = st.log.at(-1);
  $('#wdNews').innerHTML = !e ? `${st.turn === g.you ? 'You start' : `${esc(ctx.nameOf(g, st.turn))} starts`}. Guess a letter, or solve it.`
    : e.action === 'skip' ? `${esc(who(g, e.side))} ran out of time`
    : e.action === 'letter' ? `${esc(who(g, e.side))} tried <b>${e.letter.toUpperCase()}</b>: ${e.count ? `<span class="ok">${e.count} found, +${e.points}</span>` : '<span class="bad">not in it, −5</span>'}`
    : `${esc(who(g, e.side))} said <b>${esc(e.word.toUpperCase())}</b>: ${e.right ? `<span class="ok">right! +${e.points}</span>` : '<span class="bad">wrong, −15</span>'}`;
  if (e && g.wdPly !== st.ply && e.side !== g.you) ctx.sound(e.count || e.right ? 'capture' : 'card');
  g.wdPly = st.ply;
  const mine = !g.ended && !st.result && st.turn === g.you && !g.pending && !!st.pattern;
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
  status(g.ended ? 'Game over' : st.done[g.you] ? `Waiting for ${ctx.nameOf(g, o)}…` : st.svg ? 'What does the picture say?' : 'Put the pictures together: what word do they make?', can);
  ctx.renderPot();
}

// ============================== the feed beside the table ==============================
export function duelFeed(g) {
  const st = g.state;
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

export const DUEL_RENDER = { rps: renderRps, numduel: renderNum, wordduel: renderWord, picture: renderPic };
export const DUELS = new Set(Object.keys(DUEL_RENDER));

export function initDuels(c) {
  ctx = c;
  const body = $('#duelBody');
  body.addEventListener('click', (e) => {
    const g = game();
    if (!g || g.ended) return;
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.rps) { if (send({ action: 'throw', pick: t.dataset.rps })) { ctx.sound('move'); renderRps(); } return; }
    if (t.dataset.wdk) { send({ action: 'letter', letter: t.dataset.wdk }); return; }
    if (t.id === 'numRand') { $('#numHide').value = Math.floor(Math.random() * (g.state.max + 1)); return; }
    if (t.id === 'numHideBtn') {
      const v = Number($('#numHide').value);
      if ($('#numHide').value === '' || !Number.isInteger(v) || v < 0 || v > g.state.max) return ctx.toast(`Pick a whole number from 0 to ${g.state.max}`);
      send({ action: 'hide', n: v });
      return;
    }
    if (t.id === 'numGo') return numGuess();
    if (t.id === 'numMid') { const b = g.state.bounds[g.you]; $('#numIn').value = Math.floor((b.lo + b.hi) / 2); $('#numIn').focus(); return; }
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
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'numIn') { e.preventDefault(); numGuess(); } if (e.key === 'Enter' && e.target.id === 'numHide') { e.preventDefault(); $('#numHideBtn').click(); } });
  // typing a letter on a keyboard plays it in Word Duel (not while typing in a box)
  addEventListener('keydown', (e) => {
    const g = game();
    if (g?.game !== 'wordduel' || ctx.app.screen !== 'play' || e.target.closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (/^[a-z]$/.test(k)) document.querySelector(`[data-wdk="${k}"]:not(:disabled)`)?.click();
  });
}
