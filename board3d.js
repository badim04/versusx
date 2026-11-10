// 3D board for Chess and Draughts: a thick glossy board with a neon rim, turned pieces with real shadows,
// pieces that hop when they move, captured pieces that burst, glowing move hints. The game screens keep
// all the rules: they tell this view what is where (set) and hear back which square was tapped (onTap).
// Squares are given as display rows and columns: row 0 is the far side, the player sits at the bottom.
import { THREE, createStage, neon, canvasTexture, ease, makeSparks, woodTexture, roomLights } from '/versusx/three-kit.js';

const SIDE = { w: { glow: '#f6e05e' }, b: { glow: '#f6e05e' } }; // a gold ring under the pieces you can move

// ---------- piece shapes (one square = 1 unit) ----------
const LATHE = {
  p: [[0, 0], [0.36, 0], [0.36, 0.07], [0.3, 0.1], [0.31, 0.14], [0.22, 0.18], [0.15, 0.34], [0.13, 0.44], [0.2, 0.47], [0.2, 0.5], [0.1, 0.53], [0, 0.53]],
  r: [[0, 0], [0.38, 0], [0.38, 0.08], [0.31, 0.12], [0.32, 0.16], [0.24, 0.2], [0.21, 0.56], [0.29, 0.6], [0.3, 0.76], [0.2, 0.76], [0.2, 0.7], [0, 0.7]],
  n: [[0, 0], [0.38, 0], [0.38, 0.08], [0.31, 0.12], [0.32, 0.16], [0.25, 0.2], [0.24, 0.26], [0, 0.26]],
  b: [[0, 0], [0.37, 0], [0.37, 0.08], [0.3, 0.11], [0.31, 0.15], [0.22, 0.19], [0.14, 0.5], [0.21, 0.54], [0.21, 0.58], [0.12, 0.6], [0, 0.6]],
  q: [[0, 0], [0.39, 0], [0.39, 0.08], [0.32, 0.12], [0.33, 0.16], [0.24, 0.2], [0.15, 0.62], [0.24, 0.66], [0.24, 0.7], [0.16, 0.72], [0.23, 0.92], [0, 0.88]],
  k: [[0, 0], [0.4, 0], [0.4, 0.08], [0.33, 0.12], [0.34, 0.16], [0.25, 0.2], [0.16, 0.66], [0.26, 0.7], [0.26, 0.74], [0.17, 0.76], [0.22, 0.94], [0, 0.96]],
  man: [[0, 0], [0.42, 0], [0.44, 0.025], [0.44, 0.13], [0.42, 0.155], [0.33, 0.155], [0.31, 0.12], [0.22, 0.12], [0.2, 0.15], [0, 0.15]],
};
const HEIGHT = { p: 0.68, r: 0.82, n: 0.9, b: 1.08, q: 1.06, k: 1.24, man: 0.16, king: 0.34 };

let geoCache = null;
function geometries() {
  if (geoCache) return geoCache;
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const g = {};
  for (const [k, pts] of Object.entries(LATHE)) g[k] = lathe(pts);
  g.ball = new THREE.SphereGeometry(1, 24, 16);
  g.box = new THREE.BoxGeometry(1, 1, 1);
  // the knight's head: a horse profile with rounded edges
  const head = new THREE.Shape([[-0.2, 0], [0.24, 0], [0.24, 0.1], [0.12, 0.18], [0.2, 0.34], [0.33, 0.42], [0.37, 0.52], [0.3, 0.6], [0.18, 0.63], [0.12, 0.74],
    [0.04, 0.68], [-0.04, 0.78], [-0.1, 0.66], [-0.19, 0.52], [-0.24, 0.34], [-0.2, 0.16]].map(([x, y]) => new THREE.Vector2(x, y)));
  g.head = new THREE.ExtrudeGeometry(head, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 5, curveSegments: 10 });
  g.head.translate(0, 0, -0.08);
  // a ridge of mane down the back of the neck
  const mane = new THREE.Shape([[-0.23, 0.2], [-0.16, 0.24], [-0.1, 0.62], [-0.04, 0.76], [-0.12, 0.72], [-0.2, 0.56], [-0.26, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)));
  g.mane = new THREE.ExtrudeGeometry(mane, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 3 });
  g.mane.translate(-0.02, 0, -0.03);
  g.ear = new THREE.ConeGeometry(0.045, 0.14, 10);
  g.ring = new THREE.TorusGeometry(1, 0.035, 8, 48);
  g.crown = new THREE.TorusGeometry(0.24, 0.05, 10, 40);
  return (geoCache = g);
}

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    w: new THREE.MeshPhysicalMaterial({ color: '#f1e9d6', roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.7 }),
    b: new THREE.MeshPhysicalMaterial({ color: '#2a2725', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.8 }),
    ringw: new THREE.MeshStandardMaterial({ color: '#2e5a35', roughness: 1 }), ringb: new THREE.MeshStandardMaterial({ color: '#2e5a35', roughness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d4a62a', metalness: 0.9, roughness: 0.3 }),
  };
  return mats;
}

