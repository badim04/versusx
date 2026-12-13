// Racing 3D scene, neon night style: a glowing city circuit, reflective cars with neon underglow and
// light trails, holographic item boxes, sparks and explosions, all lit up with bloom.
// Everything is built in code (no image or model files). Three.js and its add-ons are vendored.
import { TRACK, HALF, VERGE, CHECKPOINTS, pointAt, locate, boxSpots } from '/versusx/games/racing/track.js';
import { CARS } from '/versusx/games/racing/physics.js';

let THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
export async function loadThree() {
  if (THREE) return;
  const [three, ec, rp, ub, op] = await Promise.all([
    import('/versusx/vendor/three.module.min.js'), import('/versusx/vendor/addons/EffectComposer.js'), import('/versusx/vendor/addons/RenderPass.js'),
    import('/versusx/vendor/addons/UnrealBloomPass.js'), import('/versusx/vendor/addons/OutputPass.js'),
  ]);
  THREE = three;
  ({ EffectComposer } = ec); ({ RenderPass } = rp); ({ UnrealBloomPass } = ub); ({ OutputPass } = op);
}

export const NEON = ['#ff2bd6', '#22e4ff', '#ffd23f', '#7dff4f']; // player colours: magenta, cyan, gold, green
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y); // game ground (x, y) -> Three.js (x, up, -z)
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// a colour pushed above 1 so the bloom picks it up
function neon(hex, k = 2.6, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ toneMapped: false, ...opts });
  m.color.set(hex).multiplyScalar(k);
  return m;
}
function canvasTexture(w, h, draw, repeat = null) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const glowDot = () => canvasTexture(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});

