// A 3D card table shared by Blackjack and Jackpot: real cards with thickness on a green felt table with a wood rim.
// The game screen says where each group of cards sits (set) and this view deals, flips, slides and
// passes them there. Cards are matched by key between updates; a card with a new key flies in from the
// shoe (or from another seat), a hidden card that gets a face flips over, and a card that leaves flies off.
import { THREE, createStage, canvasTexture, glowTexture, ease, woodTexture, feltTexture, roomLights } from '/versusx/three-kit.js';

export const CW = 1, CH = 1.42, CT = 0.022; // card width, height, thickness
const Q = (x, y, z, order = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));

function roundRect(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}
const fitUV = (geo, w, h) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5); return geo; };

// ---- faces ----
const RED = new Set(['♥', '♦']);
// a playing card (Blackjack): "10♥", "K♠"…
export function drawPlaying(card) {
  return (x, w, h) => {
    const rank = card.slice(0, -1), suit = card.slice(-1), ink = RED.has(suit) ? '#c8102e' : '#111111';
    x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, w, h);
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    const corner = () => {
      x.font = '900 104px Inter, system-ui, sans-serif'; x.fillText(rank, 82, 92);
      x.font = '900 84px system-ui, sans-serif'; x.fillText(suit, 82, 190);
    };
    corner();
    x.save(); x.translate(w, h); x.rotate(Math.PI); corner(); x.restore();
    if ('JQK'.includes(rank)) {
      // court cards: a framed picture panel with the big letter
      x.fillStyle = RED.has(suit) ? '#fbe9ea' : '#eceff4'; x.fillRect(150, 170, w - 300, h - 340);
      x.fillStyle = ink;
      x.strokeStyle = ink; x.lineWidth = 6; x.strokeRect(150, 170, w - 300, h - 340);
      x.font = '900 300px Inter, system-ui, sans-serif'; x.fillText(rank, w / 2, h / 2 - 20);
      x.font = '900 120px system-ui, sans-serif'; x.fillText(suit, w / 2, h / 2 + 190);
    } else {
      x.font = `900 ${rank === 'A' ? 420 : 300}px system-ui, sans-serif`; x.fillText(suit, w / 2, h / 2 + 20);
    }
  };
}
// a shape card (Jackpot): drawn from the same little SVG shapes as the flat cards
export function drawShape(svg, ink = '#3b2a9c') {
  return (x, w, h) => {
    x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, w, h);
    x.save(); x.translate(w / 2 - 300, h / 2 - 300); x.scale(6, 6);
    x.fillStyle = ink;
    svgShape(x, svg);
    x.restore();
  };
}
function svgShape(x, svg) {
  const num = (s, k) => Number((s.match(new RegExp(`${k}="([-\\d.]+)"`)) || [])[1] || 0);
  for (const m of svg.matchAll(/<(circle|rect|polygon|path)([^>]*)>/g)) {
    const [, tag, a] = m;
    if (tag === 'circle') { x.beginPath(); x.arc(num(a, 'cx'), num(a, 'cy'), num(a, 'r'), 0, Math.PI * 2); x.fill(); }
    else if (tag === 'rect') x.fillRect(num(a, 'x'), num(a, 'y'), num(a, 'width'), num(a, 'height'));
    else if (tag === 'polygon') { const p = a.match(/points="([^"]+)"/)[1].trim().split(/\s+/).map((q) => q.split(',').map(Number)); x.beginPath(); p.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v))); x.closePath(); x.fill(); }
    else x.fill(new Path2D(a.match(/d="([^"]+)"/)[1]));
  }
}
const backDraw = (x, w, h) => {
  x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#b3122a'; x.fillRect(28, 28, w - 56, h - 56);
  x.save(); x.beginPath(); x.rect(28, 28, w - 56, h - 56); x.clip();
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3;
  for (let i = -h; i < w + h; i += 26) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke();
    x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke();
  }
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 6; x.strokeRect(44, 44, w - 88, h - 88);
};