// one piece as a group standing on the origin
function makePiece(type, color) {
  const G = geometries(), M = materials(), m = M[color];
  const g = new THREE.Group();
  const add = (geo, mat = m, set = () => {}) => { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; set(mesh); g.add(mesh); return mesh; };
  if (type === 'man' || type === 'king') {
    add(G.man);
    if (type === 'king') { add(G.man, m, (x) => (x.position.y = 0.16)); add(G.crown, M.gold, (x) => { x.rotation.x = Math.PI / 2; x.position.y = 0.33; x.castShadow = false; }); }
  } else {
    add(G[type]);
    if (type === 'p') add(G.ball, m, (x) => { x.scale.setScalar(0.15); x.position.y = 0.64; });
    if (type === 'r') for (let i = 0; i < 4; i++) add(G.box, m, (x) => { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; x.scale.set(0.12, 0.12, 0.14); x.position.set(Math.cos(a) * 0.24, 0.81, Math.sin(a) * 0.24); x.rotation.y = -a; });
    if (type === 'b') { add(G.ball, m, (x) => { x.scale.set(0.17, 0.25, 0.17); x.position.y = 0.8; }); add(G.ball, m, (x) => { x.scale.setScalar(0.055); x.position.y = 1.07; }); }
    if (type === 'q') { for (let i = 0; i < 8; i++) add(G.ball, m, (x) => { const a = (i / 8) * Math.PI * 2; x.scale.setScalar(0.045); x.position.set(Math.cos(a) * 0.2, 0.94, Math.sin(a) * 0.2); }); add(G.ball, m, (x) => { x.scale.setScalar(0.075); x.position.y = 0.99; }); }
    if (type === 'k') { add(G.box, m, (x) => { x.scale.set(0.07, 0.28, 0.07); x.position.y = 1.1; }); add(G.box, m, (x) => { x.scale.set(0.22, 0.07, 0.07); x.position.y = 1.13; }); }
    if (type === 'n') {
      add(G.head, m, (x) => { x.position.y = 0.24; });
      add(G.mane, m, (x) => { x.position.y = 0.24; });
      for (const z of [0.06, -0.06]) add(G.ear, m, (x) => { x.position.set(0.04, 1.02, z); x.rotation.z = -0.25; });
      for (const z of [0.15, -0.15]) add(G.ball, neon(color === 'w' ? '#3a2a1a' : '#d8cfbd'), (x) => { x.scale.setScalar(0.028); x.position.set(0.16, 0.84, z); x.castShadow = false; });
    }
  }
  // the felt pad at the foot of every piece (turns gold when the piece can move)
  const ring = new THREE.Mesh(G.ring, color === 'w' ? M.ringw : M.ringb);
  const r = type === 'man' || type === 'king' ? 0.445 : 0.37;
  ring.scale.set(r, r, 1.4);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);
  g.userData = { type, color, ring };
  return g;
}

// ---------- top view or 3D ----------
// body.boardTop shows the flat boards (chess, draughts) even where 3D works
export function setBoardView(v) {
  try { localStorage.setItem('vx.boardView', v); } catch {}
  document.body.classList.toggle('boardTop', v === 'top');
}
try { document.body.classList.toggle('boardTop', localStorage.getItem('vx.boardView') === 'top'); } catch {}
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-view3d]')) setBoardView('3d'); });

