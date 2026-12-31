// Artwork drawn in code (no image files): small game icons, poster tiles for the lobby and the home banner.
// Posters get a unique id suffix each time, so gradients never clash when several are on one page.
let uid = 0;
const F = 'font-family="Inter,system-ui,sans-serif"';

// ---------- small icons (flat colours only: safe to repeat anywhere) ----------
const ICONS = {
  draft: `<ellipse cx="20" cy="29" rx="14" ry="5" fill="#1a1a1f"/><rect x="6" y="22" width="28" height="7" fill="#1a1a1f"/><ellipse cx="20" cy="22" rx="14" ry="5" fill="#3b3b44"/>
    <ellipse cx="20" cy="20" rx="14" ry="5" fill="#b7a27e"/><rect x="6" y="13" width="28" height="7" fill="#b7a27e"/><ellipse cx="20" cy="13" rx="14" ry="5" fill="#f6efdf"/>
    <path d="M13 13.5l2-5 3 3 2-4.5 2 4.5 3-3 2 5z" fill="#e2a72e"/>`,
  connect4: `<rect x="3" y="5" width="34" height="30" rx="7" fill="#2a5bd7"/><circle cx="13" cy="14" r="5" fill="#0b1230"/><circle cx="27" cy="14" r="5" fill="#f5c518"/>
    <circle cx="13" cy="27" r="5" fill="#e3262e"/><circle cx="27" cy="27" r="5" fill="#e3262e"/>`,
  whot: `<rect x="8" y="3" width="24" height="34" rx="4" fill="#fffaf0" transform="rotate(-8 20 20)"/><circle cx="19" cy="20" r="6.5" fill="#8c1b2f"/><text x="11" y="11" font-size="7" font-weight="900" fill="#8c1b2f" ${F} transform="rotate(-8 20 20)">5</text>`,
  jackpot: `<rect x="7" y="4" width="26" height="32" rx="5" fill="#2a3a8c"/><polygon points="20,9 23.5,17 32,17.5 25.5,23 27.5,31 20,26.5 12.5,31 14.5,23 8,17.5 16.5,17" fill="#ffd34d"/>`,
  blackjack: `<rect x="4" y="7" width="20" height="28" rx="3" fill="#fff" transform="rotate(-12 14 21)"/><rect x="15" y="5" width="20" height="28" rx="3" fill="#fff" stroke="#d9dde6"/>
    <text x="18" y="15" font-size="9" font-weight="900" ${F} fill="#15171c">A</text><text x="21" y="29" font-size="12" fill="#15171c">♠</text>`,
  wordhunt: `<rect x="4" y="4" width="15" height="15" rx="4" fill="#fdf3d6"/><rect x="21" y="4" width="15" height="15" rx="4" fill="#c8ff3d"/><rect x="4" y="21" width="15" height="15" rx="4" fill="#c8ff3d"/><rect x="21" y="21" width="15" height="15" rx="4" fill="#fdf3d6"/>
    <text x="28.5" y="15.5" font-size="10" font-weight="900" text-anchor="middle" ${F} fill="#1f3a12">W</text><text x="11.5" y="32.5" font-size="10" font-weight="900" text-anchor="middle" ${F} fill="#1f3a12">O</text>`,
  archery: `<circle cx="20" cy="20" r="16" fill="#f4f4f4"/><circle cx="20" cy="20" r="12.5" fill="#1d1d1d"/><circle cx="20" cy="20" r="9" fill="#2f7de1"/><circle cx="20" cy="20" r="5.5" fill="#e2343b"/><circle cx="20" cy="20" r="2.5" fill="#f2c418"/>
    <line x1="20" y1="20" x2="37" y2="5" stroke="#6b4423" stroke-width="2.4"/><path d="M33 4l5 0-1 5z" fill="#c8ff3d"/>`,
  chess: `<path d="M12 34h18v-4H12zM14 30h14l-2-9c3-2 4-6 2-10-2-3-6-5-11-4l-3-3-1 4c-3 2-5 6-4 9l4-1 2 2-3 4z" fill="#e9e3ff"/><circle cx="19" cy="12" r="1.4" fill="#3b2a6b"/>`,
  ludo: `<rect x="4" y="4" width="32" height="32" rx="8" fill="#fff"/><circle cx="12" cy="12" r="3" fill="#e3262e"/><circle cx="28" cy="12" r="3" fill="#2a5bd7"/><circle cx="20" cy="20" r="3" fill="#15171c"/><circle cx="12" cy="28" r="3" fill="#17a34a"/><circle cx="28" cy="28" r="3" fill="#f5c518"/>`,
  pool: `<circle cx="20" cy="20" r="16" fill="#111"/><circle cx="17" cy="16" r="7" fill="#fff"/><text x="17" y="19.5" font-size="9" font-weight="900" text-anchor="middle" ${F} fill="#111">8</text>`,
  tanks: `<rect x="5" y="22" width="30" height="10" rx="5" fill="#3d4a2a"/><rect x="9" y="15" width="18" height="9" rx="3" fill="#6b7f3c"/><rect x="25" y="17" width="12" height="3" fill="#6b7f3c"/><circle cx="11" cy="27" r="2" fill="#a3b47a"/><circle cx="20" cy="27" r="2" fill="#a3b47a"/><circle cx="29" cy="27" r="2" fill="#a3b47a"/>`,
  hoops: `<circle cx="20" cy="20" r="16" fill="#f27a1a"/><path d="M4 20h32M20 4v32M8 9c6 5 6 17 0 22M32 9c-6 5-6 17 0 22" stroke="#4a2205" stroke-width="1.8" fill="none"/>`,
  racing: `<path d="M8 6v30" stroke="#ddd" stroke-width="2.5"/><rect x="9" y="6" width="24" height="16" fill="#fff"/><path d="M9 6h6v4H9zM21 6h6v4h-6zM15 10h6v4h-6zM27 10h6v4h-6zM9 14h6v4H9zM21 14h6v4h-6zM15 18h6v4h-6zM27 18h6v4h-6z" fill="#111"/>`,
  wordduel: `<rect x="3" y="11" width="10" height="18" rx="3" fill="#c8ff3d"/><rect x="15" y="11" width="10" height="18" rx="3" fill="#fdf3d6"/><rect x="27" y="11" width="10" height="18" rx="3" fill="#fdf3d6"/>
    <text x="8" y="24" font-size="10" font-weight="900" text-anchor="middle" ${F} fill="#1f3a12">W</text><path d="M18 26h4M30 26h4" stroke="#1f3a12" stroke-width="2"/>`,
  picture: `<rect x="3" y="7" width="15" height="19" rx="3" fill="#7cc4ff" transform="rotate(-6 10 16)"/><circle cx="10" cy="15" r="4.5" fill="#ffd34d"/><rect x="22" y="9" width="15" height="19" rx="3" fill="#ffd6e6" transform="rotate(6 30 18)"/>
    <circle cx="29.5" cy="18" r="4" fill="#ff7aa8"/><path d="M17 31h6M20 28v6" stroke="#c8ff3d" stroke-width="2.4"/>`,
  crossword: `${[[4, 15], [14.5, 15], [25, 15], [14.5, 4.5], [14.5, 25.5]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="9.5" height="9.5" rx="2" fill="${i < 3 ? '#c8ff3d' : i === 3 ? '#fdf6e3' : '#ff9d57'}"/>`).join('')}<text x="19.3" y="23" font-size="8.5" font-weight="900" text-anchor="middle" ${F} fill="#1c2b36">A</text>`,
  pieces: `<rect x="3" y="6" width="34" height="11" rx="3.5" fill="#0f212e"/><rect x="4.5" y="7.5" width="13" height="8" rx="2.5" fill="#c8ff3d"/><rect x="18.5" y="7.5" width="8" height="8" rx="2.5" fill="#c8ff3d"/><rect x="27.5" y="7.5" width="8" height="8" rx="2.5" fill="none" stroke="#557086" stroke-dasharray="2 1.5"/>
    <rect x="5" y="23" width="12" height="10" rx="3" fill="#fdf6e3" transform="rotate(-8 11 28)"/><rect x="22" y="22" width="13" height="10" rx="3" fill="#ff9d57" transform="rotate(7 28 27)"/><path d="M28 21v-3" stroke="#ffd54a" stroke-width="2" stroke-linecap="round"/>`,
  numduel: `<rect x="3" y="9" width="17" height="17" rx="4" fill="#1475e1"/><text x="11.5" y="21.5" font-size="9" font-weight="900" text-anchor="middle" ${F} fill="#fff">42</text>
    <rect x="20" y="14" width="17" height="17" rx="4" fill="#c8ff3d"/><text x="28.5" y="27" font-size="11" font-weight="900" text-anchor="middle" ${F} fill="#0b1a24">?</text>`,
  rps: `<circle cx="11" cy="14" r="8" fill="#ff5c7a"/><circle cx="29" cy="14" r="8" fill="#1475e1"/><circle cx="20" cy="29" r="8" fill="#c8ff3d"/>
    <text x="11" y="17.5" font-size="9" text-anchor="middle">✊</text><text x="29" y="17.5" font-size="9" text-anchor="middle">✋</text><text x="20" y="32.5" font-size="9" text-anchor="middle">✌️</text>`,
  fight: `<path d="M9 16c0-5 4-8 9-8h7c5 0 7 4 7 8v6c0 6-4 10-10 10h-4c-5 0-9-4-9-9z" fill="#e3262e"/><path d="M13 16h16" stroke="#8f1218" stroke-width="2"/><rect x="11" y="30" width="16" height="6" rx="2" fill="#f4f4f4"/>`,
};
export const icon = (id, size = 40) =>
  `<svg class="gIcon" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">${ICONS[id] || ICONS.draft}</svg>`;

