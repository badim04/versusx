import { newGame, applyMove, legalMoves, playOnBoard, squareToIndex, indexToSquare } from '/versusx/games/draft/rules.js';
import { EMOTES, TIME_CONTROLS } from '/versusx/shared/emotes.js';
import * as c4 from '/versusx/games/connect4/rules.js';
import { HOWTO } from '/versusx/howto.js';
import { icon, poster, heroArt } from '/versusx/art.js';
import { initNewGames, NEW_RENDER, newFeed, chessFlat, chessTaken } from '/versusx/newgames.js';
import { initArcade, ARCADE_RENDER, ARCADE, TIMED, arcadeFeed, arcadeDetail, arcadeRows, arcadeSettle, arcadeBusy, arcadeView, slowReplay } from '/versusx/arcade.js';
import { createNet, sure } from '/versusx/net.js';
import { wordKey } from '/versusx/games/wordhunt/hash.js';
import { initDuels, DUEL_RENDER, DUELS, duelFeed } from '/versusx/duels.js';
import { initRacing, renderRacing, racingSnap, racingFeed, racingDetail, preloadRacing } from '/versusx/racing.js';
import { unlock as unlockAudio, sfx, say, setMood, toggle as toggleSound, prefs as soundPrefs } from '/versusx/audio.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
// arrived through an invite link (…/?ref=CODE): keep the code until the server has seen it
try {
  const ref = new URLSearchParams(location.search).get('ref');
  if (ref && /^[A-Z2-9]{7}$/i.test(ref)) { store.set('vx_ref', ref.toUpperCase()); history.replaceState(null, '', location.pathname); }
} catch {}
const other = (side) => (side === 'w' ? 'b' : 'w');
// the other players at the table, in seat order starting after you
function opponents(g) {
  const sides = g.sides || ['w', 'b'];
  const i = sides.indexOf(g.you);
  return [...sides.slice(i + 1), ...sides.slice(0, i)];
}
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const nameOf = (g, side) => g.players[side]?.name || 'Player';
const colorOf = (p) => p && p.toLowerCase();

const GAME_LIST = [
  { id: 'draft', name: 'Draughts', live: true, cat: 'strategy', desc: 'International 10×10 draughts. Capture backwards, kings fly.' },
  { id: 'connect4', name: '4 in a Row', live: true, cat: 'strategy', desc: 'Drop discs, line up four before they do.' },
  { id: 'chess', name: 'Chess', live: true, cat: 'strategy', desc: 'Classic chess with a clock. Bullet to rapid.' },
  { id: 'whot', name: 'Whot', live: true, cat: 'cards', desc: 'The classic card game for 2 to 4. Hold on, pick two, general market.' },
  { id: 'jackpot', name: 'Jackpot', live: true, cat: 'cards', desc: 'Team game for 4 to 8. Collect four, signal your partner, shout Jackpot!' },
  { id: 'blackjack', name: 'Blackjack 21', live: true, cat: 'cards', desc: '1v1 race to 21. Hit, stand, double down, split.' },
  { id: 'wordhunt', name: 'Word Hunt', live: true, cat: 'word', desc: 'Same letters, 80 seconds. Swipe words; longer words score more.' },
  { id: 'ludo', name: 'Ludo', live: true, cat: 'board', desc: 'Roll, race your four tokens home, capture on the way. 2 to 4 players.' },
  { id: 'archery', name: 'Archery', live: true, cat: 'sports', desc: 'Read the wind, steady your aim, hit the gold.' },
  { id: 'pool', name: '8-Ball', live: true, cat: 'sports', desc: 'Pot your group, then the black. Real table physics.' },
  { id: 'hoops', name: 'Basketball', live: true, cat: 'sports', desc: '60-second shootout. Swish for 3, get on fire.' },
  { id: 'blocks', name: 'Block Duel', live: true, cat: 'arcade', desc: 'Same pieces, your own board. Clear lines, build streaks, outscore them before time runs out.' },
  { id: 'knockout', name: 'Knockout', live: true, cat: 'arcade', desc: 'Aim your bears, launch together, knock theirs off the ice before it breaks away.' },
  { id: 'bubbles', name: 'Bubble Shooter', live: true, cat: 'arcade', desc: 'Match three, drop the rest, and send rows crashing down on the other side.' },
  { id: 'sea', name: 'Sea Battle', live: true, cat: 'strategy', desc: 'Hide your fleet, hunt theirs. A hit earns another shot.' },
  { id: 'wordduel', name: 'Word Duel', live: true, cat: 'word', desc: 'Same hidden word, take turns. Right letters score, wrong ones cost. Fewest guesses wins.' },
  { id: 'picture', name: 'Picture Guess', live: true, cat: 'word', desc: 'We drop a picture puzzle. First to type what it says wins the round.' },
  { id: 'crossword', name: 'Crossword', live: true, cat: 'word', desc: 'Same crossword, same moment. First to solve a word takes it. Four levels, easy to expert.' },
  { id: 'pieces', name: 'Word Pieces', live: true, cat: 'word', desc: 'Pick a theme. Six clues, one pile of word pieces. Drag them together faster than the other player.' },
  { id: 'numduel', name: 'Number Duel', live: true, cat: 'quick', desc: 'Hide a number, coin flip, then take turns: higher or lower? First to find it wins.' },
  { id: 'rps', name: 'Rock Paper Scissors', live: true, cat: 'quick', desc: 'Best of 3, 5, 7 or 11. Read your opponent, throw at the same time.' },
  { id: 'racing', name: 'Racing', cat: 'sports', desc: 'Combat racing with missiles, mines and nitro. Being rebuilt: coming soon.' },
  { id: 'tanks', name: 'Tanks', live: true, cat: 'arcade', desc: 'Artillery duel: angle, power, wind, and big booms.' },
  { id: 'fight', name: 'Fighting', cat: 'fighting' },
];
const CATS = [
  { id: 'all', name: 'All games', icon: '🎮' }, { id: 'strategy', name: 'Strategy', icon: '♟️' }, { id: 'cards', name: 'Cards', icon: '🃏' },
  { id: 'word', name: 'Word', icon: '🔤' }, { id: 'board', name: 'Board', icon: '🎲' }, { id: 'sports', name: 'Sports', icon: '🏹' },
  { id: 'quick', name: 'Quick duels', icon: '⚡' }, { id: 'arcade', name: 'Arcade', icon: '🕹️' }, { id: 'fighting', name: 'Fighting', icon: '🥊' },
];
const catName = (id) => CATS.find((c) => c.id === id)?.name || id;

// What each live game's menu shows. formats = ways to play (time control, number of rounds).
const GAME_META = {
  draft: {
    name: 'Draughts', bots: true,
    sub: '10×10 · men capture backwards · kings fly · take the most',
    formats: TIME_CONTROLS.map((t) => ({ id: t.id, label: t.id, sub: t.label })), friendFormat: '5+3',
  },
  whot: {
    name: 'Whot', bots: false,
    sub: 'Card classic · hold on, pick two, general market, Whot 20',
    formats: [
      { id: '2p', label: '1v1', sub: '5 cards', n: 2, opt: '5 cards' }, { id: '2q', label: 'Quick 1v1', sub: '3 cards', n: 2, opt: '3 cards' },
      { id: '3p', label: '3 players', sub: '5 cards', n: 3, opt: '5 cards' }, { id: '4p', label: '4 players', sub: '5 cards', n: 4, opt: '5 cards' },
    ].flatMap((f) => [f, { ...f, id: `${f.id}x`, label: `${f.label} · 5 is plain`, sub: `${f.sub} · 5 is a plain card`, toggled: true }]),
    friendFormat: '2p', optName: 'Cards',
    toggle: { name: 'Card 5', on: 'Pick three', off: 'Plain card', suffix: 'x' }, // house rule, chosen before the game
  },
  jackpot: {
    name: 'Jackpot', bots: false,
    sub: 'Teams of two · collect four alike · secret signal · partner calls Jackpot',
    formats: [{ id: '4p', label: '4 players', sub: '2 teams', n: 4, opt: '2 teams' }, { id: '6p', label: '6 players', sub: '3 teams', n: 6, opt: '3 teams' }, { id: '8p', label: '8 players', sub: '4 teams', n: 8, opt: '4 teams' }],
    optName: 'Teams',
    friendFormat: '4p',
  },
  connect4: {
    name: '4 in a Row', bots: true,
    sub: '7×6 grid · drop discs · four in a line wins',
    formats: [{ id: '1m', label: '1 min', sub: 'Blitz', n: 2, opt: '1 min' }, { id: '3m', label: '3 min', sub: 'Classic', n: 2, opt: '3 min' },
      { id: '3p10', label: '3 players · 10s', sub: 'Bigger board', n: 3, opt: '10s a move' }, { id: '3p', label: '3 players · 20s', sub: 'Bigger board', n: 3, opt: '20s a move' },
      { id: '4p10', label: '4 players · 10s', sub: 'Biggest board', n: 4, opt: '10s a move' }, { id: '4p', label: '4 players · 20s', sub: 'Biggest board', n: 4, opt: '20s a move' }], friendFormat: '1m',
  },
  wordhunt: {
    name: 'Word Hunt', bots: false,
    sub: 'Same 4×4 letters for both · 80 seconds · swipe words',
    formats: [{ id: '60s', label: '1v1 · 60s', sub: '60 seconds', n: 2, opt: '60 seconds' }, { id: '80s', label: '1v1 · 80s', sub: '80 seconds', n: 2, opt: '80 seconds' },
      { id: '3p60', label: '3 players · 60s', sub: '60 seconds', n: 3, opt: '60 seconds' }, { id: '3p', label: '3 players · 80s', sub: '80 seconds', n: 3, opt: '80 seconds' },
      { id: '4p60', label: '4 players · 60s', sub: '60 seconds', n: 4, opt: '60 seconds' }, { id: '4p', label: '4 players · 80s', sub: '80 seconds', n: 4, opt: '80 seconds' }], friendFormat: '80s',
  },
  archery: {
    name: 'Archery', bots: false,
    sub: 'Both shoot each end · wind and a swaying sight · most points wins',
    formats: [{ id: '5a', label: '5 arrows', sub: 'Classic' }, { id: '3a', label: '3 arrows', sub: 'Quick' }], friendFormat: '5a',
  },
  chess: {
    name: 'Chess', bots: true,
    sub: 'Standard rules · castling, en passant, promotion · play with a clock',
    formats: [{ id: '1+0', label: '1+0', sub: 'Bullet' }, ...TIME_CONTROLS.map((t) => ({ id: t.id, label: t.id, sub: t.label }))], friendFormat: '5+3',
  },
  ludo: {
    name: 'Ludo', bots: true,
    sub: 'Roll two dice · race your tokens home · capture to send them back',
    formats: [
      { id: '2p', label: '1v1', sub: '1 yard each', n: 2, opt: '1 yard' }, { id: '2b', label: '1v1 · 2 yards', sub: '8 tokens each', n: 2, opt: '2 yards' },
      { id: '2q', label: 'Quick 1v1', sub: '2 tokens', n: 2, opt: 'Quick' },
      { id: '3p', label: '3 players', sub: '4 tokens', n: 3, opt: '4 tokens' }, { id: '4p', label: '4 players', sub: '4 tokens', n: 4, opt: '4 tokens' },
    ].flatMap((f) => [f, { ...f, id: `${f.id}u`, label: `${f.label} · start not safe`, sub: `${f.sub} · start not safe`, toggled: true }]),
    friendFormat: '2p', optName: 'Board',
    toggle: { name: 'Start squares', on: 'Safe', off: 'Not safe', suffix: 'u' }, // a choice made before the game
  },
  pool: {
    name: '8-Ball', bots: true,
    sub: 'Solids or stripes · pot your group then the 8 · fouls give ball in hand',
    formats: [{ id: '1r', label: '1 rack', sub: 'Winner takes it' }], friendFormat: '1r',
  },
  hoops: {
    name: 'Basketball', bots: true,
    sub: '60 seconds · both shoot at once · swish 3, basket 2, on fire +1',
    formats: [{ id: '60s', label: '60 seconds', sub: 'Shootout' }], friendFormat: '60s',
  },
  tanks: {
    name: 'Tanks', bots: true,
    sub: 'Turn-based artillery · wind changes every turn · special weapons',
    formats: [{ id: '8s', label: '8 shots', sub: 'Classic' }, { id: '5s', label: '5 shots', sub: 'Quick' }], friendFormat: '8s',
  },
  racing: {
    name: 'Racing', bots: true,
    sub: '3 laps · supercars to road trains · missiles, mines, shields, nitro · first past the line wins',
    formats: [{ id: '2p', label: '1v1', sub: '3 laps', n: 2, opt: '3 laps' }, { id: '2q', label: 'Quick 1v1', sub: '2 laps', n: 2, opt: '2 laps' }, { id: '4p', label: '4 players', sub: '3 laps', n: 4, opt: '3 laps' }],
    friendFormat: '2p', optName: 'Laps',
  },
  blocks: {
    name: 'Block Duel', bots: true,
    sub: 'Same pieces for both · clear rows and columns · streaks multiply your points · most points wins',
    formats: [{ id: '120s', label: '2 minutes', sub: 'Classic' }, { id: '60s', label: '1 minute', sub: 'Quick' }], friendFormat: '120s',
  },
  knockout: {
    name: 'Knockout', bots: true,
    sub: 'Aim every bear · both launch at once · the outer ring breaks off each round · last team on the ice wins',
    formats: [{ id: '4', label: '4 bears each', sub: 'Classic' }, { id: '3', label: '3 bears each', sub: 'Quick' }], friendFormat: '4',
  },
  bubbles: {
    name: 'Bubble Shooter', bots: true,
    sub: 'Same bubbles for both · big pops send rows to the other side · don\'t cross the line',
    formats: [{ id: '120s', label: '2 minutes', sub: 'Classic' }, { id: '60s', label: '1 minute', sub: 'Quick' }], friendFormat: '120s',
  },
  sea: {
    name: 'Sea Battle', bots: true,
    sub: 'Hide your ships · take turns to fire · a hit shoots again · sink the whole fleet',
    formats: [{ id: '8', label: '8×8 · 4 ships', sub: 'Quick' }, { id: '10', label: '10×10 · 5 ships', sub: 'Classic' }], friendFormat: '8',
  },
  wordduel: {
    name: 'Word Duel', bots: true,
    sub: 'Same hidden word · guess letters in turn · wrong letters cost points · solve it early for more',
    formats: [{ id: '3w', label: '3 words', sub: 'Quick' }, { id: '5w', label: '5 words', sub: 'Classic' }], friendFormat: '3w',
  },
  picture: {
    name: 'Picture Guess', bots: true,
    sub: 'We drop a picture puzzle · first right answer wins the round · small typos are fine · wrong guesses cost 2',
    formats: [{ id: '5r', label: '5 pictures', sub: 'Classic' }, { id: '3r', label: '3 pictures', sub: 'Quick' }], friendFormat: '5r',
  },
  crossword: {
    name: 'Crossword', bots: true,
    sub: 'Same crossword for both · first to solve a word takes it · 10 points a letter · wrong word −5',
    formats: [{ id: 'easy', label: 'Easy', sub: '3 minutes' }, { id: 'medium', label: 'Medium', sub: '4 minutes' }, { id: 'hard', label: 'Hard', sub: '5 minutes' }, { id: 'expert', label: 'Expert', sub: '6 minutes' }], friendFormat: 'easy',
  },
  pieces: {
    name: 'Word Pieces', bots: true,
    sub: 'Same clues and pieces for both · drag pieces together to build each answer · +10 a piece · first to build a word +10',
    formats: [{ id: 'mix', label: '🎲 Any theme', sub: 'Surprise' }, { id: 'movies', label: '🎬 Movies' }, { id: 'football', label: '⚽ Football' }, { id: 'food', label: '🍕 Food' }, { id: 'music', label: '🎵 Music' }, { id: 'animals', label: '🦁 Animals' }, { id: 'travel', label: '✈️ Travel' }, { id: 'tech', label: '💻 Tech' }], friendFormat: 'mix',
  },
  numduel: {
    name: 'Number Duel', bots: true,
    sub: 'Hide a number · coin flip · take turns guessing theirs · higher or lower',
    formats: [{ id: '100', label: '0 to 100', sub: 'Quick' }, { id: '1000', label: '0 to 1000', sub: 'Longer' }], friendFormat: '100',
  },
  rps: {
    name: 'Rock Paper Scissors', bots: true,
    sub: 'Throw at the same time · rock beats scissors beats paper beats rock · ties thrown again',
    first: 'bo5', formats: [{ id: 'bo3', label: 'Best of 3', sub: 'First to 2' }, { id: 'bo5', label: 'Best of 5', sub: 'First to 3' }, { id: 'bo7', label: 'Best of 7', sub: 'First to 4' }, { id: 'bo11', label: 'Best of 11', sub: 'First to 6' }], friendFormat: 'bo5',
  },
  blackjack: {
    name: 'Blackjack 21', bots: false,
    sub: '1v1 · closest to 21 wins · hit, stand, double, split',
    formats: [{ id: '3r', label: '3 rounds', sub: 'Quick 1v1', n: 2, opt: '3 rounds' }, { id: '5r', label: '5 rounds', sub: 'Classic 1v1', n: 2, opt: '5 rounds' },
      { id: '3p3', label: '3 players · 3 rounds', sub: '3 rounds', n: 3, opt: '3 rounds' }, { id: '3p', label: '3 players · 5 rounds', sub: '5 rounds', n: 3, opt: '5 rounds' },
      { id: '4p3', label: '4 players · 3 rounds', sub: '3 rounds', n: 4, opt: '3 rounds' }, { id: '4p', label: '4 players · 5 rounds', sub: '5 rounds', n: 4, opt: '5 rounds' }], friendFormat: '3r', optName: 'Rounds',
  },
};
const meta = (id) => GAME_META[id] || GAME_META.draft;

// ---------- money display ----------
// Bets are in the token. Dollars are shown alongside; local currency only in the wallet.
const ZERO_DECIMALS = new Set(['NGN', 'KES']);
const TZ_CURRENCY = {
  'Africa/Lagos': 'NGN', 'Africa/Accra': 'GHS', 'Africa/Nairobi': 'KES', 'Africa/Johannesburg': 'ZAR', 'Europe/London': 'GBP',
};
function detectCurrency() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  return TZ_CURRENCY[tz] || (tz.startsWith('Europe/') ? 'EUR' : tz.startsWith('Africa/') ? 'NGN' : 'USD');
}
const currency = () => app.wallet?.currency || detectCurrency();
const rate = () => app.wallet?.rates?.[currency()] || 1;
function money(amount, cur = currency()) {
  const zero = ZERO_DECIMALS.has(cur);
  const small = !zero && amount > 0 && amount < 0.01;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol',
      ...(small ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: zero ? 0 : 2, maximumFractionDigits: zero ? 0 : 2 }),
    }).format(amount);
  } catch {
    return `${cur} ${amount.toFixed(zero ? 0 : 2)}`;
  }
}
// token price can be a tiny fraction: keep 3 significant digits
const unitPrice = (v) => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency(), currencyDisplay: 'narrowSymbol', maximumSignificantDigits: 3 }).format(v);
  } catch {
    return String(v);
  }
};
const DEC = () => app.wallet?.token?.decimals ?? 6;
const SYM = () => app.wallet?.token?.symbol || 'CBM';
const tokens = (units) => units / 10 ** DEC();
// 1250 -> "1,250", 2500000 -> "2.5M"
const vxNum = (whole) => (whole >= 1e6
  ? `${(whole / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 })}M`
  : whole.toLocaleString(undefined, { maximumFractionDigits: 2 }));
const vx = (units) => `${vxNum(tokens(units))} ${SYM()}`;
const vxWhole = (whole) => `${vxNum(whole)} ${SYM()}`;
const usdOf = (units) => (app.wallet?.priceUsd ? tokens(units) * app.wallet.priceUsd : null);
const usdHint = (units) => (usdOf(units) != null ? `≈ ${money(usdOf(units), 'USD')}` : '');
const usdHintWhole = (whole) => usdHint(whole * 10 ** DEC());
const vxFull = (units) => vx(units) + (usdOf(units) != null ? ` (${usdHint(units)})` : '');
const rakePct = () => (app.wallet?.rakeBps ?? 1000) / 100;

const REASONS = {
  'no-moves': 'No moves left', resign: 'Resigned', timeout: 'Time ran out', abandoned: 'Left the match',
  repetition: 'Same position three times', '25-move-rule': '25 king moves without a capture',
  '16-move-rule': 'Endgame move limit', '5-move-rule': 'Endgame move limit', aborted: 'No first move was made',
  points: 'Most points wins', 'crossword-full': 'Crossword finished: most points wins', 'pieces-done': 'Every word built: most points wins',
  checkup: 'Check up! Last card played', 'market-finished': 'Market finished: lowest card count wins',
  jackpot: 'Jackpot!', 'most-points': 'Time up: most points wins',
  found: 'Found the number', 'both-found': 'Both found it in the same number of turns', turns: 'Turn limit reached',
  four: 'Four in a row', full: 'The board is full',
  checkmate: 'Checkmate', stalemate: 'Stalemate: no legal move', 'fifty-move': '50 moves without a capture or pawn move',
  insufficient: 'Not enough pieces left to checkmate', 'all-home': 'All tokens home', eight: 'Potted the 8 ball',
  'early-eight': 'The 8 went in too early', 'scratch-on-eight': 'Scratched on the 8', 'wrong-pocket': 'The 8 went in the wrong pocket', 'foul-on-eight': 'Foul while potting the 8', knockout: 'Knocked out', health: 'Most health left',
  overflow: 'The bubbles crossed the line', standing: 'Most bears left on the ice', 'last-in': 'Everyone fell: the last bear to go in wins it', fleet: 'The whole fleet is sunk',
  finished: 'First across the line', time: 'Time limit: furthest ahead wins',
};

const app = {
  user: null, ratings: {}, ws: null, game: null, searching: null, friendTc: '5+3',
  wallet: null, config: {}, stake: null, menuGame: 'draft', lobby: [], myOffer: null, offerTc: null,
  pendingJoin: new URLSearchParams(location.search).get('join'),
  social: null, notes: [], unread: 0, ftab: 'following', found: [], inviting: null,
};

// ---------- sound (tiny synthesized clicks, no files) ----------
// game sounds and music live in audio.js
const sound = (kind, k) => sfx(kind, k);
addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });

// Signed in and nothing touched for 30 minutes (and not in a live game): sign out, like a bank app.
// The time is kept in storage so it counts across tabs and while the phone sleeps.
const IDLE_MS = 30 * 60_000;
const touched = () => store.set('vx_seen', String(Date.now()));
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, touched, { capture: true, passive: true });
if (!store.get('vx_seen')) touched(); // a reopened app keeps the old time, so a long absence still signs out
function idleCheck() {
  const last = Number(store.get('vx_seen')) || Date.now();
  const live = app.game && !app.game.ended && app.game.mode === 'online' && !app.game.practice;
  if (!app.wallet?.signedIn || live || Date.now() - last < IDLE_MS) return;
  send({ type: 'signOut', token: store.get('vx_token') });
  store.set('vx_token', '');
  send({ type: 'hello' });
  touched();
  openModal('idle', `<h2>Signed out</h2><p class="muted">You were away for 30 minutes, so we signed you out to keep your balance safe.</p>
    <button class="btn" data-act="signIn">Sign in again</button><button class="btn ghost" data-act="close">Not now</button>`);
}
setInterval(idleCheck, 30_000);
addEventListener('visibilitychange', () => { if (!document.hidden) idleCheck(); });
addEventListener('keydown', unlockAudio, { capture: true, passive: true });

// A big call-out over the game ("Pick two!", "Check!", "Last card!"): a neon banner, a sound and a voice.
const calloutQueue = [];
function callout(text, spoken = text) {
  // fast play: never fall behind. Each call-out shows for at least 0.7s; if more arrive meanwhile, only the
  // newest waits (older ones are already out of date), so the call-outs keep up with the game
  if (callout.busy) { calloutQueue.length = 0; calloutQueue.push([text, spoken]); return; }
  callout.busy = true;
  setTimeout(() => { callout.busy = false; const n = calloutQueue.shift(); if (n) callout(...n); }, 700);
  const el = $('#callout');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden', 'go');
  void el.offsetWidth;
  el.classList.add('go');
  clearTimeout(callout.t);
  callout.t = setTimeout(() => el.classList.add('hidden'), 1900);
  sfx('callout');
  say(spoken);
}

// big game-show words for great moments: NICE!, SWISH!, BULLSEYE!, DIRECT HIT!
function bigPop(text, bad = false) {
  const el = $('#bigPop');
  el.textContent = text;
  el.className = `bigPop ${bad ? 'bad' : ''}`;
  el.style.fontSize = text.length > 8 ? `min(64px, ${Math.round(112 / text.length * 10) / 10}vw)` : ''; // long words shrink to fit the phone
  void el.offsetWidth;
  el.classList.add('go');
  clearTimeout(bigPop.t);
  bigPop.t = setTimeout(() => el.classList.add('hidden'), 1300);
}

function openSoundSettings() {
  const row = (k, label, sub) => `<button class="soundRow ${soundPrefs[k] ? 'on' : ''}" data-sound="${k}"><span><b>${label}</b><small>${sub}</small></span><i>${soundPrefs[k] ? 'On' : 'Off'}</i></button>`;
  openModal('sound', `<h2>Sound and voice</h2>
    ${row('music', '🎵 Music', 'Background music in menus and games')}
    ${row('sfx', '🔔 Game sounds', 'Moves, cards, captures, wins')}
    ${row('voice', '🗣️ Call-outs', 'A voice calls big moments: “Pick two!”, “Last card!”, “Check!”')}
    <h4 class="setHead">Voice chat in every game</h4>
    ${row('autoSpeaker', '🔊 Speaker always on', 'Hear the other players as soon as a game starts')}
    ${row('autoMic', '🎤 Mic always on', 'Others can hear you as soon as a game starts (your browser asks once)')}
    <button class="btn ghost" data-act="close">Done</button>`);
}

// ---------- confetti (win) ----------
function confetti(power = 1) {
  const cv = $('#fx'), x = cv.getContext('2d');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cv.width = innerWidth * devicePixelRatio;
  cv.height = innerHeight * devicePixelRatio;
  x.scale(devicePixelRatio, devicePixelRatio);
  const colors = ['#c8ff3d', '#1475e1', '#f2b705', '#ff5c7a', '#ffffff', '#00e701', '#a78bfa'];
  const bits = Array.from({ length: Math.round(160 * power) }, (_, i) => ({
    x: innerWidth * (i % 2 ? 0.15 : 0.85), y: innerHeight * 0.75,
    vx: (Math.random() - 0.5) * 9 + (i % 2 ? 4 : -4), vy: -(9 + Math.random() * 9),
    r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
    c: colors[i % colors.length], shape: i % 3,
  }));
  const start = performance.now();
  cancelAnimationFrame(confetti.raf);
  const frame = (now) => {
    x.clearRect(0, 0, innerWidth, innerHeight);
    const age = (now - start) / 1000;
    for (const b of bits) {
      b.vy += 0.32; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.rot += b.vr;
      x.save();
      x.globalAlpha = Math.max(0, 1 - Math.max(0, age - 2.2) / 1.2);
      x.translate(b.x, b.y); x.rotate(b.rot); x.fillStyle = b.c;
      if (b.shape === 0) x.fillRect(-b.r, -b.r / 2, b.r * 2, b.r);
      else if (b.shape === 1) { x.beginPath(); x.arc(0, 0, b.r / 1.4, 0, 7); x.fill(); }
      else { x.beginPath(); x.moveTo(0, -b.r); x.lineTo(b.r, b.r); x.lineTo(-b.r, b.r); x.fill(); }
      x.restore();
    }
    if (age < 3.4) confetti.raf = requestAnimationFrame(frame);
    else x.clearRect(0, 0, innerWidth, innerHeight);
  };
  confetti.raf = requestAnimationFrame(frame);
}

// ---------- connection ----------
const liveGame = () => (app.game?.mode === 'online' && !app.game.ended ? app.game : null);
// a move made after the clock or timer already played for you is out of date: the server compares this number
const outgoing = (msg) => (msg.type === 'move' && app.game?.id === msg.matchId && app.game.auto != null ? { ...msg, auto: app.game.auto } : msg);
const net = createNet({
  // the game server: this page's own address, or the one set in config.js (pages hosted on Vercel)
  url: () => `${(window.VX_SERVER || `${location.protocol}//${location.host}`).replace(/^http/, 'ws')}/ws`,
  hello: () => ({ type: 'hello', token: store.get('vx_token'), ref: store.get('vx_ref') || undefined, match: liveGame()?.id }),
  onMessage: (msg) => onMessage(msg),
  onSocket: (ws) => { app.ws = ws; },
  onState: showNet,
  busy: () => !!liveGame() || !!app.searching,
  plain: (msg) => msg.type === 'move' && app.game?.game === 'racing', // steering: only the newest counts
});
const connect = () => net.connect();
const send = (msg) => net.send(outgoing(msg));
// one small pill at the top, only when something is wrong; the game stays usable under it
let netWas = 'ok', netBack;
function showNet({ state, waiting }) {
  const el = $('#net'), bar = $('#barTop').getBoundingClientRect();
  el.style.top = bar.height && bar.bottom < innerHeight / 3 ? `${Math.round(bar.bottom + 8)}px` : ''; // in a game: under the other player's name and clock, not over them
  clearTimeout(netBack);
  if (state === 'ok') {
    if (netWas === 'down' && app.user) { el.className = 'net good'; el.textContent = 'Back online'; netBack = setTimeout(() => { el.className = 'net good hidden'; }, 1400); } else el.classList.add('hidden');
  } else {
    el.className = `net ${state === 'slow' ? 'slow' : ''}`;
    el.textContent = state === 'slow' ? (waiting ? 'Weak signal: sending your move…' : 'Weak signal…') : !app.user ? 'Connecting…' : waiting ? 'Reconnecting… your move is saved' : 'Reconnecting…';
  }
  netWas = state;
}
// Never stuck: if the table is waiting for an answer that has already come and gone, ask the server how things stand.
let stuck = null;
setInterval(() => {
  const g = liveGame();
  if (!g?.pending || !net.up || net.waiting(g.id) || (g.lq && (g.lq.busy || g.lq.list.length))) { stuck = null; return; }
  if (stuck?.p !== g.pending) { stuck = { p: g.pending, at: performance.now() }; return; }
  if (performance.now() - stuck.at > 3500) { stuck = null; send({ type: 'sync', matchId: g.id }); }
}, 700);
// Show your own move now; the server has the last word. If it says no, everything goes back as it was.
function ahead(g, next, info = {}) {
  const was = { state: g.state, clock: g.clock, clockAt: g.clockAt, moves: g.moveList?.length };
  g.pending = { ...info, ahead: true, undo() { g.state = this.base || was.state; g.clock = was.clock; g.clockAt = was.clockAt; if (g.moveList && was.moves != null) g.moveList.length = was.moves; } };
  g.state = next;
  if (g.clock && !g.clock.decision && !g.clock.realtime && next.turn && next.turn !== g.you) { // your clock stops as you move, theirs starts
    const now = performance.now(), c = { ...g.clock }, inc = Number(String(g.tc).split('+')[1]) * 1000 || 0;
    if (c.running && c.turn === g.you) c[g.you] = c[g.you] - (now - g.clockAt) + inc;
    c.turn = next.turn; g.clock = c; g.clockAt = now;
  }
  return g.pending;
}

function onMessage(msg) {
  switch (msg.type) {
    case 'welcome':
      if (msg.token) store.set('vx_token', msg.token);
      app.user = msg.user;
      app.ratings = msg.ratings;
      app.config = msg.config || {};
      app.played = msg.played || [];
      renderMe();
      if (app.screen === 'home') renderHome();
      send({ type: 'tourneys' });
      // the server lost our match (restart): it was cancelled and any stakes refunded
      // (finished 'live': it ended while we were away, and its ending is on the way; 'saved': it ended a while ago)
      if (liveGame() && msg.activeMatch !== app.game.id && msg.finished !== 'live') {
        app.game.ended = true;
        render();
        if (msg.finished === 'saved') { toast('That game finished while you were away. The result is in your history.'); send({ type: 'profile' }); }
        else toast(app.game.stake ? 'Match cancelled by a server restart. Your stake was refunded.' : 'Match cancelled by a server restart.');
        if (app.screen === 'play') show('gameMenu');
      }
      // after a reconnect the server tells us what is still running; we never re-place a bet ourselves
      if (msg.searching) resumeSearch(msg.searching);
      else if (app.searching) {
        const staked = app.searching.stake;
        stopSearch();
        toast(staked ? `Your search ended while you were offline. Your ${SYM()} is in your balance.` : 'Your search ended while you were offline.');
      }
      app.myOffer = msg.offer || null;
      send({ type: 'social' });
      if (app.pendingGoogle) {
        const g = app.pendingGoogle;
        app.pendingGoogle = null;
        app.linking = g.link;
        send({ type: 'google', credential: g.credential, link: g.link });
      }
      if (app.screen === 'gameMenu') send({ type: 'lobby', game: app.menuGame });
      renderOffers();
      if (app.pendingJoin) {
        send({ type: 'join', code: app.pendingJoin });
        app.pendingJoin = null;
        history.replaceState(null, '', '/');
      }
      break;
    case 'referrals':
      app.refCode = msg.code;
      if (app.wantRefPage || app.modal === 'referral') { app.wantRefPage = false; renderReferrals(msg); }
      break;
    case 'history': renderHistory(msg); break;
    case 'played': app.played = msg.played; if (app.screen === 'home') renderHome(); break;
    case 'gameStats': app.gameStats = msg; if (app.screen === 'gameMenu') renderRivals(); break;
    case 'tourneys': app.tourneys = msg; if (app.screen === 'tourneys') renderTourneys(); if (app.screen === 'home') renderHome(); break;
    case 'tourneyOut': toast(`You're out of the ${gameName(msg.game)} tournament (${msg.round.toLowerCase()}). Well played!`); break;
    case 'tourneyDone': tourneyDone(msg); break;
    case 'toast': toast(msg.text); break;
    case 'agents': app.agents = msg.agents; if (app.modal === 'wallet') renderWallet(); break;
    case 'p2pOrders': app.p2pOrders = msg.orders; if (app.modal === 'wallet') renderWallet(); break;
    case 'agentSaved': toast('Agent settings saved'); send({ type: 'agents' }); break;
    case 'p2p': onP2p(msg.order); break;
    case 'replay': openReplay(msg); break;
    case 'profile':
      app.user = msg.user;
      app.ratings = msg.ratings;
      app.profileMsg = msg;
      renderMe();
      if (msg.saved === 'avatar') { toast('Picture saved'); app.modal = 'profile'; }
      if (app.modal === 'profile') renderProfile(msg);
      break;
    case 'queued': break;
    case 'unqueued': stopSearch(); break;
    case 'challengeCreated':
      if (msg.invited) {
        app.inviting = null;
        closeModal();
        toast(`Invite sent to ${msg.invited}. The game starts when they accept.`);
      } else showChallenge(msg);
      break;
    case 'social':
      app.social = msg;
      if (app.modal === 'friends') renderFriends();
      if (app.modal === 'result') renderResult();
      if (app.modal === 'leaderboard' && app.lbMsg) renderLeaderboard(app.lbMsg);
      break;
    case 'players':
      app.found = msg.rows;
      if (app.modal === 'friends' && app.ftab === 'find') renderFound();
      break;
    case 'notify': onNotify(msg); break;
    case 'challengeStatus': challengeStatus(msg); break;
    case 'lobby':
      if (msg.game === app.menuGame) {
        app.lobby = msg.offers;
        app.myOffer = msg.offers.find((o) => o.mine || o.joined) || null;
        renderOffers();
      }
      break;
    case 'offerPosted':
      app.myOffer = msg.offer;
      renderOffers();
      toast('Challenge posted. Waiting for someone to accept.');
      break;
    case 'offerCancelled':
      app.myOffer = null;
      renderOffers();
      toast('Challenge cancelled and refunded.');
      break;
    case 'offerClosed':
      app.myOffer = null;
      renderOffers();
      toast(msg.reason);
      break;
    case 'rematchWaiting': {
      const b = document.querySelector('[data-act=rematch]');
      if (b) { b.textContent = `Waiting for the others (${msg.have}/${msg.need})…`; b.disabled = true; }
      break;
    }
    case 'rematchFailed':
    case 'rematchDeclined':
      if (app.game?.id === msg.id) {
        app.game.rematchOffered = false;
        toast(msg.type === 'rematchFailed' ? msg.error : `${msg.from || 'Your opponent'} left: no rematch this time`);
        if (app.modal === 'result') renderResult();
      }
      break;
    case 'match': onMatch(msg); break;
    case 'update': onUpdate(msg); break;
    case 'snap': racingSnap(msg); break;
    case 'presence':
      if (app.game?.id === msg.id) { app.game.online = msg.online; if (msg.clock && !app.game.ended) { app.game.clock = msg.clock; app.game.clockAt = performance.now(); } renderBars(); }
      break;
    case 'emote':
      if (app.game?.id === msg.id) showEmote(msg.side, msg.emote);
      break;
    case 'chat':
      if (app.game?.id === msg.id) onChat(msg);
      break;
    case 'voice':
      if (app.game?.id === msg.id) {
        const before = app.game.voice;
        app.game.voice = msg.voice;
        voiceNotice(app.game, before);
        syncVoice();
        renderBars();
      }
      break;
    case 'rtc':
      if (app.game?.id === msg.id) onRtc(msg);
      break;
    case 'reported':
      toast('Thanks. A person will look at it.');
      break;
    case 'waiting':
      app.waiting = msg.rows;
      renderWaiting();
      break;
    case 'end': onEnd(msg); break;
    case 'rematchOffer':
      if (app.game?.id === msg.id) {
        app.game.rematchOffered = true;
        toast(`${msg.from || 'Your opponent'} wants a rematch${msg.amount ? ` for ${vx(msg.amount)}` : ''}`);
        if (app.modal === 'result') renderResult();
      }
      break;
    case 'leaderboard':
      if (msg.inline) renderMiniBoard(msg);
      else { app.lbMsg = msg; renderLeaderboard(msg); }
      break;
    case 'stats':
      app.stats = msg;
      if (app.screen === 'home') renderHome();
      if (app.screen === 'games') renderGames();
      if (app.screen === 'gameMenu') renderStage();
      break;
    case 'wallet':
      app.wallet = msg;
      if (msg.signedIn && !app.idleChecked) { app.idleChecked = true; idleCheck(); } // back after a long time away
      if (msg.signedIn && !app.refCode) send({ type: 'referrals' }); // so shared links carry your invite code
      if (!msg.signedIn) app.stake = null; // a guest can't have a bet picked
      if (!msg.currency) send({ type: 'setCurrency', currency: detectCurrency() });
      if (app.stake && (!msg.presets.includes(app.stake) || (msg.maxStake != null && app.stake > msg.maxStake))) app.stake = null;
      renderMe();
      renderMenu();
      if (app.modal === 'wallet') renderWallet();
      break;
    case 'session':
      // signed in: this device now uses the account's session
      store.set('vx_token', msg.token);
      send({ type: 'hello', token: msg.token });
      toast('Signed in');
      app.linking = false;
      closeModal();
      if (app.afterSignIn) { const next = app.afterSignIn; app.afterSignIn = null; next(); }
      break;
    case 'walletNonce': walletSign(msg.message); break;
    case 'linked':
      toast('Added. You can now sign in that way too.');
      app.linking = false;
      app.modal = 'profile';
      send({ type: 'profile' });
      break;
    case 'passwordChanged': toast('Password changed'); closeModal(); break;
    case 'converted':
      wform.convAmt = '';
      toast(`Converted: you got ${msg.to === 'USDC' ? usdcFmt(msg.toAmount) : vx(msg.toAmount)}`);
      break;
    case 'withdrawRequested':
      wform.wAmt = '';
      toast(msg.status === 'review' ? 'Cash-out requested. A person will check it, usually within 24 hours.' : 'Cash-out approved. It will be sent shortly.');
      break;
    case 'deposit':
      toast(`Deposit received: ${msg.asset === 'USDC' ? usdcFmt(msg.amount) : vx(msg.amount)}`);
      sound('end');
      break;
    case 'error':
      if (['login', 'register', 'walletLogin', 'walletNonce', 'google', 'changePassword'].includes(msg.ref) && $('#authErr')) { authError(msg.error); break; }
      toast(msg.error);
      // a move the server turned down: stop waiting for it, so the player can try again straight away
      if (msg.ref === 'move' && app.game?.pending) { const p = app.game.pending; app.game.pending = null; p.undo?.(); render(); }
      if (msg.ref === 'queue' && !msg.error.startsWith('You are already')) stopSearch();
      if (msg.code === 'signin') openSignIn();
      if (msg.code === 'funds') openWallet();
      break;
  }
}

