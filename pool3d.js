// 3D 8-Ball, in the style of the big mobile pool games: a wooden room, a blue-cloth table with real pockets,
// shiny numbered balls that roll (their numbers turn as they go) and drop into the pockets, a wooden cue.
// Two cameras: low behind the cue ball while you aim (a chevron guide to the ghost ball), and overhead while
// the shot plays, for ball in hand, and to call the pocket for the 8. Rules and physics stay in the game
// screen (newgames.js); this view draws what it's told and turns finger positions into table positions.
import { THREE, createStage, canvasTexture, woodTexture, roomLights } from '/versusx/three-kit.js';
import { W, H, R, POCKETS } from '/versusx/games/pool/physics.js';

const S = 2.54 / W; // metres per table unit (a 2.54 m table)
const BR = R * S; // ball radius in metres
const COLORS = { 1: '#f5c518', 2: '#1e4fd1', 3: '#d32f2f', 4: '#6a1b9a', 5: '#f57c00', 6: '#2e7d32', 7: '#7b1f1f', 8: '#111111' };
// table units (x along the length, y across) -> 3D: the table's length runs up the screen, the break end nearest you
const to3 = (x, y, h = BR) => new THREE.Vector3((y - H / 2) * S, h, (W / 2 - x) * S);
const dir3 = (a) => new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));

function ballTexture(n) {
  return canvasTexture(512, 256, (x, w, h) => {
    const col = n === 0 ? '#f6f3ea' : COLORS[n > 8 ? n - 8 : n];
    if (n > 8) { x.fillStyle = '#f6f3ea'; x.fillRect(0, 0, w, h); x.fillStyle = col; x.fillRect(0, h * 0.27, w, h * 0.46); }
    else { x.fillStyle = col; x.fillRect(0, 0, w, h); }
    if (n === 0) { // the red dots on the cue ball
      x.fillStyle = '#c62828';
      for (const [u, v] of [[0.25, 0.5], [0.75, 0.5], [0.5, 0.12], [0.5, 0.88]]) { x.beginPath(); x.ellipse(u * w, v * h, 10, 10, 0, 0, 7); x.fill(); }
      return;
    }
    for (const u of [0.25, 0.75]) { // the number in a white circle, on both sides
      x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(u * w, h / 2, 46, 42, 0, 0, 7); x.fill();
      x.fillStyle = '#111111'; x.font = '800 54px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(n), u * w, h / 2 + 3);
      if (n === 6 || n === 9) { x.fillRect(u * w - 14, h / 2 + 30, 28, 4); } // which way up
    }
  });
}

