// Shared 3D helpers for the board and card games: load Three.js (vendored), a renderer with soft shadows
// and natural room lighting (real-world materials: wood, felt, plastic, paper), and a few drawing helpers.
// Racing has its own scene in racing3d.js.
export let THREE = null;
let EffectComposer, RenderPass, UnrealBloomPass, OutputPass;

export async function loadThree() {
  if (THREE) return THREE;
  const [three, ec, rp, ub, op] = await Promise.all([
    import('/versusx/vendor/three.module.min.js'), import('/versusx/vendor/addons/EffectComposer.js'), import('/versusx/vendor/addons/RenderPass.js'),
    import('/versusx/vendor/addons/UnrealBloomPass.js'), import('/versusx/vendor/addons/OutputPass.js'),
  ]);
  THREE = three;
  ({ EffectComposer } = ec); ({ RenderPass } = rp); ({ UnrealBloomPass } = ub); ({ OutputPass } = op);
  return THREE;
}

export const coarse = matchMedia('(pointer: coarse)').matches;

// a flat colour that isn't affected by the lights (markers, hints). It no longer glows: the games
// look like the real thing now, not neon.
export function neon(hex, k = 1, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ ...opts });
  m.color.set(hex).multiplyScalar(Math.min(1, k));
  return m;
}

