// 3D 4 in a Row: the classic blue plastic frame standing on a wooden table, discs that drop and bounce
// into place, a see-through disc over the column you point at, and the winning line lifting out.
// Any board size (7×6 for 1v1, 9×7 and 10×8 for 3-4 players). Rules stay in app.js.
import { THREE, createStage, makeSparks, coarse, woodTexture, roomLights, canvasTexture } from '/versusx/three-kit.js';

const R = 0.4;
// disc colours by seat order: red, yellow, green, blue
const COLOURS = ['#d7262f', '#f6c21c', '#2e9e44', '#1e6fe0'];

export async function createC4(host, { onDrop } = {}) {
  const st = await createStage(host, { fov: 34 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = new THREE.Color('#1a1714');
  const key = roomLights(scene, { key: [-4, 10, 9], size: 9 });
  // a wooden table under the game
  const table = new THREE.Mesh(new THREE.BoxGeometry(40, 0.4, 16), new THREE.MeshPhysicalMaterial({ map: woodTexture('mid'), roughness: 0.45, clearcoat: 0.4 }));
  table.material.map.repeat.set(3, 1);
  table.position.y = -0.2; table.receiveShadow = true;
  scene.add(table);

  const discGeo = new THREE.LatheGeometry([[0, -0.11], [R - 0.04, -0.11], [R, -0.07], [R, 0.07], [R - 0.04, 0.11], [R * 0.72, 0.11], [R * 0.66, 0.08], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  discGeo.rotateX(Math.PI / 2);
  const discMats = COLOURS.map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  const plastic = new THREE.MeshPhysicalMaterial({ color: '#1f5fcf', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 });
  const footMat = new THREE.MeshPhysicalMaterial({ color: '#1a4fae', roughness: 0.3, clearcoat: 0.8 });

  let COLS = 0, ROWS = 0, W = 0, H = 0, sides = ['w', 'b'];
  const X = (c) => c - (COLS - 1) / 2, Y = (r) => ROWS - 1 - r + 0.62; // r = 0 is the top row
  const frame = new THREE.Group();
  scene.add(frame);
  let colHits = [];
  const discs = new Map(); // board index -> mesh
  const falls = [];
  const ghost = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 }));
  ghost.visible = false;
  scene.add(ghost);
  const sparks = makeSparks(scene);

  // (re)build the frame for a board size
  function build(cols, rows) {
    if (cols === COLS && rows === ROWS) return;
    COLS = cols; ROWS = rows; W = COLS + 0.7; H = ROWS + 0.7;
    frame.clear();
    for (const d of discs.values()) scene.remove(d);
    discs.clear();
    for (const m of colHits) scene.remove(m);
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(-W / 2, H); shape.lineTo(-W / 2, 0);
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const hole = new THREE.Path();
      hole.absarc(X(c), Y(r), R + 0.035, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    // two plates with the discs between them, like the real game
    const boardGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.04, bevelSegments: 3, curveSegments: 28 });
    boardGeo.translate(0, 0, -0.06);
    for (const z of [0.24, -0.24]) {
      const p = new THREE.Mesh(boardGeo, plastic);
      p.position.z = z; p.castShadow = true; p.receiveShadow = true;
      frame.add(p);
    }
    // side rails and the stand
    for (const x of [-W / 2 - 0.1, W / 2 + 0.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, H + 0.3, 0.72), plastic);
      rail.position.set(x, H / 2 + 0.05, 0); rail.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 2.4), footMat);
      foot.position.set(x, 0.15, 0); foot.castShadow = true;
      frame.add(rail, foot);
    }
    colHits = [...Array(COLS).keys()].map((c) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, H + 1.6, 1.2), new THREE.MeshBasicMaterial({ visible: false }));
      m.position.set(X(c), H / 2 + 0.6, 0);
      m.userData.col = c;
      scene.add(m);
      return m;
    });
    // coordinates: column letters along the top (where you drop), row numbers beside the left rail (row 1 at the bottom)
    const label = (text, x, y, z, flat) => {
      const tex = canvasTexture(128, 128, (g) => {
        g.font = '800 84px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = flat ? 'rgba(40,24,10,.85)' : '#ffffff'; g.fillText(text, 64, 68);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.position.set(x, y, z);
      if (flat) m.rotation.x = -Math.PI / 2;
      frame.add(m);
    };
    for (let c = 0; c < COLS; c++) label(String.fromCharCode(65 + c), X(c), H + 0.32, 0.36, false);
    for (let r = 0; r < ROWS; r++) label(String(ROWS - r), -W / 2 - 0.55, Y(r), 0.36, false);
    Object.assign(key.shadow.camera, { left: -W, right: W, top: H + 3, bottom: -2 });
    key.shadow.camera.updateProjectionMatrix();
    fitCamera();
  }

  const colourOf = (side) => Math.max(0, sides.indexOf(side));
  const makeDisc = (side) => { const d = new THREE.Mesh(discGeo, discMats[colourOf(side)]); d.castShadow = true; d.userData.side = side; return d; };
  let canPlay = false, mySide = 'w', winSet = new Set();

  // show the board. s: { board, cols, rows, sides, last: { row, col } | null, win: [indexes], canPlay, you, fresh }
  function set(s) {
    sides = s.sides || ['w', 'b'];
    build(s.cols || 7, s.rows || 6);
    canPlay = s.canPlay; mySide = s.you; winSet = new Set(s.win || []);
    ghost.material.color.set(COLOURS[colourOf(mySide)]);
    if (!canPlay) ghost.visible = false;
    const lastIdx = s.last ? s.last.row * COLS + s.last.col : -1;
    for (const [i, d] of discs) if (!s.board[i]) { scene.remove(d); discs.delete(i); } // a new game
    s.board.forEach((v, i) => {
      if (!v || discs.has(i)) return;
      const r = Math.floor(i / COLS), c = i % COLS, d = makeDisc(v);
      scene.add(d);
      discs.set(i, d);
      if (i === lastIdx && !s.fresh) { d.position.set(X(c), H + 1.2, 0); falls.push({ d, y: H + 1.2, v: 0, to: Y(r), bounced: 0 }); }
      else d.position.set(X(c), Y(r), 0);
    });
  }

  function fitCamera() {
    if (!COLS) return;
    const aspect = camera.aspect || 1;
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * aspect);
    const d = Math.max((W + 2.2) / 2 / Math.tan(hf), (H + 2.4) / 2 / Math.tan(vf)) * 1.02;
    camera.position.set(0, H / 2 + 1.4, d);
    camera.lookAt(0, H / 2 + 0.25, 0);
  }
  st.onFit = fitCamera;

  st.frame((dt, now) => {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i];
      f.v -= 30 * dt;
      f.y += f.v * dt;
      if (f.y <= f.to) {
        f.y = f.to;
        if (f.bounced < 2 && f.v < -3) { f.v = -f.v * 0.28; f.bounced++; }
        else { falls.splice(i, 1); f.d.position.y = f.to; continue; }
      }
      f.d.position.y = f.y;
    }
    // the winning line slides forward out of the frame and gently pulses
    for (const [i, d] of discs) d.position.z = winSet.has(i) ? 0.35 + Math.sin(now * 5) * 0.08 : 0;
    if (ghost.visible) ghost.position.y = H + 0.95 + Math.sin(now * 4) * 0.08;
  });

  const colAt = (e) => st.pick(e, colHits)?.object.userData.col;
  const cv = st.renderer.domElement;
  cv.addEventListener('pointermove', (e) => {
    if (coarse || !canPlay) return;
    const c = colAt(e);
    ghost.visible = c != null;
    if (c != null) ghost.position.x = X(c);
  });
  st.onTap((e) => {
    const c = colAt(e);
    if (c == null || !canPlay) return;
    ghost.visible = false;
    onDrop?.(c);
  });
  return { set, celebrate: () => { for (const i of winSet) sparks.burst(discs.get(i).position, '#fff4c2', 14); } };
}
