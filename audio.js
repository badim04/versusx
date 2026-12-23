// VersusX sound: background music and game sounds made live in the browser (no audio files, nothing to
// license), plus spoken call-outs with the browser's own voice. Each part can be switched off.
const KEY = 'vx.sound';
export const prefs = (() => {
  try { return { music: true, sfx: true, voice: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { music: true, sfx: true, voice: true }; }
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} };

let ac = null, out, musicBus, sfxBus, verb, noiseBuf;
let mood = null, seq = null;

// Sound can only start after a tap: call this from any tap (it is cheap after the first time).
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createDynamicsCompressor();
      out.threshold.value = -14; out.ratio.value = 4;
      out.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = prefs.music ? 1 : 0; musicBus.connect(out);
      sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx ? 1 : 0; sfxBus.connect(out);
      // a soft room echo for music and big moments
      verb = ac.createConvolver();
      const len = ac.sampleRate * 2.2, imp = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      verb.buffer = imp;
      const wet = ac.createGain(); wet.gain.value = 0.25;
      verb.connect(wet).connect(out);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    if (mood && !seq && prefs.music) startMusic();
  } catch {}
}

export function toggle(what) {
  prefs[what] = !prefs[what];
  save();
  if (!ac) return prefs[what];
  // music off = the music stops completely (its echo too), not just turned down
  if (what === 'music') { musicBus.gain.setTargetAtTime(prefs.music ? 1 : 0, ac.currentTime, 0.2); if (prefs.music) { if (mood && !seq) startMusic(); } else stopMusic(); }
  if (what === 'sfx') sfxBus.gain.value = prefs.sfx ? 1 : 0;
  if (what === 'voice' && !prefs.voice) speechSynthesis?.cancel();
  return prefs[what];
}

// ---------- building blocks ----------
const now = () => ac.currentTime;
function env(g, at, peak, a, d) {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
}
function tone(bus, { f, type = 'sine', at = now(), peak = 0.2, a = 0.005, d = 0.2, slide = null, wet = false, detune = 0 }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + a + d);
  env(g, at, peak, a, d);
  o.connect(g).connect(bus);
  if (wet) g.connect(verb);
  o.start(at); o.stop(at + a + d + 0.05);
}
function noise(bus, { at = now(), peak = 0.2, a = 0.002, d = 0.08, type = 'bandpass', f = 2000, q = 1, sweep = null, wet = false }) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf;
  fl.type = type; fl.frequency.setValueAtTime(f, at); fl.Q.value = q;
  if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, at + a + d);
  env(g, at, peak, a, d);
  s.connect(fl).connect(g).connect(bus);
  if (wet) g.connect(verb);
  s.start(at, Math.random() * 0.5); s.stop(at + a + d + 0.05);
}