// ---------- real-world materials, drawn in code ----------
// wood grain (table rims, boards, frames). tone: 'light' | 'mid' | 'dark'
export function woodTexture(tone = 'mid', size = 512) {
  const base = { light: ['#d9b07a', '#c08a52'], mid: ['#9a5f33', '#7a4524'], dark: ['#5a3420', '#3e2214'] }[tone] || ['#9a5f33', '#7a4524'];
  const t = canvasTexture(size, size, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, base[0]); g.addColorStop(0.5, base[1]); g.addColorStop(1, base[0]);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // grain: long wavy lines and a few knots
    for (let i = 0; i < 70; i++) {
      const y0 = Math.random() * h, amp = 4 + Math.random() * 10, f = 0.004 + Math.random() * 0.01;
      x.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '255,230,190'},${0.04 + Math.random() * 0.08})`;
      x.lineWidth = 1 + Math.random() * 3;
      x.beginPath();
      for (let u = 0; u <= w; u += 8) x.lineTo(u, y0 + Math.sin(u * f + i) * amp);
      x.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const cx = Math.random() * w, cy = Math.random() * h;
      for (let r = 14; r > 2; r -= 3) { x.strokeStyle = 'rgba(50,25,10,.12)'; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy, r * 2.2, r, 0, 0, Math.PI * 2); x.stroke(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// card-table felt: an even colour with a fine nap, and a darker edge
export function feltTexture(color = '#1d7a3e', edge = '#125a2b', size = 1024, extra) {
  return canvasTexture(size, size, (x, w, h) => {
    const r = x.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.62);
    r.addColorStop(0, color); r.addColorStop(1, edge);
    x.fillStyle = r; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
    extra?.(x, w, h);
  });
}
// warm, natural lights: sky/ground fill, a key light with soft shadows, and a gentle fill from the side
export function roomLights(scene, { key = [-3, 10, 6], size = 8, intensity = 1.7 } = {}) {
  scene.add(new THREE.HemisphereLight('#fff6e8', '#2b2620', 0.85));
  const k = new THREE.DirectionalLight('#fff3e0', intensity);
  k.position.set(...key);
  k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048);
  Object.assign(k.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 40 });
  k.shadow.bias = -0.0005; k.shadow.radius = 4;
  scene.add(k);
  const fill = new THREE.DirectionalLight('#dbe8ff', 0.45);
  fill.position.set(6, 4, -4);
  scene.add(fill);
  return k;
}

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// what shiny things reflect: an ordinary warm room (ceiling light, a window, soft walls)
function warmRoom() {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#3a342c');
  const panel = (col, k, w, h, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.set(col).multiplyScalar(k);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    room.add(m);
  };
  panel('#fff4e0', 2.4, 10, 6, 0, 8, 0, 0, Math.PI / 2); // ceiling light
  panel('#dfeaff', 1.6, 8, 4, 0, 3, -9); // window
  panel('#7a6a58', 1, 8, 6, 0, 2, 9); // wall
  panel('#8a7966', 1, 8, 6, -9, 2, 0, Math.PI / 2);
  panel('#8a7966', 1, 8, 6, 9, 2, 0, Math.PI / 2);
  return room;
}

// A full-size 3D view inside `host`. Returns { scene, camera, renderer, frame(fn), fit, pick(event, objects) }.
// The quality steps down by itself if the device is slow.
export async function createStage(host, { fov = 34, bloom = 0, shadows = true } = {}) {
  await loadThree();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'stage3d';
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f212e');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(warmRoom(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  // smooth edges even through the glow effect (4x multisampling in the effect buffers)
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom, 0.4, 0.97);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  const st = { renderer, scene, camera, composer, bloom: bloomPass, quality: 2, fps: [], onFit: null, raf: 0, frameFn: null, alive: true, warm: 0 };
  st.fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const pr = Math.min(devicePixelRatio || 1, st.quality >= 2 ? 2 : st.quality === 1 ? 1.5 : 1.25);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    st.onFit?.(w, h);
  };
  new ResizeObserver(st.fit).observe(host);
  st.fit();
  // draw every animation frame while the view is on screen
  let prev = 0;
  const loop = (ms) => {
    st.raf = 0;
    if (!st.alive) return;
    const dt = Math.min(0.1, prev ? (ms - prev) / 1000 : 0.016);
    prev = ms;
    if (host.offsetParent !== null && !document.hidden) {
      st.frameFn?.(dt, ms / 1000);
      // judge the speed only after the first two seconds (starting up is always slow)
      st.warm += dt;
      if (st.warm > 2) st.fps.push(dt);
      if (st.fps.length >= 60) {
        const avg = st.fps.reduce((a, b) => a + b, 0) / st.fps.length;
        st.fps.length = 0;
        if (avg > 1 / 36 && st.quality > 0) { st.quality--; renderer.shadowMap.enabled = shadows && st.quality > 0; st.fit(); }
      }
      if (st.quality > 0 && bloom > 0) composer.render(dt);
      else renderer.render(scene, camera);
    } else prev = 0;
    st.raf = requestAnimationFrame(loop);
  };
  st.frame = (fn) => { st.frameFn = fn; if (!st.raf) st.raf = requestAnimationFrame(loop); };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // what's under the pointer: the first hit among `objects` (searched with their children)
  // A near miss still counts: if nothing is right under the finger, look a little around it.
  const RING = [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [16, 16], [-16, 16], [16, -16], [-16, -16], [22, 0], [-22, 0], [0, 22], [0, -22]];
  st.pick = (e, objects, { reach = true } = {}) => {
    const r = renderer.domElement.getBoundingClientRect();
    for (const [dx, dy] of reach ? RING : RING.slice(0, 1)) {
      ndc.set(((e.clientX + dx - r.left) / r.width) * 2 - 1, -((e.clientY + dy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(objects, true)[0];
      if (hit) return hit;
    }
    return null;
  };
  // A tap: fires the moment the finger lifts (no waiting for the browser's click), ignores drags.
  st.onTap = (fn) => {
    const cv = renderer.domElement;
    let down = null;
    cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
    cv.addEventListener('pointerup', (e) => {
      if (!down || down.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), long = performance.now() - down.t;
      down = null;
      if (moved < 26 && long < 1500) fn(e); // phones: a tap often slides a little or rests a moment
    });
    cv.addEventListener('pointercancel', () => { down = null; });
  };
  return st;
}

// a soft glowing dot texture (for particles and glows)
export const glowTexture = () => canvasTexture(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- sparks ----------
// little bits that burst out and fall (captures, wins, drops)
export function makeSparks(scene, { glow = false } = {}) { // glow: light on a dark background
  const N = 260, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
  pts.frustumCulled = false;
  scene.add(pts);
  const P = Array.from({ length: N }, () => ({ life: 0 }));
  let next = 0;
  const c = new THREE.Color();
  return {
    burst(at, color, n) {
      c.set(color);
      for (let i = 0; i < n; i++) {
        const p = P[next]; next = (next + 1) % N;
        const a = Math.random() * Math.PI * 2, s = 0.8 + Math.random() * 2.2;
        Object.assign(p, { x: at.x, y: at.y + 0.3, z: at.z, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * 2.5, vz: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, max: 0.9, r: c.r, g: c.g, b: c.b });
      }
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.life <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        p.life -= dt; p.vy -= 7 * dt;
        p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt;
        const k = Math.max(0, p.life / p.max);
        pos.set([p.x, p.y, p.z], i * 3);
        col.set([p.r * k, p.g * k, p.b * k], i * 3);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}
