// 8-Ball pool, 1v1.
// Break from behind the head string. Groups (solids 1-7 or stripes 9-15) are decided by the first
// ball you pot after the break. Pot one of yours and you shoot again. Clear your group, then pot the 8 to win.
// Fouls (opponent gets ball in hand anywhere): potting the cue ball, hitting nothing, hitting the
// wrong group (or the 8) first, or no ball reaching a cushion or a pocket after the first contact.
// Potting the 8 before your group is cleared, or scratching on the 8, loses the game.
// When you shoot at the 8 you call its pocket first; the 8 dropping into any other pocket loses.
// An 8 potted on the break is put back on the foot spot.
import { BREAK, simulate, rack, groupOf, freeSpot, W, H, R, VMAX, POCKETS } from './physics.js';

export function newGame({ sides = ['w', 'b'], order } = {}) {
  return {
    sides, balls: rack(order), turn: sides[0], groups: null, // { w: 'solids', b: 'stripes' }
    ballInHand: 'kitchen', // 'kitchen' (break), 'anywhere' (after a foul) or null
    broken: false, ply: 0, round: 1, result: null, lastShot: null, foul: null, log: [],
  };
}

export const canMove = (s, side) => !s.result && s.turn === side;
export const pending = canMove;
const other = (s, side) => s.sides.find((x) => x !== side);
const remaining = (s, group) => s.balls.filter((b) => groupOf(b.n) === group).length;

// move: { action: 'shoot', angle (radians), power (0..1), cue?: { x, y } when you have ball in hand,
//        pocket?: 0..5 (required when you're on the 8) }
// is this player on the 8 (their group cleared)?
export const onEight = (s, side) => !!s.groups?.[side] && remaining(s, s.groups[side]) === 0;
export function applyMove(state, move, side) {
  if (!canMove(state, side)) throw new Error('not your turn');
  if (move?.action === 'timeout') { // out of time: a foul, ball in hand for the other player
    const t = structuredClone(state);
    t.ply++; t.round++;
    t.turn = other(t, side); t.ballInHand = 'anywhere'; t.foul = 'time';
    t.lastShot = null;
    t.log.push({ side, potted: [], foul: 'time' });
    if (t.log.length > 8) t.log.shift();
    return t;
  }
  const angle = Number(move?.angle), power = Number(move?.power);
  if (move?.action !== 'shoot' || !Number.isFinite(angle) || !Number.isFinite(power)) throw new Error('illegal move');
  const s = structuredClone(state);
  s.ply++;
  let balls = s.balls;
  if (s.ballInHand) {
    const cx = Number(move.cue?.x), cy = Number(move.cue?.y);
    const cue = balls.find((b) => b.n === 0) || { n: 0, x: W * 0.22, y: H / 2 };
    const want = Number.isFinite(cx) && Number.isFinite(cy) ? { x: cx, y: cy } : { x: cue.x, y: cue.y };
    if (!freeSpot(balls, want.x, want.y, s.ballInHand === 'kitchen')) throw new Error('the cue ball can’t go there');
    balls = [{ n: 0, ...want }, ...balls.filter((b) => b.n !== 0)];
  }
  const called = onEight(s, side) ? Number(move.pocket) : null;
  if (called != null && !(Number.isInteger(called) && called >= 0 && called < POCKETS.length)) throw new Error('Call a pocket for the 8 first');
  const p = Math.max(0.02, Math.min(1, power));
  const brk = !s.broken, v = p * VMAX * (brk ? BREAK.boost : 1);
  // rounded: phones work out sines a hair differently, and the page plays the shot before the server has answered
  const vx = Math.round(Math.cos(angle) * v * 4096) / 4096, vy = Math.round(Math.sin(angle) * v * 4096) / 4096;
  const before = balls;
  const r = simulate(balls, vx, vy, { brk });
  const mine = s.groups?.[side];
  const objects = r.potted.filter((n) => n !== 0 && n !== 8);
  const eight = r.potted.includes(8), scratch = r.potted.includes(0);
  // fouls
  let foul = null;
  if (scratch) foul = 'scratch';
  else if (r.firstHit == null) foul = 'no-hit';
  else if (mine && groupOf(r.firstHit) !== mine && !(remaining(s, mine) === 0 && r.firstHit === 8)) foul = 'wrong-ball';
  else if (!mine && r.firstHit === 8 && s.broken) foul = 'wrong-ball';
  else if (!r.potted.length && !r.cushionAfterHit) foul = 'no-rail';
  s.lastShot = { side, vx, vy, brk, before, potted: r.potted, foul, firstHit: r.firstHit, called };
  s.balls = r.balls;
  s.log.push({ side, potted: r.potted, foul });
  if (s.log.length > 8) s.log.shift();
  const wasBreak = !s.broken;
  s.broken = true;

  if (eight) {
    if (wasBreak) {
      // back on the foot spot (or as near as possible along the centre line)
      let x = W * 0.72;
      while (!freeSpot(s.balls, x, H / 2) && x < W - R) x += 2 * R;
      s.balls.push({ n: 8, x, y: H / 2 });
    } else {
      const cleared = mine && remaining(state, mine) === 0;
      const rightPocket = called == null || r.pockets[8] === called;
      const won = cleared && !foul && rightPocket;
      s.result = { winner: won ? side : other(s, side), reason: won ? 'eight' : scratch ? 'scratch-on-eight' : !cleared ? 'early-eight' : !rightPocket ? 'wrong-pocket' : 'foul-on-eight' };
      return s;
    }
  }
  // groups: the first ball you legally pot after the break decides them
  if (!s.groups && !wasBreak && !foul && objects.length) {
    const g = groupOf(objects[0]);
    s.groups = { [side]: g, [other(s, side)]: g === 'solids' ? 'stripes' : 'solids' };
  }
  const own = s.groups ? objects.filter((n) => groupOf(n) === s.groups[side]) : objects;
  const keepGoing = !foul && own.length > 0;
  s.foul = foul;
  if (foul) {
    s.turn = other(s, side);
    s.ballInHand = 'anywhere';
    if (scratch) s.balls = s.balls.filter((b) => b.n !== 0);
  } else {
    s.ballInHand = null;
    if (!keepGoing) s.turn = other(s, side);
  }
  s.round++; // a new decision: the shot timer restarts
  return s;
}

