// Pool table physics, deterministic: the server and the browser run exactly the same steps,
// so the shot the browser animates is the shot the server scored. (Only + - * / and sqrt,
// which give identical results everywhere; angles are turned into velocities on the server.)
export const W = 1000, H = 500, R = 11; // table playing area and ball radius
export const VMAX = 2300; // fastest cue ball, units per second
// The break: a tight pack hands nearly all the energy to its corner balls, so it barely opens. Like the big
// pool games, the pack bursts on impact: every ball is also thrown out from its middle, by an amount set by how
// hard and how squarely the cue ball meets it (a thin or soft hit still gives a poor break).
export const BREAK = { boost: 1.15, burst: 0.34 };
const DECEL = 540; // rolling friction, units per second²
const BALL_E = 0.95, CUSHION_E = 0.72;
export const DT = 1 / 600;
const CORNER_R = 2.1 * R, SIDE_R = 1.75 * R;
export const POCKETS = [
  { x: 0, y: 0, r: CORNER_R }, { x: W / 2, y: -R * 0.7, r: SIDE_R }, { x: W, y: 0, r: CORNER_R },
  { x: 0, y: H, r: CORNER_R }, { x: W / 2, y: H + R * 0.7, r: SIDE_R }, { x: W, y: H, r: CORNER_R },
];
// no cushion in front of a pocket mouth
const mouthX = (x) => x < 2.3 * R || x > W - 2.3 * R || Math.abs(x - W / 2) < 1.6 * R;
const mouthY = (y) => y < 2.3 * R || y > H - 2.3 * R;

// balls: [{ n, x, y }] (n 0 = cue). Shoots the cue ball with velocity (vx, vy).
// onFrame(balls, t): called every `every` seconds of play (the browser uses it to animate).
// brk: this is the break shot (see BREAK).
// Returns { balls (where they stopped, potted ones removed), potted: [n], pockets: { n: pocket index }, firstHit, cushionAfterHit, steps }.
// onFrame sees potted balls too (in: true, pocket, inAt), so a replay can show them dropping into the pocket.
export function simulate(start, vx, vy, { onFrame, every = 1 / 60, maxSeconds = 25, brk = false } = {}) {
  const balls = start.map((b) => ({ n: b.n, x: b.x, y: b.y, vx: 0, vy: 0, in: false }));
  const cue = balls.find((b) => b.n === 0);
  cue.vx = vx; cue.vy = vy;
  const potted = [], pockets = {};
  let firstHit = null, cushionAfterHit = false, t = 0, nextFrame = 0, steps = 0;
  const max = Math.round(maxSeconds / DT);
  for (; steps < max; steps++) {
    let moving = false;
    for (const b of balls) {
      if (b.in || (b.vx === 0 && b.vy === 0)) continue;
      moving = true;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      const ns = sp - DECEL * DT;
      if (ns <= 2) { b.vx = 0; b.vy = 0; continue; }
      b.vx = (b.vx / sp) * ns; b.vy = (b.vy / sp) * ns;
      b.x += b.vx * DT; b.y += b.vy * DT;
      // pockets
      for (const p of POCKETS) {
        const dx = b.x - p.x, dy = b.y - p.y;
        if (dx * dx + dy * dy < p.r * p.r) { b.in = true; b.vx = 0; b.vy = 0; b.pocket = POCKETS.indexOf(p); b.inAt = t; pockets[b.n] = b.pocket; potted.push(b.n); break; }
      }
      if (b.in) continue;
      // cushions
      if (!mouthY(b.y)) {
        if (b.x < R) { b.x = R + (R - b.x); b.vx = -b.vx * CUSHION_E; b.vy *= 0.97; if (firstHit != null) cushionAfterHit = true; }
        else if (b.x > W - R) { b.x = W - R - (b.x - (W - R)); b.vx = -b.vx * CUSHION_E; b.vy *= 0.97; if (firstHit != null) cushionAfterHit = true; }
      }
      if (!mouthX(b.x)) {
        if (b.y < R) { b.y = R + (R - b.y); b.vy = -b.vy * CUSHION_E; b.vx *= 0.97; if (firstHit != null) cushionAfterHit = true; }
        else if (b.y > H - R) { b.y = H - R - (b.y - (H - R)); b.vy = -b.vy * CUSHION_E; b.vx *= 0.97; if (firstHit != null) cushionAfterHit = true; }
      }
      // a ball that somehow left the table through a mouth counts as potted
      if (b.x < -2 * R || b.x > W + 2 * R || b.y < -2 * R || b.y > H + 2 * R) {
        b.in = true; b.vx = 0; b.vy = 0; b.inAt = t; potted.push(b.n);
        b.pocket = POCKETS.reduce((best, p, i) => ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < (b.x - POCKETS[best].x) ** 2 + (b.y - POCKETS[best].y) ** 2 ? i : best), 0);
        pockets[b.n] = b.pocket;
      }
    }
    // ball-to-ball collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.in) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.in) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        // push apart so they just touch
        const push = (2 * R - d) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        if (rel <= 0) continue; // already separating
        const opening = brk && firstHit == null && (a.n === 0 || b.n === 0);
        if (firstHit == null && (a.n === 0 || b.n === 0)) firstHit = a.n === 0 ? b.n : a.n;
        const imp = rel * (1 + BALL_E) / 2;
        a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
        if (opening) burst(balls, rel);
        moving = true;
      }
    }
    t += DT;
    if (onFrame && t >= nextFrame) { onFrame(balls, t); nextFrame += every; }
    if (!moving) break;
  }
  if (onFrame) onFrame(balls, t);
  return {
    balls: balls.filter((b) => !b.in).map((b) => ({ n: b.n, x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100 })),
    potted, pockets, firstHit, cushionAfterHit, steps,
  };
}

