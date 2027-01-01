// 3D Whot table: real cards with thickness on a green felt table with a wooden rim (like the classic game). Your hand fans out towards you, the other
// players' hands stand at their seats, the market is a stack, and played cards fly and flip onto the pile.
// The Whot screen keeps all the rules: it tells this view what to show (set) and hears back taps.
import { THREE, createStage, canvasTexture, glowTexture, ease, woodTexture, feltTexture, roomLights } from '/versusx/three-kit.js';

const DECK = [...['circle', 'triangle'].flatMap((s) => [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14].map((n) => `${s}:${n}`)), ...['cross', 'square'].flatMap((s) => [1, 2, 3, 5, 7, 10, 11, 13, 14].map((n) => `${s}:${n}`)), ...[1, 2, 3, 4, 5, 7, 8].map((n) => `star:${n}`), 'whot:20'];
const CW = 1, CH = 1.42, CT = 0.022; // card width, height, thickness
const INK = '#8c1b2f'; // the classic deep red of Whot cards
const SHAPES = {
  circle: (x) => { x.beginPath(); x.arc(50, 50, 32, 0, Math.PI * 2); x.fill(); },
  triangle: (x) => poly(x, [[50, 14], [88, 82], [12, 82]]),
  cross: (x) => poly(x, [[39, 12], [61, 12], [61, 39], [88, 39], [88, 61], [61, 61], [61, 88], [39, 88], [39, 61], [12, 61], [12, 39], [39, 39]]),
  square: (x) => x.fillRect(18, 18, 64, 64),
  star: (x) => poly(x, [[50, 8], [61, 38], [93, 38], [67, 57], [77, 88], [50, 69], [23, 88], [33, 57], [7, 38], [39, 38]]),
};
function poly(x, pts) { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); }

function roundRect(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

// card faces, drawn once each
const faces = new Map();
function faceTexture(card) {
  if (faces.has(card)) return faces.get(card);
  const [shape, n] = card.split(':');
  const t = canvasTexture(384, 546, (x, w, h) => {
    x.scale(1.5, 1.5); w /= 1.5; h /= 1.5;
    x.fillStyle = '#fffdf7'; x.fillRect(0, 0, w, h);
    x.fillStyle = INK; x.font = '900 56px Inter, system-ui, sans-serif'; x.textBaseline = 'top';
    x.fillText(n, 22, 20);
    x.save(); x.translate(w - 22, h - 20); x.rotate(Math.PI); x.fillText(n, 0, 0); x.restore();
    x.save(); x.translate(w / 2 - 80, h / 2 - 80); x.scale(1.6, 1.6);
    if (shape === 'whot') {
      x.font = 'italic 900 30px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Whot', 50, 50);
    } else SHAPES[shape]?.(x);
    x.restore();
  });
  faces.set(card, t);
  return t;
}
let backTex = null;
const backTexture = () => (backTex ||= canvasTexture(512, 728, (x, w, h) => {
  x.scale(2, 2); w /= 2; h /= 2;
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#8c1b2f'; x.fillRect(10, 10, w - 20, h - 20);
  for (let i = -h; i < w; i += 14) { x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = 3; x.beginPath(); x.moveTo(i, 10); x.lineTo(i + h, h); x.stroke(); }
  x.strokeStyle = 'rgba(255,240,220,.7)'; x.lineWidth = 3; x.strokeRect(18, 18, w - 36, h - 36);
  x.save(); x.translate(w / 2, h / 2); x.rotate(-0.35);
  x.fillStyle = '#fffaf0'; x.font = 'italic 900 50px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Whot', 0, 0);
  x.restore();
}));

