// 3D pieces for the quick duels: two gloved hands for Rock Paper Scissors, and the coin for Number Duel.
import { THREE, createStage, canvasTexture, roomLights, makeSparks } from '/versusx/three-kit.js';

const ME = '#c8ff3d', THEM = '#ff5c7a';
const lerp = (a, b, k) => a + (b - a) * k;

// how far each finger is curled (index, middle, ring, pinky: 0 straight, 1 folded), how far the straight
// ones fan out, and where the thumb goes
const POSES = {
  rock: { curl: [1, 1, 1, 1], fan: 0, thumb: 1 },
  paper: { curl: [0.04, 0, 0.03, 0.08], fan: 1, thumb: 0 },
  scissors: { curl: [0.02, 0.02, 1, 1], fan: 1.5, thumb: 1 },
};

// a left hand seen from the palm side, pointing along +x; the other player's is its mirror image
function makeHand(color) {
  const root = new THREE.Group(), hand = new THREE.Group();
  root.add(hand);
  const glove = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, envMapIntensity: 0.7 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#16263a', roughness: 0.5, clearcoat: 0.4 });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  // the palm: one soft shape
  const palm = add(hand, new THREE.SphereGeometry(0.62, 40, 28), glove, 0.42, 0, 0); palm.scale.set(1.02, 0.98, 0.46);
  add(hand, new THREE.CapsuleGeometry(0.27, 0.42, 10, 24), glove, 0.72, 0, 0).scale.set(1, 1.1, 0.8); // the knuckle ridge
  // the cuff and sleeve
  const cuff = add(hand, new THREE.TorusGeometry(0.36, 0.13, 18, 48), glove, -0.2, 0, 0); cuff.rotation.y = Math.PI / 2;
  const sleeve = add(hand, new THREE.CylinderGeometry(0.4, 0.52, 2.6, 40), dark, -1.55, 0, 0); sleeve.rotation.z = -Math.PI / 2;
  const band = add(hand, new THREE.CylinderGeometry(0.425, 0.435, 0.12, 40), glove, -0.62, 0, 0); band.rotation.z = -Math.PI / 2;

  // a bone: a capsule from the joint along +x, with the next joint at its end
  const bone = (parent, len, r) => {
    const j = new THREE.Group(); parent.add(j);
    const m = add(j, new THREE.CapsuleGeometry(r, len, 8, 20), glove, len / 2, 0, 0); m.rotation.z = Math.PI / 2;
    return j;
  };
  const fingers = [0, 1, 2, 3].map((i) => {
    const y = 0.42 - i * 0.275, k = [0.95, 1.05, 0.98, 0.8][i], r = [0.142, 0.146, 0.14, 0.126][i];
    const a = bone(hand, 0.42 * k, r); a.position.set(0.86 - [0.03, 0, 0.03, 0.1][i], y, 0.02);
    const b = bone(a, 0.32 * k, r * 0.96); b.position.x = 0.42 * k;
    const c = bone(b, 0.2 * k, r * 0.92); c.position.x = 0.32 * k;
    return { a, b, c, fan: [0.15, 0.03, -0.1, -0.23][i] };
  });
  const thumb = bone(hand, 0.4, 0.155), tip = bone(thumb, 0.24, 0.145); tip.position.x = 0.4;

  const now = { curl: [1, 1, 1, 1], fan: 0, thumb: 1 }, want = { ...POSES.rock };
  function apply() {
    fingers.forEach((f, i) => {
      const c = now.curl[i];
      f.a.rotation.set(0, -1.5 * c, f.fan * now.fan * (1 - c));
      f.b.rotation.y = -1.75 * c; f.c.rotation.y = -1.1 * c;
    });
    const t = now.thumb; // 0: out to the side, 1: folded across the fingers
    thumb.position.set(lerp(0.2, 0.42, t), lerp(0.42, 0.5, t), lerp(0.08, 0.4, t));
    thumb.rotation.set(0, lerp(-0.15, -0.35, t), lerp(0.95, -0.55, t));
    tip.rotation.set(0, lerp(0, 0.35, t), lerp(-0.25, -0.55, t));
  }
  apply();
  return {
    root, hand, glove,
    pose(name) { Object.assign(want, POSES[name]); },
    update(dt, speed = 14) {
      const k = 1 - Math.exp(-speed * dt);
      now.curl = now.curl.map((c, i) => lerp(c, want.curl[i], k));
      now.fan = lerp(now.fan, want.fan, k); now.thumb = lerp(now.thumb, want.thumb, k);
      apply();
    },
  };
}

