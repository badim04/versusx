// Shared 3D helpers for the board and card games: load Three.js (vendored), a renderer with soft shadows
// and natural room lighting (real-world materials: wood, felt, plastic, paper), and a few drawing helpers.
// Racing has its own scene in racing3d.js.
export let THREE = null;

export const coarse = matchMedia('(pointer: coarse)').matches;

export async function loadThree() {
  if (THREE) return THREE;
  const three = await import('/versusx/vendor/three.module.min.js');
  // phones: the extra varnish layer costs as much as the rest of the material together, and nobody misses it
  class Phys extends three.MeshPhysicalMaterial {
    constructor(o = {}) { if (coarse) { o = { ...o }; delete o.clearcoat; delete o.clearcoatRoughness; } super(o); }
  }
  THREE = { ...three, MeshPhysicalMaterial: Phys };
  return THREE;
}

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
  t.anisotropy = 16; // printed faces and felt stay sharp seen at a slant (the phone uses as much of this as it can)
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

// ---------- one drawing engine for every game ----------
// Phones allow only a few WebGL contexts and each one eats memory, so all the 3D tables share a single renderer.
// Its canvas moves into whichever table is on screen; a table that leaves the screen gives its graphics memory back.
let R = null;
const stages = [];
const Q_KEY = 'vx.q3d', Q_MAX = 2;
const EXPOSURE = 0.82; // the scenes were lit for the old setting, which was darker
// Sharpness: never below 1.5 dots per pixel on a phone, so text and edges stay crisp whatever the speed
// (the top level draws at up to 2.75: on today's phone screens that is every dot the screen has)
const RATIO = [1.5, 2, 2.75];
function engine() {
  if (R) return R;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
  } catch { return null; }
  renderer.debug.checkShaderErrors = false; // that check makes the phone stop and wait for every material
  // Colours as they were painted: the old film-style setting greyed the reds and greens and flattened the contrast
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = coarse ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // asked for frame by frame below
  const cv = renderer.domElement;
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
  R = { renderer, cv, active: null, env: null, raf: 0, prev: 0, slow: [], quality: Q_MAX, n: 0 };
  try { const q = Number(localStorage.getItem(Q_KEY) ?? Q_MAX); if (q >= 0 && q <= Q_MAX) R.quality = q; } catch {}
  const light = () => { const p = new THREE.PMREMGenerator(renderer); R.env = p.fromScene(warmRoom(), 0.04).texture; p.dispose(); for (const s of stages) s.scene.environment = R.env; };
  light();
  // the phone took the graphics memory away (another app, a call): pick up again when it comes back
  cv.addEventListener('webglcontextrestored', () => { light(); for (const s of stages) s.dirty = 3; });
  return R;
}
// get the engine itself ready while the player is still on the menus
export const warmEngine = () => loadThree().then(() => { engine(); });
const shown = (s) => s.host.offsetParent !== null && s.host.clientWidth > 0;
function freeGpu(st) {
  const mats = new Set();
  st.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) mats.add(m); if (o.shadow?.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
  for (const m of mats) for (const k of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) m[k]?.dispose?.();
}
function activate(st) {
  if (R.active && R.active !== st) freeGpu(R.active);
  R.active = st;
  st.el.append(R.cv);
  if (coarse) st.scene.traverse((o) => { if (o.isLight && o.shadow) { const m = o.shadow.mapSize; if (m.x > 1024 || m.y > 1024) m.set(Math.min(m.x, 1024), Math.min(m.y, 1024)); } });
  R.renderer.toneMappingExposure = st.exposure * EXPOSURE;
  st.fit();
  // the phone prepares this table's materials in the background, so the page never freezes while it opens
  st.wait = true;
  const go = () => { st.wait = false; st.dirty = 3; };
  setTimeout(go, 4000);
  R.renderer.compileAsync(st.scene, st.camera).then(go, go);
}
function loop(ms) {
  R.raf = requestAnimationFrame(loop);
  let st = null;
  if (!document.hidden) for (let i = stages.length - 1; i >= 0 && !st; i--) if (stages[i].frameFn && shown(stages[i])) st = stages[i];
  if (!st) { R.prev = 0; R.slow.length = 0; return; }
  if (R.active !== st) { activate(st); R.prev = 0; }
  if (st.wait) return;
  const gap = R.prev ? (ms - R.prev) / 1000 : 0.016;
  R.prev = ms;
  // after a hiccup things carry on from where they were instead of jumping ahead
  const still = st.frameFn(Math.min(0.05, gap), ms / 1000) === false;
  if (still && st.dirty <= 0) { st.idle = (st.idle || 0) + 1; R.slow.length = 0; return; } // nothing moved: the picture is already right
  st.idle = 0;
  if (st.dirty > 0) st.dirty--;
  R.renderer.shadowMap.needsUpdate = R.quality === Q_MAX || R.n % 2 === 0 || st.dirty > 0;
  R.n++;
  R.renderer.render(st.scene, st.camera);
  if (!st.seen) { st.seen = true; st.el.classList.add('ready'); }
  // a phone that can't keep up for three seconds running gets a slightly lighter picture (once, and it is remembered)
  st.age = (st.age || 0) + 1;
  if (st.age > 90) R.slow.push(gap);
  if (R.slow.length >= 90) {
    const mid = R.slow.sort((a, b) => a - b)[45];
    R.slow.length = 0;
    if (mid > 1 / 32 && R.quality > 0) { R.quality--; st.fit(); try { localStorage.setItem(Q_KEY, R.quality); } catch {} }
    // a phone that was slow once (a busy moment, a hot day) is not kept blurry for ever: when frames come easily, the
    // picture sharpens again, one step a visit
    else if (mid < 1 / 52 && R.quality < Q_MAX && !R.raised) { R.raised = true; R.quality++; st.fit(); try { localStorage.setItem(Q_KEY, R.quality); } catch {} }
  }
}

