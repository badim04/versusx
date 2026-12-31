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
  const face = canvasTexture(1024, 1024, (x, w, h) => {
    x.fillStyle = '#f4efe2'; x.fillRect(0, 0, w, h);
    const cols = ['#ffffff', '#ffffff', '#1d1d1d', '#1d1d1d', '#2f7de1', '#2f7de1', '#e2343b', '#e2343b', '#f2c418', '#f2c418'];
    for (let i = 0; i < 10; i++) {
      x.beginPath(); x.arc(w / 2, h / 2, ((10 - i) / 10) * w * 0.47, 0, Math.PI * 2);
      x.fillStyle = cols[i]; x.fill();
      x.lineWidth = 4; x.strokeStyle = i === 2 || i === 3 ? '#ffffff' : '#1d1d1d'; x.stroke();
    }
    x.strokeStyle = '#1d1d1d'; x.lineWidth = 4; x.beginPath(); x.moveTo(w / 2 - 16, h / 2); x.lineTo(w / 2 + 16, h / 2); x.moveTo(w / 2, h / 2 - 16); x.lineTo(w / 2, h / 2 + 16); x.stroke();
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

  // arrows you can see from the line: a carbon shaft, a steel point, a bright nock and three big feathers
  const shaftGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.8, 10);
  shaftGeo.rotateX(Math.PI / 2); shaftGeo.translate(0, 0, 0.4);
  const tipGeo = new THREE.ConeGeometry(0.017, 0.07, 10);
  tipGeo.rotateX(-Math.PI / 2); tipGeo.translate(0, 0, -0.03);
  const nockGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.035, 8);
  nockGeo.rotateX(Math.PI / 2); nockGeo.translate(0, 0, 0.81);
  const fletchGeo = new THREE.PlaneGeometry(0.062, 0.17);
  fletchGeo.translate(0.031, 0, 0); // each feather stands out from the shaft
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#1c1c20', roughness: 0.35, metalness: 0.4 });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.25, metalness: 0.9 });
  function makeArrow(col) {
    const a = new THREE.Group(), spin = new THREE.Group();
    const shaft = new THREE.Mesh(shaftGeo, shaftMat); shaft.castShadow = true;
    const feather = new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.7, emissive: col, emissiveIntensity: 0.25 });
    spin.add(shaft, new THREE.Mesh(tipGeo, tipMat), new THREE.Mesh(nockGeo, feather));
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(fletchGeo, feather);
      f.position.z = 0.7; f.rotation.set(Math.PI / 2, 0, (k * Math.PI * 2) / 3);
      f.rotation.order = 'ZXY';
      spin.add(f);
    }
    a.add(spin); a.userData.spin = spin;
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

  // the bow: a recurve held upright in front of you, a little to the right. A coloured riser with a grip, two wooden
  // limbs, and a string that comes back to a point at your fingers as you draw, the arrow with it.
  const bowGroup = new THREE.Group();
  const BOW_R = 0.78, ARC = Math.PI * 0.56;
  const chord = BOW_R * Math.cos(ARC / 2); // how far behind the bow's middle the string runs
  const limbMat = new THREE.MeshStandardMaterial({ map: woodTexture('dark'), roughness: 0.4 });
  const limb = new THREE.Mesh(new THREE.TorusGeometry(BOW_R, 0.026, 12, 64, ARC), limbMat);
  limb.rotation.set(0, Math.PI / 2, -ARC / 2); // the arc stands in the up/forward plane, bulging towards the target
  limb.rotation.order = 'YXZ';
  limb.position.z = chord;
  limb.castShadow = true;
  const riserMat = new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.3, metalness: 0.5 });
  const riser = new THREE.Mesh(new THREE.TorusGeometry(BOW_R, 0.04, 12, 24, ARC * 0.34), riserMat);
  riser.rotation.set(0, Math.PI / 2, -ARC * 0.17); riser.rotation.order = 'YXZ'; riser.position.z = chord;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.17, 12), new THREE.MeshStandardMaterial({ color: '#17130f', roughness: 0.9 }));
  grip.position.z = chord - BOW_R;
  const rest = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.03), new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 0.8, roughness: 0.3 }));
  rest.position.set(-0.03, 0.018, chord - BOW_R + 0.03);
  const tipY = BOW_R * Math.sin(ARC / 2);
  const stringMat = new THREE.MeshBasicMaterial({ color: '#f3eedd' });
  const stringGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 5);
  const strings = [new THREE.Mesh(stringGeo, stringMat), new THREE.Mesh(stringGeo, stringMat)];
  const UP = new THREE.Vector3(0, 1, 0), sa = new THREE.Vector3(), sb = new THREE.Vector3();
  const stretch = (mesh, a, b) => { // a thin cylinder from a to b
    sb.subVectors(b, a); const len = sb.length();
    mesh.position.copy(a).addScaledVector(sb, 0.5); mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(UP, sb.normalize());
  };
  const nockAt = new THREE.Vector3();
  const setString = (z) => { nockAt.set(0, 0.018, z); stretch(strings[0], sa.set(0, tipY, 0), nockAt); stretch(strings[1], sa.set(0, -tipY, 0), nockAt); };
  setString(0);
  const nocked = makeArrow('#2e7d32');
  nocked.position.set(0, 0.018, -0.8); // tip forward, tail on the string
  bowGroup.add(limb, riser, grip, rest, ...strings, nocked);
  camera.add(bowGroup);
  scene.add(camera);
  // a short streak behind the arrow in flight, so the eye can follow it down the range
  const TRAIL = 14, trailMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
  const trail = new THREE.Group();
  for (let i = 0; i < TRAIL; i++) trail.add(new THREE.Mesh(dotGeo, trailMat));
  trail.visible = false;
  scene.add(trail);

  let baseFov = 48;
  const CANT = -0.24;
  function fitCamera() {
    const aspect = camera.aspect || 0.75;
    baseFov = aspect < 0.8 ? 52 : 42;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    camera.position.set(0, 1.7, 4.5);
    camera.lookAt(0, 1.95, -DIST);
    // seen a little from the side, canted like a held bow, so its whole curve and the arrow are in the picture
    bowGroup.position.set(aspect < 0.8 ? 0.3 : 0.55, -0.3, -1.25);
    bowGroup.rotation.set(0, 0.42, CANT);
    bowGroup.scale.setScalar(0.74);
  }
  st.onFit = fitCamera;
  fitCamera();

  let flight = null, drawn = 0, aimingNow = false, last = null, aimPt = null, back2 = 0;
  const HOME = new THREE.Vector3(0, 1.7, 4.5), LOOK = new THREE.Vector3(0, 1.95, -DIST);
  const FLY_MS = 1050, HOLD_MS = 1500, RETURN_MS = 700, DRAW = 0.36;
  let kick = 0, thud = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), look = new THREE.Vector3().copy(LOOK);
  st.frame((dt, now) => {
    // pulling the string back while you aim (slowly, like a real draw)
    drawn += ((aimingNow ? 1 : 0) - drawn) * Math.min(1, dt * 3.2);
    // let go: the string snaps forward and hums, the bow kicks in the hand
    kick = Math.max(0, kick - dt * 3.2);
    const hum = kick * Math.sin(now * 95) * 0.022;
    setString(drawn * DRAW + hum);
    nocked.position.z = -0.8 + drawn * DRAW;
    bowGroup.rotation.z = CANT - drawn * 0.05 + kick * 0.09;
    bowGroup.rotation.x = kick * 0.12 + (aimingNow ? Math.sin(now * 1.7) * 0.006 * drawn : 0); // a held bow is never quite still
    nocked.visible = !flight;
    // the eye narrows on the target as the string comes back
    const fov = baseFov - drawn * 7;
    if (!flight && !back2 && Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    // the target rocks on its stand when an arrow thumps in
    thud = Math.max(0, thud - dt * 2.4);
    target.rotation.x = -thud * 0.05 * Math.sin(now * 38);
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
        a.userData.spin.rotation.z += dt * 26; // the feathers spin it
        trail.visible = true;
        trail.children.forEach((d, i) => { arcPoint(flight.from, to, Math.max(0, ke - (i + 1) * 0.012), d.position); d.scale.setScalar(Math.max(0.05, 0.75 - i * 0.05)); });
        trailMat.opacity = 0.55 * Math.min(1, k * 6);
        if (k >= 1) { flight.landed = true; flight.landedAt = performance.now(); thud = 1; trail.visible = false; }
      } else {
        // it quivers in the straw for a moment
        const q = Math.max(0, 1 - (performance.now() - flight.landedAt) / 420);
        flight.arrow.rotation.x += Math.sin(now * 70) * 0.012 * q;
      }
      // camera: behind the arrow while it flies, then a close look at the target
      const chase = flight.landed ? 1 : k;
      tmp.copy(flight.arrow.position).add(new THREE.Vector3(0.22, 0.2, 1.25)); // close behind its feathers
      tmp2.set(0.25, 2.15, -DIST + 2.6);
      camera.position.lerpVectors(HOME, chase < 0.75 ? tmp : tmp2, chase < 0.75 ? Math.min(1, chase * 1.6) : 1);
      // always look past the arrow at the target (looking AT a fast arrow lags and ends up staring at the grass)
      look.lerp(chase < 0.75 ? tmp2.copy(flight.arrow.position).lerp(onFace({ x: 0, y: 0 }), 0.45) : onFace({ x: 0, y: 0 }), Math.min(1, dt * 12));
      camera.lookAt(look);
      bowGroup.visible = t < 140; // you see the string snap, then you are off after the arrow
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
      kick = 1;
      flight = { arrow, from, to: null, guess: onFace(guess || { x: 0, y: 0 }), t0: performance.now(), had: (last?.mine || []).length, hadTheirs: (last?.theirs || []).length };
      aimingNow = false; aimPt = null;
    },
    busy: () => !!flight || !!back2,
  };
  return view;
}
