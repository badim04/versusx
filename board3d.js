// 3D board for Chess and Draughts: a solid wooden board, tournament-style pieces with real shadows,
// pieces that hop when they move, captured pieces that burst, glowing move hints. The game screens keep
// all the rules: they tell this view what is where (set) and hear back which square was tapped (onTap).
// Squares are given as display rows and columns: row 0 is the far side, the player sits at the bottom.
import { THREE, createStage, canvasTexture, ease, makeSparks, woodTexture, roomLights } from '/versusx/three-kit.js';

// ---------- piece shapes (one square = 1 unit) ----------
// Real tournament (Staunton) outlines, a little taller and slimmer than life, each with a head you can't mistake
// from the player's seat: ball (pawn), battlements (rook), horse (knight), pointed hat with a cut (bishop),
// spiked crown (queen), big cross (king).
const foot = (r) => [[0, 0], [r, 0], [r, 0.07], [r * 0.95, 0.1], [r * 0.86, 0.12], [r * 0.88, 0.17], [r * 0.76, 0.21], [r * 0.6, 0.26]];
const LATHE = {
  p: [...foot(0.31), [0.12, 0.44], [0.1, 0.56], [0.19, 0.59], [0.19, 0.63], [0.1, 0.65], [0, 0.65]],
  r: [...foot(0.35), [0.19, 0.42], [0.175, 0.74], [0.26, 0.79], [0.28, 0.84], [0.28, 0.92], [0.2, 0.92], [0.2, 0.88], [0, 0.88]],
  n: [...foot(0.35), [0.24, 0.3], [0.22, 0.34], [0, 0.34]],
  b: [...foot(0.34), [0.14, 0.5], [0.115, 0.76], [0.21, 0.8], [0.21, 0.84], [0.11, 0.87], [0.155, 0.93], [0.185, 1.02], [0.165, 1.13], [0.09, 1.24], [0.045, 1.28], [0, 1.29]],
  q: [...foot(0.37), [0.16, 0.56], [0.125, 0.94], [0.23, 0.98], [0.23, 1.02], [0.13, 1.05], [0.15, 1.12], [0.25, 1.32], [0.19, 1.32], [0.13, 1.25], [0, 1.25]],
  k: [...foot(0.38), [0.17, 0.6], [0.14, 1.0], [0.25, 1.04], [0.25, 1.09], [0.15, 1.12], [0.17, 1.2], [0.24, 1.36], [0.2, 1.4], [0.07, 1.44], [0, 1.44]],
  man: [[0, 0], [0.42, 0], [0.44, 0.025], [0.44, 0.13], [0.42, 0.155], [0.33, 0.155], [0.31, 0.12], [0.22, 0.12], [0.2, 0.15], [0, 0.15]],
};

// several shapes baked into one, so a whole piece is a single thing to draw
function bake(parts) {
  const pos = [], nor = [];
  for (const [geo, m] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m || new THREE.Matrix4());
    pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
  }
  const join = (list) => { const out = new Float32Array(list.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of list) { out.set(a, k); k += a.length; } return out; };
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(join(pos), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(join(nor), 3));
  return out;
}