let G = null;
function shared() {
  if (G) return G;
  const shape = roundRect(CW, CH, 0.08);
  const body = new THREE.ExtrudeGeometry(shape, { depth: CT, bevelEnabled: false, curveSegments: 6 });
  body.translate(0, 0, -CT / 2);
  const face = new THREE.ShapeGeometry(shape, 6);
  // map the face texture onto the rounded card shape
  const uv = face.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / CW + 0.5, uv.getY(i) / CH + 0.5);
  const glow = new THREE.ShapeGeometry(roundRect(CW + 0.3, CH + 0.3, 0.2), 6);
  const guv = glow.attributes.uv;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) / (CW + 0.3) + 0.5, guv.getY(i) / (CH + 0.3) + 0.5);
  G = {
    body, face, glow,
    edge: new THREE.MeshStandardMaterial({ color: '#f3ecdc', roughness: 0.6 }),
    back: new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.5 }),
    // a soft warm halo under cards you can play
    glowMat: new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }),
  };
  G.glowMat.color.set('#fff3c4');
  return G;
}

// a card: a thin rounded slab with its face on +z and the back on -z (card = null shows the back on both sides)
function makeCard(card) {
  const S = shared();
  const g = new THREE.Group();
  const body = new THREE.Mesh(S.body, S.edge);
  body.castShadow = true; body.receiveShadow = true;
  const front = new THREE.Mesh(S.face, card ? new THREE.MeshStandardMaterial({ map: faceTexture(card), roughness: 0.55, envMapIntensity: 0.4 }) : S.back);
  front.position.z = CT / 2 + 0.001;
  const back = new THREE.Mesh(S.face, S.back);
  back.position.z = -CT / 2 - 0.001; back.rotation.y = Math.PI;
  const glow = new THREE.Mesh(S.glow, S.glowMat);
  glow.position.z = -CT / 2 - 0.004; glow.visible = false;
  g.add(body, front, back, glow);
  g.userData = { card, glow, front };
  return g;
}

const Q = (x, y, z, order = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));