// ---------- game sounds ----------
// k: how strong, or how far up the scale (each step of a streak rings a note higher)
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const up = (base, k = 0) => base * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.round(k)))] / 12);
export function sfx(kind, k) {
  if (!ac || !prefs.sfx) return;
  const t = now(), B = sfxBus;
  switch (kind) {
    case 'move': // a piece set down: a soft knock
      tone(B, { f: 180, type: 'sine', peak: 0.35, d: 0.12, slide: 90 });
      noise(B, { peak: 0.12, d: 0.03, f: 3200, q: 2 });
      break;
    case 'clack': // two pool balls meet
      tone(B, { f: 2100, type: 'triangle', peak: 0.28, d: 0.05, slide: 1500 });
      noise(B, { peak: 0.16, d: 0.02, f: 4200, q: 3 });
      break;
    case 'break': // the pack bursts open: a hard crack, then a scatter of smaller ones
      noise(B, { peak: 0.6, d: 0.07, type: 'highpass', f: 1500 });
      tone(B, { f: 160, peak: 0.5, d: 0.16, slide: 70 });
      for (let i = 0; i < 9; i++) tone(B, { f: 1700 + Math.random() * 900, type: 'triangle', peak: 0.26 * (1 - i / 11), d: 0.045, slide: 1300, at: t + 0.015 + i * 0.028 + Math.random() * 0.03 });
      break;
    case 'pot': // drops into the pocket and rolls away
      tone(B, { f: 260, type: 'sine', peak: 0.4, d: 0.14, slide: 95 });
      noise(B, { peak: 0.14, d: 0.35, f: 420, q: 1, at: t + 0.09 });
      break;
    case 'capture':
      noise(B, { peak: 0.25, d: 0.25, f: 600, sweep: 3000, q: 0.8 });
      tone(B, { f: 120, peak: 0.45, d: 0.25, slide: 50, at: t + 0.08 });
      break;
    case 'card': // a card slapped down
      noise(B, { peak: 0.35, d: 0.06, type: 'highpass', f: 1800 });
      tone(B, { f: 220, peak: 0.15, d: 0.05, slide: 120 });
      break;
    case 'deal':
      for (let i = 0; i < 4; i++) noise(B, { at: t + i * 0.07, peak: 0.2, d: 0.04, type: 'highpass', f: 2500 });
      break;
    case 'turn': // your turn
      tone(B, { f: 880, type: 'triangle', peak: 0.12, d: 0.18, wet: true });
      tone(B, { f: 1320, type: 'triangle', peak: 0.1, d: 0.25, at: t + 0.09, wet: true });
      break;
    case 'tick':
      tone(B, { f: 1400, type: 'square', peak: 0.05, d: 0.03 });
      break;
    case 'pick': // lifted off the table
      tone(B, { f: 420, peak: 0.13, d: 0.07, slide: 640 });
      break;
    case 'place': // a block or a ship set down: solid, a touch of wood
      tone(B, { f: 210, peak: 0.36, d: 0.1, slide: 110 });
      tone(B, { f: 640, type: 'triangle', peak: 0.09, d: 0.05 });
      noise(B, { peak: 0.1, d: 0.025, f: 2600, q: 1.5 });
      break;
    case 'nope':
      tone(B, { f: 190, type: 'triangle', peak: 0.16, d: 0.09, slide: 150 }); tone(B, { f: 170, type: 'triangle', peak: 0.14, d: 0.1, slide: 130, at: t + 0.09 });
      break;
    case 'clear': // a line bursts: a little run of bells, higher with every step of the streak
      noise(B, { peak: 0.14, d: 0.3, f: 1800, sweep: 7000, q: 0.8 });
      [0, 1, 2, 3].forEach((i) => tone(B, { f: up(523, (k || 0) + i), type: 'triangle', peak: 0.17, d: i === 3 ? 0.42 : 0.14, at: t + i * 0.055, wet: true }));
      tone(B, { f: 130, peak: 0.3, d: 0.18, slide: 65 });
      break;
    case 'pop':
      tone(B, { f: up(440, k), peak: 0.24, a: 0.002, d: 0.07, slide: up(440, k) * 1.9 });
      noise(B, { peak: 0.05, d: 0.02, type: 'highpass', f: 5000 });
      break;
    case 'plop':
      tone(B, { f: 620 + Math.random() * 160, peak: 0.16, d: 0.1, slide: 240 });
      break;
    case 'land':
      tone(B, { f: 300, peak: 0.16, d: 0.06, slide: 200 });
      break;
    case 'launch':
      noise(B, { peak: 0.13, d: 0.13, f: 900, sweep: 2600, q: 0.9 });
      tone(B, { f: 240, peak: 0.14, d: 0.1, slide: 480 });
      break;
    case 'ready':
      tone(B, { f: 330, type: 'triangle', peak: 0.13, d: 0.12 }); tone(B, { f: 440, type: 'triangle', peak: 0.13, d: 0.2, at: t + 0.32 });
      break;
    case 'bump': { // two padded bodies meet: k = how hard
      const p = Math.min(1, k ?? 0.5);
      tone(B, { f: 150 + 60 * p, peak: 0.16 + 0.4 * p, d: 0.1 + 0.08 * p, slide: 60 });
      noise(B, { peak: 0.05 + 0.2 * p, d: 0.05, f: 900, q: 0.8 });
      if (p > 0.5) tone(B, { f: 760, type: 'triangle', peak: 0.07 * p, d: 0.09, slide: 420 });
      break;
    }
    case 'crack': // ice or a full board gives way
      for (let i = 0; i < 7; i++) noise(B, { at: t + i * 0.045 * (0.6 + Math.random()), peak: 0.3 * (1 - i / 9), d: 0.05, type: 'highpass', f: 1400 + Math.random() * 2400 });
      tone(B, { f: 95, peak: 0.45, d: 0.45, slide: 38 });
      break;
    case 'splash':
      noise(B, { peak: 0.26, a: 0.01, d: 0.45, f: 1500, sweep: 380, q: 0.6, wet: true });
      noise(B, { peak: 0.1, a: 0.02, d: 0.5, type: 'highpass', f: 4200, at: t + 0.05 });
      tone(B, { f: 230, peak: 0.16, d: 0.18, slide: 70 });
      break;
    case 'shell': // fired far off, whistling in
      noise(B, { peak: 0.2, d: 0.14, type: 'lowpass', f: 500 });
      tone(B, { f: 1500, peak: 0.055, a: 0.12, d: 0.58, slide: 520 });
      break;
    case 'boom': case 'sunk': {
      const big = kind === 'sunk';
      noise(B, { peak: 0.5, d: big ? 0.9 : 0.45, type: 'lowpass', f: 1400, sweep: 90, wet: true });
      tone(B, { f: 120, peak: 0.6, d: big ? 0.7 : 0.35, slide: 32 });
      if (big) { noise(B, { peak: 0.32, d: 0.8, type: 'lowpass', f: 900, sweep: 70, at: t + 0.22, wet: true }); [330, 247, 196].forEach((f, i) => tone(B, { f, type: 'sawtooth', peak: 0.04, d: 0.35, at: t + 0.45 + i * 0.2, wet: true })); }
      break;
    }
    case 'tickSoft':
      tone(B, { f: 980, type: 'triangle', peak: 0.06, d: 0.03 });
      break;
    case 'rival': // the other player just scored big, off to the side
      tone(B, { f: 370, type: 'triangle', peak: 0.07, d: 0.12 }); tone(B, { f: 311, type: 'triangle', peak: 0.07, d: 0.2, at: t + 0.1 });
      break;
    case 'count':
      tone(B, { f: 440, type: 'triangle', peak: 0.2, d: 0.16, wet: true });
      break;
    case 'go':
      [880, 1109, 1319].forEach((f) => tone(B, { f, type: 'triangle', peak: 0.13, d: 0.5, wet: true }));
      break;
    case 'alert':
      tone(B, { f: 660, type: 'triangle', peak: 0.18, d: 0.15 });
      tone(B, { f: 990, type: 'triangle', peak: 0.18, d: 0.25, at: t + 0.12 });
      break;
    case 'power': // pick-up, boost
      tone(B, { f: 300, type: 'sawtooth', peak: 0.12, d: 0.35, slide: 1400, wet: true });
      break;
    case 'bad':
      tone(B, { f: 240, type: 'sawtooth', peak: 0.12, d: 0.35, slide: 90 });
      break;
    case 'callout': // a big moment: whoosh and a bright stab
      noise(B, { peak: 0.22, d: 0.35, f: 400, sweep: 5000, q: 0.7 });
      [523, 659, 784].forEach((f) => tone(B, { f, type: 'sawtooth', peak: 0.06, a: 0.01, d: 0.4, at: t + 0.12, wet: true, detune: 6 }));
      break;
    case 'end':
      [784, 988, 1175].forEach((f, i) => tone(B, { f, type: 'triangle', peak: 0.14, d: 0.4, at: t + i * 0.12, wet: true }));
      break;
    case 'win':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(B, { f, type: 'triangle', peak: 0.16, d: i === 4 ? 0.9 : 0.25, at: t + i * 0.1, wet: true }));
      [262, 392].forEach((f) => tone(B, { f, type: 'sawtooth', peak: 0.05, a: 0.05, d: 1.2, at: t + 0.4, wet: true }));
      break;
    case 'lose':
      [392, 349, 311, 262].forEach((f, i) => tone(B, { f, type: 'triangle', peak: 0.13, d: i === 3 ? 0.7 : 0.22, at: t + i * 0.18, wet: true }));
      break;
    default:
      tone(B, { f: 420, type: 'triangle', peak: 0.1, d: 0.08 });
  }
}