// ---------- poster tiles (3:4): a small living scene of each game, drawn like the real thing ----------
// Every poster has depth (soft light from the top left, shadows, highlights) and one short looping
// animation. ids are suffixed (k) so gradients never clash when many posters are on one page.
const A = (attr, values, dur, extra = '') => `<animate attributeName="${attr}" values="${values}" dur="${dur}s" repeatCount="indefinite" ${extra}/>`;
const T = (type, values, dur, extra = '') => `<animateTransform attributeName="transform" type="${type}" values="${values}" dur="${dur}s" repeatCount="indefinite" ${extra}/>`;
const ks = (n) => `keyTimes="${Array.from({ length: n }, (_, i) => +(i / (n - 1)).toFixed(3)).join(';')}"`;

// shared defs: a soft drop shadow, a gloss for round things, a vignette, and the title band
const base = (k) => `<defs>
  <filter id="sh${k}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="2" dy="6" stdDeviation="5" flood-color="#000" flood-opacity=".38"/></filter>
  <radialGradient id="gloss${k}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
  <radialGradient id="vig${k}" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
  <linearGradient id="band${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></linearGradient>
  <clipPath id="clip${k}"><rect width="240" height="320" rx="0"/></clipPath>
  <pattern id="felt${k}" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="18" height="18" fill="none"/><path d="M0 9h18M9 0v18" stroke="#fff" stroke-opacity=".05" stroke-width="2"/></pattern>
  <linearGradient id="wood${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a86a3a"/><stop offset=".5" stop-color="#7a4524"/><stop offset="1" stop-color="#9a5f33"/></linearGradient>
</defs>`;
const ball = (k, r, fill, extra = '') => `<circle r="${r}" fill="${fill}" ${extra}/><circle r="${r}" fill="url(#gloss${k})"/>`;
const shine = (k) => `<rect width="240" height="320" fill="url(#vig${k})"/>`;
// felt table background in a colour
const felt = (k, top, bottom) => `<defs><radialGradient id="fg${k}" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></radialGradient></defs>
  <rect width="240" height="320" fill="url(#fg${k})"/><rect width="240" height="320" fill="url(#felt${k})"/>`;
