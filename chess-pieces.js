// Flat chess pieces for the top view (drawn in a 45×45 box, after the classic shapes of Colin M.L. Burnett's
// BSD-licensed set used by most chess sites). White pieces are white with a dark outline, black are near-black.
const D = {
  p: '<path d="M22.5 9c-2.2 0-4 1.8-4 4 0 .9.3 1.7.8 2.4C17.3 16.5 16 18.6 16 21c0 2 .9 3.8 2.4 5-3 1.1-7.4 5.6-7.4 13.5h23c0-7.9-4.4-12.4-7.4-13.5 1.5-1.2 2.4-3 2.4-5 0-2.4-1.3-4.5-3.3-5.6.5-.7.8-1.5.8-2.4 0-2.2-1.8-4-4-4z"/>',
  r: '<path d="M9 39h27v-3H9zM12.5 32l1.5-2.5h17l1.5 2.5zM12 36v-4h21v4zM14 29.5v-13h17v13zM14 16.5 11 14h23l-3 2.5zM11 14V9h4v2h5V9h5v2h5V9h4v5z"/>'
    + '<path class="ln" d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none"/>',
  b: '<path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2z"/>'
    + '<path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>'
    + '<circle cx="22.5" cy="8" r="2.5"/><path class="ln" d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none"/>',
  n: '<path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>'
    + '<path d="M24 18c.4 2.9-5.6 7.4-8 9-3 2-2.8 4.3-5 4-1-.9 1.4-3 0-3-1 0 .2 1.2-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.9-1.9 2-3.5c-.7-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.8-2 2.5-3c1 0 1 3 1 3"/>'
    + '<path class="eye" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0zM15 15.5a.5 1.5 30 1 1-1 0 .5 1.5 30 1 1 1 0z"/>',
  q: '<path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z"/>'
    + '<path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>'
    + '<circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/>'
    + '<path class="ln" d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none"/>',
  k: '<path class="st" d="M22.5 11.6V6M20 8h5" fill="none"/>'
    + '<path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>'
    + '<path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/>'
    + '<path class="ln" d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none"/>',
};

// type: k q r b n p · color: 'w' or 'b'
// Lit from above: a soft gradient down the body, a dark edge, and a little shadow at the foot.
// Bold and clean, so they read at a glance on a phone: white is bright with a near-black edge, black is deep with
// light detail lines. The light comes from the left, so each piece has a lit side and a shaded side.
const LOOK = {
  w: { a: '#ffffff', b: '#dcd9d0', edge: '#2b2926', ln: '#2b2926', eye: '#2b2926' },
  b: { a: '#6b6865', b: '#262321', edge: '#0f0e0d', ln: '#ece9e1', eye: '#ece9e1' },
};
const draw = (type, color) => {
  const L = LOOK[color], id = `cp${color}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="chessPc" viewBox="0 0 45 45" width="180" height="180" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="9" y1="12" x2="37" y2="30"><stop offset=".42" stop-color="${L.a}"/><stop offset=".78" stop-color="${L.b}"/></linearGradient></defs>
<ellipse cx="22.5" cy="40" rx="13.5" ry="2" fill="#000" opacity=".16"/><g fill="url(#${id})" stroke="${L.edge}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${(D[type] || '')
    .replaceAll('class="ln"', `style="stroke:${L.ln};stroke-width:1.25;opacity:${color === 'w' ? 0.75 : 0.9}"`).replaceAll('class="eye"', `style="fill:${L.eye};stroke:${L.eye}"`).replaceAll('class="st"', 'stroke-width="2.4"')}</g></svg>`;
};
export const pieceSvg = (type, color) => draw(type, color);
// the same as a picture for CSS: the phone draws it once and then only has to move it
const urls = {};
export const pieceUrl = (type, color) => (urls[type + color] ||= `url("data:image/svg+xml,${encodeURIComponent(draw(type, color)).replaceAll("'", '%27')}")`);