// ---------- spoken call-outs ----------
// 1) A recorded human voice, if we have a clip for the line (web/voice/clips.json lists them: { "Check!": "check.mp3" }).
// 2) Otherwise the most human-sounding voice this device has: the "Natural"/"Neural" voices (Microsoft Edge,
//    Windows 11), Google's voices (Chrome, Android), Apple's "Enhanced"/"Premium" voices; robotic ones last.
let clips = null;
fetch('/versusx/voice/clips.json').then((r) => (r.ok ? r.json() : {})).then((j) => { clips = j; }).catch(() => { clips = {}; });
const clean = (t) => String(t).replace(/[^\p{L}\p{N}!?'., -]/gu, '').trim();
let voiceName = null;
function bestVoice(v) {
  const en = v.filter((x) => /^en/i.test(x.lang));
  const score = (x) => (/natural|neural/i.test(x.name) ? 50 : 0) + (/online/i.test(x.name) ? 10 : 0) + (/google/i.test(x.name) ? 30 : 0)
    + (/enhanced|premium/i.test(x.name) ? 35 : 0) + (/aria|jenny|sonia|libby|ava|samantha|serena|female/i.test(x.name) ? 8 : 0)
    + (/en[-_](NG|GB|US)/i.test(x.lang) ? 5 : 0) - (/espeak|robot|compact|fred|zarvox/i.test(x.name) ? 60 : 0);
  return en.sort((a, b) => score(b) - score(a))[0] || v[0] || null;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voiceName = null; };
export function say(text) {
  if (!prefs.voice) return;
  const line = clean(text);
  const file = clips?.[line];
  if (file) { try { const a = new Audio(`/versusx/voice/${file}`); a.volume = 0.95; a.play().catch(() => {}); } catch {} return; }
  if (!('speechSynthesis' in window)) return;
  try {
    const v = speechSynthesis.getVoices();
    voiceName ||= bestVoice(v)?.name || null;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(line);
    const voice = v.find((x) => x.name === voiceName);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    u.rate = 1; u.pitch = 1; u.volume = 1;
    speechSynthesis.speak(u);
  } catch {}
}

// ---------- music ----------
// Synthwave loops: pad chords, a bass line, an arpeggio and soft drums, scheduled just ahead of time.
const MOODS = {
  lobby: { bpm: 92, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]], arp: [0, 2, 1, 3, 2, 1, 3, 2], vol: 0.55, kick: [0, 8], hat: 0.5 },
  game: { bpm: 104, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], arp: [0, 1, 2, 1, 0, 2, 1, 2], vol: 0.4, kick: [0, 6, 8], hat: 0.4 },
  race: { bpm: 126, chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 48, 52]], arp: [0, 1, 2, 3, 2, 1, 2, 0], vol: 0.5, kick: [0, 4, 8, 12], hat: 0.8 },
};
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function setMood(m) {
  if (m === mood) return;
  mood = m;
  stopMusic();
  if (ac && m && prefs.music) startMusic();
}

