// 3D Sea Battle: two squares of open sea. You fire at theirs, then the camera swings round to watch what they
// fire at yours. Ships are modelled by length (patrol boat to carrier), hits burn and smoke, sunk ships list and
// settle. Rules: /games/sea/logic.js; arcade.js runs the game around it.
import { THREE, createStage, canvasTexture } from '/versusx/three-kit.js';
import { cellsOf, fits } from '/versusx/games/sea/logic.js';
import { makeParts, makeWater, makeShake, pointer, gradient, floatText, roundedBox, clamp, damp, lerp } from '/versusx/arcade-fx.js';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.15, ...o });
// a ship lying along +x, bow to the right, `len` squares long
export function buildShip(len, mine) {
  const g = new THREE.Group(), L = len - 0.22, B = 0.62, hullM = mat(mine ? '#5f7f9c' : '#8a6a5c'), deckM = mat(mine ? '#93b3cb' : '#c4a08c', { roughness: 0.7 }), white = mat('#eef4f8', { roughness: 0.35 }), dark = mat('#27343f'), red = mat('#d8453b'), glass = mat('#1d3b52', { roughness: 0.1, metalness: 0.5 });
  const outline = (k, l) => { const s = new THREE.Shape(), b = (B / 2) * k, h = l / 2; s.moveTo(-h, -b * 0.72); s.quadraticCurveTo(-h * 0.98, -b, -h + 0.18, -b); s.lineTo(h - 0.55, -b); s.quadraticCurveTo(h - 0.12, -b * 0.7, h, 0); s.quadraticCurveTo(h - 0.12, b * 0.7, h - 0.55, b); s.lineTo(-h + 0.18, b); s.quadraticCurveTo(-h * 0.98, b, -h, b * 0.72); s.closePath(); return s; };
  const slab = (k, l, d, m, y) => { const geo = new THREE.ExtrudeGeometry(outline(k, l), { depth: d, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }); geo.rotateX(-Math.PI / 2); const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const box = (w, h, d, m, x, y, z = 0) => { const o = new THREE.Mesh(roundedBox(w, h, d, Math.min(w, h, d) * 0.18, 2), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const cyl = (r, h, m, x, y, z = 0, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 16), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  slab(0.86, L - 0.1, 0.1, red, -0.1); slab(1, L, 0.2, hullM, -0.02); slab(0.9, L - 0.12, 0.03, deckM, 0.2);
  const gun = (x, dir = 1, s = 1) => { const t = new THREE.Group(); t.position.set(x, 0.29, 0); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 0.13 * s, 18), hullM); b.castShadow = true; t.add(b); for (const z of [-0.045, 0.045]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.022 * s, 0.34 * s, 8), dark); m.rotation.z = -Math.PI / 2 + 0.12; m.position.set(0.24 * s, 0.03, z * s); m.castShadow = true; t.add(m); } t.rotation.y = dir < 0 ? Math.PI : 0; g.add(t); };
  if (len >= 5) { // carrier: a flat deck with a runway, planes and an island tower
    box(L - 0.35, 0.07, B * 1.05, dark, -0.05, 0.27);
    for (let i = 0; i < 6; i++) box(0.26, 0.012, 0.035, white, -L / 2 + 0.6 + i * 0.62, 0.312);
    box(0.62, 0.3, 0.16, white, 0.3, 0.44, -0.23); box(0.5, 0.08, 0.17, glass, 0.32, 0.53, -0.23); cyl(0.018, 0.4, dark, 0.2, 0.75, -0.23);
    for (const [x, r] of [[-1.5, 0.5], [-0.8, 0.4], [1.2, 0.2]]) { const p = new THREE.Group(); const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.18, 4, 8), white); a.rotation.z = Math.PI / 2; const w = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.28), white); p.add(a, w); p.position.set(x, 0.34, 0.12); p.rotation.y = r; p.traverse((o) => { o.castShadow = true; }); g.add(p); }
  } else {
    const mid = len === 2 ? -0.18 : -0.1, w = len === 2 ? 0.42 : len === 3 ? 0.62 : 0.84;
    box(w, 0.2, 0.36, white, mid, 0.33); box(w * 0.62, 0.16, 0.28, white, mid + 0.05, 0.5); box(w * 0.5, 0.07, 0.29, glass, mid + 0.1, 0.52); cyl(0.016, 0.42, dark, mid, 0.78);
    if (len >= 3) { cyl(0.09, 0.26, hullM, mid - w * 0.72, 0.4, 0, 0.075); cyl(0.078, 0.06, red, mid - w * 0.72, 0.52); }
    gun(L / 2 - 0.62, 1, len === 2 ? 0.8 : 1); if (len >= 3) gun(-L / 2 + 0.32, -1); if (len >= 4) gun(L / 2 - 1.05, 1);
  }
  return g;
}