// a playing card at (x, y) rotated r: rank and suit, red or black
const pcard = (k, x, y, r, rank, suit, red, extra = '') => `<g transform="translate(${x},${y}) rotate(${r})" ${extra}><g filter="url(#sh${k})">
  <rect x="-32" y="-45" width="64" height="90" rx="7" fill="#fbfaf6" stroke="#dcd6c8"/>
  <text x="-25" y="-26" font-size="16" font-weight="800" font-family="Georgia,serif" fill="${red ? '#c8102e' : '#111'}">${rank}</text>
  <text x="0" y="16" text-anchor="middle" font-size="34" fill="${red ? '#c8102e' : '#111'}">${suit}</text></g></g>`;
const back = (k, x, y, r, extra = '') => `<g transform="translate(${x},${y}) rotate(${r})" ${extra}><g filter="url(#sh${k})">
  <rect x="-32" y="-45" width="64" height="90" rx="7" fill="#fbfaf6"/><rect x="-27" y="-40" width="54" height="80" rx="4" fill="#b3122a"/>
  <path d="M-27 -40l54 80M27 -40l-54 80" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></g></g>`;
const whot = (k, x, y, r, n, shape, extra = '') => {
  const S = { circle: '<circle cx="0" cy="6" r="15" fill="#8c1b2f"/>', triangle: '<polygon points="0,-12 17,18 -17,18" fill="#8c1b2f"/>',
    star: '<polygon points="0,-14 4.5,-3.5 16,-3.5 6.5,3.5 10,15 0,8 -10,15 -6.5,3.5 -16,-3.5 -4.5,-3.5" fill="#8c1b2f"/>',
    cross: '<path d="M-5 -12h10v10h10v10H5v10H-5V8h-10V-2h10z" fill="#8c1b2f"/>', whot: '<text x="0" y="12" text-anchor="middle" font-size="17" font-style="italic" font-weight="900" font-family="Georgia,serif" fill="#8c1b2f">Whot</text>' };
  return `<g transform="translate(${x},${y}) rotate(${r})" ${extra}><g filter="url(#sh${k})"><rect x="-32" y="-45" width="64" height="90" rx="7" fill="#fffaf0"/>${S[shape]}
    <text x="-25" y="-27" font-size="14" font-weight="900" font-family="Georgia,serif" fill="#8c1b2f">${n}</text></g></g>`;
};

