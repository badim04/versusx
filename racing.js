// Racing screen: the 3D view (Three.js, loaded only when a race starts), the garage (pick a car),
// phone and keyboard controls, and the HUD. The server runs the race: this page shows it and sends
// the controls. Your own car is predicted with the same physics so steering feels instant; the
// server's position always wins.
import { TRACK, HALF, pointAt, locate } from '/versusx/games/racing/track.js';
import { CARS, CAR_IDS, carBars, stepCar, collide } from '/versusx/games/racing/physics.js';
import { createView, placeCars as place3d, render as render3d, burst, shake, NEON } from '/versusx/racing3d.js';

let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const SEAT_COLORS = NEON;
export const ITEM_INFO = {
  missile: { icon: '🚀', name: 'Missile', tip: 'locks on to the car ahead' },
  mine: { icon: '💣', name: 'Mine', tip: 'drop it behind you' },
  shield: { icon: '🛡️', name: 'Shield', tip: 'blocks the next hit' },
  nitro: { icon: '🔥', name: 'Nitro', tip: 'a burst of speed' },
  shock: { icon: '⚡', name: 'Shock', tip: 'slows everyone ahead' },
};
const coarse = matchMedia('(pointer: coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DT = 1 / 30;
const INTERP = 0.12; // other cars are drawn this far in the past, between two snapshots
const ord = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;

const rc = {
  matchId: null, seq: 0, sent: new Map(), rtt: 0.15, offset: null, snaps: [], last: null, me: null, acc: 0,
  keys: new Set(), pad: { left: false, right: false, brake: false, item: false, gas: false }, steer: 0, input: null, lastSend: 0, lastKey: '',
  raf: 0, prevT: 0, seen: 0, shown: {}, prev: null, err: null, msg: null, msgUntil: 0, view3d: null, hud: '', standings: '', goShown: false, barsKey: '',
};

// ============================== garage ==============================
// Side views of each class, drawn in code (no image files).
export function carSvg(id, color = '#e53935', w = 120) {
  const wheel = (x, r = 7) => `<circle cx="${x}" cy="${44 - r}" r="${r}" fill="#15171c"/><circle cx="${x}" cy="${44 - r}" r="${r * 0.45}" fill="#9aa4b2"/>`;
  const glass = '#9fd3ff';
  const shapes = {
    vortex: `<path d="M6 34 L20 26 L52 20 L76 20 L104 28 L114 34 L114 38 L6 38Z" fill="${color}"/><path d="M50 22 L60 14 L80 14 L92 22Z" fill="${glass}"/><rect x="2" y="18" width="16" height="3" fill="#222"/><rect x="8" y="21" width="3" height="10" fill="#222"/>${wheel(28)}${wheel(94)}`,
    fulmine: `<path d="M6 36 L14 26 L46 22 L60 14 L86 14 L104 24 L114 30 L114 38 L6 38Z" fill="${color}"/><path d="M50 22 L62 16 L84 16 L96 24Z" fill="${glass}"/><rect x="4" y="24" width="12" height="3" fill="#222"/>${wheel(28)}${wheel(94)}`,
    kestrel: `<path d="M6 36 L10 26 L36 22 L50 12 L82 12 L98 22 L114 28 L114 38 L6 38Z" fill="${color}"/><path d="M42 22 L54 14 L80 14 L92 22Z" fill="${glass}"/>${wheel(28)}${wheel(92)}`,
    volta: `<path d="M6 36 L8 26 L30 20 L46 12 L86 12 L104 22 L114 28 L114 38 L6 38Z" fill="${color}"/><path d="M36 20 L48 14 L84 14 L100 22Z" fill="${glass}"/><rect x="108" y="27" width="6" height="2" fill="#5ff"/>${wheel(28)}${wheel(94)}`,
    ridgeback: `<path d="M10 36 L10 20 L28 18 L36 6 L84 6 L90 18 L112 20 L112 36Z" fill="${color}"/><path d="M40 8 L82 8 L86 18 L38 18Z" fill="${glass}"/><circle cx="8" cy="26" r="7" fill="#15171c"/><rect x="40" y="3" width="40" height="3" fill="#222"/>${wheel(30, 9)}${wheel(92, 9)}`,
    hauler: `<path d="M6 36 L6 22 L58 22 L60 8 L88 8 L96 20 L114 22 L114 36Z" fill="${color}"/><path d="M64 10 L86 10 L92 20 L64 20Z" fill="${glass}"/><rect x="6" y="20" width="52" height="3" fill="#222"/>${wheel(26, 8)}${wheel(96, 8)}`,
    titan: `<rect x="6" y="6" width="74" height="28" rx="2" fill="#e8e8e8"/><rect x="6" y="22" width="74" height="5" fill="${color}"/><path d="M82 34 L82 4 L104 4 L114 16 L114 34Z" fill="${color}"/><path d="M96 7 L104 7 L111 16 L96 16Z" fill="${glass}"/><rect x="6" y="34" width="108" height="3" fill="#222"/>${wheel(18, 7)}${wheel(36, 7)}${wheel(100, 7)}`,
    longhaul: `<rect x="2" y="8" width="84" height="25" rx="2" fill="#dfe6ee"/><rect x="2" y="24" width="84" height="4" fill="${color}"/><path d="M90 34 L90 6 L106 6 L116 16 L116 34Z" fill="${color}"/><path d="M100 9 L106 9 L113 16 L100 16Z" fill="${glass}"/><rect x="2" y="33" width="114" height="3" fill="#222"/>${wheel(10, 6)}${wheel(24, 6)}${wheel(96, 6)}${wheel(110, 6)}`,
  };
  return `<svg viewBox="0 0 120 46" width="${w}" height="${(w * 46) / 120}" aria-hidden="true">${shapes[id] || shapes.kestrel}</svg>`;
}

const bar = (label, n) => `<div class="rcBar"><span>${label}</span><i><b style="width:${clamp(n, 1, 10) * 10}%"></b></i></div>`;
function renderGarage() {
  const g = game(), st = rc.last || g.state, me = st.cars[g.you];
  const el = $('#rcGarage');
  const show = st.phase === 'grid' && !g.ended && me && !me.dnf;
  el.classList.toggle('hidden', !show);
  if (!show) return;
  const left = Math.max(0, Math.ceil(st.gridUntil - serverNow()));
  const ready = st.sides.filter((s) => st.cars[s].ready).length;
  const color = SEAT_COLORS[g.sides.indexOf(g.you)] || SEAT_COLORS[0];
  const timer = el.querySelector('.rcTimer');
  if (timer) timer.textContent = `${left}s`;
  const key = `${g.id}|${me.car}|${me.ready}|${ready}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = `<div class="rcGHead"><h3>Pick your car</h3><span class="rcTimer">${left}s</span></div>
    <div class="rcCars">${CAR_IDS.map((id) => {
      const c = CARS[id], b = carBars(id);
      return `<button class="rcCar ${me.car === id ? 'on' : ''}" data-rccar="${id}" ${me.ready ? 'disabled' : ''} aria-pressed="${me.car === id}">
        ${carSvg(id, color)}<b>${ctx.esc(c.name)}</b><small>${ctx.esc(c.cls)}</small>
        ${bar('Speed', b.speed)}${bar('Accel', b.accel)}${bar('Handling', b.handling)}${bar('Weight', b.weight)}</button>`;
    }).join('')}</div>
    <div class="rcGFoot">${me.ready
      ? `<p>Ready! Waiting for the others (${ready}/${st.sides.length})…</p>`
      : `<button class="btn" data-rcready>Ready · ${ctx.esc(CARS[me.car].name)}</button><small class="muted">Heavier cars are slower but shove others aside and shrug off hits.</small>`}</div>`;
}

// ============================== 3D world ==============================
function placeCars() {
  const g = game(), st = rc.last || g.state;
  place3d(rc.view3d, g.sides.map((side, i) => ({ side, car: st.cars[side].car, color: SEAT_COLORS[i], name: side === g.you ? null : ctx.nameOf(g, side) })));
  rc.carIds = Object.fromEntries(g.sides.map((side) => [side, st.cars[side].car]));
}

// ============================== snapshots ==============================
const serverNow = () => performance.now() / 1000 + (rc.offset ?? 0);

export function racingSnap(msg) {
  const g = game();
  if (!g || g.game !== 'racing' || g.id !== msg.id) return;
  const s = msg.state, now = performance.now() / 1000;
  const sample = s.t - now;
  rc.offset = rc.offset == null ? sample : Math.max(sample, rc.offset - 0.002);
  if (rc.sent.has(s.ack)) {
    const rtt = now - rc.sent.get(s.ack);
    rc.rtt = clamp(rc.rtt * 0.8 + rtt * 0.2, 0.02, 1);
    for (const k of rc.sent.keys()) if (k <= s.ack) rc.sent.delete(k);
  }
  rc.snaps.push({ t: s.t, cars: s.cars, at: now });
  if (rc.snaps.length > 30) rc.snaps.shift();
  rc.last = s;
  g.state = s;
  reconcile(s);
  for (const e of s.events) if (e.id > rc.seen) { rc.seen = e.id; onEvent(e); }
  if (rc.view3d && s.sides.some((side) => rc.carIds?.[side] !== s.cars[side].car)) placeCars();
  const key = s.sides.map((side) => `${s.cars[side].pos}${s.cars[side].lap}${s.cars[side].car}${s.cars[side].dnf}`).join('|');
  if (key !== rc.barsKey) { rc.barsKey = key; ctx.renderBars(); ctx.renderFeed?.(); }
  renderGarage();
}

// Own car: predicted locally every step. When the server's position arrives, the physics jumps to it
// at once, but what you see glides there (a small offset that fades), so there are no jolts.
function reconcile(s) {
  const g = game(), srv = s.cars[g.you];
  if (!srv) return;
  const fresh = { car: srv.car, x: srv.x, y: srv.y, a: srv.a, vx: srv.vx, vy: srv.vy, spin: srv.spin, stun: srv.stun, slow: srv.slow, nitro: srv.nitro, shield: srv.shield };
  if (!rc.me || s.phase !== 'race' || srv.finished != null || srv.dnf || rc.me.car !== srv.car) {
    rc.me = { ...fresh, ...locateCar(fresh) };
    rc.prev = { ...rc.me };
    rc.err = { x: 0, y: 0, a: 0 };
    return;
  }
  // where the server's car will be by now: run it forward by about half the round trip
  const ahead = { ...fresh, ...locateCar(fresh, rc.me.seg) };
  const steps = Math.min(8, Math.round(rc.rtt / 2 / DT));
  for (let i = 0; i < steps; i++) stepCar(ahead, rc.input || {}, DT);
  const shown = drawnMe();
  let da = shown.a - ahead.a;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const far = Math.hypot(shown.x - ahead.x, shown.y - ahead.y) > 10;
  rc.err = far ? { x: 0, y: 0, a: 0 } : { x: shown.x - ahead.x, y: shown.y - ahead.y, a: da };
  rc.me = ahead;
  rc.prev = { ...ahead };
  rc.acc = 0;
}
// where my car is drawn: between the last two physics steps, plus the fading correction
function drawnMe() {
  const me = rc.me, p = rc.prev || me, k = clamp(rc.acc / DT, 0, 1), e = rc.err || { x: 0, y: 0, a: 0 };
  let da = me.a - p.a;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  return { ...me, x: p.x + (me.x - p.x) * k + e.x, y: p.y + (me.y - p.y) * k + e.y, a: p.a + da * k + e.a };
}
function locateCar(c, hint = null) {
  const at = locate(c.x, c.y, hint);
  return { seg: at.i, s: at.s, d: at.d };
}

// where another car was at render time t (between two snapshots)
function carAt(side, t) {
  const sn = rc.snaps;
  if (!sn.length) return null;
  let a = sn[0], b = null;
  for (let i = sn.length - 1; i >= 0; i--) if (sn[i].t <= t) { a = sn[i]; b = sn[i + 1] || null; break; }
  const A = a.cars[side];
  if (!b) {
    const dt = clamp(t - a.t, 0, 0.25); // no newer snapshot yet: carry on a little
    return { ...A, x: A.x + A.vx * dt, y: A.y + A.vy * dt };
  }
  const B = b.cars[side], f = clamp((t - a.t) / (b.t - a.t || 1), 0, 1);
  let da = B.a - A.a;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  return { ...B, x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, a: A.a + da * f, spin: A.spin + (B.spin - A.spin) * f };
}

// ============================== events ==============================
function say(text, ms = 2200) {
  rc.msg = text;
  rc.msgUntil = performance.now() + ms;
  const el = $('#rcMsg');
  el.textContent = text;
  el.classList.remove('hidden');
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}
function onEvent(e) {
  const g = game(), me = g.you, who = (s) => (s === me ? 'You' : ctx.nameOf(g, s));
  const v = rc.view3d, at = rc.last?.cars[e.side];
  if (v && at) {
    if (e.kind === 'hit') { burst(v, at.x, at.y, e.what === 'shock' ? 'zap' : 'boom'); if (e.side === me) shake(v, 0.5); }
    else if (e.kind === 'pickup') burst(v, at.x, at.y, 'pickup', v.cars[e.side]?.color);
    else if (e.kind === 'blocked') burst(v, at.x, at.y, 'zap');
  }
  const it = ITEM_INFO[e.what];
  switch (e.kind) {
    case 'pickup': if (e.side === me) { say(`${it.icon} ${it.name}! ${coarse ? 'Tap' : 'Press Space or tap'} the item button`); ctx.sound('move'); } break;
    case 'use':
      if (e.side === me && e.what === 'shock') say('⚡ Shock sent to everyone ahead!');
      else if (e.side !== me && e.what === 'missile' && rc.last?.cars[me]?.pos === rc.last?.cars[e.side]?.pos - 1) say(`🚀 Missile coming from ${who(e.side)}!`);
      break;
    case 'hit':
      if (e.side === me) { say(e.what === 'shock' ? `⚡ Shocked by ${who(e.by)}!` : e.what === 'mine' ? `💣 You hit ${e.by === me ? 'your own' : `${who(e.by)}'s`} mine!` : `💥 Hit by ${who(e.by)}'s missile!`); ctx.sound('capture'); flash(); }
      else if (e.by === me) { say(`🎯 ${it?.icon || ''} You got ${who(e.side)}!`); ctx.sound('capture'); }
      break;
    case 'blocked': if (e.side === me) say(`🛡️ Your shield blocked the ${e.what}!`); else if (e.by === me) say(`🛡️ ${who(e.side)}'s shield blocked it`); break;
    case 'lap': if (e.side === me) { say(e.lap === rc.last?.laps ? '🏁 Final lap!' : `Lap ${e.lap} of ${rc.last?.laps}`); ctx.sound('end'); } break;
    case 'finish': say(e.side === me ? '🏆 You win!' : `🏁 ${who(e.side)} crossed the line first`, 4000); break;
    case 'out': if (e.side !== me) say(`${who(e.side)} is out of the race`); break;
  }
}
function flash() {
  const el = $('#rcView');
  el.classList.remove('hurt');
  void el.offsetWidth;
  el.classList.add('hurt');
}