function burst(balls, rel) {
  const pack = balls.filter((b) => b.n !== 0 && !b.in);
  let mx = 0, my = 0, seed = 7;
  for (const b of pack) { mx += b.x / pack.length; my += b.y / pack.length; }
  pack.forEach((b, i) => { seed = (seed * 31 + b.n * (i + 1)) % 9973; }); // the shuffled rack: no two breaks alike
  for (const b of pack) {
    const dx = b.x - mx, dy = b.y - my, d = Math.sqrt(dx * dx + dy * dy) || 1;
    // some fly, some dawdle (worked out from the rack, so the server and the browser agree)
    const k = 0.55 + (((seed + b.n * 379) % 97) / 97) * 0.9;
    b.vx += (dx / d) * rel * BREAK.burst * k; b.vy += (dy / d) * rel * BREAK.burst * k;
  }
}

// The standard rack: apex on the foot spot, the 8 in the middle of the third row, a solid and a stripe in the back corners.
// order: the other 14 balls in the order to place them (the server shuffles them).
export function rack(order = [1, 9, 2, 10, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15]) {
  const fx = W * 0.72, fy = H / 2, gap = 2 * R + 0.2, dx = gap * 0.8660254037844386;
  const balls = [{ n: 0, x: W * 0.22, y: H / 2 }];
  const rest = order.filter((n) => n !== 8 && n !== 1 && n !== 15);
  let k = 0;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      const x = fx + row * dx, y = fy + (i - row / 2) * gap;
      let n;
      if (row === 2 && i === 1) n = 8;
      else if (row === 4 && i === 0) n = 1;
      else if (row === 4 && i === 4) n = 15;
      else n = rest[k++];
      balls.push({ n, x, y });
    }
  }
  return balls;
}

export const groupOf = (n) => (n >= 1 && n <= 7 ? 'solids' : n >= 9 && n <= 15 ? 'stripes' : n === 8 ? 'eight' : 'cue');

// is (x, y) a free spot for the cue ball? kitchen: only behind the head string (the break)
export function freeSpot(balls, x, y, kitchen = false) {
  if (!(x >= R && x <= W - R && y >= R && y <= H - R)) return false;
  if (kitchen && x > W * 0.25) return false;
  return balls.every((b) => b.n === 0 || (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) >= 4 * R * R + 0.01);
}
