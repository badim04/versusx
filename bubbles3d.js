// 3D Bubble Shooter: candy-glass bubbles hanging in the air, a launcher at the bottom. Drag to aim (the dotted
// line bends off the walls and shows where the bubble will sit), let go to shoot. Neighbours jiggle when one
// lands, matches pop outwards in order, and whatever they held up drops. Rules: /games/bubbles/logic.js.
import { THREE, createStage, canvasTexture } from '/versusx/three-kit.js';
import { W, ROW_H, MAX_ROWS, SHOOTER, aimDir, fly, stick, cellX, cellY, rowLen } from '/versusx/games/bubbles/logic.js';
import { makeParts, makeShake, floatText, pointer, gradient, damp, outCubic, outBack } from '/versusx/arcade-fx.js';

export const COLORS = ['#000', '#ff3f5f', '#ffc21f', '#2fcf6a', '#2f9bff', '#b04bff'];
const SPEED = 27; // bubbles per second
const X = (x) => x - W / 2, Y = (y) => 5.6 - y; // the board's middle sits at the middle of the view
const NEXT = { x: SHOOTER.x - 2.3, y: SHOOTER.y + 0.35 };

// each colour also carries its own mark, so nobody has to tell them apart by colour alone
function skin(k) {
  return canvasTexture(512, 256, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.translate(w * 0.25, h / 2); x.fillStyle = 'rgba(255,255,255,1)'; x.strokeStyle = 'rgba(0,0,40,.26)'; x.lineWidth = 9; x.lineJoin = 'round';
    const R = 32; x.beginPath();
    if (k === 1) { x.moveTo(0, 28); x.bezierCurveTo(-52, -6, -24, -40, 0, -16); x.bezierCurveTo(24, -40, 52, -6, 0, 28); } // heart
    if (k === 2) for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 15 : 34; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } // star
    if (k === 3) { x.moveTo(0, -34); x.bezierCurveTo(40, -14, 34, 26, 0, 34); x.bezierCurveTo(-34, 26, -40, -14, 0, -34); } // leaf
    if (k === 4) { x.moveTo(0, -36); x.bezierCurveTo(10, -14, 27, 0, 24, 14); x.arc(0, 12, 24, 0.05, Math.PI - 0.05); x.bezierCurveTo(-27, 0, -10, -14, 0, -36); } // drop
    if (k === 5) { x.moveTo(0, -R); x.lineTo(R * 0.86, 0); x.lineTo(0, R); x.lineTo(-R * 0.86, 0); } // gem
    x.closePath(); x.stroke();
  });
}