// a strip along the track between two sideways offsets (y = height); wall: a vertical strip of that height
function strip(o1, o2, y, material, { every = 1, wall = 0, skip = null } = {}) {
  const pos = [], uv = [];
  let along = 0;
  for (let i = 0; i < TRACK.N; i += every) {
    const k = (i + every) % TRACK.N;
    if (skip?.(i)) { along += TRACK.step * every; continue; }
    const P = (j, o) => [TRACK.x[j] - TRACK.ty[j] * o, TRACK.y[j] + TRACK.tx[j] * o];
    const [a, b, c, d] = [P(i, o1), P(i, o2), P(k, o1), P(k, o2)];
    const u0 = along / 10, u1 = (along + TRACK.step * every) / 10;
    along += TRACK.step * every;
    const quad = wall
      ? [[a, 0, u0, 0], [a, wall, u0, 1], [c, 0, u1, 0], [a, wall, u0, 1], [c, wall, u1, 1], [c, 0, u1, 0]]
      : [[a, y, u0, 0], [b, y, u0, 1], [c, y, u1, 0], [b, y, u0, 1], [d, y, u1, 1], [c, y, u1, 0]];
    for (const [[x, z], h, u, v] of quad) { pos.push(x, wall ? h + y : h, -z); uv.push(u, v); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

// ============================== the world ==============================
function buildWorld(scene, q) {
  scene.background = new THREE.Color('#05030f');
  scene.fog = new THREE.FogExp2('#0d0624', 0.0032);
  scene.add(new THREE.HemisphereLight('#7a5cff', '#0a0418', 0.9));
  const moon = new THREE.DirectionalLight('#b9c8ff', 1.4);
  moon.position.set(-200, 300, 120);
  scene.add(moon);
  // sky: a glowing horizon band and stars
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {},
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){
      float h = p.y;
      vec3 top = vec3(.01,.005,.04), mid = vec3(.10,.02,.20), glow = vec3(.85,.12,.60);
      vec3 c = mix(mid, top, smoothstep(.0,.45,h));
      c += glow * exp(-abs(h) * 18.) * .9 + vec3(.1,.5,.9) * exp(-abs(h - .02) * 40.) * .35;
      gl_FragColor = vec4(c, 1.);
    }`,
  }));
  scene.add(sky);
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = rnd() * Math.PI * 2, h = 0.08 + rnd() * 0.9, r = 760;
    starPos.push(Math.cos(a) * r * Math.cos(h), Math.sin(h) * r, Math.sin(a) * r * Math.cos(h));
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3)),
    new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, color: '#cfd8ff', fog: false, transparent: true, opacity: 0.8 }));
  scene.add(stars);

  // the ground: a dark glowing grid
  const grid = canvasTexture(256, 256, (x) => {
    x.fillStyle = '#04040c'; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(120,70,255,.55)'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(80,200,255,.18)'; x.lineWidth = 1;
    for (let i = 64; i < 256; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  }, [160, 160]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshBasicMaterial({ map: grid }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // tarmac: dark and glossy, reflecting the neon
  const asphalt = canvasTexture(256, 256, (x) => {
    x.fillStyle = '#16161f'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${150 + rnd() * 100},${150 + rnd() * 100},255,${rnd() * 0.08})`; x.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  }, [1, 1]);
  const road = strip(-HALF - 0.6, HALF + 0.6, 0.05, new THREE.MeshStandardMaterial({ color: '#2a2a38', map: asphalt, roughness: 0.32, metalness: 0.55 }));
  road.material.map.repeat.set(1, 1);
  scene.add(road);
  // neon edge lines: magenta on the left, cyan on the right; dashes down the middle
  scene.add(strip(HALF, HALF + 0.45, 0.08, neon('#ff2bd6', 2.2)));
  scene.add(strip(-HALF - 0.45, -HALF, 0.08, neon('#22e4ff', 2.2)));
  scene.add(strip(-0.15, 0.15, 0.08, neon('#8f7bff', 1.1), { skip: (i) => i % 4 >= 2 }));
  // chevrons on the run-off showing the direction, on the outside of bends
  // barriers: see-through glowing panels with a bright rail on top
  const panel = canvasTexture(64, 64, (x) => {
    const g = x.createLinearGradient(0, 64, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, 0, 3, 64);
  }, [1, 1]);
  for (const [side, col] of [[1, '#ff2bd6'], [-1, '#22e4ff']]) {
    const o = side * (HALF + VERGE);
    const m = new THREE.MeshBasicMaterial({ map: panel, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: 0.55, toneMapped: false });
    m.color.set(col);
    scene.add(strip(o, o, 0, m, { wall: 1.3 }));
    scene.add(strip(o, o, 1.3, neon(col, 2.4), { wall: 0.12 }));
  }
  // start line: chequered glow
  const p0 = pointAt(0);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 2.4), new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 32, (x) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#0a0a12' : '#e8f6ff'; x.fillRect(i * 8, j * 8, 8, 8); } }),
    toneMapped: false,
  }));
  line.rotation.set(-Math.PI / 2, 0, p0.a + Math.PI / 2);
  line.position.copy(V(p0.x, p0.y, 0.09));
  scene.add(line);
  // neon arches over the road at every checkpoint (the start one is the big branded gate)
  for (let k = 0; k < CHECKPOINTS; k++) {
    const p = pointAt((k * TRACK.length) / CHECKPOINTS);
    const start = k === 0, r = HALF + VERGE + (start ? 1.5 : 0.3);
    const col = start ? '#c8ff3d' : k % 2 ? '#ff2bd6' : '#22e4ff';
    const arch = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, start ? 0.35 : 0.2, 8, 48, Math.PI), neon(col, start ? 1.3 : 1.2));
    arch.add(ring);
    if (start) {
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r + 1.4, 0.14, 8, 48, Math.PI), neon('#22e4ff', 1.2));
      arch.add(ring2);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), new THREE.MeshBasicMaterial({
        transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false,
        map: canvasTexture(1024, 150, (x, w, h) => {
          x.shadowColor = '#c8ff3d'; x.shadowBlur = 24; x.fillStyle = '#eaffb0';
          x.font = '900 104px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText('CANTBEATME', w / 2, h / 2 + 6);
        }),
      }));
      sign.material.color.setScalar(1.1);
      sign.position.y = r + 3.4;
      arch.add(sign);
    }
    arch.position.copy(V(p.x, p.y));
    arch.rotation.y = p.a + Math.PI / 2;
    scene.add(arch);
  }
  // the city: dark towers with lit windows and neon roof lines
  const towerTex = canvasTexture(128, 256, (x) => {
    x.fillStyle = '#07070f'; x.fillRect(0, 0, 128, 256);
    for (let r = 4; r < 256; r += 10) for (let c = 6; c < 128; c += 12) {
      if (rnd() < 0.45) continue;
      const hue = rnd() < 0.6 ? '255,214,140' : rnd() < 0.5 ? '120,220,255' : '255,120,230';
      x.fillStyle = `rgba(${hue},${0.35 + rnd() * 0.65})`; x.fillRect(c, r, 6, 5);
    }
  });
  const towers = [];
  seed = 11;
  for (let n = 0; n < 1600 && towers.length < (q.low ? 110 : 190); n++) {
    const x = -420 + rnd() * 1050, y = -260 + rnd() * 920;
    const at = locate(x, y);
    if (Math.abs(at.d) < HALF + VERGE + 14) continue;
    const near = Math.abs(at.d) < 60;
    towers.push([x, y, near ? 8 + rnd() * 22 : 25 + rnd() * 110, 8 + rnd() * 14, 8 + rnd() * 14, rnd() * Math.PI]);
  }
  const tGeo = new THREE.BoxGeometry(1, 1, 1);
  tGeo.translate(0, 0.5, 0);
  const tMat = new THREE.MeshBasicMaterial({ map: towerTex, color: '#ffffff' });
  tMat.color.setScalar(1.25);
  const city = new THREE.InstancedMesh(tGeo, tMat, towers.length);
  const roof = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), neon('#ffffff', 1), towers.length);
  const mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  towers.forEach(([x, y, h, w, d, rot], i) => {
    qq.setFromAxisAngle(up, rot);
    city.setMatrixAt(i, mtx.compose(V(x, y), qq, sc.set(w, h, d)));
    roof.setMatrixAt(i, mtx.compose(V(x, y, h + 0.2), qq, sc.set(w + 0.3, 0.35, d + 0.3)));
    roof.setColorAt(i, col.set(NEON[i % 4]).multiplyScalar(2.2));
  });
  scene.add(city, roof);
  // floating holo billboards
  const ads = ['RACE · WIN · REPEAT', 'CBM TOKEN', 'NO LIMITS', 'HARBOUR LOOP'];
  for (let i = 0; i < 6; i++) {
    const s = (i + 0.5) * (TRACK.length / 6), p = pointAt(s, (i % 2 ? 1 : -1) * (HALF + VERGE + 16));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(26, 7), new THREE.MeshBasicMaterial({
      transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      map: canvasTexture(512, 140, (x, w, h) => {
        const c = NEON[i % 4];
        x.strokeStyle = c; x.lineWidth = 6; x.shadowColor = c; x.shadowBlur = 18; x.strokeRect(8, 8, w - 16, h - 16);
        x.fillStyle = c; x.font = '900 54px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(ads[i % ads.length], w / 2, h / 2 + 3);
      }),
    }));
    board.material.color.setScalar(1.6);
    board.position.copy(V(p.x, p.y, 13));
    board.rotation.y = p.a + Math.PI / 2 * (i % 2 ? 1 : -1);
    scene.add(board);
  }
  // item boxes: holographic cubes
  const boxGeo = new THREE.BoxGeometry(1.7, 1.7, 1.7);
  const edges = new THREE.EdgesGeometry(boxGeo);
  const qTex = canvasTexture(128, 128, (x) => {
    x.fillStyle = 'rgba(40,200,255,.18)'; x.fillRect(0, 0, 128, 128);
    x.shadowColor = '#22e4ff'; x.shadowBlur = 16; x.fillStyle = '#d8fbff';
    x.font = '900 96px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 64, 70);
  });
  const boxFace = new THREE.MeshBasicMaterial({ map: qTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  boxFace.color.setScalar(1.4);
  const boxEdge = new THREE.LineBasicMaterial({ toneMapped: false });
  boxEdge.color.set('#22e4ff').multiplyScalar(3);
  const itemBoxes = boxSpots().map((b) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(boxGeo, boxFace), new THREE.LineSegments(edges, boxEdge));
    g.position.copy(V(b.x, b.y, 1.4));
    scene.add(g);
    return g;
  });
  return { itemBoxes };
}