// ---------- screens ----------
// where each page was scrolled to, so going back lands you on the same spot
const scrolls = {};
try { history.scrollRestoration = 'manual'; } catch {}
function show(id, { back = false } = {}) {
  if (app.screen && app.screen !== 'play' && app.screen !== id) scrolls[app.screen] = window.scrollY;
  if (id !== 'page' && PAGES.has(app.modal)) { app.modal = null; app.page = null; } // left a full page
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  app.screen = id;
  document.body.classList.toggle('playing', id === 'play');
  setMood(id === 'play' ? (app.game?.game === 'racing' ? 'race' : 'game') : 'lobby');
  if (id !== 'play') document.body.classList.remove('won', 'lost');
  if (id === 'home') renderHome();
  else if (id === 'games') renderGames();
  else if (id === 'tourneys') { renderTourneys(); send({ type: 'tourneys' }); }
  renderSide();
  const live = app.game && app.game.mode === 'online' && !app.game.ended;
  $('#resume').classList.toggle('hidden', !(id === 'home' && live));
  $('#resumeFloat').classList.toggle('hidden', !live || id === 'play' || id === 'home');
  // the phone's Back button moves around the app instead of leaving it
  if (history.state?.screen !== id) history.pushState({ screen: id }, '');
  const y = back ? scrolls[id] || 0 : 0;
  window.scrollTo(0, y);
  if (y) requestAnimationFrame(() => { if (app.screen === id) window.scrollTo(0, y); }); // once more when the page has its full height
}

function renderMe() {
  if (!app.user) return;
  $('#meName').textContent = app.user.name;
  $('#meAvatar').innerHTML = avatarHtml(app.user, 32);
  $('#meAvatar').classList.add('hasAv');
  const best = Object.entries(app.ratings || {}).sort((a, b) => b[1].games - a[1].games)[0];
  $('#meRating').textContent = best && best[1].games ? `${meta(best[0]).name} ${best[1].rating}${best[1].provisional ? '?' : ''}` : 'New player';
  const w = app.wallet, signed = !!w?.signedIn;
  $('#guestBtns').classList.toggle('hidden', !w || signed);
  $('#walletChip').classList.toggle('hidden', !signed);
  if (signed) $('#wcBal').textContent = vx(w.balance);
  if (app.screen === 'home') renderHero();
}

// ---------- home ----------
const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const WALLET_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#14F195" d="M5 16.5h14l-3 3H2z"/><path fill="#9945FF" d="M5 4.5h14l-3 3H2z"/><path fill="#5DA0F5" d="M2 10.5h14l3 3H5z"/></svg>';
const MAIL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M3 7l9 6 9-6" fill="none" stroke="#fff" stroke-width="2"/></svg>';

function renderHero() {
  const st = app.stats, w = app.wallet;
  const playing = st ? Object.values(st.games).reduce((a, g) => a + g.playing, 0) : 0;
  const stats = st ? `<div class="heroStats"><div><b><span class="liveDot"></span> ${st.online}</b><small>online now</small></div>
    <div><b>${playing}</b><small>playing</small></div><div><b>${Object.values(st.games).reduce((a, g) => a + g.offers, 0)}</b><small>open challenges</small></div></div>` : '';
  if (w?.signedIn) {
    $('#hero').innerHTML = `<div class="welcome"><h1>Welcome back, <span>${esc(app.user?.name || '')}</span></h1>
      <p>Your balance</p><div class="bal">${esc(vx(w.balance))} <small class="muted">${esc(usdHint(w.balance))}</small></div>
      <div class="row"><button class="btn" data-nav="wallet">Deposit</button><button class="btn ghost" data-nav="invite">🎁 Invite &amp; earn</button></div>${stats}</div>${heroArt()}`;
  } else {
    $('#hero').innerHTML = `<div><h1>Play anyone.<br><span>Prove you're the best.</span></h1>
      <p>The challenge platform for head-to-head games against real people. Play ranked for free, or stake a match on your skill. Win tournaments.</p>
      <div class="heroCta"><button class="btn" data-act="registerTab">Register</button>
        <div class="orWith">or continue with</div>
        <div class="social"><button data-act="googleQuick" aria-label="Continue with Google">${GOOGLE_G}<span>Google</span></button>
          <button data-act="walletLogin" aria-label="Continue with a Solana wallet">${WALLET_ICON}<span>Wallet</span></button>
          <button data-act="registerTab" aria-label="Continue with email">${MAIL_ICON}<span>Email</span></button></div></div>${stats}</div>${heroArt()}`;
  }
}

// the cover picture for a game (rendered in 3D, see covers3d.js); games without one keep the drawn poster
const COVERS = new Set(['draft', 'connect4', 'chess', 'whot', 'jackpot', 'blackjack', 'wordhunt', 'ludo', 'archery', 'pool', 'hoops', 'racing', 'tanks', 'wordduel', 'picture', 'numduel', 'rps', 'blocks', 'bubbles', 'knockout', 'sea', 'crossword', 'pieces']);
const cover = (id, eager = false) => (COVERS.has(id) ? `<img class="cover" src="/versusx/covers/${id}.jpg" alt="" ${eager ? '' : 'loading="lazy"'} decoding="async">` : poster(id));

function tileHtml(g, { isNew = NEW_GAMES.includes(g.id) } = {}) {
  const n = app.stats?.games?.[g.id];
  const busy = n ? n.playing + n.offers : 0;
  return `<button class="tile ${g.live ? '' : 'soon'}" data-game="${g.id}" aria-label="${esc(g.name)}">
    <span class="tp">${cover(g.id)}${g.live && busy >= 3 ? '<span class="hot">HOT</span>' : g.live && isNew ? '<span class="hot new">NEW</span>' : ''}${g.live ? '' : '<span class="soonTag">Coming soon</span>'}</span>
    <b class="tName">${esc(g.name)}</b>
    <small>${g.live ? `<span class="gdot"></span><b>${n ? n.playing : 0}</b> playing${n?.offers ? ` · ${n.offers} challenges` : ''}` : 'Coming soon'}</small></button>`;
}

const TOURNEY_NEED_DEFAULT = 64; // the server says the real number (players online before tournaments open)

// Home: the welcome, four things to do now, what's popular, what's new, and the game types.
// Kept short on purpose: every game lives on the Games page.
const NEW_GAMES = ['pieces', 'crossword', 'knockout', 'blocks', 'sea'];
function quickActionsHtml() {
  const st = app.stats, offers = st ? Object.values(st.games).reduce((a, g) => a + g.offers, 0) : 0;
  const online = app.tourneys?.online ?? st?.online ?? 0, need = app.tourneys?.need || TOURNEY_NEED_DEFAULT, open = app.tourneys ? app.tourneys.open : online >= need;
  const card = (cls, attr, icon, title, line) => `<button class="qa ${cls}" ${attr}><span class="qaIcon">${icon}</span><span class="qaText"><b>${title}</b><small>${line}</small></span><span class="qaGo">›</span></button>`;
  return `<div class="qaRow">
    ${card('q1', 'data-act="quickPlay"', '⚡', 'Quick play', 'A game in seconds')}
    ${card('q2', 'data-act="featChallenge"', '🎯', 'Challenges', offers ? `<b class="live">${offers} open</b> to take` : 'Post one for any amount')}
    ${card('q3', 'data-nav="tourneys"', '🏆', 'Tournaments', open ? '<b class="live">Open now</b>' : `Practice anytime · real at ${need} online`)}
    ${card('q4', 'data-nav="rankings"', '📈', 'Rankings', 'See who is on top')}
  </div>`;
}
function renderHome() {
  renderHero();
  const live = GAME_LIST.filter((g) => g.live);
  const byPlay = [...live].sort((a, b) => (app.stats?.games?.[b.id]?.playing || 0) - (app.stats?.games?.[a.id]?.playing || 0));
  const fresh = NEW_GAMES.map((id) => live.find((g) => g.id === id)).filter(Boolean);
  const cats = CATS.filter((c) => c.id !== 'all' && GAME_LIST.some((g) => g.cat === c.id && g.live));
  // yours first: what you played last, and what you play most
  const played = (app.played || []).map((p) => ({ ...p, g: live.find((x) => x.id === p.game) })).filter((p) => p.g);
  const most = [...played].sort((a, b) => b.n - a.n || b.last - a.last);
  const mini = (p, line) => `<button class="mini" data-game="${p.g.id}" aria-label="${esc(p.g.name)}">${cover(p.g.id)}<span><b>${esc(p.g.name)}</b><small>${line}</small></span></button>`;
  const row = (key, title, list, line) => `<div class="rowHead"><h3>${title}</h3></div><div class="minis" data-railkey="${key}">${list.slice(0, 8).map((p) => mini(p, line(p))).join('')}</div>`;
  const yours = !played.length ? '' : `${row('recent', '🕘 Recently played', played, (p) => agoShort(p.last))}${most.length > 1 ? row('most', '⭐ Your most played', most, (p) => many(p.n, 'game', 'games')) : ''}`;
  setHome(`
    ${yours}
    ${quickActionsHtml()}
    <div class="rowHead"><h3>🔥 Popular now</h3><button class="more" data-nav="games">All ${live.length} games ›</button></div>
    <div class="rail"><button class="railBtn prev" data-rail="-1" aria-label="Back">‹</button>
      <div class="tiles" id="popRail" data-railkey="pop">${byPlay.slice(0, 10).map(tileHtml).join('')}</div>
      <button class="railBtn next" data-rail="1" aria-label="More">›</button></div>
    <div class="rowHead"><h3>✨ New games</h3></div>
    <div class="tiles grid newRail">${fresh.map((g) => tileHtml(g, { isNew: true })).join('')}</div>
    <div class="rowHead"><h3>Browse by type</h3></div>
    <div class="catChips">${cats.map((c) => `<button data-cat="${c.id}"><span>${c.icon}</span>${esc(c.name)}<small>${GAME_LIST.filter((g) => g.cat === c.id && g.live).length}</small></button>`).join('')}</div>`);
}
// the numbers on the page change all the time: redraw only when something did, and keep every row where it was slid to
function setHome(html) {
  const el = $('#homeBody');
  if (el._h === html) return;
  el._h = html;
  const at = Object.fromEntries([...el.querySelectorAll('[data-railkey]')].map((r) => [r.dataset.railkey, r.scrollLeft]));
  el.innerHTML = html;
  for (const r of el.querySelectorAll('[data-railkey]')) if (at[r.dataset.railkey]) r.scrollTo({ left: at[r.dataset.railkey], behavior: 'instant' });
}
function agoShort(t) {
  const m = Math.floor((Date.now() - t) / 60_000);
  return m < 2 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : m < 2880 ? 'Yesterday' : m < 43_200 ? `${Math.floor(m / 1440)} days ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

// a game's page: your record in it, and against each person (or the computer) you've met there
function renderRivals() {
  const s = app.gameStats, el = $('#rivals');
  const n = s ? s.me.win + s.me.loss + s.me.draw : 0;
  el.classList.toggle('hidden', !n || s.game !== app.menuGame);
  if (!n) return;
  el.innerHTML = `<div class="rowHead"><h3>You at ${esc(meta(s.game).name)}</h3><b class="rvAll">${s.me.win}W ${s.me.loss}L${s.me.draw ? ` ${s.me.draw}D` : ''}</b></div>
    ${s.rivals.map((r) => { const t = r.win + r.loss + r.draw; people.set(r.id, { ...people.get(r.id), ...r }); return `<button class="rv" data-hist="${r.id}">${avatarHtml(r, 34)}<span class="rvName"><b>${esc(r.name)}</b>
      <i class="rvBar"><u class="w" style="flex:${r.win}"></u><u class="d" style="flex:${r.draw}"></u><u class="l" style="flex:${r.loss}"></u></i></span>
      <span class="rvNum"><b>${r.win}–${r.loss}</b><small>${r.draw ? `${r.draw} drawn` : many(t, 'game', 'games')}</small></span></button>`; }).join('')}`;
}

// a sliding row: one step = most of a screen of tiles; past the end it goes back to the start
function slideRail(el, dir) {
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  const to = dir > 0 && el.scrollLeft >= max - 4 ? 0 : dir < 0 && el.scrollLeft <= 4 ? max : el.scrollLeft + dir * el.clientWidth * 0.8;
  el.scrollTo({ left: to, behavior: 'smooth' });
}
// the Popular row moves on by itself every few seconds (not while you're pointing at it or touching it)
setInterval(() => {
  const el = $('#popRail');
  if (!el || app.screen !== 'home' || document.hidden || el.matches(':hover') || el.dataset.held) return;
  const step = el.querySelector('.tile')?.offsetWidth + 10 || 200, max = el.scrollWidth - el.clientWidth;
  el.scrollTo({ left: el.scrollLeft >= max - 4 ? 0 : el.scrollLeft + step, behavior: 'smooth' });
}, 4500);
// rows slide with a mouse drag too (touch screens already swipe); a drag is not a tap on a game
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.tiles:not(.grid)');
  if (!el) return;
  el.dataset.held = '1';
  if (e.pointerType !== 'mouse') { addEventListener('pointerup', () => delete el.dataset.held, { once: true }); return; }
  const x0 = e.clientX, s0 = el.scrollLeft;
  let moved = false;
  const move = (ev) => { if (Math.abs(ev.clientX - x0) > 6) { moved = true; el.style.scrollSnapType = 'none'; el.scrollLeft = s0 - (ev.clientX - x0); } };
  const up = () => {
    removeEventListener('pointermove', move);
    delete el.dataset.held;
    el.style.scrollSnapType = '';
    if (moved) el.dataset.dragged = String(Date.now());
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up, { once: true });
});

// the click that ends a mouse drag doesn't open a game
document.addEventListener('click', (e) => {
  const el = e.target.closest('.tiles');
  if (el && Date.now() - Number(el.dataset.dragged || 0) < 250) { e.stopPropagation(); e.preventDefault(); }
}, true);

// Games: every game, with search and categories
function renderGames() {
  const cat = app.cat || 'all', q = (app.q || '').trim().toLowerCase();
  $('#cats').innerHTML = CATS.map((c) => `<button data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}" role="tab" aria-selected="${c.id === cat}">${c.icon} ${c.name}</button>`).join('');
  let list = GAME_LIST.filter((g) => (cat === 'all' || g.cat === cat) && (!q || g.name.toLowerCase().includes(q) || catName(g.cat).toLowerCase().includes(q)));
  if (q || cat !== 'all') {
    list = [...list.filter((g) => g.live), ...list.filter((g) => !g.live)];
    $('#lobby').innerHTML = `<div class="rowHead"><h3>${q ? `Results for “${esc(app.q)}”` : `${CATS.find((c) => c.id === cat).icon} ${catName(cat)}`}</h3></div>
      ${list.length ? `<div class="tiles grid">${list.map(tileHtml).join('')}</div>` : '<p class="empty">No games match that. Try another name.</p>'}`;
    return;
  }
  const rows = [];
  for (const c of CATS.slice(1)) {
    const games = GAME_LIST.filter((g) => g.cat === c.id);
    if (!games.length) continue;
    rows.push(`<div class="rowHead"><h3>${c.icon} ${c.name}</h3></div>
      <div class="tiles grid">${[...games.filter((g) => g.live), ...games.filter((g) => !g.live)].map(tileHtml).join('')}</div>`);
  }
  $('#lobby').innerHTML = rows.join('');
}

// the side menu only marks where you are
function renderSide() {
  const nav = { home: 'home', games: 'games', gameMenu: 'games', tourneys: 'tourneys' }[app.screen];
  if (nav) markNav(nav);
}

// the highlighted tab in the bottom bar / side menu
function markNav(id) {
  for (const b of document.querySelectorAll('[data-nav]')) b.classList.toggle('on', b.dataset.nav === id);
}

function renderStage() {
  const id = app.menuGame, m = meta(id), g = GAME_LIST.find((x) => x.id === id), n = app.stats?.games?.[id];
  const r = app.ratings?.[id];
  const sizes = [...new Set(m.formats.filter((f) => !f.toggled).map((f) => f.n || 2))];
  const seats = sizes.length > 1 ? sizes.map((n) => (n === 2 ? '1v1' : `${n} players`)).join(' · ') : m.formats.map((f) => f.label).join(' · ');
  $('#stage').className = `stage g-${id}`;
  $('#stage').innerHTML = `${cover(id, true)}<div><h1>${esc(m.name)}</h1><p>${esc(g?.desc || m.sub)}</p>
    <div class="pills"><span class="pill live"><span class="liveDot"></span>${n ? n.playing : 0} playing</span>
      ${n?.offers ? `<span class="pill">💰 ${n.offers} open challenge${n.offers === 1 ? '' : 's'}</span>` : ''}
      <span class="pill">${esc(catName(g?.cat))}</span><span class="pill">${esc(seats)}</span>
      ${r ? `<span class="pill">Your rating <b>${r.rating}${r.provisional ? '?' : ''}</b></span>` : ''}</div></div>`;
}

// The ways to play, as two rows when a game has more than one table size: how many players, then the
// timer (or rounds, cards…) for that size. Every button is a full format, so the click handlers stay the same.
function fmtPicker(game, cur, attr, withSub = false) {
  const m = meta(game), all = m.formats, picked = all.find((f) => f.id === cur) || all[0];
  // a yes/no choice (Ludo: are start squares safe?) is a third row; the other rows keep it as they are
  const sfx = m.toggle && picked.toggled ? m.toggle.suffix : '';
  const fs = all.filter((f) => !f.toggled).map((f) => ({ ...f, id: f.id + sfx }));
  const now = fs.find((f) => f.id === picked.id) || fs[0];
  const base = now.id.slice(0, now.id.length - sfx.length);
  const toggleRow = m.toggle ? `<div class="fmtRow"><span>${esc(m.toggle.name)}</span><button data-${attr}="${base}" class="${sfx ? '' : 'on'}">${esc(m.toggle.on)}</button><button data-${attr}="${base}${m.toggle.suffix}" class="${sfx ? 'on' : ''}">${esc(m.toggle.off)}</button></div>` : '';
  const nOf = (f) => f.n || 2;
  const btn = (f, label, on, sub) => `<button data-${attr}="${f.id}" class="${on ? 'on' : ''}">${esc(label)}${withSub && sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
  const sizes = [...new Set(fs.map(nOf))];
  if (sizes.length < 2) return fs.map((f) => btn(f, f.label, f.id === now.id, f.sub)).join('') + toggleRow;
  const forSize = (n) => fs.find((f) => nOf(f) === n && f.opt === now.opt) || fs.find((f) => nOf(f) === n);
  const same = fs.filter((f) => nOf(f) === nOf(now));
  const players = `<div class="fmtRow"><span>Players</span>${sizes.map((n) => btn(forSize(n), n === 2 ? '1v1' : `${n} players`, n === nOf(now))).join('')}</div>`;
  if (fs.every((f) => fs.filter((x) => nOf(x) === nOf(f)).length < 2)) return players + toggleRow; // one way to play per size
  return `${players}
    <div class="fmtRow"><span>${esc(m.optName || 'Timer')}</span>${same.map((f) => btn(f, f.opt || f.label, f.id === now.id)).join('')}</div>${toggleRow}`;
}

function renderMenu() {
  const w = app.wallet;
  const presets = w?.presets || [];
  const locked = (n) => w?.maxStake != null && n > w.maxStake;
  const m = meta(app.menuGame);
  renderStage();
  // play panel tabs
  app.mode ||= 'ranked';
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === app.mode);
  for (const p of document.querySelectorAll('[data-pane]')) p.classList.toggle('hidden', p.dataset.pane !== app.mode);
  $('#stakes').innerHTML = `<button data-stake="" class="${!app.stake ? 'on' : ''}">Free<small>rating only</small></button>` + presets.map((n) => `
    <button data-stake="${n}" class="${app.stake === n ? 'on' : ''} ${locked(n) ? 'locked' : ''}">${locked(n) ? '🔒 ' : ''}${vxWhole(n)}<small>${esc(usdHintWhole(n))}</small></button>`).join('');
  $('#stakeHint').textContent = w?.signedIn ? `Balance ${vx(w.balance)}` : `Sign in to play for ${SYM()}`;
  $('#stakeNote').textContent = app.stake
    ? `Everyone at the table puts in ${vxWhole(app.stake)}. Winner takes the pot minus the ${rakePct()}% fee. Draws are refunded.`
    : 'Free ranked game: wins move your rating.';
  if (!m.formats.some((f) => f.id === app.rankTc)) app.rankTc = m.first || m.formats[0].id;
  $('#tcs').innerHTML = fmtPicker(app.menuGame, app.rankTc, 'rtc', true);
  $('#findBtn').textContent = app.stake ? `Find opponent · ${vxWhole(app.stake)}` : 'Find opponent';
  if (!m.formats.some((f) => f.id === app.botTc)) app.botTc = m.first || m.formats[0].id;
  $('#botTc').innerHTML = fmtPicker(app.menuGame, app.botTc, 'btc');
  markLevel();
  if (!m.formats.some((f) => f.id === app.friendTc)) app.friendTc = m.friendFormat;
  $('#friendTc').innerHTML = fmtPicker(app.menuGame, app.friendTc, 'ftc');
  if (!m.formats.some((f) => f.id === app.offerTc)) app.offerTc = m.first || m.formats[0].id;
  $('#offerTc').innerHTML = fmtPicker(app.menuGame, app.offerTc, 'otc');
  $('#offerAmount').min = w?.minStake || 10;
  if (w?.maxStake != null) $('#offerAmount').max = Math.min(w.maxStake, Math.floor(tokens(w.balance)));
  // info panel
  app.info ||= 'how';
  for (const b of document.querySelectorAll('[data-info]')) b.classList.toggle('on', b.dataset.info === app.info);
  for (const p of document.querySelectorAll('[data-ipane]')) p.classList.toggle('hidden', p.dataset.ipane !== app.info);
  const how = HOWTO[app.menuGame];
  if (how && app.howtoFor !== app.menuGame) {
    app.howtoFor = app.menuGame;
    app.slide = 0;
    renderSlide();
    $('#rules').innerHTML = how.rules.map((r) => `<div><h4>${esc(r.h)}</h4><ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  }
  renderOffers();
}

// ---------- tournaments ----------
const TOURNEY_ENTRIES = [0, 100, 250, 500, 1000];
const roundTitle = (n, r) => (r === n - 1 ? 'Final' : r === n - 2 ? 'Semi-finals' : `Round ${r + 1}`);
function bracketHtml(t) {
  const nm = (id) => (id == null ? '<i>waiting</i>' : esc(t.players.find((p) => p.id === id)?.name || 'Player'));
  return `<div class="bracket">${t.rounds.map((r, k) => `<div class="bRound"><h5>${roundTitle(t.rounds.length, k)}</h5>${r.map((x) => `
    <div class="bMatch ${x.live ? 'live' : ''}">
      ${[x.a, x.b].map((id) => `<div class="bP ${x.winner != null && x.winner === id ? 'won' : x.winner != null && id != null ? 'lost' : ''} ${id === app.user?.id ? 'me' : ''}">${nm(id)}</div>`).join('')}
      ${x.live ? '<small class="bLive"><span class="liveDot"></span>playing</small>' : x.note ? `<small>${esc(x.note)}</small>` : ''}</div>`).join('')}</div>`).join('')}
    <div class="bRound champ"><h5>Champion</h5><div class="bMatch"><div class="bP ${t.champion != null ? 'won' : ''}">${t.champion != null ? `🏆 ${nm(t.champion)}` : '<i>?</i>'}</div></div>
      ${t.third ? `<h5>Third place</h5><div class="bMatch ${t.third.live ? 'live' : ''}">${[t.third.a, t.third.b].map((id) => `<div class="bP ${t.third.winner != null && t.third.winner === id ? 'won' : t.third.winner != null && id != null ? 'lost' : ''} ${id === app.user?.id ? 'me' : ''}">${nm(id)}</div>`).join('')}</div>` : ''}</div></div>`;
}
// how the pot is shared: up to 5 players the winner takes it; 6-10 the top 2; more than 10 the top 3 (as the server)
const prizesFor = (n) => (n > 10 ? [60, 25, 15] : n >= 6 ? [70, 30] : [100]);
const PLACE = ['1st', '2nd', '3rd'];
const splitText = (w) => (w.length === 1 ? 'Winner takes it all' : w.map((p, i) => `${PLACE[i]} ${p}%`).join(' · '));
const prizeText = (t) => (t.entry ? `${splitText(t.prizes)} of ${vxWhole(t.pot)}` : 'Free: glory and rating');

function renderTourneys() {
  const T = app.tourneys, games = T?.games || [];
  if (!T) { $('#tourneyPage').innerHTML = '<p class="muted pulse">Loading tournaments…</p>'; return; }
  app.tGame = games.includes(app.tGame) ? app.tGame : games.includes('chess') ? 'chess' : games[0];
  app.tSize ||= 4; app.tEntry ??= 0; app.tLevel ||= 'medium';
  const mine = T.list.find((t) => t.mine && (t.status !== 'done' || Date.now() - t.created < 15 * 60_000));
  const others = T.list.filter((t) => t !== mine && !t.practice);
  const pct = Math.min(100, Math.round((T.online / T.need) * 100));
  const boss = !!T.admin, maxP = T.practiceMax || 8, sizes = (T.sizes || [4, 8]).filter((n) => boss || n <= maxP);
  if (!sizes.includes(app.tSize)) app.tSize = sizes[0];
  const chip = (attr, val, label, on) => `<button data-${attr}="${val}" class="${on ? 'on' : ''}">${label}</button>`;
  $('#tourneyPage').innerHTML = `
    <div class="tHero"><div class="tTrophy">🏆</div><div><h1>Tournaments</h1>
      <p class="muted">Knockout brackets of 1v1 matches in one game. Win to go through. The top 1, 2 or 3 share the pot, depending on how many play.</p>
      <div class="fBar big"><i style="width:${pct}%"></i></div>
      <small class="${T.open ? 'ok' : 'muted'}">${T.open ? `Open now: ${T.online} player${T.online === 1 ? '' : 's'} online` : `Real tournaments run once ${T.need} players are online (${T.online} now). Practice tournaments are always on.`}</small></div></div>
    ${mine ? `<div class="card tMine"><div class="rowHead"><h3>${mine.practice ? 'Your practice tournament' : 'Your tournament'} · ${esc(gameName(mine.game))}</h3>
        ${mine.status === 'open' ? '<button class="btn small ghost" data-act="tourneyLeave">Leave</button>' : ''}</div>
      <p class="muted">${mine.status === 'open' ? `Waiting for players: ${mine.filled} of ${mine.size}. It starts as soon as it's full.` : mine.status === 'done' ? 'Finished.' : mine.out ? "You're out, but you can follow the rest." : 'You are in. Your next match starts on its own.'} ${esc(prizeText(mine))}</p>
      ${mine.status === 'open' ? `<div class="fBar"><i style="width:${(mine.filled / mine.size) * 100}%"></i></div>` : bracketHtml(mine)}</div>` : ''}
    <div class="tCols">
      <div class="card"><h3>${boss ? 'Open a tournament' : 'Practice tournament'}</h3>
        ${boss ? '' : '<p class="muted">You against computer players, free. Real tournaments are opened by CantBeatMe: join them as they appear.</p>'}
        <label class="fieldLabel" for="tGameSel">Game</label><select class="selectBox" id="tGameSel">${games.map((id) => `<option value="${id}" ${id === app.tGame ? 'selected' : ''}>${esc(gameName(id))}</option>`).join('')}</select>
        <label class="fieldLabel">Players</label><div class="chipsRow">${sizes.map((n) => chip('tsize', n, `${n}`, n === app.tSize)).join('')}</div>
        ${boss ? `<label class="fieldLabel">Entry</label><div class="chipsRow">${TOURNEY_ENTRIES.map((n) => chip('tentry', n, n ? vxWhole(n) : 'Free', n === app.tEntry)).join('')}</div>
        <p class="muted small">${app.tEntry ? `Pot ${vxWhole(app.tEntry * app.tSize)}. ${splitText(prizesFor(app.tSize))}, after the ${rakePct()}% fee.${prizesFor(app.tSize).length > 2 ? ' The semi-final losers play for third.' : ''} Leave before it starts and your entry comes back.` : 'Free: no money, just the title and your rating.'}${app.tSize & (app.tSize - 1) ? ' Some players get a bye into round 2.' : ''}</p>
        <label class="fieldLabel">Are you playing?</label><div class="chipsRow">${chip('tplay', 1, 'Yes, seat me', app.tPlay !== false)}${chip('tplay', 0, 'No, just host', app.tPlay === false)}</div>
        <button class="btn big" data-act="tourneyCreate" ${T.open && (app.tPlay === false || !(mine && !mine.out && mine.status !== 'done')) ? '' : 'disabled'}>${T.open ? 'Open tournament' : `Opens at ${T.need} online`}</button>` : ''}
        <div class="${boss ? 'tPractice' : 'tSolo'}"><label class="fieldLabel">${boss ? 'Or practice: you against computers, free' : 'Level'}</label>
          <div class="chipsRow">${['easy', 'medium', 'hard'].map((l) => chip('tlevel', l, l[0].toUpperCase() + l.slice(1), l === app.tLevel)).join('')}</div>
          <button class="btn ${boss ? 'ghost' : 'big'}" data-act="tourneyPractice" ${(mine && !mine.out && mine.status !== 'done') || app.tSize > (T.practiceMax || 8) ? 'disabled' : ''}>${app.tSize > (T.practiceMax || 8) ? `Practice: up to ${T.practiceMax || 8} players` : `Practice tournament (${app.tSize} players)`}</button></div></div>
      <div class="card"><h3>Join one</h3>
        ${others.length ? others.map((t) => `<div class="tRow">${cover(t.game)}<div><b>${esc(gameName(t.game))} · ${t.size} players</b>
          <small>${t.entry ? `Entry ${vxWhole(t.entry)}` : 'Free'} · ${esc(prizeText(t))}</small>
          <div class="fBar"><i style="width:${(t.filled / t.size) * 100}%"></i></div><small>${t.status === 'open' ? `${t.filled} of ${t.size} in · by ${esc(t.creator)}` : t.status === 'running' ? 'Playing now' : `Won by ${esc(t.players.find((p) => p.id === t.champion)?.name || '')}`}</small></div>
          ${t.status === 'open' ? `<button class="btn small" data-tjoin="${t.id}" ${mine ? 'disabled' : ''}>Join</button>${boss ? `<button class="btn small ghost" data-tcancel="${t.id}">Cancel</button>` : ''}` : ''}</div>`).join('')
          : `<p class="empty">${T.open ? (boss ? 'No open tournaments yet. Open one and invite players.' : 'No open tournaments right now. New ones show up here.') : 'None yet. They open when enough players are online.'}</p>`}
        ${T.recent.length ? `<h4>Recent champions</h4>${T.recent.map((r) => `<div class="item"><span>🏆 ${esc(r.winner || 'Computer')}</span><span class="muted">${esc(gameName(r.game))} · ${r.size} players</span><b>${r.entry ? vxWhole(r.pot) : 'Free'}</b></div>`).join('')}` : ''}
      </div></div>`;
}

function tourneyCreate(practice) {
  if (!practice && app.tEntry && app.tPlay !== false && !app.wallet?.signedIn) return openSignIn(() => tourneyCreate(false), 'register');
  send({ type: 'tourneyCreate', game: app.tGame, size: app.tSize, entry: practice ? 0 : app.tEntry, practice, level: app.tLevel, join: app.tPlay !== false });
}

function tourneyDone(msg) {
  if (msg.you === 1) {
    bigPop('CHAMPION!');
    confetti(1.6);
    toast(`🏆 You won the ${gameName(msg.game)} tournament!${msg.prize ? ` +${vxWhole(msg.prize)}` : ''}`);
  } else if (msg.you === 2) toast(`🥈 Runner-up in the ${gameName(msg.game)} tournament${msg.prize ? `: +${vxWhole(msg.prize)}` : ''}`);
  else if (msg.you === 3) toast(`🥉 Third in the ${gameName(msg.game)} tournament${msg.prize ? `: +${vxWhole(msg.prize)}` : ''}`);
  else toast(`🏆 ${msg.champion} won the ${gameName(msg.game)} tournament`);
}

// ---------- how-to slides: each step has its own animation; they advance on their own ----------
const SLIDE_MS = 7000;
function renderSlide() {
  const how = HOWTO[app.menuGame];
  if (!how) return;
  const i = app.slide = (app.slide + how.slides.length) % how.slides.length;
  const sl = how.slides[i];
  $('#howto').innerHTML = `<div class="slides ${app.slidePaused ? 'paused' : ''}">
    <div class="slideIn">${sl.art}</div>
    <div class="slideBar"><i style="animation-duration:${SLIDE_MS}ms"></i></div>
    <div class="slideText slideIn"><h4>${i + 1}. ${esc(sl.title)}</h4><p>${esc(sl.text)}</p></div>
    <div class="slideNav"><button class="arrow" data-slide="-1" aria-label="Previous">‹</button>
      <div class="dots">${how.slides.map((_, k) => `<button data-slideto="${k}" class="${k === i ? 'on' : ''}" aria-label="Step ${k + 1}"></button>`).join('')}</div>
      <button class="arrow" data-slide="1" aria-label="Next">›</button></div>
    <p class="muted small">New to it? Open <b>Practice</b> above and play the computer: free, no rating, no money.</p></div>`;
  clearTimeout(app.slideTimer);
  if (!app.slidePaused) app.slideTimer = setTimeout(() => {
    if (app.screen === 'gameMenu' && app.info === 'how') { app.slide++; renderSlide(); }
  }, SLIDE_MS);
}