export function view(s, side) {
  return {
    sides: s.sides, balls: s.balls, turn: s.turn, groups: s.groups, ballInHand: s.turn === side ? s.ballInHand : null,
    opponentInHand: s.turn !== side && !!s.ballInHand, onEight: onEight(s, side), ply: s.ply, result: s.result, lastShot: s.lastShot, foul: s.foul, log: s.log, broken: s.broken,
  };
}

// ---------- computer player: try aiming every ball it may hit at every pocket, keep the best ----------
export function chooseMove(s, side, level = 'medium') {
  if (s.turn !== side || s.result) return null;
  const mine = s.groups?.[side];
  let balls = s.balls;
  let cuePos = balls.find((b) => b.n === 0);
  if (s.ballInHand || !cuePos) {
    const kitchen = s.ballInHand === 'kitchen';
    const spots = kitchen ? [[W * 0.22, H / 2], [W * 0.2, H * 0.3], [W * 0.2, H * 0.7]]
      : [[W * 0.5, H / 2], [W * 0.3, H / 2], [W * 0.7, H / 2], [W * 0.5, H * 0.25], [W * 0.5, H * 0.75], [W * 0.25, H * 0.3], [W * 0.75, H * 0.7]];
    const spot = spots.find(([x, y]) => freeSpot(balls, x, y, kitchen)) || [W * 0.22, H / 2];
    cuePos = { n: 0, x: spot[0], y: spot[1] };
    balls = [cuePos, ...balls.filter((b) => b.n !== 0)];
  }
  if (!s.broken) return { action: 'shoot', angle: (Math.random() - 0.5) * 0.04, power: 1, cue: { x: cuePos.x, y: cuePos.y } };
  const targets = balls.filter((b) => b.n !== 0 && (mine ? (remaining(s, mine) ? groupOf(b.n) === mine : b.n === 8) : b.n !== 8));
  const err = { easy: 0.06, medium: 0.018, hard: 0.004 }[level] ?? 0.02;
  let best = null;
  const tries = level === 'easy' ? 6 : 40;
  const options = [];
  for (const t of targets) for (const p of POCKETS) {
    const dx = p.x - t.x, dy = p.y - t.y, d = Math.sqrt(dx * dx + dy * dy);
    const gx = t.x - (dx / d) * 2 * R, gy = t.y - (dy / d) * 2 * R; // where the cue ball must be at contact
    options.push({ angle: Math.atan2(gy - cuePos.y, gx - cuePos.x), t: t.n, pocket: POCKETS.indexOf(p) });
  }
  options.sort(() => Math.random() - 0.5);
  for (const o of options.slice(0, tries)) {
    for (const power of [0.45, 0.7]) {
      const r = simulate(balls, Math.cos(o.angle) * power * VMAX, Math.sin(o.angle) * power * VMAX, { maxSeconds: 12 });
      const scratch = r.potted.includes(0);
      const good = r.potted.filter((n) => n !== 0 && (mine ? groupOf(n) === mine || (n === 8 && !remaining(s, mine)) : n !== 8)).length;
      const bad = scratch || r.potted.includes(8) && !(mine && !remaining(s, mine)) || r.firstHit == null;
      const wrongPocket = r.potted.includes(8) && r.pockets[8] !== o.pocket;
      const v = good * 10 - (bad || wrongPocket ? 30 : 0) + (r.firstHit === o.t ? 1 : 0);
      if (!best || v > best.v) best = { v, angle: o.angle, power, pocket: o.pocket };
    }
  }
  if (!best) best = { angle: Math.random() * 6.28, power: 0.5 };
  return {
    action: 'shoot', angle: best.angle + (Math.random() - 0.5) * 2 * err, power: best.power, cue: s.ballInHand ? { x: cuePos.x, y: cuePos.y } : undefined,
    pocket: onEight(s, side) ? best.pocket ?? 0 : undefined,
  };
}
