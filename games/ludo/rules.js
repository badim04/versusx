// Ludo for 2 to 4 players, played with two dice.
//
// Each player has 4 tokens per yard (2 in Quick). In "1v1 · 2 yards each" every player runs two
// colours (opposite corners) and must bring all 8 tokens home.
// Roll both dice (the server rolls them), then use each die on a token, or both dice on one token.
// A 6 on a die brings a token out onto its start square (that die is used up).
// Only a double six earns another roll; three double-sixes in a row lose the turn.
// Land on a single opponent token (not on a safe square) to "eat" it: it goes back to its yard and your token
// goes straight home. Start squares are safe unless the table chose otherwise (safeStart: false).
// Out of time: the turn is lost (nobody plays it for you).
// Two tokens of the same colour on one square form a block that can't be captured.
// Tokens go once round the board, then up their own home column; they need the exact number to finish.
// First player with every token home wins.
//
// Positions: -1 = yard, 0..50 = on the main track (counted from that colour's start square),
// 51..55 = its home column, 56 = home.
export const TRACK = 52, LAST_TRACK = 50, HOME = 56;
// safe squares, counted from a colour's start: the start square and the star 8 squares on
const SAFE_STEPS = [0, 8];
export const SAFE = new Set([0, 13, 26, 39].flatMap((o) => SAFE_STEPS.map((d) => (o + d) % TRACK)));
const STARS = new Set([0, 13, 26, 39].map((o) => (o + 8) % TRACK));
// is this track square safe at this table?
export const isSafe = (s, at) => (s.safeStart === false ? STARS.has(at) : SAFE.has(at));

// seats sit at quarters of the board: in 2-player games, opposite each other
export const COLOR_ORDER = ['red', 'green', 'yellow', 'blue'];
export function seatColors(sides, boxes = 1) {
  if (boxes === 2 && sides.length === 2) return { [sides[0]]: [0, 2], [sides[1]]: [1, 3] };
  const quarters = sides.length === 2 ? [0, 2] : sides.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  return Object.fromEntries(sides.map((s, i) => [s, [quarters[i]]]));
}
// where a token is on the shared track (null when in the yard, its home column or home)
export const absolute = (quarter, pos) => (pos >= 0 && pos <= LAST_TRACK ? (quarter * 13 + pos) % TRACK : null);
// the colour (board quarter) a token belongs to
export const quarterOf = (s, side, i) => s.colors[side][Math.floor(i / s.per)];

const rollDie = () => 1 + Math.floor(Math.random() * 6);

// tokens: per yard. boxes: yards per player (2 only in a two-player game).
export function newGame({ sides = ['p1', 'p2'], tokens = 4, boxes = 1, safeStart = true } = {}) {
  const colors = seatColors(sides, boxes);
  return {
    sides, colors, per: tokens, safeStart,
    quarter: Object.fromEntries(sides.map((s) => [s, colors[s][0]])), // a player's first colour
    tokens: Object.fromEntries(sides.map((s) => [s, Array(tokens * colors[s].length).fill(-1)])),
    turn: sides[0], phase: 'roll', dice: null, used: [false, false], doubles: 0, bonus: false,
    ply: 0, round: 1, result: null, log: [],
  };
}

// Every legal use of the dice: [{ token, die: 0 | 1 | 'both', to }]
export function options(s, side) {
  if (s.turn !== side || s.phase !== 'move' || !s.dice) return [];
  const out = [];
  s.tokens[side].forEach((p, i) => {
    if (p === HOME) return;
    s.dice.forEach((n, d) => {
      if (s.used[d]) return;
      if (p === -1) { if (n === 6) out.push({ token: i, die: d, to: 0 }); return; }
      if (p + n <= HOME) out.push({ token: i, die: d, to: p + n });
    });
    // both dice on one token already on the board
    const [a, b] = s.dice;
    if (p >= 0 && !s.used[0] && !s.used[1] && p + a + b <= HOME) out.push({ token: i, die: 'both', to: p + a + b });
  });
  return out;
}
// which tokens can move at all
export const movable = (s, side) => [...new Set(options(s, side).map((o) => o.token))];

export const canMove = (s, side) => !s.result && s.turn === side;
export const pending = canMove;

const say = (s, entry) => {
  s.log.push(entry);
  if (s.log.length > 10) s.log.shift();
};

function nextTurn(s) {
  const i = s.sides.indexOf(s.turn);
  s.turn = s.sides[(i + 1) % s.sides.length];
  s.phase = 'roll';
  s.dice = null;
  s.used = [false, false];
  s.doubles = 0;
  s.bonus = false;
  s.round++;
}

// the dice are spent (or can't be used): roll again if earned, else the next player
function endOfRoll(s) {
  const again = s.bonus; // a double six
  if (again) { s.phase = 'roll'; s.dice = null; s.used = [false, false]; s.bonus = false; s.round++; }
  else nextTurn(s);
}

