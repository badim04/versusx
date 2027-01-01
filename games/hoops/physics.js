// Basketball physics, the same code on the server and in the browser, so the ball you see is the ball that counts.
// A side view: you shoot from the left, the hoop hangs on a backboard on the right. Plain arithmetic in fixed steps
// (no sin/cos), so both ends get exactly the same flight.
export const W = 400, H = 640; // the court, in its own units (y grows downwards)
export const BALL_R = 15;
export const RIM_HALF = 27; // half the opening of the hoop
export const BOARD_X = 368; // the face of the backboard
export const RIM_BACK = BOARD_X - 7, RIM_FRONT = RIM_BACK - RIM_HALF * 2; // the two ends of the rim
export const RIM_R = 3.5; // how thick the rim is
export const GRAVITY = 1500;
export const MAX_SPEED = 1250;
const STEP = 1 / 120, MAX_STEPS = 120 * 4;
const BOUNCE_RIM = 0.56, BOUNCE_BOARD = 0.62;

// how high the hoop hangs (the y of the rim) at a moment of the round: still at first, then it slides up and down,
// faster and further as the clock runs. It depends on the time only, so everyone agrees where it is.
export function hoopY(ms) {
  const base = 205;
  if (ms < 15_000) return base;
  const late = ms >= 38_000, period = late ? 2600 : 3800, reach = late ? 78 : 48;
  const ph = ((ms - 15_000) % period) / period * 2, tri = ph < 1 ? ph : 2 - ph; // 0..1..0
  const ease = tri * tri * (3 - 2 * tri);
  return base + (ease * 2 - 1) * reach;
}

// where the ball waits for shot number n: a new spot every shot, further out as the round goes on
export function spot(seed, n) {
  let h = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  const a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023;
  return { x: Math.round(52 + a * 150), y: Math.round(430 + b * 130) };
}

// the hoop's hard parts at height hy
export const rimPoints = (hy) => [{ x: RIM_FRONT, y: hy }, { x: RIM_BACK, y: hy }];
export const board = (hy) => ({ x: BOARD_X, top: hy - 92, bottom: hy + 14 });

// Fly one shot. Returns whether it went in, whether it touched anything on the way (a swish touched nothing), and
// the path (a point every 1/60 s) with the moments it hit something, for the screen to draw and to make noise on.
export function simulate({ x, y, vx, vy, hy }) {
  const sp = Math.sqrt(vx * vx + vy * vy);
  if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; }
  const pts = rimPoints(hy), bd = board(hy), path = [{ x, y }], hits = [];
  let made = false, touched = false, madeAt = -1, spin = vx / 40;
  for (let i = 1; i <= MAX_STEPS; i++) {
    const py = y;
    vy += GRAVITY * STEP;
    x += vx * STEP; y += vy * STEP;
    // the rim: two round ends
    for (const p of pts) {
      const dx = x - p.x, dy = y - p.y, d2 = dx * dx + dy * dy, min = BALL_R + RIM_R;
      if (d2 < min * min && d2 > 0) {
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = vx * nx + vy * ny;
        x = p.x + nx * min; y = p.y + ny * min;
        if (vn < 0) { vx -= (1 + BOUNCE_RIM) * vn * nx; vy -= (1 + BOUNCE_RIM) * vn * ny; vx *= 0.985; touched = true; spin = -spin * 0.6; hits.push({ i, kind: 'rim', hard: -vn }); }
      }
    }
    // the backboard: a wall you can bank off, and its bottom edge
    if (x + BALL_R > bd.x && x < bd.x + 10 && y > bd.top && y < bd.bottom && vx > 0) {
      x = bd.x - BALL_R; vx = -vx * BOUNCE_BOARD; touched = true; hits.push({ i, kind: 'board', hard: Math.abs(vx) });
    }
    // through the hoop: the middle of the ball goes down past the rim, between its two ends
    if (!made && vy > 0 && py < hy && y >= hy && x > RIM_FRONT + RIM_R && x < RIM_BACK - RIM_R) { made = true; madeAt = i; }
    if (i % 2 === 0) path.push({ x, y });
    if (y > H + 60 || x < -80 || x > W + 80) break; // out of the picture
    if (made && i - madeAt > 66) break; // dropped through the net
  }
  return { made, swish: made && !touched, touched, path, hits, madeAt, spin };
}

// A shot that drops in from (x, y): the speed that carries the ball over the front of the rim and down through the
// middle of the hoop in t seconds. (The computer players start from this and add their own error.)
export function aimFor(x, y, hy, t = 0.95) {
  const tx = (RIM_FRONT + RIM_BACK) / 2 + 1, ty = hy - 2;
  return { vx: (tx - x) / t, vy: (ty - y - 0.5 * GRAVITY * t * t) / t };
}