// Open bets for this game: post your own amount, or accept someone else's.
function renderOffers() {
  const mine = app.myOffer;
  const fmtLabel = (o) => meta(o.game).formats.find((f) => f.id === o.tc)?.label || o.tc;
  $('#myOffer').innerHTML = mine
    ? `<div class="item mineOffer"><span><b>${mine.mine ? 'Your challenge' : "You're in"}: ${esc(vx(mine.amount))}</b>
        <small class="muted">${esc(fmtLabel(mine))} · ${mine.filled}/${mine.seats} players · waiting</small></span>
        <button class="btn small ghost" data-act="cancelOffer">${mine.mine ? 'Cancel' : 'Leave'}</button></div>`
    : '';
  $('#offerForm').classList.toggle('hidden', !!mine);
  const others = app.lobby.filter((o) => !o.mine && !o.joined);
  $('#offerList').innerHTML = others.length
    ? others.map((o) => `<div class="item">
        <span><b>${esc(o.creator.name)}</b> <small class="muted">${o.creator.rating}${o.creator.provisional ? '?' : ''}</small><br>
          <b>${esc(vx(o.amount))}</b> <small class="muted">${esc(usdHint(o.amount))} · ${esc(fmtLabel(o))}${o.seats > 2 ? ` · ${o.filled}/${o.seats}` : ''}</small></span>
        <button class="btn small" data-accept="${esc(o.id)}">Accept</button></div>`).join('')
    : '<p class="muted">No open challenges right now. Post one!</p>';
  const amt = Number($('#offerAmount').value);
  $('#offerUsd').textContent = amt > 0 ? usdHintWhole(amt) : '';
}

// Every bet is confirmed first: once the player says yes the amount leaves their balance.
function confirmBet({ units, game, tc, kind }, onYes) {
  const m = meta(game), f = m.formats.find((x) => x.id === tc);
  const how = {
    queue: 'Cancel the search before a match is found and you get it back.',
    offer: 'Cancel before someone accepts and you get it back.',
    accept: 'The game starts as soon as every seat is filled.',
    rematch: 'Everyone at the table puts in the same again. It is taken from every balance only when all players say yes; if anyone can\'t pay, nobody pays.',
  }[kind];
  const bal = app.wallet?.balance ?? null;
  app.onConfirm = onYes;
  openModal('confirm', `
    <h2>Play for ${esc(SYM())}?</h2>
    <div class="betBig"><b>${esc(vx(units))}</b><span class="muted">${esc(usdHint(units))} · ${esc(m.name)} · ${esc(f?.label || tc)}</span></div>
    <ul class="betRules">
      ${kind === 'rematch' ? '' : `<li>${esc(vx(units))} leaves your balance as soon as you say yes.</li>`}
      ${bal != null ? `<li>Your balance: <b>${esc(vx(bal))}</b> → after this: <b>${esc(vx(Math.max(0, bal - units)))}</b></li>` : ''}
      <li>${esc(how)}</li>
      <li>Once the game starts there are no take-backs. Win and you take the pot minus the ${rakePct()}% fee. A draw refunds everyone.</li>
    </ul>
    <button class="btn" data-act="confirmYes">Yes, play for it</button>
    <button class="btn ghost" data-act="close">No</button>`);
}

// the chosen practice level stays lit until Start
// how fast the computer answers, in games where you take turns (kept on this device; can be changed mid-game)
const SPEEDS = { slow: ['🐢', 'Slow'], normal: ['🙂', 'Normal'], fast: ['⚡', 'Fast'] };
const NO_SPEED = new Set(['wordhunt', 'hoops', 'picture', 'blocks', 'bubbles', 'knockout', 'racing', 'crossword', 'pieces']); // both play at once: the level sets the pace
const botSpeed = () => { try { const s = localStorage.getItem('vx.botSpeed'); return SPEEDS[s] ? s : 'normal'; } catch { return 'normal'; } };
function setBotSpeed(s) {
  try { localStorage.setItem('vx.botSpeed', s); } catch {}
  markLevel();
  const g = app.game;
  if (g?.practice && !g.ended) { g.speed = s; send({ type: 'botSpeed', matchId: g.id, speed: s }); toast(`Computer: ${SPEEDS[s][1].toLowerCase()}`); showSocialButtons(g); }
}

function markLevel() {
  app.botLevel ||= 'easy';
  $('#botSpeed').classList.toggle('hidden', NO_SPEED.has(app.menuGame));
  for (const b of document.querySelectorAll('[data-botspeed]')) b.classList.toggle('on', b.dataset.botspeed === botSpeed());
  for (const b of document.querySelectorAll('[data-bot]')) b.classList.toggle('on', b.dataset.bot === app.botLevel);
  const label = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }[app.botLevel];
  $('#practiceStart').textContent = `Start practice · ${label}`;
}

const GAMES_FORFEIT = new Set(['racing']); // games where quitting a big table stops your part straight away
// an in-app yes/no sheet (never the browser's own prompt)
function askConfirm(title, text, yes, onYes, { danger = false } = {}) {
  app.onConfirm = onYes;
  openModal('confirm', `
    <h2>${esc(title)}</h2>
    <p class="muted">${esc(text)}</p>
    <button class="btn ${danger ? 'danger' : ''}" data-act="confirmYes">${esc(yes)}</button>
    <button class="btn ghost" data-act="close">Cancel</button>`);
}

// Ludo: are the start squares (where tokens come out) safe? Asked each time a Ludo game is started,
// with the last answer first. Everything else starts straight away.
function askLudoRule(tc, go) {
  if (app.menuGame !== 'ludo') return go(tc);
  const base = String(tc).replace(/u$/, ''), unsafe = String(tc).endsWith('u');
  app.onLudoRule = (safe) => { closeModal(); go(safe ? base : `${base}u`); };
  openModal('ludoRule', `
    <h2>Start squares safe?</h2>
    <p class="muted">The square where each colour's tokens come out. ★ squares are always safe.</p>
    <button class="btn ${unsafe ? 'ghost' : ''}" data-ludorule="safe">🛡️ Safe: nobody can be eaten there</button>
    <button class="btn ${unsafe ? '' : 'ghost'}" data-ludorule="unsafe">⚔️ Not safe: tokens can be eaten there too</button>
    <button class="btn ghost" data-act="close">Cancel</button>`);
}

function postOffer() {
  const w = app.wallet;
  if (!w?.signedIn) return openSignIn(postOffer);
  const amount = Math.floor(Number($('#offerAmount').value));
  if (!(amount >= (w.minStake || 10))) return toast(`Enter at least ${vxWhole(w.minStake || 10)}`);
  if (amount * 10 ** DEC() > w.balance) return openWallet(), toast('Not enough balance for that amount');
  if (w.maxStake != null && amount > w.maxStake) return toast(`Your limit for now is ${vxWhole(w.maxStake)} per game`);
  confirmBet({ units: amount * 10 ** DEC(), game: app.menuGame, tc: app.offerTc, kind: 'offer' },
    () => send({ type: 'offer', game: app.menuGame, tc: app.offerTc, amount }));
}

function acceptOffer(id) {
  const o = app.lobby.find((x) => x.id === id);
  if (!o) return toast('That challenge is no longer open');
  if (!app.wallet?.signedIn) return openSignIn(() => acceptOffer(id));
  if (o.amount > app.wallet.balance) return openWallet(), toast('Not enough balance for that amount');
  confirmBet({ units: o.amount, game: o.game, tc: o.tc, kind: 'accept' }, () => send({ type: 'acceptOffer', offerId: id }));
}

function openMenu(game, back = false) {
  if (['home', 'games', 'tourneys'].includes(app.screen)) app.menuFrom = app.screen; // the back button returns there
  app.howtoFor = null; // fresh how-to slides on each visit
  app.slidePaused = false;
  if (app.menuGame !== game) { app.mode = 'ranked'; app.info = 'how'; }
  if (app.menuGame !== game) {
    app.menuGame = game; warmGame(game);
    app.lobby = [];
    $('#challengeBox').classList.add('hidden');
    $('#challengeBtn').textContent = 'Create link';
  }
  renderMenu();
  if (app.gameStats?.game !== game) { app.gameStats = null; renderRivals(); }
  show('gameMenu', { back });
  send({ type: 'gameStats', game });
  if (game === 'racing') preloadRacing();
  send({ type: 'lobby', game }); // open bets for this game, kept up to date while the menu is open
  send({ type: 'leaderboard', game, inline: true });
}

function renderMiniBoard(msg) {
  if (msg.game !== app.menuGame) return;
  const rows = msg.rows.slice(0, 5);
  $('#miniBoard').innerHTML = rows.length
    ? `<table>${rows.map((r, i) => `<tr class="${r.id === app.user?.id ? 'mine' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td>
        <td class="num">${r.rating}${r.provisional ? '?' : ''}</td><td class="num muted">${r.wins}W ${r.losses}L</td></tr>`).join('')}</table>`
    : '<p class="muted">No ranked games yet. Be the first on the board.</p>';
}

// ---------- matchmaking ----------
let searchTick;
function startSearch(tc) {
  const stake = app.stake, game = app.menuGame;
  if (!stake) return beginSearch({ game, tc, stake: null });
  if (!app.wallet?.signedIn) return openSignIn(() => startSearch(tc));
  const units = stake * 10 ** DEC();
  if (units > app.wallet.balance) return openWallet(), toast('Not enough balance for that amount');
  confirmBet({ units, game, tc, kind: 'queue' }, () => beginSearch({ game, tc, stake }));
}

function beginSearch({ game, tc, stake, join }) {
  if (send({ type: 'queue', game, tc, stake: stake ?? undefined, join })) resumeSearch({ game, tc, stake });
}

// show the searching screen (also used when a reconnecting device finds a search already running)
function resumeSearch({ game, tc, stake }) {
  app.searching = { game, tc, stake, since: app.searching?.since || Date.now() };
  const fmt = meta(game).formats.find((f) => f.id === tc);
  $('#searchInfo').textContent = `${meta(game).name} · ${fmt?.label || tc} · ${stake ? `${vxWhole(stake)} challenge` : 'Ranked'}`;
  $('#searchIcon').innerHTML = icon(game, 44);
  $('#cancelSearch').textContent = stake ? `Cancel and refund my ${SYM()}` : 'Cancel';
  $('#searching').classList.remove('hidden');
  renderWaiting();
  clearInterval(searchTick);
  const tick = () => {
    const s = Math.floor((Date.now() - app.searching.since) / 1000);
    $('#searchTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  tick();
  searchTick = setInterval(tick, 1000);
}
function stopSearch() {
  app.searching = null;
  clearInterval(searchTick);
  $('#searching').classList.add('hidden');
}

function challengeStatus(msg) {
  if (app.challengeUrl?.endsWith(msg.code)) return showChallenge(msg); // we made this link
  if (msg.joined >= msg.seats) return;
  $('#searchInfo').textContent = `${meta(msg.game).name} with friends · ${msg.joined}/${msg.seats} players here`;
  $('#searchTime').textContent = 'Starts when everyone has joined';
  $('#cancelSearch').textContent = 'Hide';
  $('#searching').classList.remove('hidden');
}

function showChallenge({ code, joined = 1, seats = 2 }) {
  $('#challengeWait').textContent = seats > 2
    ? `${joined}/${seats} players in. Starts when everyone has joined…`
    : 'Waiting for your friend to open it…';
  const url = `${location.origin}/versusx/?join=${code}`;
  app.challengeUrl = url;
  $('#challengeLink').value = url;
  const text = `Play me in ${meta(app.menuGame).name} on CantBeatMe ⚔️ ${url}`;
  $('#waBtn').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $('#challengeBox').classList.remove('hidden');
  $('#challengeBtn').textContent = 'New link';
}

// ---------- game setup ----------
function onMatch(msg) {
  const raw = JSON.stringify(msg.state), same = app.game;
  // Back after a dropped line and nothing has changed at the table: carry on, without redrawing or interrupting anything.
  if (same?.id === msg.id && same.mode === 'online' && !same.ended && !msg.fix && same.raw === raw && (!same.pending || net.waiting(msg.id))) {
    Object.assign(same, { online: msg.online, clock: msg.clock, clockAt: performance.now(), auto: msg.auto, chat: msg.chat || [], voice: msg.voice || {} });
    stopSearch(); renderChat(); renderBars();
    return;
  }
  if (app.game?.mode === 'replay') { replayStop(); document.body.classList.remove('replaying'); }
  const fresh = app.game?.id !== msg.id, watching = fresh || app.screen === 'play';
  stopSearch();
  if (fresh) closeModal(); // (the same match again, after a drop: leave whatever is open)
  $('#challengeBox').classList.add('hidden');
  $('#challengeBtn').textContent = 'Create link';
  app.game = {
    mode: 'online', game: msg.game, id: msg.id, you: msg.you, sides: msg.sides, players: msg.players, rated: msg.rated, tc: msg.tc, stake: msg.stake, practice: !!msg.practice, speed: msg.speed || 'normal', tourney: msg.tourney || null,
    state: msg.state, clock: msg.clock, clockAt: performance.now(), online: msg.online,
    ended: false, sel: null, via: [], pending: null, extra: msg.extra || null, h2h: msg.h2h || null, raw, auto: msg.auto,
  };
  app.game.moveList = ['draft', 'connect4', 'chess'].includes(msg.game) ? [...(msg.moves || [])] : [];
  app.game.chat = msg.chat || [];
  app.game.voice = msg.voice || {};
  app.game.unread = 0;
  if (fresh && msg.tourney) setTimeout(() => toast(`🏆 Tournament ${msg.tourney.name.toLowerCase()}: win to go through`), 600);
  if (fresh) {
    setupSocial(app.game);
    // the player's standing choice: speaker and/or mic on in every game with real people
    if (!app.game.practice && !voice.speaker && soundPrefs.autoSpeaker) toggleSpeaker();
    if (!app.game.practice && !voice.mic && soundPrefs.autoMic) toggleMic();
  }
  else { renderChat(); showSocialButtons(app.game); } // same match resent (a reconnect or a correction): keep voice going
  app.game.rounds = [];
  app.game.seen = new Set((msg.state.events || []).map((e) => `${e.type}:${e.at}`)); // don't replay old news on resume
  app.game.seenGestures = new Set((msg.state.gestures || []).map((x) => `${x.side}:${x.at}`));
  // a resumed blackjack match: don't replay the last round's reveal
  if (msg.game === 'blackjack') app.game.shownRound = msg.state.lastRound?.round || 0;
  document.body.classList.remove('won', 'lost');
  if (watching) show('play'); // (on another page? the way back to the table is there)
  setLayout(msg.game);
  if (msg.game === 'draft') buildBoard();
  render();
  if (fresh) sound('end');
  if (fresh && msg.game === 'ludo') toast(msg.state.safeStart === false ? '⚔️ Start squares are NOT safe this game' : '🛡️ Start squares are safe this game');
  if (fresh && msg.game === 'whot') toast(fivePlain(app.game) ? '5 is a plain card this game' : '5 is Pick three this game');
  if (fresh) showVersus(app.game);
}

// You against them, when a game opens: who has won how many of your games so far. It never blocks the table.
const h2hText = (r) => `${r.win}–${r.loss}${r.draw ? ` · ${r.draw} drawn` : ''}`;
function showVersus(g) {
  const el = $('#versus'), o = opponents(g)[0], h = g.h2h;
  clearTimeout(showVersus.t);
  el.classList.add('hidden');
  if (!h || g.mode !== 'online' || opponents(g).length !== 1 || g.state.ply > 1) return;
  const n = (r) => r.win + r.loss + r.draw;
  if (g.practice && !n(h.game)) return; // a first practice game needs no introduction
  el.innerHTML = `<div class="vsSide">${avatarHtml(app.user || {}, 46)}<b>You</b></div>
    <div class="vsMid">${n(h.game) ? `<strong>${h.game.win}<i>–</i>${h.game.loss}</strong><small>${esc(meta(g.game).name)}${h.game.draw ? ` · ${h.game.draw} drawn` : ''}</small>` : `<strong>VS</strong><small>${n(h.all) ? `First ${esc(meta(g.game).name)} game` : 'First meeting'}</small>`}
      ${!g.practice && n(h.all) > n(h.game) ? `<small>All games ${h2hText(h.all)}</small>` : ''}</div>
    <div class="vsSide">${avatarHtml(g.players[o] || {}, 46)}<b>${esc(nameOf(g, o))}</b></div>`;
  el.classList.remove('hidden', 'out');
  showVersus.t = setTimeout(() => { el.classList.add('out'); showVersus.t = setTimeout(() => el.classList.add('hidden'), 350); }, 2300);
}
// the running count, with the game just finished added in
function h2hAfter(g) {
  if (!g.h2h || g.result?.reason === 'aborted' || g.mode !== 'online') return '';
  const { outcome } = resultInfo(), r = { ...g.h2h.game };
  if (r[outcome] == null) return '';
  r[outcome]++;
  return `<p class="h2hLine">You vs ${esc(nameOf(g, opponents(g)[0]))} at ${esc(meta(g.game).name)}: <b>${h2hText(r)}</b></p>`;
}

// 3D from the first frame: a game opens in its 3D look straight away ("Loading 3D…" in the stage while the
// scene builds) instead of showing the flat board first. Only if 3D can't start does the flat one appear.
const TABLE_3D = {
  draft: ['.boardWrap', '#draft3d'], blackjack: ['#bjTable', '#bj3d'], whot: ['#whotTable', '#whot3d'], jackpot: ['#jpTable', '#jp3d'],
  connect4: ['#c4Table', '#c43d'], archery: ['#arStage', '#ar3d'], chess: ['#chessTable', '#chess3d'],
  pool: ['#poolTable', '#pool3d'], hoops: ['#hoopsStage', '#hoops3d'], tanks: ['#tanksTable', '#tanks3d'],
  blocks: ['#blocksTable', '#blocks3d'], bubbles: ['#bubblesTable', '#bubbles3d'], knockout: ['#knockoutTable', '#knockout3d'], sea: ['#seaTable', '#sea3d'],
};
const HAS_GL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
let wait3dTimer = null;
function open3d(game) {
  clearInterval(wait3dTimer);
  const [tableSel, hostSel] = TABLE_3D[game] || [];
  if (!tableSel || !HAS_GL || (game === 'chess' && chessFlat())) return;
  const table = $(tableSel), host = $(hostSel), t0 = Date.now();
  if (host.querySelector('.stage3d.ready')) return table.classList.add('is3d');
  table.classList.add('is3d', 'wait3d');
  wait3dTimer = setInterval(() => {
    if (host.querySelector('.stage3d.ready')) { table.classList.remove('wait3d'); clearInterval(wait3dTimer); }
    else if (Date.now() - t0 > 20_000) { table.classList.remove('wait3d', 'is3d'); clearInterval(wait3dTimer); } // 3D never came: flat it is
  }, 150);
}
// fetch the 3D code early (while the player is still on the home or games page) so tables open at once
const LOAD_3D = {
  chess: () => import('/versusx/board3d.js'), whot: () => import('/versusx/whot3d.js'), blackjack: () => import('/versusx/cards3d.js'), connect4: () => import('/versusx/c4-3d.js'),
  pool: () => import('/versusx/pool3d.js'), hoops: () => import('/versusx/hoops3d.js'), archery: () => import('/versusx/archery3d.js'), tanks: () => import('/versusx/tanks3d.js'), rps: () => import('/versusx/duel3d.js'),
  blocks: () => import('/versusx/blocks3d.js'), bubbles: () => import('/versusx/bubbles3d.js'), knockout: () => import('/versusx/knockout3d.js'), sea: () => import('/versusx/sea3d.js'),
};
const SAME_3D = { draft: 'chess', jackpot: 'blackjack', numduel: 'rps', wordduel: 'rps', picture: 'rps' };
const kit3d = () => sure(() => import('/versusx/three-kit.js')).then((m) => m.warmEngine()); // the drawing engine itself: by far the biggest file
const warmGame = (id) => { if (!HAS_GL) return; kit3d().catch(() => {}); LOAD_3D[SAME_3D[id] || id]?.().catch(() => {}); }; // the moment you open a game's page
const slowLine = () => !!navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType || '') || net.rtt > 700;
const warm3d = async () => {
  if (slowLine() && app.game) return; // the line belongs to the game
  await kit3d().catch(() => {});
  // saving data, or a slow line: only the games this player actually plays (any other loads when its page is opened)
  const mine = (app.played || []).slice(0, 2).map((x) => LOAD_3D[SAME_3D[x.game] || x.game]).filter(Boolean);
  for (const f of navigator.connection?.saveData ? [] : slowLine() ? mine : Object.values(LOAD_3D)) {
    while (liveGame() && net.rtt > 400) await new Promise((r) => setTimeout(r, 3000));
    await f().catch(() => {}); await new Promise((r) => setTimeout(r, 150)); }
};
if (HAS_GL) setTimeout(() => (window.requestIdleCallback || ((f) => f()))(warm3d), 1200);

function setLayout(game) {
  $('.boardWrap').classList.toggle('hidden', game !== 'draft');
  $('#bjTable').classList.toggle('hidden', game !== 'blackjack');
  $('#whotTable').classList.toggle('hidden', game !== 'whot');
  $('#jpTable').classList.toggle('hidden', game !== 'jackpot');
  $('#c4Table').classList.toggle('hidden', game !== 'connect4');
  $('#whTable').classList.toggle('hidden', game !== 'wordhunt');
  $('#arTable').classList.toggle('hidden', game !== 'archery');
  for (const id of ['chess', 'ludo', 'pool', 'hoops', 'tanks', 'racing', ...ARCADE]) $(`#${id}Table`).classList.toggle('hidden', game !== id);
  $('#duelTable').classList.toggle('hidden', !DUELS.has(game));
  $('#barTop').classList.toggle('hidden', game === 'jackpot' || game === 'racing'); // the table (or the race view) shows every seat itself
  $('.arena').classList.toggle('race', game === 'racing');
  $('.arena').classList.toggle('cards', game !== 'draft'); // only the square board needs sizing by screen height
  open3d(game);
}

// ---------- moves ----------
const myTurn = () => app.game && !app.game.ended && !app.game.pending && app.game.state.turn === app.game.you;
const movesNow = () => (myTurn() ? legalMoves(app.game.state) : []);

function onCellTap(idx) {
  const g = app.game;
  if (!myTurn()) return;
  const sq = (Math.floor(idx / 10) + (idx % 10)) % 2 ? indexToSquare(idx) : null;
  const moves = movesNow();
  const piece = g.state.board[idx];
  if (sq && colorOf(piece) === g.you && moves.some((m) => m.from === sq)) {
    g.sel = g.sel === sq ? null : sq;
    g.via = [];
    return renderBoardMarks();
  }
  if (!g.sel || !sq) return clearSel();
  const inner = (m) => m.path.slice(1, -1);
  let cands = moves.filter((m) => m.from === g.sel && g.via.every((v) => inner(m).includes(v)));
  const finals = cands.filter((m) => m.to === sq);
  if (finals.length === 1) return play(finals[0]);
  if (finals.length > 1) {
    g.ambiguous = sq;
    toast('Two routes land here. Tap a square along your route.');
    return renderBoardMarks();
  }
  if (cands.some((m) => inner(m).includes(sq))) {
    g.via.push(sq);
    cands = cands.filter((m) => inner(m).includes(sq));
    const onTarget = g.ambiguous && cands.filter((m) => m.to === g.ambiguous);
    if (onTarget?.length === 1) return play(onTarget[0]);
    return renderBoardMarks();
  }
  clearSel();
}

function clearSel() {
  if (!app.game) return;
  app.game.sel = null;
  app.game.via = [];
  app.game.ambiguous = null;
  renderBoardMarks();
}

function play(move) {
  const g = app.game;
  g.sel = null; g.via = []; g.ambiguous = null;
  const prev = g.state.board;
  // online: show it immediately, the server confirms
  send({ type: 'move', matchId: g.id, from: move.from, to: move.to, captures: move.captures });
  const board = playOnBoard(prev, { path: move.path.map(squareToIndex), captures: move.captures.map(squareToIndex) });
  ahead(g, { ...g.state, board, turn: other(g.you), lastMove: move, ply: g.state.ply + 1 }, move);
  afterMove(prev, move);
}

// Ludo: rolls and moves come fast (computer players), so they are shown one at a time: each roll stays
// up long enough to read, and each token finishes its walk before the next thing happens.
function ludoHold(st) {
  const e = st.log.at(-1);
  if (!e) return 0;
  if (e.action === 'roll') return st.turn === e.side ? 1200 : 1700; // no move possible: a little longer
  if (e.action === 'move') return (e.from === -1 ? 2 : e.to - e.from + 1) * 200 + (e.captured?.length ? 1500 : 320);
  return 900;
}
// Every play gets its moment: the next one is shown only after this one has been seen (cards landed, piece arrived).
function holdFor(g, prev, st) {
  if (st.ply != null && st.ply === prev.ply) return 0; // your own move, already shown
  if (g.game === 'ludo') return ludoHold(st);
  const mine = prev.turn === g.you;
  if (g.game === 'whot') {
    const e = st.log.at(-1), took = e && e.action !== 'play' ? e.count || 1 : 0;
    return mine ? 500 : 950 + Math.min(took, 6) * 120;
  }
  if (g.game === 'connect4' || g.game === 'draft') return mine ? 0 : 420; // (chess never waits: a fast game can't afford it)
  return 0;
}
function ludoQueue(msg) {
  const g = app.game;
  const q = (g.lq ||= { list: [], busy: false, end: null });
  if (msg) q.list.push(msg);
  if (q.busy) return;
  const next = q.list.shift();
  if (!next) { if (q.end) { const m = q.end; q.end = null; onEnd(m); } return; }
  const was = g.state;
  showUpdate(next);
  const hold = holdFor(g, was, next.state) / (q.list.length > 3 ? 2 : 1); // running behind: catch up
  if (!hold) return ludoQueue();
  holdTable(g, hold);
}
// give what is on the table now its moment before the next news is shown
function holdTable(g, ms) {
  const q = (g.lq ||= { list: [], busy: false, end: null });
  q.busy = true;
  setTimeout(() => { if (app.game !== g) return; q.busy = false; ludoQueue(); }, ms);
}

function onUpdate(msg) {
  const g = app.game;
  if (!g || g.id !== msg.id) return;
  g.raw = JSON.stringify(msg.state);
  g.auto = msg.auto;
  // News from before our own move got there (both play at once, or the line is slow): ours stays on the table.
  if (g.pending && net.waiting(g.id)) {
    const p = g.pending;
    if (typeof p === 'object') p.base = msg.state;
    if (msg.clock?.decision) { g.clock = msg.clock; g.clockAt = performance.now(); }
    if (p.ahead && !p.patch) return;
    g.state = p.patch ? { ...msg.state, ...p.patch } : msg.state;
    return render();
  }
  msg.at = performance.now(); // clocks count from when the news came in, not from when it's shown
  if (['ludo', 'whot', 'chess', 'connect4', 'draft'].includes(g.game)) return ludoQueue(msg);
  showUpdate(msg);
}
function showUpdate(msg) {
  const g = app.game;
  if (g.pending?.ahead && msg.state.ply < g.state.ply) return; // old news: you've already moved on
  if (msg.state.turn === g.you && g.state.turn !== g.you && !msg.state.result && (g.sides || []).length) sound('turn');
  if (g.game !== 'draft') {
    if (g.game === 'whot' && msg.state.ply > g.state.ply && msg.state.turn !== g.you) sound('card');
    if (g.game === 'jackpot' && msg.state.round > g.state.round) sound('move');
    if (g.game === 'connect4' && msg.state.lastMove && msg.state.ply > g.moveList.length) {
      g.moveList.push({ col: msg.state.lastMove.col });
      sound('move');
    }
    if (g.game === 'chess' && msg.state.lastMove && msg.state.ply > g.moveList.length) {
      g.moveList.push({ san: msg.state.lastMove.san });
      if (msg.state.turn === g.you) sound(msg.state.lastMove.captured ? 'capture' : 'move');
    }
    g.pending = null;
    g.state = msg.state;
    g.clock = msg.clock;
    g.clockAt = msg.at || performance.now();
    return render();
  }
  const prev = g.state.board;
  const mine = g.pending && msg.state.lastMove?.from === g.pending.from && msg.state.lastMove?.to === g.pending.to;
  g.pending = null;
  g.state = msg.state;
  if (msg.state.lastMove && msg.state.ply > g.moveList.length) g.moveList.push(msg.state.lastMove);
  g.clock = msg.clock;
  g.clockAt = msg.at || performance.now();
  if (mine) render();
  else afterMove(prev, msg.state.lastMove);
}

function afterMove(prevBoard, move) {
  const g = app.game;
  if (g?.game === 'draft' && move && g.moveList && g.state.ply > g.moveList.length) g.moveList.push(move);
  sound(move?.captures?.length ? 'capture' : 'move');
  render(prevBoard, move);
}

function onEnd(msg) {
  const g = app.game;
  if (!g || g.id !== msg.id) return;
  if (g.lq && (g.lq.busy || g.lq.list.length)) { g.lq.end = msg; return; } // let Ludo finish showing first
  g.ended = true;
  g.pending = null;
  g.clock = msg.clock;
  g.clockAt = performance.now();
  g.result = { winner: msg.winner, winners: msg.winners || (msg.winner ? [msg.winner] : []), reason: msg.reason, ratingChange: msg.ratingChange, stake: msg.stake };
  stopVoice();
  render();
  send({ type: 'profile' });
  // Let the last move play out on the board, call "Game over", then show the final results and the winner.
  // (Blackjack first shows the last round's hands face up.)
  const settle = { blackjack: 3200, ludo: 2400, rps: 2900, picture: 2500, wordduel: 2300, numduel: 2300, crossword: 2300, pieces: 2300 }[g.game] || (ARCADE.has(g.game) ? arcadeSettle(g) : 1600); // see how it ended first
  const t0 = Date.now();
  (function wait() { // (Knockout: until the last launch, and its slow motion, have been shown)
  if (app.game === g && app.screen === 'play' && arcadeBusy(g) && !document.hidden && Date.now() - t0 < 30_000) return setTimeout(wait, 150);
  setTimeout(() => {
    if (app.game !== g || app.screen !== 'play') return; // they already left
    if (g.result.reason !== 'aborted') { callout('Game over'); sound('end'); }
  }, settle);
  setTimeout(() => {
    if (app.game !== g || app.screen !== 'play') return;
    const { outcome } = resultInfo();
    document.body.classList.toggle('won', outcome === 'win');
    document.body.classList.toggle('lost', outcome === 'loss');
    if (!app.modal) renderResult();
    setTimeout(() => sound(outcome === 'win' ? 'win' : outcome === 'loss' ? 'lose' : 'end'), 1500);
  }, settle + (g.result.reason === 'aborted' ? 0 : 1500));
  })();
}

// ---------- board ----------
const flip = () => app.game?.you === 'b';
const displayIndex = (idx) => (flip() ? 99 - idx : idx);

function buildBoard() {
  const cells = $('#cells');
  cells.innerHTML = '';
  for (let d = 0; d < 100; d++) {
    const idx = displayIndex(d);
    const r = Math.floor(idx / 10), c = idx % 10;
    const cell = document.createElement('div');
    cell.className = 'cell' + ((r + c) % 2 ? ' dark' : '');
    cell.dataset.idx = idx;
    if ((r + c) % 2) cell.innerHTML = `<span class="num">${indexToSquare(idx)}</span>`;
    cells.appendChild(cell);
  }
}

const posOf = (idx) => {
  const d = displayIndex(idx);
  return `translate(${(d % 10) * 100}%, ${Math.floor(d / 10) * 100}%)`;
};

function pieceEl(p, idx) {
  const el = document.createElement('div');
  el.className = `piece ${colorOf(p)}${p === p.toUpperCase() ? ' king' : ''}`;
  el.dataset.idx = idx;
  el.style.transform = posOf(idx);
  return el;
}

function renderPieces(prevBoard, move) {
  if (prevBoard && move) app.game.d3hint = move.path; // the 3D board hops the piece along this path
  const layer = $('#pieces');
  layer.innerHTML = '';
  const board = app.game.state.board;
  const to = move ? squareToIndex(move.to) : -1;
  for (let i = 0; i < 100; i++) {
    if (!board[i]) continue;
    const el = pieceEl(board[i], i);
    if (i === to && prevBoard) {
      // slide along the path, one hop at a time
      const path = move.path.map(squareToIndex);
      el.style.transform = posOf(path[0]);
      el.style.transition = 'none';
      layer.appendChild(el);
      requestAnimationFrame(() => {
        el.style.transition = '';
        path.slice(1).forEach((sq, k) => setTimeout(() => (el.style.transform = posOf(sq)), k * 190));
      });
      continue;
    }
    layer.appendChild(el);
  }
  if (prevBoard && move?.captures?.length) {
    move.captures.map(squareToIndex).forEach((i, k) => {
      if (!prevBoard[i]) return;
      const ghost = pieceEl(prevBoard[i], i);
      layer.appendChild(ghost);
      setTimeout(() => ghost.classList.add('gone'), 150 + (k + 1) * 190);
    });
  }
}

function renderBoardMarks() {
  const g = app.game;
  const moves = movesNow();
  const last = g.state.lastMove;
  const lastSet = new Set(last ? [squareToIndex(last.from), squareToIndex(last.to)] : []);
  const mine = g.sel ? moves.filter((m) => m.from === g.sel && g.via.every((v) => m.path.slice(1, -1).includes(v))) : [];
  const dests = new Map(mine.map((m) => [squareToIndex(m.to), m.captures.length > 0]));
  const vias = new Set();
  if (g.ambiguous) for (const m of mine) if (m.to === g.ambiguous) m.path.slice(1, -1).forEach((s) => vias.add(squareToIndex(s)));
  for (const cell of document.querySelectorAll('.cell')) {
    const idx = Number(cell.dataset.idx);
    cell.classList.toggle('last', lastSet.has(idx));
    cell.classList.toggle('sel', g.sel != null && squareToIndex(g.sel) === idx);
    cell.classList.toggle('dest', dests.has(idx));
    cell.classList.toggle('cap', !!dests.get(idx));
    cell.classList.toggle('via', vias.has(idx));
  }
  // glow pieces that can move when nothing is selected (helps with forced captures)
  const movable = new Set(moves.map((m) => squareToIndex(m.from)));
  for (const el of document.querySelectorAll('.piece')) {
    el.classList.toggle('can', !g.sel && movable.has(Number(el.dataset.idx)) && movable.size <= 4);
  }
  // the 3D board shows the same position and hints
  const rc = (idx) => { const d = displayIndex(idx); return [Math.floor(d / 10), d % 10]; };
  const list = [];
  g.state.board.forEach((p, i) => { if (p) list.push({ r: rc(i)[0], c: rc(i)[1], type: p === p.toUpperCase() ? 'king' : 'man', color: colorOf(p) }); });
  const hint = g.d3hint ? { path: g.d3hint.map((sq) => rc(squareToIndex(sq))) } : null;
  g.d3hint = null;
  draft3d({
    flip: flip(), list, hint,
    marks: {
      sel: g.sel != null ? rc(squareToIndex(g.sel)) : null, last: [...lastSet].map(rc), vias: [...vias].map(rc),
      dests: [...dests.keys()].map(rc), caps: [...dests].filter(([, cap]) => cap).map(([i]) => rc(i)),
      can: !g.sel && movable.size <= 4 ? [...movable].map(rc) : [],
    },
  });
}

// The 3D draughts board (loaded the first time a game is shown). Without WebGL the flat board stays.
const d3 = { view: null, loading: null, failed: false, last: null };
function draft3d(data) {
  d3.last = data;
  if (d3.failed) return;
  if (d3.view) return d3.view.set(data);
  d3.loading ||= sure(() => import('/versusx/board3d.js'))
    .then((m) => m.createBoard3d($('#draft3d'), {
      n: 10,
      onTap: (r, c) => { if (app.game?.game !== 'draft') return; const d = r * 10 + c; onCellTap(flip() ? 99 - d : d); },
    }))
    .then((v) => {
      d3.view = v;
      d3.failed = !v;
      $('.boardWrap').classList.toggle('is3d', !!v);
      if (v && d3.last) v.set(d3.last);
    })
    .catch((e) => { console.warn('3D draughts unavailable', e); d3.failed = true; $('.boardWrap').classList.remove('is3d', 'wait3d'); });
}

function render(prevBoard, move) {
  const g = app.game;
  if (!g) return;
  const own = { blackjack: renderBJ, whot: renderWhot, jackpot: renderJackpot, connect4: renderC4, wordhunt: renderWH, archery: renderAR, racing: renderRacing, ...NEW_RENDER, ...DUEL_RENDER, ...ARCADE_RENDER }[g.game];
  if (own) own();
  else renderDraughts(prevBoard, move);
  renderFeed();
  updateActions(g);
}

// The buttons under every game. During play: Resign (two players only). After: Result and Exit.
function updateActions(g) {
  const r = $('#resignBtn');
  if (g.ended) {
    r.textContent = 'Exit';
    r.disabled = false;
    r.classList.remove('hidden', 'danger');
  } else {
    const big = (g.sides || []).length > 2;
    r.textContent = g.practice ? 'Leave' : g.game === 'racing' && big ? 'Quit race' : big ? 'Leave' : 'Resign';
    r.disabled = false;
    r.classList.add('danger');
    r.classList.remove('hidden'); // a bigger table can't stop for one player, but you can always get up from it
  }
  $('#resultBtn').classList.toggle('hidden', !(g.ended && g.result));
  r.classList.toggle('word', !!g.ended); // on phones the row is icons; Exit is spelled out
  showSocialButtons(g);
}

function renderDraughts(prevBoard, move) {
  const g = app.game;
  // a forced move from a single piece: preselect it
  const moves = movesNow();
  if (!g.sel && moves.length && moves.every((m) => m.from === moves[0].from) && moves[0].captures.length) g.sel = moves[0].from;
  renderPieces(prevBoard, move);
  renderBoardMarks();
  renderBars();
  const st = $('#status');
  const must = moves.length && moves[0].captures.length;
  st.className = 'status' + (must ? ' must' : '');
  st.textContent = g.ended ? 'Game over'
    : myTurn() ? (must ? `You must capture${moves[0].captures.length > 1 ? ` ${moves[0].captures.length} pieces` : ''}` : 'Your move')
    : g.mode === 'bot' ? 'Computer is thinking…' : 'Waiting for opponent…';
  if (!g.ended) $('#resignBtn').textContent = g.mode === 'bot' || g.practice ? 'Leave' : 'Resign';
  renderPot();
  $('#resignBtn').disabled = g.ended;
  showSocialButtons(g);
}

function renderFeed() {
  const g = app.game, el = $('#feed');
  if (!g) return;
  if (g.game === 'racing') el.innerHTML = racingFeed(g);
  else if (ARCADE.has(g.game)) el.innerHTML = arcadeFeed(g);
  else if (DUELS.has(g.game)) el.innerHTML = duelFeed(g);
  else if (NEW_RENDER[g.game]) {
    el.innerHTML = newFeed(g);
    if (g.game === 'chess') el.scrollTop = el.scrollHeight;
  } else if (g.game === 'draft') {
    const note = (m) => `${m.from}${m.captures?.length ? 'x' : '-'}${m.to}`;
    const rows = [];
    for (let i = 0; i < g.moveList.length; i += 2) {
      rows.push(`<div class="row2"><span class="n">${i / 2 + 1}.</span><span>${note(g.moveList[i])}</span><span>${g.moveList[i + 1] ? note(g.moveList[i + 1]) : ''}</span></div>`);
    }
    el.innerHTML = `<h4>Moves</h4>${rows.join('') || '<p class="empty">White to start.</p>'}`;
    el.scrollTop = el.scrollHeight;
  } else if (g.game === 'whot') {
    const lines = [...g.state.log].reverse().map((e) => `<div class="line">${esc(logLine(e, g))}</div>`);
    el.innerHTML = `<h4>Table</h4>${lines.join('') || '<p class="empty">First card is down. Match the shape or the number.</p>'}
      <h4 style="margin-top:10px">Specials</h4><p class="empty">1 Hold on · 8 Suspension · 2 Pick two · ${fivePlain(g) ? '5 is a plain card' : '5 Pick three'} · 14 General market · 20 Whot</p>`;
  } else if (g.game === 'connect4') {
    const col = (m) => 'abcdefg'[m.col];
    const rows = [];
    for (let i = 0; i < g.moveList.length; i += 2) {
      rows.push(`<div class="row2"><span class="n">${i / 2 + 1}.</span><span>${col(g.moveList[i])}</span><span>${g.moveList[i + 1] ? col(g.moveList[i + 1]) : ''}</span></div>`);
    }
    el.innerHTML = `<h4>Moves</h4>${rows.join('') || '<p class="empty">Red starts. Tap a column to drop a disc.</p>'}`;
    el.scrollTop = el.scrollHeight;
  } else if (g.game === 'wordhunt') {
    const st = g.state, opp = opponents(g)[0];
    const list = (words) => words.map((w) => `<div class="line">${esc(w.toUpperCase())} <span class="muted">+${whPoints(w.length)}</span></div>`).join('');
    el.innerHTML = `<h4>Your words (${st.found.length})</h4>${list([...st.found].reverse()) || '<p class="empty">Swipe across touching letters. 3+ letters.</p>'}
      ${st.reveal ? opponents(g).map((x) => `<h4 style="margin-top:10px">${esc(nameOf(g, x))}'s words (${st.reveal[x].length})</h4>${list(st.reveal[x])}`).join('') : ''}`;
  } else if (g.game === 'archery') {
    const st = g.state, opp = opponents(g)[0];
    const lines = st.shots[g.you].map((s, i) => `<div class="line">End ${i + 1}: you <b>${s.score}</b> · ${esc(nameOf(g, opp))} <b>${st.shots[opp][i]?.score ?? '–'}</b></div>`);
    el.innerHTML = `<h4>Ends</h4>${lines.join('') || `<p class="empty">${st.arrows} arrows each. Press and hold to draw, move to aim, let go to shoot.</p>`}
      <h4 style="margin-top:10px">Tips</h4><p class="empty">Aim into the wind: the arrow drifts the way the wind arrow points. The sight sways while you hold; let go when it crosses the middle.</p>`;
  } else if (g.game === 'jackpot') {
    const lines = [...g.state.events].reverse().map((e) => `<div class="line">${esc(jpEventText(e, g))}</div>`);
    el.innerHTML = `<h4>Table news</h4>${lines.join('') || '<p class="empty">Collect four of a kind, then send your team signal.</p>'}
      <h4 style="margin-top:10px">How it works</h4>
      <p class="empty">Everyone passes one card each round. Got four alike? Send your secret signal. Your partner must shout Jackpot within 20 seconds. Spot an opponent signalling? Suspect them. Wrong calls cost a point.</p>`;
  } else if (g.game === 'blackjack') {
    const lines = g.rounds.map((r) => `<div class="line">Round ${r.round}: ${r.pts > 0 ? `<span class="win">+${r.pts} you</span>` : r.pts < 0 ? `<span class="loss">${r.pts} you</span>` : 'push'}</div>`);
    el.innerHTML = `<h4>Rounds</h4>${lines.join('') || `<p class="empty">Round 1 of ${g.state.rounds}. Closest to 21 wins.</p>`}`;
  }
}

function count(side) {
  return app.game.state.board.filter((p) => colorOf(p) === side).length;
}

// ---------- blackjack table ----------
const RED = new Set(['♥', '♦']);
function bjTotal(cards) {
  let sum = 0, aces = 0;
  for (const c of cards) {
    const r = c.slice(0, -1);
    sum += r === 'A' ? 11 : ['J', 'Q', 'K'].includes(r) ? 10 : Number(r);
    if (r === 'A') aces++;
  }
  while (sum > 21 && aces--) sum -= 10;
  return sum;
}
const cardHtml = (c) => (c
  ? `<div class="pc ${RED.has(c.slice(-1)) ? 'red' : ''}"><span>${c.slice(0, -1)}</span><span class="suit">${c.slice(-1)}</span></div>`
  : '<div class="pc back"></div>');

function handHtml(h, { mine, active, reveal }) {
  const cards = reveal || mine ? h.cards : h.cards.map((c, i) => (i === 0 ? c : null));
  const t = reveal || mine ? bjTotal(h.cards) : null;
  let tag = '';
  if (t != null) {
    const natural = h.cards.length === 2 && t === 21 && !h.fromSplit;
    tag = t > 21 ? '<span class="handTag bust">Bust</span>'
      : natural ? '<span class="handTag bj21">Blackjack!</span>'
      : `<span class="handTag">${t}</span>`;
  } else {
    tag = `<span class="handTag">${h.done ? 'Done ✓' : 'Thinking…'}</span>`;
  }
  return `<div class="bjHand ${active ? 'active' : ''}"><div class="cardRow">${cards.map(cardHtml).join('')}</div>
    <div>${tag}${h.doubled ? ' <span class="handTag">×2</span>' : ''}</div></div>`;
}

let revealTimer;
// everyone else's hands, each under their name (1v1: just the opponent's)
function bjOthers(g, handsOf, opts) {
  const opps = opponents(g);
  return opps.map((x) => `<div class="bjSeat">${opps.length > 1 ? `<small>${esc(nameOf(g, x))}</small>` : ''}${(handsOf[x] || []).map((h) => handHtml(h, opts)).join('')}</div>`).join('');
}

// The 3D table: your hands lie in front of you, everyone else's across the felt. Each card keeps its key
// for the whole round, so a hidden card flips over at the reveal and a new round deals fresh cards.
const coarseSmall = () => innerWidth < 1024;
const tallPhone = () => innerWidth < 600 && innerHeight > innerWidth;
function bj3d(g, handsOf, { reveal = false, active = -1 } = {}) {
  const st = g.state, round = reveal ? st.lastRound?.round ?? st.round : st.round, groups = [];
  const mine = handsOf[g.you] || [], tall = tallPhone();
  mine.forEach((h, i) => {
    const total = h.total ?? (h.cards.every(Boolean) ? bjTotal(h.cards) : null);
    groups.push({
      id: `me${i}`, pose: 'flat', x: (i - (mine.length - 1) / 2) * (tall ? 3.2 : 2.6), z: tall ? 2.5 : 2.25, spread: tall ? (mine.length > 1 ? 0.5 : 0.8) : mine.length > 1 ? 0.5 : 0.7, scale: tall ? (mine.length > 1 ? 1.25 : 1.65) : mine.length > 1 ? 1.15 : 1.4,
      ...(tall ? { labelAt: [(i - (mine.length - 1) / 2) * 3.2, 4.35] } : {}),
      label: `${i === active ? '▶ ' : ''}You${mine.length > 1 ? ` (hand ${i + 1})` : ''}${total != null ? ` · ${total}` : ''}${h.doubled ? ' · ×2' : ''}`,
      labelColor: total > 21 ? '#ff8da1' : total === 21 ? '#ffd23f' : '#ffffff',
      cards: h.cards.map((c, j) => ({ key: `${g.you}:${round}:${i}:${j}`, card: c, hi: reveal && total === 21 })),
    });
  });
  const others = opponents(g);
  others.forEach((side, k) => {
    const hands = handsOf[side] || [], cx = (k - (others.length - 1) / 2) * (tall ? (others.length > 2 ? 2.5 : 3.2) : others.length > 2 ? 2.9 : 3.4);
    hands.forEach((h, i) => {
      const shown = h.cards.every(Boolean), total = shown ? bjTotal(h.cards) : null;
      const waiting = !reveal && (st.waiting || []).includes(side);
      groups.push({
        id: `${side}${i}`, pose: 'flat', x: cx + (i - (hands.length - 1) / 2) * 1.5, z: tall ? -2 : -1.75, spread: 0.36, scale: tall && others.length === 1 ? 1.4 : 1,
        label: i ? '' : `${nameOf(g, side)}${total != null ? ` · ${total}` : waiting ? ' · …' : ' · ✓'}`,
        labelAt: [cx, (others.length > 2 && k % 2 ? -3.45 : -2.85) - (tall ? 0.75 : 0)], labelColor: total > 21 ? '#ff8da1' : '#ffffff', // stagger the names at a full table
        cards: h.cards.map((c, j) => ({ key: `${side}:${round}:${i}:${j}`, card: c })),
      });
    });
  });
  return view3d('blackjack', {
    table: '#bjTable',
    load: () => import('/versusx/cards3d.js').then((m) => m.createCardTable($('#bj3d'), { face: m.drawPlaying, printed: ['CANTBEATME 21', 'Closest to 21 wins'] })),
  }, { groups });
}

function renderBJ() {
  const g = app.game, st = g.state;
  renderBars();
  $('#bjRound').textContent = `Round ${Math.min(st.round, st.rounds)} of ${st.rounds}`;
  const lead = st.score[g.you];
  $('#bjScore').textContent = lead > 0 ? `You lead by ${lead}` : lead < 0 ? `Behind by ${-lead}` : 'Level';

  // a round just finished: show both hands face up for a moment
  const last = st.lastRound;
  if (last && last.round > (g.shownRound || 0)) {
    g.shownRound = last.round;
    g.rounds.push({ round: last.round, pts: last.points[g.you] });
    renderFeed();
    g.revealing = true;
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => { g.revealing = false; if (app.game === g) renderBJ(); }, 2800);
    const pts = last.points[g.you];
    sound(pts > 0 ? 'end' : 'move');
    $('#bjOpp').innerHTML = bjOthers(g, last.hands, { reveal: true });
    bj3d(g, last.hands, { reveal: true });
    $('#bjMe').innerHTML = last.hands[g.you].map((h) => handHtml(h, { reveal: true })).join('');
    $('#bjMid').innerHTML = `<div class="pts ${pts > 0 ? 'up' : pts < 0 ? 'down' : ''}">${pts > 0 ? '+' : ''}${pts}</div>
      <div>${pts > 0 ? 'You win the round' : pts < 0 ? 'You lose the round' : 'Push'}</div>`;
    for (const b of document.querySelectorAll('[data-bj]')) b.disabled = true;
    $('#status').textContent = '';
    return;
  }
  if (g.revealing) return;

  const active = st.hands[g.you].findIndex((h) => !h.done);
  $('#bjOpp').innerHTML = bjOthers(g, st.hands, {});
  bj3d(g, st.hands, { active: st.actions.length ? active : -1 });
  $('#bjMe').innerHTML = st.hands[g.you].map((h, i) => handHtml(h, { mine: true, active: i === active && st.actions.length })).join('');
  const myGo = st.actions.length > 0 && !g.ended && !g.pending;
  $('#bjMid').textContent = g.ended ? '' : myGo ? (st.hands[g.you].length > 1 ? `Playing hand ${active + 1}` : '')
    : `Waiting for ${(st.waiting || opponents(g)).filter((x) => x !== g.you).map((x) => nameOf(g, x)).join(', ') || 'the others'}…`;
  for (const b of document.querySelectorAll('[data-bj]')) b.disabled = !myGo || !st.actions.includes(b.dataset.bj);
  $('#status').className = 'status';
  $('#status').textContent = g.ended ? 'Game over' : myGo ? 'Your move' : '';
  $('#resignBtn').textContent = 'Resign';
  $('#resignBtn').disabled = g.ended;
  showSocialButtons(g);
  renderPot();
}

