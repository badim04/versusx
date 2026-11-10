// 3D Archery range (like the archery games people know): a grassy lane with white lines between rows of
// trees, mountains and sky behind, the target on a wooden stand, and your bow in the corner of the view.
// Hold to draw the bow: the string comes back, a dotted flight path runs from the arrow to a sight ring on
// the target, and you steer it (app.js feeds the sight, sway included). Let go: the arrow flies in a slow arc,
// the camera follows it down the range to the target, shows the hit, then comes back to you.
import { THREE, createStage, canvasTexture, woodTexture, roomLights, ease } from '/versusx/three-kit.js';

const DIST = 15; // metres to the target
const FACE_R = 0.61; // the target face radius; the game's 10 rings span this

export async function createArchery3d(host) {
  const st = await createStage(host, { fov: 48 });
  if (!st) return null;
  const { scene, camera } = st;
  // sky with soft clouds
  scene.background = canvasTexture(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5fa8e8'); g.addColorStop(0.6, '#a8d4f5'); g.addColorStop(1, '#e3f1fb');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const cx = Math.random() * w, cy = 40 + Math.random() * h * 0.35;
      for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(cx + k * 18 - 45, cy + Math.sin(k) * 6, 30, 14, 0, 0, Math.PI * 2); x.fill(); }
    }
  });
  roomLights(scene, { key: [6, 14, 8], size: 14, intensity: 2.1 });
  scene.fog = new THREE.Fog('#cfe6f7', 30, 90);

  // grass: mowed stripes and the white lane lines
  const grass = canvasTexture(512, 1024, (x, w, h) => {
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#4f9a3a' : '#5aa844'; x.fillRect(0, (i * h) / 16, w, h / 16); }
    for (let i = 0; i < 12000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '20,60,10' : '160,220,120'},.08)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 6;
    for (const u of [0.18, 0.5, 0.82]) { x.beginPath(); x.moveTo(u * w, 0); x.lineTo(u * w, h); x.stroke(); }
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 40), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -DIST / 2 + 2); ground.receiveShadow = true;
  scene.add(ground);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#4e9338', roughness: 1 }));
  field.rotation.x = -Math.PI / 2; field.position.y = -0.01; field.receiveShadow = true;
  scene.add(field);
  // distance markers across the lane
  for (const z of [2, -4, -10]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.12), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.005, z);
    scene.add(m);
  }

  // mountains far away
  const rock = new THREE.MeshStandardMaterial({ color: '#7d8fa6', roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(10 + (i % 3) * 5, 14 + (i % 4) * 5, 6), rock);
    m.position.set(-60 + i * 15, 4, -75 - (i % 2) * 10);
    m.rotation.y = i;
    scene.add(m);
  }
  // trees down both sides of the range
  const leaf = [new THREE.MeshStandardMaterial({ color: '#2f6f2a', roughness: 0.9, flatShading: true }), new THREE.MeshStandardMaterial({ color: '#3d8a35', roughness: 0.9, flatShading: true })];
  const bark = new THREE.MeshStandardMaterial({ color: '#5a3d24', roughness: 1 });
  const crown = new THREE.IcosahedronGeometry(1, 1), trunk = new THREE.CylinderGeometry(0.15, 0.22, 2.2, 8);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const t = new THREE.Group();
      const z = 4 - i * 4.2 + (i % 2) * 1.3, x = side * (6.5 + (i % 3) * 1.4);
      const tr = new THREE.Mesh(trunk, bark); tr.position.y = 1.1; tr.castShadow = true;
      t.add(tr);
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(crown, leaf[(i + k) % 2]);
        c.position.set((k - 1) * 0.6, 2.6 + (k % 2) * 0.7, (k % 2) * 0.4);
        c.scale.setScalar(1.1 + (k === 1 ? 0.3 : 0));
        c.castShadow = true;
        t.add(c);
      }
      t.position.set(x, 0, z);
      t.scale.setScalar(1.3 + ((i * 7) % 5) * 0.12);
      scene.add(t);
    }
  }

  // the target: a straw boss on a wooden stand with the printed face
  const face = canvasTexture(512, 512, (x, w, h) => {
    x.fillStyle = '#f4efe2'; x.fillRect(0, 0, w, h);
    const cols = ['#ffffff', '#ffffff', '#1d1d1d', '#1d1d1d', '#2f7de1', '#2f7de1', '#e2343b', '#e2343b', '#f2c418', '#f2c418'];
    for (let i = 0; i < 10; i++) {
      x.beginPath(); x.arc(w / 2, h / 2, ((10 - i) / 10) * w * 0.47, 0, Math.PI * 2);
      x.fillStyle = cols[i]; x.fill();
      x.lineWidth = 2; x.strokeStyle = i === 2 || i === 3 ? '#ffffff' : '#1d1d1d'; x.stroke();
    }
    x.strokeStyle = '#1d1d1d'; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2 - 8, h / 2); x.lineTo(w / 2 + 8, h / 2); x.moveTo(w / 2, h / 2 - 8); x.lineTo(w / 2, h / 2 + 8); x.stroke();
  });
  const target = new THREE.Group();
  const boss = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 0.35), [
    new THREE.MeshStandardMaterial({ color: '#d8c79a' }), new THREE.MeshStandardMaterial({ color: '#d8c79a' }),
    new THREE.MeshStandardMaterial({ color: '#d8c79a' }), new THREE.MeshStandardMaterial({ color: '#d8c79a' }),
    new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: '#d8c79a' }),
  ]);
  boss.castShadow = true;
  target.add(boss);
  const legMat = new THREE.MeshStandardMaterial({ map: woodTexture('mid'), roughness: 0.8 });
  for (const lx of [-0.55, 0.55]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), legMat);
    leg.position.set(lx, -1.2, 0.05); leg.castShadow = true;
    target.add(leg);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), legMat);
  back.position.set(0, -0.9, -0.7); back.rotation.x = -0.45;
  target.add(back);
  target.position.set(0, 1.95, -DIST);
  scene.add(target);

  // arrows: a thin shaft, a point and coloured fletching
  const shaftGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.75, 6);
  shaftGeo.rotateX(Math.PI / 2); shaftGeo.translate(0, 0, 0.375);
  const fletchGeo = new THREE.PlaneGeometry(0.05, 0.12);
  function makeArrow(col) {
    const a = new THREE.Group();
    const shaft = new THREE.Mesh(shaftGeo, new THREE.MeshStandardMaterial({ color: '#6b4a2a' }));
    a.add(shaft);
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(fletchGeo, new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide }));
      f.position.z = 0.68; f.rotation.set(Math.PI / 2, 0, (k * Math.PI * 2) / 3);
      f.rotation.order = 'ZXY';
      a.add(f);
    }
    return a;
  }
  // where a hit lands on the face (game units: 10 = the edge, y down)
  const onFace = (p) => new THREE.Vector3(target.position.x + (p.x / 10) * FACE_R, target.position.y - (p.y / 10) * FACE_R, target.position.z + 0.18);
  const stuck = new THREE.Group();
  scene.add(stuck);
  const sight = new THREE.Group();
  const sightRing = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.095, 40), new THREE.MeshBasicMaterial({ color: '#111111', transparent: true, opacity: 0.85, depthTest: false }));
  const sightDot = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), new THREE.MeshBasicMaterial({ color: '#ff3b30', depthTest: false }));
  sight.add(sightRing, sightDot);
  sight.renderOrder = 5; sight.visible = false;
  scene.add(sight);
  const DOTS = 26;
  const dotGeo = new THREE.SphereGeometry(0.022, 8, 6), dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
  const path = new THREE.Group();
  for (let i = 0; i < DOTS; i++) path.add(new THREE.Mesh(dotGeo, dotMat));
  path.visible = false;
  scene.add(path);
  // the arrow's arc: from the bow to the face, rising a little over the 15 m
  const arcPoint = (from, to, k, out = new THREE.Vector3()) => {
    out.lerpVectors(from, to, k);
    out.y += Math.sin(Math.PI * k) * 0.55;
    return out;
  };

  // the bow, held upright at the right edge of the view, curving towards the target, an arrow on the string
  const bowGroup = new THREE.Group();
  const BOW_R = 0.7, ARC = Math.PI * 0.55;
  const limb = new THREE.Mesh(new THREE.TorusGeometry(BOW_R, 0.022, 10, 48, ARC), new THREE.MeshStandardMaterial({ map: woodTexture('dark'), roughness: 0.5 }));
  limb.rotation.set(0, Math.PI / 2, -ARC / 2); // the arc stands in the up/forward plane, bulging towards the target
  limb.rotation.order = 'YXZ';
  const chord = BOW_R * Math.cos(ARC / 2); // how far behind the bow's middle the string runs
  limb.position.z = chord;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), new THREE.MeshStandardMaterial({ color: '#1f1a16', roughness: 0.8 }));
  grip.position.z = chord - BOW_R;
  const stringLen = 2 * BOW_R * Math.sin(ARC / 2);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, stringLen, 4), new THREE.MeshBasicMaterial({ color: '#e8e2d2' }));
  const nocked = makeArrow('#2e7d32');
  nocked.position.z = -0.75; // tip forward, tail on the string
  bowGroup.add(limb, grip, string, nocked);
  camera.add(bowGroup);
  scene.add(camera);

  function fitCamera() {
    const aspect = camera.aspect || 0.75;
    camera.fov = aspect < 0.8 ? 52 : 42;
    camera.updateProjectionMatrix();
    camera.position.set(0, 1.7, 4.5);
    camera.lookAt(0, 1.95, -DIST);
    bowGroup.position.set(aspect < 0.8 ? 0.36 : 0.62, -0.18, -0.95);
    bowGroup.rotation.set(0, -0.12, 0);
  }
  st.onFit = fitCamera;
  fitCamera();

  let flight = null, drawn = 0, aimingNow = false, last = null, aimPt = null, back2 = 0;
  const HOME = new THREE.Vector3(0, 1.7, 4.5), LOOK = new THREE.Vector3(0, 1.95, -DIST);
  const FLY_MS = 1250, HOLD_MS = 1500, RETURN_MS = 700;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), look = new THREE.Vector3().copy(LOOK);
  st.frame((dt, now) => {
    // pulling the string back while you aim (slowly, like a real draw)
    drawn += ((aimingNow ? 1 : 0) - drawn) * Math.min(1, dt * 3.2);
    string.position.z = drawn * 0.22;
    nocked.position.z = -0.75 + drawn * 0.22;
    bowGroup.rotation.z = -drawn * 0.06;
    nocked.visible = !flight;
    // the sight and the dotted flight path while drawing
    const showAim = aimingNow && !flight && aimPt;
    sight.visible = !!showAim; path.visible = !!showAim && drawn > 0.25;
    if (showAim) {
      const to = onFace(aimPt);
      sight.position.copy(to).add(new THREE.Vector3(0, 0, 0.02));
      sightRing.scale.setScalar(1 + Math.sin(now * 6) * 0.08);
      nocked.getWorldPosition(tmp);
      path.children.forEach((d, i) => {
        const k = (i + 1) / (DOTS + 1);
        arcPoint(tmp, to, k, d.position);
        d.scale.setScalar(0.6 + (1 - k) * 0.8); // bigger near you, smaller far away
      });
      dotMat.opacity = Math.min(0.85, drawn);
    }
    // the shot: the arrow flies, the camera chases it, waits at the target, then comes home
    if (flight) {
      const t = performance.now() - flight.t0;
      const k = Math.min(1, t / FLY_MS), to = flight.to || flight.guess;
      if (!flight.landed) {
        const a = flight.arrow, ke = k * k * (3 - 2 * k) * 0.35 + k * 0.65; // quick off the string, easing into the boss
        arcPoint(flight.from, to, ke, a.position);
        arcPoint(flight.from, to, Math.min(1, ke + 0.02), tmp2);
        a.lookAt(a.position.clone().multiplyScalar(2).sub(tmp2)); // tail trailing behind the flight
        if (k >= 1) { flight.landed = true; flight.landedAt = performance.now(); }
      }
      // camera: behind the arrow while it flies, then a close look at the target
      const chase = flight.landed ? 1 : k;
      tmp.copy(flight.arrow.position).add(new THREE.Vector3(0.35, 0.28, 1.6));
      tmp2.set(0.25, 2.15, -DIST + 2.6);
      camera.position.lerpVectors(HOME, chase < 0.75 ? tmp : tmp2, chase < 0.75 ? Math.min(1, chase * 1.6) : 1);
      look.lerp(chase < 0.75 ? flight.arrow.position : onFace({ x: 0, y: 0 }), Math.min(1, dt * 8));
      camera.lookAt(look);
      bowGroup.visible = false;
      if (flight.landed && performance.now() - flight.landedAt > HOLD_MS && flight.to) {
        scene.remove(flight.arrow);
        flight = null;
        back2 = performance.now();
        if (last) view.set(last);
      }
    } else if (back2) {
      // glide back to the shooting line
      const k = Math.min(1, (performance.now() - back2) / RETURN_MS), e = ease(k);
      camera.position.lerp(HOME, e);
      look.lerp(LOOK, e);
      camera.lookAt(look);
      if (k >= 1) { back2 = 0; bowGroup.visible = true; fitCamera(); }
    }
  });

  const view = {
    // shots: { mine: [{ x, y }], theirs: [{ x, y }], latest: { x, y } | null (my arrow this end) }
    set(s) {
      last = s;
      stuck.clear();
      // the arrow in flight lands as the newest of mine: don't show it stuck before it gets there
      const mine = flight ? (s.mine || []).slice(0, flight.had) : s.mine || [];
      const landed = flight ? s.latest || (s.mine || [])[flight.had] : null;
      if (flight && landed && !flight.to) flight.to = onFace(landed);
      const add = (p, col) => {
        const a = makeArrow(col);
        a.position.copy(onFace(p));
        a.lookAt(a.position.x, a.position.y, a.position.z + 5); // tail sticking out towards us
        stuck.add(a);
      };
      (s.theirs || []).slice(0, flight ? flight.hadTheirs : undefined).forEach((p) => add(p, '#c62828'));
      mine.forEach((p) => add(p, '#2e7d32'));
      if (!flight && s.latest) add(s.latest, '#2e7d32');
    },
    aiming(on) { aimingNow = !!on; if (!on) aimPt = null; },
    // where the sight is right now (target units, sway included)
    aimAt(p) { aimPt = p; },
    // guess: where we expect it to land (aim + sway + wind); the server's answer replaces it in flight
    shoot(guess) {
      const from = new THREE.Vector3();
      nocked.getWorldPosition(from);
      const arrow = makeArrow('#2e7d32');
      arrow.position.copy(from);
      scene.add(arrow);
      flight = { arrow, from, to: null, guess: onFace(guess || { x: 0, y: 0 }), t0: performance.now(), had: (last?.mine || []).length, hadTheirs: (last?.theirs || []).length };
      aimingNow = false; aimPt = null;
    },
    busy: () => !!flight || !!back2,
  };
  return view;
}
