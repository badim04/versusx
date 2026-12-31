// Game cover pictures, rendered in 3D like a product shoot: one hero object per game under a single cool
// spotlight in a dark blue studio, with a soft rim light and a little grain. covers.html renders them all once
// and the server (dev only) saves them as /covers/<game>.jpg; the home page just shows the pictures.
import { THREE, loadThree, canvasTexture, woodTexture } from '/versusx/three-kit.js';
import { bear, TEAM } from '/versusx/knockout3d.js';
import { buildShip } from '/versusx/sea3d.js';

const W = 1200, H = 750;
const LATHE = {
  p: [[0, 0], [0.36, 0], [0.36, 0.07], [0.3, 0.1], [0.31, 0.14], [0.22, 0.18], [0.15, 0.34], [0.13, 0.44], [0.2, 0.47], [0.2, 0.5], [0.1, 0.53], [0, 0.53]],
  q: [[0, 0], [0.39, 0], [0.39, 0.08], [0.32, 0.12], [0.33, 0.16], [0.24, 0.2], [0.15, 0.62], [0.24, 0.66], [0.24, 0.7], [0.16, 0.72], [0.23, 0.92], [0, 0.88]],
  k: [[0, 0], [0.4, 0], [0.4, 0.08], [0.33, 0.12], [0.34, 0.16], [0.25, 0.2], [0.16, 0.66], [0.26, 0.7], [0.26, 0.74], [0.17, 0.76], [0.22, 0.94], [0, 0.96]],
};
const v2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const lathe = (pts, k = 1) => new THREE.LatheGeometry(v2(pts.map(([x, y]) => [x * k, y * k])), 64);
const phys = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
const mesh = (geo, mat, set = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; Object.assign(m.position, set.p || {}); if (set.r) m.rotation.set(...set.r); if (set.s) m.scale.setScalar(set.s); return m; };
function roundedBox(size, r, seg = 6) {
  const geo = new THREE.BoxGeometry(size, size, size, seg, seg, seg);
  const pos = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), h = size / 2 - r;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); c.set(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z))); v.sub(c).normalize().multiplyScalar(r).add(c); pos.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
function cardMesh(draw, w = 1, h = 1.42) {
  const face = canvasTexture(512, 728, (x, cw, ch) => draw(x, cw, ch));
  const back = canvasTexture(256, 364, (x, cw, ch) => { x.fillStyle = '#8c1b2f'; x.fillRect(0, 0, cw, ch); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 6; x.strokeRect(14, 14, cw - 28, ch - 28); });
  const g = new THREE.BoxGeometry(w, h, 0.012);
  const side = new THREE.MeshStandardMaterial({ color: '#f4f0e6' });
  return mesh(g, [side, side, side, side, new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: back, roughness: 0.5 })]);
}
const RED = new Set(['♥', '♦']);
const playing = (card) => (x, w, h) => {
  const rank = card.slice(0, -1), suit = card.slice(-1), ink = RED.has(suit) ? '#c8102e' : '#111';
  x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, w, h); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 90px Inter, Arial, sans-serif'; x.fillText(rank, 70, 80); x.font = '900 70px Arial'; x.fillText(suit, 70, 160);
  x.font = `900 ${rank === 'A' ? 360 : 300}px Arial`; x.fillText(rank === 'A' ? suit : rank, w / 2, h / 2 + 10);
  if (rank !== 'A') { x.font = '900 110px Arial'; x.fillText(suit, w / 2, h / 2 + 200); }
};
const WHOT = {
  circle: (x) => { x.beginPath(); x.arc(256, 364, 120, 0, 7); x.fill(); },
  triangle: (x) => { x.beginPath(); x.moveTo(256, 230); x.lineTo(390, 470); x.lineTo(122, 470); x.fill(); },
  star: (x) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 60 : 140; x.lineTo(256 + Math.cos(a) * r, 364 + Math.sin(a) * r); } x.fill(); },
  square: (x) => x.fillRect(146, 254, 220, 220),
  cross: (x) => { x.fillRect(216, 234, 80, 260); x.fillRect(126, 324, 260, 80); },
};
const whotCard = (shape, n) => (x, w, h) => {
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, w, h); x.fillStyle = '#8c1b2f';
  x.font = '900 72px Inter, Arial'; x.fillText(String(n), 28, 90);
  if (shape === 'whot') { x.font = 'italic 900 110px Georgia, serif'; x.textAlign = 'center'; x.fillText('Whot', w / 2, h / 2 + 30); } else WHOT[shape](x);
};