export function label(text, color = '#ffffff') {
  const tex = canvasTexture(1024, 192, (x, w, h) => {
    x.scale(2, 2); w /= 2; h /= 2;
    x.fillStyle = 'rgba(15,20,24,.78)'; x.strokeStyle = color === '#ffffff' ? 'rgba(255,255,255,.35)' : color; x.lineWidth = 3;
    x.font = '800 44px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = text.length > 24 ? text.slice(0, 23) + '…' : text, pw = Math.min(w - 8, x.measureText(t).width + 44); // the pill hugs its words
    x.beginPath(); x.roundRect((w - pw) / 2, 10, pw, h - 20, 36); x.fill(); x.stroke();
    x.fillStyle = color; x.fillText(t, w / 2, h / 2 + 2, pw - 24);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false }));
  s.scale.set(0.2, 0.0375, 1);
  s.renderOrder = 10;
  s.userData.text = text;
  return s;
}
function relabel(s, text, color) {
  if (s.userData.text === text && s.userData.color === color) return;
  const fresh = label(text, color);
  s.material.map?.dispose();
  s.material.map = fresh.material.map; s.material.needsUpdate = true;
  s.userData.text = text; s.userData.color = color;
}

// opts: { face(card) -> draw function, onTap(key, card), felt: [inner, outer] colours, fov }
// felt: [centre, edge] colours. printed: words printed on the felt (Blackjack's "pays 3 to 2" arc).
export async function createCardTable(host, { face, onTap, felt = ['#1f7e43', '#125a2c'], shoe: withShoe = true, printed = null } = {}) {
  const st = await createStage(host, { fov: 46 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = new THREE.Color('#1a1714');
  roomLights(scene, { key: [-3, 10, 5], size: 7.5 });
  const feltTex = feltTexture(felt[0], felt[1], 1024, (x, w, h) => {
    x.strokeStyle = 'rgba(255,240,200,.35)'; x.lineWidth = 6;
    x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.31, h * 0.31, 0, 0, Math.PI * 2); x.stroke();
    if (printed) {
      // the table top's texture lies turned a quarter: turn the words back so they read straight
      x.save(); x.translate(w / 2, h / 2); x.rotate(-Math.PI / 2);
      x.fillStyle = 'rgba(255,240,200,.55)'; x.font = '800 34px Georgia, serif'; x.textAlign = 'center';
      printed.forEach((line, i) => x.fillText(line, 0, h * 0.06 + i * 44));
      x.restore();
    }
  });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture('mid'), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.4, 72), [
    wood,
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: '#2a1a10' }),
  ]);
  table.scale.set(1, 1, 0.82); table.position.y = -0.2; table.receiveShadow = true;
  scene.add(table);
  // a padded wooden rail round the edge
  const rail = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.26, 16, 120), wood);
  rail.rotation.x = Math.PI / 2; rail.scale.set(1, 0.82, 1); rail.position.y = 0.02; rail.castShadow = true; rail.receiveShadow = true;
  scene.add(rail);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: '#2a231c', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.6; floor.receiveShadow = true;
  scene.add(floor);

  // card parts, made once
  const shape = roundRect(CW, CH, 0.08);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: CT, bevelEnabled: false, curveSegments: 6 });
  bodyGeo.translate(0, 0, -CT / 2);
  const faceGeo = fitUV(new THREE.ShapeGeometry(shape, 6), CW, CH);
  const glowGeo = fitUV(new THREE.ShapeGeometry(roundRect(CW + 0.3, CH + 0.3, 0.2), 6), CW + 0.3, CH + 0.3);
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.6 });
  const backMat = new THREE.MeshStandardMaterial({ map: canvasTexture(512, 728, backDraw), roughness: 0.45 });
  // a soft halo under cards you can play (warm white), or the winning ones (gold)
  const glowMat = (col, k) => { const m = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }); m.color.set(col).multiplyScalar(k); return m; };
  const glowCan = glowMat('#fff6d8', 1), glowHi = glowMat('#ffd23f', 1);
  const faceMats = new Map();
  const faceMat = (card) => {
    if (!faceMats.has(card)) faceMats.set(card, new THREE.MeshStandardMaterial({ map: canvasTexture(512, 728, face(card)), roughness: 0.5, envMapIntensity: 0.4 }));
    return faceMats.get(card);
  };
  function makeCard(card) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, edgeMat); body.castShadow = true; body.receiveShadow = true;
    const front = new THREE.Mesh(faceGeo, card ? faceMat(card) : backMat); front.position.z = CT / 2 + 0.001;
    const back = new THREE.Mesh(faceGeo, backMat); back.position.z = -CT / 2 - 0.001; back.rotation.y = Math.PI;
    const glow = new THREE.Mesh(glowGeo, glowCan); glow.position.z = -CT / 2 - 0.004; glow.visible = false;
    g.add(body, front, back, glow);
    g.userData = { card, glow, front };
    return g;
  }

  // poses: flat on the table face up, held up towards me, or standing at a seat facing its owner
  const FLAT = Q(-Math.PI / 2, 0, 0), FLAT_DOWN = Q(Math.PI / 2, 0, Math.PI);
  const SHOE = new THREE.Vector3(4.2, 0.4, -2.6);
  // the dealing shoe: dark wood with a red top
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.9), new THREE.MeshPhysicalMaterial({ map: woodTexture('dark'), roughness: 0.4, clearcoat: 0.6 }));
  shoe.position.set(SHOE.x, 0.15, SHOE.z - 0.1); shoe.rotation.y = -0.5; shoe.castShadow = true;
  const shoeTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 1.92), new THREE.MeshStandardMaterial({ color: '#8a1020', roughness: 0.5 }));
  shoeTop.position.y = 0.36; shoe.add(shoeTop);
  if (withShoe) scene.add(shoe);

  const moves = [];
  function moveTo(obj, pos, quat, { dur = 0.45, arc = 0, delay = 0, scale = 1, then } = {}) {
    let a = moves.find((m) => m.obj === obj);
    // a card already gliding to this very place keeps going as it was (starting it over made it stop and go)
    if (a && !then && a.s1 === scale && a.p1.distanceToSquared(pos) < 1e-6 && Math.abs(a.q1.dot(quat)) > 0.99999) return;
    if (!a) { a = { obj }; moves.push(a); }
    Object.assign(a, { p0: obj.position.clone(), q0: obj.quaternion.clone(), p1: pos.clone(), q1: quat.clone(), s0: obj.scale.x, s1: scale, t: -delay, dur, arc, then });
  }
  const live = new Map(); // key -> { obj, card, group }
  const groups = new Map(); // id -> { label, slots }
  const pileGroup = new THREE.Group();
  scene.add(pileGroup);
  let pileN = -1;
  const anchors = { pile: { pose: 'flat', x: 0, z: 0 } }; // places that aren't seats: the deck in the middle
  const place = (id) => groups.get(id) || anchors[id];

  function slot(gr, i, n, lift) {
    const spread = gr.spread ?? (gr.pose === 'hand' ? Math.min(0.92, 4.6 / Math.max(n - 1, 1)) : 0.42);
    const off = i - (n - 1) / 2;
    if (gr.pose === 'hand') {
      const pos = new THREE.Vector3(gr.x + off * spread, 0.85 + lift, gr.z + i * 0.03 - lift * 0.5);
      return { pos, quat: Q(-0.62, 0, -off * Math.min(0.04, 0.3 / n)) };
    }
    if (gr.pose === 'seat') {
      // a hand held at another seat: backs towards me, turned to face the middle
      const a = gr.angle, t = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
      const pos = new THREE.Vector3(gr.x, 0.6 - Math.abs(off) * 0.01, gr.z).addScaledVector(t, off * Math.min(0.36, 2.6 / n));
      return { pos, quat: Q(0, a, 0, 'YXZ').multiply(Q(-0.5, 0, -off * 0.06)) };
    }
    // flat on the table, overlapping a little to the right (like a dealt blackjack hand)
    const pos = new THREE.Vector3(gr.x + off * spread, 0.012 + i * (CT + 0.004) + lift * 0.3, gr.z + i * 0.02);
    return { pos, quat: FLAT.clone().multiply(Q(0, 0, -off * 0.03)) };
  }

  // s: { groups: [{ id, pose: 'flat'|'hand'|'seat', x, z, angle, spread, label, labelColor, labelAt: [x, z],
  //                 cards: [{ key, card (null = face down), can, hi, from (group id) }] }],
  //      pile: count of a face-down stack in the middle (or null), gone: { key: group id it flies to },
  //      goneTo: where any other leaving card goes }. A group with `slots` keeps every card in a fixed place
  //      (card.slot), so one card coming or going never slides the others along.
  function set(s) {
    const seen = new Set();
    let dealt = 0;
    // cards about to leave, by the seat they leave from: a card passed from that seat to another is the same
    // card travelling, so it is reused rather than one card vanishing and another appearing
    const keep = new Set(s.groups.flatMap((g) => g.cards.map((c) => c.key)));
    const leaving = new Map();
    for (const [k, L] of live) if (!keep.has(k)) { if (!leaving.has(L.group)) leaving.set(L.group, []); leaving.get(L.group).push(k); }
    for (const gr of s.groups) {
      let G = groups.get(gr.id);
      if (!G) { G = { sprite: label('') }; scene.add(G.sprite); groups.set(gr.id, G); }
      Object.assign(G, gr);
      G.sprite.visible = !!gr.label;
      if (gr.label) {
        relabel(G.sprite, gr.label, gr.labelColor || '#ffffff');
        const ls = gr.label.length < 6 ? 0.23 : 0.21;
        G.sprite.scale.set(ls, ls * 0.1875, 1);
        const [lx, lz] = gr.labelAt || [gr.x, gr.z + (gr.pose === 'hand' ? -1.1 : gr.pose === 'seat' ? 0 : 1.05)];
        G.sprite.position.set(lx, gr.pose === 'seat' ? 1.75 : 0.05, lz);
      }
      gr.cards.forEach((c, i) => {
        seen.add(c.key);
        let L = live.get(c.key);
        // a card you can play rises a little; a "quiet" card (Jackpot) stays put and only glows, so the only
        // thing that ever moves is a card being passed
        const sl = slot(gr, c.slot ?? i, gr.slots ?? gr.cards.length, !c.quiet && (c.can || c.hi) ? (gr.pose === 'hand' ? 0.38 : 0.15) : 0);
        const reuse = !L && c.from && leaving.get(c.from)?.shift();
        if (reuse) {
          // the passed card itself flies across (and turns face up or down if it has to)
          L = live.get(reuse); live.delete(reuse);
          if (L.card !== c.card) {
            const obj = makeCard(c.card);
            obj.position.copy(L.obj.position); obj.quaternion.copy(L.obj.quaternion); obj.scale.copy(L.obj.scale);
            scene.remove(L.obj); scene.add(obj); L.obj = obj; L.card = c.card;
          }
          live.set(c.key, L);
          moveTo(L.obj, sl.pos, sl.quat, { dur: 0.7, arc: 0.9, scale: gr.scale || 1 });
        } else if (!L) {
          // a new card: dealt from the shoe, or passed from another seat
          const obj = makeCard(c.card);
          const from = c.from && place(c.from);
          if (from) { const f = slot(from, 0, 1, 0); obj.position.copy(f.pos); obj.quaternion.copy(f.quat); }
          else { obj.position.copy(SHOE); obj.quaternion.copy(FLAT_DOWN); }
          scene.add(obj);
          L = { obj, card: c.card };
          live.set(c.key, L);
          moveTo(obj, sl.pos, sl.quat, { dur: 0.55, arc: 0.9, scale: gr.scale || 1, delay: from ? 0.15 : dealt++ * 0.12 });
        } else if (L.card !== c.card) {
          // turned over: swap the face and spin it around as it settles
          const fresh = makeCard(c.card);
          fresh.position.copy(L.obj.position); fresh.quaternion.copy(L.obj.quaternion).multiply(Q(0, Math.PI, 0)); fresh.scale.copy(L.obj.scale);
          scene.remove(L.obj); scene.add(fresh);
          L.obj = fresh; L.card = c.card;
          moveTo(fresh, sl.pos, sl.quat, { dur: 0.6, arc: 0.7, scale: gr.scale || 1 });
        } else moveTo(L.obj, sl.pos, sl.quat, { dur: 0.35, scale: gr.scale || 1 });
        L.group = gr.id;
        L.obj.userData.key = c.key; L.obj.userData.can = !!c.can;
        L.obj.userData.glow.visible = !!(c.hi || (c.can && !c.quiet));
        L.obj.userData.glow.material = c.hi ? glowHi : glowCan;
      });
    }
    for (const [id, G] of groups) if (!s.groups.some((g) => g.id === id)) { scene.remove(G.sprite); groups.delete(id); }
    // cards that left: fly to the seat they went to, or off the table
    for (const [k, L] of live) {
      if (seen.has(k)) continue;
      live.delete(k);
      const to = place(s.gone?.[k] ?? s.goneTo);
      const target = to ? slot(to, 0, 1, 0) : { pos: new THREE.Vector3(-4.4, 0.6, -2.4), quat: FLAT_DOWN };
      moveTo(L.obj, target.pos, target.quat, { dur: 0.5, arc: 0.8, then: () => scene.remove(L.obj) });
    }
    // a face-down stack in the middle
    const n = s.pile == null ? 0 : Math.min(s.pile, 12);
    if (n !== pileN) {
      pileN = n;
      pileGroup.clear();
      for (let i = 0; i < n; i++) {
        const c = makeCard(null);
        c.position.set((i % 3) * 0.01, 0.012 + i * (CT + 0.004), -(i % 2) * 0.01);
        c.quaternion.copy(FLAT_DOWN).multiply(Q(0, 0, (i % 5) * 0.012));
        pileGroup.add(c);
      }
    }
    if (s.pileAt) { pileGroup.position.set(s.pileAt[0], 0, s.pileAt[1]); Object.assign(anchors.pile, { x: s.pileAt[0], z: s.pileAt[1] }); }
  }

  // a face-down card travelling from one place to another (someone passing a card you can't see)
  function fly(fromId, toId, { delay = 0, dur = 0.7 } = {}) {
    const a = place(fromId), b = place(toId);
    if (!a || !b) return;
    const obj = makeCard(null), A = slot(a, 0, 1, 0), B = slot(b, 0, 1, 0);
    obj.position.copy(A.pos); obj.quaternion.copy(a.pose === 'flat' ? FLAT_DOWN : A.quat);
    obj.visible = false;
    scene.add(obj);
    moves.push({ obj, p0: A.pos.clone(), q0: obj.quaternion.clone(), p1: B.pos.clone(), q1: b.pose === 'flat' ? FLAT_DOWN.clone() : B.quat.clone(), t: -delay, dur, arc: 0.9,
      start: () => { obj.visible = true; }, then: () => scene.remove(obj) });
  }

  // camera: the whole table in view, tilted towards me
  function fitCamera() {
    const aspect = camera.aspect || 1;
    // the taller the screen, the more the table turns into an upright oval, so it always fills the view
    const k = Math.max(0, Math.min(1, (1.35 - aspect) / 0.6)), sx = 1 - 0.36 * k, sz = 0.82 + 0.04 * k;
    table.scale.set(sx, 1, sz); rail.scale.set(sx, sz, 1);
    // far enough back that the whole table width fits, even on a narrow phone
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * aspect);
    const low = innerWidth < 1024 && aspect > 0.9; // a small, wide window on a phone: come closer, the far rim may leave the picture
    const d = Math.max((6.6 * sx) / Math.tan(hf) * (low ? 0.7 : 1), (low ? 4.15 : 5.0) / Math.tan(vf)), tilt = 1.0;
    camera.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d + 0.4);
    camera.lookAt(0, 0, low ? 0.75 : 0.35);
  }
  st.onFit = fitCamera;
  fitCamera();

  st.frame((dt, now) => {
    for (let i = moves.length - 1; i >= 0; i--) {
      const a = moves[i];
      a.t += dt;
      if (a.t < 0) continue;
      if (a.start) { a.start(); a.start = null; }
      const k = Math.min(1, a.t / a.dur), e = ease(k);
      a.obj.position.lerpVectors(a.p0, a.p1, e);
      a.obj.position.y += Math.sin(Math.PI * k) * a.arc;
      a.obj.quaternion.slerpQuaternions(a.q0, a.q1, e);
      if (a.s1 != null) a.obj.scale.setScalar(a.s0 + (a.s1 - a.s0) * e);
      if (k >= 1) { moves.splice(i, 1); a.then?.(); }
    }
    glowCan.opacity = 0.75 + Math.sin(now * 5) * 0.25;
    glowHi.opacity = 0.8 + Math.sin(now * 3) * 0.2;
  });

  st.onTap((e) => {
    const objs = [...live.values()].map((L) => L.obj);
    const hit = st.pick(e, objs);
    let o = hit?.object;
    while (o && o.userData.key == null) o = o.parent;
    if (o?.userData.can) onTap?.(o.userData.key, live.get(o.userData.key)?.card);
  });
  function reset() {
    for (const L of live.values()) scene.remove(L.obj);
    for (const G of groups.values()) scene.remove(G.sprite);
    live.clear(); groups.clear(); moves.length = 0;
  }
  return { set, reset, fly, shoe, moving: () => moves.filter((m) => m.t >= 0 && m.p0.distanceTo(m.p1) > 0.05).length };
}
