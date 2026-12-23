// Shared looks for the arcade tables (Block Duel, Bubble Shooter, Knockout, Sea Battle): soft-edged blocks,
// particles, living water, a camera that shakes, and points that float up from where they were won.
import { THREE, glowTexture, canvasTexture } from '/versusx/three-kit.js';

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const outCubic = (t) => 1 - (1 - t) ** 3;
export const outBack = (t, k = 1.9) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2;
// ease a value towards a target at the same pace on any frame rate
export const damp = (a, b, speed, dt) => a + (b - a) * (1 - Math.exp(-speed * dt));

export function roundedBox(w, h, d, r, seg = 4) {
  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg), pos = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), n = geo.attributes.normal;
  // bunch the cuts up near the edges, so the corners are round and the faces stay flat
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const p = ['x', 'y', 'z'].map((k, a) => { const half = [w, h, d][a] / 2, u = v[k] / half; return Math.abs(u) > 0.999 ? Math.sign(u) * half : Math.sign(u) * Math.min(half, (inner[a] + r * 0.5) * Math.min(1, Math.abs(u) * 1.6)); });
    v.set(...p);
    c.set(clamp(v.x, -inner[0], inner[0]), clamp(v.y, -inner[1], inner[1]), clamp(v.z, -inner[2], inner[2]));
    v.sub(c);
    if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); } else v.copy(c);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

// Particles of any size and colour. emit({ x, y, z, vx, vy, vz, g (gravity), drag, size, grow, life, color, alpha })
export function makeParts(scene, { max = 420, glow = false } = {}) {
  const pos = new Float32Array(max * 3), tint = new Float32Array(max * 4), size = new Float32Array(max), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTexture() }, scale: { value: 600 } }, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vT; void main(){ vT=tint; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D map; varying vec4 vT; void main(){ float a=texture2D(map,gl_PointCoord).a; ${glow ? '' : 'a=smoothstep(0.02,0.6,a);'} gl_FragColor=vec4(vT.rgb,vT.a*a); #include <colorspace_fragment>\n }`.replace('; #include', ';\n#include'),
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 8;
  scene.add(pts);
  const P = Array.from({ length: max }, () => ({ life: 0 })), col = new THREE.Color();
  let next = 0;
  return {
    emit(o) {
      const p = P[next]; next = (next + 1) % max;
      col.set(o.color ?? '#ffffff');
      Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.2, grow: 0, life: 0.7, alpha: 1 }, o, { r: col.r, gr: col.g, b: col.b });
      p.max = p.life;
    },
    // n bits flying out in all directions from a point
    burst(at, color, n, { speed = 4, g = -9, size: sz = 0.22, life = 0.7, up = 0, flat = false } = {}) {
      for (let i = 0; i < (reduced ? n / 3 : n); i++) {
        const a = Math.random() * Math.PI * 2, b = flat ? 0 : (Math.random() - 0.5) * Math.PI, s = speed * (0.35 + Math.random() * 0.8);
        this.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * Math.cos(b) * s, vy: Math.sin(b) * s + up * (0.5 + Math.random()), vz: Math.sin(a) * Math.cos(b) * s, g, drag: 1.2, size: sz * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.7), color });
      }
    },
    update(dt, stage) {
      const cv = stage.renderer.domElement;
      mat.uniforms.scale.value = cv.height / (2 * Math.tan((stage.camera.fov * Math.PI) / 360));
      for (let i = 0; i < max; i++) {
        const p = P[i];
        if (p.life <= 0) { size[i] = 0; continue; }
        p.life -= dt;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.g * dt; p.vz *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const u = Math.max(0, p.life / p.max);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        tint[i * 4] = p.r; tint[i * 4 + 1] = p.gr; tint[i * 4 + 2] = p.b; tint[i * 4 + 3] = p.alpha * Math.min(1, u * 1.8);
        size[i] = Math.max(0, p.size + p.grow * (1 - u)) * (p.grow ? 1 : 0.4 + 0.6 * u);
      }
      for (const a of ['position', 'tint', 'size']) geo.attributes[a].needsUpdate = true;
    },
  };
}