// ---------- the board ----------
// theme: 'chess' (green and cream squares, like the chess sites) or 'wood' (draughts)
export async function createBoard3d(host, { n = 8, onTap, labels = null, theme = n === 8 ? 'chess' : 'wood' } = {}) {
  const st = await createStage(host, { fov: 32 });
  if (!st) return null;
  const { scene, camera } = st;
  const half = n / 2, off = (n - 1) / 2;
  const at = (r, c) => new THREE.Vector3(c - off, 0, r - off);
  // natural room light, and the board resting on a big wooden table
  scene.background = new THREE.Color('#1a1714');
  const key = roomLights(scene, { key: [-n * 0.6, n * 1.4, n * 0.9], size: half + 1, intensity: 1.9 });
  key.shadow.camera.far = n * 4; key.shadow.camera.updateProjectionMatrix();
  const tableTex = woodTexture('mid');
  tableTex.repeat.set(4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(n * 6, n * 6), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true;
  scene.add(floor);
  scene.fog = new THREE.Fog('#1a1714', n * 2.6, n * 6);
  // the frame: a rounded wooden slab
  const R = half + 0.65;
  const slab = new THREE.Shape();
  slab.moveTo(-R + 0.3, -R); slab.lineTo(R - 0.3, -R); slab.quadraticCurveTo(R, -R, R, -R + 0.3); slab.lineTo(R, R - 0.3); slab.quadraticCurveTo(R, R, R - 0.3, R);
  slab.lineTo(-R + 0.3, R); slab.quadraticCurveTo(-R, R, -R, R - 0.3); slab.lineTo(-R, -R + 0.3); slab.quadraticCurveTo(-R, -R, -R + 0.3, -R);
  const frameGeo = new THREE.ExtrudeGeometry(slab, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4 });
  frameGeo.rotateX(-Math.PI / 2); frameGeo.translate(0, -0.68, 0); // its top sits just under the squares
  const frame = new THREE.Mesh(frameGeo, new THREE.MeshPhysicalMaterial({ map: woodTexture('dark'), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  frame.receiveShadow = true; frame.castShadow = true;
  scene.add(frame);
  // a thin inlay line around the squares
  const lineMat = new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 0.5 });
  for (const [w, d, x, z] of [[n + 0.12, 0.04, 0, -half - 0.06], [n + 0.12, 0.04, 0, half + 0.06], [0.04, n + 0.12, -half - 0.06, 0], [0.04, n + 0.12, half + 0.06, 0]]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), lineMat);
    e.position.set(x, 0.0, z);
    scene.add(e);
  }
  // file and rank letters on the frame
  const letters = new THREE.Group();
  scene.add(letters);
  const drawLabels = (flip) => {
    letters.clear();
    if (!labels) return;
    const { files, ranks } = labels(flip);
    const tex = (s) => canvasTexture(128, 128, (x) => { x.fillStyle = '#e8d8b8'; x.font = '700 70px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 64, 68); });
    files.forEach((f, c) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: tex(f), transparent: true, toneMapped: false })); p.rotation.x = -Math.PI / 2; p.position.set(c - off, 0.005, half + 0.36); letters.add(p); });
    ranks.forEach((rk, r) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: tex(rk), transparent: true, toneMapped: false })); p.rotation.x = -Math.PI / 2; p.position.set(-half - 0.36, 0.005, r - off); letters.add(p); });
  };
  // squares: chess = cream and green (as on the chess sites); draughts = light and dark wood
  const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
  const sq = theme === 'chess' ? ['#eeeed2', '#769656'] : ['#ecd9b0', '#84552f'];
  const light = new THREE.MeshStandardMaterial({ color: sq[0], roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: sq[1], roughness: 0.6 });
  const tiles = [];
  const marks = [];
  const hintGeo = { plane: new THREE.PlaneGeometry(0.985, 0.985), dot: new THREE.CircleGeometry(0.15, 28), ring: new THREE.RingGeometry(0.4, 0.47, 40) };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const t = new THREE.Mesh(tileGeo, (r + c) % 2 ? dark : light);
      t.position.copy(at(r, c)).setY(-0.06);
      t.receiveShadow = true;
      t.userData = { r, c };
      scene.add(t);
      tiles.push(t);
      const mk = (geo) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2; m.position.copy(at(r, c)).setY(0.006); m.visible = false; m.renderOrder = 2;
        scene.add(m);
        return m;
      };
      marks.push({ plane: mk(hintGeo.plane), dot: mk(hintGeo.dot), ring: mk(hintGeo.ring) });
    }
  }
  // sparks
  const sparks = makeSparks(scene);
  // pieces on the board, keyed "r,c"
  let pieces = new Map(), first = true, flipped = null;
  const anims = [];
  const key0 = (r, c) => `${r},${c}`;

  function place(p, r, c) { p.position.copy(at(r, c)); p.userData.r = r; p.userData.c = c; }
  function spawn(type, color, r, c, pop) {
    const p = makePiece(type, color);
    place(p, r, c);
    if (type === 'n') p.rotation.y = color === (flipped ? 'b' : 'w') ? Math.PI / 2 + 0.75 : -Math.PI / 2 - 0.75;
    if (pop) { p.scale.setScalar(0.01); anims.push({ p, t: 0, dur: 0.35, kind: 'pop' }); }
    scene.add(p);
    return p;
  }

  // show a position. list: [{ r, c, type, color }], hint: { path: [[r, c], …] } for the piece that just moved
  function set({ list, marks: mk = {}, flip = false, hint = null }) {
    if (flipped !== flip) { for (const p of pieces.values()) scene.remove(p); pieces.clear(); first = true; flipped = flip; drawLabels(flip); fitCamera(); }
    const want = new Map(list.map((x) => [key0(x.r, x.c), x]));
    const same = (p, x) => p && x && p.userData.type === x.type && p.userData.color === x.color;
    const gone = [], fresh = [];
    for (const [k, p] of pieces) if (!same(p, want.get(k))) gone.push(p);
    for (const [k, x] of want) if (!same(pieces.get(k), x)) fresh.push(x);
    const next = new Map([...pieces].filter(([k, p]) => same(p, want.get(k))));
    if (first) {
      for (const p of gone) scene.remove(p);
      for (const x of fresh) next.set(key0(x.r, x.c), spawn(x.type, x.color, x.r, x.c, false));
    } else {
      // match each new spot to a piece that left: that's a move (same kind first, then a promotion)
      const take = (pred) => { const i = gone.findIndex(pred); return i < 0 ? null : gone.splice(i, 1)[0]; };
      const moved = [];
      for (const x of fresh) {
        const end = hint?.path?.at(-1), start = hint?.path?.[0];
        let p = end && end[0] === x.r && end[1] === x.c ? take((q) => q.userData.r === start[0] && q.userData.c === start[1]) : null;
        p ||= take((q) => q.userData.type === x.type && q.userData.color === x.color);
        p ||= take((q) => q.userData.color === x.color && Math.abs(q.userData.r - x.r) <= 2 && Math.abs(q.userData.c - x.c) <= 2);
        if (!p) { next.set(key0(x.r, x.c), spawn(x.type, x.color, x.r, x.c, true)); continue; }
        moved.push([p, x]);
      }
      for (const [p, x] of moved) {
        const path = hint?.path?.at(-1)?.[0] === x.r && hint.path.at(-1)[1] === x.c && hint.path[0][0] === p.userData.r && hint.path[0][1] === p.userData.c
          ? hint.path : [[p.userData.r, p.userData.c], [x.r, x.c]];
        anims.push({ p, t: 0, kind: 'move', pts: path.map(([r, c]) => at(r, c)), seg: 0.32, high: p.userData.type === 'n' ? 0.9 : 0.45, promote: p.userData.type !== x.type ? x : null });
        p.userData.r = x.r; p.userData.c = x.c;
        next.set(key0(x.r, x.c), p);
      }
      // captured pieces: lifted, shrunk, gone in a burst
      gone.forEach((p, i) => anims.push({ p, t: -0.15 - i * 0.12, dur: 0.45, kind: 'die' }));
    }
    pieces = next;
    first = false;
    // move hints
    const on = (list2, r, c) => list2?.some(([a, b]) => a === r && b === c);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const m = marks[r * n + c];
        const pl = m.plane.material;
        let col = null, op = 0;
        if (mk.check && mk.check[0] === r && mk.check[1] === c) { col = '#e02424'; op = 0.6; }
        else if (mk.sel && mk.sel[0] === r && mk.sel[1] === c) { col = '#f6f669'; op = 0.6; }
        else if (on(mk.vias, r, c)) { col = '#ffffff'; op = 0.3; }
        else if (on(mk.last, r, c)) { col = '#f6f669'; op = 0.42; }
        m.plane.visible = !!col;
        if (col) { pl.color.set(col); pl.opacity = op; }
        m.dot.visible = on(mk.dests, r, c) && !on(mk.caps, r, c);
        m.ring.visible = on(mk.caps, r, c);
        if (m.dot.visible) { m.dot.material.color.set('#000000'); m.dot.material.opacity = 0.22; }
        if (m.ring.visible) { m.ring.material.color.set('#000000'); m.ring.material.opacity = 0.25; }
      }
    }
    for (const p of pieces.values()) {
      const r = p.userData.r, c = p.userData.c;
      p.userData.lift = mk.sel && mk.sel[0] === r && mk.sel[1] === c ? 0.22 : 0;
      p.userData.can = on(mk.can, r, c);
    }
  }

  // two views: this 3D board, or the flat top-down board (like the chess sites); the choice is remembered
  const viewBtn = document.createElement('button');
  viewBtn.className = 'viewBtn';
  viewBtn.textContent = '⬇ Top view';
  viewBtn.setAttribute('aria-label', 'Flat board, seen from the top');
  viewBtn.addEventListener('click', (e) => { e.stopPropagation(); setBoardView('top'); });
  host.appendChild(viewBtn);

  function fitCamera() {
    const aspect = camera.aspect || 1;
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * aspect);
    // about 62° above the board (68° on a phone, so the far rows stay big), or almost straight down
    const narrow = aspect < 0.95;
    const size = n + (narrow ? 0.9 : 1.4), tilt = narrow ? 1.18 : 1.08;
    const d = Math.max((size / 2) / Math.tan(hf), (size * 0.5) / Math.tan(vf)) * (narrow ? 1.04 : 1.14);
    camera.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d);
    camera.lookAt(0, -0.2, 0.5);
  }
  st.onFit = fitCamera;
  fitCamera();

  st.frame((dt, now) => {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t += dt;
      if (a.t < 0) continue;
      const p = a.p;
      if (a.kind === 'move') {
        const segs = a.pts.length - 1, total = a.seg * segs, k = Math.min(1, a.t / total);
        const s = Math.min(segs - 1, Math.floor(k * segs)), u = ease(k * segs - s);
        const A = a.pts[s], B = a.pts[s + 1];
        p.position.set(A.x + (B.x - A.x) * u, Math.sin(Math.PI * u) * a.high, A.z + (B.z - A.z) * u);
        if (k >= 1) {
          anims.splice(i, 1);
          p.position.y = 0;
          sparks.burst(p.position, '#c9a66b', 6);
          if (a.promote) {
            scene.remove(p);
            const q = spawn(a.promote.type, a.promote.color, a.promote.r, a.promote.c, true);
            pieces.set(key0(a.promote.r, a.promote.c), q);
            sparks.burst(q.position, '#ffd23f', 30);
          }
        }
      } else if (a.kind === 'die') {
        const k = Math.min(1, a.t / a.dur);
        p.position.y = Math.sin(Math.PI * k) * 0.6;
        p.scale.setScalar(Math.max(0.001, 1 - k));
        p.rotation.y += dt * 8;
        if (!a.boomed) { a.boomed = true; sparks.burst(p.position, p.userData.color === 'w' ? '#f1e9d6' : '#2a2725', 18); }
        if (k >= 1) { anims.splice(i, 1); scene.remove(p); }
      } else if (a.kind === 'pop') {
        const k = Math.min(1, a.t / a.dur);
        p.scale.setScalar(Math.max(0.01, ease(k) * (1 + Math.sin(Math.PI * k) * 0.15)));
        if (k >= 1) anims.splice(i, 1);
      }
    }
    // selected pieces float, movable ones pulse their ring
    for (const p of pieces.values()) {
      if (anims.some((a) => a.p === p && a.kind === 'move')) continue;
      const lift = p.userData.lift || 0;
      p.position.y += (lift + (lift ? Math.sin(now * 4) * 0.05 : 0) - p.position.y) * Math.min(1, dt * 10);
      const ring = p.userData.ring;
      const glow = p.userData.can ? 1.3 + Math.sin(now * 6) * 0.5 : 1;
      ring.scale.z = 1.4;
      ring.material = p.userData.can || lift ? (p.userData.glowMat ||= ring.material.clone()) : (p.userData.color === 'w' ? materials().ringw : materials().ringb);
      if (p.userData.glowMat && ring.material === p.userData.glowMat) ring.material.color.set(SIDE[p.userData.color].glow).multiplyScalar(Math.min(1, 0.7 * glow * (lift ? 1.3 : 1)));
    }
    for (const m of marks) if (m.dot.visible || m.ring.visible) { const s = 1 + Math.sin(now * 5) * 0.12; m.dot.scale.setScalar(s); m.ring.scale.setScalar(s); }
    sparks.update(dt);
  });

  // taps: whichever square (or piece standing on it) is under the finger
  st.onTap((e) => {
    const hit = st.pick(e, [...tiles, ...pieces.values()]);
    if (!hit) return;
    let o = hit.object;
    while (o && o.userData.r == null) o = o.parent;
    if (o) onTap?.(o.userData.r, o.userData.c);
  });
  return { set, stage: st };
}