// ============================== controls ==============================
const KEYS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], item: ['Space', 'KeyE'] };
const held = (what) => rc.pad[what] || KEYS[what].some((k) => rc.keys.has(k));
const racingNow = () => { const g = game(); return g && g.game === 'racing' && ctx.app.screen === 'play' && !g.ended; };

function readInput(dt) {
  const target = (held('left') ? 1 : 0) - (held('right') ? 1 : 0); // + is left
  const rate = target === 0 ? 7 : Math.sign(target) !== Math.sign(rc.steer) ? 9 : 4.5;
  rc.steer += clamp(target - rc.steer, -rate * dt, rate * dt);
  const brake = held('brake');
  // phones accelerate on their own; on a keyboard hold ↑ / W
  const throttle = brake ? 0 : coarse || rc.pad.gas || held('gas') ? 1 : 0;
  rc.input = { steer: Math.round(rc.steer * 20) / 20, throttle, brake, item: held('item') };
  return rc.input;
}

function sendInput(now) {
  const g = game(), st = rc.last;
  if (!st || !['count', 'race'].includes(st.phase) || g.ended) return;
  const me = st.cars[g.you];
  if (!me || me.dnf || me.finished != null) return;
  const key = JSON.stringify(rc.input);
  if ((key === rc.lastKey && now - rc.lastSend < 0.2) || now - rc.lastSend < 0.045) return;
  rc.lastKey = key;
  rc.lastSend = now;
  const seq = ++rc.seq;
  rc.sent.set(seq, now);
  ctx.send({ type: 'move', matchId: g.id, move: { action: 'input', seq, ...rc.input } });
}

