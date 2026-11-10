// Racing physics: arcade cars on the track. The server runs this for every car (positions never come
// from a player); the browser runs the same step to predict its own car between server updates.
import { TRACK, HALF, VERGE, locate } from './track.js';

// Fictional vehicles inspired by real classes (no real brands, names or body shapes).
// Stats are game-balanced: heavy vehicles are slower but shove lighter ones aside, shrug off hits
// faster and lose less speed on the grass.
//   top: top speed (m/s), accel: m/s², turn: steering rate (rad/s), grip: how fast sideways sliding stops,
//   mass: for bumps, offroad: top speed kept on the grass, toughness: how much shorter hits last (1 = normal),
//   body: collision circles [metres ahead of the centre, radius], len/wid: size for drawing.
export const CARS = {
  vortex: { name: 'Vortex Zero', cls: 'Hypercar', top: 61.8, accel: 21, turn: 1.95, grip: 6.5, mass: 1.2, offroad: 0.5, toughness: 1, body: [[0, 2.3]], len: 4.6, wid: 2.0 },
  fulmine: { name: 'Strada Fulmine', cls: 'Supercar', top: 61.3, accel: 21.5, turn: 2.0, grip: 7, mass: 1.3, offroad: 0.52, toughness: 1, body: [[0, 2.3]], len: 4.5, wid: 2.0 },
  kestrel: { name: 'Kestrel GT', cls: 'Sports car', top: 60.6, accel: 21, turn: 2.15, grip: 8, mass: 1.25, offroad: 0.54, toughness: 1, body: [[0, 2.2]], len: 4.3, wid: 1.9 },
  volta: { name: 'Volta S', cls: 'Electric', top: 60.2, accel: 24, turn: 2.05, grip: 7.5, mass: 1.6, offroad: 0.55, toughness: 0.95, body: [[0, 2.3]], len: 4.7, wid: 2.0 },
  ridgeback: { name: 'Ridgeback 4x4', cls: 'Off-roader', top: 59.8, accel: 20.5, turn: 2.1, grip: 7.5, mass: 1.9, offroad: 0.85, toughness: 0.85, body: [[0, 2.3]], len: 4.4, wid: 2.1 },
  hauler: { name: 'Hauler XR', cls: 'Pickup', top: 59.8, accel: 20, turn: 2.05, grip: 7, mass: 2.1, offroad: 0.78, toughness: 0.8, body: [[0.6, 2.3], [-1.6, 2.1]], len: 5.6, wid: 2.1 },
  titan: { name: 'Titan Rig', cls: 'Truck', top: 59.4, accel: 19, turn: 1.95, grip: 8, mass: 4, offroad: 0.8, toughness: 0.6, body: [[1.4, 2.5], [-1.6, 2.5]], len: 7.2, wid: 2.5 },
  longhaul: { name: 'Atlas Road Train', cls: 'Truck + trailer', top: 59.2, accel: 18.5, turn: 1.9, grip: 8.5, mass: 6, offroad: 0.8, toughness: 0.5, body: [[2, 2.4], [-2.6, 2.4], [-7.2, 2.4]], len: 13.5, wid: 2.5 },
};
export const CAR_IDS = Object.keys(CARS);

// Effects that change a car's speed.
export const NITRO = { top: 1.28, accel: 1.9 };
export const SLOW = 0.55; // top speed kept while shocked
export const REVERSE_MAX = 12;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// The 0..10 bars shown in the garage, worked out from the stats.
export function carBars(id) {
  const c = CARS[id];
  return {
    speed: Math.round(((c.top - 57) / 5) * 10),
    accel: Math.round(((c.accel - 15) / 10) * 10),
    handling: Math.round(((c.turn - 1.7) / 0.5) * 10),
    weight: Math.round((Math.log(c.mass) / Math.log(6)) * 10),
  };
}

// A fresh car on the grid.
export function newCar(id, spot) {
  const where = locate(spot.x, spot.y);
  return {
    car: id, x: spot.x, y: spot.y, a: spot.a, vx: 0, vy: 0, seg: where.i, s: where.s, d: where.d,
    stun: 0, slow: 0, nitro: 0, shield: 0, spin: 0,
  };
}