export async function createPool3d(host) {
  const st = await createStage(host, { fov: 50 });
  if (!st) return null;
  st.renderer.toneMappingExposure = 0.9;
  const { scene, camera } = st;
  scene.background = new THREE.Color('#2a1b10');
  const key = roomLights(scene, { key: [0.6, 4.2, 0.8], size: 2.2, intensity: 1.6 });
  key.shadow.mapSize?.set?.(2048, 2048);
  const lamp = new THREE.SpotLight('#fff6e0', 26, 9, 0.85, 0.55, 1.6);
  lamp.position.set(0, 3.2, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  scene.add(lamp, lamp.target, new THREE.HemisphereLight('#ffe9cc', '#3a2414', 0.55));

  // ---------- the room: wooden plank walls and floor ----------
  const plank = woodTexture('dark'); plank.repeat.set(6, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.8; floor.receiveShadow = true;
  scene.add(floor);
  const wallTex = canvasTexture(1024, 512, (x, w, h) => {
    for (let i = 0; i < 12; i++) { const g = x.createLinearGradient(i * w / 12, 0, (i + 1) * w / 12, 0); g.addColorStop(0, '#4a3020'); g.addColorStop(0.5, '#5c3c27'); g.addColorStop(1, '#3e2819'); x.fillStyle = g; x.fillRect(i * w / 12, 0, w / 12, h); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i * w / 12, 0, 3, h); }
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 6 + Math.random() * 20); }
    x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, h * 0.42, w, 10);
  });
  for (const [px, pz, ry] of [[0, -3.5, 0], [-3, 0, Math.PI / 2], [3, 0, -Math.PI / 2], [0, 3.5, Math.PI]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 }));
    wall.position.set(px, 1.2, pz); wall.rotation.y = ry;
    scene.add(wall);
  }

  // ---------- the table ----------
  const PW = H * S, PL = W * S; // playing area: width (across) and length
  const RAIL = 0.07, WOOD = 0.11;
  // cloth: brushed blue felt with a faint printed logo, holes at the pockets
  const clothTex = canvasTexture(1024, 2048, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, h * 0.7);
    g.addColorStop(0, '#1d7fd0'); g.addColorStop(1, '#0d55a0');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,40' : '255,255,255'},${Math.random() * 0.05})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.save(); x.translate(w / 2, h / 2); x.rotate(-Math.PI / 2);
    x.font = '900 150px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = 'rgba(10,30,60,.32)'; x.lineWidth = 8; x.strokeText('CANTBEATME', 0, 0);
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h * 0.75); x.lineTo(w, h * 0.75); x.stroke(); // head string
    x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.arc(w / 2, h * 0.28, 6, 0, 7); x.fill(); // foot spot
  });
  const clothShape = new THREE.Shape();
  clothShape.moveTo(-PW / 2, -PL / 2); clothShape.lineTo(PW / 2, -PL / 2); clothShape.lineTo(PW / 2, PL / 2); clothShape.lineTo(-PW / 2, PL / 2); clothShape.lineTo(-PW / 2, -PL / 2);
  for (const p of POCKETS) {
    const c = to3(p.x, p.y, 0), hole = new THREE.Path();
    hole.absarc(c.x, -c.z, p.r * S * 1.02, 0, Math.PI * 2, true);
    clothShape.holes.push(hole);
  }
  const clothGeo = new THREE.ShapeGeometry(clothShape, 24);
  // map the cloth texture across the playing area
  const uv = clothGeo.attributes.uv, pos = clothGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + PW / 2) / PW, (pos.getY(i) + PL / 2) / PL);
  const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ map: clothTex, roughness: 1, envMapIntensity: 0.25 }));
  cloth.rotation.x = -Math.PI / 2; cloth.receiveShadow = true;
  scene.add(cloth);
  // pockets: black cups under the holes, a leather lip around them
  const leather = new THREE.MeshStandardMaterial({ color: '#1b120c', roughness: 0.6 });
  for (const p of POCKETS) {
    const c = to3(p.x, p.y, 0), r = p.r * S * 1.02;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.12, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#050505', side: THREE.DoubleSide }));
    cup.position.set(c.x, -0.06, c.z); scene.add(cup);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(r * 0.85, 24), new THREE.MeshBasicMaterial({ color: '#000000' }));
    bottom.rotation.x = -Math.PI / 2; bottom.position.set(c.x, -0.11, c.z); scene.add(bottom);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.012, 8, 32), leather);
    lip.rotation.x = Math.PI / 2; lip.position.set(c.x, 0.004, c.z); scene.add(lip);
  }
  // cushions: darker blue rubber strips between the pockets
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#0b4f96', roughness: 0.9, envMapIntensity: 0.3 });
  const cush = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, RAIL), cushionMat);
    m.position.set((x1 + x2) / 2, 0.022, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  const cr = POCKETS[0].r * S * 1.1, sr = POCKETS[1].r * S * 1.1;
  const half = RAIL / 2;
  cush(-PW / 2 + cr, -PL / 2 - half, PW / 2 - cr, -PL / 2 - half); // far end
  cush(-PW / 2 + cr, PL / 2 + half, PW / 2 - cr, PL / 2 + half); // near end
  for (const sx of [-1, 1]) {
    const x = sx * (PW / 2 + half);
    const a = sx * 0; void a;
    const m1 = cush(x, -PL / 2 + cr, x, -sr); m1.rotation.y = Math.PI / 2;
    const m2 = cush(x, sr, x, PL / 2 - cr); m2.rotation.y = Math.PI / 2;
  }
  // the wooden frame with diamond sights
  const woodMat = new THREE.MeshPhysicalMaterial({ map: woodTexture('mid'), roughness: 0.35, clearcoat: 0.8 });
  const OW = PW + 2 * (RAIL + WOOD), OL = PL + 2 * (RAIL + WOOD);
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-OW / 2, -OL / 2); frameShape.lineTo(OW / 2, -OL / 2); frameShape.lineTo(OW / 2, OL / 2); frameShape.lineTo(-OW / 2, OL / 2); frameShape.lineTo(-OW / 2, -OL / 2);
  const inner = new THREE.Path();
  const IW = PW + 2 * RAIL, IL = PL + 2 * RAIL;
  inner.moveTo(-IW / 2, -IL / 2); inner.lineTo(-IW / 2, IL / 2); inner.lineTo(IW / 2, IL / 2); inner.lineTo(IW / 2, -IL / 2); inner.lineTo(-IW / 2, -IL / 2);
  frameShape.holes.push(inner);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3 });
  frameGeo.rotateX(-Math.PI / 2); frameGeo.translate(0, -0.02, 0);
  const frame = new THREE.Mesh(frameGeo, woodMat); frame.castShadow = true; frame.receiveShadow = true;
  scene.add(frame);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(OW - 0.06, 0.22, OL - 0.06), new THREE.MeshStandardMaterial({ map: woodTexture('dark'), roughness: 0.6 }));
  apron.position.y = -0.14; scene.add(apron);
  for (const p of POCKETS) { // the pocket corners in the wood
    const c = to3(p.x, p.y, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(p.r * S * 1.25, p.r * S * 1.25, 0.075, 24), new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.4 }));
    cap.position.set(c.x + Math.sign(c.x) * 0.035, 0.018, c.z + (Math.abs(c.z) > 0.1 ? Math.sign(c.z) * 0.035 : 0));
    cap.material.color.set('#1b120c'); cap.scale.y = 0.6; cap.visible = Math.abs(c.z) > 0.1; scene.add(cap);
  }
  const diamondMat = new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.3 });
  for (let i = 1; i < 8; i++) if (i !== 4) for (const sx of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.012), diamondMat);
    d.scale.y = 0.3; d.position.set(sx * (PW / 2 + RAIL + WOOD / 2), 0.055, -PL / 2 + (PL * i) / 8); scene.add(d);
  }

  // ---------- balls ----------
  const ballGeo = new THREE.SphereGeometry(BR, 32, 24);
  const balls = new Map(); // n -> mesh
  const ballMesh = (n) => {
    if (balls.has(n)) return balls.get(n);
    const m = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTexture(n), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }));
    m.castShadow = true;
    m.rotation.set(-Math.PI / 2, Math.random() * 6, 0); // the number facing up to start
    m.userData = { n, last: null };
    scene.add(m); balls.set(n, m);
    return m;
  };
  // roll a ball to a new place: it turns about the axis across its path by distance / radius
  const ROT = new THREE.Quaternion(), AX = new THREE.Vector3();
  function placeBall(n, x, y, sink) {
    const m = ballMesh(n), p = to3(x, y);
    if (sink != null) { // dropping into a pocket
      const pk = POCKETS[sink.pocket] || POCKETS[0], c = to3(pk.x, pk.y), k = Math.min(1, sink.k);
      p.lerp(c, Math.min(1, k * 1.6)); p.y = BR - k * BR * 3;
      m.scale.setScalar(Math.max(0.01, 1 - k * 0.15));
    } else m.scale.setScalar(1);
    const last = m.userData.last;
    if (last) {
      const dx = p.x - last.x, dz = p.z - last.z, d = Math.hypot(dx, dz);
      if (d > 1e-5 && d < 0.5) { AX.set(dz, 0, -dx).normalize(); ROT.setFromAxisAngle(AX, d / BR); m.quaternion.premultiply(ROT); }
    }
    m.position.copy(p); m.visible = true;
    m.userData.last = p.clone();
  }

  // ---------- the cue, the aiming guide and the ghost ball ----------
  const cue = new THREE.Group();
  const cueLen = 1.45;
  const parts = [[0, 0.012, 0.0065, '#e9eef5'], [0.012, 0.03, 0.0068, '#2f7de1'], [0.03, 0.95, 0.0075, '#e3c18a'], [0.95, 1.05, 0.011, '#1c1712'], [1.05, cueLen, 0.0135, '#6b3a1c']];
  for (const [a, b, r, col] of parts) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, b - a, 18), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.35, clearcoat: 0.6 }));
    seg.rotation.x = Math.PI / 2; seg.position.z = (a + b) / 2; seg.castShadow = true; cue.add(seg);
  }
  scene.add(cue);
  const chevron = canvasTexture(64, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 7; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(8, h * 0.62); x.lineTo(w / 2, h * 0.38); x.lineTo(w - 8, h * 0.62); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0, 0, 4, h); x.fillRect(w - 4, 0, 4, h);
  });
  chevron.wrapT = THREE.RepeatWrapping;
  const guideMat = new THREE.MeshBasicMaterial({ map: chevron, transparent: true, depthWrite: false });
  const guide = new THREE.Mesh(new THREE.PlaneGeometry(BR * 2, 1), guideMat);
  guide.rotation.x = -Math.PI / 2; guide.renderOrder = 3;
  scene.add(guide);
  const ghost = new THREE.Mesh(new THREE.TorusGeometry(BR, 0.0035, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  ghost.rotation.x = Math.PI / 2; scene.add(ghost);
  const objLine = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }));
  objLine.rotation.x = -Math.PI / 2; scene.add(objLine);
  const handRing = new THREE.Mesh(new THREE.RingGeometry(BR * 1.5, BR * 1.75, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
  handRing.rotation.x = -Math.PI / 2; scene.add(handRing);
  // called pocket markers (for the 8)
  const callMarks = POCKETS.map((p) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(p.r * S * 1.3, p.r * S * 1.55, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
    const c = to3(p.x, p.y, 0.006); m.position.copy(c); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m;
  });

  // ---------- cameras ----------
  let mode = 'top', camK = 1; // 'aim' (behind the cue ball) or 'top' (overhead); camK eases between them
  const topPos = new THREE.Vector3(), topLook = new THREE.Vector3(0, 0, 0.02);
  const aimPos = new THREE.Vector3(), aimLook = new THREE.Vector3();
  const curPos = new THREE.Vector3(), curLook = new THREE.Vector3();
  function fitTop() {
    const aspect = camera.aspect || 0.6, vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * aspect);
    // tilted like the big pool games: from above your end of the table, the far end a little smaller
    const d = Math.max((OL / 2 + 0.04) / Math.tan(vf), (OW / 2 + 0.04) / Math.tan(hf)) * 1.04;
    topPos.set(0, d * 0.93, d * 0.36);
    topLook.set(0, 0, -0.06);
  }
  st.onFit = () => { fitTop(); };
  fitTop();
  curPos.copy(topPos); curLook.copy(topLook);

  // what the view shows now: { balls: [{ n, x, y, sink?, pocket? }], cue: { x, y } | null, aim, power, aiming, inHand, calling, called }
  let view = { balls: [], aim: Math.PI, power: 0, aiming: false };
  function aimTargets(v) {
    const cb = v.cue || v.balls.find((b) => b.n === 0);
    if (!cb) return null;
    const dx = Math.cos(v.aim), dy = Math.sin(v.aim);
    let tHit = Infinity, hit = null;
    for (const b of v.balls) {
      if (b.n === 0 || b.sink != null) continue;
      const fx = b.x - cb.x, fy = b.y - cb.y, proj = fx * dx + fy * dy;
      if (proj <= 0) continue;
      const perp2 = fx * fx + fy * fy - proj * proj;
      if (perp2 > 4 * R * R) continue;
      const t = proj - Math.sqrt(4 * R * R - perp2);
      if (t < tHit) { tHit = t; hit = b; }
    }
    // no ball in the way: run to the cushion
    if (!hit) {
      const tx = dx > 0 ? (W - R - cb.x) / dx : dx < 0 ? (R - cb.x) / dx : Infinity;
      const ty = dy > 0 ? (H - R - cb.y) / dy : dy < 0 ? (R - cb.y) / dy : Infinity;
      tHit = Math.min(tx, ty);
    }
    const gx = cb.x + dx * tHit, gy = cb.y + dy * tHit;
    return { cb, gx, gy, hit, len: tHit };
  }
  function drawAim() {
    // the strike: for a moment after you let go the cue drives through the ball, then the camera rises
    const sk = view.strikeAt ? (performance.now() - view.strikeAt) / 170 : 9;
    const t = (view.aiming && !view.playing) || sk < 1 ? aimTargets(view) : null;
    guide.visible = ghost.visible = !!t; objLine.visible = !!t?.hit; cue.visible = !!t;
    if (!t) return;
    const a = to3(t.cb.x, t.cb.y, 0.004), b = to3(t.gx, t.gy, 0.004), L = a.distanceTo(b);
    guide.position.lerpVectors(a, b, 0.5); guide.scale.y = Math.max(0.001, L - BR);
    guide.rotation.z = -Math.atan2(b.x - a.x, -(b.z - a.z)) + 0; // along the aim
    guide.rotation.set(-Math.PI / 2, 0, Math.atan2(-(b.x - a.x), -(b.z - a.z)));
    chevron.repeat.set(1, Math.max(1, L / (BR * 2.2)));
    chevron.offset.y = -(performance.now() / 1000) * 1.2; // the chevrons flow towards the target
    ghost.position.copy(to3(t.gx, t.gy, 0.004));
    if (t.hit) {
      const nx = t.hit.x - t.gx, ny = t.hit.y - t.gy, nl = Math.hypot(nx, ny) || 1;
      const h3 = to3(t.hit.x, t.hit.y, 0.004), e3 = to3(t.hit.x + (nx / nl) * 120, t.hit.y + (ny / nl) * 120, 0.004);
      objLine.position.lerpVectors(h3, e3, 0.5); objLine.scale.y = h3.distanceTo(e3);
      objLine.rotation.set(-Math.PI / 2, 0, Math.atan2(-(e3.x - h3.x), -(e3.z - h3.z)));
    }
    // the cue sits behind the ball along the aim, pulled back by the power
    const d = dir3(view.aim), c3 = to3(t.cb.x, t.cb.y);
    const back = sk < 1 ? (BR + 0.015 + (view.strikePower || 0) * 0.28) * (1 - sk) - 0.01 * sk : BR + 0.015 + view.power * 0.28;
    cue.position.copy(c3).addScaledVector(d, -back).add(new THREE.Vector3(0, 0.03, 0));
    cue.lookAt(cue.position.clone().addScaledVector(d, -1).add(new THREE.Vector3(0, 0.03 * 0.0, 0)));
    cue.rotateX(-0.06); // butt raised a little
  }

  let kick = 0; // the table jumps on a hard break
  st.frame((dt) => {
    // balls
    const seen = new Set();
    for (const b of view.balls) { seen.add(b.n); placeBall(b.n, b.x, b.y, b.sink != null ? { k: b.sink, pocket: b.pocket } : null); }
    if (view.cue && !seen.has(0)) { seen.add(0); placeBall(0, view.cue.x, view.cue.y); }
    for (const [n, m] of balls) if (!seen.has(n)) { m.visible = false; m.userData.last = null; }
    drawAim();
    // ball in hand and called pockets
    const cb = view.cue || view.balls.find((b) => b.n === 0);
    handRing.visible = !!view.inHand && !!cb;
    if (handRing.visible) { handRing.position.copy(to3(cb.x, cb.y, 0.004)); handRing.scale.setScalar(1 + Math.sin(performance.now() / 200) * 0.08); }
    callMarks.forEach((m, i) => { m.visible = !!view.calling; m.material.opacity = view.called === i ? 1 : 0.45; m.material.color.set(view.called === i ? '#ffd23f' : '#ffffff'); });
    // camera: low behind the cue ball while aiming, overhead otherwise
    const want = mode === 'aim' && cb ? 0 : 1;
    camK += (want - camK) * Math.min(1, dt * 5);
    if (cb) {
      const d = dir3(view.aim), c3 = to3(cb.x, cb.y, 0);
      // high enough behind the cue ball that the table fills the screen (as in 8 Ball Pool)
      aimPos.copy(c3).addScaledVector(d, -0.72).add(new THREE.Vector3(0, 0.78, 0));
      aimLook.copy(c3).addScaledVector(d, 0.5);
    }
    curPos.lerpVectors(aimPos, topPos, camK); curLook.lerpVectors(aimLook, topLook, camK);
    camera.position.copy(curPos);
    camera.up.set(0, 1, 0); // the tilted overhead keeps the far end at the top without turning the camera
    camera.lookAt(curLook);
    if (kick > 0.001) { camera.position.x += (Math.random() - 0.5) * kick; camera.position.z += (Math.random() - 0.5) * kick; kick *= Math.exp(-dt * 9); }
  });


  // a finger position -> table units (on the cloth), or null
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BR), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
  function tableAt(e) {
    const r = st.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitP)) return null;
    return { x: W / 2 - hitP.z / S, y: hitP.x / S + H / 2 };
  }

  return {
    set(v) { view = { ...view, ...v }; },
    kick(k) { kick = 0.05 * Math.min(1, k); },
    mode(m) { mode = m; },
    getMode: () => mode,
    tableAt,
    // which pocket (index) is under the finger, if any
    pocketAt(e) { const p = tableAt(e); if (!p) return -1; return POCKETS.findIndex((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (q.r * 2.4) ** 2); },
  };
}