function backdrop(scene) {
  scene.background = canvasTexture(16, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0c2744'); g.addColorStop(0.55, '#14407a'); g.addColorStop(1, '#0a1b30'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  // slow rays behind the hands
  const rays = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5, map: canvasTexture(1024, 1024, (x, w) => {
    x.translate(w / 2, w / 2);
    for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); const g = x.createRadialGradient(0, 0, 30, 0, 0, w / 2); g.addColorStop(0, 'rgba(120,190,255,.32)'); g.addColorStop(1, 'rgba(120,190,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, w / 2, -0.13, 0.13); x.fill(); }
  }) }));
  rays.position.z = -5; scene.add(rays);
  return rays;
}

export async function createHands(host) {
  const st = await createStage(host, { fov: 32 });
  if (!st) return null;
  const { scene, camera } = st;
  const rays = backdrop(scene);
  roomLights(scene, { key: [-2, 7, 8], size: 6, intensity: 1.9 });
  const A = makeHand(ME), B = makeHand(THEM); // me on the left, them on the right
  B.root.scale.x = -1;
  scene.add(A.root, B.root);
  const sparks = makeSparks(scene, { glow: true });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  ring.position.set(0, 0.1, -0.6); scene.add(ring);
  let gap = 2.05, shake = 0;
  st.onFit = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360), a = camera.aspect || 1.3;
    const d = Math.max(2.95 / (half * Math.min(a, 1.9)), 2.05 / half);
    camera.position.set(0, 0.45, d); camera.lookAt(0, 0.05, 0);
  };
  st.fit();
  let locked = false, ready = false, th = null, pick = null;
  const BEAT = 0.26;
  st.frame((dt, now) => {
    rays.rotation.z += dt * 0.05;
    const idle = (h, side, phase, on) => {
      h.root.position.set(side * gap + side * (on ? -0.18 : 0), Math.sin(now * 1.7 + phase) * 0.05, 0);
      h.root.rotation.set(-0.12, side * -0.12, side * -0.1 + Math.sin(now * 1.3 + phase) * 0.025);
    };
    if (!th) { idle(A, -1, 0, locked); idle(B, 1, 1.4, ready); if (ready) B.root.rotation.z += Math.sin(now * 9) * 0.02; }
    else {
      th.t += dt;
      const beat = th.t / BEAT, open = beat >= 3;
      if (!open) { // rock… paper… scissors: three pumps from the elbow
        const lift = Math.abs(Math.sin(beat * Math.PI));
        for (const [h, s] of [[A, -1], [B, 1]]) {
          h.root.position.set(s * gap, lift * 0.62 - 0.12, 0);
          h.root.rotation.set(-0.12, s * -0.12, s * (-0.1 - lift * 0.42));
        }
      } else {
        if (!th.shown) {
          th.shown = true; A.pose(th.me); B.pose(th.them); shake = 0.16;
          ring.material.color.set(th.win === 'me' ? ME : th.win === 'them' ? THEM : '#ffffff'); th.ring = 0;
          th.onReveal?.();
        }
        const u = Math.min(1, (th.t - BEAT * 3) / 0.34), e = 1 - (1 - u) ** 3, after = th.t - BEAT * 3 - 0.42;
        const hit = after > 0 ? Math.min(1, after / 0.22) : 0, back = after > 0.22 ? Math.min(1, (after - 0.22) / 0.5) : 0;
        if (hit > 0 && !th.sparked && th.win) { th.sparked = true; shake = 0.28; sparks.burst(new THREE.Vector3(th.win === 'me' ? 0.7 : -0.7, 0, 0.5), th.win === 'me' ? ME : THEM, 90); }
        for (const [h, s, who] of [[A, -1, 'me'], [B, 1, 'them']]) {
          const wins = th.win === who, loses = th.win && !wins;
          const push = wins ? hit * 0.62 - back * 0.32 : loses ? -(hit * 0.55) : 0;
          h.root.position.set(s * (gap - 0.28 * e - push), loses ? -0.5 * back : wins ? 0.12 * back + Math.sin(now * 6) * 0.03 * back : 0, wins ? 0.35 * hit : 0);
          h.root.rotation.set(-0.12, s * -0.12, s * (-0.06 + (loses ? 0.42 * back : 0)));
          h.glove.color.set(who === 'me' ? ME : THEM).lerp(new THREE.Color('#2a3a4a'), loses ? 0.55 * back : 0);
        }
        th.ring += dt; const r = Math.min(1, th.ring / 0.6);
        ring.scale.setScalar(1 + r * 5); ring.material.opacity = 0.7 * (1 - r);
      }
    }
    A.update(dt, th ? 24 : 12); B.update(dt, th ? 24 : 12);
    sparks.update(dt);
    shake = Math.max(0, shake - dt * 0.7);
    scene.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
  });
  return {
    // between throws: your hand shows what you locked in, theirs stays a fist (it trembles once they're ready)
    idle(mine, isReady) {
      if (th) { th = null; for (const [h, c] of [[A, ME], [B, THEM]]) h.glove.color.set(c); }
      if (pick !== mine) { pick = mine; A.pose(mine || 'rock'); }
      B.pose('rock'); locked = !!mine; ready = isReady;
    },
    throw(me, them, win, onReveal) { pick = null; A.pose('rock'); B.pose('rock'); th = { t: 0, me, them, win, onReveal, shown: false, ring: 0 }; },
  };
}

