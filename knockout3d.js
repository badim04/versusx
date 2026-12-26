// 3D Knockout: two teams of round little bears in puffy jackets on a slab of ice in a cold sea. Drag from a bear
// to aim it; when both players are in, everyone launches at once. The crash is replayed with the same physics the
// server used (/versusx/games/knockout/physics.js). The outer ring of ice really does break off afterwards.
import { THREE, createStage, canvasTexture } from '/versusx/three-kit.js';
import { R, RADII, simulate } from '/versusx/games/knockout/physics.js';
import { makeParts, makeWater, makeShake, pointer, gradient, floatText, clamp, damp, lerp, outCubic } from '/versusx/arcade-fx.js';

const K = 0.1, ICE = 0.9, MAXPULL = 5.2; // metres per unit, height of the ice above the water, longest arrow
export const TEAM = { me: '#ff5a3c', them: '#2f8dff' };

export function bear(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const fur = new THREE.MeshStandardMaterial({ color: '#fdf8f0', roughness: 0.85 }), coat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#23202a', roughness: 0.25 }), pink = new THREE.MeshStandardMaterial({ color: '#f2b8a8', roughness: 0.8 });
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; to.add(m); return m; };
  const ball = new THREE.SphereGeometry(1, 24, 18), puff = new THREE.TorusGeometry(0.62, 0.2, 12, 28);
  // a jacket of three padded rolls
  for (const [y, s] of [[0.24, 1.02], [0.5, 1.06], [0.76, 0.9]]) { const m = add(puff, coat, 0, y, 0, s, s, 1.1); m.rotation.x = Math.PI / 2; }
  add(ball, coat, 0, 0.5, 0, 0.66, 0.46, 0.66);
  const collar = add(new THREE.TorusGeometry(0.4, 0.13, 10, 24), fur, 0, 0.97, 0); collar.rotation.x = Math.PI / 2;
  const head = new THREE.Group(); head.position.y = 1.3; body.add(head);
  add(ball, fur, 0, 0, 0, 0.52, 0.47, 0.5, head);
  for (const s of [-1, 1]) {
    add(ball, fur, s * 0.36, 0.36, -0.02, 0.17, 0.17, 0.11, head); add(ball, pink, s * 0.36, 0.36, 0.06, 0.1, 0.1, 0.07, head);
    add(ball, dark, s * 0.19, 0.08, 0.44, 0.06, 0.075, 0.05, head); add(ball, pink, s * 0.33, -0.08, 0.36, 0.09, 0.055, 0.05, head);
    add(ball, coat, s * 0.74, 0.56, 0.12, 0.2, 0.28, 0.22); add(ball, fur, s * 0.8, 0.34, 0.2, 0.13, 0.13, 0.13); // sleeves and paws
    add(ball, fur, s * 0.32, 0.1, 0.42, 0.22, 0.13, 0.3); // feet
  }
  add(ball, fur, 0, -0.09, 0.42, 0.23, 0.17, 0.2, head); add(ball, dark, 0, -0.02, 0.6, 0.085, 0.065, 0.06, head);
  g.userData = { body, head };
  return g;
}