// let go of everything (leaving the screen, switching tabs): the car shouldn't keep driving on its own
function letGo() {
  rc.keys.clear();
  for (const k of Object.keys(rc.pad)) rc.pad[k] = false;
  for (const b of document.querySelectorAll('[data-rcpad].on')) b.classList.remove('on');
  rc.steer = 0;
  const g = game();
  if (!g || g.game !== 'racing' || g.ended || !rc.last || rc.last.phase === 'grid') return;
  rc.input = { steer: 0, throttle: 0, brake: false, item: false };
  rc.lastKey = '';
  rc.lastSend = 0;
  sendInput(performance.now() / 1000);
}

// ============================== drawing ==============================
function frame(ms) {
  rc.raf = 0;
  const g = game();
  if (!g || g.game !== 'racing' || ctx.app.screen !== 'play') { letGo(); return; }
  const now = ms / 1000, dt = clamp(now - (rc.prevT || now), 0, 0.1);
  rc.prevT = now;
  readInput(dt);
  if (!g.ended) sendInput(now);
  const st = rc.last || g.state;
  const mine = st.cars[g.you];
  // predict my car
  if (rc.me && st.phase === 'race' && mine && !mine.dnf && mine.finished == null && !g.ended) {
    rc.acc += dt;
    while (rc.acc >= DT) {
      rc.prev = { ...rc.me };
      stepCar(rc.me, rc.input, DT);
      bumpOthers(st);
      rc.acc -= DT;
    }
    if (rc.err) { const k = Math.exp(-dt * 7); rc.err.x *= k; rc.err.y *= k; rc.err.a *= k; }
  } else rc.acc = 0;
  if (rc.view3d) draw3d(dt);
  else drawFlat();
  hud(st);
  rc.raf = requestAnimationFrame(frame);
}