let geoCache = null;
function geometries() {
  if (geoCache) return geoCache;
  const M = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const lathe = (k) => new THREE.LatheGeometry(LATHE[k].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const ball = new THREE.SphereGeometry(1, 20, 14), box = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(1, 1, 12);
  // the horse's head from the side: muzzle, brow, ears, arched neck
  const V = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
  const head = new THREE.Shape();
  head.moveTo(-0.2, 0); head.lineTo(0.2, 0); head.quadraticCurveTo(0.2, 0.16, 0.08, 0.3); head.quadraticCurveTo(0.17, 0.36, 0.3, 0.33);
  head.quadraticCurveTo(0.4, 0.34, 0.41, 0.43); head.quadraticCurveTo(0.41, 0.5, 0.33, 0.55); head.quadraticCurveTo(0.2, 0.64, 0.16, 0.74);
  head.lineTo(0.13, 0.9); head.lineTo(0.04, 0.79); head.quadraticCurveTo(-0.14, 0.74, -0.22, 0.52); head.quadraticCurveTo(-0.29, 0.26, -0.2, 0);
  const horse = new THREE.ExtrudeGeometry(head, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.075, bevelSize: 0.045, bevelSegments: 4, curveSegments: 8 });
  horse.translate(0, 0.32, -0.065);
  const mane = new THREE.ExtrudeGeometry(new THREE.Shape(V([[-0.21, 0.05], [-0.3, 0.1], [-0.27, 0.2], [-0.35, 0.28], [-0.29, 0.38], [-0.33, 0.5], [-0.24, 0.56], [-0.24, 0.68], [-0.13, 0.7], [-0.1, 0.82], [0.02, 0.78], [-0.12, 0.6], [-0.16, 0.3]])), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 });
  mane.translate(0, 0.32, -0.025);
  const ring = (n, r, y, s, geo = ball, rx = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [geo, M(Math.cos(a) * r, y, Math.sin(a) * r, ...(Array.isArray(s) ? s : [s, s, s]), rx, -a, 0)]; });
  geoCache = {
    p: bake([[lathe('p')], [ball, M(0, 0.77, 0, 0.165)]]),
    r: bake([[lathe('r')], ...ring(6, 0.235, 0.98, [0.1, 0.14, 0.15], box)]),
    n: bake([[lathe('n')], [horse], [mane]]),
    b: bake([[lathe('b')], [ball, M(0, 1.33, 0, 0.055)]]),
    q: bake([[lathe('q')], ...ring(8, 0.215, 1.37, [0.05, 0.13, 0.05], cone), ...ring(8, 0.215, 1.445, 0.036), [ball, M(0, 1.36, 0, 0.09)]]),
    k: bake([[lathe('k')], [box, M(0, 1.6, 0, 0.085, 0.34, 0.085)], [box, M(0, 1.63, 0, 0.27, 0.085, 0.085)]]),
    man: bake([[lathe('man')]]),
    king: bake([[lathe('man')], [lathe('man'), M(0, 0.16, 0)]]),
    // details in a second colour
    cut: bake([[box, M(0.1, 1.13, 0.1, 0.035, 0.2, 0.3, 0, 0.78, -0.5)]]),
    eyes: bake([[ball, M(0.17, 0.89, 0.135, 0.03)], [ball, M(0.17, 0.89, -0.135, 0.03)], [ball, M(0.355, 0.77, 0.11, 0.018)], [ball, M(0.355, 0.77, -0.11, 0.018)]]),
    crown: new THREE.TorusGeometry(0.24, 0.05, 10, 40),
    ring: new THREE.TorusGeometry(1, 0.05, 8, 40),
  };
  return geoCache;
}