export async function createKnockout3d(host, { onAim, sound }) {
  const st = await createStage(host, { fov: 32 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = gradient(['#5aa7dd', '#a9d8f2', '#e9f7ff']);
  scene.fog = new THREE.Fog('#bfe3f5', 32, 70);
  scene.add(new THREE.HemisphereLight('#f2fbff', '#3f7fae', 1.15));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.3); sun.position.set(-9, 16, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 2, far: 45 }); scene.add(sun);
  const water = makeWater(scene, { size: 130, seg: 110, light: '#2fa3c9', deep: '#0f5b8f', amp: 0.16, freq: 0.7 });
  const parts = makeParts(scene, { max: 500 }), shake = makeShake();
  // far icebergs, so the sea has a horizon
  const berg = new THREE.MeshStandardMaterial({ color: '#eaf8ff', roughness: 0.6, flatShading: true });
  for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.08 + 0.84 * (i / 8)), d = 30 + ((i * 7) % 11), m = new THREE.Mesh(new THREE.ConeGeometry(2 + (i % 3), 2.5 + ((i * 5) % 4), 6, 2), berg); m.position.set(Math.cos(a) * d, 0.4, Math.sin(a) * d); m.rotation.y = i; scene.add(m); }

  // ---------- the ice: a middle disc and rings that break off ----------
  const snow = canvasTexture(1024, 1024, (x, w, h) => {
    x.fillStyle = '#eef9ff'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(140,200,230,.10)'; const r = 3 + Math.random() * 24; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, r, r * 0.6, Math.random() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(110,180,220,.28)'; x.lineWidth = 2;
    for (let i = 0; i < 46; i++) { x.beginPath(); const a = Math.random() * 6.3; x.arc(Math.random() * w, Math.random() * h, 60 + Math.random() * 260, a, a + 0.5); x.stroke(); } // skate marks
  });
  snow.wrapS = snow.wrapT = THREE.RepeatWrapping; snow.repeat.set(1 / 20, 1 / 20); snow.offset.set(0.5, 0.5);
  const top = new THREE.MeshPhysicalMaterial({ map: snow, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 }), side = new THREE.MeshStandardMaterial({ color: '#8fd3ee', roughness: 0.3 });
  const slab = (r0, r1, a0, a1) => { // a piece of ring (or the whole disc) with thickness
    const s = new THREE.Shape(), full = a1 - a0 > 6.2;
    if (full) { s.absarc(0, 0, r1, 0, Math.PI * 2, false); if (r0) { const hole = new THREE.Path(); hole.absarc(0, 0, r0, 0, Math.PI * 2, true); s.holes.push(hole); } } else { s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: full && !r0 ? 0 : 0.0, bevelSegments: 1, curveSegments: full ? 72 : 8 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, ICE - 1.15, 0);
    const m = new THREE.Mesh(geo, [top, side]); m.receiveShadow = true; m.castShadow = true; return m;
  };
  const disc = slab(0, RADII.at(-1) * K, 0, 7); scene.add(disc);
  const rings = RADII.slice(0, -1).map((r, i) => { const m = slab(RADII[i + 1] * K, r * K, 0, 7); scene.add(m); return { m, r0: RADII[i + 1] * K, r1: r * K, on: true }; });
  let chunks = [];
  function breakRing(i) {
    const ring = rings[i]; if (!ring?.on) return;
    ring.on = false; ring.m.visible = false;
    const n = 13; let a = Math.random();
    for (let k = 0; k < n; k++) {
      const w = ((Math.PI * 2) / n) * (0.75 + Math.random() * 0.4), end = k === n - 1 ? Math.max(a + 0.1, chunks0 + Math.PI * 2) : a + w;
      if (k === 0) chunks0 = a;
      const mid = (a + end) / 2, holder = new THREE.Group(), m = slab(ring.r0 + 0.03, ring.r1, a + 0.015, end - 0.015), rm = (ring.r0 + ring.r1) / 2, cx = Math.cos(mid) * rm, cz = -Math.sin(mid) * rm;
      m.position.set(-cx, 0, -cz); holder.position.set(cx, 0, cz); holder.add(m); scene.add(holder);
      chunks.push({ g: holder, x: cx, z: cz, a: mid, t: -Math.random() * 0.25, rx: (Math.random() - 0.3) * 0.5, rz: (Math.random() - 0.5) * 0.5, v: 0.8 + Math.random() * 0.9 });
      a = end; if (a >= chunks0 + Math.PI * 2 - 0.05) break;
    }
    for (let k = 0; k < 46; k++) { const b = Math.random() * 6.283; parts.emit({ x: Math.cos(b) * ring.r0, y: ICE, z: Math.sin(b) * ring.r0, vx: Math.cos(b) * 2, vy: 2 + Math.random() * 3, vz: Math.sin(b) * 2, g: -9, size: 0.3, life: 0.8, color: '#ffffff' }); }
    shake.add(0.7); sound('crack');
  }
  let chunks0 = 0;
  // the crack that shows which ring goes next
  const crackTex = canvasTexture(1024, 32, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#ffffff'; x.lineWidth = 5; x.beginPath(); for (let i = 0; i <= 64; i++) x.lineTo((i / 64) * w, h / 2 + (i % 64 ? (Math.random() - 0.5) * 18 : 0)); x.stroke(); });
  crackTex.wrapS = THREE.RepeatWrapping; crackTex.repeat.x = 3;
  let crack = null;
  function setCrack(r) {
    if (crack) { scene.remove(crack); crack.geometry.dispose(); crack = null; }
    if (!r) return;
    const geo = new THREE.RingGeometry(r - 0.2, r + 0.2, 90, 1), uv = geo.attributes.uv, p = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) { const n = 91; uv.setXY(i, (i % n) / 90, Math.hypot(p.getX(i), p.getY(i)) > r ? 1 : 0); }
    crack = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: crackTex, color: '#ff3c1a', transparent: true, depthWrite: false }));
    crack.rotation.x = -Math.PI / 2; crack.position.y = ICE + 0.012; scene.add(crack);
  }

  // ---------- bears ----------
  const bears = new Map();
  let you = 'w', flip = 1, pucks = [], T = 0, aiming = false, shots = {}, drag = null, play = null, mode = 'aim', camK = 1, focus = { x: 0, z: 0 };
  const w3 = (p) => ({ x: p.x * K * flip, z: p.y * K * flip }); // table units to the scene, always from your side
  function make(p) {
    const g = bear(p.side === you ? TEAM.me : TEAM.them); g.scale.setScalar(R * K * 1.17); scene.add(g);
    const w = w3(p), b = { g, id: p.id, side: p.side, x: w.x, z: w.z, y: ICE, face: p.side === you ? Math.PI : 0, spin: 0, lean: 0, leanA: 0, squash: 0, hop: Math.random() * 6, state: 'on', t: 0, arrow: arrow(p.side === you) };
    b.want = b.face; bears.set(p.id, b); return b;
  }
  function arrow(mine) {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: mine ? '#ffdf4d' : '#8fd0ff', transparent: true, opacity: 0.95 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 1), mat), tip = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.75, 3), mat); tip.rotation.x = Math.PI / 2; tip.scale.z = 0.15;
    g.add(shaft, tip); g.userData = { shaft, tip, mat }; g.visible = false; scene.add(g); return g;
  }
  function setArrow(b, v) {
    const L = v ? Math.hypot(v[0], v[1]) : 0;
    b.arrow.visible = L > 0.04; if (!b.arrow.visible) return;
    const len = L * MAXPULL, { shaft, tip } = b.arrow.userData, a = Math.atan2(v[0] * flip, v[1] * flip);
    b.arrow.position.set(b.x, ICE + 0.12, b.z); b.arrow.rotation.y = a;
    shaft.position.z = 0.7 + len / 2; shaft.scale.z = len; tip.position.z = 0.7 + len + 0.3; b.want = a;
  }
  // the bear you're about to move gets a ring under it
  const hint = new THREE.InstancedMesh(new THREE.RingGeometry(0.98, 1.16, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffdf4d', transparent: true, opacity: 0.9, depthWrite: false }), 4);
  hint.count = 0; hint.frustumCulled = false; scene.add(hint);

  // ---------- aiming ----------
  const at = pointer(st, new THREE.Vector3(0, 1, 0), -(ICE + 0.35)), cv = st.el;
  cv.addEventListener('pointerdown', (e) => {
    if (!aiming || play) return;
    const p = at(e); if (!p) return;
    const mine = [...bears.values()].filter((b) => b.side === you && b.state === 'on').map((b) => ({ b, d: Math.hypot(b.x - p.x, b.z - p.z) })).sort((a, b) => a.d - b.d)[0];
    if (!mine || mine.d > 2.1) return;
    drag = { id: e.pointerId, b: mine.b, px: p.x, pz: p.z }; cv.setPointerCapture?.(e.pointerId); mine.b.squash = 0.25; sound('pick');
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const p = at(e); if (!p) return;
    let dx = (p.x - drag.px) / MAXPULL, dz = (p.z - drag.pz) / MAXPULL; const d = Math.hypot(dx, dz);
    if (d > 1) { dx /= d; dz /= d; }
    shots[drag.b.id] = d < 0.05 ? [0, 0] : [dx * flip, dz * flip];
    setArrow(drag.b, shots[drag.b.id]);
  });
  const up = (e) => { if (drag?.id !== e.pointerId) return; drag = null; onAim({ ...shots }); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // ---------- the launch ----------
  function launch(last, after, done, { slow = false } = {}) {
    // everyone back to where they stood (if you joined late they jump there), arrows for all to see
    sync(last.before, true); setRadius(last.round);
    const frames = [], hits = [];
    const r = simulate(last.before, last.shots, last.rad, last.next, { onFrame: (ps, t) => frames.push({ t, ps: ps.map((p) => ({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy, out: p.out })) }), onHit: (h) => hits.push(h) });
    for (const b of bears.values()) setArrow(b, last.shots[b.id]);
    mode = 'play';
    play = { last, after, done, frames, hits, falls: r.falls, i: 0, h: 0, t: slow ? -0.4 : -0.85, end: r.time, cracked: false, slow, rate: 1,
      // slow motion lingers on the moments that decided it: bears going over the edge, or else the hardest hit
      key: r.falls.some((f) => !f.crack) ? r.falls.filter((f) => !f.crack).map((f) => f.t) : hits.length ? [hits.reduce((a, b) => (b.power > a.power ? b : a)).t] : [] };
    sound('ready');
  }
  function sync(list, hard) {
    const seen = new Set(list.map((p) => p.id));
    for (const [id, b] of bears) if (!seen.has(id) && (hard || b.state === 'gone')) { scene.remove(b.g, b.arrow); bears.delete(id); }
    for (const p of list) {
      const b = bears.get(p.id) || make(p), w = w3(p);
      if (hard) Object.assign(b, { state: 'on', y: ICE, t: 0, cheer: false }); b.x = w.x; b.z = w.z; b.arrow.visible = false; b.g.visible = true;
    }
  }
  function setRadius(round) { rings.forEach((r, i) => { const on = i >= round - 1; if (on !== r.on) { r.on = on; r.m.visible = on; } }); setCrack(round < RADII.length ? RADII[round] * K : 0); }
  function splash(x, z, big = 1) {
    for (let k = 0; k < 34 * big; k++) { const a = Math.random() * 6.283, s = 0.6 + Math.random() * 2; parts.emit({ x, y: 0.1, z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 5 * big, vz: Math.sin(a) * s, g: -14, drag: 0.4, size: 0.34, life: 0.9, color: Math.random() < 0.6 ? '#ffffff' : '#c9efff' }); }
    for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; parts.emit({ x, y: 0.15, z, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, drag: 2, size: 0.5, grow: 0.8, life: 1, color: '#ffffff', alpha: 0.7 }); }
    sound('splash');
  }
  const drop = (b, vx, vz) => Object.assign(b, { state: 'fall', t: 0, vx, vz, vy: 1.4 });

  let cam = { d: 28 }, topA = 1.0;
  st.onFit = (w, h) => { const vf = Math.tan((camera.fov * Math.PI) / 360), a = w / h, r = RADII[0] * K + 0.7; topA = a < 0.8 ? 1.14 : 0.86; cam.d = Math.max(r / (vf * a), (r * Math.sin(topA) + 1.6) / vf) * (a < 0.8 ? 1.0 : 1.06) + 1.5; scene.fog.near = cam.d + 13; scene.fog.far = cam.d + 58; };
  st.fit();
  st.frame((real) => {
    if (play?.slow) play.rate = damp(play.rate, play.key.some((t) => play.t > t - 0.3 && play.t < t + 0.55) ? 0.2 : 0.62, 7, real);
    const dt = play?.slow ? real * play.rate : real;
    T += dt; water.tick(T);
    let slow = 1;
    if (play) {
      const p = play; p.t += dt;
      if (p.t >= 0 && !p.gone) { p.gone = true; for (const b of bears.values()) { const v = p.last.shots[b.id]; b.arrow.visible = false; if (v && Math.hypot(...v) > 0.05) { b.squash = -0.3; for (let k = 0; k < 8; k++) parts.emit({ x: b.x, y: ICE + 0.1, z: b.z, vx: -v[0] * flip * 4 + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2, vz: -v[1] * flip * 4 + (Math.random() - 0.5) * 2, g: -7, size: 0.26, life: 0.6, color: '#ffffff' }); } } sound('launch'); }
      while (p.h < p.hits.length && p.hits[p.h].t <= p.t) {
        const h = p.hits[p.h++], w = w3(h);
        for (const id of [h.a, h.b]) { const b = bears.get(id); if (b) { b.squash = 0.12 + h.power * 0.4; b.spin += (Math.random() - 0.5) * 18 * h.power; } }
        if (h.power > 0.08) { shake.add(h.power * 0.45); sound('bump', h.power); parts.burst({ x: w.x, y: ICE + 0.6, z: w.z }, '#ffffff', 4 + Math.round(h.power * 16), { speed: 3 + h.power * 4, size: 0.24, up: 1.5, life: 0.5 }); if (h.power > 0.42 && p.t - (p.said ?? -1) > 0.32) { p.said = p.t; floatText(host, camera, { x: w.x, y: ICE + 1.6, z: w.z }, ['BONK!', 'THUMP!', 'WHAM!'][Math.floor(Math.random() * 3)], 'hit'); } }
      }
      if (p.t >= 0) {
        while (p.i < p.frames.length - 1 && p.frames[p.i + 1].t <= p.t) p.i++;
        const a = p.frames[p.i], c = p.frames[Math.min(p.i + 1, p.frames.length - 1)], u = c.t > a.t ? clamp((p.t - a.t) / (c.t - a.t), 0, 1) : 1;
        a.ps.forEach((q, k) => {
          const b = bears.get(q.id), z = c.ps[k]; if (!b || b.state !== 'on') return;
          if (q.out != null) { drop(b, q.vx * K * flip, q.vy * K * flip); return; }
          const w = w3({ x: lerp(q.x, z.x, u), y: lerp(q.y, z.y, u) }), sp = Math.hypot(q.vx, q.vy);
          b.x = w.x; b.z = w.z; b.lean = clamp(sp / 260, 0, 0.42); b.leanA = Math.atan2(q.vx * flip, q.vy * flip);
          if (sp > 55 && Math.random() < dt * 40) parts.emit({ x: b.x, y: ICE + 0.06, z: b.z, vy: 0.8, size: 0.3, grow: 0.3, life: 0.45, color: '#ffffff', alpha: 0.8 });
        });
      }
      if (p.t > p.end + 0.35 && !p.cracked) {
        p.cracked = true;
        if (p.last.next < p.last.rad) { breakRing(p.last.round - 1); setCrack(0); }
        for (const f of p.falls) if (f.crack) { const b = bears.get(f.id); if (b?.state === 'on') drop(b, b.x * 0.12, b.z * 0.12); }
      }
      if (p.t > p.end + (p.falls.some((f) => f.crack) ? 1.9 : 1.2)) { const { done, after } = p; play = null; mode = 'aim'; sync(after); if (!aiming) shots = {}; done(); }
    }
    let n = 0; const M = new THREE.Matrix4();
    for (const b of bears.values()) {
      const u = b.g.userData;
      if (b.state === 'fall') {
        b.t += dt; b.vy -= 15 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.g.rotation.x += dt * 5; b.g.rotation.z += dt * 2.5;
        if (b.y < -0.2) { splash(b.x, b.z); b.state = 'swim'; b.t = 0; b.g.rotation.set(0, b.face, 0); }
      } else if (b.state === 'swim') { // bobs up, looks sorry for itself, then goes under
        b.t += dt; b.x += b.x * 0.05 * dt; b.y = b.t < 1.7 ? -0.85 + Math.sin(Math.min(1, b.t * 2) * Math.PI * 0.5) * 0.35 + Math.sin(T * 3) * 0.08 : -0.5 - (b.t - 1.7) * 1.6;
        u.head.rotation.y = Math.sin(b.t * 7) * 0.4;
        if (b.t > 3) { b.state = 'gone'; b.g.visible = false; }
      } else {
        b.squash = damp(b.squash, 0, 9, dt); b.spin = damp(b.spin, 0, 2.2, dt); b.want += b.spin * dt; if (!play || play.t < 0) b.lean = damp(b.lean, 0, 8, dt);
        let d = (b.want - b.face) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; b.face += d * (1 - Math.exp(-10 * dt));
        const breathe = Math.sin(T * 2.6 + b.hop) * 0.018;
        u.body.scale.set(1 + b.squash * 0.7, 1 - b.squash + breathe, 1 + b.squash * 0.7);
        u.head.rotation.set(Math.sin(T * 0.9 + b.hop) * 0.05, Math.sin(T * 0.7 + b.hop * 2) * 0.22, 0);
        u.body.rotation.set(Math.cos(b.leanA - b.face) * b.lean, 0, -Math.sin(b.leanA - b.face) * b.lean); b.g.rotation.set(0, b.face, 0);
        if (aiming && !play && b.side === you && pucks.some((p) => p.id === b.id)) { const s = shots[b.id], idle = !s || Math.hypot(...s) < 0.05; if (idle && n < 4) hint.setMatrixAt(n++, M.makeScale(1 + Math.sin(T * 5) * 0.05, 1, 1 + Math.sin(T * 5) * 0.05).setPosition(b.x, ICE + 0.03, b.z)); }
      }
      b.g.position.set(b.x, b.y + (b.cheer && b.state === 'on' ? Math.abs(Math.sin(T * 7 + b.hop)) * 0.55 : 0), b.z); // the winners jump for joy
    }
    hint.count = n; hint.instanceMatrix.needsUpdate = true;
    for (const c of chunks) { c.t += dt; if (c.t < 0) continue; const out = 0.5 * c.t * c.v; c.g.position.set(c.x + Math.cos(c.a) * out, -c.t * c.t * 0.28, c.z - Math.sin(c.a) * out); c.g.rotation.set(c.rx * outCubic(Math.min(1, c.t)), 0, c.rz * outCubic(Math.min(1, c.t))); if (c.t > 3) { scene.remove(c.g); c.dead = true; } }
    chunks = chunks.filter((c) => !c.dead);
    if (crack) crack.material.opacity = 0.72 + 0.28 * Math.sin(T * 4);
    // the camera leans in during the launch and follows the action a little
    camK = damp(camK, mode === 'play' ? 0 : 1, 3, dt);
    const on = [...bears.values()].filter((b) => b.state === 'on'), fx = on.length ? on.reduce((a, b) => a + b.x, 0) / on.length : 0, fz = on.length ? on.reduce((a, b) => a + b.z, 0) / on.length : 0;
    focus.x = damp(focus.x, mode === 'play' ? fx * 0.35 : 0, 2.5, dt); focus.z = damp(focus.z, mode === 'play' ? fz * 0.35 : 0, 2.5, dt);
    const d = cam.d * lerp(0.86, 1, camK) * slow, a = topA - (1 - camK) * 0.16;
    camera.position.set(focus.x + Math.sin(T * 0.25) * 0.25, Math.sin(a) * d, Math.cos(a) * d + focus.z); shake.apply(camera, dt, 0.7); camera.lookAt(focus.x, 0.5, focus.z + 0.2);
    parts.update(dt, st);
  });
  return {
    busy: () => !!play, skip() { if (play) play.t = Math.max(play.t, play.end + 2); },
    set(v) {
      if (v.you !== you) { you = v.you; flip = you === 'w' ? 1 : -1; for (const b of bears.values()) { scene.remove(b.g, b.arrow); } bears.clear(); }
      pucks = v.pucks; if (!play) { sync(pucks); setRadius(v.round); if (v.shots) for (const b of bears.values()) setArrow(b, v.shots[b.id]); }
    },
    reset() { play = null; mode = 'aim'; shots = {}; drag = null; for (const b of bears.values()) scene.remove(b.g, b.arrow); bears.clear(); for (const c of chunks) scene.remove(c.g); chunks = []; rings.forEach((r) => { r.on = true; r.m.visible = true; }); },
    aiming(v) { if (v && !aiming) shots = {}; aiming = v; if (!v) drag = null; }, shots: () => shots,
    launch,
    cheer(side) { for (const b of bears.values()) if (b.side === side && b.state === 'on') b.cheer = true; },
    debug: () => [...bears.values()].map((b) => { const p = new THREE.Vector3(b.x, ICE + 0.35, b.z).project(camera), r = cv.getBoundingClientRect(); return { id: b.id, side: b.side, x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height }; }),
  };
}