const POSTERS = {
  // a wooden board in perspective, a cream king hopping over a dark piece
  draft: (k) => `<rect width="240" height="320" fill="#2b1a10"/><rect width="240" height="320" fill="url(#wood${k})" opacity=".45"/>
    <g transform="translate(120,175) scale(1,.5) rotate(45)">
      <rect x="-118" y="-118" width="236" height="236" fill="#5a3418" filter="url(#sh${k})"/>
      ${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5].map((c) => `<rect x="${-108 + c * 36}" y="${-108 + r * 36}" width="36" height="36" fill="${(r + c) % 2 ? '#84552f' : '#ecd9b0'}"/>`).join('')).join('')}
    </g>
    <g transform="translate(150,182)"><g>${A('opacity', '1;1;0;0;1', 3.2, ks(5))}${checker(k, '#2a2725', '#45403c')}</g></g>
    <g>${T('translate', '96,210;96,210;130,140;168,170;168,170;96,210', 3.2, ks(6))}${checker(k, '#f1e9d6', '#ffffff', true)}</g>`,
  // green and cream squares, a white knight jumping, a black king
  chess: (k) => `<rect width="240" height="320" fill="#262421"/>
    <g transform="translate(120,190) scale(1,.55) rotate(45)">
      ${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5].map((c) => `<rect x="${-108 + c * 36}" y="${-108 + r * 36}" width="36" height="36" fill="${(r + c) % 2 ? '#769656' : '#eeeed2'}"/>`).join('')).join('')}
    </g>
    <g transform="translate(168,150)" filter="url(#sh${k})">${glyph('♚', '#2a2725', '#000', 66)}</g>
    <g filter="url(#sh${k})"><g>${T('translate', '78,188;78,188;100,120;122,150;122,150;78,188', 3.4, ks(6))}${glyph('♞', '#fbf7ec', '#555', 72)}</g></g>`,
  // the blue frame, a red disc dropping in and bouncing
  connect4: (k) => `<rect width="240" height="320" fill="#d9c7a8"/><rect y="210" width="240" height="110" fill="url(#wood${k})"/>
    <g filter="url(#sh${k})"><rect x="22" y="58" width="196" height="170" rx="14" fill="#1f5fcf"/>
      ${[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4, 5].map((c) => {
        const col = { '4,1': '#d7262f', '4,2': '#f6c21c', '3,2': '#d7262f', '4,3': '#f6c21c', '3,3': '#f6c21c', '2,3': '#d7262f', '4,4': '#d7262f', '3,1': '#f6c21c' }[`${r},${c}`];
        return `<g transform="translate(${46 + c * 30},${84 + r * 31})">${col ? ball(k, 12, col) : '<circle r="12" fill="#163f8f"/><circle r="12" fill="#000" opacity=".25"/>'}</g>`;
      }).join('')).join('')}</g>
    <g>${T('translate', '136,20;136,20;136,208;136,196;136,208;136,208', 2.6, ks(6))}${ball(k, 12, '#d7262f')}</g>
    <rect x="22" y="220" width="196" height="10" rx="3" fill="#1a4fae"/>`,
  // Whot cards on green felt, the top one sliding in
  whot: (k) => `${felt(k, '#2a8a46', '#145a2a')}
    ${whot(k, 82, 168, -16, 5, 'circle')}${whot(k, 158, 168, 16, 14, 'star')}
    <g>${T('translate', '120,330;120,330;120,150;120,150;120,330', 3.6, ks(5))}${whot(k, 0, 0, 0, 20, 'whot')}</g>`,
  // four cards fanning out and a stack of coins
  jackpot: (k) => `${felt(k, '#244a8a', '#0f2346')}
    ${['A', 'K', 'Q', 'J'].map((r, i) => `<g>${T('rotate', `0 120 220;${(i - 1.5) * 16} 120 220;${(i - 1.5) * 16} 120 220;0 120 220`, 4, ks(4))}${pcard(k, 120, 150, 0, r, '♥', true)}</g>`).join('')}
    ${[0, 1, 2, 3].map((i) => `<g transform="translate(48,${240 - i * 7})"><ellipse rx="20" ry="7" fill="#b8860b"/><ellipse cy="-2" rx="20" ry="7" fill="#f2c94c"/></g>`).join('')}`,
  // ace and king on the felt, chips
  blackjack: (k) => `${felt(k, '#1f7e43', '#0d4a26')}
    <path d="M30 236 Q120 196 210 236" fill="none" stroke="#f5e6c4" stroke-opacity=".5" stroke-width="2"/>
    ${pcard(k, 96, 150, -12, 'A', '♠', false)}
    <g>${T('translate', '0,0;0,0;0,-10;0,0', 2.4, ks(4))}${pcard(k, 148, 142, 10, 'K', '♥', true)}</g>
    ${[0, 1, 2, 3, 4].map((i) => `<g transform="translate(192,${250 - i * 7})"><ellipse rx="22" ry="8" fill="${i % 2 ? '#1d1d1d' : '#c62828'}"/><ellipse cy="-2" rx="22" ry="8" fill="${i % 2 ? '#2f2f2f' : '#e53935'}"/><ellipse cy="-2" rx="14" ry="5" fill="none" stroke="#fff" stroke-dasharray="4 4" stroke-width="2"/></g>`).join('')}`,
  // wooden tiles on a green mat, a white line tracing a word
  wordhunt: (k) => `<rect width="240" height="320" fill="#6fa85a"/><rect width="240" height="320" fill="url(#felt${k})"/>
    <rect x="28" y="62" width="184" height="184" rx="16" fill="#4f8a3d"/>
    ${'WORDHUNTS'.split('').map((l, i) => {
      const x = 40 + (i % 3) * 56, y = 74 + Math.floor(i / 3) * 56;
      return `<g transform="translate(${x},${y})" filter="url(#sh${k})"><rect width="48" height="48" rx="8" fill="#e2b874"/><rect width="48" height="44" rx="8" fill="#f1d39b"/>
        <text x="24" y="33" text-anchor="middle" font-size="26" font-weight="700" font-family="Georgia,serif" fill="#2b1c0e">${l}</text></g>`;
    }).join('')}
    <polyline points="64,98 120,98 176,98 176,154" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".85"
      stroke-dasharray="170" stroke-dashoffset="170">${A('stroke-dashoffset', '170;170;0;0;170', 3, ks(5))}</polyline>
    <g opacity="0">${A('opacity', '0;0;1;1;0', 3, ks(5))}<rect x="76" y="30" width="88" height="26" rx="13" fill="#2e7d32"/><text x="120" y="48" text-anchor="middle" font-size="14" font-weight="900" font-family="Inter,sans-serif" fill="#fff">WORD +400</text></g>`,
  // a corner of the classic board and a red die tumbling
  ludo: (k) => `<rect width="240" height="320" fill="#ffffff"/>
    <rect width="120" height="130" fill="#e53935"/><rect x="120" width="120" height="130" fill="#2e9e44"/>
    <rect x="20" y="22" width="80" height="86" rx="10" fill="#fff"/><rect x="140" y="22" width="80" height="86" rx="10" fill="#fff"/>
    ${[[42, 46], [78, 46], [42, 84], [78, 84]].map(([x, y]) => `<g transform="translate(${x},${y})">${ball(k, 12, '#e53935')}</g><g transform="translate(${x + 120},${y})">${ball(k, 12, '#2e9e44')}</g>`).join('')}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${i * 30}" y="130" width="30" height="30" fill="${i === 1 ? '#e53935' : '#fff'}" stroke="#8a8a8a"/><rect x="${i * 30}" y="160" width="30" height="30" fill="${i > 0 && i < 6 ? '#e53935' : '#fff'}" stroke="#8a8a8a"/>`).join('')}
    <rect y="190" width="240" height="130" fill="#f4f1ea"/>
    <g transform="translate(120,248)">${T('rotate', '0;90;180;270;360', 1.6)}<g filter="url(#sh${k})"><rect x="-26" y="-26" width="52" height="52" rx="10" fill="#d7262f"/>
      ${[[-12, -12], [12, -12], [0, 0], [-12, 12], [12, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff"/>`).join('')}</g></g>`,
  // the archery range: lane, trees, the target, an arrow flying in
  archery: (k) => `<defs><linearGradient id="sky${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fa8e8"/><stop offset="1" stop-color="#cfe8f8"/></linearGradient></defs>
    <rect width="240" height="320" fill="url(#sky${k})"/><path d="M0 150 L50 112 L95 140 L150 100 L200 135 L240 118 V170 H0z" fill="#8fa6bf"/>
    <rect y="160" width="240" height="160" fill="#5aa844"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<rect y="${160 + i * 27}" width="240" height="13" fill="#4f9a3a"/>`).join('')}
    <path d="M120 160 L120 320 M96 160 L30 320 M144 160 L210 320" stroke="#fff" stroke-width="3"/>
    ${[[20, 150], [212, 150]].map(([x, y]) => `<g transform="translate(${x},${y})"><rect x="-3" y="0" width="6" height="22" fill="#5a3d24"/><circle cy="-6" r="18" fill="#2f6f2a"/><circle cx="-10" cy="4" r="13" fill="#3d8a35"/><circle cx="10" cy="2" r="14" fill="#357d30"/></g>`).join('')}
    <g transform="translate(120,138)" filter="url(#sh${k})"><rect x="-4" y="16" width="3" height="26" fill="#6b4a2a"/><rect x="2" y="16" width="3" height="26" fill="#6b4a2a"/>
      <rect x="-30" y="-30" width="60" height="60" fill="#d8c79a"/>${['#fff', '#1d1d1d', '#2f7de1', '#e2343b', '#f2c418'].map((c, i) => `<circle r="${26 - i * 5}" fill="${c}"/>`).join('')}</g>
    <g>${T('translate', '250,330;250,330;122,140;122,140;250,330', 2.8, ks(5))}<g transform="rotate(-125)"><rect x="0" y="-1.5" width="70" height="3" fill="#6b4a2a"/><path d="M70 0 l10 -6 v12z" fill="#2e7d32"/></g></g>`,
  // a teal table seen from above, the cue ball rolling into the rack
  pool: (k) => `<rect width="240" height="320" fill="#5a2f17"/><rect x="18" y="18" width="204" height="284" rx="10" fill="#0d6b63"/><rect x="28" y="28" width="184" height="264" fill="#1f9a8e"/>
    ${[[28, 28], [212, 28], [28, 160], [212, 160], [28, 292], [212, 292]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#050505"/>`).join('')}
    ${[[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2]].map(([c, r], i) => `<g transform="translate(${120 + c * 11},${96 - r * 19})">${ball(k, 10, ['#f5c518', '#1e4fd1', '#d32f2f', '#6a1b9a', '#111', '#f57c00'][i])}</g>`).join('')}
    <g>${T('translate', '120,250;120,250;120,108;120,108;120,250', 2.6, ks(5))}${ball(k, 10, '#f8f6ef')}</g>
    <rect x="116" y="262" width="8" height="70" rx="3" fill="#e2c48e">${A('y', '262;262;272;262', 2.6, ks(4))}</rect>`,
  // the court, the hoop, a ball arcing in
  hoops: (k) => `<rect width="240" height="320" fill="#1d2a3d"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((r) => `<rect y="${30 + r * 16}" width="240" height="8" fill="#2a3a52" opacity=".7"/>`).join('')}
    <rect y="200" width="240" height="120" fill="#d9a066"/><path d="M60 320 L80 200 H160 L180 320" fill="#c0392b" opacity=".25"/>
    <g filter="url(#sh${k})"><rect x="70" y="62" width="100" height="62" rx="4" fill="#fff" opacity=".85"/><rect x="100" y="84" width="40" height="30" fill="none" stroke="#d4253a" stroke-width="4"/>
      <ellipse cx="120" cy="122" rx="24" ry="6" fill="none" stroke="#f05a1a" stroke-width="4"/>
      <path d="M97 123 L106 158 H134 L143 123 M105 124 L116 158 M135 124 L124 158" stroke="#fff" stroke-width="1.5" fill="none"/></g>
    <g><animateMotion dur="2.4s" repeatCount="indefinite" path="M120 300 Q120 20 120 112 L120 170" keyPoints="0;0;.8;1;1" keyTimes="0;.15;.65;.8;1" calcMode="linear"/>
      ${ball(k, 15, '#e8742a')}<path d="M-15 0h30M0 -15v30" stroke="#2a1205" stroke-width="1.5"/></g>`,
  // two tanks on green hills, a shell arcing between them
  tanks: (k) => `<defs><linearGradient id="tsky${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f9fe0"/><stop offset="1" stop-color="#d9eefb"/></linearGradient></defs>
    <rect width="240" height="320" fill="url(#tsky${k})"/><path d="M0 190 Q60 150 120 190 T240 180 V320 H0z" fill="#8a5a32"/><path d="M0 190 Q60 150 120 190 T240 180" fill="none" stroke="#5ea83a" stroke-width="8"/>
    ${tankArt(48, 168, '#4b6b2f', -40)}${tankArt(196, 178, '#b08a52', -140)}
    <g><animateMotion dur="2.4s" repeatCount="indefinite" path="M60 156 Q120 30 190 170"/><circle r="5" fill="#222"/></g>
    <circle cx="190" cy="172" r="4" fill="#ffb347" opacity="0">${A('r', '4;4;26;4', 2.4, ks(4))}${A('opacity', '0;0;.9;0', 2.4, ks(4))}</circle>`,
  racing: (k) => `<rect width="240" height="320" fill="#5fa8e8"/><path d="M0 140 H240 V320 H0z" fill="#4e9338"/><path d="M95 140 L145 140 L230 320 L10 320z" fill="#3a3a3a"/>
    <path d="M120 150 V170 M120 190 V215 M120 240 V275" stroke="#fff" stroke-width="5"/><g transform="translate(120,262)" filter="url(#sh${k})"><rect x="-34" y="-20" width="68" height="34" rx="10" fill="#d7262f"/><rect x="-24" y="-30" width="48" height="16" rx="6" fill="#a31b22"/><rect x="-38" y="6" width="14" height="14" rx="3" fill="#111"/><rect x="24" y="6" width="14" height="14" rx="3" fill="#111"/></g>`,
  fight: (k) => `<rect width="240" height="320" fill="#3a1b1b"/><g filter="url(#sh${k})"><g transform="translate(80,160) rotate(-15)"><ellipse rx="40" ry="46" fill="#d7262f"/><rect x="-24" y="34" width="48" height="26" rx="6" fill="#f4f4f4"/></g>
    <g transform="translate(160,160) rotate(15)"><ellipse rx="40" ry="46" fill="#1e6fe0"/><rect x="-24" y="34" width="48" height="26" rx="6" fill="#f4f4f4"/></g></g>`,
};
// a draughts piece (two stacked discs for a king)
function checker(k, top, rim, king) {
  const disc = (y) => `<ellipse cy="${y + 7}" rx="24" ry="9" fill="${rim}" opacity=".9"/><rect x="-24" y="${y - 3}" width="48" height="10" fill="${top}" opacity=".85"/><ellipse cy="${y - 3}" rx="24" ry="9" fill="${top}"/><ellipse cy="${y - 3}" rx="16" ry="6" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="2"/>`;
  return `<g filter="url(#sh${k})">${disc(0)}${king ? disc(-12) + '<path d="M-11 -18l3-11 5 6 3-9 3 9 5-6 3 11z" fill="#d4a62a"/>' : ''}</g>`;
}
function glyph(ch, fill, stroke, size) {
  return `<text text-anchor="middle" font-size="${size}" font-family="Segoe UI Symbol,Apple Symbols,DejaVu Sans,serif" fill="${fill}" stroke="${stroke}" stroke-width="1.2">${ch}&#xFE0E;</text>`;
}
function tankArt(x, y, col, ang) {
  return `<g transform="translate(${x},${y})"><rect x="-20" y="-2" width="40" height="10" rx="5" fill="#2b2b2b"/><rect x="-17" y="-12" width="34" height="11" rx="4" fill="${col}"/>
    <circle cy="-12" r="9" fill="${col}" stroke="rgba(0,0,0,.25)"/><rect x="0" y="-15" width="24" height="5" rx="2" fill="${col}" transform="rotate(${ang} 0 -12)"/></g>`;
}

const NAMES = {
  draft: 'DRAUGHTS', connect4: '4 IN A ROW', whot: 'WHOT!', jackpot: 'JACKPOT', blackjack: 'BLACKJACK',
  wordhunt: 'WORD HUNT', archery: 'ARCHERY', chess: 'CHESS', ludo: 'LUDO', pool: '8-BALL', tanks: 'TANKS',
  hoops: 'BASKETBALL', racing: 'RACING', fight: 'FIGHTING', wordduel: 'WORD DUEL', crossword: 'CROSSWORD', pieces: 'WORD PIECES', picture: 'PICTURE GUESS', numduel: 'NUMBER DUEL', rps: 'ROCK PAPER SCISSORS', blocks: 'BLOCK DUEL', bubbles: 'BUBBLE SHOOTER', knockout: 'KNOCKOUT', sea: 'SEA BATTLE',
};

export function poster(id) {
  const k = `${id}${++uid}`;
  const name = NAMES[id] || id, long = name.length > 9;
  return `<svg class="poster" viewBox="0 0 240 320" role="img" aria-label="${name}">${base(k)}<g clip-path="url(#clip${k})">${(POSTERS[id] || POSTERS.draft)(k)}${shine(k)}
    <rect y="236" width="240" height="84" fill="url(#band${k})"/>
    <text x="120" y="292" text-anchor="middle" font-size="${long ? 24 : 30}" font-weight="900" font-family="Inter,system-ui,sans-serif" fill="#fff"
      ${long ? 'textLength="206" lengthAdjust="spacingAndGlyphs"' : ''} stroke="rgba(0,0,0,.45)" stroke-width="3" paint-order="stroke">${name}</text>
    <text x="120" y="309" text-anchor="middle" font-size="8.5" font-weight="700" letter-spacing="2.5" font-family="Inter,sans-serif" fill="rgba(255,255,255,.75)">CANTBEATME</text></g></svg>`;
}

const piece = (cx, cy, light, king) => `<g transform="translate(${cx},${cy})">
  <ellipse cy="14" rx="40" ry="14" fill="rgba(0,0,0,.35)"/>
  <ellipse cy="8" rx="38" ry="13" fill="${light ? '#a8926c' : '#111116'}"/><rect x="-38" y="-6" width="76" height="14" fill="${light ? '#a8926c' : '#111116'}"/>
  <ellipse cy="-6" rx="38" ry="13" fill="${light ? '#f6efdf' : '#34343d'}"/><ellipse cy="-6" rx="26" ry="8.5" fill="none" stroke="${light ? '#d9cbb0' : '#4a4a55'}" stroke-width="2"/>
  ${king ? '<path d="M-17 -8l4-16 8 9 5-13 5 13 8-9 4 16z" fill="#f2b705" stroke="#a87300" stroke-width="1.5"/>' : ''}</g>`;

const wcard = (x, y, r, label, shape, k) => `<g transform="translate(${x},${y}) rotate(${r})">
  <rect x="-30" y="-42" width="60" height="84" rx="8" fill="#fffaf0" filter="url(#s${k})"/>${shape}
  <text x="-24" y="-28" font-size="13" font-weight="900" fill="#8c1b2f" ${F}>${label}</text></g>`;
const shadow = (k) => `<defs><filter id="s${k}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-opacity=".4"/></filter></defs>`;

// ---------- home banner: a few game pieces floating ----------
export function heroArt() {
  const k = `hero${++uid}`;
  return `<svg class="heroArt" viewBox="0 0 360 260" aria-hidden="true">${shadow(k)}
    <g class="float f1">${wcard(250, 92, 16, '20', '<text x="0" y="6" text-anchor="middle" font-size="16" font-weight="900" fill="#8c1b2f" font-family="Inter,sans-serif">WHOT</text>', k)}</g>
    <g class="float f2"><g transform="translate(150,150) rotate(-12)"><rect x="-40" y="-56" width="80" height="112" rx="10" fill="#fff" filter="url(#s${k})"/>
      <text x="-31" y="-31" font-size="24" font-weight="900" ${F} fill="#15171c">A</text><text x="0" y="18" text-anchor="middle" font-size="48" fill="#15171c">♠</text></g></g>
    <g class="float f3">${piece(78, 92, true, true)}</g>
    <g class="float f2"><circle cx="292" cy="206" r="26" fill="#e3262e" stroke="#7a0f15" stroke-width="4"/><circle cx="292" cy="206" r="16" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/></g>
    <g class="float f1"><circle cx="66" cy="208" r="22" fill="#f5c518" stroke="#8a6a00" stroke-width="4"/><text x="66" y="215" text-anchor="middle" font-size="13" font-weight="900" ${F} fill="#5a4400">CBM</text></g>
  </svg>`;
}