// ---------- whot table ----------
const SHAPE_SVG = {
  circle: '<circle cx="50" cy="50" r="32"/>',
  triangle: '<polygon points="50,14 88,82 12,82"/>',
  cross: '<path d="M39 12h22v27h27v22H61v27H39V61H12V39h27z"/>',
  square: '<rect x="18" y="18" width="64" height="64"/>',
  star: '<polygon points="50,8 61,38 93,38 67,57 77,88 50,69 23,88 33,57 7,38 39,38"/>',
};
const svgShape = (shape) => `<svg viewBox="0 0 100 100" aria-hidden="true">${SHAPE_SVG[shape] || ''}</svg>`;
const SHAPE_NAME = { circle: 'Circle', triangle: 'Triangle', cross: 'Cross', square: 'Square', star: 'Star' };
const cardName = (card) => {
  const [shape, n] = card.split(':');
  return shape === 'whot' ? 'Whot 20' : `${SHAPE_NAME[shape]} ${n}`;
};

function whotCard(card, { can = false, big = false } = {}) {
  const [shape, n] = card.split(':');
  const face = shape === 'whot' ? '<span class="whotWord">WHOT</span>' : svgShape(shape);
  const tag = can ? 'button' : 'div';
  return `<${tag} class="wc ${big ? 'big' : ''} ${can ? 'can' : ''}" ${can ? `data-card="${card}"` : ''} aria-label="${cardName(card)}">
    <span class="n tl">${n}</span>${face}<span class="n br">${n}</span></${tag}>`;
}

const fivePlain = (g) => g?.state?.rules?.five === false; // house rule: 5 is a plain card
const SPECIAL = { 1: 'Hold on', 8: 'Suspension', 2: 'Pick two', 5: 'Pick three', 14: 'General market' };
function logLine(e, g) {
  const who = e.side === g.you ? 'You' : (g.sides || []).length > 2 ? nameOf(g, e.side) : 'They';
  if (e.action === 'market') return `${who} went to market`;
  if (e.action === 'picked') return `${who} picked ${e.count}`;
  if (e.action === 'block') return `${who} blocked it with ${cardName(e.card)}`;
  const n = Number(e.card.split(':')[1]);
  const extra = e.shape ? ` and asked for ${SHAPE_NAME[e.shape]}` : SPECIAL[n] && !(n === 5 && fivePlain(g)) ? ` · ${SPECIAL[n]}!` : '';
  return `${who} played ${cardName(e.card)}${extra}`;
}

// Whot call-outs: the special cards, semi-last and last card, check up
function whotCallouts(g, st) {
  if (g.whotPly == null) { g.whotPly = st.ply; g.whotCounts = { ...st.counts }; return; } // a resumed game: no replays
  const fresh = Math.min(st.log.length, st.ply - g.whotPly);
  const who = (side) => (side === g.you ? 'You' : nameOf(g, side));
  for (const e of fresh > 0 ? st.log.slice(-fresh) : []) {
    if (e.action === 'block') { callout('Blocked!'); continue; }
    if (e.action === 'market' || e.action === 'picked') { sound(e.count > 1 ? 'deal' : 'card'); continue; }
    if (e.action !== 'play') continue;
    const n = Number(e.card.split(':')[1]);
    if (n === 20) callout(`Whot! ${SHAPE_NAME[e.shape] || ''}`, `Whot! ${e.side === g.you ? 'I need' : 'They need'} ${SHAPE_NAME[e.shape] || ''}`);
    else if (n === 1) callout('Hold on!');
    else if (n === 2) callout('Pick two!');
    else if (n === 5 && !fivePlain(g)) callout('Pick three!');
    else if (n === 8) callout('Suspension!');
    else if (n === 14) callout('General market!');
    else sound('card');
  }
  for (const side of st.sides) {
    const was = g.whotCounts[side], is = st.counts[side];
    if (was > 2 && is === 2) callout(`${who(side)}: semi last card!`, 'Semi last card!');
    else if (was >= 2 && is === 1) callout(`${who(side)}: last card!`, 'Last card!');
  }
  if (st.result?.reason === 'checkup' && !g.saidCheckup) { g.saidCheckup = true; callout('Check up!'); }
  g.whotPly = st.ply;
  g.whotCounts = { ...st.counts };
}

function renderWhot() {
  const g = app.game, st = g.state;
  whotCallouts(g, st);
  renderBars();
  const myGo = st.turn === g.you && !g.ended && !g.pending;
  if (app.modal === 'shape' && !myGo) closeModal(); // time ran out while choosing
  const opps = opponents(g);
  $('#wOpp').innerHTML = opps.map((s) => {
    const n = st.counts[s];
    return `<div class="wSeat ${st.turn === s && !g.ended ? 'turn' : ''}">
      <div class="fan">${'<div class="wc back"><span></span></div>'.repeat(Math.min(n, opps.length > 1 ? 7 : 12))}</div>
      <b>${opps.length > 1 ? `${esc(nameOf(g, s))} · ` : ''}${n} card${n === 1 ? '' : 's'}${n === 1 ? ' · Last card!' : ''}</b></div>`;
  }).join('');
  $('#wMarketCount').textContent = st.market;
  document.querySelector('[data-whot=market]').disabled = !myGo;
  $('#wPile').innerHTML = whotCard(st.top, { big: true })
    + (st.request ? `<span class="wReq">${svgShape(st.request)} ${SHAPE_NAME[st.request]}</span>` : '');
  // the card that was just played flies onto the pile: up from your hand, or down from theirs
  const lastPlay = [...st.log].reverse().find((e) => e.card);
  if (g.lastTop && g.lastTop !== st.top && lastPlay) $('#wPile .wc').classList.add(lastPlay.side === g.you ? 'land' : 'landTop');
  g.lastTop = st.top;
  const playable = new Set(myGo ? st.playable : []);
  $('#wHand').innerHTML = st.hand.map((c) => whotCard(c, { can: playable.has(c) })).join('');

  const last = st.log[st.log.length - 1];
  let info = last ? esc(logLine(last, g)) : '';
  if (myGo && st.penalty) info = `${playable.size ? `<span class="warn">Block with a ${st.penalty.number}, or</span> ` : ''}<button class="btn wGo" data-whot="market">Pick up ${st.penalty.count}</button>`;
  else if (myGo && st.hand.length === 1 && !playable.size && st.hand.some((c) => (fivePlain(g) ? /^whot|:(1|2|8|14)$/ : /^whot|:(1|2|5|8|14)$/).test(c))) info = '<span class="warn">You can’t finish on an action card</span> <button class="btn wGo" data-whot="market">Go to market</button>';
  else if (myGo && st.request) info = `<span class="warn">Play a ${SHAPE_NAME[st.request]} or a Whot</span>`;
  else if (myGo && !playable.size) info = '<button class="btn wGo" data-whot="market">No match: go to market</button>';
  $('#wInfo').innerHTML = info;

  $('#status').className = 'status';
  $('#status').textContent = g.ended ? 'Game over' : myGo ? 'Your turn' : `${nameOf(g, st.turn)}'s turn`;
  $('#resignBtn').textContent = 'Resign';
  $('#resignBtn').disabled = g.ended || (g.sides || []).length > 2;
  // the 3D table shows the same thing
  whot3d({
    you: g.you, hand: st.hand, playable: [...playable], myGo, top: st.top, market: st.market, request: st.request, waiting: !!g.pending,
    pile: 54 - st.market - Object.values(st.counts).reduce((a, b) => a + b, 0), last: lastPlay ? { side: lastPlay.side, card: lastPlay.card } : null,
    opps: opps.map((s) => ({ side: s, name: nameOf(g, s), count: st.counts[s], turn: st.turn === s && !g.ended })),
  });
  showSocialButtons(g);
  renderPot();
}

// The 3D Whot table (loaded the first time a game is shown). Without WebGL the flat table stays.
const w3 = { view: null, loading: null, failed: false, last: null, id: null };
function whot3d(data) {
  if (w3.id !== app.game?.id) { w3.id = app.game?.id; w3.view?.reset(); }
  w3.last = data;
  if (w3.failed) return;
  if (w3.view) return w3.view.set(data);
  w3.loading ||= sure(() => import('/versusx/whot3d.js'))
    .then((m) => m.createWhot3d($('#whot3d'), {
      onPlay: (card) => whotPlay(card), onMarket: () => whotMove({ action: 'market' }),
      // a card that can't go now: say why instead of doing nothing
      onBlocked: (card) => {
        const g = app.game;
        if (!g || g.ended) return;
        if (g.state.turn !== g.you) return toast('Wait for your turn');
        if (g.pending) return toast('One moment…');
        toast(g.state.hand.length === 1 ? 'You can’t finish on an action card: go to market' : 'That card doesn’t match the pile. Play a matching shape or number, or go to market.');
      },
    }))
    .then((v) => {
      w3.view = v;
      w3.failed = !v;
      $('#whotTable').classList.toggle('is3d', !!v && wants3d('whot'));
      if (v) viewSwitch('whot', $('#whotTable'));
      if (v && w3.last) v.set(w3.last);
    })
    .catch((e) => { console.warn('3D Whot unavailable', e); w3.failed = true; $('#whotTable').classList.remove('is3d', 'wait3d'); });
}

// the money on the table, in tokens
function renderPot() {
  const g = app.game, pot = $('#pot');
  pot.classList.toggle('hidden', !g.stake);
  if (!g.stake) return;
  const total = g.stake.amount * (g.sides || ['w', 'b']).length;
  const prize = total - Math.floor((total * rakePct()) / 100);
  pot.innerHTML = `Pot <b>${esc(vx(total))}</b> · winner gets ${esc(vx(prize))} <small>${esc(usdHint(prize))}</small>`;
}

function whotMove(move) {
  const g = app.game;
  if (!g || g.game !== 'whot' || g.ended || g.pending || g.state.turn !== g.you) return;
  g.pending = move;
  sound('card');
  if (move.action === 'play' && g.state.playable.includes(move.card)) w3.view?.play(move.card);
  send({ type: 'move', matchId: g.id, move });
  if (move.action !== 'play') $('#wInfo').textContent = 'Drawing…';
}

function whotPlay(card) {
  if (card !== 'whot:20') return whotMove({ action: 'play', card });
  const g = app.game;
  if (!g || g.ended || g.pending || g.state.turn !== g.you) return toast(g?.pending ? 'One moment…' : 'Wait for your turn');
  if (g.state.hand?.length === 1) return toast("You can't finish on Whot 20: your last card must be a plain card");
  openModal('shape', `<h2>Whot! What do you need?</h2><p class="muted">The next player must play the shape you pick.</p>
    <div class="shapePick">${Object.keys(SHAPE_SVG).map((sh) => `<button data-shape="${sh}" aria-label="${SHAPE_NAME[sh]}">${svgShape(sh)}<b>${SHAPE_NAME[sh]}</b></button>`).join('')}</div>
    <button class="btn ghost" data-act="close">Play another card</button>`, 'must');
}

// ---------- jackpot table ----------
const JP_SHAPES = {
  ...SHAPE_SVG,
  heart: '<path d="M50 86 14 52a20 20 0 0 1 36-26 20 20 0 0 1 36 26z"/>',
  diamond: '<polygon points="50,8 86,50 50,92 14,50"/>',
  moon: '<path d="M62 10a40 40 0 1 0 28 66A34 34 0 0 1 62 10z"/>',
  bolt: '<polygon points="58,6 18,56 46,56 38,94 82,40 54,40"/>',
  drop: '<path d="M50 8C38 30 22 46 22 62a28 28 0 0 0 56 0C78 46 62 30 50 8z"/>',
  hex: '<polygon points="50,8 86,29 86,71 50,92 14,71 14,29"/>',
};
const JP_GESTURES = [
  { id: 'scratch', icon: '🤔', label: 'Scratch head' }, { id: 'yawn', icon: '🥱', label: 'Yawn' },
  { id: 'whistle', icon: '😗', label: 'Whistle' }, { id: 'drink', icon: '🥤', label: 'Sip drink' },
  { id: 'sneeze', icon: '🤧', label: 'Sneeze' }, { id: 'tap', icon: '👆', label: 'Tap table' },
  { id: 'stretch', icon: '🙆', label: 'Stretch' }, { id: 'eyes', icon: '👀', label: 'Look around' },
  { id: 'sigh', icon: '😮‍💨', label: 'Sigh' }, { id: 'fan', icon: '🥵', label: 'Fan yourself' },
];
const gestureOf = (id) => JP_GESTURES.find((x) => x.id === id) || { icon: '❔', label: id };

function jpEventText(e, g) {
  const n = (side) => (side === g.you ? 'You' : nameOf(g, side));
  switch (e.type) {
    case 'jackpot': return `🎉 ${n(e.side)} called Jackpot for ${n(e.partner)}! Team ${e.team} +1`;
    case 'wrongJackpot': return `❌ ${n(e.side)} called Jackpot wrongly. Team ${e.team} −1`;
    case 'caught': return `🕵️ ${n(e.side)} caught ${n(e.target)}! Their hand is thrown away`;
    case 'falseAlarm': return `😬 ${n(e.side)} suspected ${n(e.target)} wrongly. Team ${e.team} −1`;
    case 'redeal': return '🔄 New hands dealt';
    case 'tooLate': return `⏱️ ${n(e.side)} called just after new hands were dealt: too late, no penalty`;
    case 'market': return e.auto ? '🔁 Everyone passed that card on: it went to the market and a new card came out' : `🔁 Everyone passed that card on: ${n(e.side)} changed it at the market`;
    default: return e.type;
  }
}

const jpRank = (card) => card.slice(0, -1);
function jcard(card, { can = false, isNew = false, match = false } = {}) {
  const tag = can ? 'button' : 'div', suit = card.slice(-1);
  return `<${tag} class="pc jc ${RED.has(suit) ? 'red' : ''} ${can ? 'can' : ''} ${isNew ? 'new' : ''} ${match ? 'match' : ''}" ${can ? `data-jcard="${card}"` : ''} aria-label="${card}">
    <span>${jpRank(card)}</span><span class="suit">${suit}</span></${tag}>`;
}

// The 3D Jackpot table: your hand in front of you, everyone else round the table, the deck in the middle.
// One card moves at a time: the player holding five passes one to the next seat round the table.
const TEAM_COL = { A: '#c8ff3d', B: '#ff8fa3', C: '#7dd3fc', D: '#fcd34d' }; // the same as the badges (.team)
// 'Computer 4' -> C4, 'Ada Lovelace' -> AL
const seatInitial = (n) => { const w = String(n).trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w.at(-1)[0] : w[0].slice(0, 2)).toUpperCase(); };
function jackpot3d(g, st, { canPass, match }) {
  const order = opponents(g); // the player I pass to first
  const sides = st.sides, narrow = tallPhone(), RX = narrow ? 2.75 : 3.6, RZ = narrow ? 3.7 : 3.4;
  // where a new card comes from: the player who passed it (my own hand is the group 'me'), or the market
  const prevOf = (side) => (st.lastPass?.to === side && !st.lastPass.fresh ? (st.lastPass.from === g.you ? 'me' : st.lastPass.from) : 'pile');
  const fresh = g.jp3dRound == null || st.round < g.jp3dRound || st.events.some((e) => e.type === 'redeal' && e.at > (g.jp3dAt || 0));
  g.jp3dRound = st.round; g.jp3dAt = Math.max(g.jp3dAt || 0, ...st.events.map((e) => e.at || 0));
  // my cards keep their places: a card I pass leaves a gap, and the card I get fills it, so only one card
  // ever moves (the passed one, flying from seat to seat)
  const SLOTS = Math.max(5, st.hand.length);
  const place = fresh ? [] : (g.jpSlots || []).map((c) => (c && st.hand.includes(c) ? c : null));
  for (const c of st.hand) if (!place.includes(c)) { const k = place.findIndex((x, i) => !x && i < SLOTS); k >= 0 ? (place[k] = c) : place.push(c); }
  g.jpSlots = place;
  const groups = [{
    id: 'me', pose: 'hand', x: 0, z: narrow ? 3.9 : 3.5, spread: narrow || coarseSmall() ? 1.2 : 0.85, scale: narrow || coarseSmall() ? 1.28 : 1, slots: Math.max(SLOTS, place.length),
    cards: st.hand.map((c) => ({ key: c, card: c, slot: place.indexOf(c), can: canPass, quiet: true, hi: match.has(c), from: fresh ? 'pile' : prevOf(g.you) })),
  }];
  const gone = {};
  order.forEach((side, i) => {
    const a = -Math.PI / 2 - (Math.PI * (i + 0.5)) / order.length; // left, round the top, to the right
    const n = st.counts[side], passing = side === st.turn;
    groups.push({
      id: side, pose: 'seat', angle: a, x: Math.sin(a) * RX, z: Math.cos(a) * RZ,
      label: order.length > 3 ? seatInitial(nameOf(g, side)) + (side === st.partner ? ' ★' : '') : `${nameOf(g, side)}${side === st.partner ? ' ★' : ''}`, labelColor: TEAM_COL[st.teams[side]] || '#ffffff',
      slots: Math.max(5, n),
      cards: Array.from({ length: n }, (_, j) => ({ key: `${side}:${j}`, card: null, from: fresh ? 'pile' : prevOf(side) })),
    });
  });
  return view3d('jackpot', {
    table: '#jpTable',
    load: () => import('/versusx/cards3d.js').then((m) => m.createCardTable($('#jp3d'), {
      shoe: false, face: m.drawPlaying,
      onTap: (key) => jpMove({ action: 'pass', card: key }),
    })),
  }, { groups, gone, goneTo: 'pile', pile: st.pile, pileAt: [0, -0.2] });
}

function renderJackpot() {
  const g = app.game, st = g.state;
  renderBars();
  // news and gestures that arrived since the last update
  for (const e of st.events) {
    const key = `${e.type}:${e.at}`;
    if (g.seen.has(key)) continue;
    g.seen.add(key);
    if (e.type !== 'redeal') toast(jpEventText(e, g));
    sound(e.type === 'jackpot' ? 'end' : 'capture');
  }
  const fresh = [];
  for (const x of st.gestures) {
    const key = `${x.side}:${x.at}`;
    if (!g.seenGestures.has(key)) { g.seenGestures.add(key); fresh.push(x); }
  }

  const order = opponents(g); // passing order after you
  const teamPts = Object.entries(st.points).map(([t, p]) => `<span class="team ${t}">${t}</span> ${p}`).join(' · ');
  $('#jpRound').textContent = `Round ${st.round} · first to ${st.target}`;
  $('#jpScore').innerHTML = teamPts;
  $('#jpSeats').innerHTML = order.map((side, i) => {
    const partner = side === st.partner;
    const passing = side === st.turn;
    return `<div data-ini="${esc(seatInitial(nameOf(g, side)))}" class="jpSeat t${st.teams[side]} ${partner ? 'partner' : ''} ${passing ? 'turn' : ''}" data-side="${side}">
      ${i === 0 ? '<span class="order">you pass to ↓</span>' : ''}
      <span class="nm">${esc(nameOf(g, side))}</span>
      <small><span class="team ${st.teams[side]}">${st.teams[side]}</span> ${partner ? 'Partner' : ''} · ${st.counts[side]} cards${passing ? ' · passing…' : ''}</small>
      ${partner || g.ended ? '' : `<button class="suspect" data-suspect="${side}">Suspect</button>`}
    </div>`;
  }).join('');
  for (const x of fresh) {
    const seat = document.querySelector(`.jpSeat[data-side="${x.side}"]`) || (x.side === g.you ? $('#barBottom') : null);
    if (!seat) continue;
    const b = document.createElement('span');
    b.className = x.side === g.you ? 'bubble' : 'gest';
    b.textContent = x.side === g.you ? `${gestureOf(x.g).icon} ${gestureOf(x.g).label}` : gestureOf(x.g).icon;
    seat.appendChild(b);
    setTimeout(() => b.remove(), 3000);
  }

  $('#jpPileN').textContent = `Pile ${st.pile}`;
  const latest = st.events[st.events.length - 1];
  $('#jpNews').textContent = latest ? jpEventText(latest, g) : 'Collect four of the same number (four Kings) or the same shape (four ♥), then send your signal.';
  const sig = gestureOf(st.signal);
  $('#jpSignal').innerHTML = `Your team's secret signal: <b>${sig.icon} ${sig.label}</b> · keep it quiet`;
  // count numbers and shapes so the player can see a set forming (four of either wins)
  const counts = {};
  for (const c of st.hand) for (const k of [`r:${jpRank(c)}`, `s:${c.slice(-1)}`]) counts[k] = (counts[k] || 0) + 1;
  const best = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === best);
  const inTop = (c) => top.some((k) => (k[0] === 'r' ? `r:${jpRank(c)}` : `s:${c.slice(-1)}`) === k);
  const canPass = st.turn === g.you && !g.ended && !g.pending;
  // a card was passed: a soft card sound
  if (g.jpPasses != null && st.passes !== g.jpPasses) sound('card');
  g.jpPasses = st.passes;
  $('#jpHand').innerHTML = st.hand.map((c) => jcard(c, {
    can: canPass, isNew: c === st.incoming, match: best >= 3 && inTop(c),
  })).join('');
  jackpot3d(g, st, { canPass, match: new Set(best >= 3 ? st.hand.filter(inTop) : []) });
  const four = best >= 4 && !g.ended;
  $('#jpInfo').innerHTML = g.ended ? ''
    : four ? `<div class="jpFour">You have four! Tap ${esc(sig.icon)} ${esc(sig.label)} below so your partner calls Jackpot</div>`
    : canPass ? `Your turn. New card <b>${esc(st.incoming)}</b> ${!st.lastPass ? 'from the market' : st.lastPass.fresh ? 'from the market (everyone passed the last one on)' : `from ${esc(nameOf(g, st.lastPass.from))}`}. Tap a card to pass it to ${esc(nameOf(g, order[0]))}
      ${st.canMarket ? `<br><button class="btn small" data-jpmarket="1">Everyone passed ${esc(st.incoming)} on: change it at the market</button>` : ''}`
    : '';
  $('#jpGestures').innerHTML = JP_GESTURES.map((x) => `<button data-gesture="${x.id}" class="${x.id === st.signal ? 'mine' : ''} ${four && x.id === st.signal ? 'go' : ''}" title="${x.label}" aria-label="${x.label}">${x.icon}</button>`).join('');
  $('#jpCall').disabled = g.ended;
  const nextSeat = st.sides[(st.sides.indexOf(st.turn) + 1) % st.sides.length];
  $('#status').className = `status ${canPass ? 'turnNow' : ''}`;
  $('#status').textContent = g.ended ? 'Game over' : canPass ? 'Your turn: tap a card to pass' : `${nameOf(g, st.turn)} is passing to ${nextSeat === g.you ? 'you' : nameOf(g, nextSeat)}…`;

  showSocialButtons(g);
  renderPot();
}

function jpMove(move) {
  const g = app.game;
  if (!g || g.game !== 'jackpot' || g.ended) return;
  if (move.action === 'pass') {
    if (g.pending || g.state.turn !== g.you) return;
    g.pending = move;
    sound('card');
    // the card leaves your hand now; where it lands comes with the server's answer
    const st = g.state, hand = st.hand.filter((c) => c !== move.card), next = st.sides[(st.sides.indexOf(g.you) + 1) % st.sides.length];
    if (hand.length < st.hand.length) { ahead(g, { ...st, hand, counts: { ...st.counts, [g.you]: hand.length, [next]: st.counts[next] + 1 }, turn: next, lastPass: { ...st.lastPass, from: g.you, to: next, fresh: false } }, move); g.jpPasses = null; renderJackpot(); }
  }
  send({ type: 'move', matchId: g.id, move });
}