function stopMusic() {
  if (!seq) return;
  clearInterval(seq.timer);
  seq.bus.gain.setTargetAtTime(0, now(), 0.4);
  seq.wet.gain.setTargetAtTime(0, now(), 0.4);
  const { bus: old, wet } = seq;
  setTimeout(() => { old.disconnect(); wet.disconnect(); }, 2000);
  seq = null;
}

function startMusic() {
  if (!mood || seq) return;
  const M = MOODS[mood];
  const bus = ac.createGain();
  bus.gain.setValueAtTime(0, now());
  bus.gain.linearRampToValueAtTime(M.vol * 0.35, now() + 2.5); // fade in
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
  bus.connect(lp).connect(musicBus);
  const step = 60 / M.bpm / 4; // a sixteenth note
  let n = 0, next = now() + 0.1;
  // the music's echo goes through its own send, so switching music off silences the echo as well
  const wet = ac.createGain(); wet.gain.value = 1; wet.connect(verb);
  seq = { bus, wet, timer: null };
  const play = (at, i) => {
    const bar = Math.floor(i / 16) % M.chords.length, s = i % 16, chord = M.chords[bar];
    if (s === 0) for (const note of chord) { // pad: two detuned saws, slow attack
      for (const det of [-8, 8]) {
        const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = hz(note); o.detune.value = det;
        f.type = 'lowpass'; f.frequency.value = 900;
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.035, at + 0.6); g.gain.linearRampToValueAtTime(0.0001, at + step * 16);
        o.connect(f).connect(g).connect(bus); g.connect(wet);
        o.start(at); o.stop(at + step * 16 + 0.1);
      }
    }
    if (s % 2 === 0) { // bass
      const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'square'; o.frequency.value = hz(chord[0] - 24);
      f.type = 'lowpass'; f.frequency.value = 380;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.14, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + step * 1.8);
      o.connect(f).connect(g).connect(bus);
      o.start(at); o.stop(at + step * 2);
    }
    { // arpeggio
      const note = chord[M.arp[s % 8] % chord.length] + 12;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = hz(note);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.05, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + step * 0.9);
      o.connect(g).connect(bus); g.connect(wet);
      o.start(at); o.stop(at + step);
    }
    if (M.kick.includes(s)) { // kick
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.15);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.45, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      o.connect(g).connect(bus);
      o.start(at); o.stop(at + 0.3);
    }
    if (s % 4 === 2 && Math.random() < M.hat + 0.2) noise(bus, { at, peak: 0.05 * M.hat + 0.02, d: 0.04, type: 'highpass', f: 7000 });
  };
  seq.timer = setInterval(() => {
    if (ac.state !== 'running') return;
    while (next < now() + 0.25) { play(next, n++); next += step; }
  }, 60);
}
