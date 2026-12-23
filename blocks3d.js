// 3D Block Duel: glossy blocks on a dark tray. You pick a piece up with a finger (it lifts clear of your
// thumb), it snaps to the squares it will take, full lines light up before you let go, and then they burst
// outwards from where you dropped. Rules live in /games/blocks/logic.js; arcade.js runs the game around it.
import { THREE, createStage, canvasTexture, coarse } from '/versusx/three-kit.js';
import { N, SHAPES, canPlace, linesAfter } from '/versusx/games/blocks/logic.js';
import { roundedBox, makeParts, makeShake, floatText, pointer, gradient, clamp, damp, outCubic } from '/versusx/arcade-fx.js';

import { COLORS } from '/versusx/arcade-colors.js';
export { COLORS };
const X = (c) => c - (N - 1) / 2, Y = (r) => (N - 1) / 2 - r;
const TRAY_Y = -6.25, SLOT_X = [-2.95, 0, 2.95], SMALL = 0.52;

export async function createBlocks3d(host, { onDrop, onPick, sound }) {
  const st = await createStage(host, { fov: 26 });
  if (!st) return null;
  const { scene, camera, renderer } = st;
  scene.background = gradient(['#2b1d63', '#1b2a6e', '#0d1438']);
  scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a2a80', 1.1));
  const sun = new THREE.DirectionalLight('#fff6e6', 1.9);
  sun.position.set(-4, 7, 12); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.0006;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -10, near: 1, far: 30 });
  scene.add(sun);

  // the board: a rounded slab with 64 sunken squares
  const slab = new THREE.Mesh(roundedBox(N + 0.5, N + 0.5, 0.7, 0.3, 6), new THREE.MeshStandardMaterial({ color: '#141b45', roughness: 0.4 }));
  slab.position.z = -0.62; slab.receiveShadow = true; scene.add(slab);
  const wellGeo = roundedBox(0.92, 0.92, 0.16, 0.07, 3), wells = new THREE.InstancedMesh(wellGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), N * N);
  wells.receiveShadow = true; scene.add(wells);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), C2 = new THREE.Color();
  for (let i = 0; i < N * N; i++) { M.setPosition(X(i % N), Y(Math.floor(i / N)), -0.3); wells.setMatrixAt(i, M); wells.setColorAt(i, C.set('#25306b')); }

  // the blocks: a pillow-shaped cube with a lighter rim, one draw call for the whole board
  const face = canvasTexture(128, 128, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,30,.2)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,40,.10)'; x.beginPath(); x.roundRect(30, 30, 68, 68, 16); x.fill();
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.roundRect(34, 36, 60, 58, 14); x.fill();
  });
  const cubeGeo = roundedBox(0.95, 0.95, 0.62, 0.15, 5);
  const cubeMat = () => new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.15 });
  const MAXC = N * N * 2, cubes = new THREE.InstancedMesh(cubeGeo, cubeMat(), MAXC);
  cubes.castShadow = true; cubes.receiveShadow = true; cubes.frustumCulled = false; scene.add(cubes);
  const ghost = new THREE.InstancedMesh(roundedBox(0.92, 0.92, 0.1, 0.05, 3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 9);
  ghost.count = 0; ghost.frustumCulled = false; scene.add(ghost);
  const parts = makeParts(scene), glow = makeParts(scene, { glow: true, max: 160 }), shake = makeShake();

  // ---------- pieces in the tray ----------
  const mats = COLORS.map((c) => { const m = cubeMat(); m.color.set(c); return m; });
  const slots = SLOT_X.map((x) => { const g = new THREE.Group(); g.position.set(x, TRAY_Y, 0); scene.add(g); return { g, shape: null, x, y: TRAY_Y, z: 0, s: SMALL, tx: x, ty: TRAY_Y, tz: 0, ts: SMALL, born: 0, tilt: 0 }; });
  const shelf = new THREE.Mesh(roundedBox(N + 0.5, 3.1, 0.3, 0.14, 4), new THREE.MeshStandardMaterial({ color: '#1a2256', roughness: 0.6 }));
  shelf.position.set(0, TRAY_Y, -0.65); shelf.receiveShadow = true; scene.add(shelf);
  function fill(i, shape, now) {
    const s = slots[i];
    s.g.clear(); s.shape = shape;
    if (shape == null) return;
    const p = SHAPES[shape];
    for (const [y, x] of p.cells) { const m = new THREE.Mesh(cubeGeo, mats[p.color]); m.position.set(x - (p.w - 1) / 2, (p.h - 1) / 2 - y, 0); m.castShadow = true; s.g.add(m); }
    Object.assign(s, { x: SLOT_X[i] + 1.5, y: TRAY_Y - 1.5, z: 0, s: 0.01, tx: SLOT_X[i], ty: TRAY_Y, tz: 0, ts: SMALL, born: now + i * 0.07 });
  }

  // ---------- the board on screen ----------
  // cells[i]: { color, pop (seconds since it landed) }; flying: blocks on their way out
  let cells = Array.from({ length: N * N }, () => ({ color: 0, pop: 9 })), flying = [], T = 0, live = false, glowRows = { rows: [], cols: [] };
  const setBoard = (b) => { cells = b.map((v, i) => (cells[i].color === v ? cells[i] : { color: v, pop: v ? 0 : 9 })); };

  // ---------- picking up and dropping ----------
  const at = pointer(st, new THREE.Vector3(0, 0, 1), 0), cv = renderer.domElement;
  let drag = null;
  // where the piece would land: its top-left square, allowing for a near miss
  function snap(s) {
    const p = SHAPES[s.shape], r0 = Y(0) - (s.ty + (p.h - 1) / 2), c0 = s.tx - (p.w - 1) / 2 - X(0);
    let best = null;
    const board = cells.map((c) => c.color);
    for (let r = Math.floor(r0) - 1; r <= r0 + 2; r++) for (let c = Math.floor(c0) - 1; c <= c0 + 2; c++) {
      const d = Math.hypot(r - r0, c - c0);
      if (d < 1.05 && (!best || d < best.d) && canPlace(board, s.shape, r, c)) best = { r, c, d };
    }
    return best;
  }
  function moveTo(e) {
    const p = at(e); if (!p || !drag) return;
    const s = slots[drag.slot], sh = SHAPES[s.shape];
    s.tx = clamp(p.x, -4.6, 4.6); s.ty = p.y + (e.pointerType === 'touch' || coarse ? 1.25 + sh.h / 2 : 0.2); s.tz = 0.9; s.ts = 1;
    const was = drag.spot; drag.spot = snap(s);
    if (drag.spot && (!was || was.r !== drag.spot.r || was.c !== drag.spot.c)) {
      const a = linesAfter(cells.map((c) => c.color), s.shape, drag.spot.r, drag.spot.c);
      if (a.rows.length + a.cols.length > glowRows.rows.length + glowRows.cols.length) { try { navigator.vibrate?.(12); } catch {} }
      glowRows = a;
    } else if (!drag.spot) glowRows = { rows: [], cols: [] };
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!live || drag) return;
    const p = at(e); if (!p) return;
    if (p.y > TRAY_Y + 1.9) return;
    const i = [0, 1, 2].filter((k) => slots[k].shape != null).sort((a, b) => Math.abs(SLOT_X[a] - p.x) - Math.abs(SLOT_X[b] - p.x))[0];
    if (i == null || Math.abs(SLOT_X[i] - p.x) > 1.75) return;
    drag = { slot: i, id: e.pointerId, spot: null };
    cv.setPointerCapture?.(e.pointerId);
    onPick?.();
    moveTo(e);
  });
  cv.addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) moveTo(e); });
  const back = (i) => Object.assign(slots[i], { tx: SLOT_X[i], ty: TRAY_Y, tz: 0, ts: SMALL });
  function letGo(e, cancel) {
    if (drag?.id !== e.pointerId) return;
    const { slot, spot } = drag; drag = null; glowRows = { rows: [], cols: [] };
    if (cancel || !spot || !live || !onDrop(slot, spot.r, spot.c)) { back(slot); if (!cancel && slots[slot].ty !== TRAY_Y) sound('nope'); }
  }
  cv.addEventListener('pointerup', (e) => letGo(e));
  cv.addEventListener('pointercancel', (e) => letGo(e, true));

  // ---------- camera ----------
  let hud = 96, cam = { y: 0, d: 30 };
  st.onFit = (w, h) => {
    hud = w < 560 ? 92 : 100;
    const needW = N + 0.75, top = Y(0) + 0.8, bottom = TRAY_Y - 1.65, scale = Math.min(w / needW, (h - hud) / (top - bottom)), t = Math.tan((camera.fov * Math.PI) / 360);
    cam.d = h / (scale * 2 * t);
    cam.y = (top + bottom) / 2 + hud / 2 / scale; // room at the top for the scores
  };
  st.fit();

  st.frame((dt) => {
    T += dt;
    const sway = Math.sin(T * 0.4) * 0.25;
    camera.position.set(sway, cam.y - cam.d * 0.16, cam.d * 0.985); shake.apply(camera, dt, 0.5); camera.lookAt(0, cam.y, 0);
    // the squares under the piece you're holding, and the lines it would finish
    const spot = drag?.spot, sh = spot && SHAPES[slots[drag.slot].shape];
    ghost.count = sh ? sh.cells.length : 0;
    if (sh) { sh.cells.forEach(([y, x], k) => { M.makeTranslation(X(spot.c + x), Y(spot.r + y), -0.16); ghost.setMatrixAt(k, M); }); ghost.material.color.set(COLORS[sh.color]).lerp(C2.set('#fff'), 0.25); ghost.instanceMatrix.needsUpdate = true; }
    // the blocks
    let n = 0;
    const inLine = (i) => glowRows.rows.includes(Math.floor(i / N)) || glowRows.cols.includes(i % N), pulse = 0.5 + 0.5 * Math.sin(T * 14);
    for (let i = 0; i < N * N; i++) {
      const c = cells[i];
      c.pop += dt;
      if (!c.color) continue;
      const u = Math.min(1, c.pop / 0.26), land = c.pop < 0.26 ? 1 + 0.22 * Math.sin(u * Math.PI) * (1 - u) : 1, lit = inLine(i);
      P.set(X(i % N), Y(Math.floor(i / N)), (1 - outCubic(u)) * 0.5 + (lit ? 0.12 + pulse * 0.08 : 0)); S.setScalar(land); Q.identity();
      cubes.setMatrixAt(n, M.compose(P, Q, S)); C.set(COLORS[c.color]); if (lit) C.lerp(C2.set('#ffffff'), 0.35 + pulse * 0.3); cubes.setColorAt(n++, C);
    }
    for (const f of flying) {
      f.t += dt;
      if (f.t < f.wait) { P.set(f.x, f.y, 0); S.setScalar(1 + 0.18 * Math.min(1, f.t / Math.max(0.05, f.wait))); Q.identity(); C.set(COLORS[f.color]).lerp(C2.set('#ffffff'), 0.6); } else {
        if (!f.gone) { f.gone = true; const p = { x: f.x, y: f.y, z: 0.4 }; parts.burst(p, COLORS[f.color], 5, { speed: 4, size: 0.24, g: -10 }); if (!f.dull) glow.emit({ ...p, size: 1.7, life: 0.25, color: COLORS[f.color], alpha: 0.5 }); }
        const t = f.t - f.wait; f.px = f.x + f.vx * t; f.py = f.y + f.vy * t - 13 * t * t;
        P.set(f.px, f.py, 0.5 + f.vz * t); Q.setFromEuler(E.set(f.rx * t, f.ry * t, f.rz * t)); S.setScalar(Math.max(0.001, 1 - t / 0.75)); C.set(COLORS[f.color]);
      }
      if (n < MAXC) { cubes.setMatrixAt(n, M.compose(P, Q, S)); cubes.setColorAt(n++, C); }
    }
    flying = flying.filter((f) => f.t - f.wait < 0.75);
    cubes.count = n; cubes.instanceMatrix.needsUpdate = true; if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
    // the tray: pieces hop in, follow the finger closely, and drift home when you let go
    slots.forEach((s, i) => {
      if (s.shape == null || T < s.born) { s.g.visible = false; return; }
      s.g.visible = true;
      const held = drag?.slot === i, sp = held ? 28 : 13, px = s.x;
      s.x = damp(s.x, s.tx, sp, dt); s.y = damp(s.y, s.ty, sp, dt); s.z = damp(s.z, s.tz, 14, dt); s.s = damp(s.s, s.ts, held ? 20 : 12, dt);
      s.tilt = damp(s.tilt, clamp((s.x - px) / Math.max(dt, 0.001) * 0.02, -0.3, 0.3), 10, dt); // leans into the move
      s.g.position.set(s.x, s.y + (held ? 0 : Math.sin(T * 1.8 + i) * 0.05), s.z); s.g.rotation.set(0, s.tilt * 0.7, -s.tilt * 0.35); s.g.scale.setScalar(s.s * (live || held ? 1 : 0.94));
    });
    parts.update(dt, st); glow.update(dt, st);
  });

  return {
    live(v) { live = v; if (!v && drag) { back(drag.slot); drag = null; glowRows = { rows: [], cols: [] }; } },
    reset(board, tray) { flying = []; drag = null; cells = board.map((v) => ({ color: v, pop: 9 })); tray.forEach((s, i) => fill(i, s, T)); },
    tray(tray) { tray.forEach((s, i) => { if (slots[i].shape !== s) fill(i, s, T); }); },
    // a piece just went down (ev from logic.js), board = what's left after the lines are gone
    play(ev, board) {
      fill(ev.slot, null);
      const p = SHAPES[ev.shape], cx = ev.c + (p.w - 1) / 2, cy = ev.r + (p.h - 1) / 2, cleared = new Set();
      for (const r of ev.rows) for (let j = 0; j < N; j++) cleared.add(r * N + j);
      for (const c of ev.cols) for (let j = 0; j < N; j++) cleared.add(j * N + c);
      for (const i of cleared) { // from the drop outwards, one after another
        const r = Math.floor(i / N), c = i % N, d = Math.hypot(r - cy, c - cx);
        flying.push({ color: ev.before[i], x: X(c), y: Y(r), wait: 0.05 + d * 0.035, t: 0, vx: (c - cx) * 0.7 + (Math.random() - 0.5) * 2, vy: 3 + Math.random() * 3, vz: 3 + Math.random() * 4, rx: (Math.random() - 0.5) * 9, ry: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 9 });
      }
      setBoard(ev.jam ? ev.stuck : board);
      for (const [y, x] of p.cells) { const i = (ev.r + y) * N + ev.c + x; if (cells[i].color) cells[i] = { color: cells[i].color, pop: 0 }; }
      const lines = ev.rows.length + ev.cols.length;
      shake.add(lines ? 0.12 * lines + ev.combo * 0.03 : 0.03);
      floatText(host, camera, { x: X(cx), y: Y(cy) + 0.6 }, `+${ev.pts}`, lines ? 'big' : '');
    },
    // nothing fits: everything shudders and falls off the board
    jam(board, stuck) {
      setBoard(board);
      stuck.forEach((v, i) => { if (v) flying.push({ color: v, dull: true, x: X(i % N), y: Y(Math.floor(i / N)), wait: 0.35 + Math.random() * 0.25, t: 0, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, vz: 2 + Math.random() * 4, rx: (Math.random() - 0.5) * 8, ry: 0, rz: (Math.random() - 0.5) * 8 }); });
      shake.add(0.6);
    },
    debug: () => ({ drag, slots: slots.map((s) => [s.shape, s.x, s.y]), screen: (x, y) => { P.set(x, y, 0).project(camera); const r = cv.getBoundingClientRect(); return [r.left + (P.x * 0.5 + 0.5) * r.width, r.top + (-P.y * 0.5 + 0.5) * r.height]; } }),
    cellAt: (r, c) => ({ x: X(c), y: Y(r) }), TRAY_Y, SLOT_X,
  };
}