// ============================== vehicles ==============================
// Side profiles (x forward, y up, metres) extruded across the width with rounded edges.
const PROFILES = {
  vortex: { body: [[-2.3, 0.28], [2.3, 0.28], [2.32, 0.46], [1.3, 0.66], [0.2, 0.78], [-1.7, 0.84], [-2.3, 0.86]], cabin: [[1.15, 0.66], [0.15, 1.08], [-0.9, 1.08], [-1.75, 0.8]], cw: 1.35, wing: true, wheels: [1.45, -1.45], r: 0.38 },
  fulmine: { body: [[-2.25, 0.3], [2.25, 0.3], [2.27, 0.52], [1.25, 0.72], [-2.25, 0.86]], cabin: [[1.15, 0.72], [0.3, 1.16], [-0.9, 1.16], [-1.95, 0.86]], cw: 1.45, spoiler: true, wheels: [1.45, -1.45], r: 0.38 },
  kestrel: { body: [[-2.15, 0.32], [2.15, 0.32], [2.17, 0.58], [1.0, 0.8], [-2.15, 0.88]], cabin: [[0.9, 0.8], [0.15, 1.3], [-1.15, 1.3], [-1.95, 0.88]], cw: 1.5, wheels: [1.35, -1.35], r: 0.37 },
  volta: { body: [[-2.35, 0.3], [2.35, 0.3], [2.37, 0.56], [1.3, 0.78], [-2.35, 0.84]], cabin: [[1.25, 0.78], [0.45, 1.27], [-1.3, 1.27], [-2.3, 0.86]], cw: 1.55, lightbar: true, wheels: [1.5, -1.5], r: 0.38 },
  ridgeback: { body: [[-2.1, 0.55], [2.1, 0.55], [2.15, 1.2], [1.0, 1.34], [-2.1, 1.34]], cabin: [[0.95, 1.34], [0.5, 2.0], [-2.0, 2.0], [-2.05, 1.34]], cw: 1.8, spare: true, roofbar: true, wheels: [1.35, -1.35], r: 0.52 },
  hauler: { body: [[-2.8, 0.55], [2.8, 0.55], [2.82, 1.15], [1.6, 1.3], [-2.8, 1.3]], cabin: [[1.5, 1.3], [1.0, 2.02], [-0.45, 2.02], [-0.5, 1.3]], cw: 1.8, bed: true, wheels: [1.75, -1.7], r: 0.48 },
  titan: { cab: [[1.4, 0.6], [3.6, 0.6], [3.62, 2.5], [3.25, 3.2], [1.4, 3.2]], box: [-3.5, 1.2, 0.95, 3.6], wheels: [2.6, -1.4, -2.6], r: 0.55, stacks: 1.3 },
  longhaul: { cab: [[1.9, 0.6], [4.15, 0.6], [4.17, 2.5], [3.8, 3.2], [1.9, 3.2]], trailer: true, wheels: [3.2, 0.9, -0.3], r: 0.55, stacks: 1.7 },
};

