// 3D Tanks: a strip of countryside seen from the side, like a diorama. The ground is a slab you see in
// cross-section (grass on top, layers of earth below) and every blast carves a real crater in it.
// Two modelled tanks sit on the slope and turn their barrels; shells fly with a smoke trail, then a
// fireball, flying dirt and a shake. Clouds drift with the wind. The rules and the shell physics stay in
// the game (tanks/physics.js): this view flies the very same path the server did.
import { THREE, createStage, canvasTexture, glowTexture } from '/versusx/three-kit.js';
import { fly, groundAt, W, H, COLS, COL_W, WEAPONS } from '/versusx/games/tanks/physics.js';

const S = 0.02; // 3D units per game pixel: the field is 19.2 wide
const D = 2.2; // half the depth of the ground slab
const to3 = (x, y, z = 0) => new THREE.Vector3((x - W / 2) * S, y * S, z);
const PIVOT = 14; // the barrel turns 14 px above the ground: where the server's shells start
const COLORS = { me: '#2f7de1', them: '#d64545' };

export async function createTanks3d(host) {
  const st = await createStage(host, { fov: 38 });
  if (!st) return null;
  const { scene, camera } = st;
  st.renderer.toneMappingExposure = 1.0;

  // ---------- sky, sun, far hills, clouds ----------
  scene.background = canvasTexture(16, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3d7fd6'); g.addColorStop(0.55, '#8cc0ef'); g.addColorStop(1, '#f4dcb0');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog('#bcd6ee', 26, 70);
  scene.add(new THREE.HemisphereLight('#dceeff', '#5a4a30', 1.1));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
  sun.position.set(-8, 14, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 9, bottom: -2, near: 1, far: 50 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const glow = glowTexture();
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#fff3c4', transparent: true, depthWrite: false, fog: false }));
  sunDisc.position.set(-14, 15, -40); sunDisc.scale.setScalar(16);
  scene.add(sunDisc);
  const hills = (col, top, seed) => canvasTexture(1024, 256, (x, w, h) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, h);
    for (let u = 0; u <= w; u += 8) x.lineTo(u, h * top + Math.sin(u * 0.006 + seed) * h * 0.16 + Math.sin(u * 0.019 + seed * 3) * h * 0.07);
    x.lineTo(w, h); x.fill();
  });
  for (const [col, top, z, y, seed] of [['#9bb7cf', 0.25, -38, 2.5, 1], ['#6f9a6a', 0.45, -22, 0.6, 4]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 22), new THREE.MeshBasicMaterial({ map: hills(col, top, seed), transparent: true, depthWrite: false }));
    m.position.set(0, y + 5, z);
    scene.add(m);
  }
  const cloudTex = canvasTexture(256, 128, (x, w, h) => {
    for (let i = 0; i < 9; i++) {
      const cx = w * (0.2 + Math.random() * 0.6), cy = h * (0.45 + Math.random() * 0.25), r = 22 + Math.random() * 26;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    }
  });
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.9, depthWrite: false }));
    c.position.set(-30 + i * 9 + Math.random() * 4, 9 + Math.random() * 4, -14 - Math.random() * 10);
    c.scale.set(8 + Math.random() * 5, 4 + Math.random() * 2, 1);
    scene.add(c);
    return c;
  });

  // ---------- the ground: a slab with grass on top and layers of earth in front ----------
  // one column per terrain column (+ the two ends); top surface, front face, back face
  const N = COLS + 2;
  const xsAt = (i) => (i === 0 ? 0 : i === N - 1 ? W : (i - 1) * COL_W + COL_W / 2);
  // front face, from the top edge down: a grass lip, then bands of earth, darker the deeper they go
  const BANDS = [(h) => h, (h) => h - 0.2, (h) => h * 0.78, (h) => h * 0.6, (h) => h * 0.42, (h) => h * 0.22, () => -0.6];
  const geo = new THREE.BufferGeometry();
  const verts = N * 2 + N * BANDS.length; // top (back & front edge) + front face rows (+ the very bottom)
  const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2, b = a + 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const F = N * 2, FR = BANDS.length;
  for (let i = 0; i < N - 1; i++) for (let r = 0; r < FR - 1; r++) { const a = F + i * FR + r, b = a + FR; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  ground.receiveShadow = true;
  scene.add(ground);
  const grass = new THREE.Color('#5aa33c'), grass2 = new THREE.Color('#3f8a2c'), soil = new THREE.Color('#8a5a33'), deep = new THREE.Color('#4a2f1c');
  const BAND_COLS = [null, soil, new THREE.Color('#a06c3e'), new THREE.Color('#7a4c2a'), new THREE.Color('#946238'), new THREE.Color('#5e3b22'), deep.clone().multiplyScalar(0.8)];
  const tint = Array.from({ length: N }, () => 0.9 + Math.random() * 0.2);
  function buildGround(terrain) {
    for (let i = 0; i < N; i++) {
      const x = xsAt(i), h = groundAt(terrain, Math.min(W - 0.01, x)) * S, X = (x - W / 2) * S;
      const k = tint[i];
      pos.set([X, h, -D, X, h, D], i * 6);
      const gc = grass.clone().lerp(grass2, (i % 7) / 14).multiplyScalar(k);
      col.set([gc.r, gc.g, gc.b, gc.r, gc.g, gc.b], i * 6);
      // front face: from the top edge down (grass lip, earth, darker deep earth), then the bottom
      let prev = Infinity;
      for (let r = 0; r < FR; r++) {
        const v = F + i * FR + r, y = Math.min(prev, Math.max(-0.6, BANDS[r](h)));
        prev = y;
        pos.set([X, y, D], v * 3);
        const c = r === 0 ? gc : (BAND_COLS[r] || deep).clone().multiplyScalar(k);
        col.set([c.r, c.g, c.b], v * 3);
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  // the land around the strip: a plain behind and below so the slab never floats in the sky
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(160, 100), new THREE.MeshStandardMaterial({ color: '#6c9a4c', roughness: 1 }));
  plain.rotation.x = -Math.PI / 2; plain.position.set(0, -0.6, -18);
  plain.receiveShadow = true;
  scene.add(plain);

  // a few trees on the back edge of the ground, riding the terrain
  const trees = [];
  const trunkM = new THREE.MeshStandardMaterial({ color: '#5a3b22', roughness: 0.9 }), leafM = new THREE.MeshStandardMaterial({ color: '#2f6e2a', roughness: 0.85 });
  for (let i = 0; i < 9; i++) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 6), trunkM); trunk.position.y = 0.2;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 7), leafM); top.position.y = 0.75;
    const top2 = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 7), leafM); top2.position.y = 1.1;
    for (const m of [trunk, top, top2]) m.castShadow = true;
    t.add(trunk, top, top2);
    t.userData.x = 40 + (i / 8) * (W - 80) + (Math.random() - 0.5) * 50;
    t.position.z = -D + 0.35 + Math.random() * 0.5;
    t.scale.setScalar(0.8 + Math.random() * 0.6);
    scene.add(t);
    trees.push(t);
  }

  // ---------- the tanks ----------
  function makeTank(color) {
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: '#23272b', roughness: 0.8 });
    const steel = new THREE.MeshStandardMaterial({ color: '#8a9096', roughness: 0.4, metalness: 0.7 });
    // tracks: a long rounded block each side, with road wheels
    for (const z of [-0.2, 0.2]) {
      const track = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.6, 4, 10), dark);
      track.rotation.z = Math.PI / 2; track.position.set(0, 0.075, z); track.scale.z = 1.25;
      body.add(track);
      for (let k = 0; k < 5; k++) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12), steel);
        wh.rotation.x = Math.PI / 2; wh.position.set(-0.28 + k * 0.14, 0.07, z + Math.sign(z) * 0.02);
        body.add(wh);
      }
    }
    // hull with a sloped front
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.42, 0); hullShape.lineTo(0.42, 0); hullShape.lineTo(0.36, 0.12); hullShape.lineTo(-0.38, 0.12); hullShape.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }), paint);
    hull.position.set(0, 0.11, -0.18);
    body.add(hull);
    // turret: a rounded dome, and the barrel on a pivot
    const turret = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint);
    turret.scale.set(1.15, 0.8, 1); turret.position.y = 0.24;
    body.add(turret);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), dark);
    hatch.position.set(-0.04, 0.37, 0.03);
    body.add(hatch);
    const pivot = new THREE.Group();
    pivot.position.y = PIVOT * S;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.5, 12), steel);
    barrel.rotation.z = -Math.PI / 2; barrel.position.x = 0.3;
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 12), dark);
    muzzle.rotation.z = -Math.PI / 2; muzzle.position.x = 0.53;
    pivot.add(barrel, muzzle);
    g.add(pivot);
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    g.scale.setScalar(tankScale()); // larger than life, so they read on a phone (as in the 2D version)
    // name and health, drawn on a little card above the tank
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 80;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    label.scale.set(1.15, 0.36, 1); label.position.y = 0.78; label.renderOrder = 5;
    g.add(label);
    return { g, body, pivot, cv, tex, label, recoil: 0, key: '' };
  }
  function drawLabel(t, name, hp, turn) {
    const key = `${name}|${hp}|${turn}`;
    if (t.key === key) return;
    t.key = key;
    const x = t.cv.getContext('2d');
    x.clearRect(0, 0, 256, 80);
    x.fillStyle = turn ? 'rgba(20,117,225,.92)' : 'rgba(15,33,46,.78)';
    x.beginPath(); x.roundRect(8, 4, 240, 72, 16); x.fill();
    x.fillStyle = '#fff'; x.font = '800 28px Inter, Arial, sans-serif'; x.textAlign = 'center';
    x.fillText(name.slice(0, 12), 128, 36);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.roundRect(28, 48, 200, 14, 7); x.fill();
    x.fillStyle = hp > 50 ? '#2fd067' : hp > 25 ? '#f2b705' : '#e53935';
    x.beginPath(); x.roundRect(28, 48, Math.max(0, (200 * hp) / 100), 14, 7); x.fill();
    t.tex.needsUpdate = true;
  }
  const tanks = {};

  // ---------- aiming guide, shells, trails, blasts ----------
  const DOTS = 26;
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DOTS * 3), 3));
  dotGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(DOTS * 3), 3));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: 0.2, map: glow, vertexColors: true, transparent: true, depthWrite: false }));
  dots.frustumCulled = false; dots.renderOrder = 4;
  scene.add(dots);

  const shellM = new THREE.MeshStandardMaterial({ color: '#2b2b2b', metalness: 0.6, roughness: 0.4 });
  const shells = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), shellM);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffb35a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(0.55); m.add(halo);
    m.visible = false; scene.add(m);
    return m;
  });

  // puffs: smoke, dust, fire, flying dirt (one pool of sprites)
  const puffs = Array.from({ length: 140 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s);
    return { s, life: 0 };
  });
  let nextPuff = 0;
  function puff(at, { color = '#cccccc', size = 0.3, grow = 1, life = 0.8, v = [0, 0.4, 0], gravity = 0, add = false, opacity = 0.8 }) {
    const p = puffs[nextPuff]; nextPuff = (nextPuff + 1) % puffs.length;
    Object.assign(p, { life, max: life, size, grow, v: new THREE.Vector3(...v), gravity, opacity });
    p.s.position.copy(at);
    p.s.material.color.set(color);
    p.s.material.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.s.visible = true;
  }
  const flash = new THREE.PointLight('#ffb050', 0, 8, 1.6);
  scene.add(flash);
  const nums = []; // damage numbers rising off the tanks
  function damageNumber(at, n) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const x = cv.getContext('2d');
    x.font = '900 48px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.lineWidth = 8; x.strokeStyle = '#3a0a0a'; x.fillStyle = '#ff5a4a';
    x.strokeText(`-${n}`, 64, 48); x.fillText(`-${n}`, 64, 48);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    s.scale.set(1.1, 0.55, 1); s.position.copy(at); s.renderOrder = 6;
    scene.add(s);
    nums.push({ s, life: 1.6 });
  }

  // ---------- state ----------
  let view = { terrain: null, tanks: [], hp: {}, names: {}, you: null, turn: null, wind: 0, aim: {}, guide: null };
  let anim = null; // the shot or drive being played
  let shake = 0;
  let groundKey = '';
  // bigger on a phone, so you can tell at a glance who is where
  let narrow = false;
  const tankScale = () => (narrow ? 2.15 : 1.6);
  let focus = null; // where the camera closes in: { x, y, zoom } (1 = the whole field)
  const camBase = { pos: new THREE.Vector3(0, 4.6, 17), look: new THREE.Vector3(0, 3, 0) };
  const camPos = camBase.pos.clone(), camLook = camBase.look.clone();
  st.onFit = (w, h) => {
    // frame the whole field (a little wider than it) whatever the screen's shape
    const half = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    // measured at the front edge of the ground (the nearest part). On a wide screen the power bar takes ~70 px on
    // the right; on a phone it sits in the grass below the field, so the field gets the full width
    const aspect = w / h;
    narrow = w < 560;
    const bar = narrow ? 0 : Math.min(0.3, 70 / w), need = (narrow ? 9.75 : 10.1) / (1 - bar);
    const dist = Math.max(D + need / (half * aspect), D + 5.2 / half);
    const right = (dist - D) * half * aspect * bar;
    camBase.pos.set(right, 3.2 + dist * 0.1, dist);
    camBase.look.set(right, narrow ? 1.7 : 2.9, 0);
    for (const t of Object.values(tanks)) t.g.scale.setScalar(tankScale());
    camPos.copy(camBase.pos); camLook.copy(camBase.look);
    camera.position.copy(camPos); camera.lookAt(camLook);
  };
  st.fit();

  function placeTank(t, side, gx, gy, terrain) {
    const slope = Math.atan2(groundAt(terrain, Math.min(W - 1, gx + 14)) - groundAt(terrain, Math.max(0, gx - 14)), 28);
    t.g.position.copy(to3(gx, gy, 0.15));
    t.body.rotation.z = slope;
  }

  function setGround(terrain) {
    const key = terrain.join(',');
    if (key === groundKey) return;
    groundKey = key;
    buildGround(terrain);
    for (const tr of trees) tr.position.y = groundAt(terrain, Math.max(0, Math.min(W - 1, tr.userData.x))) * S - 0.05, tr.position.x = (tr.userData.x - W / 2) * S;
  }

  function showGuide(g) {
    const p = dotGeo.attributes.position, c = dotGeo.attributes.color;
    if (!g || !view.terrain) { dots.visible = false; return; }
    dots.visible = true;
    const a = (g.angle * Math.PI) / 180, pw = g.power / 100;
    const f = fly(view.terrain, [], g.x0, g.y0, Math.cos(a) * 620 * pw, Math.sin(a) * 620 * pw, 0);
    for (let i = 0; i < DOTS; i++) {
      const pt = f.path[Math.min(f.path.length - 1, 3 + i * 3)];
      p.setXYZ(i, (pt[0] - W / 2) * S, pt[1] * S, 0.15);
      const k = Math.max(0, 1 - i / DOTS) * (i * 3 + 3 < f.path.length ? 1 : 0);
      c.setXYZ(i, k, k * 0.95, k * 0.8);
    }
    p.needsUpdate = c.needsUpdate = true;
  }

  function sync() {
    if (!view.terrain || anim) return;
    setGround(view.terrain);
    for (const t of view.tanks) {
      const tk = (tanks[t.side] ||= (() => { const n = makeTank(t.side === view.you ? COLORS.me : COLORS.them); scene.add(n.g); return n; })());
      placeTank(tk, t.side, t.x, t.y, view.terrain);
      drawLabel(tk, view.names[t.side] || '', view.hp[t.side] ?? 100, view.turn === t.side);
    }
    showGuide(view.guide);
  }

  // ---------- playing a shot: turn the barrel, fire, fly, blast, settle ----------
  // Shots and drives play one after another: one that arrives while another is still on screen waits for
  // it (the other player can fire before your shell has landed), so nothing is cut off half way.
  const queue = [];
  let lastFrame = performance.now();
  function endAnim(a) {
    focus = null;
    if (anim === a) anim = null;
    const next = queue.shift();
    if (next) next(); // start the next one first, so busy() stays true while it plays
    a.done?.();
  }
  // if the screen stops drawing (phone locked, app in the background) the game must not wait for it:
  // jump to the end, but only when frames really stopped (a slow phone just takes longer)
  function watchdog(a) {
    setTimeout(function check() {
      if (anim !== a) return;
      if (performance.now() - lastFrame > 800) finishNow(a);
      else setTimeout(check, 500);
    }, 1500);
  }
  function playShot(shot, after, { onImpact, done }) {
    const paths = shot.shells.map((s) => fly(shot.before.terrain, shot.before.tanks, shot.x0, shot.y0, s.vx, s.vy, shot.wind, { from: shot.side }).path);
    const longest = Math.max(...paths.map((p) => p.length));
    const target = (Math.atan2(shot.shells[0].vy, shot.shells[0].vx) * 180) / Math.PI;
    const start = view.aim[shot.side] ?? target;
    const radius = WEAPONS[shot.weapon].radius;
    setGround(shot.before.terrain);
    for (const t of shot.before.tanks) if (tanks[t.side]) placeTank(tanks[t.side], t.side, t.x, t.y, shot.before.terrain);
    dots.visible = false;
    const a = anim = { t: 0, phase: 'turn', paths, longest, target, start, radius, shot, after, onImpact, done, impact: 0 };
    watchdog(a);
  }
  // jump to the end of a shot or drive: the new ground, the tanks in place, nothing in the air
  function finishNow(a) {
    for (const sh of shells) sh.visible = false;
    if (a.phase && a.phase !== 'boom') { a.onImpact?.(); }
    anim = null;
    sync();
    endAnim(a);
  }

  function stepShot(a, dt) {
    a.t += dt;
    const tk = tanks[a.shot.side];
    if (a.phase === 'turn') {
      const k = Math.min(1, a.t / 0.35);
      view.aim[a.shot.side] = a.start + (a.target - a.start) * k;
      if (k >= 1) {
        a.phase = 'fly'; a.t0 = a.t;
        tk.recoil = 1;
        const r = (a.target * Math.PI) / 180, m = to3(a.shot.x0 + Math.cos(r) * 30, a.shot.y0 + Math.sin(r) * 30, 0.15);
        puff(m, { color: '#ffd27a', size: 0.5, grow: 2.2, life: 0.12, add: true, opacity: 1 });
        for (let i = 0; i < 6; i++) puff(m, { color: '#d8d8d8', size: 0.2, grow: 3, life: 0.9, v: [Math.cos(r) * 0.8 + (Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4] });
        flash.position.copy(m); flash.intensity = 6;
      }
      return;
    }
    if (a.phase === 'fly') {
      const i = Math.floor((a.t - a.t0) * 60); // one path point per 1/60 s, as the 2D version
      let lead = null;
      a.paths.forEach((p, k) => {
        const s = shells[k];
        if (i >= p.length) { s.visible = false; return; }
        const pt = p[i];
        s.visible = true; s.position.copy(to3(pt[0], pt[1], 0.15));
        if (Math.random() < 0.8) puff(s.position, { color: '#e6e6e6', size: 0.12, grow: 2.2, life: 0.9, v: [0, 0.15, 0], opacity: 0.55 });
        lead ||= s.position;
      });
      // the camera chases the shell, close on a phone
      if (lead) focus = { x: lead.x, y: lead.y, zoom: narrow ? 0.62 : 0.86 };
      if (i < a.longest) return;
      for (const s of shells) s.visible = false;
      a.phase = 'boom'; a.impact = a.t;
      setGround(a.after.terrain);
      const hits = a.shot.hits.filter((h) => h.hit !== 'off');
      // and closes in on where it lands
      if (hits.length) focus = { x: hits.reduce((n, h) => n + (h.x - W / 2) * S, 0) / hits.length, y: hits[0].y * S + 0.5, zoom: narrow ? 0.45 : 0.72 };
      for (const h of hits) {
        const at = to3(h.x, h.y, 0.15), r = a.radius * S;
        puff(at, { color: '#ffcf6a', size: r * 1.2, grow: 3.2, life: 0.35, add: true, opacity: 1 });
        puff(at, { color: '#ff7a2a', size: r, grow: 3.8, life: 0.55, add: true, opacity: 0.9, v: [0, 0.5, 0] });
        for (let k = 0; k < 18; k++) puff(at, { color: '#6b4a2e', size: 0.1 + Math.random() * 0.08, life: 0.8 + Math.random() * 0.5, v: [(Math.random() - 0.5) * 6, 2 + Math.random() * 4.5, (Math.random() - 0.5) * 2], gravity: 9, opacity: 1 });
        for (let k = 0; k < 8; k++) puff(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * r, Math.random() * r * 0.5, 0)), { color: '#5d5d5d', size: r * 0.6, grow: 2.5, life: 1.6 + Math.random(), v: [(Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.5, 0], opacity: 0.6 });
        flash.position.copy(at).add(new THREE.Vector3(0, 0.5, 1)); flash.intensity = 30;
      }
      if (hits.length) shake = 0.35 + a.radius / 140;
      for (const [side, n] of Object.entries(a.shot.damage)) {
        const t = a.after.tanks.find((x) => x.side === side);
        if (n > 0 && t) damageNumber(to3(t.x, t.y + 70, 0.4), n);
      }
      a.onImpact?.();
      return;
    }
    // boom: the tanks drop onto what's left of the ground, then the camera settles back
    const k = Math.min(1, (a.t - a.impact) / 0.5), e = k * k;
    for (const b of a.shot.before.tanks) {
      const af = a.after.tanks.find((x) => x.side === b.side) || b;
      if (tanks[b.side]) placeTank(tanks[b.side], b.side, af.x, b.y + (af.y - b.y) * e, a.after.terrain);
    }
    if (a.t - a.impact > 1.15) focus = null; // back out to the whole field
    if (a.t - a.impact > 1.5) endAnim(a);
  }

  // driving: roll along the ground to the new place, kicking up dust
  function playDrive(d, done) {
    dots.visible = false;
    const a = anim = { drive: d, t: 0, done };
    watchdog(a);
  }
  function stepDrive(a, dt) {
    a.t += dt;
    const k = Math.min(1, a.t / 0.7), e = k * k * (3 - 2 * k), d = a.drive;
    const px = d.from + (d.to - d.from) * e, py = groundAt(view.terrain, px);
    if (tanks[d.side]) placeTank(tanks[d.side], d.side, px, py, view.terrain);
    if (Math.random() < 0.6) puff(to3(px - Math.sign(d.to - d.from) * 18, py + 2, 0.3), { color: '#b89a72', size: 0.18, grow: 2.5, life: 0.7, v: [-Math.sign(d.to - d.from) * 0.6, 0.3, 0.2], opacity: 0.6 });
    if (k >= 1 && a.t > 0.9) endAnim(a);
  }

  // ---------- every frame ----------
  st.frame((dt, now) => {
    lastFrame = performance.now();
    if (anim?.phase) stepShot(anim, dt);
    else if (anim?.drive) stepDrive(anim, dt);
    // barrels: each tank points where it aims (yours follows your finger), with a kick when it fires
    for (const [side, tk] of Object.entries(tanks)) {
      const ang = view.aim[side] ?? 45;
      tk.pivot.rotation.z = (ang * Math.PI) / 180;
      tk.recoil = Math.max(0, tk.recoil - dt * 4);
      tk.pivot.position.x = -Math.cos((ang * Math.PI) / 180) * tk.recoil * 0.08;
      tk.label.material.opacity = anim?.phase === 'fly' ? 0.55 : 1;
    }
    for (const p of puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const k = 1 - p.life / p.max;
      p.v.y -= p.gravity * dt;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(p.size * (1 + (p.grow - 1) * k));
      p.s.material.opacity = p.opacity * (1 - k);
    }
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i];
      n.life -= dt;
      n.s.position.y += dt * 0.7;
      n.s.material.opacity = Math.min(1, n.life);
      if (n.life <= 0) { scene.remove(n.s); n.s.material.map.dispose(); n.s.material.dispose(); nums.splice(i, 1); }
    }
    flash.intensity *= Math.max(0, 1 - dt * 7);
    // clouds drift with the wind
    for (const c of clouds) { c.position.x += (view.wind / 60) * dt * 0.8 + dt * 0.05; if (c.position.x > 36) c.position.x = -36; if (c.position.x < -36) c.position.x = 36; }
    // the camera: the whole field, or closing in on a shell or a hit (never showing past the field's ends)
    const f = focus, z = f ? f.zoom : 1, edge = 9.9 * (1 - z);
    const fx = f ? Math.max(-edge, Math.min(edge, f.x)) : camBase.look.x, fy = f ? Math.max(1.2, f.y) : camBase.look.y;
    const ease = 1 - Math.exp(-dt * (f ? 5.5 : 3.2));
    camLook.lerp(new THREE.Vector3(fx, fy, 0), ease);
    camPos.lerp(new THREE.Vector3(f ? fx : camBase.pos.x, f ? fy + 0.4 + camBase.pos.z * 0.1 * z : camBase.pos.y, D + (camBase.pos.z - D) * z), ease);
    shake = Math.max(0, shake - dt * 1.2);
    camera.position.copy(camPos).add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    camera.lookAt(camLook);
    sunDisc.material.opacity = 0.9 + Math.sin(now) * 0.05;
  });

  // a finger position -> a point on the battlefield (game pixels)
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.15), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
  function fieldAt(e) {
    const r = st.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitP)) return null;
    return { x: hitP.x / S + W / 2, y: hitP.y / S };
  }

  return {
    set(v) { view = { ...view, ...v, aim: { ...view.aim, ...(v.aim || {}) } }; sync(); },
    guide(g) { view.guide = g; if (!anim) showGuide(g); },
    aim(side, angle) { view.aim[side] = angle; },
    shot(shot, after, cbs) { if (anim) queue.push(() => playShot(shot, after, cbs)); else playShot(shot, after, cbs); },
    drive(d, done) { if (anim) queue.push(() => playDrive(d, done)); else playDrive(d, done); },
    busy: () => !!anim,
    // a new game: drop whatever the last one was still playing, and frame the whole field at once
    reset() {
      anim = null; queue.length = 0; focus = null; shake = 0;
      for (const sh of shells) sh.visible = false;
      for (const p of puffs) { p.life = 0; p.s.visible = false; }
      for (const n of nums) n.life = 0;
      camPos.copy(camBase.pos); camLook.copy(camBase.look);
    },
    fieldAt,
    H,
  };
}