export async function createSea3d(host, { onTarget, onMoved, sound }) {
  const st = await createStage(host, { fov: 30 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = gradient(['#ffb37a', '#ffd9a8', '#bfe4ee']); scene.fog = new THREE.Fog('#ffd2a6', 34, 80);
  scene.add(new THREE.HemisphereLight('#fff1dc', '#1b5d86', 1.15));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.4); sun.position.set(-8, 14, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 50 }); scene.add(sun);
  const water = makeWater(scene, { size: 150, seg: 150, light: '#1fa0c4', deep: '#0a4f86', amp: 0.09, freq: 1.25, net: 2.3, y: -0.02 });
  const smoke = makeParts(scene, { max: 460 }), fire = makeParts(scene, { max: 340, glow: true }), shake = makeShake();
  let n = 10, GAP = 3.2, boards = {}, T = 0, mode = 'aim', look = 'E', focusK = 0, target = null, queue = null, placing = false, drag = null;
  const zOf = (b) => (b === 'E' ? -(n + GAP) / 2 : (n + GAP) / 2), cx = (c) => c - (n - 1) / 2, cz = (b, r) => zOf(b) + r - (n - 1) / 2;

  const grid = (nn, mine) => canvasTexture(1024, 1024, (x, w) => {
    const s = w / nn; x.clearRect(0, 0, w, w);
    for (let r = 0; r < nn; r++) for (let c = 0; c < nn; c++) { x.fillStyle = (r + c) % 2 ? (mine ? 'rgba(150,240,255,.17)' : 'rgba(6,34,84,.30)') : (mine ? 'rgba(150,240,255,.08)' : 'rgba(6,34,84,.17)'); x.fillRect(c * s, r * s, s, s); }
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2.5; for (let i = 0; i <= nn; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, w); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
    x.strokeStyle = '#ffffff'; x.lineWidth = 9; x.strokeRect(4, 4, w - 8, w - 8);
  });
  const M = new THREE.Matrix4(), white = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 });
  const ringGeo = new THREE.TorusGeometry(0.24, 0.045, 8, 24).rotateX(Math.PI / 2), dotGeo = new THREE.SphereGeometry(0.075, 10, 8), scorch = new THREE.CircleGeometry(0.36, 20).rotateX(-Math.PI / 2);
  function makeBoard(b) {
    const g = new THREE.Group(); scene.add(g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(n, n).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: grid(n, b === 'M'), transparent: true, depthWrite: false }));
    plate.position.set(0, 0.13, zOf(b)); plate.renderOrder = 2; g.add(plate);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), new THREE.MeshPhysicalMaterial({ color: b === 'M' ? '#38d27a' : '#ff5b4a', roughness: 0.3, clearcoat: 0.6 })); p.position.set(x * (n / 2 + 0.1), 0.12, zOf(b) + z * (n / 2 + 0.1)); p.userData.buoy = Math.random() * 6; g.add(p); }
    const inst = (geo, m) => { const o = new THREE.InstancedMesh(geo, m, n * n); o.count = 0; o.frustumCulled = false; o.renderOrder = 4; g.add(o); return o; };
    return { g, b, ships: new Map(), marks: [], miss: inst(ringGeo, white), dot: inst(dotGeo, new THREE.MeshBasicMaterial({ color: '#d7f3ff', transparent: true, opacity: 0.55 })), burn: inst(scorch, new THREE.MeshBasicMaterial({ color: '#d92f1c', transparent: true, opacity: 0.75, depthWrite: false })), hot: [] };
  }
  function setN(nn) { for (const b of Object.values(boards)) scene.remove(b.g); n = nn; boards = { E: makeBoard('E'), M: makeBoard('M') }; st.fit(); }
  const keyOf = (s) => `${s.r},${s.c},${s.len},${s.v ? 1 : 0}`;
  const pose = (o, b, s) => { o.x = cx(s.c + (s.v ? 0 : (s.len - 1) / 2)); o.z = cz(b, s.r + (s.v ? (s.len - 1) / 2 : 0)); o.ry = s.v ? Math.PI / 2 : 0; };
  // ships = [{ r, c, len, v, sunk }], marks = the shots fired at this sea
  function setBoard(b, ships, marks) {
    const B = boards[b], keep = new Set();
    ships.forEach((s, i) => {
      const id = b === 'M' ? i : keyOf(s); keep.add(id);
      let o = B.ships.get(id);
      if (!o) { const g = buildShip(s.len, b === 'M'); scene.remove(g); B.g.add(g); o = { g, bob: Math.random() * 6, down: 0, lift: 0 }; pose(o, b, s); o.px = o.x; o.pz = o.z; o.pr = o.ry; B.ships.set(id, o); if (b === 'E' && !s.sunk) o.fresh = true; }
      o.s = s; o.sunk = !!s.sunk; if (drag?.o !== o) pose(o, b, s);
    });
    for (const [id, o] of B.ships) if (!keep.has(id)) { B.g.remove(o.g); B.ships.delete(id); }
    B.marks = marks; B.hot = [];
    let a = 0, d = 0, h = 0;
    marks.forEach((v, k) => {
      if (!v) return; const r = Math.floor(k / n), c = k % n; M.makeTranslation(cx(c), 0.2, cz(b, r));
      if (v === 1) B.miss.setMatrixAt(a++, M); else if (v === 4) B.dot.setMatrixAt(d++, M); else { M.setPosition(cx(c), 0.15, cz(b, r)); B.burn.setMatrixAt(h++, M); B.hot.push({ x: cx(c), z: cz(b, r), sunk: v === 3 }); }
    });
    B.miss.count = a; B.dot.count = d; B.burn.count = h; for (const k of ['miss', 'dot', 'burn']) B[k].instanceMatrix.needsUpdate = true;
  }

  // ---------- the crosshair and the missile ----------
  const cross = new THREE.Group(), crossM = new THREE.MeshBasicMaterial({ color: '#ffe04a', transparent: true, depthTest: false });
  cross.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 32).rotateX(Math.PI / 2), crossM)); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.06), crossM); m.position.set(Math.cos((i * Math.PI) / 2) * 0.42, 0, Math.sin((i * Math.PI) / 2) * 0.42); m.rotation.y = (-i * Math.PI) / 2; cross.add(m); }
  cross.traverse((o) => { o.renderOrder = 9; }); cross.visible = false; scene.add(cross);
  const sight = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe04a', transparent: true, opacity: 0.16, depthWrite: false }), 2); sight.frustumCulled = false; sight.renderOrder = 3; sight.visible = false; scene.add(sight);
  const shell = new THREE.Group(); { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 14), mat('#f4f6f8', { roughness: 0.3 })); const t = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.24, 14), mat('#ff4d3d')); t.position.y = 0.42; shell.add(b, t); for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.16), mat('#ff4d3d')); f.position.set(Math.sin(i * 2.09) * 0.12, -0.26, Math.cos(i * 2.09) * 0.12); f.rotation.y = i * 2.09; shell.add(f); } shell.traverse((o) => { o.castShadow = true; }); } shell.visible = false; scene.add(shell);
  const V = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function impact(q) {
    const x = cx(q.c), z = cz(q.b, q.r);
    if (q.hit) {
      shake.add(q.sunk ? 1 : 0.6); sound(q.sunk ? 'sunk' : 'boom');
      fire.emit({ x, y: 0.5, z, size: 4.6, life: 0.16, color: '#fff2c0' });
      const at = q.sunk ? cellsOf(q.sunk).map(([r, c]) => ({ x: cx(c), z: cz(q.b, r) })) : [{ x, z }];
      for (const p of at) {
        for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, s = 1 + Math.random() * 3; fire.emit({ x: p.x, y: 0.4, z: p.z, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * 4, vz: Math.sin(a) * s, drag: 2.5, g: -2, size: 0.8, life: 0.35 + Math.random() * 0.4, color: ['#ffd34d', '#ff8a1f', '#ff4a12'][i % 3] }); }
        for (let i = 0; i < 9; i++) smoke.emit({ x: p.x, y: 0.5, z: p.z, vx: (Math.random() - 0.5) * 1.6, vy: 1.2 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 1.6, drag: 1, size: 0.5, grow: 1.4, life: 1.2, color: '#3b3f46', alpha: 0.55 });
        for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, s = 2 + Math.random() * 3; smoke.emit({ x: p.x, y: 0.4, z: p.z, vx: Math.cos(a) * s, vy: 3 + Math.random() * 4, vz: Math.sin(a) * s, g: -12, size: 0.2, life: 0.8, color: '#2a2f36' }); }
      }
    } else {
      sound('splash'); shake.add(0.12);
      for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, s = Math.random() * 1.3; smoke.emit({ x, y: 0.1, z, vx: Math.cos(a) * s, vy: 3 + Math.random() * 4.6, vz: Math.sin(a) * s, g: -13, size: 0.26, life: 0.85, color: i % 3 ? '#ffffff' : '#bdeaff' }); }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; smoke.emit({ x, y: 0.18, z, vx: Math.cos(a) * 1.7, vz: Math.sin(a) * 1.7, drag: 1.6, size: 0.25, grow: 0.35, life: 0.8, color: '#ffffff', alpha: 0.8 }); }
    }
    floatText(host, camera, { x, y: 1.2, z }, q.sunk ? 'SUNK!' : q.hit ? 'HIT!' : 'miss', q.hit ? (q.b === 'E' ? 'big' : 'ouch') : '');
  }

  // ---------- fingers ----------
  const at = pointer(st, new THREE.Vector3(0, 1, 0), -0.15), cv = st.el;
  const cellAt = (b, p) => { const r = Math.round(p.z - zOf(b) + (n - 1) / 2), c = Math.round(p.x + (n - 1) / 2); return r >= 0 && c >= 0 && r < n && c < n ? { r, c } : null; };
  const list = () => [...boards.M.ships.values()].map((o) => o.s);
  cv.addEventListener('pointerdown', (e) => {
    const p = at(e); if (!p) return;
    if (placing) {
      const k = cellAt('M', p); if (!k) return;
      const near = [...boards.M.ships.entries()].map(([i, o]) => ({ i, o, d: Math.min(...cellsOf(o.s).map(([r, c]) => Math.hypot(cx(c) - p.x, cz('M', r) - p.z))) })).sort((a, b) => a.d - b.d)[0];
      if (!near || near.d > 0.95) return;
      drag = { ...near, id: e.pointerId, from: { ...near.o.s }, sx: p.x, sz: p.z, ox: near.o.x - p.x, oz: near.o.z - p.z, ok: true, moved: false }; cv.setPointerCapture?.(e.pointerId); sound('pick'); return;
    }
    if (mode === 'aim' && look === 'E' && !queue) { drag = { fire: true, id: e.pointerId }; cv.setPointerCapture?.(e.pointerId); const k = cellAt('E', p); if (k) onTarget(k, 'down'); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return; const p = at(e); if (!p) return;
    if (drag.fire) { const k = cellAt('E', p); if (k) onTarget(k, 'move'); return; }
    if (Math.hypot(p.x - drag.sx, p.z - drag.sz) > 0.35) drag.moved = true;
    if (!drag.moved) return;
    const s = drag.from, o = drag.o; o.x = p.x + drag.ox; o.z = p.z + drag.oz; o.lift = 1;
    const c = clamp(Math.round(o.x + (n - 1) / 2 - (s.v ? 0 : (s.len - 1) / 2)), 0, s.v ? n - 1 : n - s.len), r = clamp(Math.round(o.z - zOf('M') + (n - 1) / 2 - (s.v ? (s.len - 1) / 2 : 0)), 0, s.v ? n - s.len : n - 1);
    drag.to = { len: s.len, v: s.v, r, c }; drag.ok = fits(n, list().filter((x) => x !== o.s), drag.to);
  });
  const up = (e) => {
    if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null; if (d.fire) { onTarget(null, 'up'); return; }
    const others = list().filter((x) => x !== d.o.s); d.o.lift = 0;
    let next = null;
    if (d.moved) next = d.ok && d.to; else { // a tap turns the ship; if that spot is taken, the nearest one that works
      const s = d.from, k = cellAt('M', { x: d.sx, z: d.sz }) || { r: s.r, c: s.c }; let best = 99;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const t = { len: s.len, v: !s.v, r, c }, m = (s.len - 1) / 2, dist = Math.hypot(r + (t.v ? m : 0) - k.r, c + (t.v ? 0 : m) - k.c); if (dist < best && dist < 3.2 && fits(n, others, t)) { best = dist; next = t; } }
    }
    if (next) { d.o.s = next; onMoved(list().map(({ r, c, len, v }) => ({ r, c, len, v }))); sound('place'); } else sound('nope');
    pose(d.o, 'M', d.o.s);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 5); spots.count = 0; spots.frustumCulled = false; spots.renderOrder = 3; scene.add(spots);

  let cam = { d: 20, a: 1, off: 0 };
  st.onFit = (w, h) => {
    const vf = Math.tan((camera.fov * Math.PI) / 360), a = w / h, tall = a < 0.85; cam.a = tall ? 1.08 : 0.92;
    const res = tall ? 0 : Math.min(0.28, 84 / h); // on a low, wide screen the buttons cover the bottom: the board sits above them
    cam.d = Math.max((n / 2 + 0.55) / (vf * a) + (n / 2) * Math.cos(cam.a) * 0.9, ((n / 2) * Math.sin(cam.a) + 0.9) / (vf * (1 - res)) + 2);
    const spare = 2 * cam.d * vf - n * Math.sin(cam.a) - 1.5; cam.off = tall ? clamp(spare * 0.16, 0, 3) : 0.2 + (res * cam.d * vf) / Math.sin(cam.a); // the spare room goes below, for the map and the button
    scene.fog.near = cam.d + 12; scene.fog.far = cam.d + 62;
  };
  setN(10);
  st.frame((dt) => {
    T += dt; water.tick(T);
    const want = placing || look === 'M' ? 1 : 0; focusK = damp(focusK, want, 5.5, dt);
    const z = lerp(zOf('E'), zOf('M'), focusK) + cam.off * (placing ? 0.7 : 1), swing = Math.sin(focusK * Math.PI) * 2.2;
    camera.position.set(Math.sin(T * 0.2) * 0.3, Math.sin(cam.a) * cam.d + swing, Math.cos(cam.a) * cam.d + z); shake.apply(camera, dt, 0.8); camera.lookAt(0, 0, z);
    for (const B of Object.values(boards)) {
      B.g.children.forEach((o) => { if (o.userData.buoy != null) o.position.y = 0.1 + Math.sin(T * 1.7 + o.userData.buoy) * 0.07; });
      for (const o of B.ships.values()) {
        o.px = damp(o.px, o.x, 16, dt); o.pz = damp(o.pz, o.z, 16, dt); o.pr = damp(o.pr, o.ry, 14, dt); o.ph = damp(o.ph || 0, o.lift, 12, dt); o.down = damp(o.down, o.sunk ? 1 : 0, 1.4, dt);
        o.g.position.set(o.px, 0.1 + Math.sin(T * 1.5 + o.bob) * 0.035 + o.ph * 0.5 - o.down * 0.16, o.pz); o.g.rotation.set(Math.sin(T * 1.2 + o.bob) * 0.035 + o.down * 0.42, o.pr, Math.sin(T * 0.9 + o.bob) * 0.02 - o.down * 0.09);
      }
      const seen = (B.b === 'M') === (focusK > 0.4) || queue; // only the sea you're looking at smokes
      if (seen) for (const h of B.hot) {
        if (Math.random() < dt * (h.sunk ? 4 : 13)) fire.emit({ x: h.x + (Math.random() - 0.5) * 0.3, y: 0.3, z: h.z + (Math.random() - 0.5) * 0.3, vy: 1.1 + Math.random() * 0.8, size: 0.5, life: 0.45, color: Math.random() < 0.5 ? '#ffb02e' : '#ff5a14' });
        if (Math.random() < dt * 3.2) smoke.emit({ x: h.x, y: 0.5, z: h.z, vx: 0.35 + Math.random() * 0.3, vy: 1 + Math.random() * 0.4, vz: -0.2, size: 0.25, grow: 0.8, life: 1.5, color: '#30353c', alpha: 0.4 });
      }
    }
    // the ship in your hand: the squares it would take, green or red
    const showSpots = drag && !drag.fire && drag.moved && drag.to; spots.count = showSpots ? drag.to.len : 0;
    if (showSpots) { cellsOf(drag.to).forEach(([r, c], i) => spots.setMatrixAt(i, M.makeTranslation(cx(c), 0.17, cz('M', r)))); spots.instanceMatrix.needsUpdate = true; spots.material.color.set(drag.ok ? '#5dff9a' : '#ff4a4a'); }
    cross.visible = sight.visible = !!target && !placing && focusK < 0.5;
    if (cross.visible) { cross.position.set(cx(target.c), 0.25, cz('E', target.r)); cross.scale.setScalar(1 + Math.sin(T * 7) * 0.07); cross.rotation.y = T * 0.8; sight.setMatrixAt(0, M.makeScale(n, 1, 1).setPosition(0, 0.16, cz('E', target.r))); sight.setMatrixAt(1, M.makeScale(1, 1, n).setPosition(cx(target.c), 0.16, zOf('E'))); sight.instanceMatrix.needsUpdate = true; }
    // the shell: up from behind, over, and down on the square
    if (queue) {
      const q = queue, FLY = 0.72;
      q.t += q.wait && q.t > FLY * 0.45 ? dt * Math.max(0, (FLY * 0.93 - q.t) / (FLY * 0.48)) : dt; // still waiting to hear what it hit: it hangs in the air a little longer
      if (q.t >= 0 && !q.done) {
        const u = clamp(q.t / FLY, 0, 1), x1 = cx(q.c), z1 = cz(q.b, q.r), from = q.b === 'E' ? 1 : -1, x0 = x1 * 0.4, z0 = z1 + from * 11, pt = (k) => V2.set(lerp(x0, x1, k), 0.3 + 4 * 5.2 * k * (1 - k) + (1 - k) * 1.5, lerp(z0, z1, k));
        if (!q.away) { q.away = true; sound('shell'); }
        shell.visible = true; V.copy(pt(Math.max(0, u - 0.02))); shell.position.copy(pt(u)); V.subVectors(shell.position, V).normalize(); shell.quaternion.setFromUnitVectors(UP, V);
        smoke.emit({ x: shell.position.x, y: shell.position.y, z: shell.position.z, size: 0.25, grow: 0.5, life: 0.5, color: '#ffffff', alpha: 0.6 }); fire.emit({ x: shell.position.x, y: shell.position.y, z: shell.position.z, size: 0.6, life: 0.14, color: '#ffae3b' });
        if (u >= 1) { q.done = true; shell.visible = false; impact(q); q.onHit(); }
      }
      if (q.done && q.t > FLY + (q.sunk ? 1.25 : q.hit ? 0.7 : 0.6)) { queue = null; q.after(); }
    }
    smoke.update(dt, st); fire.update(dt, st);
  });
  return {
    setN(nn) { if (nn !== n) setN(nn); }, setBoard,
    placing(v) { placing = v; if (!v) drag = null; }, look(b) { look = b; }, target(t) { target = t; },
    // wait: fired before the answer is in; the second call, with the answer, lets the same shell come down
    shoot(q) { if (queue?.wait && !q.wait && queue.b === q.b && queue.r === q.r && queue.c === q.c) return void Object.assign(queue, q, { wait: false }); queue = { ...q, t: Math.abs(focusK - (q.b === 'M' ? 1 : 0)) > 0.5 ? -0.55 : 0 }; look = q.b; }, busy: () => !!queue, unshoot() { if (queue?.wait) { queue = null; shell.visible = false; } },
    reset() { queue = null; shell.visible = false; target = null; look = 'E'; for (const b of Object.values(boards)) { for (const o of b.ships.values()) b.g.remove(o.g); b.ships.clear(); } },
    screen(b, r, c) { V.set(cx(c), 0.15, cz(b, r)).project(camera); const k = cv.getBoundingClientRect(); return [k.left + (V.x * 0.5 + 0.5) * k.width, k.top + (-V.y * 0.5 + 0.5) * k.height]; },
  };
}