// move: { action: 'roll' } or { action: 'move', token, die }. die: 0, 1 or 'both' (left out: the first die that works).
// roll(): one die (the server passes a crypto roll; tests a fixed one).
export function applyMove(state, move, side, roll = rollDie) {
  if (!canMove(state, side)) throw new Error('not your turn');
  const s = structuredClone(state);
  s.ply++;
  if (move?.action === 'roll') {
    if (s.phase !== 'roll') throw new Error('move a token first');
    const dice = [roll(), roll()];
    s.dice = dice;
    s.used = [false, false];
    s.doubles = dice[0] === 6 && dice[1] === 6 ? s.doubles + 1 : 0;
    s.bonus = s.doubles > 0; // only a double six rolls again
    say(s, { side, action: 'roll', n: dice });
    if (s.doubles === 3) { // three double-sixes in a row: turn over
      say(s, { side, action: 'three-sixes' });
      nextTurn(s);
      return s;
    }
    s.phase = 'move';
    if (!options(s, side).length) endOfRoll(s);
    return s;
  }
  if (move?.action === 'skip') { // out of time: the turn is lost
    say(s, { side, action: 'timeout' });
    nextTurn(s);
    return s;
  }
  if (move?.action !== 'move' || s.phase !== 'move') throw new Error('roll first');
  const all = options(s, side).filter((o) => o.token === move.token);
  const opt = move.die == null ? all.find((o) => o.die !== 'both') || all[0] : all.find((o) => o.die === move.die);
  if (!opt) throw new Error('illegal move');
  const t = opt.token, from = s.tokens[side][t], to = opt.to;
  const n = opt.die === 'both' ? s.dice[0] + s.dice[1] : s.dice[opt.die];
  s.tokens[side][t] = to;
  if (opt.die === 'both') s.used = [true, true]; else s.used[opt.die] = true;
  const entry = { side, action: 'move', token: t, from, to, n, die: opt.die, captured: [] };
  // capture: a single opponent token on a non-safe square goes back to its yard, and yours goes home
  const here = absolute(quarterOf(s, side, t), to);
  if (here != null && !isSafe(s, here)) {
    for (const o of s.sides) {
      if (o === side) continue;
      const hit = s.tokens[o].map((p, i) => [p, i]).filter(([p, i]) => absolute(quarterOf(s, o, i), p) === here);
      if (hit.length === 1) {
        s.tokens[o][hit[0][1]] = -1;
        entry.captured.push({ side: o, token: hit[0][1] });
      }
    }
  }
  if (entry.captured.length) { s.tokens[side][t] = HOME; entry.home = true; }
  say(s, entry);
  if (s.tokens[side].every((p) => p === HOME)) {
    s.result = { winner: side, reason: 'all-home' };
    return s;
  }
  if (!options(s, side).length) endOfRoll(s);
  return s;
}

// Ludo has no secrets: everyone sees everything.
export function view(s, side) {
  return {
    sides: s.sides, quarter: s.quarter, colors: s.colors, per: s.per, safeStart: s.safeStart !== false, tokens: s.tokens, turn: s.turn, phase: s.phase,
    dice: s.dice, used: s.used, ply: s.ply, result: s.result, log: s.log,
    options: options(s, side), movable: movable(s, side),
  };
}

// Computer player: capture > get home > leave the yard > run from danger > move the furthest token.
export function chooseMove(s, side, level = 'medium') {
  if (s.turn !== side || s.result) return null;
  if (s.phase === 'roll') return { action: 'roll' };
  const opts = options(s, side);
  if (!opts.length) return null;
  const pickOf = (o) => ({ action: 'move', token: o.token, die: o.die });
  if (level === 'easy') return pickOf(opts[Math.floor(Math.random() * opts.length)]);
  const score = (o) => {
    const q = quarterOf(s, side, o.token), from = s.tokens[side][o.token], to = o.to;
    const at = absolute(q, to);
    let v = to / 10;
    if (at != null && !isSafe(s, at) && s.sides.some((x) => x !== side && s.tokens[x].filter((p, i) => absolute(quarterOf(s, x, i), p) === at).length === 1)) v += 50;
    if (to === HOME) v += 40;
    if (from === -1) v += 30;
    if (at != null && isSafe(s, at)) v += 8;
    if (o.die === 'both') v -= 2; // keep the dice flexible unless both together do something better
    // is an opponent 1-6 squares behind where we'd land? (danger)
    if (at != null && !isSafe(s, at)) for (const x of s.sides) if (x !== side) s.tokens[x].forEach((p, i) => {
      const oa = absolute(quarterOf(s, x, i), p);
      if (oa != null && (at - oa + TRACK) % TRACK >= 1 && (at - oa + TRACK) % TRACK <= 6) v -= level === 'hard' ? 20 : 8;
    });
    return v;
  };
  return pickOf(opts.sort((a, b) => score(b) - score(a))[0]);
}