// my car can't drive through the cars I can see: push it off them (the server does the same)
function bumpOthers(st) {
  const g = game(), t = serverNow() - INTERP;
  for (const side of g.sides) {
    if (side === g.you) continue;
    const o = carAt(side, t);
    if (!o || o.dnf || o.finished != null || st.cars[g.you].finished != null) continue;
    collide(rc.me, { car: o.car, x: o.x, y: o.y, a: o.a, vx: o.vx, vy: o.vy });
  }
}

function draw3d(dt) {
  const v = rc.view3d, g = game(), st = rc.last || g.state;
  const t = serverNow() - INTERP;
  const cars = [];
  let me = null;
  for (const side of g.sides) {
    const s = st.cars[side];
    let c;
    if (side === g.you && rc.me) c = me = { ...s, ...drawnMe() };
    else {
      c = carAt(side, t) || s;
      // glide towards the interpolated spot so late snapshots never pop
      const d = (rc.shown[side] ||= { x: c.x, y: c.y, a: c.a });
      if (Math.hypot(d.x - c.x, d.y - c.y) > 12) Object.assign(d, { x: c.x, y: c.y, a: c.a });
      const k = 1 - Math.exp(-dt * 18);
      d.x += (c.x - d.x) * k; d.y += (c.y - d.y) * k;
      let da = c.a - d.a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      d.a += da * k;
      c = { ...c, x: d.x, y: d.y, a: d.a };
    }
    cars.push({ side, x: c.x, y: c.y, a: c.a, spin: c.spin, stun: c.stun, shield: c.shield, nitro: c.nitro, slow: c.slow, dnf: s.dnf, speed: Math.hypot(c.vx || 0, c.vy || 0) });
  }
  me ||= st.cars[g.you];
  // sparks when scraping the barrier
  if (rc.me && Math.abs(rc.me.d) > HALF + 3.6 && Math.hypot(rc.me.vx, rc.me.vy) > 10 && Math.random() < 0.35) burst(v, rc.me.x, rc.me.y, 'spark');
  render3d(v, {
    cars, me, phase: st.phase, finished: st.cars[g.you]?.finished != null, ended: g.ended,
    boxes: st.boxes, shots: st.shots, mines: st.mines, since: clamp(performance.now() / 1000 - (rc.snaps.at(-1)?.at ?? 0), 0, 0.2),
  }, dt);
  const sp = Math.hypot(me.vx || 0, me.vy || 0);
  $('#rcFx').style.opacity = st.phase === 'race' ? clamp((sp - 35) / 30, 0, 1) * (me.nitro > 0 ? 1 : 0.55) : 0;
}