// A full-size 3D view inside `host`. Returns { scene, camera, el (where touches land), frame(fn), fit, pick(event, objects) }.
// frame(fn): fn(dt, now) runs every frame while the view is on screen. Return false from it when nothing moved.
export async function createStage(host, { fov = 34, exposure = 1.05 } = {}) {
  await loadThree();
  if (!engine()) return null;
  const el = document.createElement('div');
  el.className = 'stage3d';
  host.prepend(el);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f212e');
  scene.environment = R.env;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  const st = { host, el, renderer: R.renderer, scene, camera, exposure, onFit: null, frameFn: null, dirty: 3 };
  let size = '';
  st.fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (R.active === st) {
      const pr = Math.max(1, Math.min(devicePixelRatio || 1, RATIO[R.quality]));
      const now = `${w}x${h}x${pr}`;
      if (now !== R.size) { R.size = now; R.renderer.setPixelRatio(pr); R.renderer.setSize(w, h, false); }
    }
    if (size !== `${w}x${h}` || R.active === st) { size = `${w}x${h}`; st.onFit?.(w, h); }
    st.dirty = 3;
  };
  new ResizeObserver(st.fit).observe(host);
  st.fit();
  // Phones follow every tap with a second, made-up click, and it lands on whatever is there by then: a pop-up that
  // has just opened, for one (it used to choose a Whot shape, or close the chess promotion box). Stop it at the source.
  el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  st.frame = (fn) => { st.frameFn = fn; stages.push(st); if (!R.raf) R.raf = requestAnimationFrame(loop); };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // what's under the pointer: the first hit among `objects` (searched with their children)
  // A near miss still counts: if nothing is right under the finger, look a little around it.
  const RING = [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [16, 16], [-16, 16], [16, -16], [-16, -16], [22, 0], [-22, 0], [0, 22], [0, -22]];
  st.pick = (e, objects, { reach = true } = {}) => {
    const r = el.getBoundingClientRect();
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
    const cv = el;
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
      let live = 0;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.life > 0) live++;
        if (p.life <= 0) { pos[i * 3 + 1] = -999; continue; } // burnt out: out of sight (they used to stay behind as black specks)
        p.life -= dt; p.vy -= 7 * dt;
        p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt;
        const k = Math.max(0, p.life / p.max);
        pos.set([p.x, p.y, p.z], i * 3);
        col.set([p.r * k, p.g * k, p.b * k], i * 3);
      }
      if (live || this.was) geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
      const moving = live || this.was; this.was = live;
      return !!moving;
    },
  };
}