// Water that rolls: three crossing swells worked out on the graphics card. y = height of the surface at rest.
export function makeWater(scene, { size = 80, seg = 90, light = '#2f9fd0', deep = '#0b4a86', amp = 0.12, freq = 1, y = 0, net = 1.6 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: light, roughness: 0.16, metalness: 0.05, envMapIntensity: 0.7 });
  const u = { uT: { value: 0 }, uAmp: { value: amp }, uF: { value: freq }, uDeep: { value: new THREE.Color(deep) }, uNet: { value: net } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uT, uAmp, uF; varying float vH; varying vec2 vP;
      vec3 swell(vec2 p){ // height, and its slope along x and z
        vec3 r = vec3(0.0); vec2 d; float a, w;
        d=vec2(0.9,0.42)*uF; a=dot(p,d)+uT*1.1; r += vec3(sin(a), cos(a)*d.x, cos(a)*d.y)*0.5;
        d=vec2(-0.55,1.1)*uF; a=dot(p,d)+uT*1.45; r += vec3(sin(a), cos(a)*d.x, cos(a)*d.y)*0.32;
        d=vec2(1.7,-1.35)*uF; a=dot(p,d)+uT*2.1; r += vec3(sin(a), cos(a)*d.x, cos(a)*d.y)*0.16;
        return r*uAmp; }`)
      .replace('#include <beginnormal_vertex>', 'vec3 sw = swell(position.xz); vH = sw.x / max(uAmp, 0.001); vec3 objectNormal = normalize(vec3(-sw.y, 1.0, -sw.z));')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(0.0, sw.x, 0.0); vP = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec2 vP; uniform vec3 uDeep; uniform float uT, uNet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
 diffuseColor.rgb = mix(uDeep, diffuseColor.rgb, 0.45 + 0.4 * smoothstep(-0.9, 0.9, vH));
        // a net of light on the water, drifting: three warped waves, bright only where they meet
        vec2 q = vP * uNet; for (int i = 0; i < 3; i++) { float k = float(i); q += vec2(sin(q.y * 1.25 + uT * 0.55 + k * 1.7), cos(q.x * 1.15 - uT * 0.45 + k * 2.3)) * 0.55; }
        float net = abs(sin(q.x * 1.4) * cos(q.y * 1.4)); net = pow(1.0 - net, 9.0);
        diffuseColor.rgb += vec3(0.75, 0.95, 1.0) * net * 0.13 + vec3(0.12) * smoothstep(0.75, 1.0, vH);`);
  };
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y; m.receiveShadow = true;
  scene.add(m);
  return { mesh: m, mat, tick(t) { u.uT.value = t; } };
}

// a smooth sky or backdrop: colours from top to bottom
export const gradient = (stops) => canvasTexture(16, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); });

// knocks the camera about after a hit, and settles
export function makeShake() {
  let k = 0;
  return { add(v) { if (!reduced) k = Math.min(1, k + v); }, apply(camera, dt, size = 0.3) { if (k < 0.004) return; camera.position.x += (Math.random() - 0.5) * k * size; camera.position.y += (Math.random() - 0.5) * k * size; k *= Math.exp(-dt * 7); } };
}

// text that pops up over the table at a 3D point and drifts away
const V = { v: null };
export function floatText(host, camera, at, text, cls = '') {
  V.v ||= new THREE.Vector3();
  V.v.set(at.x, at.y, at.z || 0).project(camera);
  const el = document.createElement('div');
  el.className = `arcFloat ${cls}`;
  el.textContent = text;
  el.style.left = `${clamp((V.v.x * 0.5 + 0.5) * host.clientWidth, 40, host.clientWidth - 40)}px`;
  el.style.top = `${clamp((-V.v.y * 0.5 + 0.5) * host.clientHeight, 30, host.clientHeight - 20)}px`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}
// where a finger is on a flat plane of the scene
export function pointer(stage, normal, off = 0) {
  const plane = new THREE.Plane(normal, off), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), out = new THREE.Vector3();
  return (e) => {
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    return ray.ray.intersectPlane(plane, out) ? out.clone() : null;
  };
}