// Move one car forward by dt seconds. input: { steer -1..1 (left +), throttle 0..1, brake }.
// assist: a small top-speed factor (practice computer players only). Returns true if it hit the barrier.
export function stepCar(car, input, dt, assist = 1, T = TRACK) {
  const spec = CARS[car.car];
  let steer = clamp(Number(input?.steer) || 0, -1, 1), thr = clamp(Number(input?.throttle) || 0, 0, 1), brake = !!input?.brake;
  if (car.stun > 0) { steer = 0; thr = 0; brake = false; }
  let fx = Math.cos(car.a), fy = Math.sin(car.a);
  let vf = car.vx * fx + car.vy * fy; // forward speed
  let vl = -car.vx * fy + car.vy * fx; // sideways speed (to the left)
  const off = Math.abs(car.d) > HALF + 0.5;
  const top = spec.top * assist * (off ? spec.offroad : 1) * (car.nitro > 0 ? NITRO.top : 1) * (car.slow > 0 ? SLOW : 1);
  const accel = spec.accel * (car.nitro > 0 ? NITRO.accel : 1);
  if (brake) {
    if (vf > 0.5) vf = Math.max(0, vf - 34 * dt);
    else vf = Math.max(-REVERSE_MAX, vf - accel * 0.5 * dt);
  } else if (thr > 0 && vf >= 0) {
    const r = vf / top;
    vf += accel * thr * Math.max(0, 1 - r * r) * dt;
  } else if (thr > 0) {
    vf = Math.min(0, vf + 30 * dt); // reversing, then throttle: brake to a stop first
    if (vf === 0) vf += accel * thr * dt;
  } else {
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * dt); // coasting
  }
  if (vf > top) vf = Math.max(top, vf - (vf - top) * 2.5 * dt); // over the limit (grass, nitro ended): ease down
  if (car.stun > 0) vf -= vf * 2.2 * dt;
  // steering: needs some speed, a bit less sharp when flat out; reversing steers the other way
  const speedK = clamp(Math.abs(vf) / 7, 0, 1) * (1 - 0.3 * clamp(Math.abs(vf) / spec.top, 0, 1));
  car.a += steer * spec.turn * speedK * (vf < 0 ? -1 : 1) * dt;
  if (car.a > Math.PI) car.a -= 2 * Math.PI;
  else if (car.a < -Math.PI) car.a += 2 * Math.PI;
  vl *= Math.max(0, 1 - spec.grip * dt); // tyres stop the slide
  fx = Math.cos(car.a); fy = Math.sin(car.a);
  car.vx = fx * vf - fy * vl;
  car.vy = fy * vf + fx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  if (car.stun > 0) car.spin += 11 * dt; // spinning round (drawn only)
  else car.spin = 0;
  return keepOnTrack(car, T);
}

// The barriers: a car can't leave the track (so no shortcuts). Hitting one scrubs speed.
export function keepOnTrack(car, T = TRACK) {
  const at = locate(car.x, car.y, car.seg, T);
  car.seg = at.i;
  car.s = at.s;
  car.d = at.d;
  const lim = HALF + VERGE - 1.2;
  if (Math.abs(at.d) <= lim) return false;
  const sign = Math.sign(at.d), over = at.d - sign * lim;
  car.x -= at.nx * over;
  car.y -= at.ny * over;
  car.d = sign * lim;
  const vn = car.vx * at.nx + car.vy * at.ny;
  if (vn * sign > 0) {
    car.vx -= at.nx * vn * 1.3;
    car.vy -= at.ny * vn * 1.3;
  }
  car.vx *= 0.985;
  car.vy *= 0.985;
  return true;
}

// Bumping: push overlapping cars apart; the heavier one moves less.
export function collide(a, b) {
  const A = CARS[a.car], B = CARS[b.car];
  let hit = false;
  for (const [oa, ra] of A.body) {
    for (const [ob, rb] of B.body) {
      const ax = a.x + Math.cos(a.a) * oa, ay = a.y + Math.sin(a.a) * oa;
      const bx = b.x + Math.cos(b.a) * ob, by = b.y + Math.sin(b.a) * ob;
      let dx = bx - ax, dy = by - ay;
      const dist = Math.hypot(dx, dy), min = ra + rb;
      if (dist >= min) continue;
      hit = true;
      if (dist < 1e-6) { dx = 1; dy = 0; } else { dx /= dist; dy /= dist; }
      const push = min - dist, wa = B.mass / (A.mass + B.mass), wb = 1 - wa;
      a.x -= dx * push * wa; a.y -= dy * push * wa;
      b.x += dx * push * wb; b.y += dy * push * wb;
      const rel = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy;
      if (rel < 0) {
        const j = (-(1 + 0.25) * rel) / (1 / A.mass + 1 / B.mass);
        a.vx -= (j / A.mass) * dx; a.vy -= (j / A.mass) * dy;
        b.vx += (j / B.mass) * dx; b.vy += (j / B.mass) * dy;
      }
    }
  }
  return hit;
}

export const speedOf = (car) => Math.hypot(car.vx, car.vy);