export async function createBubbles3d(host, { onShoot, onSwap, onPop, onLand }) {
  const st = await createStage(host, { fov: 26 });
  if (!st) return null;
  const { scene, camera, renderer } = st;
  scene.background = gradient(['#062a4f', '#0c5a86', '#0e3a68', '#081c3c']);
  scene.add(new THREE.HemisphereLight('#ffffff', '#174a7a', 1.3));
  const sun = new THREE.DirectionalLight('#fffaf0', 2); sun.position.set(-4, 8, 12); scene.add(sun);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const parts = makeParts(scene), glow = makeParts(scene, { glow: true, max: 200 }), shake = makeShake();
  // slow bubbles rising behind the board: the room feels alive
  const motes = Array.from({ length: 16 }, () => ({ x: (Math.random() - 0.5) * 16, y: (Math.random() - 0.5) * 18, r: 0.15 + Math.random() * 0.5, v: 0.2 + Math.random() * 0.4 }));
  const moteM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: 0.07, depthWrite: false }), motes.length);
  scene.add(moteM);
  // the glass case: two side rails and the back
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, 13.6), new THREE.MeshBasicMaterial({ color: '#031a38', transparent: true, opacity: 0.45, depthWrite: false }));
  back.position.set(0, Y(6.4), -0.8); scene.add(back);
  const rail = new THREE.MeshPhysicalMaterial({ color: '#8fdcff', roughness: 0.15, clearcoat: 1, emissive: '#0d5f94', emissiveIntensity: 0.5 });
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 13.4, 6, 12), rail); m.position.set(sx * (W / 2 + 0.1), Y(6.4), 0); scene.add(m); }
  // the line nobody wants to cross
  const lineTex = canvasTexture(256, 16, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 4, 4, 18, 8); });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.12), new THREE.MeshBasicMaterial({ map: lineTex, color: '#ff5470', transparent: true, opacity: 0.6, depthWrite: false }));
  line.position.set(0, Y(cellY(MAX_ROWS) - 0.42), 0.1); scene.add(line);

  // five colours, one draw call each
  const geo = new THREE.SphereGeometry(0.485, 28, 20), CAP = 190;
  const inst = COLORS.map((c, k) => {
    if (!k) return null;
    const m = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: c, map: skin(k), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1, emissive: c, emissiveIntensity: 0.12 }), CAP);
    m.frustumCulled = false; m.count = 0; scene.add(m); return m;
  });
  const put = (color, x, y, z, s, sy = s) => { const m = inst[color]; if (!m || m.count >= CAP) return; P.set(x, y, z); S.set(s, sy, s); m.setMatrixAt(m.count++, M.compose(P, Q, S)); };
  // the launcher
  const base = new THREE.Group(); base.position.set(0, Y(SHOOTER.y), 0); scene.add(base);
  const metal = new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', roughness: 0.25, metalness: 0.2, clearcoat: 1 }), gold = new THREE.MeshPhysicalMaterial({ color: '#ffc93c', roughness: 0.25, metalness: 0.35, clearcoat: 1 });
  const cup = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 14, 40), gold); base.add(cup);
  const arm = new THREE.Group(); base.add(arm);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.55, 6, 12), metal); f.position.set(sx * 0.62, 0.42, 0); f.rotation.z = sx * 0.22; arm.add(f); }
  const small = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 12, 32), metal); small.position.set(X(NEXT.x), Y(NEXT.y), 0); scene.add(small);
  // the aiming dots
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), 60);
  dots.count = 0; dots.frustumCulled = false; scene.add(dots);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.49, 32), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, depthWrite: false })); ring.visible = false; scene.add(ring);

  let g = { odd: 0, rows: [] }, cur = 0, next = 0, T = 0, live = false, aim = null, shot = null, gone = [], fallers = [], bumps = [], slide = 0, load = 1, dangerK = 0, turn = 0, recoil = 0;
  const at = pointer(st, new THREE.Vector3(0, 0, 1), 0), cv = renderer.domElement;
  const toDir = (e) => { const p = at(e); if (!p) return null; const dy = -(p.y - Y(SHOOTER.y)); return dy > 0.6 ? null : aimDir(p.x, Math.min(dy, -0.02)); };
  function setAim(d) { aim = d && { ...d, land: fly(g, d.dx, d.dy) }; }
  cv.addEventListener('pointerdown', (e) => {
    const p = at(e); if (!p || !live) return;
    if (p.y < Y(SHOOTER.y) + 0.75 && p.x < 1) { if (!shot && load >= 1) onSwap(); return; } // tap the bubbles at the bottom: swap
    cv.setPointerCapture?.(e.pointerId); setAim(toDir(e)); cv.dataset.aim = '1';
  });
  cv.addEventListener('pointermove', (e) => { if (live && (cv.dataset.aim || e.pointerType === 'mouse')) setAim(toDir(e)); });
  const end = (e, fire) => {
    if (!cv.dataset.aim) return; delete cv.dataset.aim;
    if (fire && live && !shot && load >= 1) { const d = toDir(e); if (d) shoot(d); }
    if (e.pointerType !== 'mouse') aim = null;
  };
  cv.addEventListener('pointerup', (e) => end(e, true));
  cv.addEventListener('pointercancel', (e) => end(e, false));

  function shoot(d) {
    const land = fly(g, d.dx, d.dy); if (!land || !cur) return;
    if (onShoot(d) === false) return;
    const seg = [0]; for (let i = 1; i < land.path.length; i++) seg.push(seg[i - 1] + Math.hypot(land.path[i][0] - land.path[i - 1][0], land.path[i][1] - land.path[i - 1][1]));
    shot = { ...land, color: cur, seg, d: 0, x: SHOOTER.x, y: SHOOTER.y };
    recoil = 1; turn = Math.atan2(d.dx, -d.dy);
    cur = 0; load = 0;
  }
  function landed() {
    const s = shot, r = stick(g, s.r, s.c, s.color); shot = null;
    const lx = X(cellX(g, s.r, s.c)), ly = Y(cellY(s.r));
    const ys = slide * ROW_H;
    r.popped.forEach(([a, b]) => { const x = X(cellX(g, a, b)), y = Y(cellY(a)); gone.push({ color: s.color, x, y: y + ys, t: 0, wait: Math.hypot(x - lx, y - ly) * 0.055 }); });
    r.dropped.forEach(([a, b, v]) => { const x = X(cellX(g, a, b)), y = Y(cellY(a)); fallers.push({ color: v, x, y: y + ys, vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 1.5, t: -0.12 - Math.random() * 0.1 - r.popped.length * 0.02 }); });
    bumps.push({ x: lx, y: ly, t: 0 });
    g = r.g;
    shake.add(Math.min(0.5, r.popped.length * 0.02 + r.dropped.length * 0.05));
    onLand({ popped: r.popped.length, dropped: r.dropped.length, at: { x: lx, y: ly } });
    if (aim) setAim(aim);
  }

  let cam = { d: 30, y: 0 };
  st.onFit = (w, h) => {
    const hud = w < 560 ? 88 : 96, top = Y(0) + 0.15, bottom = Y(SHOOTER.y + 1.0), scale = Math.min(w / (W + 0.55), (h - hud) / (top - bottom)), t = Math.tan((camera.fov * Math.PI) / 360);
    cam.d = h / (scale * 2 * t); cam.y = (top + bottom) / 2 + hud / 2 / scale;
  };
  st.fit();
  st.frame((dt) => {
    T += dt;
    camera.position.set(Math.sin(T * 0.35) * 0.2, cam.y, cam.d); shake.apply(camera, dt, 0.4); camera.lookAt(0, cam.y, 0);
    motes.forEach((m, i) => { m.y += m.v * dt; if (m.y > 10) m.y = -10; P.set(m.x + Math.sin(T * m.v + i) * 0.4, m.y, -4); S.setScalar(m.r); moteM.setMatrixAt(i, M.compose(P, Q, S)); }); moteM.instanceMatrix.needsUpdate = true;
    for (const m of inst) if (m) m.count = 0;
    slide = Math.max(0, slide - dt * Math.max(2.4, slide * 5)); // new rows push the rest down
    load = Math.min(1, load + dt / 0.16);
    for (const b of bumps) b.t += dt;
    bumps = bumps.filter((b) => b.t < 0.45);
    const danger = g.rows.length >= MAX_ROWS - 2; dangerK = damp(dangerK, danger ? 1 : 0, 6, dt);
    line.material.opacity = 0.35 + dangerK * (0.35 + 0.3 * Math.sin(T * 9)); line.scale.y = 1 + dangerK;
    // the hanging bubbles, jiggling away from whatever just hit them
    for (let r = 0; r < g.rows.length; r++) for (let c = 0; c < rowLen(g, r); c++) {
      const v = g.rows[r][c]; if (!v) continue;
      let x = X(cellX(g, r, c)), y = Y(cellY(r)) + slide * ROW_H;
      for (const b of bumps) { const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy); if (d > 0.01 && d < 2.6) { const k = Math.sin(b.t * 22) * Math.exp(-b.t * 9) * (1 - d / 2.6) * 0.22; x += (dx / d) * k; y += (dy / d) * k; } }
      if (danger && r >= MAX_ROWS - 3) x += Math.sin(T * 40 + c) * 0.02 * dangerK;
      put(v, x, y, 0, 1 + Math.sin(T * 1.6 + r * 0.7 + c * 0.9) * 0.008);
    }
    // the shot in the air
    if (shot) {
      shot.d += SPEED * dt;
      const total = shot.seg.at(-1);
      if (shot.d >= total) landed(); else {
        let i = 1; while (shot.seg[i] < shot.d) i++;
        const u = (shot.d - shot.seg[i - 1]) / (shot.seg[i] - shot.seg[i - 1] || 1), a = shot.path[i - 1], b = shot.path[i];
        const x = X(a[0] + (b[0] - a[0]) * u), y = Y(a[1] + (b[1] - a[1]) * u);
        put(shot.color, x, y, 0.1, 0.94);
        glow.emit({ x, y, z: 0, size: 0.9, life: 0.2, color: COLORS[shot.color], alpha: 0.35 });
      }
    }
    // pops, one after another from where it hit
    for (const p of gone) {
      p.t += dt; const u = (p.t - p.wait) / 0.1;
      if (u < 0) put(p.color, p.x, p.y, 0, 1);
      else if (u < 1) put(p.color, p.x, p.y, 0.1, 1 + 0.3 * u);
      else if (!p.done) { p.done = true; parts.burst({ x: p.x, y: p.y, z: 0.3 }, COLORS[p.color], 9, { speed: 4.5, size: 0.26, g: -6, life: 0.5 }); glow.emit({ x: p.x, y: p.y, z: 0.3, size: 1.2, grow: 1.6, life: 0.2, color: '#ffffff', alpha: 0.5 }); onPop(); }
    }
    gone = gone.filter((p) => !p.done);
    for (const f of fallers) { f.t += dt; if (f.t > 0) { f.vy -= 24 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (Math.abs(f.x) > W / 2 - 0.5) f.vx *= -0.8; } put(f.color, f.x, f.y, 0.5, 1, f.t > 0 ? 1 + Math.min(0.18, -Math.min(0, f.vy) * 0.012) : 1); if (f.y < Y(SHOOTER.y + 0.6) && !f.hit) { f.hit = true; parts.burst({ x: f.x, y: f.y, z: 0.4 }, COLORS[f.color], 7, { speed: 3, up: 4, size: 0.24 }); onPop(true); } }
    fallers = fallers.filter((f) => !f.hit);
    // the launcher: turns with your aim, kicks when it fires, and the next bubble rolls in
    if (aim) turn = damp(turn, Math.atan2(aim.dx, -aim.dy), 22, dt); recoil = damp(recoil, 0, 12, dt);
    arm.rotation.z = -turn; cup.scale.setScalar(1 + recoil * 0.16); arm.position.set(-Math.sin(turn) * recoil * 0.25, -Math.cos(turn) * recoil * 0.25, 0);
    const u = outCubic(load), sx = X(SHOOTER.x), sy = Y(SHOOTER.y), nx = X(NEXT.x), ny = Y(NEXT.y);
    if (cur) put(cur, nx + (sx - nx) * u, ny + (sy - ny) * u + Math.sin(u * Math.PI) * 0.6, 0.1, 0.72 + 0.28 * u);
    if (next) put(next, nx, ny, 0, 0.74 * (load < 1 ? outBack(load) : 1));
    for (const m of inst) if (m) m.instanceMatrix.needsUpdate = true;
    // the dotted line
    dots.count = 0; ring.visible = false;
    if (aim?.land && live && !shot) {
      const path = aim.land.path; let left = 0.9 + ((T * 2.2) % 0.55), n = 0;
      dots.material.color.set(cur ? COLORS[cur] : '#ffffff').lerp(new THREE.Color('#ffffff'), 0.55);
      for (let i = 1; i < path.length && n < 60; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i], L = Math.hypot(bx - ax, by - ay);
        for (; left < L && n < 60; left += 0.55) { P.set(X(ax + ((bx - ax) * left) / L), Y(ay + ((by - ay) * left) / L), 0.05); S.setScalar(Math.max(0.45, 1 - n * 0.012)); dots.setMatrixAt(n++, M.compose(P, Q, S)); }
        left -= L;
      }
      dots.count = n; dots.instanceMatrix.needsUpdate = true;
      ring.visible = true; ring.position.set(X(cellX(g, aim.land.r, aim.land.c)), Y(cellY(aim.land.r)), 0.1);
    }
    parts.update(dt, st); glow.update(dt, st);
  });
  return {
    live(v) { live = v; if (!v) aim = null; },
    busy: () => !!shot,
    // the board from the server; down = rows that were just added at the top (they slide in)
    set(ng, { cur: c, next: n, down = 0 } = {}) { g = ng; if (down) { slide = Math.min(4, slide + down); shake.add(0.12); } if (c != null) { cur = c; next = n; } if (aim) setAim(aim); },
    reset(ng, c, n) { g = ng; cur = c; next = n; shot = null; gone = []; fallers = []; bumps = []; slide = 0; load = 1; aim = null; },
    swapped(c, n) { cur = c; next = n; load = 0; },
    text(p, text, cls) { floatText(host, camera, { x: p.x, y: p.y }, text, cls); },
    shake: (k) => shake.add(k), shoot,
  };
}
