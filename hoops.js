// The Basketball screen. Pull the ball back and let go: it flies with the same physics the server uses
// (games/hoops/physics.js), so the flight you watch is the one that counts. Everything is drawn on one canvas at the
// screen's full sharpness: the arena, the hoop, every ball in the air, sparks and score pops.
import { simulate, hoopY, spot, W, H, BALL_R, RIM_HALF, RIM_FRONT, RIM_BACK, BOARD_X, GRAVITY, MAX_SPEED } from '/versusx/games/hoops/physics.js';
import { ROUND_MS, MIN_GAP_MS, CLUTCH_MS } from '/versusx/games/hoops/rules.js';

let ctx;
const $ = (s) => document.querySelector(s);
const game = () => ctx.app.game;
const buzz = (p) => { try { navigator.vibrate?.(p); } catch {} };
const PULL = 6.6; // how hard a pull throws: speed per unit of pull
const FLOOR = 578; // where the boards start
const HX = (RIM_FRONT + RIM_BACK) / 2;

// what this screen keeps: the clock, balls in the air, how many I have thrown, the score as shown so far
const S = { id: null, zero: 0, raf: 0, balls: [], thrown: 0, streak: 0, shown: 0, them: 0, themQ: [], drag: null, lastShot: -1e9, newAt: 0, net: 0, netAt: 0,
  shake: 0, bits: [], pops: [], bg: null, bgKey: '', sprite: null, count: null, doneSent: false, flash: 0, said: {} };

function reset(g) {
  Object.assign(S, { id: g.id, balls: [], thrown: g.state.shots[g.you], streak: g.state.streak[g.you], shown: g.state.scores[g.you], them: g.state.scores[opp(g)], themQ: [],
    drag: null, lastShot: -1e9, newAt: 0, net: 0, shake: 0, bits: [], pops: [], count: null, doneSent: false, flash: 0, said: {} });
}
const opp = (g) => g.sides.find((s) => s !== g.you);
const live = (g) => g && !g.ended && !g.state.result && !g.state.done[g.you];

export function renderHoops() {
  const g = game(), st = g.state, o = opp(g);
  ctx.renderBars();
  if (S.id !== g.id) reset(g);
  if (st.elapsed != null) S.zero = performance.now() - st.elapsed;
  // their score arrives the moment they let go: hold it back until their ball would have dropped
  if (st.scores[o] !== (S.themQ.at(-1)?.v ?? S.them)) S.themQ.push({ v: st.scores[o], at: performance.now() + 850, kind: st.last[o]?.kind });
  if (!S.balls.length) { S.shown = st.scores[g.you]; S.streak = st.streak[g.you]; S.thrown = Math.max(S.thrown, st.shots[g.you]); }
  $('#hpOppName').textContent = ctx.nameOf(g, o);
  const el = $('#status');
  el.className = live(g) ? 'status turnNow' : 'status';
  el.textContent = g.ended || st.result ? 'Game over' : st.done[g.you] ? 'Time! Waiting for the final score…' : 'Pull the ball back and let go';
  ctx.renderPot();
  if (!S.raf) S.raf = requestAnimationFrame(loop);
}

// ---------- drawing ----------
function ballSprite() {
  if (S.sprite) return S.sprite;
  const n = 128, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), x = c.getContext('2d'), r = n / 2 - 2;
  x.translate(n / 2, n / 2);
  const g = x.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r);
  g.addColorStop(0, '#ffc27a'); g.addColorStop(0.45, '#f58a2c'); g.addColorStop(1, '#b8500f');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill();
  x.save(); x.beginPath(); x.arc(0, 0, r, 0, 7); x.clip();
  x.strokeStyle = '#3a1c06'; x.lineWidth = n / 26; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-r, 0); x.lineTo(r, 0); x.moveTo(0, -r); x.lineTo(0, r); x.stroke();
  x.beginPath(); x.ellipse(-r * 1.05, 0, r * 0.62, r * 0.95, 0, -1.2, 1.2); x.stroke();
  x.beginPath(); x.ellipse(r * 1.05, 0, r * 0.62, r * 0.95, 0, Math.PI - 1.2, Math.PI + 1.2); x.stroke();
  x.restore();
  x.strokeStyle = 'rgba(40,16,0,.55)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke();
  return (S.sprite = c);
}
function drawBall(x, bx, by, ang, r = BALL_R, alpha = 1) {
  x.save(); x.globalAlpha = alpha; x.translate(bx, by); x.rotate(ang);
  x.drawImage(ballSprite(), -r, -r, r * 2, r * 2);
  x.restore();
}