// The coin toss: it spins up, turns over and lands showing who goes first.
export async function createCoin(host) {
  const st = await createStage(host, { fov: 34 });
  if (!st) return null;
  const { scene, camera } = st;
  backdrop(scene);
  roomLights(scene, { key: [-3, 8, 7], size: 6, intensity: 2.2 });
  const face = (top, col, ink) => canvasTexture(512, 512, (x, w) => {
    x.translate(w / 2, w / 2); x.rotate(Math.PI / 2);
    const g = x.createRadialGradient(-60, -80, 20, 0, 0, w / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, col); g.addColorStop(1, col);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, w / 2, 0, 7); x.fill();
    x.strokeStyle = ink; x.globalAlpha = 0.45; x.lineWidth = 10; x.beginPath(); x.arc(0, 0, w * 0.43, 0, 7); x.stroke(); x.globalAlpha = 1;
    let size = 150; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    do { x.font = `900 ${size}px Inter, Arial, sans-serif`; size -= 8; } while (x.measureText(top).width > w * 0.72 && size > 30);
    x.fillText(top, 0, 6);
  });
  const rim = new THREE.MeshPhysicalMaterial({ color: '#f2b705', metalness: 0.85, roughness: 0.25 });
  const mat = (map) => new THREE.MeshPhysicalMaterial({ map, metalness: 0.15, roughness: 0.32, clearcoat: 0.7 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.14, 96), [rim, mat(null), mat(null)]);
  coin.castShadow = true; scene.add(coin);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.25; floor.receiveShadow = true; scene.add(floor);
  const sparks = makeSparks(scene, { glow: true });
  st.onFit = () => { const d = Math.max(6.4, 4.2 / (camera.aspect || 1)); camera.position.set(0, 1.1, d); camera.lookAt(0, 0.35, 0); };
  st.fit();
  let toss = null;
  coin.rotation.x = Math.PI / 2;
  st.frame((dt, now) => {
    sparks.update(dt);
    if (!toss) { coin.position.y = Math.sin(now * 2) * 0.05; return; }
    toss.t += dt;
    const k = Math.min(1, toss.t / 1.35), up = Math.sin(Math.PI * Math.min(1, k * 1.04));
    coin.position.y = -0.05 + up * 1.75;
    // whole turns plus the half turn that puts the winner's side to the front
    coin.rotation.x = Math.PI / 2 + (1 - (1 - k) ** 1.7) * (Math.PI * 12 + (toss.meFirst ? 0 : Math.PI));
    coin.rotation.z = Math.sin(k * Math.PI) * 0.25;
    if (k >= 1 && !toss.done) { toss.done = true; sparks.burst(new THREE.Vector3(0, -0.6, 0.6), toss.meFirst ? ME : THEM, 80); toss.then?.(); }
    if (toss.done) { const a = Math.min(1, (toss.t - 1.35) / 0.35); coin.scale.setScalar(1 + Math.sin(a * Math.PI) * 0.16); }
  });
  return {
    toss(meName, themName, meFirst, then) {
      coin.material[1].map = face(meName, ME, '#0b1a24'); coin.material[2].map = face(themName, THEM, '#ffffff');
      coin.material[1].needsUpdate = coin.material[2].needsUpdate = true;
      toss = { t: 0, meFirst, then };
    },
  };
}