// No WebGL: a flat map of the race, so the game still works.
function drawFlat() {
  const cv = $('#rcFlat'), x = cv.getContext('2d'), g = game(), st = rc.last || g.state;
  const box = trackBox(), w = cv.width = cv.clientWidth * (devicePixelRatio || 1), h = cv.height = cv.clientHeight * (devicePixelRatio || 1);
  const k = Math.min(w / box.w, h / box.h) * 0.92, ox = (w - box.w * k) / 2 - box.x0 * k, oy = (h - box.h * k) / 2 + box.y1 * k;
  x.fillStyle = '#3f7a33'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#30353d'; x.lineWidth = HALF * 2 * k; x.lineJoin = 'round';
  x.beginPath();
  for (let i = 0; i <= TRACK.N; i++) { const j = i % TRACK.N; x[i ? 'lineTo' : 'moveTo'](ox + TRACK.x[j] * k, oy - TRACK.y[j] * k); }
  x.stroke();
  const t = serverNow() - INTERP;
  g.sides.forEach((side, i) => {
    const c = side === g.you && rc.me ? rc.me : carAt(side, t) || st.cars[side];
    x.save(); x.translate(ox + c.x * k, oy - c.y * k); x.rotate(-c.a);
    x.fillStyle = SEAT_COLORS[i]; x.fillRect(-CARS[c.car || st.cars[side].car].len * k / 2, -1.2 * k, CARS[c.car || st.cars[side].car].len * k, 2.4 * k);
    x.restore();
  });
}

