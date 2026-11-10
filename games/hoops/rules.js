// Basketball shootout: both players shoot at the same time for 60 seconds. Swipe the ball at the hoop.
// A clean shot is a swish (3 points), a good one goes in (2 points). Three baskets in a row and
// you're on fire: +1 on every basket until you miss. As you score, your hoop starts to move.
// The server decides every shot from the swipe and the hoop's position at that moment, with a
// tiny random wobble so no one (human or computer) is perfect.
export const ROUND_MS = 60_000;
export const MIN_GAP_MS = 650; // fastest you can shoot
const POWER = 0.72; // the right swipe strength for the hoop's distance

// where your hoop is, 0 = centre, -1/1 = edges; it moves once you have scored a few
export function hoopX(made, ms) {
  if (made < 5) return 0;
  const speed = made < 10 ? 0.35 : made < 16 ? 0.6 : 0.85; // swings per second
  const reach = made < 10 ? 0.45 : 0.7;
  const t = ms / 1000;
  // a smooth back-and-forth without Math.sin, so browser and server agree exactly
  const ph = (t * speed) % 2, tri = ph < 1 ? ph : 2 - ph; // 0..1..0
  const ease = tri * tri * (3 - 2 * tri); // smoothstep
  return (ease * 2 - 1) * reach;
}

export function newGame({ sides = ['w', 'b'], now = Date.now() } = {}) {
  return {
    sides, startedAt: now, ply: 0, round: 1, result: null,
    scores: Object.fromEntries(sides.map((s) => [s, 0])), made: Object.fromEntries(sides.map((s) => [s, 0])),
    streak: Object.fromEntries(sides.map((s) => [s, 0])), shots: Object.fromEntries(sides.map((s) => [s, 0])),
    last: Object.fromEntries(sides.map((s) => [s, null])), lastAt: Object.fromEntries(sides.map((s) => [s, -1e9])),
    done: Object.fromEntries(sides.map((s) => [s, false])),
  };
}

export const pending = (s, side) => !s.result && !s.done[side];
export const canMove = pending;

function finish(s) {
  const best = Math.max(...s.sides.map((p) => s.scores[p]));
  const top = s.sides.filter((p) => s.scores[p] === best);
  s.result = { winner: top.length === 1 ? top[0] : null, reason: 'points' };
}

// move: { action: 'shot', x (-1..1 aim), power (0..1), t (ms into the round when the player let go) }
//   or { action: 'done' } (time is up). The hoop is judged where it was at t, if t is believable
//   (at most 1.5 s before the server got the shot), so a slow connection doesn't move the hoop.
// wobble(): the server's random hand wobble; now: the server clock.
export function applyMove(state, move, side, { now = Date.now(), wobble = () => (Math.random() - 0.5) * 0.06 } = {}) {
  if (!pending(state, side)) throw new Error('round over');
  const s = structuredClone(state);
  s.ply++;
  const serverMs = now - s.startedAt;
  if (move?.action === 'done' || serverMs >= ROUND_MS + 1500) {
    s.done[side] = true;
    if (s.sides.every((p) => s.done[p])) finish(s);
    return s;
  }
  const x = Number(move?.x), power = Number(move?.power);
  if (move?.action !== 'shot' || !Number.isFinite(x) || !Number.isFinite(power)) throw new Error('illegal move');
  const t = Number(move.t);
  const ms = Number.isFinite(t) && t <= serverMs + 100 && t >= serverMs - 1500 ? Math.max(0, t) : serverMs;
  if (serverMs - s.lastAt[side] < MIN_GAP_MS - 150) throw new Error('too fast');
  s.lastAt[side] = serverMs;
  s.shots[side]++;
  const hoop = hoopX(s.made[side], ms);
  const ex = (Math.max(-1.5, Math.min(1.5, x)) - hoop + wobble()) / 0.13; // how far off, in "rim widths"
  const ey = (Math.max(0, Math.min(1.5, power)) - POWER + wobble()) / 0.12;
  const off = Math.sqrt(ex * ex + ey * ey);
  let kind = off < 0.35 ? 'swish' : off < 1 ? 'in' : off < 1.45 ? 'rim' : 'miss';
  let pts = kind === 'swish' ? 3 : kind === 'in' ? 2 : 0;
  if (pts) {
    if (s.streak[side] >= 3) pts += 1; // on fire
    s.streak[side]++;
    s.made[side]++;
  } else s.streak[side] = 0;
  s.scores[side] += pts;
  s.last[side] = { kind, pts, x, power, hoop, at: ms, fire: s.streak[side] >= 3 };
  return s;
}

export function view(s, side) {
  return {
    sides: s.sides, startedAt: s.startedAt, scores: s.scores, made: s.made, streak: s.streak, shots: s.shots,
    last: s.last, done: s.done, result: s.result, ply: s.ply, turn: pending(s, side) ? side : null, roundMs: ROUND_MS,
    elapsed: Date.now() - s.startedAt, // lets the browser line its clock up with ours
  };
}

// computer player: aim at the hoop with an error that depends on the level
export function chooseMove(s, side, level = 'medium', now = Date.now()) {
  if (!pending(s, side)) return null;
  const ms = now - s.startedAt;
  if (ms >= ROUND_MS) return { action: 'done' };
  const err = { easy: 0.24, medium: 0.15, hard: 0.08 }[level] ?? 0.15;
  const hoop = hoopX(s.made[side], ms + 30);
  return { action: 'shot', x: hoop + (Math.random() - 0.5) * 2 * err, power: POWER + (Math.random() - 0.5) * 2 * err };
}
