// The line to the game server, built for bad connections:
//  - it notices a dead line within seconds (a phone that loses its signal is never told) and opens a new one at once;
//  - what you do in a match is numbered and kept until the server says it has it, and sent again after a drop. The server
//    knows the numbers, so nothing is ever played twice;
//  - anything with money in it is never repeated by itself: with no line, you're told so straight away.
const KEEP = new Set(['move', 'chat', 'resign', 'rematch', 'practice']); // must arrive, once
const LATER = new Set(['profile', 'history', 'leaderboard', 'tourneys', 'lobby', 'social', 'gameStats', 'agents', 'referrals', 'replay', 'findPlayers', 'wallet', 'rematchNo', 'unqueue', 'signOut']); // harmless: sent once we're back
const QUIET = new Set(['blur', 'rtc', 'voice', 'emote', 'botSpeed', 'sync', 'ping', 'setCurrency']); // not worth a message when it can't go
const now = () => performance.now();

// opts: { url(), hello() -> message, onMessage(msg), onSocket(ws), onState({ state, waiting }), busy() -> in a match?, plain(msg) -> don't keep this one }
export function createNet({ url, hello, onMessage, onSocket, onState, busy, plain }) {
  let ws = null, tries = 0, timer = null, openedAt = 0, lastIn = 0, waitSince = 0, silent = 0, rtt = 0, pingAt = 0, hurry = false, ticked = now(), downSince = now(), n = 0, state = '';
  let lastTry = 0, trying = null, stalled = 0; // the attempt still on its way, and how many before it got nowhere
  const out = [], later = new Map(), tag = Math.random().toString(36).slice(2, 8);

  function connect() {
    clearTimeout(timer); timer = null;
    if (!ws && !trying) attempt();
  }
  function forget() { const s = trying; trying = null; s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch {} }
  // An attempt made while the signal was gone can sit there for many seconds after it's back, so it is given up early and
  // a fresh one started (browsers open one line to a server at a time). Now and then one gets longer, for lines that are
  // simply very slow.
  const allowed = () => Math.max([3000, 3000, 6000, 3000, 10_000][stalled % 5], Math.min(10_000, rtt * 6));
  function attempt() {
    lastTry = now();
    let me;
    try { me = new WebSocket(url()); } catch { return again(); }
    trying = me;
    me.onclose = me.onerror = () => { if (trying !== me) return; forget(); again(); };
    me.onopen = () => {
      trying = null; stalled = 0;
      ws = me; openedAt = now();
      ws.onclose = ws.onerror = () => { if (ws === me) drop(); };
      listen(me);
      onSocket(ws);
      lastIn = now(); waitSince = 0; hurry = false;
      for (let i = out.length - 1; i >= 0; i--) if (out[i].msg.type === 'practice' && now() - out[i].born > 15_000) out.splice(i, 1); // they've moved on
      raw({ ...hello(), resend: out.length ? out.slice(0, 40).map((x) => ((x.at = now()), x.msg)) : undefined });
      for (const m of later.values()) raw(m);
      later.clear();
      tell();
    };
  }
  function listen(me) {
    ws.onmessage = (e) => {
      if (ws !== me) return;
      let msg;
      try { msg = JSON.parse(e.data); } catch { return drop(); } // garbled on the way: start clean
      lastIn = now(); waitSince = 0; hurry = false; silent = 0; tries = 0;
      if (msg.type === 'pong') { if (pingAt) rtt = lastIn - pingAt; pingAt = 0; return tell(); }
      if (msg.done) { const i = out.findIndex((x) => x.msg.mid === msg.done); if (i >= 0) out.splice(i, 1); } // this table already has that move in it
      if (msg.mid) { const i = out.findIndex((x) => x.msg.mid === msg.mid); if (i >= 0) { if (out[i].sends === 1) rtt = rtt ? rtt * 0.6 + (lastIn - out[i].at) * 0.4 : lastIn - out[i].at; out.splice(i, 1); } if (msg.type === 'ack') return tell(); }
      tell();
      onMessage(msg);
    };
  }
  function again() {
    clearTimeout(timer);
    // the first try is immediate; then a little longer each time, and never all phones at the same moment
    timer = setTimeout(connect, tries ? Math.min(4000, 250 * 1.7 ** tries) * (0.7 + Math.random() * 0.6) : 0);
    tries++;
  }
  function drop() {
    const old = ws; ws = null;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch {} }
    downSince ||= now(); waitSince = 0; pingAt = 0; hurry = false;
    tell(); again();
  }
  const open = () => ws?.readyState === 1;
  function raw(msg) { waitSince ||= now(); try { ws.send(JSON.stringify(msg)); } catch {} }
  function ping() { pingAt = now(); waitSince ||= pingAt; try { ws.send('{"type":"ping"}'); } catch {} }

  function send(msg) {
    if (KEEP.has(msg.type) && !plain?.(msg)) {
      const m = { ...msg, mid: `${tag}${(n++).toString(36)}` };
      out.push({ msg: m, at: now(), born: now(), sends: 1 });
      if (open()) raw(m);
      tell();
      return true;
    }
    if (open()) { raw(msg); return true; }
    if (LATER.has(msg.type)) later.set(JSON.stringify(msg), msg);
    else if (!QUIET.has(msg.type) && !plain?.(msg)) onMessage({ type: 'error', ref: msg.type, error: 'No connection right now, so that was not sent. Try again in a moment.' });
    return false;
  }

  // how long to wait for any sign of life: a few round trips, longer if the last lines died of the same impatience
  const patience = () => (hurry ? 2500 : Math.min(15_000, Math.max(3200, rtt * 3.5 + 1500) * 1.5 ** Math.min(3, silent)));
  setInterval(() => {
    const t = now(), slept = t - ticked > 2500; ticked = t;
    if (slept && open()) { waitSince = 0; return check(); } // the phone was asleep: what arrived meanwhile is still being handed over
    if (trying && t - lastTry > allowed()) { stalled++; forget(); attempt(); }
    if (!open()) return tell();
    if (waitSince && t - waitSince > patience()) { silent++; return drop(); }
    if (!waitSince && t - lastIn > (busy() ? 3000 : 15_000)) ping();
    // the line lives but something was never answered (the server was swamped): send it again
    if (out.length && t - out[0].at > 6000 && t - lastIn < 3000) for (const x of out.slice(0, 40)) { x.at = t; x.sends++; raw(x.msg); }
    tell();
  }, 500);
  // the phone woke up or changed network: find out now, not when the next move goes missing
  function check() {
    if (open()) { hurry = true; waitSince = 0; ping(); } else { tries = 0; if (trying && now() - lastTry > 1000) forget(); connect(); }
  }
  addEventListener('online', check);
  addEventListener('offline', () => { if (open()) { hurry = true; ping(); } tell(); });
  addEventListener('pageshow', (e) => { if (e.persisted) check(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

  function tell() {
    const t = now();
    if (open() && lastIn >= openedAt) downSince = 0;
    const s = !open() ? (t - (downSince || t) > 1200 ? 'down' : state || 'ok') : waitSince && t - waitSince > 2200 ? 'slow' : 'ok';
    const waiting = out.filter((x) => x.msg.type === 'move').length, key = `${s}${s === 'ok' ? '' : waiting > 0}`;
    if (key === tell.key) return;
    tell.key = key; state = s; onState({ state: s, waiting });
  }
  return { connect, send, drop, waiting: (matchId) => out.some((x) => x.msg.matchId === matchId && x.msg.type === 'move'), get rtt() { return rtt; }, get up() { return open() && lastIn >= openedAt; } };
}

// A 3D file that fails to load on a bad line is asked for again, instead of leaving the player without the table.
export async function sure(load, times = 6) {
  for (let i = 1; ; i++) {
    try { return await load(); } catch (e) {
      if (i >= times) throw e;
      await new Promise((r) => { const t = setTimeout(r, Math.min(8000, 700 * 2 ** i)); addEventListener('online', () => { clearTimeout(t); r(); }, { once: true }); });
    }
  }
}