let box0;
function trackBox() {
  if (box0) return box0;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < TRACK.N; i++) { x0 = Math.min(x0, TRACK.x[i]); x1 = Math.max(x1, TRACK.x[i]); y0 = Math.min(y0, TRACK.y[i]); y1 = Math.max(y1, TRACK.y[i]); }
  return (box0 = { x0: x0 - 20, y1: y1 + 20, w: x1 - x0 + 40, h: y1 - y0 + 40 });
}

function drawMap(st) {
  const cv = $('#rcMap'), g = game();
  const size = cv.clientWidth * (devicePixelRatio || 1);
  if (!size) return;
  if (cv.width !== size) { cv.width = size; cv.height = size; }
  const x = cv.getContext('2d'), b = trackBox(), k = (size / Math.max(b.w, b.h)) * 0.9;
  const ox = (size - b.w * k) / 2 - b.x0 * k, oy = (size - b.h * k) / 2 + b.y1 * k;
  x.clearRect(0, 0, size, size);
  x.strokeStyle = '#b48cff'; x.shadowColor = '#ff2bd6'; x.shadowBlur = size / 20; x.lineWidth = Math.max(2, size / 40); x.lineJoin = 'round';
  x.beginPath();
  for (let i = 0; i <= TRACK.N; i += 2) { const j = i % TRACK.N; x[i ? 'lineTo' : 'moveTo'](ox + TRACK.x[j] * k, oy - TRACK.y[j] * k); }
  x.closePath(); x.stroke();
  x.shadowBlur = 0;
  const p0 = pointAt(0);
  x.fillStyle = '#c8ff3d'; x.fillRect(ox + p0.x * k - 2, oy - p0.y * k - size / 30, 4, size / 15);
  const t = serverNow() - INTERP;
  g.sides.forEach((side, i) => {
    const c = side === g.you && rc.me ? rc.me : carAt(side, t) || st.cars[side];
    x.fillStyle = SEAT_COLORS[i]; x.strokeStyle = side === g.you ? '#fff' : '#0b1a24'; x.lineWidth = side === g.you ? 3 : 1.5;
    x.beginPath(); x.arc(ox + c.x * k, oy - c.y * k, side === g.you ? size / 22 : size / 30, 0, 7); x.fill(); x.stroke();
  });
}