function bjAction(action) {
  const g = app.game;
  if (!g || g.game !== 'blackjack' || g.ended || g.pending || !g.state.actions.includes(action)) return;
  g.pending = action;
  sound(action === 'stand' ? 'move' : 'card');
  for (const b of document.querySelectorAll('[data-bj]')) { b.disabled = true; b.classList.toggle('sent', b.dataset.bj === action); }
  send({ type: 'move', matchId: g.id, move: { action } });
}

function renderBars() {
  const g = app.game;
  const opps = opponents(g);
  const pending = (side) => (TIMED.has(g.game) ? false : g.clock?.decision ? !!g.clock.pending?.[side] : g.state.turn === side);
  const detail = (side) => (g.game === 'blackjack' ? `${g.state.score[side] > 0 ? '+' : ''}${g.state.score[side]} pts`
    : g.game === 'whot' ? `${g.state.counts[side]} cards` : g.game === 'jackpot' ? `Team ${g.state.teams[side]}`
    : g.game === 'connect4' ? C4_NAMES[c4Colour(g.state, side)]
    : g.game === 'chess' ? (side === 'w' ? 'White' : 'Black')
    : g.game === 'ludo' ? `${(g.state.colors?.[side] || [g.state.quarter[side]]).map((q) => ['Red', 'Green', 'Yellow', 'Blue'][q]).join(' + ')} · ${g.state.tokens[side].filter((p) => p === 56).length}/${g.state.tokens[side].length} home`
    : g.game === 'pool' ? (g.state.groups ? (g.state.groups[side] === 'solids' ? 'Solids' : 'Stripes') : 'Open table')
    : g.game === 'tanks' ? `${(g.shown?.hp || g.state.hp)[side]} health`
    : g.game === 'racing' ? racingDetail(g, side)
    : ['wordhunt', 'archery', 'hoops', 'wordduel', 'picture', 'crossword', 'pieces'].includes(g.game) ? `${g.state.scores[side]} pts`
    : ARCADE.has(g.game) ? arcadeDetail(g, side)
    : g.game === 'rps' ? `Best of ${g.state.target * 2 - 1}`
    : g.game === 'numduel' ? (g.state.phase === 'pick' ? (g.state.hidden[side] ? 'Number hidden' : 'Hiding a number…') : many(g.state.guesses[side].filter((x) => x.n != null).length, 'guess', 'guesses'))
    : `${count(side)} pieces`);
  $('#barTop').classList.toggle('multi', opps.length > 1);
  if (opps.length > 1) {
    $('#barTop').classList.remove('turn');
    $('#barTop').innerHTML = opps.map((side) => {
      const p = g.players[side] || {};
      const on = g.online?.[side] !== false;
      return `<div class="seat ${!g.ended && pending(side) ? 'turn' : ''}" data-side="${side}">
        <b><span class="dot ${on ? 'on' : ''}"></span>${esc(p.name)}</b><small>${esc(detail(side))}</small>
        <div class="clock" data-side="${side}"></div></div>`;
    }).join('');
  }
  for (const [el, side] of (opps.length > 1 ? [[$('#barBottom'), g.you]] : [[$('#barTop'), opps[0]], [$('#barBottom'), g.you]])) {
    const p = g.players[side] || {};
    const rating = p.bot ? 'Computer' : p.rating != null ? `${p.rating}${p.provisional ? '?' : ''}` : '';
    const on = g.online?.[side] !== false;
    el.classList.toggle('turn', !g.ended && pending(side));
    el.innerHTML = `
      <span class="disc ${g.game === 'draft' || g.game === 'chess' ? side : g.game === 'connect4' ? `c4${c4Colour(g.state, side)}` : 'none'}"></span>
      ${p.avatar ? avatarHtml(p, 30) : ''}<div class="who"><b>${esc(p.name)}${voiceIcon(g, side)}</b>
        <small>${g.mode === 'online' ? `<span class="dot ${on ? 'on' : ''}"></span>` : ''}${esc(rating)}${(g.game === 'chess' && chessTaken(g.state, side)) || ` · ${esc(detail(side))}`}</small></div>
      ${g.mode === 'online' && !g.clock?.realtime && !TIMED.has(g.game) ? `<div class="clock" data-side="${side}"></div>` : ''}`;
  }
  tickClocks();
  // your turn just came round: a short buzz on phones
  const mine = !g.ended && g.mode === 'online' && pending(g.you);
  if (mine && g.wasMine === false && !document.hidden) { try { navigator.vibrate?.(25); } catch {} }
  g.wasMine = mine;
}
// the on-screen keyboard shrinks the game instead of covering it
if (window.visualViewport) {
  const fitView = () => document.documentElement.style.setProperty('--gvh', `${Math.round(visualViewport.height)}px`);
  visualViewport.addEventListener('resize', fitView);
  addEventListener('orientationchange', () => setTimeout(fitView, 250));
  fitView();
}

const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const ROUND_GAMES = new Set(['rps', 'archery', 'wordhunt', 'hoops', 'blackjack', 'picture', 'knockout']); // everyone decides at once
function tickClocks() {
  const g = app.game;
  if (!g || g.mode !== 'online' || !g.clock) return;
  for (const el of document.querySelectorAll('.clock')) {
    const side = el.dataset.side;
    if (g.clock.decision) {
      const left = g.clock[side] - (performance.now() - g.clockAt);
      const on = !g.ended && g.clock.pending?.[side];
      // a tick means "done, waiting for the others"; when it's simply someone else's turn, no clock at all
      const waits = !on && !g.ended && Object.entries(g.clock.pending || {}).some(([s, v]) => v && s !== side) && g.state.turn && g.state.turn !== side && ROUND_GAMES.has(g.game);
      el.textContent = on ? `${Math.max(0, Math.ceil(left / 1000))}s` : waits ? '✓' : '';
      el.classList.toggle('idle', !on);
      el.classList.toggle('low', !g.ended && g.clock.pending?.[side] && left < 8000);
      continue;
    }
    let ms = g.clock[side];
    if (g.clock.running && !g.ended && g.clock.turn === side) ms -= performance.now() - g.clockAt;
    el.textContent = g.clock.running && !g.ended && ms < 20_000 ? `0:${(Math.max(0, ms) / 1000).toFixed(1).padStart(4, '0')}` : fmt(ms); // the last seconds in tenths
    el.classList.toggle('low', ms < 20000 && g.clock.running);
  }
}
setInterval(tickClocks, 200);

function showEmote(side, id) {
  const e = EMOTES.find((x) => x.id === id);
  if (e) showBubble(side, e.text);
}

// a speech bubble over the player who said something
function showBubble(side, text) {
  const g = app.game;
  const bar = side === g.you ? $('#barBottom')
    : (document.querySelector(`#barTop .seat[data-side="${side}"]`) || document.querySelector(`.jpSeat[data-side="${side}"]`) || $('#barTop'));
  if (!bar) return;
  bar.querySelector('.bubble')?.remove();
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = text.length > 60 ? text.slice(0, 57) + '…' : text;
  bar.appendChild(b);
  setTimeout(() => b.remove(), 3500);
}

// ---------- modals ----------
// Wallet, profile, friends, rankings and invites are full pages (with Back); the rest are pop-up sheets.
const PAGES = new Set(['wallet', 'profile', 'friends', 'leaderboard', 'referral']);
function openModal(name, html, cls = '') {
  if (PAGES.has(name)) {
    if (app.screen !== 'page') app.pageFrom = app.screen;
    app.modal = name; app.page = name;
    $('#modal').classList.add('hidden');
    $("#pageSheet").className = `sheet pageSheet ${cls}`;
    $('#pageSheet').innerHTML = html;
    if (app.screen !== 'page') show('page');
    return;
  }
  app.modal = name; app.modalAt = performance.now();
  $('#sheet').className = `sheet ${cls}`;
  $('#sheet').innerHTML = html;
  $('#modal').classList.remove('hidden');
}
function closeModal() {
  app.linking = false;
  // closing a full page goes back to where you were; closing a pop-up over a page returns to the page
  if (app.screen === 'page' && PAGES.has(app.modal)) { app.modal = null; app.page = null; return show(app.pageFrom && app.pageFrom !== 'page' ? app.pageFrom : 'home', { back: true }); }
  app.modal = app.screen === 'page' ? app.page : null;
  $('#modal').classList.add('hidden');
  markNav(app.screen === 'home' ? 'home' : '');
}

function resultInfo() {
  const g = app.game, r = g.result;
  const winners = r.winners || (r.winner ? [r.winner] : []);
  const outcome = r.reason === 'aborted' ? 'aborted' : !winners.length ? 'draw' : winners.includes(g.you) ? 'win' : 'loss';
  const change = r.ratingChange?.[g.you];
  return { outcome, change, delta: change ? change.after - change.before : null };
}

// The final results, game by game: one row per player (or team) with what decided it.
// Rows: { who, value, detail, best }. Shown one after another before the winner is announced.
function finalResults(g) {
  const st = g.state, winners = new Set(g.result.winners || (g.result.winner ? [g.result.winner] : []));
  const seats = [g.you, ...opponents(g)].filter(Boolean);
  const name = (s) => (s === g.you ? 'You' : nameOf(g, s));
  const row = (s, value, detail = '') => ({ who: name(s), value, detail, best: winners.has(s) });
  switch (g.game) {
    case 'jackpot': {
      const teams = Object.keys(st.points);
      return teams.map((t) => {
        const members = st.sides.filter((s) => st.teams[s] === t);
        const hands = st.reveal ? members.map((s) => `${esc(name(s))}: ${(st.reveal[s] || []).map((c) => `<span class="miniCard ${RED.has(c.slice(-1)) ? 'red' : ''}">${c}</span>`).join('')}`).join('<br>') : '';
        return { who: `Team ${t} · ${members.map(name).join(' & ')}`, value: `${st.points[t]} Jackpot${st.points[t] === 1 ? '' : 's'}`, detail: hands, best: members.some((s) => winners.has(s)), html: true };
      });
    }
    case 'blackjack': return seats.map((s) => row(s, `${st.score[s] > 0 ? '+' : ''}${st.score[s]} pts`, `${st.rounds} rounds`));
    case 'wordhunt': return seats.map((s) => row(s, `${st.scores[s]} pts`, (st.reveal?.[s] || []).length ? `${st.reveal[s].length} words: ${st.reveal[s].slice(0, 14).join(', ')}${st.reveal[s].length > 14 ? '…' : ''}` : 'no words'));
    case 'archery': return seats.map((s) => row(s, `${st.scores[s]} pts`, (st.shots?.[s] || []).map((x) => (typeof x === 'object' ? x.score ?? '' : x)).filter((x) => x !== '').join(' · ')));
    case 'hoops': return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.made?.[s] ?? 0} baskets`));
    case 'ludo': return seats.map((s) => row(s, `${st.tokens[s].filter((p) => p === 56).length}/${st.tokens[s].length} home`));
    case 'tanks': return seats.map((s) => row(s, `${Math.max(0, st.hp[s])} health`));
    case 'blocks': case 'bubbles': case 'knockout': case 'sea': return arcadeRows(g, row);
    case 'wordduel': return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.done.filter((d) => d.by === s).length} of ${st.total} words`));
    case 'picture': return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.past.filter((p) => p.by === s).length} of ${st.rounds} pictures`));
    case 'crossword': return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.words.filter((w) => w.by === s).length} of ${st.words.length} words${st.wrong[s] ? ` · ${st.wrong[s]} wrong` : ''}`));
    case 'pieces': return seats.map((s) => row(s, `${st.scores[s]} pts`, `${st.got[s].filter(Boolean).length} of ${st.clues.length} words${st.wrong[s] ? ` · ${st.wrong[s]} wrong` : ''}`));
    case 'rps': return seats.map((s) => row(s, `${st.wins[s]} won`, st.history.map((h) => ({ rock: '✊', paper: '✋', scissors: '✌️' })[h.picks[s]]).join(' ')));
    case 'numduel': return seats.map((s) => row(s, many(st.guesses[s].filter((x) => x.n != null).length, 'guess', 'guesses'), s === g.you ? `Your number: ${st.mine}` : `Their number: ${st.theirs ?? '?'}`));
    case 'pool': return seats.map((s) => {
      const grp = st.groups?.[s], left = grp ? st.balls.filter((b) => (grp === 'solids' ? b.n >= 1 && b.n <= 7 : b.n >= 9)).length : null;
      return row(s, grp ? `${7 - left}/7 potted` : 'open table', grp ? (grp === 'solids' ? 'Solids' : 'Stripes') : '');
    });
    case 'whot': return []; // Whot shows its own card count
    case 'draft': case 'chess': case 'connect4': return [];
    default: return [];
  }
}

function renderResult() {
  const g = app.game;
  if (!g?.result) return;
  const { outcome, change, delta } = resultInfo();
  const winners = g.result.winners || (g.result.winner ? [g.result.winner] : []);
  const bigTable = (g.sides || []).length > 2;
  const teamWin = g.game === 'jackpot' && winners.length ? `Team ${g.state.teams[winners[0]]}` : null;
  const title = {
    win: teamWin ? `${teamWin} won!` : 'You won!',
    loss: teamWin ? `${teamWin} won` : bigTable ? `${esc(winners.map((s) => nameOf(g, s)).join(' & '))} won` : 'You lost',
    draw: 'Draw', aborted: 'Match aborted',
  }[outcome];
  let why = g.practice && g.result.reason === 'aborted' && bigTable ? 'You left the table' : REASONS[g.result.reason] || g.result.reason;
  // Whot ended by count: show every hand and how it adds up (stars count double)
  let countHtml = '';
  if (g.result.reason === 'market-finished' && g.state.result?.totals) {
    const t = g.state.result.totals, reveal = g.state.reveal || {};
    const val = (c) => { const [sh, n] = c.split(':'); return sh === 'star' ? `${n}×2` : n; };
    countHtml = `<div class="countUp">${[g.you, ...opponents(g)].map((s) => `
      <div class="cuRow ${winners.includes(s) ? 'best' : ''}"><b>${s === g.you ? 'You' : esc(nameOf(g, s))}</b>
        <div class="cuCards">${(reveal[s] || []).map((c) => whotCard(c)).join('')}</div>
        <span class="cuSum">${(reveal[s] || []).map(val).join(' + ') || '0'} = <b>${t[s]}</b></span></div>`).join('')}
      <p class="muted">Lowest total wins. Stars count double.</p></div>`;
  }
  const ratingHtml = change
    ? `<p class="muted">Rating</p><p class="delta ${delta >= 0 ? 'up' : 'down'}">${change.before} → ${change.after} (${delta >= 0 ? '+' : ''}${delta})</p>`
    : outcome === 'aborted' ? '<p class="muted">No rating change</p>'
    : g.practice ? '<p class="muted">Practice game: no rating, no money</p>'
    : '<p class="muted">Friendly match: rating unchanged</p>';
  const st = g.result.stake;
  const share = st?.payout ? st.payout / Math.max(1, (st.winners || []).length) : 0;
  const moneyHtml = !st ? ''
    : st.unsettled ? '<p class="delta down">⚠️ Payment problem: the team has been alerted. Your wallet shows what really happened.</p>'
    : st.payout && (st.winners || []).includes(g.you) ? `<p class="money up">+${esc(vx(share - st.amount))}</p><small class="muted">${esc(usdHint(share - st.amount))}</small>`
    : st.payout ? `<p class="money down">−${esc(vx(st.amount))}</p>`
    : '<p class="muted">Refunded</p>';
  const emblem = { win: st?.payout ? '💰' : '🏆', loss: '😮‍💨', draw: '🤝', aborted: '⏹️' }[outcome];
  // first time: Game over, then the final results one row at a time, then the winner. Reopened: all at once.
  const rows = outcome === 'aborted' ? [] : finalResults(g);
  const staged = g.resultShown !== g.id;
  g.resultShown = g.id;
  const step = staged ? 0.28 : 0, start = staged ? 0.3 : 0;
  const countRows = countHtml ? 3 : 0;
  const winAt = start + (rows.length + countRows) * step + (staged ? 0.25 : 0);
  const rowsHtml = rows.length ? `<h3 class="frHead" style="animation-delay:${start}s">Final results</h3><div class="finalRows">${rows.map((r, i) => `
    <div class="fr ${r.best ? 'best' : ''}" style="animation-delay:${start + i * step}s">
      <b>${r.html ? r.who : esc(r.who)}</b><span class="frVal">${esc(r.value)}</span>
      ${r.detail ? `<small>${r.html ? r.detail : esc(r.detail)}</small>` : ''}</div>`).join('')}</div>` : '';
  if (staged && outcome === 'win') setTimeout(() => { if (app.modal === 'result') confetti(st?.payout ? 1.4 : 1); }, winAt * 1000);
  openModal('result', `
    ${outcome !== 'aborted' ? `<div class="gameOver ${staged ? 'staged' : ''}">Game over</div>` : ''}
    ${rowsHtml}
    ${countHtml ? `<div class="fr" style="animation-delay:${start}s">${countHtml}</div>` : ''}
    <div class="resultHead ${outcome} ${staged ? 'staged' : ''}" style="animation-delay:${winAt}s">
      <div class="emblem">${emblem}</div>
      <h2>${title}</h2>
      <p class="sub2">${esc(why)}${outcome === 'loss' ? ' · Shake it off: rematch?' : ''}</p>
      ${moneyHtml}
      ${ratingHtml}
    </div>
    ${h2hAfter(g)}
    ${followHtml(g)}
    <div class="resultGrid ${staged ? 'staged' : ''}" style="animation-delay:${winAt + 0.3}s">
      ${g.tourney ? '<button class="btn" data-act="bracket">🏆 Tournament bracket</button>' : `${rematchButton(g)}
      <button class="btn ghost" data-act="newOpponent">${g.practice ? 'Play a real person' : 'New opponent'}</button>`}
      ${g.game === 'knockout' && g.arc?.film?.length && arcadeView('knockout') ? '<button class="btn ghost" data-act="slowmo">🎬 Watch in slow motion</button>' : ''}
      ${outcome !== 'aborted' ? '<button class="btn wa" data-act="shareResult">Share result</button>' : ''}
      <div class="resLinks"><button data-act="rankings">Rankings</button><button data-act="close">See the ${['draft', 'connect4', 'chess', 'ludo'].includes(g.game) ? 'board' : 'table'}</button><button data-act="exit">Exit</button></div>
    </div>`, outcome === 'win' ? 'winSheet' : outcome === 'loss' ? 'lossSheet' : '');
}

// The rematch button says what it costs; without enough balance it offers a top-up instead.
function rematchButton(g) {
  if (g.practice) return '<button class="btn" data-act="rematch">Play again</button>';
  const who = opponents(g).length > 1 ? 'same table' : `with ${esc(nameOf(g, opponents(g)[0]))}`;
  const label = g.rematchOffered ? 'Accept rematch' : `Rematch ${who}`;
  if (!g.stake) return `<button class="btn" data-act="rematch">${label}</button>`;
  const short = app.wallet && app.wallet.balance < g.stake.amount;
  if (short) return `<button class="btn" data-act="topUpRematch">Top up to rematch · ${esc(vx(g.stake.amount))}</button>`;
  return `<button class="btn" data-act="rematch">${label} · ${esc(vx(g.stake.amount))}</button>`;
}

function renderLeaderboard(msg) {
  const rows = msg.rows.map((r, i) => `
    <tr class="${r.id === app.user?.id ? 'mine' : ''}">
      <td>${i + 1}</td><td>${esc(r.name)}</td>
      <td class="num">${r.rating}${r.provisional ? '?' : ''}</td>
      <td class="num">${r.wins}/${r.losses}/${r.draws}</td>
      <td class="num">${followBtn(r.id)}</td>
    </tr>`).join('');
  openModal('leaderboard', `
    <h2>🏆 ${esc(meta(msg.game).name)}</h2>
    <select class="selectBox lbGames" id="lbSel" aria-label="Game">${GAME_LIST.filter((g) => g.live).map((g) => `<option value="${g.id}" ${g.id === msg.game ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
    <p class="muted">Ranked ladder. ? = still settling (few games).</p>
    ${msg.rows.length ? `<table><tr><th>#</th><th>Player</th><th class="num">Rating</th><th class="num">W/L/D</th><th></th></tr>${rows}</table>`
      : '<p class="muted">No ranked games yet. Be the first.</p>'}
    <button class="btn ghost" data-act="close">Close</button>`);
}

// ---------- pictures ----------
// 24 ready-made pictures (an emoji on a coloured badge), or your own photo shrunk to a small square.
const AVATARS = ['🦁', '🐯', '🦊', '🐼', '🐨', '🐸', '🦄', '🐲', '🦅', '🐺', '🐵', '🐙', '⚽', '🏀', '🎯', '♟️', '🃏', '🎲', '🏆', '👑', '🔥', '⚡', '🚀', '💎'];
const AV_BG = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00897b', '#1e88e5', '#3949ab', '#8e24aa', '#d81b60', '#6d4c41', '#546e7a', '#2e7d32'];
function avatarHtml(u, size = 32) {
  const a = u?.avatar, st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px`;
  if (a?.startsWith('data:image/')) return `<img class="av" src="${esc(a)}" alt="" style="${st}">`;
  const m = /^preset:(\d+)$/.exec(a || '');
  if (m) { const i = Number(m[1]) - 1; return `<span class="av" style="${st};background:${AV_BG[i % AV_BG.length]}">${AVATARS[i] || '🙂'}</span>`; }
  return `<span class="av letter" style="${st}">${esc((u?.name || '?')[0].toUpperCase())}</span>`;
}
function openAvatarPicker() {
  openModal('avatar', `<h2>Your picture</h2>
    <p class="muted">Pick one, or use a photo of yourself.</p>
    <div class="avGrid">${AVATARS.map((e, i) => `<button data-avatar="preset:${i + 1}" aria-label="Picture ${i + 1}">${avatarHtml({ avatar: `preset:${i + 1}` }, 52)}</button>`).join('')}</div>
    <label class="btn ghost avUpload">📷 Upload a photo<input type="file" id="avatarFile" accept="image/*" hidden></label>
    <p class="muted small">Photos are cropped to a square and made small. Keep it friendly: anyone can see it.</p>
    ${app.user?.avatar ? '<button class="link small" data-avatar="">Remove my picture</button>' : ''}
    <button class="btn ghost" data-act="profileBack">Back</button>`);
}
// shrink a photo to a 128px square JPEG small enough to send (under ~14 KB)
async function photoToAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = url; });
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const s = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
    for (const q of [0.82, 0.7, 0.58, 0.46, 0.35]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 14000) return d; }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- referrals: the kinds there are ----------
function refTypesHtml(r) {
  const pct = (bps) => `${bps / 100}%`;
  return `<div class="refTypes">
    <div class="refType live"><b>👥 Friends</b><span class="tag">Live</span>
      <p>Share your link. Every time someone you invited plays a staked game, you get ${r?.tier ? pct(r.tier.bps) : '20%'} of the platform fee, for as long as they play. Up to 35% as more of them play.</p></div>
    <div class="refType"><b>🎥 Creators</b><span class="tag">Apply</span>
      <p>For streamers, YouTubers, TikTokers and pages with a following: your own code and a bigger share, agreed with you.</p>
      <button class="btn small ghost" data-act="creatorApply">Apply as a creator</button></div>
    <div class="refType"><b>🏪 Agents</b><span class="tag soon">Soon</span>
      <p>Local partners who help people in their area sign up, top up and play, and earn on the games they bring in.</p></div>
  </div>`;
}

function renderProfile(msg) {
  const u = msg.user, s = msg.stats || {}, mny = msg.money || {}, ref = msg.referral;
  const played = Object.entries(msg.ratings).filter(([, r]) => r.games);
  const recent = msg.recent.map((m) => `
    <button class="item tapRow" data-replay="${esc(m.id)}"><span class="${m.outcome}">${m.outcome.toUpperCase()}</span>
      <span>${esc(meta(m.game).name)} vs ${esc((m.opponent || '?').replace(/Computer#\d+/g, 'Computer'))}</span>
      <span class="muted">${m.ratingDelta != null ? (m.ratingDelta >= 0 ? '+' : '') + m.ratingDelta : 'friendly'} ▶</span></button>`).join('');
  const method = (name, on, detail, act) => `<div class="method"><span><b>${name}</b><small>${esc(detail)}</small></span>
    ${on ? '<span class="ok">✓ On</span>' : `<button class="btn small ghost" data-act="${act}">Add</button>`}</div>`;
  const since = s.joined ? new Date(s.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
  openModal('profile', `
    <div class="profHead">
      <button class="profAv" data-act="pickAvatar" aria-label="Change your picture">${avatarHtml(u, 76)}<span class="profAvEdit">✎</span></button>
      <div class="profName">
        <div class="field"><input id="nameInput" maxlength="16" value="${esc(u.name)}" aria-label="Display name"><button class="btn small" data-act="saveName" id="saveNameBtn">Save</button></div>
        <small class="muted">${since ? `Member since ${esc(since)}` : ''}${ref?.invitedBy ? ` · invited by ${esc(ref.invitedBy.name)}` : ''}</small>
      </div>
    </div>
    <div class="statStrip">
      <div><b>${s.games ?? 0}</b><small>ranked games</small></div>
      <div><b>${s.winRate ?? 0}%</b><small>win rate</small></div>
      <div><b>${s.best ? esc(String(s.best.rating)) : '—'}</b><small>${s.best ? esc(meta(s.best.game).name) : 'best rating'}</small></div>
      <div><b>${s.wins ?? 0}-${s.losses ?? 0}-${s.draws ?? 0}</b><small>won-lost-drawn</small></div>
    </div>
    ${u.signedIn ? `<div class="moneyStrip">
      <div><small>${esc(SYM())} games</small><b>${mny.bets ?? 0}</b></div>
      <div><small>Winnings</small><b>${esc(vx(mny.won || 0))}</b></div>
      <div><small>Biggest win</small><b>${esc(vx(mny.biggest || 0))}</b></div>
      <div><small>Overall</small><b class="${(mny.net || 0) >= 0 ? 'win' : 'loss'}">${(mny.net || 0) >= 0 ? '+' : '−'}${esc(vx(Math.abs(mny.net || 0)))}</b></div>
    </div>
    <button class="refLine" data-nav="invite"><span>🎁</span><span><b>Invite &amp; earn</b><small>${ref?.joined ?? 0} joined · ${esc(vx(ref?.earned || 0))} earned · ${esc(ref?.tier?.name || 'Bronze')}</small></span><span class="qaGo">›</span></button>` : ''}
    <h3>Ratings</h3>
    ${played.length ? `<div class="list">${played.map(([g, r]) => `<div class="item"><span>${icon(g, 20)} ${esc(meta(g).name)}</span>
      <b>${r.rating}${r.provisional ? '?' : ''}</b><span class="muted">${r.wins}W ${r.losses}L ${r.draws}D</span></div>`).join('')}</div>`
      : '<p class="muted">Play a ranked game to get your first rating.</p>'}
    <div class="rowHead"><h3>Recent matches</h3>${recent ? '<button class="link small" data-hist="all">All games ›</button>' : ''}</div>
    <p class="muted small">Tap a game to watch it again, move by move.</p>
    <div class="list">${recent || '<p class="muted">No matches yet.</p>'}</div>
    ${u.signedIn ? `<h3>Ways to sign in</h3><div class="methods">
        ${method('Google', u.google, u.google ? u.email || '' : 'One tap with your Google account', 'linkGoogle')}
        ${method('Solana wallet', !!u.solWallet, u.solWallet ? `${u.solWallet.slice(0, 4)}…${u.solWallet.slice(-4)}` : 'Phantom, Solflare, Backpack…', 'linkWallet')}
        ${method('Email and password', u.hasPassword, u.hasPassword ? u.email || '' : 'A password you choose', 'linkEmail')}
      </div>
      ${u.hasPassword ? '<button class="link small" data-act="changePw">Change password</button>' : ''}
      <button class="btn ghost" data-act="signOut">Sign out</button>`
      : `<p class="muted">Guest account: it only lives on this device. Register to keep it on any phone or PC and to play for stakes.</p>
         <button class="btn" data-act="registerTab">Register</button><button class="btn ghost" data-act="signInTab">I have an account</button>`}
    <button class="btn ghost" data-act="close">Close</button>`);
  // "Saved ✓" stays on the button until the name is changed again
  if (msg.saved === 'name') markNameSaved();
}
function markNameSaved() {
  const b = $('#saveNameBtn'), i = $('#nameInput');
  if (!b) return;
  b.textContent = 'Saved ✓'; b.classList.add('saved'); i.classList.add('saved');
  toast('Name saved');
  i.addEventListener('input', () => { b.textContent = 'Save'; b.classList.remove('saved'); i.classList.remove('saved'); }, { once: true });
}

function openChangePassword() {
  openModal('changePw', `<h2>Change password</h2>
    <form class="authForm" id="pwForm" novalidate>
      <label for="oldPw">Current password</label><input id="oldPw" type="password" autocomplete="current-password" maxlength="200">
      <label for="newPw">New password</label><input id="newPw" type="password" autocomplete="new-password" maxlength="200">
      <p class="authErr" id="authErr" role="alert"></p>
      <button class="btn big" type="submit">Change password</button>
    </form>
    <button class="btn ghost" data-act="close">Cancel</button>`);
}

// ---------- navigation (bottom bar on phones, side menu on computers) ----------
function navTo(id) {
  markNav(id);
  if (id === 'home') return show('home');
  if (id === 'games' || id === 'search') {
    if (app.screen !== 'games') show('games');
    if (id === 'search') $('#searchInput').focus();
    return;
  }
  if (id === 'tourneys') return show('tourneys');
  if (id === 'rankings') {
    markNav('rankings');
    const top = Object.entries(app.stats?.games || {}).sort((a, b) => b[1].playing - a[1].playing)[0]?.[0];
    return send({ type: 'leaderboard', game: app.menuGame || top || 'chess' });
  }
  if (id === 'friends') return openFriends();
  if (id === 'wallet') return app.wallet?.signedIn ? openWallet() : openSignIn(openWallet, 'register');
  if (id === 'profile') { app.modal = 'profile'; return send({ type: 'profile' }); }
  if (id === 'invite') {
    const go = () => { app.wantRefPage = true; send({ type: 'referrals' }); };
    return app.wallet?.signedIn ? go() : openSignIn(go, 'register');
  }
}

// your invite link (with your code once we know it)
const inviteLink = () => `${location.origin}/versusx/${app.refCode ? `?ref=${app.refCode}` : ''}`;

// Invite & earn: your link, how much you've made, and your tier
function renderReferrals(r) {
  app.refCode = r.code;
  const pct = (bps) => `${bps / 100}%`;
  const link = inviteLink();
  const text = `Play Whot, Ludo, Chess and more for real stakes on CantBeatMe. Join with my link: ${link}`;
  const toNext = r.next ? r.next.active - r.active : 0;
  const people = r.people.map((p) => `<div class="item"><span>${esc(p.name)}</span><span class="muted">${new Date(p.created).toLocaleDateString()}</span><b>${p.earned ? `+${esc(vx(p.earned))}` : '—'}</b></div>`).join('');
  openModal('referral', `
    <h2>Invite & earn</h2>
    <p class="muted">Bring friends to CantBeatMe. Every time someone you invited plays a staked game, you earn <b>${pct(r.tier.bps)}</b> of the platform fee, for as long as they play. It's paid into your balance automatically.</p>
    <div class="refStats">
      <div><b>${r.joined}</b><small>joined</small></div>
      <div><b>${r.active}</b><small>playing for stakes</small></div>
      <div><b>${esc(vx(r.earned))}</b><small>earned</small></div>
    </div>
    <div class="refTier"><span><b>${esc(r.tier.name)}</b> · ${pct(r.tier.bps)} of the fee</span>
      ${r.next ? `<div class="bar"><i style="width:${Math.min(100, (r.active / r.next.active) * 100)}%"></i></div><small>${toNext} more active player${toNext === 1 ? '' : 's'} to reach ${esc(r.next.name)} (${pct(r.next.bps)})</small>` : '<small>Top tier</small>'}</div>
    <label class="fieldLabel">Your link</label>
    <div class="field"><input id="refLink" readonly value="${esc(link)}" aria-label="Your invite link"><button class="btn small" data-act="copyRef">Copy</button></div>
    <p class="muted small">Your code: <b>${esc(r.code)}</b></p>
    <div class="row">
      <a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">WhatsApp</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}">X</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Play for real stakes on CantBeatMe')}">Telegram</a>
    </div>
    <h3>Tiers</h3>
    <div class="list">${r.tiers.map((t) => `<div class="item ${t.name === r.tier.name ? 'on' : ''}"><b>${esc(t.name)}</b><span class="muted">${t.active}+ active players</span><b>${pct(t.bps)}</b></div>`).join('')}</div>
    <h3>People you invited</h3>
    <div class="list">${people || '<p class="muted">Nobody yet. Share your link to start earning.</p>'}</div>
    <p class="muted small">Earnings come out of the platform fee, never out of your friends' winnings. Games you play against your own invitees don't earn a share.</p>`);
}

// a quick game: join someone already waiting for a free game, or else the busiest game's page
function quickPlay() {
  const i = (app.waiting || []).findIndex((r) => !r.stake && !r.players.some((x) => x.id === app.user?.id));
  if (i >= 0) return joinWaiting(i);
  const busiest = GAME_LIST.filter((g) => g.live).sort((a, b) => (app.stats?.games?.[b.id]?.playing || 0) - (app.stats?.games?.[a.id]?.playing || 0))[0];
  openMenu(busiest.id);
}

// ---------- friends, followers and alerts ----------
// You follow people; when they start a game, search or post a bet you get an alert (if you want it).
// People who follow you back are friends. Alerts can be switched off for everyone or per person.
const isFollowing = (id) => !!app.social?.following.some((u) => u.id === id);
const gameName = (game) => GAME_META[game]?.name || game;
const fmtName = (game, tc) => GAME_META[game]?.formats.find((f) => f.id === tc)?.label || tc;

function followBtn(id) {
  if (!id || id === app.user?.id || !app.social) return '';
  return isFollowing(id)
    ? '<span class="muted small">Following</span>'
    : `<button class="btn small ghost" data-follow="${id}">Follow</button>`;
}

// on the result screen: follow the people you just played (never the computer)
function followHtml(g) {
  if (!app.social || g.practice) return '';
  const people = opponents(g).map((s) => g.players[s]).filter((p) => p?.id && !p.bot && p.id !== app.user?.id);
  if (!people.length) return '';
  return `<div class="followRow">${people.map((p) => isFollowing(p.id)
    ? `<span class="muted small">✓ You follow ${esc(p.name)}</span>`
    : `<button class="btn small ghost" data-follow="${p.id}">＋ Follow ${esc(p.name)}</button>`).join('')}</div>`;
}

function activityText(a) {
  switch (a?.state) {
    case 'playing': return `Playing ${gameName(a.game)}`;
    case 'searching': return `Looking for ${gameName(a.game)}${a.stake ? ` · ${vxWhole(a.stake)}` : ''}`;
    case 'offer': return `Open challenge: ${gameName(a.game)} · ${vxWhole(a.stake)}`;
    case 'online': return 'Online';
    default: return 'Offline';
  }
}

const people = new Map(); // id -> last row we showed, so buttons can act on it
function personRow(u, { following = false, alerts = false, friend = false } = {}) {
  people.set(u.id, u);
  const a = u.activity || {};
  const acts = [];
  if (a.state === 'searching' || a.state === 'offer') acts.push(`<button class="btn small" data-joinp="${u.id}">Join</button>`);
  else if (a.state === 'online') acts.push(`<button class="btn small ghost" data-invite="${u.id}">Invite</button>`);
  if (following) {
    acts.push(`<button class="bell" data-bell="${u.id}" aria-label="${alerts ? 'Alerts on' : 'Alerts off'} for ${esc(u.name)}" title="${alerts ? 'Alerts on: tap to mute' : 'Muted: tap for alerts'}">${alerts ? '🔔' : '🔕'}</button>`);
    acts.push(`<button class="btn small ghost" data-unfollow="${u.id}">Unfollow</button>`);
  } else acts.push(`<button class="btn small" data-follow="${u.id}">Follow${friend ? ' back' : ''}</button>`);
  acts.push(`<button class="btn small ghost" data-hist="${u.id}" aria-label="Your games with ${esc(u.name)}">Games</button>`);
  return `<div class="person"><span class="pav">${avatarHtml(u, 34)}<span class="dot ${esc(a.state || 'offline')}"></span></span>
    <div class="pt"><b>${esc(u.name)}${following && friend ? ' <small class="tag">Friend</small>' : ''}</b><small>${esc(u.rating)} · ${esc(activityText(a))}</small></div>
    <div class="pa">${acts.join('')}</div></div>`;
}

// ---------- game history and replays ----------
function renderHistory(msg) {
  const w = msg.with, rec = msg.record;
  const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  // how it ended, in numbers: "3–0 bears left"
  const score = (m) => {
    if (!m.score) return '';
    const unit = { knockout: 'bears left', sea: 'ships afloat', tanks: 'health', ludo: 'home' }[m.game] || m.score.unit;
    return `<span class="hScore"><b>${m.score.you}${m.score.them.map((n) => `<i>–</i>${n}`).join('')}</b> ${esc(unit)}</span>`;
  };
  const rows = msg.matches.map((m) => `
    <button class="hRow ${m.outcome}" ${m.replay ? `data-replay="${esc(m.id)}"` : 'disabled'}>
      <span class="hRes">${{ win: 'Won', loss: 'Lost', draw: 'Draw' }[m.outcome] || ''}</span>
      <span class="hMain"><b>${icon(m.game, 18)}<span>${esc(meta(m.game).name)}</span></b>${score(m)}
        <small>${w ? '' : `vs ${esc(m.opponents.map((o) => o.name).join(', ') || '?')} · `}${esc(fmtName(m.game, m.tc))}${m.stake ? ` · ${esc(vxWhole(m.stake / 1e6))}` : ''}</small></span>
      <span class="hWhen">${esc(day(m.ended))}${m.replay ? '<i>▶</i>' : ''}</span>
    </button>`).join('');
  openModal('history', `
    ${w ? `<div class="h2hHead">${avatarHtml(app.user || {}, 44)}<div class="h2hScore"><b>${rec.win}</b><span>–</span><b>${rec.loss}</b>${rec.draw ? `<small>${rec.draw} drawn</small>` : ''}</div>${avatarHtml(w, 44)}</div>
      <h2 class="center">You vs ${esc(w.name)}</h2>` : '<h2>Your games</h2>'}
    <p class="muted small">Tap a game to watch it again, move by move.</p>
    <div class="list">${rows || '<p class="muted">No games yet.</p>'}</div>
    <button class="btn ghost" data-act="close">Close</button>`);
}

// Watch a finished game: the same table as when it was played, stepped through move by move.
const replay = { timer: null };
function openReplay(msg) {
  closeModal();
  stopVoice();
  const flat = (v) => v; // views are already what this player saw
  app.game = {
    mode: 'replay', game: msg.game, id: `replay:${msg.id}`, you: msg.you, sides: msg.sides, players: msg.players, rated: false, tc: msg.tc,
    stake: null, practice: false, state: flat(msg.views[0]), clock: null, clockAt: performance.now(), online: {},
    ended: true, sel: null, via: [], pending: null, chat: [], voice: {}, unread: 0, rounds: [], moveList: [],
    seen: new Set(), seenGestures: new Set(), replay: { views: msg.views, i: 0, result: msg.result },
  };
  document.body.classList.add('replaying');
  document.body.classList.remove('won', 'lost');
  show('play');
  setLayout(msg.game);
  if (msg.game === 'draft') buildBoard();
  $('#rpSlider').max = msg.views.length - 1;
  replayGo(0);
}
function replayGo(i) {
  const g = app.game;
  if (g?.mode !== 'replay') return;
  const { views } = g.replay;
  i = Math.max(0, Math.min(views.length - 1, i));
  const step = i === g.replay.i + 1;
  g.replay.i = i;
  g.state = views[i];
  // games with a move list rebuild it up to this move
  if (['draft', 'connect4', 'chess'].includes(g.game)) g.moveList = views.slice(1, i + 1).map((v) => v.lastMove).filter(Boolean);
  if (!step && g.game === 'knockout') { g.arc = null; g.shown = null; }
  if (!step) { g.ludoPly = null; g.poolPly = null; g.chessShown = null; g.dropShown = null; } // jumps don't animate
  render();
  const r = g.replay.result, last = i === views.length - 1;
  const res = { win: 'You won', loss: 'You lost', draw: 'Draw' }[r.outcome] || 'Finished';
  $('#rpInfo').innerHTML = `<b>${esc(meta(g.game).name)}</b> · move ${i} of ${views.length - 1}${last ? ` · <span class="${r.outcome}">${esc(res)}</span>${r.reason ? ` (${esc(REASONS[r.reason] || r.reason)})` : ''}` : ''}`;
  $('#rpSlider').value = i;
  $('#status').className = 'status';
  $('#status').textContent = last ? res : 'Replay';
  if (last) replayStop();
}
function replayStop() { clearInterval(replay.timer); replay.timer = null; $('#rpPlay').textContent = '▶ Play'; }
function replayAction(a) {
  const g = app.game;
  if (g?.mode !== 'replay') return;
  if (a === 'close') { replayStop(); document.body.classList.remove('replaying'); app.game = null; return openMenu(g.game); }
  if (a === 'play') {
    if (replay.timer) return replayStop();
    if (g.replay.i >= g.replay.views.length - 1) replayGo(0);
    $('#rpPlay').textContent = '⏸ Pause';
    replay.timer = setInterval(() => { if (!arcadeBusy(app.game)) replayGo(app.game.replay.i + 1); }, ['pool', 'tanks', 'ludo', 'hoops', 'archery'].includes(g.game) ? 2600 : 1100);
    return;
  }
  replayStop();
  replayGo({ first: 0, prev: g.replay.i - 1, next: g.replay.i + 1, last: g.replay.views.length - 1 }[a]);
}

function noteText(n) {
  const who = n.from?.name || 'Someone', bet = n.stake ? ` for ${vxWhole(n.stake)}` : '';
  switch (n.kind) {
    case 'playing': return `${who} started ${gameName(n.game)}${bet}`;
    case 'searching': return `${who} is looking for a ${gameName(n.game)} game${bet}`;
    case 'offer': return `${who} posted a ${vxWhole(n.stake)} challenge on ${gameName(n.game)}`;
    case 'follow': return `${who} followed you`;
    case 'invite': return `${who} invited you to ${gameName(n.game)} (${fmtName(n.game, n.tc)}, free)`;
    case 'declined': return `${who} said no to ${gameName(n.game)}`;
    default: return who;
  }
}
function noteActions(n, i) {
  if (n.done) return '';
  if (n.kind === 'searching' || n.kind === 'offer') {
    const now = app.social?.following.find((u) => u.id === n.from?.id)?.activity;
    if (now && Date.now() - n.at > 20000 && !['searching', 'offer'].includes(now.state)) return `<small class="muted">${esc(activityText(now))}</small>`;
    return `<button class="btn small" data-notejoin="${i}">Join</button>`;
  }
  if (n.kind === 'invite') return `<button class="btn small" data-noteaccept="${i}">Accept</button><button class="btn small ghost" data-notedecline="${i}">No thanks</button>`;
  if (n.kind === 'follow' && !isFollowing(n.from.id)) return `<button class="btn small ghost" data-follow="${n.from.id}">Follow back</button>`;
  return '';
}

function onNotify(n) {
  app.notes.unshift(n);
  if (app.notes.length > 30) app.notes.length = 30;
  if (!(app.modal === 'friends' && app.ftab === 'alerts')) app.unread++;
  renderBadge();
  const inMatch = app.game && !app.game.ended && app.screen === 'play';
  // during your own match only invites pop up; the rest wait in the list
  if (!inMatch || n.kind === 'invite') showAlertBar(n);
  if (n.kind === 'invite') sound('end');
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification('CantBeatMe', { body: noteText(n), tag: `${n.kind}-${n.from?.id}` }); } catch {}
  }
  if (n.kind === 'follow' || n.kind === 'playing') send({ type: 'social' }); // their row changed
  if (app.modal === 'friends') renderFriends();
}

