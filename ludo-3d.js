// 3D Ludo: a thick wooden board printed with the classic Ludo layout, glossy pawns that hop square by square,
// captured pawns knocked back home, and two real dice that tumble when rolled. Rules stay in newgames.js.
import { THREE, createStage, neon, canvasTexture, makeSparks, ease, woodTexture, roomLights } from '/versusx/three-kit.js';

const P = (x, y, h = 0) => new THREE.Vector3(x - 7.5, h, y - 7.5); // board units (0..15) -> 3D
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
// which way up the die lies to show each number (faces of a BoxGeometry: +x, -x, +y, -y, +z, -z)
const FACES = [3, 4, 1, 6, 2, 5];
const UP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };

export async function createLudo(host, { svg, onRoll, onToken } = {}) {
  const st = await createStage(host, { fov: 34 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = new THREE.Color('#1a1714');
  roomLights(scene, { key: [-6, 14, 9], size: 10 });
  const tableTex = woodTexture('mid'); tableTex.repeat.set(5, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true;
  scene.add(floor);
  // the board and pawns turn so your own yard sits at the front left
  const world = new THREE.Group();
  scene.add(world);
  // the board: the drawn layout on top of a thick glossy slab with neon edges
  const top = await new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(canvasTexture(2048, 2048, (x, w, h) => x.drawImage(img, 0, 0, w, h)));
    img.onerror = () => ok(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  const side = new THREE.MeshPhysicalMaterial({ map: woodTexture('dark'), roughness: 0.35, clearcoat: 0.7 });
  const face = new THREE.MeshPhysicalMaterial({ map: top, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.6, 15.4), [side, side, face, side, side, side]);
  board.position.y = -0.3;
  board.receiveShadow = true; board.castShadow = true;
  world.add(board);
  // pawns
  const pawnGeo = new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.4, 0.08], [0.32, 0.12], [0.22, 0.2], [0.14, 0.46], [0.2, 0.5], [0.12, 0.54], [0, 0.54]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
  const headGeo = new THREE.SphereGeometry(0.2, 24, 16);
  const ringGeo = new THREE.TorusGeometry(0.46, 0.035, 8, 48);
  // pawns you can move: a thin soft ring at the foot that breathes, and a gentle lift
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
  const mats = new Map();
  const matFor = (col) => {
    if (!mats.has(col)) mats.set(col, new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.18, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 }));
    return mats.get(col);
  };
  const pawns = new Map(); // "side:i" -> group
  function makePawn(col) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(pawnGeo, matFor(col)); body.castShadow = true;
    const head = new THREE.Mesh(headGeo, matFor(col)); head.position.y = 0.66; head.castShadow = true;
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; ring.visible = false;
    g.add(body, head, ring);
    g.userData.ring = ring;
    return g;
  }
  // the dice: rounded red cubes with white pips carved into the faces (a soft shadow inside each pip)
  const pipTex = (n) => canvasTexture(256, 256, (x) => {
    const bg = x.createRadialGradient(110, 100, 20, 128, 128, 190);
    bg.addColorStop(0, '#e2353d'); bg.addColorStop(1, '#b51d26');
    x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
    for (const [a, b] of PIPS[n]) {
      const cx = 64 + a * 64, cy = 64 + b * 64;
      x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(cx, cy, 23, 0, Math.PI * 2); x.fill(); // the hollow
      const g = x.createRadialGradient(cx + 5, cy + 6, 2, cx, cy, 21);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#f1ece4'); g.addColorStop(1, '#bfb8ad');
      x.fillStyle = g; x.beginPath(); x.arc(cx + 1.5, cy + 1.5, 20, 0, Math.PI * 2); x.fill();
    }
  });
  // a cube with rounded edges: a finely divided box whose corners are pulled in onto small spheres
  function roundedBox(size, r, seg = 6) {
    const geo = new THREE.BoxGeometry(size, size, size, seg, seg, seg);
    const pos = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), h = size / 2 - r;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      c.set(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z)));
      v.sub(c).normalize().multiplyScalar(r).add(c);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }
  // two dice in the middle of the board (like the Ludo apps): thrown in from the front, they land on the centre
  const faceMats = FACES.map((n) => pipTex(n));
  const dieGeo = roundedBox(1.08, 0.17);
  const REST = 0.05; // resting height of a die's centre
  const dice = [-1, 1].map((sx) => {
    const d = new THREE.Mesh(dieGeo, faceMats.map((map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 })));
    d.castShadow = true;
    d.userData = { home: P(7.5 + sx * 0.66, 7.5, 0), face: 1, roll: null, yaw: (Math.random() - 0.5) * 0.6 };
    d.position.copy(d.userData.home).setY(REST);
    scene.add(d);
    return d;
  });
  const restQ = (d) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.userData.yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...UP[d.userData.face])));
  const DIE_AT = P(7.5, 7.5, 0.0);
  const dieGlow = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.62, 64), neon('#ffffff'));
  dieGlow.rotation.x = -Math.PI / 2; dieGlow.position.copy(DIE_AT).setY(0.02);
  scene.add(dieGlow);
  const dieTap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 3.4), new THREE.MeshBasicMaterial({ visible: false }));
  dieTap.position.copy(DIE_AT);
  scene.add(dieTap);
  const sparks = makeSparks(scene);
  let canRoll = false, shaking = 0;
  const walks = [];

  // s: { tokens: [{ key, x, y, col, can, side, i }], moving: { key, pts: [[x, y]…], captured: [keys] } | null,
  //      turn (quarter turns clockwise), canRoll, dieColor, face, rolled (true when a new roll just happened) }
  function set(s) {
    canRoll = s.canRoll;
    if (s.rolled || canRoll) shaking = 0;
    world.rotation.y = -((s.turn || 0) * Math.PI) / 2;
    dieGlow.visible = canRoll;
    dieGlow.material.color.set(s.dieColor);
    const seen = new Set();
    for (const t of s.tokens) {
      seen.add(t.key);
      let p = pawns.get(t.key);
      if (!p) { p = makePawn(t.col); p.position.copy(P(t.x, t.y)); world.add(p); pawns.set(t.key, p); }
      p.userData = { ...p.userData, side: t.side, i: t.i, can: t.can };
      p.userData.ring.visible = t.can;
      const hitBy = s.moving?.captured?.includes(t.key);
      if (s.moving?.key === t.key || hitBy) for (let k = walks.length - 1; k >= 0; k--) if (walks[k].p === p) { walks[k].p.position.copy(walks[k].pts.at(-1)); walks.splice(k, 1); }
      if (s.moving?.key === t.key) walks.push({ p, pts: s.moving.pts.map(([x, y]) => P(x, y)), t: 0, step: 0.26, hit: !!s.moving.captured?.length });
      // a captured pawn waits on the square until the attacker lands, then flies home
      else if (hitBy) { const end = s.moving.pts.at(-1); walks.push({ p, pts: [P(end[0], end[1]), P(t.x, t.y)], t: -0.26 * (s.moving.pts.length - 1), step: 0.6, high: 2.5 }); }
      else if (!walks.some((w) => w.p === p)) p.position.copy(P(t.x, t.y));
    }
    for (const [k, p] of pawns) if (!seen.has(k)) { world.remove(p); pawns.delete(k); }
    // a fresh roll: both dice are thrown, tumble and bounce, then land showing their numbers
    const faces = Array.isArray(s.face) ? s.face : [s.face, s.face];
    dice.forEach((d, i) => {
      const n = faces[i] || 1;
      if (s.rolled && faces[i]) {
        // thrown from the player's hand: it flies in, lands, bounces twice, rolls and settles
        const from = d.userData.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 + (i ? 1.5 : -1.5), 0, 3.2 + Math.random()));
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).normalize();
        d.userData.roll = { t: -i * 0.07, dur: 1.35 + Math.random() * 0.25, from, axis, speed: 16 + Math.random() * 8 };
        d.userData.face = n;
        d.userData.yaw = (Math.random() - 0.5) * 0.7;
      } else if (!d.userData.roll && d.userData.face !== n) { d.userData.face = n; d.quaternion.copy(restQ(d)); }
      // a die already used this turn sinks back and goes dim
      const used = !!s.used?.[i];
      d.userData.used = used;
      for (const m of d.material) m.color.set(used ? '#7d8a96' : '#ffffff');
    });
  }

  function fitCamera() {
    const aspect = camera.aspect || 1;
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * aspect);
    const d = Math.max(8.9 / Math.tan(hf), 9.4 / Math.tan(vf)) * 1.0;
    const tilt = 1.12;
    camera.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d + 0.6);
    camera.lookAt(0, -0.4, 0.7);
  }
  st.onFit = fitCamera;
  fitCamera();

  st.frame((dt, now) => {
    for (let i = walks.length - 1; i >= 0; i--) {
      const w = walks[i];
      w.t += dt;
      if (w.t < 0) { if (w.wait == null) { w.wait = 1; w.p.position.copy(w.pts[0]); } continue; }
      const segs = w.pts.length - 1, k = Math.min(1, w.t / (w.step * Math.max(1, segs)));
      const s = Math.min(segs - 1, Math.floor(k * segs)), u = ease(Math.min(1, k * segs - s));
      if (segs < 1) { walks.splice(i, 1); continue; }
      const A = w.pts[s], B = w.pts[s + 1];
      w.p.position.set(A.x + (B.x - A.x) * u, Math.sin(Math.PI * u) * (w.high || 0.45), A.z + (B.z - A.z) * u);
      if (k >= 1) {
        walks.splice(i, 1);
        w.p.position.copy(B);
        if (w.hit) sparks.burst(world.localToWorld(B.clone()), '#ff8a3d', 40);
      }
    }
    for (const p of pawns.values()) {
      if (p.userData.can && !walks.some((w) => w.p === p)) {
        p.position.y = 0.04 + (Math.sin(now * 3) + 1) * 0.04;
        p.userData.ring.scale.setScalar(1 + Math.sin(now * 3) * 0.06);
        p.userData.ring.material.opacity = 0.55 + (Math.sin(now * 3) + 1) * 0.2;
      } else if (!walks.some((w) => w.p === p)) p.position.y = 0;
    }
    for (const d of dice) {
      const r = d.userData.roll;
      if (r) {
        r.t += dt;
        if (r.t < 0) continue;
        const k = Math.min(1, r.t / r.dur);
        // slides in from the throw, slowing as it goes
        const slide = 1 - (1 - Math.min(1, k / 0.8)) ** 3;
        d.position.lerpVectors(r.from, d.userData.home, slide);
        // falls, lands, two smaller bounces, then stays down
        const hop = k < 0.3 ? 2.6 * (1 - (k / 0.3) ** 2) : k < 0.58 ? Math.sin((Math.PI * (k - 0.3)) / 0.28) * 0.75 : k < 0.76 ? Math.sin((Math.PI * (k - 0.58)) / 0.18) * 0.22 : 0;
        d.position.y = REST + hop;
        // tumbles fast in the air, slower on each bounce, then rolls over onto its face
        if (k < 0.72) d.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(r.axis, r.speed * (1 - k / 0.72) ** 1.4 * dt));
        else d.quaternion.slerp(restQ(d), Math.min(1, dt * 9));
        if (k >= 1) { d.quaternion.copy(restQ(d)); d.position.y = REST; d.userData.roll = null; }
      } else if (shaking > now) { // tapped: the dice jump up and rattle until the numbers are in
        d.position.y += (REST + 0.75 + Math.sin(now * 31 + d.userData.home.x * 9) * 0.13 - d.position.y) * Math.min(1, dt * 14);
        d.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(now * 5), 0.4, Math.cos(now * 7)).normalize(), 15 * dt));
      } else d.position.y = canRoll ? REST + (Math.sin(now * 2.4 + d.userData.home.x) + 1) * 0.06 : REST;
    }
    dieGlow.scale.setScalar(1 + Math.sin(now * 5) * 0.06);
  });

  st.onTap((e) => {
    const hit = st.pick(e, [dieTap, ...pawns.values()]);
    if (!hit) return;
    if (hit.object === dieTap) { if (canRoll) onRoll?.(); return; }
    let o = hit.object;
    while (o && o.userData.side == null) o = o.parent;
    if (o?.userData.can) onToken?.(o.userData.i);
  });
  return { set, shake() { shaking = performance.now() / 1000 + 20; canRoll = false; dieGlow.visible = false; } };
}