// ---------- one scene per game: (scene) => { camera: [pos, look] } ----------
const SCENES = {
  pool(s) {
    const COLS = ['#f5c518', '#1e4fd1', '#d32f2f', '#6a1b9a', '#f57c00', '#2e7d32', '#7b1f1f', '#111111'];
    const tex = (n) => canvasTexture(256, 128, (x, w, h) => {
      const c = n === 0 ? '#f6f3ea' : COLS[(n > 8 ? n - 8 : n) - 1];
      if (n > 8) { x.fillStyle = '#f6f3ea'; x.fillRect(0, 0, w, h); x.fillStyle = c; x.fillRect(0, h * 0.28, w, h * 0.44); } else { x.fillStyle = c; x.fillRect(0, 0, w, h); }
      if (n) for (const u of [0.25, 0.75]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(u * w, h / 2, 22, 20, 0, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = '800 26px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), u * w, h / 2 + 1); }
    });
    const geo = new THREE.SphereGeometry(0.11, 40, 28), order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
    let k = 0;
    for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
      const b = mesh(geo, phys({ map: tex(order[k++]), roughness: 0.1, clearcoat: 1 }), { p: { x: (i - row / 2) * 0.222, y: 0.11, z: -row * 0.193 } });
      b.rotation.set(-1.2 + Math.random() * 0.6, Math.random() * 6, 0); s.add(b);
    }
    const rackMat = new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.4 });
    const tri = [[-0.62, 0.17], [0.62, 0.17], [0, -0.93]];
    tri.forEach((a, i) => { const b = tri[(i + 1) % 3], len = Math.hypot(b[0] - a[0], b[1] - a[1]); s.add(mesh(new THREE.BoxGeometry(len, 0.08, 0.05), rackMat, { p: { x: (a[0] + b[0]) / 2, y: 0.05, z: (a[1] + b[1]) / 2 }, r: [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0] })); });
    s.add(mesh(geo, phys({ map: tex(0), roughness: 0.1, clearcoat: 1 }), { p: { x: -1.05, y: 0.11, z: 1.05 } }));
    const cue = new THREE.Group();
    [[0, 0.03, 0.012, '#eef2f7'], [0.03, 2.2, 0.016, '#d9b27a'], [2.2, 3.2, 0.026, '#5a2a14']].forEach(([a, b, r, c]) => cue.add(mesh(new THREE.CylinderGeometry(r, r * 1.05, b - a, 20), phys({ color: c }), { p: { y: (a + b) / 2 } })));
    cue.position.set(-0.9, 0.07, 1.2); cue.rotation.set(Math.PI / 2 - 0.03, 0, -2.25); s.add(cue);
    s.userData.floor = '#1a2f5a';
    return { cam: [[1.1, 1.6, 2.6], [-0.15, 0, -0.1]] };
  },
  chess(s) {
    const ivory = phys({ color: '#efe6d2', roughness: 0.28 }), ebony = phys({ color: '#1c1a19', roughness: 0.22 });
    const king = mesh(lathe(LATHE.k, 1.5), ivory); s.add(king);
    king.add(mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), ivory, { p: { y: 1.62 } }), mesh(new THREE.BoxGeometry(0.33, 0.1, 0.1), ivory, { p: { y: 1.68 } }));
    const queen = mesh(lathe(LATHE.q, 1.25), ebony, { p: { x: 0.85, z: -0.4 } }); s.add(queen);
    queen.add(mesh(new THREE.SphereGeometry(0.1, 24, 16), ebony, { p: { y: 1.24 } }));
    const pawn = mesh(lathe(LATHE.p, 1.1), ebony, { p: { x: -0.75, y: 0.22, z: 0.35 }, r: [0, 0.4, Math.PI / 2] }); s.add(pawn); // knocked over
    const board = canvasTexture(512, 512, (x) => { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { x.fillStyle = (r + c) % 2 ? '#2d4a2a' : '#c9cfb8'; x.fillRect(c * 64, r * 64, 64, 64); } });
    s.add(mesh(new THREE.BoxGeometry(3.6, 0.08, 3.6), new THREE.MeshStandardMaterial({ map: board, roughness: 0.35 }), { p: { y: -0.04 } }));
    return { cam: [[0.6, 1.55, 4.6], [0.05, 0.8, 0]] };
  },
  draft(s) {
    const disc = new THREE.CylinderGeometry(0.42, 0.42, 0.13, 64), dark = phys({ map: woodTexture('dark'), roughness: 0.3 }), light = phys({ color: '#eadfc7', roughness: 0.3 });
    for (let i = 0; i < 3; i++) s.add(mesh(disc, i % 2 ? light : dark, { p: { x: -0.55, y: 0.065 + i * 0.135, z: 0.1 }, r: [0, i, 0] }));
    s.add(mesh(disc, light, { p: { x: 0.55, y: 0.065 } }), mesh(disc, light, { p: { x: 0.55, y: 0.2 } }));
    s.add(mesh(new THREE.TorusGeometry(0.22, 0.05, 16, 48), phys({ color: '#d4a62a', metalness: 0.9, roughness: 0.25 }), { p: { x: 0.55, y: 0.3 }, r: [Math.PI / 2, 0, 0] }));
    s.add(mesh(disc, dark, { p: { x: 1.35, y: 0.42, z: 0.55 }, r: [1.1, 0, 0.5] })); // one rolling away
    const board = canvasTexture(512, 512, (x) => { for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { x.fillStyle = (r + c) % 2 ? '#6b4426' : '#e8d4ad'; x.fillRect(c * 51.2, r * 51.2, 51.2, 51.2); } });
    s.add(mesh(new THREE.BoxGeometry(4.2, 0.08, 4.2), new THREE.MeshStandardMaterial({ map: board, roughness: 0.4 }), { p: { y: -0.04 } }));
    return { cam: [[0.2, 2.1, 4.6], [0.15, 0.25, 0.1]] };
  },
  connect4(s) {
    const blue = phys({ color: '#1f5fcf', roughness: 0.2, clearcoat: 1 });
    const shape = new THREE.Shape(); shape.moveTo(-1.5, 0); shape.lineTo(1.5, 0); shape.lineTo(1.5, 2.2); shape.lineTo(-1.5, 2.2); shape.lineTo(-1.5, 0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const h = new THREE.Path(); h.absarc(-1.1 + c * 0.73, 0.4 + r * 0.7, 0.28, 0, 7, true); shape.holes.push(h); }
    const fr = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, curveSegments: 32 }), blue);
    fr.rotation.y = -0.35; s.add(fr);
    const disc = new THREE.CylinderGeometry(0.27, 0.27, 0.08, 48); disc.rotateX(Math.PI / 2);
    const red = phys({ color: '#d7262f', roughness: 0.25 }), yel = phys({ color: '#f6c21c', roughness: 0.25 });
    [[0, 0, red], [1, 0, yel], [1, 1, red], [2, 0, yel], [2, 1, red], [3, 0, red]].forEach(([c, r, m]) => fr.add(mesh(disc, m, { p: { x: -1.1 + c * 0.73, y: 0.4 + r * 0.7, z: 0.06 } })));
    fr.add(mesh(disc, red, { p: { x: -1.1 + 2 * 0.73, y: 2.75, z: 0.06 }, r: [0, 0, 0.3] })); // the winning disc, dropping in
    return { cam: [[0.8, 1.6, 5.6], [0, 1.45, 0]] };
  },
  whot(s) {
    const cards = [['circle', 1], ['triangle', 5], ['star', 7], ['cross', 14], ['whot', 20]];
    cards.forEach(([sh, n], i) => { const c = cardMesh(whotCard(sh, n)); c.position.set(-1.3 + i * 0.65, 0.85 + Math.sin((i / 4) * Math.PI) * 0.22, -i * 0.03); c.rotation.set(-0.12, 0.08 * (i - 2), 0.36 - i * 0.18); s.add(c); });
    return { cam: [[0, 1.0, 4.4], [0, 0.9, 0]] };
  },
  jackpot(s) {
    ['K♠', 'K♥', 'K♦', 'K♣'].forEach((card, i) => { const c = cardMesh(playing(card)); c.position.set(-1.0 + i * 0.66, 0.85 + Math.sin((i / 3) * Math.PI) * 0.2, -i * 0.03); c.rotation.set(-0.12, 0.08 * (i - 1.5), 0.3 - i * 0.2); s.add(c); });
    s.userData.key = '#ffd36b';
    return { cam: [[0, 1.0, 4.0], [0, 0.9, 0]] };
  },
  blackjack(s) {
    const a = cardMesh(playing('A♠')), k = cardMesh(playing('K♥'));
    a.position.set(-0.35, 0.02, 0.1); a.rotation.set(-Math.PI / 2, 0, 0.25); k.position.set(0.25, 0.04, 0.05); k.rotation.set(-Math.PI / 2, 0, -0.2);
    s.add(a, k);
    const chip = new THREE.CylinderGeometry(0.28, 0.28, 0.07, 48);
    const chipTex = (c) => canvasTexture(256, 32, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { x.fillStyle = '#fff'; x.fillRect(i * 32 + 8, 0, 14, h); } });
    [['#c62828', 6, 1.2, -0.3], ['#111', 4, 1.0, 0.45], ['#1e6fe0', 3, -1.15, -0.5]].forEach(([c, n, x0, z0]) => { for (let i = 0; i < n; i++) s.add(mesh(chip, [phys({ map: chipTex(c) }), phys({ color: c }), phys({ color: c })], { p: { x: x0 + Math.sin(i) * 0.02, y: 0.035 + i * 0.072, z: z0 } })); });
    s.userData.floor = '#0f3d24';
    return { cam: [[0.2, 2.4, 2.2], [0, 0, -0.05]] };
  },
  wordhunt(s) {
    const tile = roundedBox(0.7, 0.08), wood = phys({ map: woodTexture('light'), roughness: 0.45 });
    const letter = (ch) => canvasTexture(256, 256, (x, w, h) => { x.drawImage(woodTexture('light').image, 0, 0, w, h); x.fillStyle = '#2a1a0c'; x.font = '900 170px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, w / 2, h / 2 + 8); });
    'WIN'.split('').forEach((ch, i) => { const t = mesh(tile, [wood, wood, wood, wood, phys({ map: letter(ch), roughness: 0.45 }), wood], { p: { x: -0.78 + i * 0.78, y: 0.35 + (i === 1 ? 0.15 : 0), z: 0 }, r: [-0.25, 0, (i - 1) * -0.08] }); s.add(t); });
    'SKILL'.split('').forEach((ch, i) => s.add(mesh(tile, [wood, wood, phys({ map: letter(ch) }), wood, wood, wood], { p: { x: -1.6 + i * 0.8, y: 0.06, z: 1.1 }, r: [0, (i - 2) * 0.12, 0], s: 0.55 })));
    return { cam: [[0, 2.0, 3.0], [0, 0.25, 0.3]] };
  },
  ludo(s) {
    const PIPS = { 1: [[1, 1]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]], 2: [[0, 0], [2, 2]] };
    const face = (n) => canvasTexture(256, 256, (x) => { x.fillStyle = '#d7262f'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; for (const [a, b] of PIPS[n]) { x.beginPath(); x.arc(64 + a * 64, 64 + b * 64, 22, 0, 7); x.fill(); } });
    const dieMats = [3, 4, 1, 6, 2, 5].map((n) => phys({ map: face(n), roughness: 0.3, clearcoat: 0.8 }));
    s.add(mesh(roundedBox(0.7, 0.1), dieMats, { p: { x: -0.4, y: 0.35, z: 0.2 }, r: [0.2, 0.5, 0.1] }));
    s.add(mesh(roundedBox(0.7, 0.1), dieMats, { p: { x: 0.45, y: 0.75, z: -0.2 }, r: [0.7, -0.4, 0.5] }));
    const pawn = [[0, 0], [0.4, 0], [0.4, 0.08], [0.32, 0.12], [0.22, 0.2], [0.14, 0.46], [0.2, 0.5], [0.12, 0.54], [0, 0.54]];
    [['#e53935', -1.2, -0.5], ['#2e9e44', 1.25, 0.3], ['#f6c21c', 1.0, -0.9], ['#1e6fe0', -1.0, 0.8]].forEach(([c, x, z]) => { const p = mesh(lathe(pawn, 1.3), phys({ color: c, roughness: 0.15, clearcoat: 1 }), { p: { x, z } }); p.add(mesh(new THREE.SphereGeometry(0.26, 32, 20), phys({ color: c, roughness: 0.15, clearcoat: 1 }), { p: { y: 0.85 } })); s.add(p); });
    return { cam: [[0, 2.2, 3.4], [0, 0.35, 0]] };
  },
  archery(s) {
    const face = canvasTexture(512, 512, (x, w) => { const cols = ['#fff', '#fff', '#1d1d1d', '#1d1d1d', '#2f7de1', '#2f7de1', '#e2343b', '#e2343b', '#f2c418', '#f2c418']; for (let i = 0; i < 10; i++) { x.beginPath(); x.arc(w / 2, w / 2, ((10 - i) / 10) * w * 0.49, 0, 7); x.fillStyle = cols[i]; x.fill(); x.strokeStyle = i === 2 || i === 3 ? '#fff' : '#1d1d1d'; x.lineWidth = 2; x.stroke(); } });
    const t = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.25, 64), [phys({ color: '#d8c79a', roughness: 0.9 }), phys({ map: face, roughness: 0.7 }), phys({ color: '#d8c79a' })], { p: { y: 1.1 }, r: [Math.PI / 2, 0.35, 0] });
    s.add(t);
    const arrow = (x, y, rx, ry) => { const a = new THREE.Group(); a.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 10), phys({ color: '#3a2a1a' }), { p: { y: 0.6 } })); for (let k = 0; k < 3; k++) { const f = mesh(new THREE.PlaneGeometry(0.1, 0.22), new THREE.MeshStandardMaterial({ color: '#e53935', side: THREE.DoubleSide }), { p: { y: 1.05 } }); f.rotation.y = (k * Math.PI * 2) / 3; a.add(f); } a.position.set(x, y, 0.15); a.rotation.set(Math.PI / 2 + rx, 0, ry); return a; };
    const normal = new THREE.Vector3(Math.sin(0.35), 0, Math.cos(0.35)), centre = new THREE.Vector3(0, 1.1, 0).addScaledVector(normal, 0.13);
    for (const [ox, oy, tilt] of [[0.04, 0.05, 0.08], [-0.08, -0.03, -0.1], [0.06, -0.09, 0.05]]) {
      const a = new THREE.Group();
      a.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.1, 10), phys({ color: '#3a2a1a' }), { p: { y: 0.55 } }));
      for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.24), new THREE.MeshStandardMaterial({ color: '#e53935', side: THREE.DoubleSide })); f.position.y = 0.98; f.rotation.y = (k * Math.PI * 2) / 3; a.add(f); }
      a.position.copy(centre).add(new THREE.Vector3(ox * Math.cos(0.35), oy, -ox * Math.sin(0.35)));
      a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().add(new THREE.Vector3(tilt, tilt * 0.6, 0)).normalize());
      s.add(a);
    }
    void arrow;
    return { cam: [[1.9, 1.5, 3.6], [0.1, 1.1, 0]] };
  },
  hoops(s) {
    const board = mesh(new THREE.BoxGeometry(2.2, 1.35, 0.06), [phys({ color: '#222' }), phys({ color: '#222' }), phys({ color: '#222' }), phys({ color: '#222' }), phys({ map: canvasTexture(512, 320, (x, w, h) => { x.fillStyle = '#f7f7f7'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); x.strokeStyle = '#f05a1a'; x.lineWidth = 12; x.strokeRect(w * 0.33, h * 0.4, w * 0.34, h * 0.42); }), roughness: 0.4 }), phys({ color: '#222' })], { p: { y: 2.1, z: -0.85 } });
    s.add(board);
    const rim = mesh(new THREE.TorusGeometry(0.33, 0.025, 16, 64), phys({ color: '#f05a1a', metalness: 0.4 }), { p: { y: 1.55, z: -0.35 }, r: [Math.PI / 2, 0, 0] });
    s.add(rim);
    const net = new THREE.Group();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = a + Math.PI / 16; const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33), new THREE.Vector3(Math.cos(b) * 0.2, -0.55, Math.sin(b) * 0.2)]); net.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffffff' }))); }
    net.position.set(0, 1.55, -0.35); s.add(net);
    const ballTex = canvasTexture(512, 256, (x, w, h) => { x.fillStyle = '#e06a22'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1e0d04'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); for (const u of [0.25, 0.75]) { x.beginPath(); x.moveTo(w * u, 0); x.lineTo(w * u, h); x.stroke(); } });
    s.add(mesh(new THREE.SphereGeometry(0.24, 48, 32), phys({ map: ballTex, roughness: 0.75, clearcoat: 0.1 }), { p: { x: 0.04, y: 1.8, z: -0.33 }, r: [0.4, 0.3, 0.2] }));
    s.userData.floor = '#24324a';
    return { cam: [[1.3, 1.0, 3.6], [0, 1.7, -0.4]] };
  },
  tanks(s) {
    const olive = phys({ color: '#4f6b2a', roughness: 0.55, clearcoat: 0.2 }), dark = phys({ color: '#2a2a2a', roughness: 0.7 });
    const t = new THREE.Group();
    t.add(mesh(new THREE.BoxGeometry(2.0, 0.42, 1.2), olive, { p: { y: 0.45 } }));
    for (const z of [-0.65, 0.65]) { t.add(mesh(new THREE.BoxGeometry(2.2, 0.38, 0.32), dark, { p: { y: 0.22, z } })); for (let i = 0; i < 5; i++) t.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 24), phys({ color: '#555' }), { p: { x: -0.8 + i * 0.4, y: 0.2, z }, r: [Math.PI / 2, 0, 0] })); }
    const turret = mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), olive, { p: { y: 0.66 } }); t.add(turret);
    const barrel = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 20), olive, { p: { x: 0.7, y: 1.05 }, r: [0, 0, -1.15] }); t.add(barrel);
    t.rotation.y = -0.5; s.add(t);
    s.userData.floor = '#3a2c1c';
    return { cam: [[-0.6, 1.5, 4.2], [0.35, 0.75, 0]] };
  },
  // a face for a block or badge: a colour, and a word or picture in the middle
  wordduel(s) {
    const tile = (ch, col, ink = '#1f2a12') => {
      const face = canvasTexture(256, 256, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); if (ch) { x.fillStyle = ink; x.font = '900 170px Inter, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, w / 2, h / 2 + 10); } });
      const side = phys({ color: col, roughness: 0.35 });
      return mesh(roundedBox(0.72, 0.09), [side, side, side, side, phys({ map: face, roughness: 0.35 }), side]);
    };
    [['W', '#c8ff3d'], ['O', '#fdf3d6'], ['?', '#fdf3d6'], ['D', '#c8ff3d']].forEach(([c, col], i) => {
      const t = tile(c, col); t.position.set(-1.2 + i * 0.8, 0.36 + (i === 2 ? 0.12 : 0), 0); t.rotation.set(-0.05, (i - 1.5) * 0.08, (i - 1.5) * -0.03); s.add(t);
    });
    const x = tile('✕', '#ff5c7a', '#fff'); x.position.set(0.9, 0.3, 1.0); x.scale.setScalar(0.6); x.rotation.set(-0.3, 0.5, 0.1); s.add(x);
    const r = tile('E', '#c8ff3d'); r.position.set(-1.0, 0.3, 1.0); r.scale.setScalar(0.6); r.rotation.set(-0.3, -0.4, -0.1); s.add(r);
    s.userData.floor = '#1a2a4a';
    return { cam: [[0.6, 1.7, 3.6], [0, 0.35, 0.2]] };
  },
  crossword(s) {
    const tile = (ch, col, ink = '#1c2b36', n = '') => {
      const face = canvasTexture(256, 256, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 160px Inter, Arial'; x.fillText(ch, w / 2, h / 2 + 18); if (n) { x.font = '700 58px Inter, Arial'; x.fillText(n, 42, 44); } });
      const side = phys({ color: col, roughness: 0.35 });
      return mesh(roundedBox(0.72, 0.07), [side, side, phys({ map: face, roughness: 0.35 }), side, side, side]);
    };
    const put = (ch, col, cx, cz, n = '', up = 0) => { const t = tile(ch, col, '#1c2b36', n); t.scale.y = 0.42; t.position.set(cx * 0.76, 0.16 + up, cz * 0.76); s.add(t); return t; };
    [...'CROSS'].forEach((c, i) => put(c, '#c8ff3d', i - 2, 0, i ? '' : '2'));
    [['W', -1, '1'], ['R', 1, ''], ['D', 2, '']].forEach(([c, z, n]) => put(c, '#ff9d57', 0, z, n));
    put('', '#fdf6e3', 2, -1, '3'); put('', '#fdf6e3', 2, 1);
    const pencil = new THREE.Group();
    pencil.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.7, 6), phys({ color: '#ffc928' })));
    pencil.add(mesh(new THREE.ConeGeometry(0.1, 0.28, 6), phys({ color: '#f0d3a4' }), { p: { y: -0.99 }, r: [Math.PI, 0, 0] }));
    pencil.add(mesh(new THREE.ConeGeometry(0.035, 0.1, 6), phys({ color: '#222' }), { p: { y: -1.09 }, r: [Math.PI, 0, 0] }));
    pencil.add(mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.2, 12), phys({ color: '#ff7a8a' }), { p: { y: 0.95 } }));
    pencil.position.set(-1.35, 0.24, 1.0); pencil.rotation.set(1.45, 0, 0.95); s.add(pencil);
    s.userData.floor = '#17324a';
    return { cam: [[0.5, 3.5, 3.1], [0, 0.05, 0.25]] };
  },
  pieces(s) {
    // word pieces: wide tiles with part of a word on each; two sit in their slots, the last one is coming down
    const piece = (text, col, ink = '#1c2b36') => {
      const w = 0.42 + text.length * 0.27;
      const face = canvasTexture(Math.round(w * 256), 200, (x, cw, ch) => { x.fillStyle = col; x.fillRect(0, 0, cw, ch); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 128px Inter, Arial'; x.fillText(text, cw / 2, ch / 2 + 10); });
      const side = phys({ color: col, roughness: 0.35 });
      const m = mesh(new THREE.BoxGeometry(w, 0.2, 0.72), [side, side, phys({ map: face, roughness: 0.35 }), side, side, side]);
      m.userData.w = w;
      return m;
    };
    const tray = mesh(new THREE.BoxGeometry(4.5, 0.1, 1.02), phys({ color: '#0d1830', roughness: 0.6, clearcoat: 0.2 }), { p: { y: 0.05, z: -0.25 } }); s.add(tray);
    let x = -2.05;
    for (const [t, col, up, rot] of [['WORD', '#a9e61f', 0, 0], ['PIE', '#a9e61f', 0, 0], ['CES', '#fdf6e3', 0.62, 1]]) {
      const p = piece(t, col); x += p.userData.w / 2;
      p.position.set(x, 0.2 + up, -0.25); if (rot) p.rotation.set(0.32, 0.1, -0.16);
      if (rot) s.add(mesh(new THREE.BoxGeometry(p.userData.w, 0.02, 0.72), new THREE.MeshStandardMaterial({ color: '#31466e', roughness: 0.9 }), { p: { x, y: 0.11, z: -0.25 } }));
      s.add(p); x += p.userData.w / 2 + 0.07;
    }
    [['ZA', '#ff9d57', -1.5, 1.0, 0.3], ['GUI', '#fdf6e3', -0.15, 1.25, -0.2], ['TAR', '#fdf6e3', 1.35, 0.95, 0.24]].forEach(([t, col, px, pz, ry]) => { const p = piece(t, col); p.scale.setScalar(0.8); p.position.set(px, 0.08, pz); p.rotation.y = ry; s.add(p); });
    s.userData.floor = '#1b2f52';
    return { cam: [[0.3, 3.7, 4.7], [0.05, 0.15, 0.3]] };
  },
  picture(s) {
    const pic = (emoji, col) => canvasTexture(512, 512, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.font = '330px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, w / 2, h / 2 + 20); });
    const card = (emoji, col, px, rz) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(1.25, 1.45, 0.04), phys({ color: '#f7f3ea', roughness: 0.6 })));
      g.add(mesh(new THREE.PlaneGeometry(1.08, 1.08), new THREE.MeshStandardMaterial({ map: pic(emoji, col), roughness: 0.5 }), { p: { y: 0.1, z: 0.022 } }));
      g.position.set(px, 0.9, 0); g.rotation.set(-0.12, 0, rz); s.add(g);
    };
    card('☀️', '#7cc4ff', -0.85, 0.12);
    card('🌸', '#ffd6e6', 0.75, -0.1);
    const plus = new THREE.MeshStandardMaterial({ color: '#c8ff3d', emissive: '#4c6b00', roughness: 0.4 });
    s.add(mesh(new THREE.BoxGeometry(0.34, 0.09, 0.09), plus, { p: { x: -0.05, y: 0.95, z: 0.25 } }), mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), plus, { p: { x: -0.05, y: 0.95, z: 0.25 } }));
    s.userData.floor = '#24304e';
    return { cam: [[0.2, 1.3, 4.0], [0, 0.85, 0]] };
  },
  numduel(s) {
    const block = (txt, col, ink) => {
      const face = canvasTexture(256, 256, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.fillStyle = ink; x.font = `900 ${txt.length > 2 ? 110 : 150}px Inter, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 8); });
      const side = phys({ color: col, roughness: 0.3 });
      return mesh(roundedBox(0.8, 0.12), [side, side, side, side, phys({ map: face, roughness: 0.3 }), side]);
    };
    const a = block('42', '#1475e1', '#fff'); a.position.set(-0.75, 0.4, 0); a.rotation.y = 0.25; s.add(a);
    const b = block('?', '#c8ff3d', '#0b1a24'); b.position.set(0.45, 0.4, -0.3); b.rotation.y = -0.3; s.add(b);
    const c = block('100', '#fdf3d6', '#0b1a24'); c.position.set(-0.1, 1.2, -0.15); c.rotation.set(0, 0.05, 0.08); c.scale.setScalar(0.85); s.add(c);
    const coin = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 48), phys({ color: '#f2b705', metalness: 0.25, roughness: 0.3, emissive: '#5a3c00' }), { p: { x: 1.15, y: 0.75, z: 0.5 }, r: [1.25, 0, 0.35] });
    s.add(coin);
    s.userData.floor = '#1a2a4a';
    return { cam: [[0.5, 1.6, 3.8], [0.1, 0.65, 0]] };
  },
  rps(s) {
    const badge = (emoji, col) => {
      const face = canvasTexture(512, 512, (x, w, h) => { x.fillStyle = col; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); x.translate(w / 2, h / 2); x.rotate(-Math.PI / 2); x.translate(-w / 2, -h / 2); x.font = '300px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, w / 2, h / 2 + 20); });
      const rim = phys({ color: col, roughness: 0.3 });
      const m = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 64), [rim, phys({ map: face, roughness: 0.3 }), rim]);
      m.rotation.x = Math.PI / 2;
      const g = new THREE.Group(); g.add(m); return g;
    };
    [['✊', '#ff5c7a', -1.35, 0.18], ['✋', '#1475e1', 0, 0], ['✌️', '#c8ff3d', 1.35, -0.18]].forEach(([e, col, x, r]) => {
      const b = badge(e, col); b.position.set(x, 0.75 + (x ? 0 : 0.18), x ? 0 : 0.2); b.rotation.set(0, -x * 0.25, r); s.add(b);
    });
    s.userData.floor = '#22264a';
    return { cam: [[0, 1.2, 4.6], [0, 0.8, 0]] };
  },
  blocks(s) {
    const geo = roundedBox(0.44, 0.08), put = (cells, col, x, y, z, ry = 0, rz = 0) => { const g = new THREE.Group(), m = phys({ color: col, roughness: 0.18, clearcoat: 1 }); for (const [a, b] of cells) g.add(mesh(geo, m, { p: { x: a * 0.45, y: b * 0.45, z: 0 } })); g.position.set(x, y, z); g.rotation.set(0, ry, rz); s.add(g); };
    put([[0, 0], [1, 0], [2, 0], [0, 1]], '#4f7dff', -1.35, 0.23, 0, 0.12); put([[0, 0], [1, 0], [0, 1], [1, 1]], '#ffd02e', 0.15, 0.23, 0.05, -0.05);
    put([[0, 0], [0, 1], [0, 2]], '#ff4d5e', 1.2, 0.23, -0.05, -0.2); put([[0, 0], [1, 0], [2, 0], [1, 1]], '#b45cff', -0.85, 0.7, 0, 0.1);
    put([[0, 0], [1, 0], [1, 1]], '#34d16b', 0.18, 1.14, 0.02, 0.1, 0);
    s.userData.floor = '#241d5c'; s.userData.key = '#fff2e2';
    return { cam: [[0.7, 1.9, 4.5], [0.05, 0.85, 0]] };
  },
  bubbles(s) {
    const cols = ['#ff3f5f', '#ffc21f', '#2fcf6a', '#2f9bff', '#b04bff'], geo = new THREE.SphereGeometry(0.34, 48, 32);
    const ball = (x, y, z, c, k = 1) => s.add(mesh(geo, phys({ color: cols[c], roughness: 0.08, clearcoat: 1, emissive: cols[c], emissiveIntensity: 0.12 }), { p: { x, y, z }, s: k }));
    [[-1.4, 1.9, 0], [-0.72, 1.9, 0], [-0.04, 1.9, 1], [0.64, 1.9, 3], [1.32, 1.9, 3], [-1.06, 1.31, 4], [-0.38, 1.31, 1], [0.3, 1.31, 1], [0.98, 1.31, 2], [-0.72, 0.72, 4], [1.32, 0.72, 2]].forEach(([x, y, c]) => ball(x, y, 0, c));
    ball(0.12, 0.42, 0.85, 1, 1.15); for (let i = 0; i < 4; i++) ball(0.08 - i * 0.02, 0.8 + i * 0.13, 0.65 - i * 0.17, 1, 0.13);
    s.userData.floor = '#0f4a72';
    return { cam: [[0.1, 1.4, 5.0], [0, 1.15, 0]] };
  },
  knockout(s) {
    const ice = phys({ color: '#eef9ff', roughness: 0.25 }); s.add(mesh(new THREE.CylinderGeometry(2.1, 2.0, 0.24, 80), ice, { p: { y: 0.12 } }));
    const put = (c, x, z, ry, k, lean = 0) => { const b = bear(c); b.position.set(x, 0.24, z); b.rotation.set(0, ry, lean); b.scale.setScalar(k); s.add(b); };
    put(TEAM.me, -0.62, 0.35, 0.75, 0.62, -0.1); put(TEAM.them, 0.6, 0.2, -0.75, 0.62, -0.16); put(TEAM.them, 1.15, -0.95, -0.5, 0.5); put(TEAM.me, -1.2, -0.85, 0.5, 0.5);
    for (let i = 0; i < 16; i++) { const a = i * 0.39, r = 0.28 + (i % 4) * 0.09; s.add(mesh(new THREE.SphereGeometry(0.02 + (i % 3) * 0.014, 10, 8), ice, { p: { x: Math.cos(a) * r, y: 0.85 + Math.sin(a) * r, z: 0.5 } })); }
    s.userData.floor = '#1d7fae'; s.userData.key = '#fff4e4';
    return { cam: [[0.1, 1.9, 3.9], [0, 0.6, 0]] };
  },
  sea(s) {
    const sea = phys({ color: '#1fa0c4', roughness: 0.12 }), geo = new THREE.PlaneGeometry(7, 5, 120, 90), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.1 + p.getY(i) * 1.7) * 0.035 + Math.sin(p.getX(i) * 1.7 - p.getY(i) * 4) * 0.03);
    geo.computeVertexNormals(); s.add(mesh(geo, sea, { p: { y: 0.05 }, r: [-Math.PI / 2, 0, 0] }));
    const a = buildShip(4, true); a.position.set(-0.35, 0.1, 0.35); a.rotation.y = 0.5; a.scale.setScalar(0.72); s.add(a);
    const b = buildShip(3, false); b.position.set(0.95, 0.06, -0.95); b.rotation.set(0.12, 0.35, -0.08); b.scale.setScalar(0.66); s.add(b);
    const hot = (x, y, z, r, c) => s.add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color: c })).translateX(x).translateY(y).translateZ(z));
    [[0.95, 0.5, -0.9, 0.17, '#ffd34d'], [1.1, 0.68, -0.95, 0.15, '#ff8a1f'], [0.82, 0.7, -0.95, 0.12, '#ff5a1c'], [1.0, 0.88, -1.0, 0.11, '#ff4a12']].forEach((q) => hot(...q));
    for (let i = 0; i < 6; i++) s.add(mesh(new THREE.SphereGeometry(0.13 + i * 0.025, 16, 12), new THREE.MeshStandardMaterial({ color: '#4a5058', roughness: 1 }), { p: { x: 1.02 + i * 0.09, y: 1.02 + i * 0.17, z: -1.05 } }));
    s.userData.floor = '#0f5b8f'; s.userData.key = '#ffe2b8';
    return { cam: [[-0.5, 2.3, 4.4], [0.1, 0.5, -0.2]] };
  },
  racing(s) {
    const body = phys({ color: '#1b2a4a', metalness: 0.6, roughness: 0.25, clearcoat: 1 }), glow = new THREE.MeshBasicMaterial({ color: '#4ab3ff' });
    const car = new THREE.Group();
    const shape = new THREE.Shape(); shape.moveTo(-1.3, 0); shape.lineTo(1.4, 0); shape.lineTo(1.25, 0.22); shape.lineTo(0.3, 0.32); shape.lineTo(-0.2, 0.62); shape.lineTo(-0.9, 0.62); shape.lineTo(-1.3, 0.35); shape.lineTo(-1.3, 0);
    const hull = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4 }), body, { p: { y: 0.25, z: -0.45 } });
    car.add(hull);
    for (const [x, z] of [[-0.85, 0.55], [0.95, 0.55], [-0.85, -0.55], [0.95, -0.55]]) { car.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.26, 32), phys({ color: '#111', roughness: 0.8 }), { p: { x, y: 0.3, z }, r: [Math.PI / 2, 0, 0] })); car.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 8, 32), glow).translateX(x).translateY(0.3).translateZ(z + Math.sign(z) * 0.14)); }
    car.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.9), glow).translateX(1.38).translateY(0.42));
    car.add(mesh(new THREE.BoxGeometry(0.5, 0.06, 1.2), body, { p: { x: -1.25, y: 0.95 } }), mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), body, { p: { x: -1.2, y: 0.78 } }));
    car.rotation.y = 0.55; s.add(car);
    return { cam: [[2.2, 1.4, 3.0], [0, 0.45, 0]] };
  },
};

// render one cover: a studio, the hero scene, a soft vignette and grain on top
export async function renderCover(id) {
  await loadThree();
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1220');
  const hero = new THREE.Group(); scene.add(hero);
  const { cam } = SCENES[id](hero);
  // a curved studio backdrop and floor (one sweep), dark blue
  const sweep = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 12, 64, 1, true, Math.PI * 0.75, Math.PI * 1.5), new THREE.MeshStandardMaterial({ color: '#0f1a30', roughness: 0.9, side: THREE.BackSide }));
  sweep.position.set(0, 5.95, 0); scene.add(sweep);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: hero.userData.floor || '#152340', roughness: 0.55, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // the light: one spotlight from above, a cool rim from behind, a whisper of fill
  const key = new THREE.SpotLight(hero.userData.key || '#dfe9ff', 90, 20, 0.42, 0.65, 1.4);
  key.position.set(0.6, 6.5, 2.0); key.target.position.set(cam[1][0], cam[1][1] * 0.4, cam[1][2]); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#5b8cff', 1.6); rim.position.set(-3, 3, -5); scene.add(rim);
  scene.add(new THREE.HemisphereLight('#6d86b8', '#05070c', 0.35));
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 100);
  camera.position.set(...cam[0]); camera.lookAt(...cam[1]);
  renderer.render(scene, camera);
  // finish: vignette and a little film grain
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');
  x.drawImage(renderer.domElement, 0, 0);
  const v = x.createRadialGradient(W / 2, H * 0.45, H * 0.25, W / 2, H / 2, W * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,4,10,.75)');
  x.fillStyle = v; x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  renderer.dispose();
  return out;
}
export const COVER_IDS = Object.keys(SCENES).filter((k) => k !== 'alias');