function renderBadge() {
  const b = $('#notifBadge');
  b.textContent = app.unread > 9 ? '9+' : String(app.unread);
  b.classList.toggle('hidden', !app.unread);
}

function showAlertBar(n) {
  const i = app.notes.indexOf(n);
  const bar = $('#alertBar');
  bar.innerHTML = `<span>${esc(noteText(n))}</span><div class="pa">${noteActions(n, i)}<button class="x" data-act="hideAlert" aria-label="Close">✕</button></div>`;
  bar.classList.remove('hidden');
  clearTimeout(showAlertBar.timer);
  showAlertBar.timer = setTimeout(() => bar.classList.add('hidden'), n.kind === 'invite' ? 30000 : 8000);
}
const hideAlertBar = () => $('#alertBar').classList.add('hidden');

function openFriends(tab) {
  if (tab) app.ftab = tab;
  send({ type: 'social' }); // fresh "what are they doing"
  renderFriends();
}

function renderFriends() {
  const s = app.social || { following: [], followers: [], alertsOn: true };
  const tab = app.ftab;
  if (tab === 'alerts') { app.unread = 0; renderBadge(); }
  const tabs = [
    ['following', `Following ${s.following.length}`], ['followers', `Followers ${s.followers.length}`],
    ['invited', `Invited ${(s.invited || []).length}`], ['find', 'Find'], ['alerts', `Alerts${app.unread ? ` (${app.unread})` : ''}`],
  ];
  let body = '';
  if (app.inviting) body = inviteHtml(app.inviting);
  else if (tab === 'following') {
    body = s.following.length
      ? `<div class="people">${s.following.map((u) => personRow(u, { following: true, alerts: u.alerts, friend: u.friend })).join('')}</div>
         <p class="muted small">🔔 = alert me when they play. Tap the bell to mute one person.</p>`
      : '<p class="muted">You don\'t follow anyone yet. Find players by name, or follow someone after a game.</p>';
  } else if (tab === 'followers') {
    body = s.followers.length
      ? `<div class="people">${s.followers.map((u) => personRow(u, { following: u.followingBack, alerts: s.following.find((f) => f.id === u.id)?.alerts, friend: true })).join('')}</div>`
      : '<p class="muted">No followers yet. Play a few games: people can follow you from the result screen.</p>';
  } else if (tab === 'invited') {
    body = `${s.invitedBy ? `<p class="muted">You were invited by <b>${esc(s.invitedBy.name)}</b>.</p>` : ''}
      ${(s.invited || []).length
        ? `<div class="people">${s.invited.map((u) => personRow(u, { following: u.following })).join('')}</div>`
        : '<p class="muted">Nobody has joined with your link yet.</p>'}
      <button class="btn" data-nav="invite">🎁 Invite friends & earn</button>
      ${refTypesHtml(null)}`;
  } else if (tab === 'find') {
    body = `<input id="findInput" class="findInput" placeholder="Player name" maxlength="16" autocomplete="off" value="${esc(app.findQ || '')}">
      <div class="people" id="findList"></div>`;
  } else {
    body = app.notes.length
      ? `<div class="people">${app.notes.map((n, i) => `<div class="person note"><div class="pt"><b>${esc(noteText(n))}</b><small>${new Date(n.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><div class="pa">${noteActions(n, i)}</div></div>`).join('')}</div>`
      : '<p class="muted">No alerts yet. You\'ll see here when people you follow start playing.</p>';
  }
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  openModal('friends', `
    <h2>👥 Friends</h2>
    <label class="switch"><input type="checkbox" id="alertsAll" ${s.alertsOn ? 'checked' : ''}> Alert me when people I follow play</label>
    ${s.alertsOn && perm === 'default' ? '<button class="btn small ghost" data-act="notifPerm">Also alert me when this tab is in the background</button>' : ''}
    ${app.inviting ? '' : `<div class="tabs">${tabs.map(([id, label]) => `<button data-ftab="${id}" class="${id === tab ? 'on' : ''}">${label}</button>`).join('')}</div>`}
    ${body}
    <button class="btn ghost" data-act="${app.inviting ? 'cancelInvite' : 'close'}">${app.inviting ? 'Back' : 'Close'}</button>`);
  if (tab === 'find' && !app.inviting) {
    renderFound();
    const f = $('#findInput');
    f.focus();
    f.setSelectionRange(f.value.length, f.value.length);
  }
}

function renderFound() {
  const el = $('#findList');
  if (!el) return;
  const q = (app.findQ || '').trim();
  el.innerHTML = q.length < 2 ? '<p class="muted small">Type at least 2 letters.</p>'
    : app.found.length ? app.found.map((u) => personRow(u, { following: u.following, alerts: s0(u.id) })).join('')
    : '<p class="muted small">Nobody found with that name.</p>';
}
const s0 = (id) => app.social?.following.find((f) => f.id === id)?.alerts;

// pick a game to invite someone to (friendly: free and unrated)
function inviteHtml(id) {
  const u = people.get(id);
  return `<p>Invite <b>${esc(u?.name || 'player')}</b> to a free game:</p>
    <div class="inviteGames">${GAME_LIST.filter((g) => g.live).map((g) => `
      <div class="ig"><b>${g.icon} ${esc(g.name)}</b><div class="tcPick">${GAME_META[g.id].formats.map((f) => `<button data-inv="${g.id}|${f.id}">${esc(f.label)}</button>`).join('')}</div></div>`).join('')}</div>`;
}

// join what someone is doing right now: their search (same bet) or their open bet
function joinActivity(userId, a) {
  if (!a || !['searching', 'offer'].includes(a.state || a.kind)) return toast('They are not looking for a game right now');
  const isOffer = (a.state || a.kind) === 'offer';
  joinRow({ kind: isOffer ? 'offer' : 'search', offerId: a.offerId, game: a.game, tc: a.tc, stake: a.stake, userId });
}

// ---------- sign-in ----------
// tab: 'register' or 'signin'. app.linking: a signed-in player adding a backup way to sign in.
function openSignIn(then, tab = 'signin') {
  app.afterSignIn = then || null;
  app.authTab = tab;
  if (!app.wallet?.signedIn) app.linking = false;
  renderAuth();
}

function renderAuth() {
  const c = app.config, link = app.linking, reg = link || app.authTab === 'register';
  const has = app.user || {};
  const showGoogle = c.googleClientId && !(link && has.google);
  const showWallet = !(link && has.solWallet);
  const showEmail = !(link && has.hasPassword);
  openModal('signin', `
    ${link ? '' : `<div class="modeTabs authTabs"><button data-authtab="register" class="${reg ? 'on' : ''}">Register</button><button data-authtab="signin" class="${reg ? '' : 'on'}">Sign in</button></div>`}
    <h2>${link ? 'Add a way to sign in' : reg ? 'Create your account' : 'Welcome back'}</h2>
    <p class="muted">${link ? 'A backup, so you never get locked out of your account and wallet.' : reg ? 'Your games, rating and wallet follow you to any phone or PC. Pick any way below.' : 'Sign in the same way you signed up.'}</p>
    <div class="authAlt">
      ${showGoogle ? '<div class="gsi" id="gsiBox"><div id="gsiBtn"></div></div>' : ''}
      ${showWallet ? `<button class="altBtn" data-act="walletLogin">${WALLET_ICON} ${link ? 'Add' : 'Continue with'} a Solana wallet</button>` : ''}
    </div>
    ${showGoogle ? '<button class="link small" data-act="googleRedirect">Google button not responding? Use Google in this window</button>' : ''}
    ${showEmail ? `<div class="orWith">${link ? 'or set a password' : 'or with email'}</div>
    <form class="authForm" id="authForm" novalidate>
      <label for="authEmail">Email</label><input id="authEmail" type="email" autocomplete="email" inputmode="email" maxlength="120">
      <label for="authPw">Password</label>
      <div class="pwWrap"><input id="authPw" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="200"><button type="button" data-act="togglePw">Show</button></div>
      ${reg ? '<p class="muted small">At least 8 characters. We can’t reset passwords yet, so keep it safe, and add Google or a wallet as a backup in your profile.</p>' : ''}
      <p class="authErr" id="authErr" role="alert"></p>
      <button class="btn big" type="submit">${link ? 'Add password' : reg ? 'Create account' : 'Sign in'}</button>
    </form>` : '<p class="authErr" id="authErr" role="alert"></p>'}
    ${c.devLogin && !link ? `<div class="devBox"><p class="muted">Test login (dev mode only)</p>
      <div class="field"><input id="devEmail" placeholder="you@example.com" value="tester${Math.floor(Math.random() * 900 + 100)}@example.com"><button class="btn small" data-act="devLogin">Go</button></div></div>` : ''}
    <button class="btn ghost" data-act="close">${link ? 'Done' : 'Not now'}</button>`);
  if (showGoogle) loadGoogle(() => {
    google.accounts.id.initialize({
      client_id: c.googleClientId, use_fedcm_for_button: true, itp_support: true,
      callback: (r) => send({ type: 'google', credential: r.credential, link: !!app.linking }),
    });
    const el = $('#gsiBtn');
    if (el) google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: reg ? 'signup_with' : 'continue_with', width: Math.max(200, Math.min(320, el.clientWidth || 280, innerWidth - 90)) });
    // Google draws a stand-in first and its real button on top a moment later: show ours until the real one is ready
    const box = $('#gsiBox'), t0 = Date.now();
    const look = setInterval(() => {
      const f = el?.querySelector('iframe');
      if (!box?.isConnected || (f && f.offsetHeight > 20 && Date.now() - t0 > 900) || Date.now() - t0 > 2200) { clearInterval(look); box?.classList.add('ready'); }
    }, 120);
  });
  // Google can't be reached at all: take its place away, the other ways are right below
  setTimeout(() => { const b = $('#gsiBox'); if (b && !window.google?.accounts?.id) b.remove(); }, 7000);
}

function authError(text) {
  const el = $('#authErr');
  if (el) el.textContent = text;
  else toast(text);
}

// Google without the pop-up button: go to Google in this window and come back with the sign-in.
function googleRedirect() {
  const c = app.config;
  if (!c.googleClientId) return;
  const state = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  try { sessionStorage.setItem('vx_g', JSON.stringify({ state, link: !!app.linking })); } catch {}
  const q = new URLSearchParams({
    client_id: c.googleClientId, redirect_uri: `${location.origin}/versusx/`, response_type: 'id_token', scope: 'openid email',
    nonce: state, state, prompt: 'select_account',
  });
  location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
// coming back from Google: the sign-in is in the address (#id_token=…); use it once and wipe it
(function googleReturn() {
  if (!location.hash.includes('id_token=') && !location.hash.includes('error=')) return;
  const h = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('vx_g') || 'null'); sessionStorage.removeItem('vx_g'); } catch {}
  if (h.get('error')) return setTimeout(() => toast('Google sign-in was cancelled'), 500);
  if (!saved || saved.state !== h.get('state')) return setTimeout(() => toast('Google sign-in expired. Try again.'), 500);
  app.pendingGoogle = { credential: h.get('id_token'), link: saved.link };
})();

// ---------- Solana wallet sign-in (Phantom, Solflare, Backpack…): sign a message, no transaction ----------
const solProvider = () => window.phantom?.solana || window.solflare || window.backpack?.solana || window.solana || null;
async function walletLogin() {
  const p = solProvider();
  if (!p) {
    const here = encodeURIComponent(location.href), ref = encodeURIComponent(location.origin);
    return openModal('walletPick', `<h2>Connect a wallet</h2>
      <p class="muted">No Solana wallet found in this browser. On a phone, open CantBeatMe inside your wallet app:</p>
      <div class="walletLinks"><a class="btn" href="https://phantom.app/ul/browse/${here}?ref=${ref}">Phantom</a><a class="btn ghost" href="https://solflare.com/ul/v1/browse/${here}?ref=${ref}">Solflare</a></div>
      <p class="muted small">On a computer, install the Phantom or Solflare extension, then come back here.</p>
      <button class="btn ghost" data-act="${app.linking ? 'backToAuth' : 'close'}">Back</button>`);
  }
  try {
    const r = await p.connect();
    app.solPending = { p, address: (r?.publicKey || p.publicKey).toString() };
  } catch {
    return authError('Wallet connection was cancelled');
  }
  send({ type: 'walletNonce', host: location.host, address: app.solPending.address });
}
async function walletSign(message) {
  const pend = app.solPending;
  app.solPending = null;
  if (!pend) return;
  try {
    const out = await pend.p.signMessage(new TextEncoder().encode(message), 'utf8');
    const sig = out?.signature || out;
    send({ type: 'walletLogin', address: pend.address, signature: btoa(String.fromCharCode(...new Uint8Array(sig))), link: !!app.linking });
  } catch {
    authError('You didn’t sign the message, so you’re not signed in');
  }
}

function loadGoogle(ready) {
  if (window.google?.accounts?.id) return ready();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.onload = ready;
  s.onerror = () => toast('Could not reach Google. Check your connection.');
  document.head.appendChild(s);
}

// ---------- wallet ----------
function openWallet() {
  if (!app.wallet?.signedIn) return openSignIn(openWallet);
  app.modal = 'wallet';
  send({ type: 'wallet' }); // refreshes balance and checks for new deposits
  renderWallet();
}

// form state survives the wallet re-rendering on every balance update
const wform = { tab: 'funds', convFrom: 'VX', convAmt: '', wAsset: 'VX', wAmt: '', wMethod: 'agent', wDest: '', fWay: 'agent' };

// ---------- agents: buy or sell USDC with a person, the USDC held in escrow until the money arrives ----------
const fiatFmt = (n, cur) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n); } catch { return `${cur} ${Math.round(n).toLocaleString()}`; } };
function agentsHtml(kind) {
  const list = (app.agents || []).filter((a) => (kind === 'buy' ? a.buyRate > 0 && a.maxUsd >= a.minUsd : a.sellRate > 0));
  const intro = kind === 'buy'
    ? 'Pick an agent, pay them in your money (transfer, OPay, Moniepoint…), and they send USDC to your wallet. Their USDC is locked for you the moment you order, so it can’t go anywhere else.'
    : 'Pick an agent: your USDC is locked while they pay you in your money. You release it only once the money is in your account.';
  if (!app.agents) return `<p class="muted">${intro}</p><p class="muted">Loading agents…</p>`;
  return `<p class="muted small">${intro}</p>
    ${list.length ? `<div class="agentList">${list.map((a) => `
      <div class="agentCard">
        <div class="agentTop">${avatarHtml(a, 36)}<div><b>${esc(a.name)}</b> <span class="dot ${a.online ? 'online' : 'offline'}"></span>
          <small class="muted">${a.done} orders${a.completion != null ? ` · ${a.completion}% completed` : ''}</small></div></div>
        <div class="agentRate"><b>${esc(fiatFmt(kind === 'buy' ? a.buyRate : a.sellRate, a.currency))}</b><small> per $1 USDC</small></div>
        <small class="muted">$${a.minUsd}–$${Math.floor(kind === 'buy' ? a.maxUsd : a.maxSellUsd)} · ${esc(a.methods || 'Bank transfer')}</small>
        <button class="btn small" data-agent="${a.id}" data-akind="${kind}">${kind === 'buy' ? 'Buy USDC' : 'Sell USDC'}</button>
      </div>`).join('')}</div>` : '<p class="muted">No agents available right now. Try again later, or use crypto.</p>'}
    ${app.wallet?.agent ? '' : '<p class="muted small">Want to become an agent and earn on every order? <button class="link small" data-act="agentApply">Apply</button></p>'}`;
}
function p2pOrdersHtml() {
  const mine = (app.p2pOrders || []).filter((o) => o.role === 'player');
  if (!mine.length) return '';
  return `<h3 class="small">Your agent orders</h3><div class="list">${mine.slice(0, 8).map(p2pRow).join('')}</div>`;
}
const P2P_STATUS = { open: 'Waiting for payment', paid: 'Paid, waiting for release', done: 'Completed', cancelled: 'Cancelled', disputed: 'Being checked by staff' };
const p2pRow = (o) => `<button class="item tapRow" data-p2p="${esc(o.id)}"><span>${o.kind === 'buy' ? '⬇ Buy' : '⬆ Sell'} <b>$${o.amount}</b> <small class="muted">${esc(fiatFmt(o.fiat, o.currency))}</small></span>
  <span class="muted">${o.role === 'agent' ? esc(o.player.name) : esc(o.agent.name)}</span><span class="p2pSt ${o.status}">${P2P_STATUS[o.status] || o.status}</span></button>`;

function openAgentOrder(agentId, kind) {
  const a = (app.agents || []).find((x) => x.id === agentId);
  if (!a) return;
  const rate = kind === 'buy' ? a.buyRate : a.sellRate, max = Math.floor(kind === 'buy' ? a.maxUsd : a.maxSellUsd);
  openModal('p2pNew', `
    <h2>${kind === 'buy' ? 'Buy USDC' : 'Sell USDC'} · ${esc(a.name)}</h2>
    <p class="muted">${esc(fiatFmt(rate, a.currency))} per $1 · $${a.minUsd}–$${max} · ${esc(a.methods || 'Bank transfer')}</p>
    <label class="fieldLabel">Amount in USDC ($)</label>
    <input id="p2pAmt" class="wideInput" inputmode="decimal" placeholder="e.g. 20" data-rate="${rate}" data-cur="${esc(a.currency)}" data-kind="${kind}">
    <p class="muted" id="p2pQuote">${kind === 'buy' ? 'You pay' : 'You receive'}: —</p>
    ${kind === 'sell' ? `<label class="fieldLabel">Where the agent should pay you</label>
      <input id="p2pPayTo" class="wideInput" maxlength="200" placeholder="Bank / OPay / Moniepoint · account number · name">` : ''}
    <p class="muted small">${kind === 'buy' ? 'After you order you see where to pay. You have 30 minutes to pay and tap “I’ve paid”.' : 'Your USDC is locked now and goes to the agent only when you confirm the money arrived.'}</p>
    <button class="btn" data-act="p2pCreate" data-agentid="${a.id}" data-kind="${kind}">${kind === 'buy' ? 'Order' : 'Lock my USDC and order'}</button>
    <button class="btn ghost" data-act="close">Back</button>`);
  $('#p2pAmt').addEventListener('input', (e) => {
    const n = Number(e.target.value);
    $('#p2pQuote').textContent = `${kind === 'buy' ? 'You pay' : 'You receive'}: ${n > 0 ? fiatFmt(n * rate, a.currency) : '—'}`;
  });
}

// one order, step by step, with a chat between the two sides
function openP2p(id) {
  const o = (app.p2pOrders || []).find((x) => x.id === id);
  if (!o) return;
  app.p2pOpen = id;
  const other = o.role === 'agent' ? o.player : o.agent;
  const payer = (o.kind === 'buy') === (o.role === 'player'); // am I the one sending money?
  const steps = o.kind === 'buy'
    ? ['Order placed: the agent’s USDC is locked for you', `${o.role === 'player' ? 'You send' : 'The player sends'} ${fiatFmt(o.fiat, o.currency)}`, 'The agent confirms and the USDC is released']
    : ['Order placed: the USDC is locked', `${o.role === 'agent' ? 'You send' : 'The agent sends'} ${fiatFmt(o.fiat, o.currency)}`, 'The player confirms and the USDC is released'];
  const at = { open: 1, paid: 2, done: 3, cancelled: 0, disputed: 2 }[o.status];
  const mins = o.payBy ? Math.max(0, Math.ceil((o.payBy - Date.now()) / 60000)) : null;
  openModal('p2p', `
    <h2>${o.kind === 'buy' ? 'Buying' : 'Selling'} $${o.amount} USDC</h2>
    <p class="muted">${o.role === 'agent' ? 'Player' : 'Agent'}: <b>${esc(other.name)}</b> · ${esc(fiatFmt(o.fiat, o.currency))} at ${esc(fiatFmt(o.rate, o.currency))}/$1</p>
    <div class="p2pSteps">${steps.map((t, i) => `<div class="${i < at ? 'done' : i === at ? 'now' : ''}"><i>${i < at ? '✓' : i + 1}</i><span>${esc(t)}</span></div>`).join('')}</div>
    <p class="p2pSt ${o.status}">${P2P_STATUS[o.status]}${mins != null ? ` · ${mins} min left to pay` : ''}${o.note && o.note !== 'Cancelled' ? ` · ${esc(o.note)}` : ''}</p>
    ${o.status === 'open' || o.status === 'paid' ? `<div class="payTo"><small class="muted">${payer ? 'Send the money to' : 'They send the money to'}</small><b>${esc(o.payTo || '—')}</b>
      ${o.payTo ? `<button class="btn small ghost" data-copy="${esc(o.payTo)}">Copy</button>` : ''}</div>` : ''}
    <div class="row">
      ${o.canPay ? `<button class="btn" data-p2pact="paid" data-id="${esc(o.id)}">I’ve paid ${esc(fiatFmt(o.fiat, o.currency))}</button>` : ''}
      ${o.canRelease ? `<button class="btn" data-p2pact="release" data-id="${esc(o.id)}">${o.status === 'paid' ? 'Money received: release' : 'Release'} $${o.amount} USDC</button>` : ''}
      ${o.canCancel ? `<button class="btn ghost" data-p2pact="cancel" data-id="${esc(o.id)}">Cancel order</button>` : ''}
      ${o.canDispute ? `<button class="btn ghost danger" data-p2pact="dispute" data-id="${esc(o.id)}">Report a problem</button>` : ''}
    </div>
    ${o.canRelease ? '<p class="muted small">Only release once the money is really in your account. Released USDC can’t be taken back.</p>' : ''}
    <h3 class="small">Messages</h3>
    <div class="p2pChat">${o.messages.map((m) => `<div class="${m.mine ? 'me' : ''}">${esc(m.text)}</div>`).join('') || '<p class="muted small">Say hello, or share the transfer reference.</p>'}</div>
    <form class="chatForm" id="p2pForm" autocomplete="off"><input id="p2pText" maxlength="300" placeholder="Message ${esc(other.name)}…"><button class="btn small">Send</button></form>
    <button class="btn ghost" data-act="close">Close</button>`);
  $('#p2pForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#p2pText').value.trim();
    if (text) send({ type: 'p2pMsg', id: o.id, text });
  });
}
function onP2p(order) {
  const list = (app.p2pOrders ||= []);
  const i = list.findIndex((x) => x.id === order.id), before = list[i];
  if (i >= 0) list[i] = order; else list.unshift(order);
  if (app.modal === 'p2p' && app.p2pOpen === order.id) openP2p(order.id);
  else if (!before) { if (order.role === 'agent') toast(`New agent order: $${order.amount} from ${order.player.name}`); else openP2p(order.id); }
  else if (before.status !== order.status) toast(`Agent order: ${P2P_STATUS[order.status]}`);
  else if (order.messages.length > before.messages.length) toast(`💬 ${order.role === 'agent' ? order.player.name : order.agent.name}: ${order.messages.at(-1).text}`);
  if (app.modal === 'wallet') renderWallet();
}

// the agent's own panel: prices, limits, where to be paid, and incoming orders
function agentPanelHtml(a) {
  const incoming = (app.p2pOrders || []).filter((o) => o.role === 'agent');
  const live = incoming.filter((o) => ['open', 'paid', 'disputed'].includes(o.status));
  return `
    ${live.length ? `<h3 class="small">Orders waiting for you</h3><div class="list">${live.map(p2pRow).join('')}</div>` : '<p class="muted">No orders waiting.</p>'}
    <h3 class="small">Your prices</h3>
    <div class="agentForm">
      <label>You sell 1 USDC for (${esc(a.currency)})<input id="agBuy" inputmode="decimal" value="${a.buyRate || ''}"></label>
      <label>You buy 1 USDC for (${esc(a.currency)})<input id="agSell" inputmode="decimal" value="${a.sellRate || ''}"></label>
      <label>Smallest order ($)<input id="agMin" inputmode="decimal" value="${a.minUsd}"></label>
      <label>Largest order ($)<input id="agMax" inputmode="decimal" value="${a.maxUsd}"></label>
      <label class="wide">How players can pay you<input id="agMethods" maxlength="120" value="${esc(a.methods)}" placeholder="OPay, Moniepoint, bank transfer"></label>
      <label class="wide">Where players send money<input id="agDetails" maxlength="300" value="${esc(a.details)}" placeholder="Bank / OPay · account number · account name"></label>
      <label class="wide check"><input type="checkbox" id="agActive" ${a.active ? 'checked' : ''}> Taking orders now</label>
    </div>
    <button class="btn" data-act="agentSave">Save</button>
    <p class="muted small">To sell, keep USDC in this wallet: what you hold is the most a player can buy from you. Every order locks the USDC in escrow until the buyer’s money arrives and is released.</p>
    ${incoming.length > live.length ? `<h3 class="small">Earlier orders</h3><div class="list">${incoming.filter((o) => !live.includes(o)).slice(0, 10).map(p2pRow).join('')}</div>` : ''}`;
}
const usdcFmt = (units) => `${(units / 1e6).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`;
const assetFmt = (asset, units) => (asset === 'USDC' ? usdcFmt(units) : vx(units));

// What a conversion gives, worked out the same way as the server (which has the final say).
function convQuote() {
  const w = app.wallet, amt = Number(wform.convAmt);
  if (!(amt > 0) || !w?.sellPrice) return null;
  const fee = (w.cashout?.convertFeeBps ?? 100) / 10000;
  if (wform.convFrom === 'VX') {
    const usd = amt * w.sellPrice;
    return { usd, fee: usd * fee, out: `${((usd * (1 - fee))).toFixed(2)} USDC` };
  }
  const usd = amt;
  return { usd, fee: usd * fee, out: `${vxNum(Math.floor((usd * (1 - fee)) / w.buyPrice))} ${SYM()}` };
}

function cashQuote() {
  const w = app.wallet, amt = Number(wform.wAmt);
  if (!(amt > 0)) return null;
  const usd = wform.wAsset === 'USDC' ? amt : w.sellPrice ? amt * w.sellPrice : null;
  const fee = amt * ((w.cashout?.withdrawFeeBps ?? 100) / 10000);
  return { usd, fee, net: amt - fee };
}