let mapAt = 0;
function hud(st) {
  const g = game(), me = st.cars[g.you];
  if (!me) return;
  const now = performance.now();
  if (now - mapAt > 90) { mapAt = now; drawMap(st); }
  // countdown
  const count = $('#rcCount');
  if (st.phase !== 'grid' && rc.topped !== g.id) {
    rc.topped = g.id; // the race view fills the screen: make sure none of it is scrolled away
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }
  if (st.phase === 'count' && !g.ended) {
    const n = Math.max(1, Math.ceil(st.goAt - serverNow()));
    if (count.textContent !== String(n)) { count.textContent = n; count.className = 'rcCount pop'; ctx.sound('move'); }
    rc.goShown = false;
  } else if (st.phase === 'race' && !rc.goShown && st.raceT < 1.2) {
    rc.goShown = true;
    count.textContent = 'GO!';
    count.className = 'rcCount pop go';
    ctx.sound('end');
    setTimeout(() => count.classList.add('hidden'), 900);
  } else if (st.phase !== 'count' && count.textContent !== 'GO!') count.className = 'rcCount hidden';
  if (st.phase === 'race' && st.raceT >= 1.2 && !count.classList.contains('hidden')) count.className = 'rcCount hidden';
  // position, lap, time, speed
  const sp = Math.round(Math.hypot((rc.me || me).vx, (rc.me || me).vy) * 3.6);
  const time = st.phase === 'race' || st.phase === 'done' ? fmtTime(me.finished ?? st.raceT) : '0:00.0';
  const left = st.phase === 'race' && st.limit - st.raceT < 30 ? ` · ⏱ ${Math.max(0, Math.ceil(st.limit - st.raceT))}s left` : '';
  const html = `<div class="rcPos"><b>${me.dnf ? 'OUT' : ord(me.pos)}</b><small>/${st.sides.length}</small></div>
    <div class="rcLap">Lap <b>${me.lap}</b>/${st.laps}<br><small>${time}${left}</small></div>`;
  if (html !== rc.hud) { rc.hud = html; $('#rcHud').innerHTML = html; }
  $('#rcSpeed').innerHTML = `<b>${sp}</b><small>km/h</small>`;
  const it = me.item ? ITEM_INFO[me.item] : null;
  const itemEl = $('#rcItem');
  const itemKey = `${me.item}|${me.shield > 0}|${me.nitro > 0}`;
  if (itemEl.dataset.key !== itemKey) {
    itemEl.dataset.key = itemKey;
    itemEl.innerHTML = it ? `<span>${it.icon}</span><small>${it.name}</small>` : '<span class="empty">?</span><small>Item</small>';
    itemEl.classList.toggle('full', !!it);
    itemEl.disabled = !it;
    itemEl.setAttribute('aria-label', it ? `Use ${it.name}` : 'No item');
  }
  // running order
  const order = [...st.sides].sort((a, b) => st.cars[a].pos - st.cars[b].pos);
  const list = order.map((s) => `<li class="${s === g.you ? 'me' : ''}"><i style="background:${SEAT_COLORS[g.sides.indexOf(s)]}"></i>${st.cars[s].dnf ? 'OUT' : ord(st.cars[s].pos)} ${ctx.esc(s === g.you ? 'You' : ctx.nameOf(g, s))}</li>`).join('');
  if (list !== rc.standings) { rc.standings = list; $('#rcOrder').innerHTML = list; }
  hudStatus(st);
  if (rc.msg && now > rc.msgUntil) { rc.msg = null; $('#rcMsg').classList.add('hidden'); }
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// ============================== screen ==============================
export async function renderRacing() {
  const g = game();
  ctx.renderBars();
  ctx.renderPot();
  const st = rc.last && rc.matchId === g.id ? rc.last : g.state;
  if (rc.matchId !== g.id) {
    rc.matchId = g.id;
    rc.last = g.state;
    rc.snaps = [];
    rc.me = null;
    rc.offset = null;
    rc.seen = Math.max(0, ...g.state.events.map((e) => e.id)); // don't replay old news on a resume
    rc.seq = (g.state.ack ?? -1) + 1;
    rc.sent.clear();
    rc.goShown = g.state.phase === 'race' && g.state.raceT > 1.2;
    rc.hud = ''; rc.standings = ''; rc.barsKey = '';
    reconcile(g.state);
    // your last car, straight away
    const pref = store.get('vx.car');
    const me = g.state.cars[g.you];
    if (pref && CARS[pref] && me && g.state.phase === 'grid' && !me.ready && me.car !== pref) ctx.send({ type: 'move', matchId: g.id, move: { action: 'car', car: pref } });
    rc.shown = {};
    renderGarage(); // show the garage straight away; the 3D view builds behind it
    await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
    try {
      if (!rc.view3d) rc.view3d = await createView($('#rcView'), { coarse });
      if (!rc.view3d) $('#rcView .rcNo3d')?.classList.remove('hidden');
      if (rc.view3d && game() === g) placeCars();
    } catch (e) {
      console.warn('3D view unavailable', e);
      $('#rcView .rcNo3d')?.classList.remove('hidden');
    }
    $('#rcFlat').classList.toggle('hidden', !!rc.view3d);
  }
  if (g.state !== rc.last && g.state.t >= (rc.last?.t ?? 0)) rc.last = g.state;
  renderGarage();
  $('#rcPads').classList.toggle('hidden', !coarse);
  $('#rcView').classList.toggle('touch', coarse);
  $('#rcInfo').textContent = coarse
    ? 'Your car accelerates by itself. ◀ ▶ steer, ⏬ brake (hold to reverse), tap the item button to use it.'
    : '←/→ or A/D steer · ↑/W accelerate · ↓/S brake & reverse · Space uses your item';
  hudStatus(st);
  if (!rc.raf) { rc.prevT = 0; rc.raf = requestAnimationFrame(frame); }
}

function hudStatus(st) {
  const g = game(), me = st.cars[g.you];
  if (!me) return;
  const text = g.ended ? 'Race over' : st.phase === 'grid' ? 'Pick your car' : st.phase === 'count' ? 'Get ready…' : me?.dnf ? 'You are out of this race' : me?.finished != null ? 'Finished!' : `${ord(me.pos)} place · lap ${me.lap}/${st.laps}`;
  if ($('#status').textContent !== text) { $('#status').className = 'status'; $('#status').textContent = text; }
}

// start fetching the 3D engine early (the Racing menu was opened), so the race starts straight away
export function preloadRacing() { import('/versusx/racing3d.js').then((m) => m.loadThree()).catch(() => {}); }

export function racingFeed(g) {
  const st = g.state, order = [...st.sides].sort((a, b) => st.cars[a].pos - st.cars[b].pos);
  const rows = order.map((s) => {
    const c = st.cars[s];
    return `<div class="line"><b>${c.dnf ? 'OUT' : ord(c.pos)}</b> ${ctx.esc(s === g.you ? 'You' : ctx.nameOf(g, s))} <span class="muted">· ${ctx.esc(CARS[c.car].name)}${c.finished != null ? ` · ${fmtTime(c.finished)}` : ''}</span></div>`;
  });
  return `<h4>Race</h4>${rows.join('')}<h4 style="margin-top:10px">Items</h4>${Object.values(ITEM_INFO).map((i) => `<div class="line">${i.icon} <b>${i.name}</b> <span class="muted">${i.tip}</span></div>`).join('')}`;
}

// the line under each player's name
export function racingDetail(g, side) {
  const c = g.state.cars?.[side];
  if (!c) return '';
  return `${CARS[c.car].name} · ${c.dnf ? 'out' : c.finished != null ? `finished ${ord(c.pos)}` : `${ord(c.pos)} · lap ${c.lap}/${g.state.laps}`}`;
}

export function initRacing(c) {
  ctx = c;
  addEventListener('keydown', (e) => {
    if (!racingNow() || e.target.closest?.('input, textarea, select')) return;
    const all = Object.values(KEYS).flat();
    if (!all.includes(e.code)) return;
    e.preventDefault();
    rc.keys.add(e.code);
  });
  addEventListener('keyup', (e) => rc.keys.delete(e.code));
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
  // touch pads: hold to steer / brake
  for (const b of document.querySelectorAll('[data-rcpad]')) {
    const what = b.dataset.rcpad;
    const on = (e) => { e.preventDefault(); rc.pad[what] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch {} };
    const off = () => { rc.pad[what] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const item = $('#rcItem');
  item.addEventListener('pointerdown', (e) => { e.preventDefault(); rc.pad.item = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) item.addEventListener(ev, () => { rc.pad.item = false; });
  $('#rcGarage').addEventListener('click', (e) => {
    const g = game();
    if (!g || g.game !== 'racing' || g.ended) return;
    const car = e.target.closest('[data-rccar]')?.dataset.rccar;
    if (car) {
      store.set('vx.car', car);
      ctx.send({ type: 'move', matchId: g.id, move: { action: 'car', car } });
      ctx.sound('move');
    }
    if (e.target.closest('[data-rcready]')) ctx.send({ type: 'move', matchId: g.id, move: { action: 'ready' } });
  });
}