function extrude(points, width, material, bevel = 0.12) {
  const sh = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

export function makeCar(id, color, q) {
  const spec = CARS[id], P = PROFILES[id], W = spec.wid;
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 });
  paint.color.multiplyScalar(0.7);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#05070d', metalness: 0.9, roughness: 0.04, envMapIntensity: 2 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0b0c12', metalness: 0.4, roughness: 0.6 });
  const trim = neon(color, 2.6);
  const head = neon('#e9f8ff', 3), tail = neon('#ff1e3c', 3);
  const box = (l, h, w, x, y, z, m, parent = g) => {
    const b = new THREE.Mesh(BOX, m);
    b.scale.set(l, h, w); b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const wheel = (x, z, r, parent = g) => {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(CYL, dark);
    tyre.scale.set(r, 0.34, r);
    w.add(tyre);
    const rim = new THREE.Mesh(RING, trim);
    rim.scale.setScalar(r * 0.78);
    rim.position.y = 0.18 * Math.sign(z);
    w.add(rim);
    w.rotation.x = Math.PI / 2;
    w.position.set(x, r, z);
    parent.add(w);
    return w;
  };
  const wheels = [];
  const front = spec.len / 2, half = W / 2;
  if (P.body) {
    g.add(extrude(P.body, W, paint, 0.14));
    g.add(extrude(P.cabin, P.cw, glass, 0.1));
    // neon side strips and lights
    const yb = P.body[0][1] + 0.12;
    for (const s of [1, -1]) box(spec.len * 0.78, 0.05, 0.03, 0, yb, s * (half + 0.01), trim);
    const yl = (P.body[2][1] + P.body[0][1]) / 2 + 0.06;
    const rear = P.body[0][0] - 0.15, nose = P.body[1][0] + 0.15, yt = (P.body[0][1] + P.body.at(-1)[1]) / 2;
    for (const s of [1, -1]) box(0.05, 0.09, 0.55, nose + 0.02, yl, s * (half - 0.42), head);
    box(0.06, (P.body.at(-1)[1] - P.body[0][1]) * 0.8, W - 0.25, rear, yt, 0, dark);
    box(0.06, 0.08, W - 0.35, rear - 0.04, yt + 0.12, 0, tail);
    for (const s of [1, -1]) box(0.06, 0.16, 0.36, rear - 0.05, yt + 0.12, s * (half - 0.35), tail);
    for (const s of [1, -1]) { const ex = new THREE.Mesh(RING, neon('#ff8a3d', 2)); ex.scale.setScalar(0.12); ex.rotation.y = Math.PI / 2; ex.position.set(rear - 0.06, P.body[0][1] + 0.12, s * 0.35); g.add(ex); }
    if (P.wing) { box(0.45, 0.06, W, -2.1, 1.18, 0, paint); for (const s of [1, -1]) box(0.12, 0.34, 0.08, -2.05, 0.98, s * 0.55, dark); box(0.44, 0.03, W, -2.1, 1.22, 0, trim); }
    if (P.spoiler) box(0.3, 0.06, W - 0.2, -2.1, 0.95, 0, dark);
    if (P.lightbar) box(0.04, 0.05, W - 0.2, front + 0.02, 0.62, 0, neon('#7ff6ff', 3));
    if (P.roofbar) { box(1.4, 0.08, 1.5, -0.5, 2.08, 0, dark); box(0.06, 0.1, 1.3, 0.25, 2.14, 0, head); }
    if (P.spare) { const sp = new THREE.Mesh(CYL, dark); sp.scale.set(0.48, 0.3, 0.48); sp.rotation.z = Math.PI / 2; sp.position.set(-2.25, 1.2, 0); g.add(sp); }
    if (P.bed) { for (const s of [1, -1]) box(2.9, 0.5, 0.1, -1.35, 1.5, s * (half - 0.05), paint); box(0.1, 0.5, W, -2.82, 1.5, 0, paint); box(2.9, 0.06, W - 0.2, -1.35, 1.32, 0, dark); }
    for (const x of P.wheels) for (const s of [1, -1]) wheels.push(wheel(x, s * (half - 0.08), P.r));
  } else {
    // trucks: a rounded cab, chassis, a cargo box or a whole trailer
    g.add(extrude(P.cab, 2.5, paint, 0.16));
    const cab0 = P.cab[0][0], cab1 = P.cab[1][0];
    box(0.06, 0.8, 2.2, cab1 + 0.05, 2.45, 0, glass);
    for (const s of [1, -1]) box(0.06, 0.12, 0.5, cab1 + 0.08, 1.0, s * 0.85, head);
    box(0.05, 0.08, 2.3, cab1 + 0.08, 3.05, 0, trim);
    box(cab1 - cab0 + 4, 0.4, 1.5, (cab1 + cab0) / 2 - 2, 0.85, 0, dark);
    for (const s of [1, -1]) { const st = new THREE.Mesh(CYL, neon('#c9d4ff', 1.2)); st.scale.set(0.12, 3.2, 0.12); st.position.set(P.stacks, 2.6, s * 1.15); g.add(st); }
    if (P.box) {
      const [x0, x1, y0, y1] = P.box;
      const cargo = extrude([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 2.5, new THREE.MeshStandardMaterial({ color: '#141626', metalness: 0.6, roughness: 0.35 }), 0.1);
      g.add(cargo);
      for (const s of [1, -1]) box(x1 - x0, 0.08, 0.03, (x0 + x1) / 2, y0 + 0.6, s * 1.27, trim);
      box(x1 - x0, 0.06, 2.5, (x0 + x1) / 2, y1 + 0.05, 0, trim);
      box(0.04, 0.08, 2.2, x0 - 0.12, y0 + 0.3, 0, tail);
    }
    for (const x of P.wheels) for (const s of [1, -1]) wheels.push(wheel(x, s * 1.1, P.r));
  }
  let trailer = null;
  if (P.trailer) {
    trailer = new THREE.Group();
    trailer.position.set(0.4, 0, 0);
    const body = extrude([[-10.3, 1.0], [-0.1, 1.0], [-0.1, 3.9], [-10.3, 3.9]], 2.5, new THREE.MeshStandardMaterial({ color: '#141626', metalness: 0.6, roughness: 0.35 }), 0.12);
    trailer.add(body);
    for (const s of [1, -1]) { box(10, 0.1, 0.03, -5.2, 1.7, s * 1.27, trim, trailer); box(10, 0.04, 0.03, -5.2, 3.7, s * 1.27, trim, trailer); }
    box(0.04, 0.1, 2.2, -10.45, 1.3, 0, tail, trailer);
    for (const x of [-8.4, -9.6]) for (const s of [1, -1]) wheels.push(wheel(x, s * 1.1, 0.55, trailer));
    g.add(trailer);
  }
  // underglow
  const glowLen = id === 'longhaul' ? 7 : spec.len * 1.15;
  const under = new THREE.Mesh(new THREE.PlaneGeometry(glowLen + 1.2, W + 1.6), new THREE.MeshBasicMaterial({ map: UNDERGLOW(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  under.material.color.set(color).multiplyScalar(0.75);
  under.rotation.x = -Math.PI / 2;
  under.position.set(id === 'longhaul' ? 2 : 0, 0.1, 0);
  g.add(under);
  // shield bubble (a glowing rim)
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), SHIELD_MAT());
  shield.scale.set(Math.min(spec.len, 8) * 0.62 + 0.8, 2.4, W * 0.9 + 0.9);
  shield.position.set(id === 'longhaul' ? 2 : 0, 1.1, 0);
  shield.visible = false;
  g.add(shield);
  // nitro: twin plasma jets
  const flames = new THREE.Group();
  const back = id === 'longhaul' ? 0.6 : id === 'titan' ? -3.6 : -front;
  for (const s of [1, -1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.8, 10, 1, true), neon('#5fd4ff', 3.2, { transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.rotation.z = Math.PI / 2;
    f.position.set(back - 0.9, 0.55, s * 0.45);
    flames.add(f);
  }
  flames.visible = false;
  g.add(flames);
  return { group: g, paint, trailer, shield, flames, wheels, spec, id, trail: q.trails ? makeTrail(color) : null };
}
let BOX, CYL, RING, underTex, shieldMat;
const UNDERGLOW = () => (underTex ||= canvasTexture(128, 64, (x) => {
  const g = x.createRadialGradient(64, 32, 2, 64, 32, 64);
  g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(0.45, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 64);
}));
const SHIELD_MAT = () => (shieldMat ||= new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#4fe8ff').multiplyScalar(2.2) } },
  vertexShader: 'varying vec3 n; varying vec3 v; varying vec3 p; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); p = position; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `uniform float t; uniform vec3 c; varying vec3 n; varying vec3 v; varying vec3 p;
    void main(){ float f = pow(1. - abs(dot(n, v)), 2.2);
      float hex = step(.92, fract((p.y + t * .4) * 9.)) * .35;
      gl_FragColor = vec4(c * (f * 1.1 + hex + .04), 1.); }`,
}));

// light trail: a vertical ribbon through the last positions of the tail lights (Tron style)
const TRAIL_N = 22;
function makeTrail(color) {
  const pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 3), idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const c = new THREE.Color(color);
  for (let i = 0; i < TRAIL_N; i++) {
    const k = (1 - i / TRAIL_N) ** 1.8 * 0.9;
    for (const j of [0, 1]) col.set([c.r * k, c.g * k, c.b * k], (i * 2 + j) * 3);
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  mesh.frustumCulled = false;
  return { mesh, pts: [], pos };
}
function updateTrail(tr, x, y, on) {
  if (!on) { tr.pts.length = 0; tr.mesh.visible = false; return; }
  const last = tr.pts[0];
  if (!last || Math.hypot(last[0] - x, last[1] - y) > 0.9) { tr.pts.unshift([x, y]); if (tr.pts.length > TRAIL_N) tr.pts.pop(); }
  else { last[0] = x; last[1] = y; }
  tr.mesh.visible = tr.pts.length > 2;
  for (let i = 0; i < TRAIL_N; i++) {
    const p = tr.pts[Math.min(i, tr.pts.length - 1)] || [x, y];
    tr.pos.set([p[0], 0.45, -p[1], p[0], 0.62, -p[1]], i * 6);
  }
  tr.mesh.geometry.attributes.position.needsUpdate = true;
}

function nameTag(text, color) {
  const tex = canvasTexture(256, 64, (x) => {
    x.fillStyle = 'rgba(6,4,20,.75)'; x.strokeStyle = color; x.lineWidth = 3;
    x.beginPath(); x.roundRect(6, 8, 244, 48, 24); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.font = '800 26px Inter, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.fillText(text.length > 14 ? text.slice(0, 13) + '…' : text, 128, 33);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.15, 0.0375, 1);
  return s;
}

// ============================== particles ==============================
const PMAX = 420;
function makeParticles() {
  const pos = new Float32Array(PMAX * 3), col = new Float32Array(PMAX * 3), size = new Float32Array(PMAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { map: { value: glowDot() }, scale: { value: 300 } },
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float scale; void main(){ c = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.) * texture2D(map, gl_PointCoord); }',
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  const list = Array.from({ length: PMAX }, () => ({ life: 0 }));
  let next = 0;
  return {
    pts, mat,
    emit(x, h, z, vx, vy, vz, color, life, sz, grav = 9) {
      const p = list[next];
      next = (next + 1) % PMAX;
      Object.assign(p, { x, h, z, vx, vy, vz, life, max: life, sz, grav, r: color.r, g: color.g, b: color.b });
    },
    update(dt) {
      for (let i = 0; i < PMAX; i++) {
        const p = list[i];
        if (p.life <= 0) { size[i] = 0; continue; }
        p.life -= dt;
        p.vy -= p.grav * dt;
        p.x += p.vx * dt; p.h += p.vy * dt; p.z += p.vz * dt;
        if (p.h < 0.05) { p.h = 0.05; p.vy *= -0.4; }
        const k = Math.max(0, p.life / p.max);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.h; pos[i * 3 + 2] = p.z;
        col[i * 3] = p.r * k; col[i * 3 + 1] = p.g * k; col[i * 3 + 2] = p.b * k;
        size[i] = p.sz * (0.4 + k * 0.6);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
  };
}

// What shiny surfaces reflect: a dark room with neon light panels (pink, cyan, violet) and a soft top light.
function neonRoom() {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#06030f');
  const panel = (col, k, w, h, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.set(col).multiplyScalar(k);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    room.add(m);
  };
  panel('#ffffff', 1.4, 14, 3, 0, 8, 0, 0, Math.PI / 2); // soft light above
  panel('#ff2bd6', 3, 10, 1.2, 0, 2.5, -9);
  panel('#22e4ff', 3, 10, 1.2, 0, 2.5, 9);
  panel('#8f6bff', 2.5, 1.2, 8, -9, 3, 0, Math.PI / 2);
  panel('#ffb36b', 2, 1.2, 8, 9, 3, 0, Math.PI / 2);
  panel('#22e4ff', 1.2, 20, 20, 0, -1, 0, 0, Math.PI / 2);
  return room;
}

// ============================== the view ==============================
// q: quality { level 0..2, low: phone }
export async function createView(host, { coarse }) {
  await loadThree();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  BOX ||= new THREE.BoxGeometry(1, 1, 1);
  CYL ||= new THREE.CylinderGeometry(1, 1, 1, 18);
  RING ||= new THREE.TorusGeometry(1, 0.08, 6, 24);
  const q = { low: coarse, trails: true };
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'rc3d';
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(neonRoom(), 0.03).texture;
  scene.environmentIntensity = 1;
  const world = buildWorld(scene, q);
  const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.3, 1600);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.35, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const particles = makeParticles();
  scene.add(particles.pts);
  const v = {
    renderer, scene, camera, composer, bloom, particles, q, ...world, cars: {}, missiles: new Map(), mines: new Map(), booms: [],
    shakeT: 0, fps: [], quality: coarse ? 1 : 2, t: 0,
  };
  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const pr = Math.min(devicePixelRatio || 1, v.quality >= 2 ? 1.5 : v.quality === 1 ? 1.15 : 0.8);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    particles.mat.uniforms.scale.value = h * pr * 0.16;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(host);
  fit();
  v.fit = fit;
  return v;
}

export function placeCars(v, list) {
  for (const c of Object.values(v.cars)) { v.scene.remove(c.group); if (c.trail) v.scene.remove(c.trail.mesh); }
  v.cars = {};
  for (const { side, car, color, name } of list) {
    const m = makeCar(car, color, v.q);
    if (name) {
      m.tag = nameTag(name, color);
      m.tag.position.y = CARS[car].len > 6 ? 5.2 : 3.2;
      m.group.add(m.tag);
    }
    v.scene.add(m.group);
    if (m.trail) v.scene.add(m.trail.mesh);
    m.color = new THREE.Color(color);
    v.cars[side] = m;
  }
}

const ORANGE = { r: 2.4, g: 1.1, b: 0.3 }, WHITE = { r: 2.2, g: 2.2, b: 2.6 }, BLUE = { r: 0.5, g: 1.6, b: 3 };
// a burst of light and sparks at (x, y): kind 'boom' (missile/mine), 'spark' (scrape), 'zap' (shock), 'pickup'
export function burst(v, x, y, kind, color = null) {
  const P = v.particles, c0 = color ? { r: color.r * 2.5, g: color.g * 2.5, b: color.b * 2.5 } : ORANGE;
  const n = kind === 'boom' ? 70 : kind === 'pickup' ? 26 : kind === 'zap' ? 30 : 10;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = kind === 'boom' ? 6 + Math.random() * 16 : kind === 'pickup' ? 3 + Math.random() * 5 : 3 + Math.random() * 7;
    const c = kind === 'boom' ? (i % 3 ? ORANGE : WHITE) : kind === 'zap' ? { r: 2.6, g: 2.4, b: 0.6 } : kind === 'pickup' ? (i % 2 ? c0 : WHITE) : (i % 2 ? ORANGE : WHITE);
    P.emit(x, 0.6 + Math.random(), -y, Math.cos(a) * s, 2 + Math.random() * (kind === 'boom' ? 9 : 4), -Math.sin(a) * s, c, 0.4 + Math.random() * (kind === 'boom' ? 0.9 : 0.4), kind === 'boom' ? 1.2 : 0.55, kind === 'pickup' ? 0 : 9);
  }
  if (kind === 'boom') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), neon('#ff8a2a', 2.6, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 40), neon('#ffd23f', 2.4, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ball.position.copy(V(x, y, 1));
    ring.position.copy(V(x, y, 0.2));
    v.scene.add(ball, ring);
    v.booms.push({ ball, ring, t: 0 });
  }
}
export const shake = (v, amount) => (v.shakeT = Math.max(v.shakeT, amount));

// Draw one frame. f: { cars: [{ side, x, y, a, spin, stun, shield, nitro, slow, dnf, speed }], me (my car), phase,
//   finished, ended, boxes, shots, mines, since }
export function render(v, f, dt) {
  v.t += dt;
  const tm = v.t;
  // keep the frame rate up: step the quality down on slow devices
  v.fps.push(dt);
  if (v.fps.length >= 60) {
    const avg = v.fps.reduce((a, b) => a + b, 0) / v.fps.length;
    v.fps.length = 0;
    if (avg > 1 / 38 && v.quality > 0) { v.quality--; v.fit(); if (v.quality === 0) v.q.trails = false; }
  }
  for (const c of f.cars) {
    const m = v.cars[c.side];
    if (!m) continue;
    m.group.position.copy(V(c.x, c.y));
    m.group.rotation.y = c.a + (c.stun > 0 ? c.spin : 0);
    m.group.visible = !c.dnf || Math.floor(tm * 3) % 2 === 0;
    m.shield.visible = c.shield > 0;
    m.flames.visible = c.nitro > 0;
    if (m.flames.visible) for (const fl of m.flames.children) fl.scale.set(1, 0.7 + Math.random() * 0.7, 1);
    m.paint.emissive.set(c.slow > 0 && Math.random() < 0.5 ? '#3355ff' : '#000000');
    // wheels turn with the speed
    const spin = (c.speed || 0) * dt / (m.spec.len > 6 ? 0.55 : 0.4);
    for (const w of m.wheels) w.rotation.y -= spin;
    if (m.trailer) {
      let da = c.a - (m.prevA ?? c.a);
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      m.prevA = c.a;
      m.yawRate = (m.yawRate || 0) * 0.85 + (dt > 0 ? da / dt : 0) * 0.15;
      m.trailer.rotation.y += (clamp(-m.yawRate * 0.35, -0.45, 0.45) - m.trailer.rotation.y) * Math.min(1, dt * 4);
    }
    if (m.trail) {
      const back = m.id === 'longhaul' ? -10 : -m.spec.len / 2;
      const ta = c.a + (m.trailer ? m.trailer.rotation.y : 0);
      updateTrail(m.trail, c.x + Math.cos(ta) * back, c.y + Math.sin(ta) * back, v.q.trails && (c.speed || 0) > 8 && !c.dnf);
    }
    // nitro exhaust, shock arcs
    if (c.nitro > 0 && Math.random() < 0.8) {
      const bx = c.x - Math.cos(c.a) * (m.spec.len / 2 + 0.6), by = c.y - Math.sin(c.a) * (m.spec.len / 2 + 0.6);
      v.particles.emit(bx, 0.6, -by, -Math.cos(c.a) * 8 + (Math.random() - 0.5) * 3, Math.random() * 2, Math.sin(c.a) * 8 + (Math.random() - 0.5) * 3, BLUE, 0.35, 0.7, 0);
    }
    if (c.slow > 0 && Math.random() < 0.5) burst(v, c.x + (Math.random() - 0.5) * 3, c.y + (Math.random() - 0.5) * 3, 'zap');
    if (c.stun > 0 && Math.random() < 0.6) burst(v, c.x, c.y, 'spark');
  }
  if (shieldMat) shieldMat.uniforms.t.value = tm;
  // item boxes
  v.itemBoxes.forEach((b, i) => {
    b.visible = f.boxes ? f.boxes[i] : true;
    b.rotation.set(tm * 0.7, tm * 1.1, 0);
    b.position.y = 1.4 + Math.sin(tm * 2.2 + i) * 0.25;
  });
  syncList(v, v.missiles, f.shots || [], () => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.2, 4, 10), neon('#ff3d6e', 3));
    core.rotation.z = Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), neon('#ff6a00', 1.6, { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.x = -0.6;
    g.add(core, halo);
    return g;
  }, (g, s) => {
    const x = s.x + Math.cos(s.a) * 90 * f.since, y = s.y + Math.sin(s.a) * 90 * f.since;
    g.position.copy(V(x, y, 1.1));
    g.rotation.y = s.a;
    v.particles.emit(x, 1.1, -y, (Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2, ORANGE, 0.45, 0.8, 0);
  });
  syncList(v, v.mines, f.mines || [], () => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), new THREE.MeshStandardMaterial({ color: '#111', metalness: 0.9, roughness: 0.2 }));
    core.position.y = 0.45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 6, 32), neon('#ff2a4a', 3));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    const spikes = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), neon('#ff2a4a', 1.8, { wireframe: true }));
    spikes.position.y = 0.45;
    g.add(core, ring, spikes);
    g.ring = ring; g.spikes = spikes;
    return g;
  }, (g, s) => {
    g.position.copy(V(s.x, s.y));
    const k = s.armed ? 1 + Math.sin(tm * 10) * 0.25 : 0.5;
    g.ring.scale.setScalar(k);
    g.spikes.rotation.y = tm * 2;
  });
  // explosions
  v.booms = v.booms.filter((b) => {
    b.t += dt;
    const k = b.t / 0.6;
    b.ball.scale.setScalar(1 + k * 6);
    b.ball.material.opacity = Math.max(0, 1 - k);
    b.ring.scale.setScalar(1 + k * 14);
    b.ring.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) { v.scene.remove(b.ball, b.ring); b.ball.geometry.dispose(); b.ring.geometry.dispose(); return false; }
    return true;
  });
  v.particles.update(dt);
  camera(v, f, dt);
  if (v.quality > 0) v.composer.render(dt);
  else v.renderer.render(v.scene, v.camera);
}

function syncList(v, map, list, make, place) {
  const alive = new Set();
  for (const s of list) {
    alive.add(s.id);
    let m = map.get(s.id);
    if (!m) { m = make(); map.set(s.id, m); v.scene.add(m); }
    place(m, s);
  }
  for (const [id, m] of map) if (!alive.has(id)) { v.scene.remove(m); map.delete(id); }
}

// chase camera; a slow orbit on the grid and after the finish
function camera(v, f, dt) {
  const me = f.me, cam = v.camera;
  if (!me) return;
  const spec = CARS[me.car], long = spec.len > 10, big = spec.len > 6;
  const back = long ? 21 : big ? 15 : 10, up = long ? 8 : big ? 6 : 3.9;
  let target, look = V(me.x + Math.cos(me.a) * 7, me.y + Math.sin(me.a) * 7, 1.2), rate = 8;
  if (f.phase === 'grid') {
    const k = v.t / 5;
    target = V(me.x + Math.cos(me.a + Math.PI + Math.sin(k) * 1.2) * (back + 4), me.y + Math.sin(me.a + Math.PI + Math.sin(k) * 1.2) * (back + 4), up + 1.5);
    look = V(me.x, me.y, 1);
    rate = 2.5;
  } else if (f.finished || f.ended) {
    const k = v.t / 4;
    target = V(me.x + Math.cos(k) * (back + 4), me.y + Math.sin(k) * (back + 4), up + 2);
    look = V(me.x, me.y, 1);
    rate = 2;
  } else {
    target = V(me.x - Math.cos(me.a) * back, me.y - Math.sin(me.a) * back, up);
  }
  cam.position.lerp(target, 1 - Math.exp(-dt * rate));
  if (v.shakeT > 0) {
    v.shakeT = Math.max(0, v.shakeT - dt);
    const s = v.shakeT * 1.6;
    cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s;
  }
  v.look ||= look.clone();
  v.look.lerp(look, 1 - Math.exp(-dt * 12));
  cam.lookAt(v.look);
  const sp = Math.hypot(me.vx || 0, me.vy || 0);
  const fov = 64 + clamp(sp / 62, 0, 1) * 10 + (me.nitro > 0 ? 8 : 0);
  if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  v.bloom.strength = 0.7 + (me.nitro > 0 ? 0.3 : 0);
}
