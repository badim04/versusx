// Racing track: a closed loop built from a few control points (a smooth spline), sampled every few
// metres. Shared by the server (laps, walls, items) and the browser (drawing the road in 3D).
// Units are metres. x/y is the ground plane (the browser draws y as depth).

export const ROAD = 20; // road width
export const HALF = ROAD / 2;
export const VERGE = 5; // grass between the road edge and the barrier
export const STEP = 4; // distance between samples
export const CHECKPOINTS = 8; // passed in order to count a lap (no shortcuts)

// "Harbour Loop": a long start straight, a hairpin, fast sweepers and a tight chicane.
const HARBOUR = [
  [0, 0], [140, 0], [270, 4], [360, 40], [400, 120], [372, 196], [300, 220], [236, 248],
  [214, 316], [236, 384], [196, 444], [100, 452], [20, 416], [-30, 350], [-96, 300], [-150, 230],
  [-148, 150], [-104, 96], [-70, 40],
];

// Catmull-Rom through the control points, then resampled at an even spacing.
function build(points) {
  const n = points.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < 60; k++) {
      const t = k / 60, t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  // total length of the dense line, then even samples along it
  const segLen = dense.map((p, i) => Math.hypot(dense[(i + 1) % dense.length][0] - p[0], dense[(i + 1) % dense.length][1] - p[1]));
  const total = segLen.reduce((a, b) => a + b, 0);
  const N = Math.round(total / STEP), step = total / N;
  const x = new Float64Array(N), y = new Float64Array(N);
  let j = 0, acc = 0;
  for (let i = 0; i < N; i++) {
    const want = i * step;
    while (acc + segLen[j] < want) acc += segLen[j++];
    const f = (want - acc) / segLen[j], a = dense[j], b = dense[(j + 1) % dense.length];
    x[i] = a[0] + (b[0] - a[0]) * f;
    y[i] = a[1] + (b[1] - a[1]) * f;
  }
  // unit direction of travel at each sample
  const tx = new Float64Array(N), ty = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const dx = x[(i + 1) % N] - x[(i - 1 + N) % N], dy = y[(i + 1) % N] - y[(i - 1 + N) % N], l = Math.hypot(dx, dy);
    tx[i] = dx / l;
    ty[i] = dy / l;
  }
  return { id: 'harbour', name: 'Harbour Loop', N, step, length: total, x, y, tx, ty };
}

export const TRACK = build(HARBOUR);

// keep a distance along the track in [0, length)
export const wrapS = (s, L = TRACK.length) => ((s % L) + L) % L;
// signed shortest distance from a to b along the loop, in (-L/2, L/2]
export function gapS(a, b, L = TRACK.length) {
  let d = wrapS(b - a, L);
  if (d > L / 2) d -= L;
  return d;
}

// The point at distance s along the centre line, moved `off` metres to the left of the direction of travel.
export function pointAt(s, off = 0, T = TRACK) {
  const u = wrapS(s, T.length) / T.step, i = Math.floor(u) % T.N, k = (i + 1) % T.N, f = u - Math.floor(u);
  const cx = T.x[i] + (T.x[k] - T.x[i]) * f, cy = T.y[i] + (T.y[k] - T.y[i]) * f;
  const dx = T.tx[i] + (T.tx[k] - T.tx[i]) * f, dy = T.ty[i] + (T.ty[k] - T.ty[i]) * f, l = Math.hypot(dx, dy) || 1;
  return { x: cx - (dy / l) * off, y: cy + (dx / l) * off, tx: dx / l, ty: dy / l, a: Math.atan2(dy, dx) };
}

// Where is (x, y) on the track? Searches near the last known sample (hint), so a car can never
// "jump" to another part of the loop that happens to be close by.
// Returns { i: nearest sample, s: distance along, d: metres left (+) or right (-) of the centre, nx, ny: the left normal }.
export function locate(x, y, hint = null, T = TRACK) {
  let best = -1, bestD = Infinity;
  const from = hint == null ? 0 : hint - 12, to = hint == null ? T.N - 1 : hint + 12;
  for (let j = from; j <= to; j++) {
    const i = ((j % T.N) + T.N) % T.N, dx = x - T.x[i], dy = y - T.y[i], d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const i = best, tx = T.tx[i], ty = T.ty[i], dx = x - T.x[i], dy = y - T.y[i];
  const along = dx * tx + dy * ty, side = -dx * ty + dy * tx;
  return { i, s: wrapS(i * T.step + along, T.length), d: side, nx: -ty, ny: tx };
}

// How sharply the road bends between s and s + ahead: the change of direction in radians (0 = straight).
export function bendAhead(s, ahead, T = TRACK) {
  const a = pointAt(s, 0, T), b = pointAt(s + ahead, 0, T);
  let d = b.a - a.a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Item boxes: three rows across the road.
export const BOX_ROWS = [0.2, 0.5, 0.78];
export const BOX_OFFSETS = [-6.5, -2.2, 2.2, 6.5];
export function boxSpots(T = TRACK) {
  const out = [];
  for (const f of BOX_ROWS) for (const off of BOX_OFFSETS) {
    const p = pointAt(f * T.length, off, T);
    out.push({ x: p.x, y: p.y });
  }
  return out;
}

// Starting grid behind the line, two side by side in each row.
export function gridSpot(i, T = TRACK) {
  const p = pointAt(T.length - 14 - Math.floor(i / 2) * 12, i % 2 ? -4.5 : 4.5, T);
  return { x: p.x, y: p.y, a: p.a };
}

export const checkpointS = (k, T = TRACK) => (k % CHECKPOINTS) * (T.length / CHECKPOINTS);