function label(text, color = '#ffffff') {
  const tex = canvasTexture(1024, 192, (x, w, h) => {
    x.scale(2, 2); w /= 2; h /= 2;
    x.fillStyle = 'rgba(15,20,24,.78)'; x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(4, 8, w - 8, h - 16, 36); x.fill(); x.stroke();
    x.fillStyle = color; x.font = '800 40px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text.length > 26 ? text.slice(0, 25) + '…' : text, w / 2, h / 2 + 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false }));
  s.scale.set(0.24, 0.045, 1);
  s.renderOrder = 10;
  s.userData.text = text + color;
  return s;
}
// new words on a label: only when they changed, and the old picture is thrown away (it used to pile up in memory every turn)
function relabel(s, text, color = '#ffffff') {
  if (s.userData.text === text + color) return;
  s.userData.text = text + color;
  const fresh = label(text, color);
  s.material.map.dispose(); s.material.map = fresh.material.map; s.material.needsUpdate = true;
  fresh.material.dispose();
}

export async function createWhot3d(host, { onPlay, onMarket, onBlocked } = {}) {
  const st = await createStage(host, { fov: 40 });
  if (!st) return null;
  const { scene, camera } = st;
  scene.background = new THREE.Color('#1a1714');
  roomLights(scene, { key: [-3, 10, 5], size: 7.5 });
  // the table: green felt with a soft diamond pattern (like the classic Whot table) and a wooden rim
  const felt = feltTexture('#2a8a46', '#196332', 1024, (x, w, h) => {
    x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 2;
    for (let i = -h; i < w + h; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
  });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture('mid'), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.4, 72), [
    wood,
    new THREE.MeshStandardMaterial({ map: felt, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: '#2a1a10' }),
  ]);
  table.scale.set(1, 1, 0.82);
  table.position.y = -0.2;
  table.receiveShadow = true;
  scene.add(table);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.26, 16, 120), wood);
  rail.rotation.x = Math.PI / 2; rail.scale.set(1, 0.82, 1); rail.position.y = 0.02; rail.castShadow = true;
  scene.add(rail);

  // positions
  const MARKET = new THREE.Vector3(-1.35, 0, 0.1), PILE = new THREE.Vector3(1.2, 0, 0.1);
  const FLAT_UP = Q(-Math.PI / 2, 0, 0, 'XYZ'), FLAT_DOWN = Q(Math.PI / 2, 0, Math.PI, 'XYZ'); // face down, logo the right way up
  // market stack
  const market = new THREE.Group();
  scene.add(market);
  const marketLabel = label('Market');
  marketLabel.position.set(MARKET.x, 0.05, MARKET.z + 1.2);
  scene.add(marketLabel);
  let marketCount = -1;
  const marketGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.3), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }));
  marketGlow.material.color.set('#fff3c4');
  marketGlow.rotation.x = -Math.PI / 2; marketGlow.position.set(MARKET.x, 0.005, MARKET.z); marketGlow.visible = false;
  scene.add(marketGlow);
  function buildMarket(n) {
    const layers = Math.min(n, 10);
    if (layers === market.children.length) return;
    market.clear();
    for (let i = 0; i < layers; i++) {
      const c = makeCard(null);
      c.position.set(MARKET.x + (i % 3) * 0.01, 0.012 + i * (CT + 0.004), MARKET.z - (i % 2) * 0.01);
      c.quaternion.copy(FLAT_DOWN).multiply(Q(0, 0, (i % 5) * 0.012));
      c.userData.market = true;
      market.add(c);
    }
  }
  // the pile of played cards
  const pile = [];
  const requestLabel = label('');
  requestLabel.position.set(PILE.x, 0.05, PILE.z - 1.25);
  requestLabel.visible = false;
  scene.add(requestLabel);

  const cards = []; // every moving card: { obj, from, to, t, dur, arc }
  function moveTo(obj, pos, quat, { dur = 0.45, arc = 0, delay = 0 } = {}) {
    let a = cards.find((x) => x.obj === obj);
    const same = (p, q) => p.distanceToSquared(pos) < 1e-6 && Math.abs(q.dot(quat)) > 0.99999;
    // The table is laid out again after every bit of news. A card already on its way to this very place keeps
    // flying as it was (starting it over made it stop and go), and a card already lying there is left alone.
    if (a ? same(a.p1, a.q1) : same(obj.position, obj.quaternion)) return;
    const moving = !!a && a.t > 0;
    if (!a) { a = { obj }; cards.push(a); }
    // sent somewhere else in mid-air: it glides on from where it is and settles, with no second wind-up
    Object.assign(a, { p0: obj.position.clone(), q0: obj.quaternion.clone(), p1: pos.clone(), q1: quat.clone(), t: moving ? 0 : -delay, dur, arc: moving ? 0 : arc, soft: moving });
  }

  // seats: me at the bottom, others around the table
  const seatAngles = (n) => (n === 1 ? [Math.PI] : n === 2 ? [Math.PI + 1.15, Math.PI - 1.15] : [Math.PI * 1.5, Math.PI, Math.PI / 2]); // left to right, like the name bar
  // on a narrow phone the side players sit further round the back, where the screen can show them
  let tall = false, many = 1;
  const seats = new Map(); // side -> { angle, backs: [], label }
  let hand = []; // { card, obj }
  let lastTop = null, lastPile = 0, early = null;

  // how far apart the cards in my hand sit: as wide as the screen allows, never off its edges
  const HAND_AT = new THREE.Vector3(0, 0.85, 3.55);
  function handSpread(n) {
    if (n < 2) return 0;
    const dist = camera.position.distanceTo(HAND_AT);
    const visible = 2 * dist * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    return Math.min(0.8, (visible * 0.9 - CW * 1.1) / (n - 1));
  }
  function handSlot(i, n, playable) {
    const spread = handSpread(n);
    const off = i - (n - 1) / 2;
    const roll = -off * Math.min(0.05, 0.4 / n);
    // left to right, each card just in front of the one before (a real fan); playable ones rise up behind
    // their neighbours, so they stand out without covering any other card
    const lift = playable ? 0.42 : 0;
    const pos = new THREE.Vector3(off * spread, 0.85 + lift - Math.abs(off) * 0.01, 3.55 + i * 0.03 - lift * 0.55);
    return { pos, quat: Q(0, 0, 0, 'XYZ').multiply(Q(-0.62, 0, 0, 'XYZ')).multiply(Q(0, 0, roll, 'XYZ')) };
  }
  function seatSlot(angle, i, n) {
    const squeeze = tall && many > 1, side = Math.abs(Math.sin(angle)) > 0.01 ? Math.sign(Math.sin(angle)) : 0;
    const R = 3.55, spread = squeeze ? Math.min(0.2, 1 / Math.max(n, 1)) : Math.min(0.38, 3.2 / Math.max(n, 1)), off = i - (n - 1) / 2;
    const center = squeeze ? new THREE.Vector3(side * (many === 2 ? 1.45 : 2), 0.6, side ? (many === 2 ? -3.3 : -2.5) : -3.75) : new THREE.Vector3(Math.sin(angle) * R, 0.6, Math.cos(angle) * R);
    if (squeeze) angle = Math.PI - side * 0.45;
    const tangent = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const pos = center.clone().addScaledVector(tangent, off * spread);
    pos.y -= Math.abs(off) * 0.01;
    const quat = Q(0, angle, 0).multiply(Q(-0.5, 0, 0, 'XYZ')).multiply(Q(0, 0, -off * 0.06, 'XYZ'));
    return { pos, quat, center };
  }

  function addToPile(obj, fromMine) {
    const k = pile.length;
    const rot = (Math.random() - 0.5) * 0.5;
    const pos = new THREE.Vector3(PILE.x + (Math.random() - 0.5) * 0.12, 0.014 + k * (CT + 0.003), PILE.z + (Math.random() - 0.5) * 0.12);
    moveTo(obj, pos, FLAT_UP.clone().multiply(Q(0, 0, rot, 'XYZ')), { dur: 0.55, arc: fromMine ? 1.4 : 1.8 });
    obj.userData.glow.visible = false;
    pile.push(obj);
    // keep the pile small: old cards sink away
    if (pile.length > 9) scene.remove(pile.shift());
    pile.forEach((p, i) => { if (!cards.find((a) => a.obj === p)) p.position.y = 0.014 + i * (CT + 0.003); });
  }

  // show the table. s: { hand, playable, myGo, opps: [{ side, name, count, turn }], top, market, request, last: { side, card } }
  function set(s) {
    if (early && s.waiting) return; // my card is on its way and the server hasn't answered yet
    st.dirty = 3;
    // the card I put down before the server answered: if it was refused (or the line dropped) it comes back to my hand
    if (early && s.pile !== lastPile) {
      if (s.pile < lastPile && s.hand.filter((c) => c === early.card).length > hand.filter((h) => h.card === early.card).length) {
        const k = pile.indexOf(early.obj); if (k >= 0) pile.splice(k, 1);
        hand.splice(Math.min(early.i, hand.length), 0, early); lastPile = s.pile; lastTop = s.top;
      }
      early = null;
    } else if (early) early = null;
    const newTop = s.pile > lastPile || s.top !== lastTop;
    lastPile = s.pile;
    // market
    if (s.market !== marketCount) {
      marketCount = s.market;
      buildMarket(s.market);
      relabel(marketLabel, `Market · ${s.market}`);
    }
    marketGlow.visible = !!s.myGo;
    // seats for the other players
    many = s.opps.length;
    const angles = seatAngles(many);
    s.opps.forEach((o, idx) => {
      let seat = seats.get(o.side);
      if (!seat) { seat = { backs: [], label: label('') }; scene.add(seat.label); seats.set(o.side, seat); }
      seat.angle = angles[idx];
      const txt = `${o.name} · ${o.count} card${o.count === 1 ? '' : 's'}${o.count === 1 ? ' · last!' : ''}`;
      relabel(seat.label, txt, o.turn ? '#ffd23f' : '#ffffff');
      const shown = Math.min(o.count, 12);
      // a card they just played comes from their hand
      while (seat.backs.length > shown) {
        const b = seat.backs.pop();
        if (newTop && s.last?.side === o.side && !seat.played) { seat.played = b; } else scene.remove(b);
      }
      const had = seat.backs.length;
      while (seat.backs.length < shown) {
        const b = makeCard(null);
        b.position.copy(MARKET).setY(0.3); b.quaternion.copy(FLAT_DOWN);
        scene.add(b);
        seat.backs.push(b);
      }
      if (seat.laid !== `${shown}/${had}` || seat.at !== seat.angle) seat.backs.forEach((b, i) => { const sl = seatSlot(seat.angle, i, seat.backs.length), fresh = i >= had; moveTo(b, sl.pos, sl.quat, { dur: fresh ? 0.55 : 0.3, arc: fresh ? 0.6 : 0, delay: fresh ? (i - had) * 0.12 : 0 }); });
      seat.laid = `${shown}/${shown}`; seat.at = seat.angle;
      const c = seatSlot(seat.angle, 0, 1).center;
      seat.label.position.set(c.x, 2.0, c.z);
      seat.label.visible = !tall; // the bar above the table already says it
    });
    // the pile: a new top card flies in (from my hand, from their hand, or fresh at the start)
    if (newTop) {
      let obj = null;
      const mine = s.last?.side === s.you;
      if (lastTop != null && mine) {
        // the card I played is the one I now hold one fewer of
        const had = hand.filter((h) => h.card === s.top).length, has = s.hand.filter((c) => c === s.top).length;
        const i = had > has ? hand.findLastIndex((h) => h.card === s.top) : -1;
        if (i >= 0) { obj = hand[i].obj; hand.splice(i, 1); }
      }
      if (!obj) {
        obj = makeCard(s.top);
        const seat = seats.get(s.last?.side);
        if (lastTop != null && seat) {
          // their card: starts where their hand is, face down, then flips as it flies
          const from = seat.played || seat.backs[0];
          const sl = from ? { pos: from.position, quat: from.quaternion } : seatSlot(seat.angle, 0, 1);
          obj.position.copy(sl.pos); obj.quaternion.copy(sl.quat).multiply(Q(0, Math.PI, 0, 'XYZ'));
          if (seat.played) { scene.remove(seat.played); seat.played = null; }
        } else { obj.position.set(PILE.x, 2, PILE.z); obj.quaternion.copy(FLAT_UP); }
        scene.add(obj);
      }
      addToPile(obj, mine);
      lastTop = s.top;
    }
    for (const seat of seats.values()) if (seat.played) { scene.remove(seat.played); seat.played = null; }
    // my hand: keep the cards I still hold, new ones fly in from the market
    const keep = [], pool = [...hand];
    for (const c of s.hand) {
      const i = pool.findIndex((h) => h.card === c);
      if (i >= 0) keep.push(pool.splice(i, 1)[0]);
      else {
        const obj = makeCard(c);
        obj.position.copy(MARKET).setY(0.3); obj.quaternion.copy(FLAT_DOWN);
        scene.add(obj);
        keep.push({ card: c, obj, fresh: true });
      }
    }
    for (const h of pool) scene.remove(h.obj); // gone some other way
    hand = keep;
    const playable = new Set(s.myGo ? s.playable : []);
    const drawn = hand.filter((h) => h.fresh).length;
    let nth = 0;
    hand.forEach((h, i) => {
      const can = playable.has(h.card);
      const sl = handSlot(i, hand.length, can);
      moveTo(h.obj, sl.pos, sl.quat, { dur: h.fresh ? 0.55 : 0.25, arc: h.fresh ? 1.2 : 0, delay: h.fresh ? nth++ * Math.min(0.14, 0.7 / drawn) : 0 });
      h.fresh = false;
      h.obj.userData.glow.visible = can;
      h.obj.userData.can = can;
      h.obj.userData.front.material.color?.set(s.myGo && !can ? '#a7a2ac' : '#ffffff');
    });
    // the shape asked for after a Whot 20
    requestLabel.visible = !!s.request;
    if (s.request) {
      relabel(requestLabel, `Wants: ${s.request[0].toUpperCase()}${s.request.slice(1)}`, '#ffd23f');
    }
  }

  // my card leaves my hand the moment I play it; the server's answer only confirms it
  function play(card) {
    const i = hand.findLastIndex((h) => h.card === card);
    if (i < 0) return;
    early = { ...hand[i], i }; hand.splice(i, 1);
    addToPile(early.obj, true); lastTop = card; lastPile++;
    for (const h of hand) { h.obj.userData.glow.visible = false; h.obj.userData.can = false; }
    marketGlow.visible = false; st.dirty = 3;
  }

  function fitCamera() {
    const aspect = camera.aspect || 1;
    camera.fov = 50;
    camera.updateProjectionMatrix();
    // far enough back that the whole hand fits across, whatever the screen shape; a tall phone looks more from above
    tall = aspect < 0.8;
    for (const seat of seats.values()) seat.at = null; // the seats are laid out again for the new shape
    const d = tall ? Math.max(7.9, 5.05 / Math.max(aspect, 0.5)) : Math.max(8.4, 6.9 / Math.max(aspect, 0.55));
    camera.position.set(0, d * (tall ? 0.92 : 0.8), d * (tall ? 0.6 : 0.74) + (tall ? 0.6 : 0));
    camera.lookAt(0, 0, tall ? 0.75 : 1.25);
  }
  st.onFit = fitCamera;
  fitCamera();

  st.frame((dt) => {
    for (let i = cards.length - 1; i >= 0; i--) {
      const a = cards[i];
      a.t += dt;
      if (a.t < 0) continue;
      const k = Math.min(1, a.t / a.dur), e = a.soft ? 1 - (1 - k) ** 3 : ease(k);
      a.obj.position.lerpVectors(a.p0, a.p1, e);
      a.obj.position.y += Math.sin(Math.PI * k) * a.arc;
      a.obj.quaternion.slerpQuaternions(a.q0, a.q1, e);
      if (k >= 1) cards.splice(i, 1);
    }
    return cards.length > 0; // nobody moving: the picture stays and the phone rests
  });

  st.onTap((e) => {
    const hit = st.pick(e, [...hand.map((h) => h.obj), market]);
    if (!hit) return;
    let o = hit.object;
    while (o && !o.userData.card && !o.userData.market) o = o.parent;
    if (!o) return;
    if (o.userData.market) onMarket?.();
    else if (o.userData.can) onPlay?.(o.userData.card);
    else onBlocked?.(o.userData.card);
  });
  // a new game: clear the table
  function reset() {
    for (const h of hand) scene.remove(h.obj);
    for (const p of pile) scene.remove(p);
    for (const seat of seats.values()) { seat.backs.forEach((b) => scene.remove(b)); scene.remove(seat.label); }
    hand = []; pile.length = 0; seats.clear(); cards.length = 0; lastTop = null; marketCount = -1; lastPile = 0; early = null; st.dirty = 3;
  }
  // draw the card faces ahead of time, a few at a time, so a new card never makes the game stutter
  const todo = [...new Set(DECK)];
  const ahead = () => { const c = todo.pop(); if (!c) return; faceTexture(c); setTimeout(ahead, 30); };
  setTimeout(ahead, 600);
  return { set, reset, play, stage: st, hand: () => hand.map((h) => { const v = h.obj.position.clone().project(camera), b = st.el.getBoundingClientRect(); return { card: h.card, can: !!h.obj.userData.can, x: b.left + (v.x * 0.5 + 0.5) * b.width, y: b.top + (0.5 - v.y * 0.5) * b.height }; }) };
}