function renderWallet() {
  const w = app.wallet;
  if (!w) return;
  const c = w.cashout || {};
  const KINDS = {
    deposit: 'Deposit', stake: 'Put in a game', payout: 'Winnings', refund: 'Refund', faucet: 'Test tokens', referral: 'Referral earnings',
    withdraw: 'Cash-out', withdraw_refund: 'Cash-out refunded', convert: 'Conversion',
    p2p_escrow: 'Held in escrow (agent order)', p2p_release: 'Agent order completed', p2p_return: 'Escrow returned',
  };
  const rows = w.ledger.map((l) => `
    <div class="item"><span>${KINDS[l.kind] || l.kind}</span>
      <span class="${l.delta >= 0 ? 'win' : 'loss'}">${l.delta >= 0 ? '+' : '−'}${esc(assetFmt(l.asset || 'VX', Math.abs(l.delta)))}</span></div>`).join('');
  const STATUS = { review: '⏳ In review', approved: '✅ Approved, paying soon', sending: '📤 On its way', sent: '💸 Sent', rejected: '❌ Rejected (refunded)', failed: '⚠️ Failed (refunded)', cancelled: '↩️ Cancelled (refunded)' };
  const cashRows = (c.recent || []).map((x) => `
    <div class="item"><span><b>${esc(assetFmt(x.asset, x.amount))}</b> → ${esc(x.destination)}<br><small class="muted">${STATUS[x.status] || x.status}${x.note ? ` · ${esc(x.note)}` : ''}${x.tx && /^[1-9A-HJ-NP-Za-km-z]{40,100}$/.test(x.tx) ? ` · <a href="https://solscan.io/tx/${x.tx}${w.network === 'devnet' ? '?cluster=devnet' : ''}" target="_blank" rel="noopener">see it on Solana</a>` : ''}</small></span>
      ${x.status === 'review' ? `<button class="btn small ghost" data-cancelw="${esc(x.id)}">Cancel</button>` : ''}</div>`).join('');
  const usd = usdOf(w.balance);
  const tab = wform.tab;
  const tabs = [['funds', 'Add funds'], ['convert', 'Convert'], ['cashout', 'Cash out'], ['activity', 'Activity'], ...(w.agent ? [['agent', 'Agent']] : [])];
  if (!app.agents && !app.agentsAsked) { app.agentsAsked = true; send({ type: 'agents' }); send({ type: 'p2pOrders' }); }
  const q = convQuote(), cq = cashQuote();
  const left = Math.max(0, (c.dailyLimitUsd ?? 0) - (c.usedTodayUsd ?? 0));

  const body = {
    funds: `
      <div class="tcPick"><button data-fway="agent" class="${wform.fWay === 'agent' ? 'on' : ''}">🤝 Through an agent</button><button data-fway="crypto" class="${wform.fWay !== 'agent' ? 'on' : ''}">🪙 Crypto</button></div>
      ${wform.fWay === 'agent' ? agentsHtml('buy') : `
      ${w.token.live
        ? `${w.network === 'devnet' ? `<p class="warnBox">Test network (Solana devnet): send only test ${esc(w.token.symbol)} or test USDC, with your wallet set to Devnet. Real tokens sent here are lost.</p>` : ''}${w.depositsOff ? '<p class="warnBox">Deposits are paused while the team checks the token settings. Anything you send is safe and will be added.</p>' : ''}
           <p class="muted">Send ${esc(w.token.symbol)} or USDC on Solana to your own wallet address. It shows up here within a minute.</p>
           <div class="field"><input readonly value="${esc(w.address || '')}" id="addrInput"><button class="btn small" data-act="copyAddr">Copy</button></div>`
        : `<p class="muted">Deposits open when the ${esc(w.token.symbol)} token launches: send ${esc(w.token.symbol)} or USDC to your own wallet address, or top up by bank transfer.</p>`}
      ${w.solWallet ? '' : '<p class="muted small">You can also sign in with a Solana wallet (Phantom, Solflare…) from your profile and send from it.</p>'}
      ${w.faucet ? '<button class="btn small" data-act="faucet">Get free test tokens</button>' : ''}`}
      ${p2pOrdersHtml()}`,
    convert: `
      <p class="muted">Swap between ${esc(SYM())} and USDC (a dollar stablecoin) at the live price. Fee ${(c.convertFeeBps ?? 100) / 100}%.</p>
      <div class="tcPick"><button data-convfrom="VX" class="${wform.convFrom === 'VX' ? 'on' : ''}">${esc(SYM())} → USDC</button><button data-convfrom="USDC" class="${wform.convFrom === 'USDC' ? 'on' : ''}">USDC → ${esc(SYM())}</button></div>
      <div class="field"><input id="convAmt" inputmode="decimal" placeholder="Amount in ${wform.convFrom === 'VX' ? esc(SYM()) : 'USDC'}" value="${esc(wform.convAmt)}">
        <button class="btn small ghost" data-act="convMax">Max</button></div>
      <p class="muted" id="convQuote">${q ? `You get ≈ <b>${esc(q.out)}</b> · fee ${esc(money(q.fee, 'USD'))}` : 'Enter an amount to see the rate.'}</p>
      <button class="btn" data-act="convert">Convert</button>`,
    cashout: `
      ${c.test ? '<p class="warnBox">Test server: cash-outs are recorded but nothing is really paid.</p>' : w.network === 'devnet' ? '<p class="warnBox">Test network (Solana devnet): cash-outs are paid in test tokens to a devnet wallet.</p>' : ''}
      <div class="tcPick"><button data-wasset="VX" class="${wform.wAsset === 'VX' ? 'on' : ''}">${esc(SYM())}</button><button data-wasset="USDC" class="${wform.wAsset === 'USDC' ? 'on' : ''}">USDC</button></div>
      <div class="field"><input id="wAmt" inputmode="decimal" placeholder="Amount in ${wform.wAsset === 'VX' ? esc(SYM()) : 'USDC'}" value="${esc(wform.wAmt)}">
        <button class="btn small ghost" data-act="wMax">Max</button></div>
      <div class="tcPick"><button data-wmethod="agent" class="${wform.wMethod === 'agent' ? 'on' : ''}">🤝 Agent</button><button data-wmethod="solana" class="${wform.wMethod === 'solana' ? 'on' : ''}">Solana wallet</button><button data-wmethod="bank" class="${wform.wMethod === 'bank' ? 'on' : ''}">Bank ${c.bank ? '' : '(soon)'}</button></div>
      ${wform.wMethod === 'agent' ? `${agentsHtml('sell')}${p2pOrdersHtml()}` : wform.wMethod === 'solana'
        ? `<input id="wDest" class="wideInput" placeholder="Your Solana wallet address" value="${esc(wform.wDest)}" autocomplete="off" spellcheck="false">`
        : `<p class="muted">${c.bank ? 'Bank details are collected by our payout partner.' : 'Cash-out to your bank in your own currency opens when our payout partner is connected. For now use a Solana wallet (e.g. Phantom) and sell there.'}</p>`}
      <p class="muted" id="cashQuote">${cq ? `Fee ${(c.withdrawFeeBps ?? 100) / 100}% · you receive <b>${esc(cq.net.toLocaleString(undefined, { maximumFractionDigits: 6 }))} ${wform.wAsset === 'VX' ? esc(SYM()) : 'USDC'}</b>${cq.usd != null ? ` (≈ ${esc(money(cq.usd, 'USD'))})` : ''}` : `Minimum $${c.minUsd ?? 5}. Daily limit $${c.dailyLimitUsd ?? 0}, $${left.toFixed(2)} left today.`}</p>
      ${wform.wMethod === 'agent' ? '' : `<button class="btn" data-act="withdraw">Request cash-out</button>
      <p class="muted small">First cash-outs, new accounts and large amounts are checked by a person, usually within 24 hours. You can cancel while it's in review.</p>
      ${cashRows ? `<h3 class="small">Your cash-outs</h3><div class="list">${cashRows}</div>` : ''}`}`,
    agent: w.agent ? agentPanelHtml(w.agent) : '',
    activity: `<div class="list">${rows || '<p class="muted">Nothing yet.</p>'}</div>`,
  }[tab];

  openModal('wallet', `
    <h2>Wallet</h2>
    <div class="balance">
      <span class="big">${esc(vx(w.balance))}</span>
      <span class="muted">${usd != null ? `≈ ${esc(money(usd, 'USD'))}${currency() !== 'USD' ? ` · ≈ ${esc(money(usd * rate()))}` : ''}` : ''}${w.priceUsd ? ` · 1 ${esc(w.token.symbol)} = ${esc(unitPrice(w.priceUsd * rate()))}` : ''}</span>
      ${w.usdc ? `<span class="muted"><b style="color:var(--text)">${esc(usdcFmt(w.usdc))}</b>${currency() !== 'USD' ? ` · ≈ ${esc(money((w.usdc / 1e6) * rate()))}` : ''}</span>` : ''}
      ${w.inPlay ? `<span class="muted">Plus ${esc(vx(w.inPlay))} in a game right now</span>` : ''}
    </div>
    ${w.month ? `<div class="moneyStrip">
      <div><small>This month: ${esc(SYM())} games</small><b>${w.month.bets}</b></div>
      <div><small>This month: won</small><b>${esc(vx(w.month.won))}</b></div>
      <div><small>This month overall</small><b class="${w.month.net >= 0 ? 'win' : 'loss'}">${w.month.net >= 0 ? '+' : '−'}${esc(vx(Math.abs(w.month.net)))}</b></div>
      <div><small>Referral earnings</small><b>${esc(vx(w.allTime?.referral || 0))}</b></div>
    </div>` : ''}
    ${w.referral ? `<button class="refMini" data-nav="invite"><span>🎁 <b>Invite & earn</b> · ${esc(w.referral.tier?.name || 'Bronze')}: ${(w.referral.tier?.bps || 2000) / 100}% of the fee from friends you invite</span><span>${w.referral.joined} joined ›</span></button>` : ''}
    <label class="muted">Show value in
      <select id="currencySel">${w.currencies.map((cur) => `<option ${cur === currency() ? 'selected' : ''}>${cur}</option>`).join('')}</select>
    </label>
    <div class="wTabs">${tabs.map(([id, label]) => `<button data-wtab="${id}" class="${tab === id ? 'on' : ''}">${label}</button>`).join('')}</div>
    <div class="card inner">${body}</div>
    <button class="btn ghost" data-act="close">Close</button>`);
}

// ---------- share card ----------
function drawCard() {
  const g = app.game, { outcome, change, delta } = resultInfo();
  const W = 1200, H = 630, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#11162a'); bg.addColorStop(1, '#0b0d12');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(200,255,61,.07)';
  x.beginPath(); x.moveTo(560, 0); x.lineTo(760, 0); x.lineTo(440, H); x.lineTo(240, H); x.fill();

  x.fillStyle = '#eef1f7'; x.font = '900 34px Inter, sans-serif';
  x.fillText('VERSUS', 60, 80);
  x.fillStyle = '#c8ff3d'; x.fillText('X', 60 + x.measureText('VERSUS').width + 4, 80);

  x.fillStyle = outcome === 'loss' ? '#eef1f7' : '#c8ff3d';
  x.font = '900 96px Inter, sans-serif';
  x.fillText({ win: 'I WON', loss: 'GG', draw: 'DRAW' }[outcome] || 'GG', 60, 230);
  x.fillStyle = '#8a93a8'; x.font = '500 30px Inter, sans-serif';
  x.fillText(`${meta(g.game).name}${g.tc ? ` · ${meta(g.game).formats.find((f) => f.id === g.tc)?.label || g.tc}` : ''}${g.practice ? ' · practice' : ''}`, 60, 285);
  x.fillStyle = '#eef1f7'; x.font = '700 34px Inter, sans-serif';
  const me = g.players[g.you];
  x.fillText(`${me.name}  vs  ${opponents(g).map((s) => nameOf(g, s)).join(', ')}`.slice(0, 44), 60, 370);
  if (change) {
    x.fillStyle = delta >= 0 ? '#c8ff3d' : '#ff5c7a'; x.font = '800 44px Inter, sans-serif';
    x.fillText(`${change.after}  (${delta >= 0 ? '+' : ''}${delta})`, 60, 440);
  }
  x.fillStyle = '#8a93a8'; x.font = '500 26px Inter, sans-serif';
  x.fillText(`Play me → ${location.host}`, 60, H - 60);

  const bigText = (main, sub) => {
    x.fillStyle = '#eef1f7'; x.font = '900 110px Inter, sans-serif'; x.textAlign = 'center';
    x.fillText(main, W - 300, 340);
    x.font = '600 30px Inter, sans-serif'; x.fillStyle = '#8a93a8';
    x.fillText(sub, W - 300, 390);
    x.textAlign = 'left';
    return c;
  };
  const opp1 = opponents(g)[0];
  if (g.game === 'connect4') {
    const S = 60, ox = W - 60 - S * 7, oy = (H - S * 6) / 2;
    x.fillStyle = '#2552c9'; x.fillRect(ox - 10, oy - 10, S * 7 + 20, S * 6 + 20);
    g.state.board.forEach((v, i) => {
      x.beginPath(); x.arc(ox + (i % 7) * S + S / 2, oy + Math.floor(i / 7) * S + S / 2, S * 0.4, 0, Math.PI * 2);
      x.fillStyle = v === 'w' ? '#e3262e' : v === 'b' ? '#f5c518' : '#0b1230'; x.fill();
    });
    return c;
  }
  if (['wordduel', 'picture', 'blocks', 'bubbles', 'crossword', 'pieces'].includes(g.game)) return bigText(`${g.state.scores[g.you]} : ${g.state.scores[opp1]}`, 'points');
  if (g.game === 'knockout') return bigText(`${g.state.left[g.you]} : ${g.state.left[opp1]}`, 'bears left on the ice');
  if (g.game === 'sea') return bigText(`${g.state.left[g.you].length} : ${g.state.left[opp1].length}`, 'ships afloat');
  if (g.game === 'rps') return bigText(`${g.state.wins[g.you]} : ${g.state.wins[opp1]}`, 'throws won');
  if (g.game === 'numduel') return bigText(`${g.state.theirs ?? '?'}`, 'their number');
  if (g.game === 'wordhunt' || g.game === 'archery') return bigText(`${g.state.scores[g.you]} : ${g.state.scores[opp1]}`, 'points');
  if (g.game === 'jackpot') return bigText(`Team ${g.state.team}`, g.result?.reason === 'jackpot' ? 'JACKPOT!' : 'final score');
  if (g.game === 'whot') {
    x.fillStyle = '#eef1f7'; x.font = '900 110px Inter, sans-serif'; x.textAlign = 'center';
    x.fillText(g.result?.reason === 'checkup' ? 'CHECK UP' : 'MARKET', W - 300, 340);
    x.font = '600 30px Inter, sans-serif'; x.fillStyle = '#8a93a8';
    x.fillText(g.result?.reason === 'checkup' ? 'last card played' : 'finished on count', W - 300, 390);
    x.textAlign = 'left';
    return c;
  }
  if (g.game === 'blackjack') {
    x.fillStyle = '#eef1f7'; x.font = '900 120px Inter, sans-serif'; x.textAlign = 'center';
    x.fillText(`${g.state.score[g.you]} : ${g.state.score[opp1]}`, W - 300, 340);
    x.font = '600 30px Inter, sans-serif'; x.fillStyle = '#8a93a8';
    x.fillText('points', W - 300, 390);
    x.textAlign = 'left';
    return c;
  }
  // final position
  const S = 46, ox = W - 60 - S * 10, oy = (H - S * 10) / 2;
  x.fillStyle = '#3a2615'; x.fillRect(ox - 8, oy - 8, S * 10 + 16, S * 10 + 16);
  for (let i = 0; i < 100; i++) {
    const d = displayIndex(i), r = Math.floor(d / 10), col = d % 10;
    const real = Math.floor(i / 10) + (i % 10);
    x.fillStyle = real % 2 ? '#84552f' : '#ecd9b0';
    x.fillRect(ox + col * S, oy + r * S, S, S);
    const p = g.state.board[i];
    if (!p) continue;
    x.beginPath(); x.arc(ox + col * S + S / 2, oy + r * S + S / 2, S * 0.4, 0, Math.PI * 2);
    x.fillStyle = colorOf(p) === 'w' ? '#f4ecdc' : '#1e1e23'; x.fill();
    if (p === p.toUpperCase()) {
      x.fillStyle = '#e9c46a'; x.font = `${S * 0.5}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('♛', ox + col * S + S / 2, oy + r * S + S / 2 + 1);
      x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    }
  }
  return c;
}

// Make the card image right away (no waiting), so the share sheet still counts as the player's click.
function cardBlob() {
  const data = atob(drawCard().toDataURL('image/png').split(',')[1]);
  const bytes = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
  return new Blob([bytes], { type: 'image/png' });
}

function shareResult() {
  const g = app.game;
  const { outcome } = resultInfo();
  const name = meta(g.game).name;
  const text = outcome === 'win' ? `I just won at ${name} on CantBeatMe 🏆 Think you can beat me? ${inviteLink()}`
    : `${name} on CantBeatMe ⚔️ Come play: ${inviteLink()}`;
  app.shareText = text;
  let blob = null;
  try { blob = cardBlob(); } catch (e) { console.warn('share card', e); }
  const file = blob && new File([blob], 'cantbeatme-result.png', { type: 'image/png' });
  if (file && navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file], text }).catch((e) => { if (e.name !== 'AbortError') openShareSheet(blob, text); });
    return;
  }
  openShareSheet(blob, text);
}

// Fallback for desktops: every option is a plain link or button the player clicks, so nothing gets blocked.
function openShareSheet(blob, text) {
  const url = blob ? URL.createObjectURL(blob) : null;
  openModal('share', `<h2>Share your result</h2>
    ${url ? `<img class="sharePreview" src="${url}" alt="Your result card">` : ''}
    <div class="resultGrid">
      ${url ? `<a class="btn" href="${url}" download="cantbeatme-result.png" data-act="downloadCard">Download image</a>` : ''}
      <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn ghost" href="https://x.com/intent/post?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Post on X</a>
      <button class="btn ghost" data-act="copyShare">Copy text</button>
    </div>
    <button class="btn ghost" data-act="backToResult">Back</button>`);
}

function exitGame() {
  const g = app.game;
  if (g?.ended) send({ type: 'rematchNo', matchId: g.id });
  stopVoice();
  closeModal();
  openMenu(g?.game || app.menuGame, true);
}

// Find someone else for the same game, format and bet.
function newOpponent() {
  const g = app.game;
  if (g?.ended) send({ type: 'rematchNo', matchId: g.id });
  closeModal();
  openMenu(g.game);
  const whole = g.stake ? g.stake.amount / 10 ** DEC() : null;
  if (whole && !(app.wallet?.presets || []).includes(whole)) {
    $('#offerAmount').value = whole;
    app.offerTc = g.tc;
    renderMenu();
    return toast('Post a challenge for the same amount below, or pick another one');
  }
  app.stake = whole;
  renderMenu();
  startSearch(g.tc);
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 2800);
}

// ---------- 4 in a row ----------
// 3D views for the games (loaded the first time each one is shown). Each keeps the rules where they
// are: it gets the state with set() and calls back on taps. Without WebGL the flat version stays.
const views3d = {};
// The 3D table is the game. The flat drawing is only the fallback for phones without WebGL
// (chess keeps its own top view, the way chess sites show it).
function viewSwitch() {}
const wants3d = () => true;

function view3d(name, { table, load }, data) {
  const v = (views3d[name] ||= { view: null, loading: null, failed: false, last: null });
  v.last = data;
  if (v.failed) return null;
  if (v.view) { v.view.set(data); return v.view; }
  v.loading ||= sure(load)
    .then((view) => {
      v.view = view;
      v.failed = !view;
      $(table).classList.toggle('is3d', !!view && wants3d(name));
      if (view) viewSwitch(name, $(table));
      if (view && v.last) view.set(v.last);
    })
    .catch((e) => { console.warn(`3D ${name} unavailable`, e); v.failed = true; $(table).classList.remove('is3d', 'wait3d'); });
  return null;
}

// disc colours by seat: red, yellow, then green and blue at bigger tables
const C4_NAMES = { w: 'Red', b: 'Yellow', g: 'Green', u: 'Blue' };
const c4Colour = (st, side) => ['w', 'b', 'g', 'u'][(st.sides || ['w', 'b']).indexOf(side)] || 'w';

function renderC4() {
  const g = app.game, st = g.state;
  renderBars();
  const win = new Set(st.result?.line || []);
  const cols = st.cols || 7, rows = st.rows || 6;
  const last = st.lastMove ? st.lastMove.row * cols + st.lastMove.col : -1;
  const animate = last !== g.dropShown;
  g.dropShown = last;
  $('#c4Board').style.setProperty('--cols', cols);
  $('#c4Board').style.setProperty('--rows', rows);
  $('#c4Board').innerHTML = [...Array(cols).keys()].map((c) => `<div class="c4Col" data-c4col="${c}">${
    [...Array(rows).keys()].map((r) => {
      const i = r * cols + c, v = st.board[i];
      // coordinates like a chess board: columns A, B, C… and rows 1, 2, 3… counted from the bottom
      const rowLbl = c === 0 ? `<i class="c4Row">${rows - r}</i>` : '';
      return `<div class="c4Cell">${rowLbl}${v ? `<div class="c4Disc ${c4Colour(st, v)} ${i === last && animate ? 'drop' : ''} ${win.has(i) ? 'win' : ''}"></div>` : ''}</div>`;
    }).join('')}<i class="c4File">${String.fromCharCode(65 + c)}</i></div>`).join('');
  const mine = !g.ended && !st.result && st.turn === g.you && !g.pending;
  const fresh = g.c4Seen !== g.id;
  g.c4Seen = g.id;
  const v = view3d('connect4', { table: '#c4Table', load: () => import('/versusx/c4-3d.js').then((m) => m.createC4($('#c43d'), { onDrop: c4Drop })) },
    { board: st.board, cols, rows, sides: st.sides || ['w', 'b'], last: st.lastMove, win: st.result?.line || [], canPlay: mine, you: g.you, fresh });
  if (v && st.result?.line && g.c4Cheered !== g.id) { g.c4Cheered = g.id; setTimeout(() => v.celebrate(), 500); }
  $('#status').className = 'status';
  $('#status').textContent = g.ended || st.result ? 'Game over' : mine ? `Your turn (${C4_NAMES[c4Colour(st, g.you)]})` : g.mode === 'bot' ? 'Computer is thinking…' : `${nameOf(g, st.turn)}'s turn`;
  if (!g.ended) $('#resignBtn').textContent = g.mode === 'bot' || g.practice ? 'Leave' : 'Resign';
  $('#resignBtn').disabled = g.ended;
  showSocialButtons(g);
  renderPot();
}

function c4Drop(col) {
  const g = app.game;
  if (!g || g.game !== 'connect4' || g.ended || g.pending || g.state.result || g.state.turn !== g.you) return;
  if (!c4.legalCols(g.state).includes(col)) return;
  ahead(g, c4.view(c4.applyMove(g.state, { col })));
  g.moveList.push({ col });
  sound('move');
  render();
  send({ type: 'move', matchId: g.id, move: { col } });
}

// ---------- word hunt ----------
const whPoints = (len) => (len < 3 ? 0 : len >= 8 ? 2200 + 400 * (len - 8) : { 3: 100, 4: 400, 5: 800, 6: 1400, 7: 1800 }[len]);
const wh = { path: null };
const whTouching = (a, b) => a !== b && Math.abs((a >> 2) - (b >> 2)) <= 1 && Math.abs((a & 3) - (b & 3)) <= 1;

// The page knows which words are on the grid (scrambled, see hash.js), so a swipe is answered the moment you let go.
// Good words go to the server, which checks them again and keeps the real score; until it has, they wait here.
function whState(g) {
  return (g.wh ||= { keys: g.extra?.keys ? new Set(g.extra.keys) : null, sent: [], built: false, seen: g.state.last && `${g.state.last.word}|${g.state.found.length}|${g.state.last.why}` });
}
function whSay(ok, word, text) {
  const w = $('#whWord');
  w.className = 'whWord';
  w.textContent = `${word.toUpperCase()}${text}`;
  void w.offsetWidth;
  w.className = `whWord ${ok ? 'ok' : 'bad'}`;
  if (ok) sound('capture'); else { try { navigator.vibrate?.(25); } catch {} }
}
function whTry(path) {
  const g = app.game, W = whState(g), word = path.map((i) => g.state.grid[i]).join('').toLowerCase();
  if (word.length < 3) return;
  const go = () => send({ type: 'move', matchId: g.id, move: { action: 'word', path } });
  if (!W.keys) return go(); // an older server: it answers
  if (g.state.found.includes(word) || W.sent.includes(word)) return whSay(false, word, ': already found');
  if (!W.keys.has(wordKey(g.extra.salt, word))) return whSay(false, word, ': not a word');
  W.sent.push(word);
  whSay(true, word, ` +${whPoints(word.length)}`);
  go();
  whTotals();
}
function whTotals() {
  const g = app.game, st = g.state, W = whState(g);
  W.sent = g.ended || st.result ? [] : W.sent.filter((w) => !st.found.includes(w));
  $('#whScore').textContent = `You ${st.scores[g.you] + W.sent.reduce((a, w) => a + whPoints(w.length), 0)}`;
  const html = [...st.found, ...W.sent].reverse().slice(0, 30).map((w) => `<span>${esc(w.toUpperCase())}</span>`).join('');
  if (W.html !== html || !W.built) { W.html = html; $('#whFound').innerHTML = html; }
}

function renderWH() {
  const g = app.game, st = g.state, opp = opponents(g)[0], W = whState(g);
  renderBars();
  whTotals();
  $('#whOpp').textContent = opponents(g).length > 1
    ? opponents(g).map((x) => `${nameOf(g, x)} ${st.scores[x]}`).join(' · ')
    : `${nameOf(g, opp)} ${st.scores[opp]} · ${st.counts[opp]} words`;
  if (!W.built) { // the letters never change: built once, so an update never touches a swipe
    W.built = true;
    $('#whGrid').innerHTML = st.grid.map((l, i) => `<div class="whTile" data-wh="${i}">${l === 'QU' ? 'Qu' : l}</div>`).join('');
    $('#whWord').textContent = ''; $('#whWord').className = 'whWord';
  }
  const lastKey = st.last && `${st.last.word}|${st.found.length}|${st.last.why}`;
  if (st.last && lastKey !== W.seen) {
    W.seen = lastKey;
    if (!W.keys) whSay(st.last.ok, st.last.word, st.last.ok ? ` +${st.last.points}` : `: ${st.last.why}`); // else you've already been told
  }
  paintWH();
  $('#status').className = 'status';
  $('#status').textContent = g.ended || st.result ? 'Time!' : st.turn === g.you ? 'Swipe words!' : 'Time is up: waiting…';
  $('#resignBtn').disabled = g.ended;
  showSocialButtons(g);
  renderPot();
}

function paintWH() {
  const g = app.game, path = wh.path || [];
  for (const t of document.querySelectorAll('.whTile')) t.classList.toggle('on', path.includes(Number(t.dataset.wh)));
  if (path.length) {
    const w = $('#whWord');
    w.className = 'whWord';
    w.textContent = path.map((i) => g.state.grid[i]).join('');
  }
}

// where the tiles are is measured once, when the finger goes down
function whMeasure() { wh.tiles = [...document.querySelectorAll('.whTile')].map((t) => ({ x: 0, y: 0, r: 0, ...(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2, r: width * 0.42 }))(t.getBoundingClientRect()) })); }
// only the middle of a tile counts, so diagonal swipes don't clip the corners of others
function whTileAt(x, y) {
  const i = wh.tiles.findIndex((t) => Math.hypot(x - t.x, y - t.y) <= t.r);
  return i < 0 ? null : i;
}
function whOver(i) {
  const p = wh.path;
  if (i == null || p[p.length - 1] === i) return false;
  if (p.includes(i)) { if (p[p.length - 2] !== i) return false; p.pop(); return true; } // slide back to undo a letter
  if (!whTouching(p[p.length - 1], i)) return false;
  p.push(i);
  return true;
}
const whCanPlay = () => app.game?.game === 'wordhunt' && !app.game.ended && app.game.state.turn === app.game.you;
$('#whGrid').addEventListener('pointerdown', (e) => {
  if (!whCanPlay()) return;
  whMeasure();
  const i = whTileAt(e.clientX, e.clientY);
  if (i == null) return;
  try { $('#whGrid').setPointerCapture(e.pointerId); } catch {} // keep tracking the finger even if it leaves the board
  wh.path = [i]; wh.at = [e.clientX, e.clientY];
  paintWH();
});
$('#whGrid').addEventListener('pointermove', (e) => {
  if (!wh.path) return;
  // a fast finger moves several tiles between two events: follow the whole line it drew, not just where it is now
  let changed = false;
  const events = e.getCoalescedEvents?.() || [];
  for (const ev of events.length ? events : [e]) {
    const [x0, y0] = wh.at, dx = ev.clientX - x0, dy = ev.clientY - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(4, wh.tiles[0].r / 3)));
    for (let k = 1; k <= n; k++) changed = whOver(whTileAt(x0 + (dx * k) / n, y0 + (dy * k) / n)) || changed;
    wh.at = [ev.clientX, ev.clientY];
  }
  if (changed) paintWH();
});
const whRelease = () => {
  const path = wh.path;
  wh.path = null;
  paintWH();
  if (path && whCanPlay()) whTry(path);
};
$('#whGrid').addEventListener('pointerup', whRelease);
$('#whGrid').addEventListener('pointercancel', () => { wh.path = null; paintWH(); });

// ---------- archery ----------
const AR_SCALE = 24; // pixels per target unit on the 600px canvas
const ar = { down: 0, aim: null, raf: 0 };
function swayAt(sway, ms) {
  const t = ms / 1000;
  return { x: sway.ax * Math.sin(2 * Math.PI * sway.fx * t + sway.px), y: sway.ay * Math.sin(2 * Math.PI * sway.fy * t + sway.py) };
}

function drawTarget() {
  const g = app.game, st = g.state, cv = $('#arCanvas'), x = cv.getContext('2d');
  x.clearRect(0, 0, 600, 600);
  x.shadowBlur = 0;
  // a printed paper target on its straw boss: white, black, blue, red and gold rings
  x.fillStyle = '#d8c79a'; x.fillRect(300 - 10.6 * AR_SCALE, 300 - 10.6 * AR_SCALE, 21.2 * AR_SCALE, 21.2 * AR_SCALE);
  x.fillStyle = '#f4efe2'; x.fillRect(300 - 10.2 * AR_SCALE, 300 - 10.2 * AR_SCALE, 20.4 * AR_SCALE, 20.4 * AR_SCALE);
  const rings = ['#ffffff', '#ffffff', '#1d1d1d', '#1d1d1d', '#2f7de1', '#2f7de1', '#e2343b', '#e2343b', '#f2c418', '#f2c418'];
  for (let i = 0; i < 10; i++) {
    x.beginPath();
    x.arc(300, 300, (10 - i) * AR_SCALE, 0, Math.PI * 2);
    x.fillStyle = rings[i];
    x.fill();
    x.lineWidth = 1.5; x.strokeStyle = i === 2 || i === 3 ? '#ffffff' : '#1d1d1d'; x.stroke();
    // the ring's score, printed small on the right
    x.fillStyle = i === 2 || i === 3 ? '#ffffff' : '#1d1d1d'; x.font = '700 13px Inter, sans-serif'; x.textAlign = 'center';
    x.fillText(String(i + 1), 300 + (10 - i - 0.5) * AR_SCALE, 304);
  }
  // wind arrow
  const w = st.wind;
  x.save();
  x.translate(300, 40);
  x.rotate(w.dir);
  x.strokeStyle = '#1d3557'; x.fillStyle = '#1d3557'; x.lineWidth = 5;
  const len = 18 + w.mph * 4;
  x.beginPath(); x.moveTo(-len / 2, 0); x.lineTo(len / 2, 0); x.stroke();
  x.beginPath(); x.moveTo(len / 2 + 10, 0); x.lineTo(len / 2 - 4, -9); x.lineTo(len / 2 - 4, 9); x.fill();
  x.restore();
  // arrows already shot (the opponent's appear once both have shot)
  const opp = opponents(g)[0];
  // arrow holes: a dark hole with the fletching colour round it (green you, red them)
  const dot = (p, color) => {
    const cx = 300 + p.x * AR_SCALE, cy = 300 + p.y * AR_SCALE;
    x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI * 2); x.fillStyle = color; x.fill();
    x.beginPath(); x.arc(cx, cy, 3.5, 0, Math.PI * 2); x.fillStyle = '#111'; x.fill();
    x.lineWidth = 2; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI * 2); x.stroke();
  };
  st.shots[opp].forEach((p) => dot(p, '#c62828'));
  st.shots[g.you].forEach((p) => dot(p, '#2e7d32'));
  if (st.shot) dot(st.shot, '#2e7d32');
  // the sight while drawing
  if (ar.aim) {
    const sw = swayAt(st.sway, performance.now() - ar.down);
    const px = 300 + (ar.aim.x + sw.x) * AR_SCALE, py = 300 + (ar.aim.y + sw.y) * AR_SCALE;
    x.strokeStyle = '#111111'; x.lineWidth = 3;
    x.beginPath(); x.arc(px, py, 16, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(px - 26, py); x.lineTo(px + 26, py); x.moveTo(px, py - 26); x.lineTo(px, py + 26); x.stroke();
  }
}

function renderAR() {
  const g = app.game, st = g.state, opp = opponents(g)[0];
  renderBars();
  $('#arEnd').textContent = `Arrow ${Math.min(st.end, st.arrows)} of ${st.arrows}`;
  const arrow = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][Math.round(((st.wind.dir % (2 * Math.PI)) / (Math.PI / 4))) % 8];
  $('#arWind').textContent = `Wind ${st.wind.mph.toFixed(1)} mph ${arrow}`;
  const scoreText = `You ${st.scores[g.you]} · ${nameOf(g, opp)} ${st.scores[opp]}`;
  if (views3d.archery?.view?.busy?.()) setTimeout(() => { if (app.game === g) $('#arScore').textContent = scoreText; }, 2600);
  else $('#arScore').textContent = scoreText;
  const canShoot = !g.ended && st.turn === g.you && !g.pending;
  $('#arInfo').textContent = g.ended || st.result ? 'Finished'
    : canShoot ? (ar3dOn() ? 'Hold to draw the bow · slide to steer the sight (mind the wind) · let go to shoot' : 'Press and hold to draw · move to aim · let go to shoot')
    : st.shot ? `Your arrow: ${st.shot.score}. Waiting for ${nameOf(g, opp)}…` : 'Waiting…';
  if (st.end !== g.arEnd) {
    if (g.arEnd && st.shots[g.you].length) {
      const i = st.shots[g.you].length - 1;
      // below a 9, say which way it went (the target counts y downwards), so the next arrow can be better
      const sh = st.shots[g.you][i], off = Math.hypot(sh.x, sh.y);
      const way = sh.score >= 9 || off < 0.6 ? '' : [sh.y < -off * 0.38 ? 'high' : sh.y > off * 0.38 ? 'low' : '', sh.x < -off * 0.38 ? 'left' : sh.x > off * 0.38 ? 'right' : ''].filter(Boolean).join(' and ');
      const msg = `End ${i + 1}: you ${sh.score}${way ? ` (${way})` : ''}, ${nameOf(g, opp)} ${st.shots[opp][i].score}`;
      const sc = st.shots[g.you][i].score;
      if (sc >= 9) setTimeout(() => bigPop(sc === 10 ? 'BULLSEYE!' : 'NICE!'), ar3dOn() ? 2300 : 0);
      else if (sc === 0) setTimeout(() => bigPop('MISS', true), ar3dOn() ? 2300 : 0);
      setTimeout(() => toast(msg), ar3dOn() ? 2600 : 0); // after the arrow has landed
    }
    g.arEnd = st.end;
  }
  drawTarget();
  view3d('archery', { table: '#arStage', load: () => import('/versusx/archery3d.js').then((m) => m.createArchery3d($('#ar3d'))) },
    { mine: st.shots[g.you], theirs: st.shots[opp], latest: st.shot });
  $('#status').className = 'status';
  $('#status').textContent = '';
  $('#resignBtn').disabled = g.ended;
  showSocialButtons(g);
  renderPot();
}

function arUnits(e) {
  const r = $('#arCanvas').getBoundingClientRect();
  const k = 600 / r.width;
  return { x: (((e.clientX - r.left) * k) - 300) / AR_SCALE, y: (((e.clientY - r.top) * k) - 300) / AR_SCALE };
}
const arCanShoot = () => app.game?.game === 'archery' && !app.game.ended && app.game.state.turn === app.game.you && !app.game.pending;
function arLoop() {
  drawTarget();
  // the 3D range shows the sight (with the sway) on the target and the arrow's path to it
  if (ar.aim) {
    const sw = swayAt(app.game.state.sway, performance.now() - ar.down);
    views3d.archery?.view?.aimAt({ x: ar.aim.x + sw.x, y: ar.aim.y + sw.y });
    ar.raf = requestAnimationFrame(arLoop);
  }
}
const ar3dOn = () => !!views3d.archery?.view && $('#arStage').classList.contains('is3d');
// 3D: the finger steers the sight from the middle of the target (slowly, for fine aim); flat: point at the target
function arSteer(e) {
  if (!ar3dOn()) return arUnits(e);
  const r = $('#arStage').getBoundingClientRect(), gain = 26 / r.width;
  return { x: ar.base.x + (e.clientX - ar.start.x) * gain, y: ar.base.y + (e.clientY - ar.start.y) * gain };
}
const arAiming = (on) => { $('#arStage').classList.toggle('aiming', on); views3d.archery?.view?.aiming(on); };
$('#arStage').addEventListener('pointerdown', (e) => {
  if (!arCanShoot()) return;
  try { $('#arStage').setPointerCapture(e.pointerId); } catch {} // keep tracking the finger even if it leaves the board
  if (views3d.archery?.view?.busy?.()) return; // the last arrow is still flying
  arAiming(true);
  ar.down = performance.now();
  ar.start = { x: e.clientX, y: e.clientY };
  ar.base = { x: 0, y: 0 };
  ar.aim = arSteer(e);
  arLoop();
});
$('#arStage').addEventListener('pointermove', (e) => { if (ar.aim) ar.aim = arSteer(e); });
$('#arStage').addEventListener('pointerup', () => {
  if (!ar.aim) return;
  const held = Math.round(performance.now() - ar.down), aim = ar.aim;
  ar.aim = null;
  cancelAnimationFrame(ar.raf);
  arAiming(false);
  if (!arCanShoot()) return drawTarget();
  if (held < 350 && ar3dOn()) { toast('Hold a moment to draw the bow, then let go'); return drawTarget(); }
  app.game.pending = true;
  sound('capture');
  // where it should land: the sight (with sway) pushed by the wind; the server adds the hand shake
  const st = app.game.state, sw = swayAt(st.sway, held), drift = st.wind.mph * 0.12;
  views3d.archery?.view?.shoot({ x: aim.x + sw.x + Math.cos(st.wind.dir) * drift, y: aim.y + sw.y + Math.sin(st.wind.dir) * drift });
  send({ type: 'move', matchId: app.game.id, move: { action: 'shoot', x: Math.round(aim.x * 100) / 100, y: Math.round(aim.y * 100) / 100, held } });
});
$('#arStage').addEventListener('pointercancel', () => { ar.aim = null; arAiming(false); drawTarget(); });

// ---------- chat ----------
function setupSocial(g) {
  stopVoice();
  $('#chatInput').value = '';
  // wide screens show the chat open beside the board; phones open it with the Chat button
  $('#chatBox').classList.toggle('hidden', g.mode === 'bot' || !matchMedia('(min-width: 900px)').matches);
  renderChat();
  showSocialButtons(g);
}

function showSocialButtons(g) {
  const online = g.mode === 'online';
  $('#chatBtn').classList.toggle('hidden', !online || g.practice); // nobody to chat with
  const sp = SPEEDS[g.speed || 'normal'];
  $('#speedBtn').classList.toggle('hidden', !g.practice || g.ended || NO_SPEED.has(g.game));
  $('#speedBtn').dataset.icon = sp[0];
  $('#speedBtn').textContent = `${sp[0]} ${sp[1]}`;
  const noVoice = !online || g.practice || !('RTCPeerConnection' in window) || !navigator.mediaDevices;
  $('#micBtn').classList.toggle('hidden', noVoice);
  $('#speakerBtn').classList.toggle('hidden', noVoice);
  $('#micBtn').classList.toggle('on', voice.mic);
  $('#micBtn').textContent = voice.mic ? '🎤 Mic on' : '🎤 Mic off';
  $('#micBtn').setAttribute('aria-pressed', voice.mic);
  $('#micBtn').dataset.icon = voice.mic ? '🎙️' : '🎤';
  $('#speakerBtn').dataset.icon = voice.speaker ? '🔊' : '🔈';
  $('#speakerBtn').classList.toggle('on', voice.speaker);
  $('#speakerBtn').textContent = voice.speaker ? '🔊 Speaker on' : '🔈 Speaker off';
  $('#speakerBtn').setAttribute('aria-pressed', voice.speaker);
  $('#chatBadge').classList.toggle('hidden', !g.unread);
  $('#chatBadge').textContent = g.unread || '';
}