// the arena, painted once for this screen size: lights, crowd, a lit board, the wooden floor
function paintArena(x, x0, x1, y0) {
  const wall = x.createLinearGradient(0, y0, 0, FLOOR);
  wall.addColorStop(0, '#070a24'); wall.addColorStop(0.5, '#141a52'); wall.addColorStop(1, '#2b1f6b');
  x.fillStyle = wall; x.fillRect(x0, y0, x1 - x0, FLOOR - y0);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // the crowd: rows of heads and shoulders, a phone light here and there
  for (let row = 0; row < 7; row++) {
    const y = 236 + row * 30, big = 7 + row * 0.8;
    for (let px = x0 - 10 + (row % 2) * 9; px < x1 + 10; px += big * 2.25) {
      const l = 9 + row * 2.6 + rnd() * 5, hue = 225 + rnd() * 50;
      x.fillStyle = `hsl(${hue},38%,${l}%)`;
      x.beginPath(); x.arc(px, y, big, 0, 7); x.fill();
      x.beginPath(); x.ellipse(px, y + big * 2.1, big * 1.5, big * 1.5, 0, Math.PI, 0); x.fill();
      if (rnd() < 0.09) { x.fillStyle = `hsla(${rnd() < 0.5 ? 190 : 320},100%,78%,.95)`; x.beginPath(); x.arc(px + big * 0.7, y + big * 0.7, 1.6, 0, 7); x.fill(); }
    }
  }
  // spotlights from the roof
  for (const [lx, col] of [[40, '255,190,90'], [200, '120,210,255'], [350, '255,110,210']]) {
    const beam = x.createLinearGradient(lx, y0, lx, FLOOR);
    beam.addColorStop(0, `rgba(${col},.5)`); beam.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = beam; x.beginPath(); x.moveTo(lx - 9, y0); x.lineTo(lx + 9, y0); x.lineTo(lx + 130, FLOOR); x.lineTo(lx - 130, FLOOR); x.fill();
    const glow = x.createRadialGradient(lx, y0 + 6, 0, lx, y0 + 6, 46);
    glow.addColorStop(0, `rgba(${col},.95)`); glow.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = glow; x.fillRect(lx - 46, y0, 92, 52);
  }
  // the lit board that runs along the court
  const led = x.createLinearGradient(x0, 0, x1, 0);
  led.addColorStop(0, '#ff2bd6'); led.addColorStop(0.5, '#7a5cff'); led.addColorStop(1, '#22d4ff');
  x.fillStyle = '#0a0b22'; x.fillRect(x0, FLOOR - 50, x1 - x0, 50);
  x.fillStyle = led; x.fillRect(x0, FLOOR - 47, x1 - x0, 3); x.fillRect(x0, FLOOR - 6, x1 - x0, 3);
  x.font = '900 24px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillStyle = led; x.globalAlpha = 0.9;
  for (let px = x0 - 40; px < x1; px += 236) x.fillText('CANTBEATME  ★', px, FLOOR - 24);
  x.globalAlpha = 1;
  // the floor: warm boards, a painted line, a soft shine
  const wood = x.createLinearGradient(0, FLOOR, 0, H);
  wood.addColorStop(0, '#e2a45e'); wood.addColorStop(1, '#a9682d');
  x.fillStyle = wood; x.fillRect(x0, FLOOR, x1 - x0, H - FLOOR + 40);
  x.strokeStyle = 'rgba(90,45,10,.28)'; x.lineWidth = 1;
  for (let i = 0; i < 26; i++) { const px = x0 + ((x1 - x0) / 26) * i; x.beginPath(); x.moveTo(px, FLOOR); x.lineTo(px + (px - 200) * 0.16, H + 40); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(x0, FLOOR + 14, x1 - x0, 3.5);
  const shine = x.createLinearGradient(0, FLOOR, 0, FLOOR + 30);
  shine.addColorStop(0, 'rgba(255,255,255,.3)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = shine; x.fillRect(x0, FLOOR, x1 - x0, 30);
}

function hoopBack(x, hy) {
  // the stand and the glass board
  x.fillStyle = '#232a3f'; x.fillRect(BOARD_X + 22, hy - 30, 13, FLOOR - hy + 44);
  x.fillStyle = '#39425f'; x.fillRect(BOARD_X + 8, hy - 40, 27, 12);
  x.fillStyle = '#ff5a1f'; x.fillRect(BOARD_X + 20, FLOOR - 40, 17, 54);
  const glass = x.createLinearGradient(BOARD_X, hy - 96, BOARD_X + 16, hy + 14);
  glass.addColorStop(0, 'rgba(210,240,255,.95)'); glass.addColorStop(1, 'rgba(120,180,230,.8)');
  x.fillStyle = glass; x.strokeStyle = '#ffffff'; x.lineWidth = 2.5; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(BOARD_X, hy - 92); x.lineTo(BOARD_X + 15, hy - 104); x.lineTo(BOARD_X + 15, hy + 4); x.lineTo(BOARD_X, hy + 14); x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = '#ff5a1f'; x.lineWidth = 2; x.beginPath(); x.moveTo(BOARD_X + 1.5, hy - 44); x.lineTo(BOARD_X + 1.5, hy - 2); x.stroke();
  // the far side of the rim
  x.strokeStyle = '#c93d0c'; x.lineWidth = 4.5;
  x.beginPath(); x.ellipse(HX, hy, RIM_HALF + 2, 7, 0, Math.PI, Math.PI * 2); x.stroke();
}
function hoopFront(x, hy, now, fire) {
  // the net: it hangs from the rim, and swings when a ball drops through
  const k = Math.max(0, 1 - (now - S.netAt) / 700), sw = Math.sin((now - S.netAt) / 55) * 7 * k * S.net, drop = 38 + k * 9 * S.net;
  x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 1.4;
  const top = (i) => HX - RIM_HALF + (i / 8) * RIM_HALF * 2, bot = (i) => HX - RIM_HALF * 0.52 + (i / 8) * RIM_HALF * 1.04 + sw;
  for (let i = 0; i <= 8; i++) {
    x.beginPath(); x.moveTo(top(i), hy + 2); x.quadraticCurveTo((top(i) + bot(i)) / 2 + sw * 0.5, hy + drop * 0.55, bot(Math.min(8, i + 1)), hy + drop); x.stroke();
    x.beginPath(); x.moveTo(top(i), hy + 2); x.quadraticCurveTo((top(i) + bot(i)) / 2 + sw * 0.5, hy + drop * 0.55, bot(Math.max(0, i - 1)), hy + drop); x.stroke();
  }
  // the near side of the rim, over the ball
  x.save(); x.shadowColor = fire ? '#ffb02e' : 'rgba(255,90,31,.7)'; x.shadowBlur = fire ? 22 : 8;
  x.strokeStyle = fire ? '#ffb02e' : '#ff5a1f'; x.lineWidth = 5.5; x.lineCap = 'round';
  x.beginPath(); x.ellipse(HX, hy, RIM_HALF + 2, 7, 0, 0, Math.PI); x.stroke(); x.restore();
  x.fillStyle = '#c93d0c'; x.fillRect(RIM_BACK + 1, hy - 4, BOARD_X - RIM_BACK, 8);
}

const spark = (bx, by, n, cols, power = 1) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (80 + Math.random() * 260) * power; S.bits.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.5 + Math.random() * 0.5, age: 0, col: cols[i % cols.length], r: 2 + Math.random() * 3 }); } };
const pop = (text, bx, by, col, big = false) => S.pops.push({ text, x: bx, y: by, col, big, t0: performance.now() });

