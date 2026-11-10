// 3D Basketball, in the style of the shootout games people know: a bright gym, a white backboard on a padded
// stand, an orange rim with a full net, and a ball you flick up at the hoop. Every shot flies in a real arc
// with backspin, then plays out what the server decided: a swish snaps the net, a make can roll round the rim,
// a rim shot rattles out and bounces on the floor, an airball drops short or long. On fire: the ball burns.
// The game screen keeps the rules and the swipe: setHoop (where the hoop is), shoot (the swipe), land (the verdict).
import { THREE, createStage, canvasTexture, woodTexture, roomLights } from '/versusx/three-kit.js';

const RIM_H = 3.05, RIM_R = 0.23, BALL_R = 0.12;
const HOOP_X = 1.35; // the hoop's slide range in metres for hoop position -1..1
const GOOD_POWER = 0.72; // the server's ideal swipe strength
const G = 9.8;

export async function createHoops3d(host) {
  const st = await createStage(host, { fov: 46 });
  if (!st) return null;
  const { scene, camera } = st;
  const START = new THREE.Vector3(0, 0.95, 5.2); // where the ball waits, at the bottom of the view
  scene.background = new THREE.Color('#dfe7f1');
  roomLights(scene, { key: [-2, 10, 7], size: 8, intensity: 2.2 });
  const fill = new THREE.HemisphereLight('#ffffff', '#c9b28a', 0.9);
  scene.add(fill);

  // ---------- the gym ----------
  // the floor: light maple with a blue key, white lines and a centre-court style circle
  const boards = woodTexture('light', 1024);
  const court = canvasTexture(1024, 1024, (x, w, h) => {
    x.drawImage(boards.image, 0, 0, w, h);
    // the key runs from the wall to the free-throw line, where the ball waits
    x.globalAlpha = 0.85; x.fillStyle = '#1f4fa8'; x.fillRect(w * 0.36, 0, w * 0.28, h * 0.5); x.globalAlpha = 1;
    x.strokeStyle = '#f4f4f4'; x.lineWidth = 8;
    x.strokeRect(w * 0.36, 0, w * 0.28, h * 0.5);
    x.beginPath(); x.arc(w / 2, h * 0.5, w * 0.14, 0, Math.PI); x.stroke();
    x.beginPath(); x.moveTo(w * 0.05, 0); x.lineTo(w * 0.05, h * 0.18); x.arc(w / 2, h * 0.05, w * 0.45, Math.PI - 0.29, 0.29, true); x.lineTo(w * 0.95, 0); x.stroke(); // three-point line
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: court, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 5.5); floor.receiveShadow = true;
  scene.add(floor);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshStandardMaterial({ map: woodTexture('light'), roughness: 0.4 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.002, -4); apron.receiveShadow = true;
  scene.add(apron);
  // the back wall: light paint above, blue padding below, banners and big windows letting daylight in
  // 12 m wide, 8 m tall: 1 m = 85 px
  const wallTex = canvasTexture(1024, 683, (x, w, h) => {
    const m = w / 12, yOf = (metres) => h - metres * m; // height above the floor -> canvas y
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#eef2f7'); g.addColorStop(1, '#d9e1ea');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += m * 0.5) { x.fillStyle = 'rgba(0,0,0,.025)'; x.fillRect(i, 0, 2, yOf(1.8)); } // block wall
    // high windows letting daylight in
    for (const cx of [1.6, 4.4, 7.6, 10.4]) {
      const wx = cx * m - m * 0.9, wy = yOf(7.3), ww = m * 1.8, wh = m * 1.4;
      x.fillStyle = '#bfe0fb'; x.fillRect(wx, wy, ww, wh);
      x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(wx + 6, wy + 6, ww * 0.35, wh - 12);
      x.strokeStyle = '#8fa3b8'; x.lineWidth = 5; x.strokeRect(wx, wy, ww, wh); x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
    }
    // a row of small pennants
    const flags = ['#e2343b', '#f2c418', '#2f6fd1', '#2e9e44', '#f05a1a', '#8e44ad'];
    for (let i = 0; i < 14; i++) { x.fillStyle = flags[i % flags.length]; const fx = (0.4 + i * 0.83) * m; x.beginPath(); x.moveTo(fx, yOf(5.6)); x.lineTo(fx + m * 0.5, yOf(5.6)); x.lineTo(fx + m * 0.25, yOf(5.1)); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, yOf(5.6)); x.lineTo(w, yOf(5.6)); x.stroke();
    // blue safety padding along the bottom
    x.fillStyle = '#2b55a6'; x.fillRect(0, yOf(1.8), w, 1.8 * m);
    for (let i = 0; i < w; i += m * 1.2) { x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(i, yOf(1.8), 3, 1.8 * m); }
    x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(0, yOf(1.8), w, 5);
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }));
  wall.position.set(0, 4, -1.5);
  scene.add(wall);
  const sideWallMat = new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.9 });
  for (const sx of [-6, 6]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), sideWallMat); sw.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; sw.position.set(sx, 4, 5.5); scene.add(sw); }
  // bleachers along the sides
  const seatMat = [new THREE.MeshStandardMaterial({ color: '#c8cfd8', roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#aab4c1', roughness: 0.7 })];
  for (const side of [-1, 1]) for (let r = 0; r < 4; r++) { // low benches along the side walls
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 6), seatMat[r % 2]);
    b.position.set(side * (5.7 - r * 0.0), 0.15 + r * 0.3, 3 + r * 0.01); b.receiveShadow = true;
    if (r === 0) scene.add(b);
  }

  // ---------- the hoop ----------
  const hoop = new THREE.Group();
  scene.add(hoop);
  const pad = new THREE.MeshStandardMaterial({ color: '#2b55a6', roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: '#4a5260', metalness: 0.6, roughness: 0.35 });
  // mounted on the wall: a steel plate and two arms out to the backboard
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.05), steel);
  plate.position.set(0, RIM_H + 0.4, -1.47);
  for (const ax of [-0.25, 0.25]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.1), steel);
    arm.position.set(ax, RIM_H + 0.4, -0.95); arm.castShadow = true;
    hoop.add(arm);
  }
  hoop.add(plate);
  void pad;
  const boardTex = canvasTexture(512, 300, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#1d1d1d'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16);
    x.strokeStyle = '#f05a1a'; x.lineWidth = 12; x.strokeRect(w * 0.335, h * 0.38, w * 0.33, h * 0.4);
    x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(0, h * 0.6, w, h * 0.4);
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), [steel, steel, steel, steel, new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.4 }), steel]);
  board.position.set(0, RIM_H + 0.45, -0.38); board.castShadow = true;
  hoop.add(board);
  const rimMat = new THREE.MeshStandardMaterial({ color: '#f05a1a', metalness: 0.4, roughness: 0.35 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, 0.018, 12, 48), rimMat);
  rim.rotation.x = Math.PI / 2; rim.position.set(0, RIM_H, 0); rim.castShadow = true;
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.16), rimMat);
  bracket.position.set(0, RIM_H - 0.01, -0.3);
  hoop.add(rim, bracket);
  // the net: diagonal strings from the rim to a narrower bottom ring, with two rings of knots between
  const NET_N = 16, NET_DROP = 0.45, LEVELS = 4;
  const netGeo = new THREE.BufferGeometry();
  const netPos = new Float32Array(NET_N * LEVELS * 2 * 2 * 3 + NET_N * (LEVELS) * 2 * 3);
  netGeo.setAttribute('position', new THREE.BufferAttribute(netPos, 3));
  const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: '#ffffff' }));
  net.position.set(0, RIM_H, 0);
  hoop.add(net);
  function netPoint(i, lvl, stretch, sway) {
    const k = lvl / LEVELS, a = (i / NET_N) * Math.PI * 2 + (lvl % 2) * (Math.PI / NET_N);
    const r = RIM_R * (1 - 0.45 * k) * (1 - stretch * 0.25 * Math.sin(Math.PI * k));
    return [Math.cos(a) * r + sway * k, -NET_DROP * k * (1 + stretch * 0.6), Math.sin(a) * r];
  }
  function shapeNet(stretch = 0, sway = 0) {
    let o = 0;
    for (let lvl = 0; lvl < LEVELS; lvl++) for (let i = 0; i < NET_N; i++) {
      // each knot ties to the two below it, making the diamond mesh
      const p = netPoint(i, lvl, stretch, sway);
      for (const j of [i, (i + (lvl % 2 ? 1 : NET_N - 1)) % NET_N]) {
        netPos.set(p, o); o += 3;
        netPos.set(netPoint(j, lvl + 1, stretch, sway), o); o += 3;
      }
    }
    for (let lvl = 1; lvl <= LEVELS; lvl++) for (let i = 0; i < NET_N; i += 2) { // a few rings so it reads as a net
      netPos.set(netPoint(i, lvl, stretch, sway), o); o += 3;
      netPos.set(netPoint((i + 1) % NET_N, lvl, stretch, sway), o); o += 3;
    }
    netGeo.setDrawRange(0, o / 3);
    netGeo.attributes.position.needsUpdate = true;
  }
  shapeNet();

  // ---------- the ball ----------
  const ballTex = canvasTexture(1024, 512, (x, w, h) => {
    x.fillStyle = '#e06a22'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,200,150'},${Math.random() * 0.09})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } // pebbled leather
    x.strokeStyle = '#1e0d04'; x.lineWidth = 8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); // equator
    for (const u of [0.25, 0.75]) { x.beginPath(); x.moveTo(w * u, 0); x.lineTo(w * u, h); x.stroke(); } // meridians
    for (const u of [0, 0.5, 1]) for (const sgn of [1, -1]) { // the curved seams: a loop round each side, pole to pole
      x.beginPath();
      for (let y = 0; y <= h; y += 4) { const px = w * u + sgn * w * 0.15 * Math.sin((y / h) * Math.PI); y ? x.lineTo(px, y) : x.moveTo(px, y); }
      x.stroke(); // drawn past the edge too, so the loop at the seam of the texture is whole
    }
  });
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.75, emissive: '#000000' });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 24), ballMat);
  ball.castShadow = true;
  ball.position.copy(START);
  scene.add(ball);
  // a soft shadow under the ball on the floor (easier to judge height than the real one)
  const shadowTex = canvasTexture(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 60); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.005;
  scene.add(blob);
  // fire: glowing embers trailing the ball while you're on fire
  const EMBERS = 40;
  const emberTex = canvasTexture(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(0.4, 'rgba(255,140,30,.9)'); g.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const embers = Array.from({ length: EMBERS }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.visible = false; sp.userData = { life: 0, v: new THREE.Vector3() };
    scene.add(sp);
    return sp;
  });
  let emberNext = 0;

  // camera low behind the ball, looking up at the hoop; during a shot it moves in after the ball
  const HOME_POS = new THREE.Vector3(), HOME_LOOK = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  function fitCamera() {
    const aspect = camera.aspect || 0.6;
    camera.fov = aspect < 0.75 ? 52 : 42;
    camera.updateProjectionMatrix();
    HOME_POS.set(0, 1.45, 6.9); HOME_LOOK.set(0, 2.05, 0);
    camPos.copy(HOME_POS); camLook.copy(HOME_LOOK);
    camera.position.copy(camPos); camera.lookAt(camLook);
  }
  st.onFit = fitCamera;
  fitCamera();

  let hoopX = 0, fire = false, netBounce = 0;
  // the aiming guide: the first part of the arc your swipe would throw (the rest is up to you)
  const GUIDE = 18;
  const guideMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false });
  const guide = Array.from({ length: GUIDE }, () => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), guideMat); d.visible = false; d.renderOrder = 4; scene.add(d); return d; });
  const mark = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 1.05, 0.012, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false }));
  mark.rotation.x = Math.PI / 2; mark.renderOrder = 5; mark.visible = false;
  scene.add(mark);
  function showGuide(p) {
    if (!p || shot) { guide.forEach((d) => (d.visible = false)); mark.visible = false; return; }
    // too soft lands short (towards you), too hard sails long, sideways follows the aim
    const to = v3(p.aim * HOOP_X, RIM_H + BALL_R * 1.2, 0.05 + (GOOD_POWER - p.power) * 5);
    const v = launch(START, to, 0.85);
    const good = Math.abs(p.power - GOOD_POWER) < 0.09 && Math.abs(p.aim * HOOP_X - hoopX) < 0.2;
    guideMat.color.set(good ? '#2fd067' : '#ffffff');
    // the ring shows where the ball comes down level with the rim: on the rim = in
    mark.visible = true;
    mark.position.copy(to);
    mark.material.color.set(good ? '#2fd067' : '#ffd23f');
    guide.forEach((d, i) => {
      const t = ((i + 1) / GUIDE) * 0.85 * 0.45; // only the first 45% of the flight
      d.position.copy(START).addScaledVector(v, t); d.position.y -= 0.5 * G * t * t;
      d.scale.setScalar(1 - i / (GUIDE * 1.6));
      d.visible = true;
    });
  }
  // the shot being played: phase 'fly' (to the rim), then the outcome, then 'gone' while a new ball comes
  let shot = null, spawnAt = 0;
  const rimAt = () => new THREE.Vector3(hoopX, RIM_H, 0);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // a ballistic flight from a to b taking `dur` seconds: the start velocity under gravity
  const launch = (a, b, dur) => v3((b.x - a.x) / dur, (b.y - a.y) / dur + 0.5 * G * dur, (b.z - a.z) / dur);

  st.frame((dt, now) => {
    hoop.position.x = hoopX;
    ballMat.emissive.set(fire ? '#4a1600' : '#000000');
    if (netBounce > 0) { netBounce = Math.max(0, netBounce - dt * 1.8); shapeNet(Math.sin(netBounce * 10) * netBounce, Math.sin(netBounce * 15) * 0.04 * netBounce); }
    // embers
    for (const e of embers) {
      if (!e.visible) continue;
      e.userData.life -= dt;
      e.position.addScaledVector(e.userData.v, dt);
      e.userData.v.y += dt * 0.8;
      e.material.opacity = Math.max(0, e.userData.life / 0.6);
      e.scale.setScalar(0.12 + (0.6 - e.userData.life) * 0.25);
      if (e.userData.life <= 0) e.visible = false;
    }
    if (fire && now > emberNext) {
      emberNext = now + 0.025;
      const e = embers.find((x) => !x.visible);
      if (e) { e.visible = true; e.userData.life = 0.6; e.position.copy(ball.position).add(v3((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1)); e.userData.v.set((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3); }
    }
    // the camera: in after the ball while it flies and plays out, then back behind the next one
    const follow = shot && shot.phase !== 'roll' && shot.phase !== 'rim' && shot.phase !== 'miss';
    const wantPos = follow ? new THREE.Vector3(hoopX * 0.45, 2.15, 4.3) : HOME_POS;
    const wantLook = follow ? new THREE.Vector3(hoopX * 0.8, 2.75, 0) : HOME_LOOK;
    camPos.lerp(wantPos, Math.min(1, dt * (follow ? 2.2 : 3)));
    camLook.lerp(wantLook, Math.min(1, dt * (follow ? 2.6 : 3)));
    camera.position.copy(camPos); camera.lookAt(camLook);
    // the shadow follows the ball
    blob.position.x = ball.position.x; blob.position.z = ball.position.z;
    const hgt = Math.max(0, ball.position.y - BALL_R);
    blob.scale.setScalar(1 + hgt * 0.35); blob.material.opacity = Math.max(0.15, 1 - hgt * 0.22);

    if (!shot) {
      // a new ball rolls up into place
      const k = Math.min(1, (performance.now() - spawnAt) / 380);
      ball.position.lerpVectors(v3(START.x, START.y - 0.6, START.z + 0.4), START, 1 - (1 - k) ** 3);
      ball.scale.setScalar(Math.max(0.01, k));
      ball.rotation.x += dt * 0.4;
      return;
    }
    shot.t += dt;
    if (shot.phase === 'fly') {
      // up in an arc, spinning backwards, towards the front of the rim
      const t = Math.min(shot.t, shot.dur);
      ball.position.copy(shot.from).addScaledVector(shot.v, t);
      ball.position.y -= 0.5 * G * t * t;
      ball.rotation.x -= dt * 14;
      if (shot.t >= shot.dur && shot.result) { shot.phase = shot.result.kind; shot.t = 0; shot.p = ball.position.clone(); setOutcome(); }
      else if (shot.t >= shot.dur + 1.2) { shot.result = { kind: 'miss', pts: 0 }; } // no answer from the server: let it drop
      else if (shot.t >= shot.dur) shot.t = Math.max(shot.t, shot.dur); // still waiting for the verdict: hang for a moment
      return;
    }
    if (shot.phase === 'swish' || shot.phase === 'in') {
      // 'in' may roll round the rim first; both then drop through the net
      const c = rimAt();
      if (shot.phase === 'in' && shot.t < 0.45) {
        const a = shot.a0 + shot.t * 9, r = RIM_R * 0.92;
        ball.position.set(c.x + Math.cos(a) * r, RIM_H + BALL_R * 0.9 + Math.sin(shot.t * 20) * 0.01, Math.sin(a) * r);
        ball.rotation.y += dt * 10;
        return;
      }
      const t = shot.phase === 'in' ? shot.t - 0.45 : shot.t;
      ball.position.x += (c.x - ball.position.x) * Math.min(1, dt * 12);
      ball.position.z += (0 - ball.position.z) * Math.min(1, dt * 12);
      ball.position.y = Math.max(BALL_R, RIM_H + 0.05 - 0.5 * G * t * t - t * 1.2);
      ball.rotation.x -= dt * 6;
      if (!shot.netted && ball.position.y < RIM_H - 0.05) { shot.netted = true; netBounce = 1; }
      if (ball.position.y <= BALL_R + 0.001) { shot.phase = 'roll'; shot.t = 0; shot.v = v3((Math.random() - 0.5) * 0.6, 1.4, 1.6); shot.p = ball.position.clone(); }
      return;
    }
    // bounces: off the rim (rim) or straight to the floor (miss), then across the floor towards you
    shot.v.y -= G * dt;
    ball.position.addScaledVector(shot.v, dt);
    ball.rotation.x -= dt * shot.v.z * 6;
    if (ball.position.y < BALL_R) {
      ball.position.y = BALL_R;
      if (Math.abs(shot.v.y) > 0.6) shot.v.y = -shot.v.y * 0.55; else shot.v.y = 0;
      shot.v.x *= 0.85; shot.v.z *= 0.85;
    }
    if (shot.t > 1.6 || ball.position.z > 7) { shot = null; spawnAt = performance.now(); }
  });

  // the server's verdict decides how the shot plays out from the rim
  function setOutcome() {
    const r = shot.result, c = rimAt(), off = ball.position.x - c.x;
    if (r.kind === 'swish' || r.kind === 'in') {
      shot.a0 = Math.atan2(ball.position.z, off || 0.01);
      return;
    }
    if (r.kind === 'rim') { // clank: kicked up and away, to the side it hit
      const side = off >= 0 ? 1 : -1;
      shot.v = v3(side * (0.8 + Math.random() * 0.6), 1.8 + Math.random(), 1.2 + Math.random() * 0.8);
      netBounce = Math.max(netBounce, 0.3);
      return;
    }
    // an airball keeps flying: short (drops in front) or long (hits the board and falls)
    const long = (r.power ?? GOOD_POWER) > GOOD_POWER;
    shot.v = long ? v3(off * 0.5, -0.5, 1.6) : v3(off * 0.8, -1.2, 0.5);
  }

  return {
    setHoop: (h) => { hoopX = h * HOOP_X; },
    setFire: (on) => { fire = !!on; },
    // aim: -1.5..1.5 like the server's x; the ball flies for 0.85 s to just above the front of the rim
    shoot: (aim, power = GOOD_POWER) => {
      const from = START.clone(); // a fresh ball from your hand, even if the last one is still bouncing
      // the same arc the guide showed: short or long with the power, sideways with the aim
      const to = v3(aim * HOOP_X, RIM_H + BALL_R * 1.2, 0.05 + Math.max(-0.6, Math.min(0.6, (GOOD_POWER - power) * 5)));
      ball.scale.setScalar(1);
      shot = { phase: 'fly', from, v: launch(from, to, 0.85), dur: 0.85, t: 0, result: null, started: performance.now() };
      showGuide(null);
    },
    land: (result) => { if (shot) shot.result = result; },
    preview: (p) => showGuide(p),
    busy: () => !!shot && shot.phase === 'fly' && performance.now() - shot.started < 1100,
  };
}