function renderChat() {
  const g = app.game;
  if (!g) return;
  const log = $('#chatLog');
  log.innerHTML = (g.chat || []).map((c) => `<div class="msg ${c.side === g.you ? 'mine' : ''}"><b>${esc(c.side === g.you ? 'You' : nameOf(g, c.side))}</b>${esc(c.text)}</div>`).join('')
    || '<p class="empty">Say hi. Be nice: links and phone numbers are removed. <button class="link" id="reportBtn">Report a player</button></p>';
  if ((g.chat || []).length) log.insertAdjacentHTML('beforeend', '<button class="link small" id="reportBtn">Report a player</button>');
  log.scrollTop = log.scrollHeight;
}

function onChat(msg) {
  const g = app.game;
  g.chat.push({ side: msg.side, text: msg.text, at: msg.at });
  if (g.chat.length > 100) g.chat.shift();
  renderChat();
  if (msg.side !== g.you) {
    showBubble(msg.side, msg.text);
    if ($('#chatBox').classList.contains('hidden')) g.unread = (g.unread || 0) + 1;
    showSocialButtons(g);
  }
}

function toggleChat() {
  const g = app.game;
  $('#chatBox').classList.toggle('hidden');
  g.unread = 0;
  showSocialButtons(g);
  if ($('#chatBox').classList.contains('hidden')) return;
  renderChat();
  if (matchMedia('(min-width: 900px)').matches) $('#chatInput').focus(); // on a phone the keyboard only comes up when you tap the box
}
// phones: touching the table puts the chat away
$('.arena').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.actions') || $('#chatBox').classList.contains('hidden') || matchMedia('(min-width: 900px)').matches) return;
  $('#chatInput').blur(); $('#chatBox').classList.add('hidden');
}, true);

$('#chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#chatInput').value.trim();
  if (!text || app.game?.mode !== 'online') return;
  send({ type: 'chat', matchId: app.game.id, text });
  $('#chatInput').value = '';
});

function openReport() {
  const g = app.game;
  openModal('report', `<h2>Report a player</h2>
    <p class="muted">The chat from this game is saved for a person to review.</p>
    <div class="list">${opponents(g).map((s) => `<div class="item"><span>${esc(nameOf(g, s))}</span><button class="btn small ghost" data-report="${s}">Report</button></div>`).join('')}</div>
    <button class="btn ghost" data-act="close">Cancel</button>`);
}

// ---------- voice chat (browsers talk to each other directly; the server only introduces them) ----------
// Two separate switches: 🎤 mic (they hear you) and 🔊 speaker (you hear them). You can listen without
// talking. Everyone with either switch on is connected; your mic track is only sent while the mic is on.
const voice = { mic: false, speaker: false, stream: null, peers: new Map(), muted: new Set(), blocked: new Set() };
const inCall = () => voice.mic || voice.speaker;
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

function voiceIcon(g, side) {
  const v = g.voice?.[side];
  if (!v) return '';
  if (side === g.you) return v.mic ? ' <span class="vIcon" title="Your microphone is on">🎤</span>' : '';
  if (!v.mic) return ' <span class="vIcon dim" title="Listening">🎧</span>';
  return ` <button class="vIcon ${voice.muted.has(side) ? 'muted' : ''}" data-mute="${side}" title="Tap to mute or unmute them">🎤</button>`;
}

const sendVoiceState = () => app.game && send({ type: 'voice', matchId: app.game.id, mic: voice.mic, speaker: voice.speaker });

async function toggleMic() {
  const g = app.game;
  if (!g || g.mode !== 'online') return;
  if (voice.mic) {
    voice.mic = false;
    voice.stream?.getTracks().forEach((t) => t.stop());
    voice.stream = null;
  } else {
    try {
      voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return toast('Microphone not allowed. Check your browser settings.');
    }
    voice.mic = true;
    toast('Mic on: players with their speaker on can hear you.');
  }
  for (const p of voice.peers.values()) attachMic(p);
  afterVoiceChange();
}

// Phones only play sound that starts from a tap. Remote voices start muted (always allowed) and are
// unmuted and (re)started here, inside the tap on Speaker, or on the next tap if the phone refused.
function playVoices() {
  for (const [side, p] of voice.peers) {
    p.audio.muted = !voice.speaker || voice.muted.has(side);
    if (p.audio.srcObject) p.audio.play().then(() => voice.blocked.delete(p.audio)).catch(() => voice.blocked.add(p.audio));
  }
}
addEventListener('pointerdown', () => { if (voice.blocked?.size) playVoices(); }, true);

function toggleSpeaker() {
  const g = app.game;
  if (!g || g.mode !== 'online') return;
  voice.speaker = !voice.speaker;
  playVoices();
  if (voice.speaker) toast('Speaker on: you hear everyone with their mic on.');
  afterVoiceChange();
}

function afterVoiceChange() {
  if (!inCall()) closePeers();
  sendVoiceState();
  showSocialButtons(app.game);
  renderBars();
}

function closePeers() {
  for (const p of voice.peers.values()) { p.pc.close(); p.audio.remove(); }
  voice.peers.clear();
}

function stopVoice() {
  voice.mic = false;
  voice.speaker = false;
  voice.stream?.getTracks().forEach((t) => t.stop());
  voice.stream = null;
  closePeers();
}

// put our mic on the connection (or take it off) without reconnecting
function attachMic(p) {
  const t = p.pc.getTransceivers()[0];
  if (!t) return;
  try { t.direction = 'sendrecv'; } catch {}
  t.sender.replaceTrack(voice.mic ? voice.stream?.getAudioTracks()[0] || null : null).catch(() => {});
}

function peerFor(side, { offer = false } = {}) {
  let p = voice.peers.get(side);
  if (p) return p;
  const g = app.game;
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const audio = document.createElement('audio');
  audio.autoplay = true;
  audio.playsInline = true;
  audio.muted = true; // unmuted by playVoices, from a tap
  document.body.appendChild(audio);
  if (offer) pc.addTransceiver('audio', { direction: 'sendrecv' });
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0] || new MediaStream([e.track]);
    audio.play().catch(() => {});
    if (voice.speaker) playVoices();
  };
  pc.onicecandidate = (e) => { if (e.candidate) send({ type: 'rtc', matchId: g.id, to: side, data: { candidate: e.candidate } }); };
  p = { pc, audio };
  voice.peers.set(side, p);
  if (offer) attachMic(p);
  return p;
}

// connect to everyone else in the call; the lower seat name makes the call so two calls never cross
async function syncVoice() {
  const g = app.game;
  if (!g) return;
  for (const side of opponents(g)) {
    const theirs = g.voice?.[side];
    const want = inCall() && !!theirs && (voice.mic || theirs.mic); // somebody has something to say
    if (!want && voice.peers.has(side)) {
      const p = voice.peers.get(side);
      p.pc.close(); p.audio.remove(); voice.peers.delete(side);
    }
    if (want && !voice.peers.has(side) && g.you < side) {
      const { pc } = peerFor(side, { offer: true });
      await pc.setLocalDescription(await pc.createOffer());
      send({ type: 'rtc', matchId: g.id, to: side, data: { sdp: pc.localDescription } });
    }
  }
}

// someone switched their mic on while we aren't listening: tell us once
function voiceNotice(g, before) {
  if (voice.speaker) return;
  for (const side of opponents(g)) {
    if (g.voice?.[side]?.mic && !before?.[side]?.mic) toast(`${nameOf(g, side)} turned their mic on. Tap 🔈 Speaker to listen.`);
  }
}

async function onRtc({ from, data }) {
  if (!inCall()) return;
  const p = peerFor(from);
  try {
    if (data.sdp) {
      await p.pc.setRemoteDescription(data.sdp);
      if (data.sdp.type === 'offer') {
        attachMic(p);
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        send({ type: 'rtc', matchId: app.game.id, to: from, data: { sdp: p.pc.localDescription } });
      }
    } else if (data.candidate) {
      await p.pc.addIceCandidate(data.candidate);
    }
  } catch (e) {
    console.warn('voice connection', e);
  }
}

// ---------- who's waiting: join anyone's game in one tap ----------
function waitRowHtml(r, i) {
  const m = meta(r.game), f = m.formats.find((x) => x.id === r.tc);
  const mine = r.players.some((p) => p.id === app.user?.id);
  const who = r.players.map((p) => `${p.name} ${p.rating}${p.provisional ? '?' : ''}`).join(', ');
  const seats = r.seats > 2 ? ` · ${r.players.length}/${r.seats} players` : '';
  return `<div class="waitRow"><span class="wi">${icon(r.game, 30)}</span>
    <div class="wt"><b>${esc(m.name)} · ${esc(f?.label || r.tc)}${seats}</b><small>${esc(who)}${r.kind === 'offer' ? ' · open challenge' : ' · searching'}</small></div>
    <span class="stakeTag">${r.stake ? esc(vxWhole(r.stake)) : 'Free'}</span>
    ${mine ? '<span class="muted small">You</span>' : `<button class="btn small" data-joinwait="${i}">Join</button>`}</div>`;
}

function renderWaiting() {
  const rows = app.waiting || [];
  $('#waitingHome').classList.toggle('hidden', !rows.length);
  $('#waitList').innerHTML = rows.map(waitRowHtml).join('');
  // while searching, show everyone else so a lonely search can switch to a real game
  const s = app.searching;
  const others = rows.map((r, i) => [r, i]).filter(([r]) => !r.players.some((p) => p.id === app.user?.id));
  $('#searchOthers').classList.toggle('hidden', !s || !others.length);
  $('#searchWaitList').innerHTML = others.map(([r, i]) => waitRowHtml(r, i)).join('');
}

function joinWaiting(i) {
  const r = app.waiting?.[i];
  if (r) joinRow(r);
}
function joinRow(r) {
  const go = () => {
    closeModal();
    hideAlertBar();
    if (app.searching) { send({ type: 'unqueue' }); stopSearch(); }
    if (r.kind === 'offer') return send({ type: 'acceptOffer', offerId: r.offerId });
    beginSearch({ game: r.game, tc: r.tc, stake: r.stake, join: r.userId });
  };
  if (!r.stake) return go();
  if (!app.wallet?.signedIn) return openSignIn(() => joinRow(r));
  const units = r.stake * 10 ** DEC();
  if (units > app.wallet.balance + (app.searching?.stake ? app.searching.stake * 10 ** DEC() : 0)) return openWallet(), toast('Not enough balance for that amount');
  confirmBet({ units, game: r.game, tc: r.tc, kind: r.kind === 'offer' ? 'accept' : 'queue' }, go);
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a');
  if (!t) return;
  if (t.id === 'logo') {
    e.preventDefault();
    return show('home');
  }
  if (t.dataset.go) return show(t.dataset.go === 'back' ? app.menuFrom || 'games' : t.dataset.go, { back: true });
  if (t.dataset.game) {
    const g = GAME_LIST.find((x) => x.id === t.dataset.game);
    return g.live ? openMenu(g.id) : toast(`${g.name} is coming soon`);
  }
  if (t.dataset.rtc) { app.rankTc = t.dataset.rtc; return renderMenu(); }
  if (t.dataset.mode) { app.mode = t.dataset.mode; return renderMenu(); }
  if (t.dataset.info) { app.info = t.dataset.info; renderMenu(); if (app.info === 'how') renderSlide(); return; }
  if (t.dataset.slide) { app.slide += Number(t.dataset.slide); app.slidePaused = true; return renderSlide(); }
  if (t.dataset.slideto) { app.slide = Number(t.dataset.slideto); app.slidePaused = true; return renderSlide(); }
  if (t.dataset.cat) {
    app.cat = t.dataset.cat;
    app.q = '';
    $('#searchInput').value = '';
    if (app.screen !== 'games') show('games'); else renderGames();
    return;
  }
  if (t.dataset.nav) return navTo(t.dataset.nav);
  if (t.dataset.rail) return slideRail(t.parentElement.querySelector('.tiles'), Number(t.dataset.rail));
  if (t.dataset.lb) return send({ type: 'leaderboard', game: t.dataset.lb });
  if (t.dataset.tjoin) return send({ type: 'tourneyJoin', id: t.dataset.tjoin });
  if (t.dataset.tgame) { app.tGame = t.dataset.tgame; return renderTourneys(); }
  if (t.dataset.tsize) { app.tSize = Number(t.dataset.tsize); return renderTourneys(); }
  if (t.dataset.tentry !== undefined) { app.tEntry = Number(t.dataset.tentry); return renderTourneys(); }
  if (t.dataset.tplay) { app.tPlay = t.dataset.tplay === '1'; return renderTourneys(); }
  if (t.dataset.tcancel) return askConfirm('Cancel this tournament?', 'Everyone who joined gets their entry back.', 'Cancel it', () => { closeModal(); send({ type: 'tourneyCancel', id: t.dataset.tcancel }); }, { danger: true });
  if (t.dataset.tlevel) { app.tLevel = t.dataset.tlevel; return renderTourneys(); }
  if (t.dataset.stake !== undefined) {
    const n = Number(t.dataset.stake) || null;
    const w = app.wallet;
    if (n && w?.maxStake != null && n > w.maxStake) return toast(`Your limit for now is ${vxWhole(w.maxStake)} per game. Play ranked games against different players to raise it.`);
    if (n && !w?.signedIn) return openSignIn(() => { app.stake = n; renderMenu(); });
    app.stake = n;
    return renderMenu();
  }
  if (t.dataset.otc) {
    app.offerTc = t.dataset.otc;
    return renderMenu();
  }
  if (t.dataset.accept) return acceptOffer(t.dataset.accept);
  if (t.dataset.wtab) { wform.tab = t.dataset.wtab; return renderWallet(); }
  if (t.dataset.convfrom) { wform.convFrom = t.dataset.convfrom; wform.convAmt = ''; return renderWallet(); }
  if (t.dataset.wasset) { wform.wAsset = t.dataset.wasset; wform.wAmt = ''; return renderWallet(); }
  if (t.dataset.wmethod) { wform.wMethod = t.dataset.wmethod; return renderWallet(); }
  if (t.dataset.fway) { wform.fWay = t.dataset.fway; return renderWallet(); }
  if (t.dataset.agent) return openAgentOrder(Number(t.dataset.agent), t.dataset.akind);
  if (t.dataset.p2p) return openP2p(t.dataset.p2p);
  if (t.dataset.p2pact) {
    const id = t.dataset.id, act = t.dataset.p2pact;
    if (act === 'release') return askConfirm('Release the USDC?', 'Only do this once the money is really in your account. It can’t be undone.', 'Release', () => send({ type: 'p2pAction', id, action: 'release' }));
    if (act === 'dispute') return askConfirm('Report a problem?', 'The money stays locked and a member of staff looks at the order and the messages.', 'Report', () => send({ type: 'p2pAction', id, action: 'dispute' }));
    return send({ type: 'p2pAction', id, action: act });
  }
  if (t.dataset.copy) { navigator.clipboard?.writeText(t.dataset.copy).then(() => toast('Copied')).catch(() => {}); return; }
  if (t.dataset.cancelw) return send({ type: 'cancelWithdrawal', id: t.dataset.cancelw });
  if (t.dataset.ftc) {
    app.friendTc = t.dataset.ftc;
    return renderMenu();
  }
  if (t.dataset.bot) { app.botLevel = t.dataset.bot; return markLevel(); }
  if (t.dataset.botspeed) return setBotSpeed(t.dataset.botspeed);
  if (t.id === 'speedBtn') return setBotSpeed({ slow: 'normal', normal: 'fast', fast: 'slow' }[app.game?.speed || 'normal']);
  if (t.dataset.ludorule) return app.onLudoRule?.(t.dataset.ludorule === 'safe');
  if (t.id === 'practiceStart') {
    return askLudoRule(app.botTc, (tc) => {
      app.botTc = tc; t.disabled = true; setTimeout(() => { t.disabled = false; }, 1500);
      send({ type: 'practice', game: app.menuGame, tc, level: app.botLevel || 'easy', speed: botSpeed() });
    });
  }
  if (t.dataset.follow) return send({ type: 'follow', userId: Number(t.dataset.follow) });
  if (t.dataset.unfollow) return send({ type: 'unfollow', userId: Number(t.dataset.unfollow) });
  if (t.dataset.bell) {
    const id = Number(t.dataset.bell);
    return send({ type: 'setFollowAlerts', userId: id, on: !s0(id) });
  }
  if (t.dataset.avatar !== undefined) return send({ type: 'setAvatar', avatar: t.dataset.avatar || null });
  if (t.dataset.ftab) { app.ftab = t.dataset.ftab; return renderFriends(); }
  if (t.dataset.authtab) { app.authTab = t.dataset.authtab; return renderAuth(); }
  if (t.dataset.invite) { app.inviting = Number(t.dataset.invite); return renderFriends(); }
  if (t.dataset.inv) {
    const [game, tc] = t.dataset.inv.split('|');
    app.menuGame = game;
    return send({ type: 'invite', userId: app.inviting, game, tc });
  }
  if (t.dataset.joinp) {
    const id = Number(t.dataset.joinp);
    return joinActivity(id, people.get(id)?.activity);
  }
  if (t.dataset.notejoin) {
    const n = app.notes[Number(t.dataset.notejoin)];
    if (!n) return;
    // an older alert: use what they're doing now, not what they were doing then
    const now = app.social?.following.find((u) => u.id === n.from.id)?.activity;
    if (Date.now() - n.at > 20000 && now) return joinActivity(n.from.id, now);
    return joinActivity(n.from.id, n);
  }
  if (t.dataset.noteaccept || t.dataset.notedecline) {
    const n = app.notes[Number(t.dataset.noteaccept || t.dataset.notedecline)];
    if (!n || n.done) return;
    n.done = true;
    hideAlertBar();
    if (t.dataset.notedecline) {
      send({ type: 'declineInvite', code: n.code });
      return app.modal === 'friends' ? renderFriends() : undefined;
    }
    if (app.game && !app.game.ended) return toast('Finish your current match first');
    closeModal();
    app.menuGame = n.game;
    return send({ type: 'join', code: n.code });
  }
  if (t.dataset.btc) {
    app.botTc = t.dataset.btc;
    return renderMenu();
  }
  switch (t.id) {
    case 'pageBack': return closeModal();
    case 'cancelSearch':
      if (app.searching) send({ type: 'unqueue' });
      if (app.searching?.stake) toast(`Search cancelled. Your ${SYM()} was refunded.`);
      return stopSearch();
    case 'offerBtn': return askLudoRule(app.offerTc, (tc) => { app.offerTc = tc; postOffer(); });
    case 'findBtn': return askLudoRule(app.rankTc, (tc) => { app.rankTc = tc; startSearch(tc); });
    case 'challengeBtn': return send({ type: 'challenge', game: app.menuGame, tc: app.friendTc });
    case 'copyBtn':
      try { await navigator.clipboard.writeText(app.challengeUrl); toast('Link copied'); } catch { $('#challengeLink').select(); }
      return;
    case 'shareLinkBtn':
      try { await navigator.share({ text: `Play me in ${meta(app.menuGame).name} on CantBeatMe ⚔️`, url: app.challengeUrl }); } catch {}
      return;
    case 'lbBtn': return send({ type: 'leaderboard', game: app.menuGame });
    case 'meBtn': return navTo('profile');
    case 'friendsBtn': markNav('friends'); return openFriends(app.unread ? 'alerts' : null);
    case 'walletBtn': return app.wallet?.signedIn ? openWallet() : openSignIn();
    case 'resumeBtn':
    case 'resumeFloat': return app.game && !app.game.ended ? show('play') : null;
    case 'soundBtn': case 'soundBtn2': return openSoundSettings();
    case 'chatBtn': case 'chatClose': return toggleChat();
    case 'micBtn': return toggleMic();
    case 'speakerBtn': return toggleSpeaker();
    case 'reportBtn': return openReport();
    case 'resultBtn': return renderResult();
    case 'resignBtn': {
      const g = app.game;
      if (!g) return;
      if (g.ended) return exitGame();
      const race = g.game === 'racing' && g.sides.length > 2 && !g.practice;
      const staked = g.stake?.amount && !g.practice ? ` The ${vx(g.stake.amount)} you put in goes to the other side.` : '';
      if (g.tourney) return askConfirm('Leave the tournament?', 'You lose this match and go out of the tournament.', 'Resign', () => send({ type: 'resign', matchId: g.id }), { danger: true });
      if (g.practice || g.mode === 'bot') return askConfirm('Leave this practice game?', 'The game ends here. Nothing is lost.', 'Leave', () => send({ type: 'resign', matchId: g.id }));
      // a team table can't stop for one player: you get up, your cards are passed for you, your team plays on
      if (g.sides.length > 2 && !GAMES_FORFEIT.has(g.game)) return askConfirm('Leave the table?', 'The game goes on without you: your cards are passed automatically and the result still counts for your team. You can come back any time from Resume.', 'Leave table', exitGame);
      return askConfirm(race ? 'Quit this race?' : 'Resign this match?', race ? 'Your car stops and you finish last.' : `You lose this game.${staked}`,
        race ? 'Quit race' : 'Resign', () => send({ type: 'resign', matchId: g.id }), { danger: true });
    }
  }
  if (t.dataset.sound) { toggleSound(t.dataset.sound); return openSoundSettings(); }
  if (t.dataset.bj) return bjAction(t.dataset.bj);
  if (t.dataset.joinwait !== undefined) return joinWaiting(Number(t.dataset.joinwait));
  if (t.dataset.mute) {
    const side = t.dataset.mute;
    if (voice.muted.has(side)) voice.muted.delete(side); else voice.muted.add(side);
    const p = voice.peers.get(side);
    if (p) p.audio.muted = !voice.speaker || voice.muted.has(side);
    return renderBars();
  }
  if (t.dataset.report) {
    send({ type: 'report', matchId: app.game.id, side: t.dataset.report, reason: 'reported from chat' });
    return closeModal();
  }
  if (t.dataset.jcard) return jpMove({ action: 'pass', card: t.dataset.jcard });
  if (t.dataset.jpmarket) return jpMove({ action: 'market' });
  if (t.dataset.replay) return send({ type: 'replay', id: t.dataset.replay });
  if (t.dataset.hist) return send({ type: 'history', ...(t.dataset.hist === 'all' ? {} : { with: Number(t.dataset.hist) }) });
  if (t.dataset.rp) return replayAction(t.dataset.rp);
  if (t.dataset.gesture) return jpMove({ action: 'gesture', g: t.dataset.gesture });
  if (t.dataset.suspect) {
    const g = app.game;
    return askConfirm(`Suspect ${nameOf(g, t.dataset.suspect)}?`, 'If they hold four of a kind, your team scores. If you\'re wrong, your team loses a point.',
      'Suspect', () => jpMove({ action: 'accuse', target: t.dataset.suspect }));
  }
  if (t.id === 'jpCall') {
    return askConfirm('Call Jackpot?', 'You call it for your partner. If they don\'t hold four of a kind, your team loses a point.', 'JACKPOT!', () => jpMove({ action: 'jackpot' }));
  }
  if (t.dataset.card) return whotPlay(t.dataset.card);
  if (t.dataset.whot === 'market') return whotMove({ action: 'market' });
  if (t.dataset.shape) {
    closeModal();
    return whotMove({ action: 'play', card: 'whot:20', shape: t.dataset.shape });
  }
  if (t.dataset.emote) {
    send({ type: 'emote', matchId: app.game?.id, emote: t.dataset.emote });
    return;
  }
  switch (t.dataset.act) {
    case 'close': return closeModal();
    case 'copyRef': {
      const v = $('#refLink')?.value || inviteLink();
      navigator.clipboard?.writeText(v).then(() => toast('Link copied'), () => { $('#refLink')?.select(); toast('Press and hold to copy'); });
      return;
    }
    case 'signInTab': return openSignIn(null, 'signin');
    case 'registerTab': return openSignIn(null, 'register');
    case 'googleQuick': return openSignIn(null, 'register');
    case 'googleRedirect': return googleRedirect();
    case 'walletLogin': return walletLogin();
    case 'backToAuth': return renderAuth();
    case 'togglePw': {
      const i = $('#authPw');
      i.type = i.type === 'password' ? 'text' : 'password';
      t.textContent = i.type === 'password' ? 'Show' : 'Hide';
      return;
    }
    case 'linkGoogle': case 'linkWallet': case 'linkEmail':
      app.linking = true;
      app.authTab = 'register';
      renderAuth();
      if (t.dataset.act === 'linkWallet') walletLogin();
      return;
    case 'changePw': return openChangePassword();
    case 'quickPlay': return quickPlay();
    case 'featChallenge': app.mode = 'bet'; return show('games');
    case 'tourneyCreate': return tourneyCreate(false);
    case 'tourneyPractice': return tourneyCreate(true);
    case 'tourneyLeave': return send({ type: 'tourneyLeave' });
    case 'bracket': closeModal(); return show('tourneys');
    case 'half': case 'double': {
      const w = app.wallet, el = $('#offerAmount');
      const cur = Number(el.value) || (w?.minStake || 10);
      let v = t.dataset.act === 'half' ? Math.floor(cur / 2) : cur * 2;
      v = Math.max(w?.minStake || 10, v);
      if (w?.signedIn) v = Math.min(v, Math.floor(tokens(w.balance)), w.maxStake ?? Infinity);
      el.value = v;
      $('#offerUsd').textContent = usdHintWhole(v);
      return;
    }
    case 'hideAlert': return hideAlertBar();
    case 'cancelInvite': app.inviting = null; return renderFriends();
    case 'notifPerm':
      try { await Notification.requestPermission(); } catch {}
      return renderFriends();
    case 'menu': closeModal(); return openMenu(app.game?.game || app.menuGame);
    case 'slowmo': { const g = app.game; closeModal(); return slowReplay(g, () => { if (app.game === g && app.screen === 'play' && !app.modal) renderResult(); }); }
    case 'exit': return exitGame();
    case 'newOpponent': return newOpponent();
    case 'rankings': return send({ type: 'leaderboard', game: app.game?.game || app.menuGame });
    case 'downloadCard': return; // a plain download link: the browser handles it
    case 'copyShare':
      try { await navigator.clipboard.writeText(app.shareText); toast('Copied'); } catch { toast('Copy did not work: select the text instead'); }
      return;

    case 'topUpRematch': return openWallet();
    case 'rematch': {
      const g = app.game;
      const go = () => {
        send({ type: 'rematch', matchId: g.id });
        const b = document.querySelector('[data-act=rematch]');
        if (b) { b.textContent = 'Waiting for the others…'; b.disabled = true; }
      };
      if (!g.stake) return go();
      return confirmBet({ units: g.stake.amount, game: g.game, tc: g.tc, kind: 'rematch' }, () => { renderResult(); go(); });
    }
    case 'confirmYes': {
      const next = app.onConfirm, back = app.afterConfirm;
      app.onConfirm = null;
      app.afterConfirm = null;
      closeModal();
      next?.();
      if (back === 'wallet') { app.modal = 'wallet'; renderWallet(); }
      return;
    }
    case 'cancelOffer': return send({ type: 'cancelOffer' });
    case 'shareResult': return shareResult();
    case 'backToResult': return renderResult();
    case 'signIn': return openSignIn();
    case 'devLogin': return send({ type: 'devLogin', email: $('#devEmail').value });
    case 'signOut':
      send({ type: 'signOut', token: store.get('vx_token') }); // ends the session on the server too
      store.set('vx_token', '');
      closeModal();
      send({ type: 'hello' });
      return toast('Signed out');
    case 'faucet': return send({ type: 'faucet' });
    case 'convMax': {
      const w = app.wallet;
      wform.convAmt = String(wform.convFrom === 'VX' ? Math.floor(tokens(w.balance)) : Math.floor(w.usdc / 1e4) / 100);
      return renderWallet();
    }
    case 'wMax': {
      const w = app.wallet;
      wform.wAmt = String(wform.wAsset === 'VX' ? Math.floor(tokens(w.balance)) : Math.floor(w.usdc / 1e4) / 100);
      return renderWallet();
    }
    case 'convert': {
      const q = convQuote();
      if (!q) return toast('Enter an amount');
      return send({ type: 'convert', from: wform.convFrom, amount: wform.convAmt });
    }
    case 'p2pCreate': {
      const usd = Number($('#p2pAmt')?.value), kind = t.dataset.kind;
      if (!(usd > 0)) return toast('Enter an amount');
      closeModal();
      return send({ type: 'p2pOrder', agentId: Number(t.dataset.agentid), kind, usd, payTo: kind === 'sell' ? $('#p2pPayTo')?.value : undefined });
    }
    case 'agentSave':
      return send({
        type: 'agentSettings', buyRate: Number($('#agBuy').value) || 0, sellRate: Number($('#agSell').value) || 0,
        minUsd: Number($('#agMin').value), maxUsd: Number($('#agMax').value), methods: $('#agMethods').value, details: $('#agDetails').value, active: $('#agActive').checked,
      });
    case 'agentApply':
      send({ type: 'apply', kind: 'agent' });
      return toast('Thanks! We’ll look at your application and get in touch.');
    case 'withdraw': {
      const cq = cashQuote();
      if (!cq) return toast('Enter an amount');
      if (wform.wMethod === 'solana' && !wform.wDest.trim()) return toast('Enter your Solana wallet address');
      const unit = wform.wAsset === 'VX' ? SYM() : 'USDC';
      app.onConfirm = () => send({ type: 'withdraw', asset: wform.wAsset, amount: wform.wAmt, method: wform.wMethod, destination: wform.wDest.trim() });
      app.afterConfirm = 'wallet';
      return openModal('confirm', `
        <h2>Cash out?</h2>
        <div class="betBig"><b>${esc(wform.wAmt)} ${esc(unit)}</b><span class="muted">${cq.usd != null ? `≈ ${esc(money(cq.usd, 'USD'))} · ` : ''}you receive ${esc(cq.net.toLocaleString(undefined, { maximumFractionDigits: 6 }))} ${esc(unit)}</span></div>
        <ul class="betRules">
          <li>It leaves your balance now.</li>
          <li>Sending to: ${wform.wMethod === 'solana' ? `<b>${esc(wform.wDest.trim())}</b>` : 'your bank'}. Check the address: crypto sent to the wrong address can't be recovered.</li>
          <li>If a person needs to check it, you can cancel while it's in review.</li>
        </ul>
        <button class="btn" data-act="confirmYes">Yes, cash out</button>
        <button class="btn ghost" data-act="close">No</button>`);
    }
    case 'copyAddr':
      try { await navigator.clipboard.writeText($('#addrInput').value); toast('Address copied'); } catch { $('#addrInput').select(); }
      return;
    case 'saveName': {
      const name = $('#nameInput').value.trim();
      if (name === app.user?.name) return markNameSaved();
      t.textContent = 'Saving…';
      return send({ type: 'setName', name });
    }
    case 'pickAvatar': return openAvatarPicker();
    case 'profileBack': app.modal = 'profile'; return app.profileMsg ? renderProfile(app.profileMsg) : send({ type: 'profile' });
    case 'creatorApply':
      send({ type: 'apply', kind: 'creator' });
      return toast('Thanks! We\'ll get in touch about the creator programme.');
  }
});

$('#c4Board').addEventListener('click', (e) => {
  const col = e.target.closest('[data-c4col]');
  if (col) c4Drop(Number(col.dataset.c4col));
});
$('#cells').addEventListener('click', (e) => {
  const cell = e.target.closest('.cell');
  if (cell) onCellTap(Number(cell.dataset.idx));
});
// a pop-up never answers itself: whatever touch opened it can't also press one of its buttons
$('#modal').addEventListener('click', (e) => { if (e.isTrusted && performance.now() - (app.modalAt || 0) < 320) { e.stopPropagation(); e.preventDefault(); } }, true);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !$('#sheet').classList.contains('must')) closeModal(); });
$('#modal').addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'authForm') {
    const email = $('#authEmail').value.trim(), password = $('#authPw').value;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return authError('Enter a valid email address');
    if (password.length < 8) return authError('Passwords have at least 8 characters');
    authError('');
    const reg = app.linking || app.authTab === 'register';
    send({ type: reg ? 'register' : 'login', email, password, link: !!app.linking });
  }
  if (e.target.id === 'pwForm') send({ type: 'changePassword', oldPassword: $('#oldPw').value, password: $('#newPw').value });
});
$('#searchInput').addEventListener('input', (e) => {
  app.q = e.target.value;
  if (app.q) app.cat = 'all';
  renderGames();
});
$('#modal').addEventListener('change', (e) => {
  if (e.target.id === 'avatarFile' && e.target.files?.[0]) {
    photoToAvatar(e.target.files[0]).then((d) => (d ? send({ type: 'setAvatar', avatar: d }) : toast('That photo could not be used. Try another one.'))).catch(() => toast('That file is not a photo we can read'));
  }
  if (e.target.id === 'currencySel') send({ type: 'setCurrency', currency: e.target.value });
  if (e.target.id === 'alertsAll') send({ type: 'setAlertsAll', on: e.target.checked });
});
$('#modal').addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'convAmt') {
    wform.convAmt = e.target.value;
    const q = convQuote();
    $('#convQuote').innerHTML = q ? `You get ≈ <b>${esc(q.out)}</b> · fee ${esc(money(q.fee, 'USD'))}` : 'Enter an amount to see the rate.';
  }
  if (id === 'wAmt') {
    wform.wAmt = e.target.value;
    const cq = cashQuote();
    if (cq) $('#cashQuote').innerHTML = `Fee ${(app.wallet.cashout?.withdrawFeeBps ?? 100) / 100}% · you receive <b>${esc(cq.net.toLocaleString(undefined, { maximumFractionDigits: 6 }))}</b>${cq.usd != null ? ` (≈ ${esc(money(cq.usd, 'USD'))})` : ''}`;
  }
  if (id === 'wDest') wform.wDest = e.target.value;
  if (id === 'findInput') {
    app.findQ = e.target.value;
    clearTimeout(app.findTimer);
    app.findTimer = setTimeout(() => send({ type: 'findPlayers', q: app.findQ }), 250);
    if (app.findQ.trim().length < 2) { app.found = []; renderFound(); }
  }
});
$('#offerAmount').addEventListener('input', () => {
  const amt = Number($('#offerAmount').value);
  $('#offerUsd').textContent = amt > 0 ? usdHintWhole(amt) : '';
});

// leaving the tab during your own turn is logged as a cheat signal
document.addEventListener('visibilitychange', () => {
  const g = app.game;
  if (document.hidden && g?.mode === 'online' && !g.ended && g.state.turn === g.you) send({ type: 'blur', matchId: g.id });
});

$('#emotes').innerHTML = EMOTES.map((e) => `<button data-emote="${e.id}">${e.text}</button>`).join('');
initNewGames({
  app, send, ahead, sure, holdTable, ludoHold, esc, sound, toast, openModal, closeModal, opponents, nameOf, callout: (...a) => callout(...a), viewSwitch, wants3d, bigPop,
  renderBars: () => renderBars(), renderPot: () => renderPot(), render: () => render(),
});
// A phone can keep the page open for days: when you come back to it and a newer version is out, load that (never during a game).
const myBuild = document.querySelector('script[src*="b/app-"]')?.getAttribute('src');
let buildAsked = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !myBuild || Date.now() - buildAsked < 60_000) return;
  buildAsked = Date.now();
  const html = await fetch(location.pathname, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  const now = html.match(/src="([^"]*b\/app-[^"]+)"/)?.[1];
  if (now && now !== myBuild && !(app.game && !app.game.ended) && !app.searching && !app.modal && !app.linking) location.reload();
});
// Back button: from a live game it stays put (use Resign to leave); otherwise it goes back a screen.
addEventListener('popstate', (e) => {
  const live = app.game && app.game.mode === 'online' && !app.game.ended;
  if (app.modal) { closeModal(); history.pushState({ screen: app.screen }, ''); return; }
  if (app.screen === 'play' && live) {
    history.pushState({ screen: 'play' }, '');
    toast('Your game is still on. To leave it, use Resign.');
    return;
  }
  const to = e.state?.screen;
  if (to && to !== app.screen && to !== 'play' && to !== 'page') show(to, { back: true });
  else if (app.screen !== 'home') show('home', { back: true });
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'tGameSel') { app.tGame = e.target.value; renderTourneys(); }
  if (e.target.id === 'lbSel') send({ type: 'leaderboard', game: e.target.value });
});
initArcade({ app, send, sure, esc, sound, toast, nameOf, renderBars: () => renderBars(), renderPot: () => renderPot() });
initDuels({ app, send, sure, ahead, esc, sound, toast, nameOf, bigPop, renderFeed: () => renderFeed(), renderBars: () => renderBars(), renderPot: () => renderPot() });
initRacing({
  app, send, esc, sound, toast, nameOf,
  renderBars: () => renderBars(), renderPot: () => renderPot(), renderFeed: () => renderFeed(),
});
renderMenu();
show('home');
connect();

// The lettering comes after the page, never before it: on a weak line the app used to stay blank until it had arrived.
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap' }));
// Keep the app on the phone (see sw.js), and hand over what this first visit has already loaded.
if (myBuild && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/versusx/sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => {
    r.active?.postMessage({ keep: performance.getEntriesByType('resource').map((x) => x.name).filter((u) => /\/b\/|\/covers\/|config\.js|fonts\.g/.test(u)) });
  }, 4000)).catch(() => {});
}

$('#rpSlider').addEventListener('input', (e) => { replayStop(); replayGo(Number(e.target.value)); });

// local testing only: lets an automated test read the game and send moves through this page
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__vx = { app, send, net, views3d, w3, d3 };