let mats = null;
function materials() {
  if (mats) return mats;
  // a thin outline around every piece (drawn as a slightly bigger shell seen from inside): white pieces get a dark
  // edge, black pieces a pale one, so a piece stands out on any square and in front of any other piece
  const shell = (color, w) => {
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${w.toFixed(4)};`); };
    m.customProgramCacheKey = () => `shell${w}`;
    return m;
  };
  mats = {
    w: new THREE.MeshStandardMaterial({ color: '#fbf4e2', roughness: 0.42, envMapIntensity: 0.65 }),
    b: new THREE.MeshStandardMaterial({ color: '#3b3a40', roughness: 0.34, envMapIntensity: 1.25 }),
    edgew: shell('#3a2d1e', 0.017), edgeb: shell('#d9d3c4', 0.012),
    cutw: new THREE.MeshBasicMaterial({ color: '#4a3826' }), cutb: new THREE.MeshBasicMaterial({ color: '#d9d3c4' }),
    gold: new THREE.MeshStandardMaterial({ color: '#d4a62a', metalness: 0.9, roughness: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ color: '#ffd21f', toneMapped: false }),
  };
  return mats;
}

// one piece as a group standing on the origin
function makePiece(type, color) {
  const G = geometries(), M = materials();
  const g = new THREE.Group();
  const add = (geo, mat, shadow = false) => { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = shadow; mesh.receiveShadow = shadow; g.add(mesh); return mesh; };
  add(G[type], M[color], true);
  add(G[type], M[`edge${color}`]);
  if (type === 'b') add(G.cut, M[`cut${color}`]);
  if (type === 'n') add(G.eyes, M[`cut${color}`]);
  if (type === 'king') { const c = add(G.crown, M.gold); c.rotation.x = Math.PI / 2; c.position.y = 0.33; }
  // a gold ring at the foot of a piece that can move
  const ring = add(G.ring, M.glow), r = type === 'man' || type === 'king' ? 0.455 : 0.4;
  ring.scale.set(r, r, 1); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; ring.visible = false;
  g.userData = { type, color, ring };
  return g;
}

// ---------- the board ----------
// theme: 'chess' (green and cream squares, like the chess sites) or 'wood' (draughts)
export async function createBoard3d(host, { n = 8, onTap, onPress = null, onLetGo, onDrop, labels = null, theme = n === 8 ? 'chess' : 'wood' } = {}) {
  const st = await createStage(host, { fov: theme === 'chess' ? 22 : 26 });
  if (!st) return null;
  const { scene, camera } = st;
  const half = n / 2, off = (n - 1) / 2;
  const at = (r, c) => new THREE.Vector3(c - off, 0, r - off);
  // natural room light, and the board resting on a big wooden table
  scene.background = new THREE.Color('#1a1714');
  const key = roomLights(scene, { key: [-n * 0.55, n * 1.3, n * 0.75], size: half + 1, intensity: 2 });
  key.shadow.camera.far = n * 4; key.shadow.camera.updateProjectionMatrix();
  const tableTex = woodTexture('dark');
  tableTex.wrapS = tableTex.wrapT = THREE.MirroredRepeatWrapping; tableTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(n * 7, n * 7), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.7, color: '#b9a894' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true;
  scene.add(floor);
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
    files.forEach((f, c) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex(f), transparent: true, toneMapped: false })); p.rotation.x = -Math.PI / 2; p.position.set(c - off, 0.005, half + 0.36); letters.add(p); });
    ranks.forEach((rk, r) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex(rk), transparent: true, toneMapped: false })); p.rotation.x = -Math.PI / 2; p.position.set(-half - 0.36, 0.005, r - off); letters.add(p); });
  };
  // squares: chess = cream and green (as on the chess sites); draughts = light and dark wood
  const sq = theme === 'chess' ? ['#eeeed2', '#769656'] : ['#ecd9b0', '#84552f'];
  const tileGeo = new THREE.BoxGeometry(1, 0.12, 1), sides = [[], []];
  const marks = [];
  const hintGeo = { plane: new THREE.PlaneGeometry(1, 1), dot: new THREE.CircleGeometry(0.17, 28), ring: new THREE.RingGeometry(0.4, 0.49, 40) };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const p = at(r, c); sides[(r + c) % 2].push([tileGeo, new THREE.Matrix4().makeTranslation(p.x, -0.06, p.z)]);
      const mk = (geo) => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
        m.rotation.x = -Math.PI / 2; m.position.copy(at(r, c)).setY(0.006); m.visible = false; m.renderOrder = 2;
        scene.add(m);
        return m;
      };
      marks.push({ plane: mk(hintGeo.plane), dot: mk(hintGeo.dot), ring: mk(hintGeo.ring) });
    }
  }
  sides.forEach((parts, i) => { const m = new THREE.Mesh(bake(parts), new THREE.MeshStandardMaterial({ color: sq[i], roughness: 0.6 })); m.receiveShadow = true; scene.add(m); });
  // sparks
  const sparks = makeSparks(scene);
  // pieces on the board, keyed "r,c"
  let pieces = new Map(), first = true, flipped = null;
  const anims = [];
  let grab = null; // the piece under the finger
  const key0 = (r, c) => `${r},${c}`;

  function place(p, r, c) { p.position.copy(at(r, c)); p.userData.r = r; p.userData.c = c; }
  function spawn(type, color, r, c, pop) {
    const p = makePiece(type, color);
    place(p, r, c);
    if (type === 'n') p.rotation.y = color === (flipped ? 'b' : 'w') ? 0.35 : Math.PI - 0.35; // side on, so you always see a horse
    if (pop) { p.scale.setScalar(0.01); anims.push({ p, t: 0, dur: 0.35, kind: 'pop' }); }
    scene.add(p);
    return p;
  }

  // show a position. list: [{ r, c, type, color }], hint: { path: [[r, c], …] } for the piece that just moved
  let taps = {};
  function set({ list, marks: mk = {}, flip = false, hint = null }) {
    st.dirty = 3; taps = mk;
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
        const held = p.userData.held; p.userData.held = false;
        if (theme === 'chess') for (let k = anims.length - 1; k >= 0; k--) if (anims[k].p === p) anims.splice(k, 1);
        anims.push({ p, t: 0, kind: 'move', pts: theme === 'chess' ? [p.position.clone().setY(0), at(x.r, x.c)] : path.map(([r, c]) => at(r, c)), seg: held ? 0.08 : theme === 'chess' ? 0.19 : 0.32, high: held ? 0.1 : p.userData.type === 'n' ? 0.9 : theme === 'chess' ? 0.22 : 0.45, promote: p.userData.type !== x.type ? x : null });
        p.userData.r = x.r; p.userData.c = x.c;
        next.set(key0(x.r, x.c), p);
      }
      // captured pieces: lifted, shrunk, gone in a burst
      gone.forEach((p, i) => anims.push({ p, t: theme === 'chess' ? -0.1 : -0.15 - i * 0.12, dur: theme === 'chess' ? 0.28 : 0.45, kind: 'die' }));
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
        else if (on(mk.pre, r, c)) { col = '#e5533d'; op = 0.62; }
        else if (on(mk.vias, r, c)) { col = '#ffffff'; op = 0.3; }
        else if (on(mk.last, r, c)) { col = '#f6f669'; op = 0.42; }
        m.plane.visible = !!col;
        if (col) { pl.color.set(col); pl.opacity = op; }
        m.dot.visible = on(mk.dests, r, c) && !on(mk.caps, r, c);
        m.ring.visible = on(mk.caps, r, c);
        if (m.dot.visible) { m.dot.material.color.set('#000000'); m.dot.material.opacity = 0.32; }
        if (m.ring.visible) { m.ring.material.color.set('#d01818'); m.ring.material.opacity = 0.75; }
      }
    }
    for (const p of pieces.values()) {
      const r = p.userData.r, c = p.userData.c;
      p.userData.lift = mk.sel && mk.sel[0] === r && mk.sel[1] === c ? 0.22 : 0;
      p.userData.ring.visible = (theme !== 'chess' && on(mk.can, r, c)) || !!p.userData.lift;
    }
  }


  // Slanted, like sitting at the board: steep enough to see every square, low enough to see what each piece is.
  // The distance is measured, not guessed: as close as it can be with the whole frame and the far pieces inside.
  const TILT = theme === 'chess' ? 0.93 : 1.08;
  function fitCamera() {
    const v = new THREE.Vector3(), dir = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)), eye = new THREE.Vector3();
    const E = half + 0.5, top = theme === 'chess' ? 1.7 : 0.4;
    const pts = [[-E, 0, E], [E, 0, E], [-half, top, -half], [half, top, -half], [-E, 0, -E], [E, 0, -E]];
    let lo = n * 0.8, hi = n * 12, mid = 0;
    const place2 = (d, z) => { eye.copy(dir).multiplyScalar(d); camera.position.set(0, eye.y, eye.z + z); camera.lookAt(0, 0, z); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); };
    const box = () => { let x = 0, a = 9, b = -9; for (const p of pts) { v.set(...p).project(camera); x = Math.max(x, Math.abs(v.x)); a = Math.min(a, v.y); b = Math.max(b, v.y); } return { x, a, b }; };
    for (let i = 0; i < 18; i++) {
      const d = (lo + hi) / 2; place2(d, mid);
      const q = box(); mid -= ((q.a + q.b) / 2) * d * 0.25; // keep it in the middle, top to bottom
      if (q.x > 0.995 || (q.b - q.a) / 2 > 0.96) lo = d; else hi = d;
    }
    place2(hi, mid);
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
    // the picked-up piece floats
    let moving = anims.length > 0;
    for (const p of pieces.values()) {
      if (anims.some((a) => a.p === p && a.kind === 'move')) continue;
      if (p === grab?.p && grab.on) { // following the finger
        const k = Math.min(1, dt * 30); p.position.x += (grab.x - p.position.x) * k; p.position.z += (grab.z - p.position.z) * k; p.position.y += (0.55 - p.position.y) * k; moving = true; continue;
      }
      if (theme === 'chess') { const h = at(p.userData.r, p.userData.c), dx = h.x - p.position.x, dz = h.z - p.position.z; if (Math.hypot(dx, dz) > 0.004) { const k = Math.min(1, dt * 18); p.position.x += dx * k; p.position.z += dz * k; moving = true; } }
      const gap = (p.userData.lift || 0) - p.position.y;
      if (Math.abs(gap) > 0.002) { p.position.y += gap * Math.min(1, dt * 12); moving = true; }
    }
    if (sparks.update(dt)) moving = true;
    return moving; // nothing moving: the picture stays as it is and the phone rests
  });

  // Taps. In a slanted view a tall piece covers part of the square behind it, so one touch can mean two squares:
  // the square on the board under the finger, or the piece whose head is there. Whichever one makes sense wins.
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function squareAt(e) {
    const box = st.el.getBoundingClientRect();
    ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(ndc, camera);
    let floor2 = null;
    if (ray.ray.intersectPlane(ground, spot)) {
      const r = Math.round(spot.z + off), c = Math.round(spot.x + off);
      if (r >= 0 && c >= 0 && r < n && c < n) floor2 = [r, c];
    }
    let o = ray.intersectObjects([...pieces.values()], true)[0]?.object;
    while (o && o.userData.r == null) o = o.parent;
    const piece = o ? [o.userData.r, o.userData.c] : null;
    const has = (list, q) => q && list?.some(([a, b]) => a === q[0] && b === q[1]);
    const goal = (q) => has(taps.dests, q) || has(taps.caps, q) || has(taps.vias, q);
    const pick = (goal(floor2) && floor2) || (goal(piece) && piece) || (has(taps.can, piece) && piece) || (has(taps.can, floor2) && floor2) || piece || floor2;
    return pick;
  }
  // Chess: of everything that makes sense to touch now (your pieces, and where the picked-up one can go), the one that
  // LOOKS closest to the finger. Pieces count by the middle of their body, squares by their centre, so a tall king
  // never swallows a touch meant for the pawn behind it, and a touch just beside a square still counts.
  const TALL = { p: 0.93, r: 1.05, n: 1.25, b: 1.38, q: 1.48, k: 1.77 };
  function chessAt(e) {
    const box = st.el.getBoundingClientRect(), px = (q, y) => { const v = at(...q).setY(y).project(camera); return [box.left + (v.x * 0.5 + 0.5) * box.width, box.top + (0.5 - v.y * 0.5) * box.height]; };
    const far = (q, y) => { const [x, z] = px(q, y); return Math.hypot(e.clientX - x, e.clientY - z); };
    const mid = (q) => (TALL[pieces.get(key0(...q))?.userData.type] || 0) * 0.5;
    const one = Math.abs(px([4, 1], 0)[0] - px([4, 0], 0)[0]); // a square's width on screen
    let best = null, d = one * 0.95;
    const tryIt = (q, dist) => { if (dist < d) { d = dist; best = q; } };
    if (taps.sel) for (const q of taps.dests || []) tryIt(q, Math.min(far(q, 0), far(q, mid(q))) - one * 0.22);
    for (const q of taps.can || []) tryIt(q, Math.min(far(q, mid(q)), far(q, 0) + one * 0.15));
    return best || squareAt(e);
  }
  if (!onPress) st.onTap((e) => { const q = squareAt(e); if (q) onTap?.(...q); });
  else {
    // chess: everything happens as the finger comes down; a piece can be dragged as well
    const over = (e) => { const b = st.el.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(ground, spot); };
    st.el.style.touchAction = 'none';
    st.el.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      const q = chessAt(e); if (!q) return;
      if (!onPress(...q)) return;
      grab = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, p: pieces.get(key0(...q)) }; st.el.setPointerCapture?.(e.pointerId);
    });
    st.el.addEventListener('pointermove', (e) => {
      if (grab?.id !== e.pointerId || !grab.p) return;
      if (!grab.on && Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0) < 10) return;
      if (!pieces.has(key0(grab.p.userData.r, grab.p.userData.c)) || !over(e)) return;
      if (!grab.on) { grab.on = true; grab.dx = 0; }
      grab.x = Math.max(-half, Math.min(half, spot.x)); grab.z = Math.max(-half, Math.min(half, spot.z)); st.dirty = 3;
    });
    const up = (e) => {
      if (grab?.id !== e.pointerId) return;
      const was = grab; grab = null; st.dirty = 3;
      if (e.type !== 'pointerup') return;
      if (!was.on) return onLetGo?.();
      const r = Math.round(was.z + off), c = Math.round(was.x + off);
      was.p.userData.held = true;
      if (r >= 0 && c >= 0 && r < n && c < n) onDrop?.(r, c);
      was.p.userData.held = false;
    };
    st.el.addEventListener('pointerup', up); st.el.addEventListener('pointercancel', up);
  }
  return { set, stage: st, selNow: () => taps.sel, screen: (r, c, y = 0) => { const v = at(r, c).setY(y).project(camera), b = st.el.getBoundingClientRect(); return [b.left + (v.x * 0.5 + 0.5) * b.width, b.top + (0.5 - v.y * 0.5) * b.height]; } };
}
