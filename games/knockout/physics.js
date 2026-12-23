// Knockout: sliding on ice, deterministic: the server and the browser run exactly the same steps (only
// + - * / and sqrt), so the crash you watch is the crash that counted.
export const R = 8.5, VMAX = 215, DECEL = 120, BOUNCE = 0.86, DT = 1 / 240;
export const RADII = [100, 91, 82, 74, 66, 59, 52, 46]; // the ice before each launch; a ring breaks off after it
export const radiusAt = (round) => RADII[Math.min(RADII.length, round) - 1];

export function startPucks(sides, each = 4) {
  const xs = each === 4 ? [-45, -15, 15, 45] : [-30, 0, 30];
  return sides.flatMap((side, k) => xs.map((x, i) => ({ id: `${side}${i}`, side, x: k ? -x : x, y: (k ? -1 : 1) * (Math.abs(x) > 20 ? 42 : 54) })));
}
// shots: { id: [dx, dy] } with length 0..1. rad: the ice now; next: the ice after the ring breaks off.
// Returns { pucks (still standing), falls: [{ id, side, t, x, y, crack? }], time, hits }.
// onFrame(pucks, t) is called `every` seconds; fallen ones have out = the moment they left the ice.
export function simulate(start, shots, rad, next, { onFrame, onHit, every = 1 / 60, maxSeconds = 7 } = {}) {
  const ps = start.map((p) => {
    const [dx, dy] = shots[p.id] || [0, 0];
    return { id: p.id, side: p.side, x: p.x, y: p.y, vx: dx * VMAX, vy: dy * VMAX, out: null };
  });
  const falls = [];
  let t = 0, frame = 0, hits = 0;
  for (let i = 0; i < maxSeconds / DT; i++) {
    let moving = false;
    for (const p of ps) {
      if (p.vx === 0 && p.vy === 0) continue;
      const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), ns = p.out == null ? sp - DECEL * DT : sp;
      if (p.out != null) { if (t - p.out < 0.8) { p.x += p.vx * DT * 0.8; p.y += p.vy * DT * 0.8; } continue; } // tipping over the edge
      if (ns <= 1) { p.vx = 0; p.vy = 0; continue; }
      moving = true;
      p.vx = (p.vx / sp) * ns; p.vy = (p.vy / sp) * ns;
      p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.x * p.x + p.y * p.y > rad * rad) { p.out = t; falls.push({ id: p.id, side: p.side, t, x: p.x, y: p.y }); }
    }
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const p = ps[a], q = ps[b];
      if (p.out != null || q.out != null) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 >= 4 * R * R || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
      p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
      const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
      if (rel <= 0) continue;
      const imp = (rel * (1 + BOUNCE)) / 2;
      p.vx -= imp * nx; p.vy -= imp * ny; q.vx += imp * nx; q.vy += imp * ny;
      moving = true; hits++;
      onHit?.({ t, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, power: rel / VMAX, a: p.id, b: q.id });
    }
    t += DT;
    if (onFrame && t >= frame) { onFrame(ps, t); frame += every; }
    if (!moving) break;
  }
  if (onFrame) onFrame(ps, t);
  // the outer ring breaks off: whoever is standing on it goes in too
  for (const p of ps) if (p.out == null && p.x * p.x + p.y * p.y > next * next) { p.out = t; falls.push({ id: p.id, side: p.side, t, x: p.x, y: p.y, crack: true }); }
  const r2 = (v) => Math.round(v * 100) / 100;
  return { pucks: ps.filter((p) => p.out == null).map((p) => ({ id: p.id, side: p.side, x: r2(p.x), y: r2(p.y) })), falls, time: t, hits };
}