function loop() {
  const g = game();
  if (!g || g.game !== 'hoops' || ctx.app.screen !== 'play') { S.raf = 0; return; }
  const st = g.state, now = performance.now(), ms = now - S.zero, cv = $('#hoopsCanvas'), stage = $('#hoopsStage');
  // the canvas at the screen's real sharpness, whatever the shape of the stage
  const dpr = Math.min(3, devicePixelRatio || 1), cw = Math.round(stage.clientWidth * dpr), ch = Math.round(stage.clientHeight * dpr);
  if (cw < 10 || ch < 10) { S.raf = requestAnimationFrame(loop); return; }
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const k = Math.min(cw / W, ch / H), ox = (cw - W * k) / 2, oy = ch - H * k;
  S.view = { k: k / dpr, ox: ox / dpr, oy: oy / dpr };
  const x0 = -ox / k, x1 = W + ox / k, y0 = -oy / k;
  const key = `${cw}x${ch}`;
  if (S.bgKey !== key) {
    S.bgKey = key; S.bg = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
    const b = S.bg.getContext('2d'); b.setTransform(k, 0, 0, k, ox, oy); paintArena(b, x0, x1, y0);
  }
  const x = cv.getContext('2d');
  const dt = Math.min(0.05, (now - (S.prev || now)) / 1000); S.prev = now;
  S.shake = Math.max(0, S.shake - dt * 5);
  const shx = (Math.random() - 0.5) * 9 * S.shake, shy = (Math.random() - 0.5) * 9 * S.shake;
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(S.bg, 0, 0);
  x.setTransform(k, 0, 0, k, ox + shx * k, oy + shy * k);
  const left = Math.max(0, ROUND_MS - Math.max(0, ms)), clutch = ms >= ROUND_MS - CLUTCH_MS && left > 0, fire = S.streak >= 3;
  if (clutch) { x.fillStyle = `rgba(255,40,60,${0.08 + Math.sin(now / 160) * 0.04})`; x.fillRect(x0, y0, x1 - x0, H - y0); }
  if (S.flash > 0) { S.flash = Math.max(0, S.flash - dt * 2.4); x.fillStyle = `rgba(255,255,255,${S.flash * 0.22})`; x.fillRect(x0, y0, x1 - x0, FLOOR - y0); }
  const hy = hoopY(Math.max(0, Math.min(ROUND_MS, ms)));
  hoopBack(x, hy);

  // balls in the air: each one follows the path the physics gave it, and makes its noise on the way
  for (const b of S.balls) {
    const t = (now - b.t0) / 1000, f = t * 60, i = Math.min(b.fly.path.length - 1, Math.floor(f)), j = Math.min(b.fly.path.length - 1, i + 1), u = f - i;
    const p = b.fly.path[i], q = b.fly.path[j];
    b.x = p.x + (q.x - p.x) * u; b.y = p.y + (q.y - p.y) * u; b.ang += dt * b.spin;
    while (b.hit < b.fly.hits.length && b.fly.hits[b.hit].i / 120 <= t) {
      const h = b.fly.hits[b.hit++], hard = Math.min(1, h.hard / 600);
      ctx.sound(h.kind === 'rim' ? 'clack' : 'place'); b.spin = -b.spin * 0.6;
      if (hard > 0.35) { S.shake = Math.max(S.shake, hard * 0.6); buzz(10); }
      spark(b.x, b.y, 4, ['#ffd27a', '#ffffff'], 0.4);
    }
    if (b.fly.made && !b.scored && b.fly.madeAt / 120 <= t) {
      b.scored = true;
      const hot = S.streak >= 3, pts = ((b.fly.swish ? 3 : 2) + (hot ? 1 : 0)) * (b.clutch ? 2 : 1);
      S.streak++; S.shown += pts; S.net = b.fly.swish ? 1.4 : 1; S.netAt = now; S.flash = b.fly.swish ? 1 : 0.5;
      ctx.sound(b.fly.swish ? 'end' : 'capture'); buzz(b.fly.swish ? [20, 30, 40] : 25);
      spark(HX, b.hy + 14, b.fly.swish ? 26 : 12, b.fly.swish ? ['#c8ff3d', '#ffffff', '#22d4ff'] : ['#ffd27a', '#ff8a3d']);
      pop(b.fly.swish ? `SWISH +${pts}` : `+${pts}`, HX - 40, b.hy - 40, b.fly.swish ? '#c8ff3d' : '#ffd27a', b.fly.swish);
      if (S.streak === 3) { ctx.bigPop('ON FIRE!'); ctx.sound('callout'); }
      bump('#hpMe');
    }
    b.dead = i >= b.fly.path.length - 1;
    if (b.dead && !b.fly.made) { S.streak = 0; if (live(g)) pop(b.fly.touched ? 'Rim out' : b.short ? 'Too short' : 'Too long', Math.max(60, Math.min(W - 90, b.x)), Math.min(FLOOR - 30, Math.max(120, b.y - 30)), '#ff8da1'); }
    // a short tail behind the ball, a burning one when you are on fire
    b.tail.push({ x: b.x, y: b.y }); if (b.tail.length > 9) b.tail.shift();
    b.tail.forEach((tp, n) => { x.fillStyle = b.fire ? `rgba(255,${120 + n * 12},30,${n / 22})` : `rgba(255,255,255,${n / 60})`; x.beginPath(); x.arc(tp.x, tp.y, BALL_R * (0.35 + n / 14), 0, 7); x.fill(); });
    // its shadow on the boards: smaller and fainter the higher it is
    const high = Math.max(0, Math.min(1, (FLOOR - b.y) / 420));
    x.fillStyle = `rgba(0,0,0,${0.28 * (1 - high * 0.7)})`; x.beginPath(); x.ellipse(b.x, FLOOR + 24, BALL_R * (1.1 - high * 0.5), 4.5 * (1 - high * 0.5), 0, 0, 7); x.fill();
    drawBall(x, b.x, b.y, b.ang);
  }
  S.balls = S.balls.filter((b) => !b.dead);
  hoopFront(x, hy, now, fire);

  // the ball in your hand, and the aim while you pull
  const ready = live(g) && ms >= 0 && ms < ROUND_MS;
  if (ready) {
    const from = spot(st.seed, S.thrown), grow = Math.min(1, (now - S.newAt) / 180), can = ms - S.lastShot >= MIN_GAP_MS;
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; x.setLineDash([5, 5]);
    x.beginPath(); x.ellipse(from.x, FLOOR + 24, 22, 6, 0, 0, 7); x.stroke(); x.setLineDash([]);
    const d = S.drag;
    let bx = from.x, by = from.y;
    if (d && d.v) {
      const sp = Math.hypot(d.v.vx, d.v.vy), pw = Math.min(1, sp / MAX_SPEED);
      bx -= d.v.vx / PULL * 0.22; by -= d.v.vy / PULL * 0.22; // the ball comes back with your finger a little
      // where it is heading: the first stretch of the flight, as dots
      for (let n = 1; n <= 9; n++) {
        const t = n * 0.05, px = from.x + d.v.vx * t, py = from.y + d.v.vy * t + 0.5 * GRAVITY * t * t;
        x.fillStyle = `rgba(255,255,255,${0.95 - n * 0.085})`; x.beginPath(); x.arc(px, py, 5.2 - n * 0.36, 0, 7); x.fill();
      }
      // the pull itself: a band from the spot to the ball, warmer the harder you pull
      x.strokeStyle = `hsl(${120 - pw * 120},95%,60%)`; x.lineWidth = 5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(from.x, from.y); x.lineTo(bx, by); x.stroke();
    }
    drawBall(x, bx, by, 0, BALL_R * (0.5 + grow * 0.5), can ? 1 : 0.55);
    if (fire) { x.fillStyle = 'rgba(255,140,30,.28)'; x.beginPath(); x.arc(bx, by, BALL_R * 1.7 + Math.sin(now / 90) * 2, 0, 7); x.fill(); }
  }

  // sparks and score pops
  for (const p of S.bits) { p.age += dt; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; x.globalAlpha = Math.max(0, 1 - p.age / p.life); x.fillStyle = p.col; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  S.bits = S.bits.filter((p) => p.age < p.life);
  for (const p of S.pops) {
    const a = (now - p.t0) / 1000, size = (p.big ? 34 : 24) * (a < 0.12 ? 0.6 + a * 3.4 : 1);
    x.globalAlpha = Math.max(0, 1 - Math.max(0, a - 0.7) / 0.5);
    x.font = `900 ${size}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = 'rgba(8,10,30,.9)'; x.lineJoin = 'round';
    x.strokeText(p.text, p.x, p.y - a * 46); x.fillStyle = p.col; x.fillText(p.text, p.x, p.y - a * 46);
  }
  x.globalAlpha = 1; x.textAlign = 'left';
  S.pops = S.pops.filter((p) => now - p.t0 < 1200);

  hud(g, ms, left, clutch, fire, now);
  S.raf = requestAnimationFrame(loop);
}

const bump = (sel) => { const el = $(sel); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
function hud(g, ms, left, clutch, fire, now) {
  const st = g.state;
  // the other player's score, a beat after they let go
  while (S.themQ.length && S.themQ[0].at <= now) { const q = S.themQ.shift(); if (q.v > S.them) { bump('#hpThem'); if (q.kind === 'swish' && live(g)) ctx.sound('rival'); } S.them = q.v; }
  const set = (sel, v) => { const el = $(sel); if (el.textContent !== String(v)) el.textContent = v; };
  set('#hpMe', S.shown); set('#hpThem', S.them);
  const secs = Math.ceil(left / 1000);
  set('#hpTime', ms < 0 ? Math.round(ROUND_MS / 1000) : secs);
  $('#hpRing').style.strokeDashoffset = String(100 - (left / ROUND_MS) * 100);
  $('#hpClock').classList.toggle('low', clutch);
  $('#hpFire').classList.toggle('hidden', !fire);
  if (fire) set('#hpFire', `🔥 ON FIRE ×${S.streak}`);
  $('#hpClutch').classList.toggle('hidden', !clutch);
  // 3, 2, 1, GO, and TIME at the end
  const c = ms < 0 ? String(Math.ceil(-ms / 1000)) : ms < 700 ? 'GO!' : left <= 0 && !g.ended ? 'TIME!' : '';
  const el = $('#hpCount');
  if (c !== S.count) {
    S.count = c; el.textContent = c; el.classList.toggle('hidden', !c);
    if (c) { el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); if (!g.ended && !g.replay) ctx.sound(c === 'GO!' ? 'go' : c === 'TIME!' ? 'end' : 'count'); }
  }
  if (clutch && !S.said.clutch) { S.said.clutch = true; ctx.bigPop('CLUTCH TIME ×2'); ctx.sound('alert'); }
  if (clutch && secs <= 5 && S.said.tick !== secs) { S.said.tick = secs; ctx.sound('tick'); }
  $('#hpHint').classList.toggle('hidden', !(live(g) && ms >= 0 && S.thrown < 2 && !S.drag));
  // the buzzer: once my last ball has landed, tell the server I am done
  if (left <= 0 && ms > ROUND_MS + 400 && !S.balls.length && !S.doneSent && live(g)) { S.doneSent = true; ctx.send({ type: 'move', matchId: g.id, move: { action: 'done' } }); }
}

// ---------- your finger ----------
const world = (e) => { const r = $('#hoopsStage').getBoundingClientRect(), v = S.view || { k: 1, ox: 0, oy: 0 }; return { x: (e.clientX - r.left - v.ox) / v.k, y: (e.clientY - r.top - v.oy) / v.k }; };
function pullOf(e) {
  const p = world(e), d = S.drag;
  let vx = (d.x - p.x) * PULL, vy = (d.y - p.y) * PULL;
  const sp = Math.hypot(vx, vy);
  if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; }
  return sp < 130 ? null : { vx, vy };
}
function down(e) {
  const g = game(), ms = performance.now() - S.zero;
  if (!g || g.game !== 'hoops' || !live(g) || ms < 0 || ms >= ROUND_MS) return;
  S.drag = { ...world(e), v: null };
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
}
function move(e) { if (S.drag) S.drag.v = pullOf(e); }
function up(e) {
  const g = game();
  if (!S.drag) return;
  const shot = pullOf(e);
  S.drag = null;
  if (!shot || !g || g.game !== 'hoops' || !live(g)) return;
  const ms = Math.round(performance.now() - S.zero);
  if (ms < 0 || ms >= ROUND_MS) return;
  if (ms - S.lastShot < MIN_GAP_MS) return; // (the next ball is still coming up)
  if (shot.vy > -120) { ctx.toast('Pull down and back, so the ball flies up towards the hoop'); return; }
  S.lastShot = ms;
  const from = spot(g.state.seed, S.thrown), hy = hoopY(ms), fly = simulate({ ...from, ...shot, hy });
  const end = fly.path.at(-1);
  S.balls.push({ fly, t0: performance.now(), hy, x: from.x, y: from.y, ang: 0, spin: fly.spin, hit: 0, tail: [], fire: S.streak >= 3, clutch: ms >= ROUND_MS - CLUTCH_MS, short: end.x < RIM_FRONT });
  S.thrown++; S.newAt = performance.now();
  ctx.sound('launch'); buzz(8);
  ctx.send({ type: 'move', matchId: g.id, move: { action: 'shot', vx: shot.vx, vy: shot.vy, t: ms } });
}

export function hoopsFeed(g) {
  const o = opp(g), st = g.state, line = (s, name) => `<div class="line">${ctx.esc(name)}: <b>${st.scores[s]}</b> points · ${st.made[s]} of ${st.shots[s]} in · ${st.swishes?.[s] ?? 0} swishes · best run ${st.best?.[s] ?? 0}</div>`;
  return `<h4>Score</h4>${line(g.you, 'You')}${line(o, ctx.nameOf(g, o))}
    <h4 style="margin-top:10px">How it works</h4><p class="empty">Pull the ball back and let go: the dots show where it starts out. Swish (touches nothing) 3, any other basket 2. Three in a row = on fire, +1 a basket. The last 10 seconds count double. The hoop starts moving after 15 seconds.</p>`;
}

export function initHoops(c) {
  ctx = c;
  const st = $('#hoopsStage');
  st.addEventListener('pointerdown', down);
  st.addEventListener('pointermove', move);
  st.addEventListener('pointerup', up);
  st.addEventListener('pointercancel', () => { S.drag = null; });
}
