// Basketball shootout: both players shoot at the same time for 60 seconds, each at their own hoop.
// Pull the ball back and let go. It flies with real physics (physics.js): it can drop clean, rattle in off the rim,
// bank in off the backboard, or bounce out. Every shot is from a new spot.
//   Swish (touches nothing): 3 points.   Any other basket: 2 points.
//   Three baskets in a row and you're on fire: +1 on every basket until you miss.
//   Clutch time, the last 10 seconds: every basket counts double.
// After 15 seconds the hoop starts sliding up and down, faster later on.
// The server flies every shot itself with the same physics as the page, so what you see is what you get.
import { simulate, spot, hoopY, aimFor, MAX_SPEED } from './physics.js';

export const ROUND_MS = 60_000;
export const COUNTDOWN_MS = 3000; // 3, 2, 1 before the clock starts
export const CLUTCH_MS = 10_000;
export const MIN_GAP_MS = 600; // fastest you can shoot
export { hoopY, spot };

export function newGame({ sides = ['w', 'b'], now = Date.now(), seed = Math.floor(Math.random() * 2 ** 31) } = {}) {
  const each = (v) => Object.fromEntries(sides.map((s) => [s, v]));
  return {
    sides, seed, startedAt: now + COUNTDOWN_MS, ply: 0, round: 1, result: null,
    scores: each(0), made: each(0), streak: each(0), shots: each(0), best: each(0), swishes: each(0),
    last: each(null), lastAt: each(-1e9), done: each(false),
  };
}

export const pending = (s, side) => !s.result && !s.done[side];
export const canMove = pending;
// both players shoot from the same spots in the same order: shot number n is the same place for each
export const spotFor = (s, side) => spot(s.seed, s.shots[side]);

function finish(s) {
  const best = Math.max(...s.sides.map((p) => s.scores[p]));
  const top = s.sides.filter((p) => s.scores[p] === best);
  s.result = { winner: top.length === 1 ? top[0] : null, reason: 'points' };
}

// move: { action: 'shot', vx, vy, t (ms into the round when the player let go) } or { action: 'done' } (time is up).
// The hoop is judged where it was at t, if t is believable (at most 1.5 s before the server got the shot), so a slow
// connection doesn't move the hoop.
export function applyMove(state, move, side, { now = Date.now() } = {}) {
  if (!pending(state, side)) throw new Error('round over');
  const serverMs = now - state.startedAt;
  if (move?.action === 'shot' && serverMs < -150) throw new Error('wait for go');
  const s = structuredClone(state);
  s.ply++;
  if (move?.action === 'done' || serverMs >= ROUND_MS + 1500) {
    s.done[side] = true;
    if (s.sides.every((p) => s.done[p])) finish(s);
    return s;
  }
  const vx = Number(move?.vx), vy = Number(move?.vy);
  if (move?.action !== 'shot' || !Number.isFinite(vx) || !Number.isFinite(vy)) throw new Error('illegal move');
  if (vx * vx + vy * vy > (MAX_SPEED * 1.02) ** 2) throw new Error('illegal move');
  const t = Number(move.t);
  const ms = Number.isFinite(t) && t <= serverMs + 100 && t >= serverMs - 1500 ? Math.max(0, t) : Math.max(0, serverMs);
  if (serverMs - s.lastAt[side] < MIN_GAP_MS - 150) throw new Error('too fast');
  s.lastAt[side] = serverMs;
  const from = spotFor(s, side), hy = hoopY(ms);
  const fly = simulate({ ...from, vx, vy, hy });
  const n = s.shots[side]++;
  const kind = fly.swish ? 'swish' : fly.made ? 'in' : fly.touched ? 'rim' : 'miss';
  const clutch = ms >= ROUND_MS - CLUTCH_MS;
  let pts = kind === 'swish' ? 3 : kind === 'in' ? 2 : 0;
  if (pts) {
    if (s.streak[side] >= 3) pts += 1; // on fire
    if (clutch) pts *= 2;
    s.streak[side]++;
    s.made[side]++;
    if (fly.swish) s.swishes[side]++;
    s.best[side] = Math.max(s.best[side], s.streak[side]);
  } else s.streak[side] = 0;
  s.scores[side] += pts;
  s.last[side] = { n, kind, pts, vx, vy, hy, from, at: ms, fire: s.streak[side] >= 3, clutch };
  return s;
}

export function view(s, side) {
  return {
    sides: s.sides, seed: s.seed, startedAt: s.startedAt, scores: s.scores, made: s.made, streak: s.streak, shots: s.shots, best: s.best, swishes: s.swishes,
    last: s.last, done: s.done, result: s.result, ply: s.ply, turn: pending(s, side) ? side : null, roundMs: ROUND_MS, countdownMs: COUNTDOWN_MS, clutchMs: CLUTCH_MS,
    elapsed: Date.now() - s.startedAt, // lets the browser line its clock up with ours (below zero during 3, 2, 1)
  };
}

// computer player: the shot that drops in, thrown with an error that depends on the level
export function chooseMove(s, side, level = 'medium', now = Date.now()) {
  if (!pending(s, side)) return null;
  const ms = now - s.startedAt;
  if (ms < 0) return null; // 3, 2, 1
  if (ms >= ROUND_MS) return { action: 'done' };
  const err = { easy: 0.15, medium: 0.085, hard: 0.04 }[level] ?? 0.085;
  const from = spotFor(s, side), v = aimFor(from.x, from.y, hoopY(ms), 0.9 + Math.random() * 0.25);
  const off = () => 1 + (Math.random() - 0.5) * 2 * err;
  let vx = v.vx * off(), vy = v.vy * off();
  const sp = Math.sqrt(vx * vx + vy * vy);
  if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; } // never harder than a player can throw
  return { action: 'shot', vx, vy, t: ms };
}
