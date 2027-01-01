// How to play: for each game a set of animated slides (inline SVG, no image files) and the full rules.
// Every slide loops its own short animation; the player steps through them like a story.
const F = 'font-family="Inter,system-ui,sans-serif"';
const svg = (bg, inner) => `<svg viewBox="0 0 320 200" class="howtoArt" role="img" aria-hidden="true"><rect width="320" height="200" rx="16" fill="${bg}"/>${inner}</svg>`;
// animate one attribute: values / keyTimes over `dur` seconds, looping
const an = (attr, values, times, dur) => `<animate attributeName="${attr}" values="${values}" keyTimes="${times}" dur="${dur}s" repeatCount="indefinite"/>`;
const move = (values, times, dur) => `<animateTransform attributeName="transform" type="translate" values="${values}" keyTimes="${times}" dur="${dur}s" repeatCount="indefinite"/>`;
const appear = (from, dur, until = 1) => an('opacity', `0;0;1;1${until < 1 ? ';0' : ''}`, `0;${from};${Math.min(from + 0.05, 0.99)};${until < 1 ? `${until};1` : '1'}`, dur);
const vanish = (at, dur) => an('opacity', '1;1;0;0', `0;${at};${Math.min(at + 0.06, 0.99)};1`, dur);
const label = (x, y, text, color = '#fff', size = 13) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="900" ${F} fill="${color}">${text}</text>`;
const badge = (x, y, text, bg, fg, anim = '') => `<g ${anim ? 'opacity="0"' : ''}>${anim}<rect x="${x - text.length * 4.2 - 10}" y="${y - 15}" width="${text.length * 8.4 + 20}" height="24" rx="12" fill="${bg}"/>${label(x, y + 2, text, fg, 13)}</g>`;

// ---------- draughts ----------
const DX = (c) => 85 + c * 30, DY = (r) => 25 + r * 30;
const board = () => [0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5].map((c) =>
  `<rect x="${70 + c * 30}" y="${10 + r * 30}" width="30" height="30" fill="${(r + c) % 2 ? '#84552f' : '#ecd9b0'}"/>`).join('')).join('');
const man = (light, king = false) => `<circle r="11" fill="${light ? '#f6efdf' : '#1e1e23'}" stroke="${light ? '#b9a888' : '#55555f'}" stroke-width="2"/>
  <circle r="6.5" fill="none" stroke="${light ? '#d9cbb0' : '#3d3d46'}" stroke-width="1.5"/>${king ? '<path d="M-7 -1l2-7 3 4 2-6 2 6 3-4 2 7z" fill="#e2a72e"/>' : ''}`;
const at = (r, c, light, extra = '', king = false) => `<g transform="translate(${DX(c)},${DY(r)})">${extra}${man(light, king)}</g>`;
const path = (cells, times, dur) => move(cells.map(([r, c]) => `${DX(c)},${DY(r)}`).join(';'), times, dur);
const DB = '#2a1a0e';

const draughts = {
  slides: [
    { title: 'The board', text: '10×10 board with 20 pieces each. Only the dark squares are used. White moves first.',
      art: svg(DB, `${board()}${[[0, 1], [0, 3], [0, 5], [1, 0], [1, 2], [1, 4]].map(([r, c]) => at(r, c, false)).join('')}
        ${[[4, 1], [4, 3], [4, 5], [5, 0], [5, 2], [5, 4]].map(([r, c]) => at(r, c, true)).join('')}
        <rect x="70" y="10" width="180" height="180" fill="#c8ff3d" opacity="0">${an('opacity', '0;.18;0', '0;.5;1', 2.4)}</rect>`) },
    { title: 'Moving', text: 'Men move one square diagonally forward, onto an empty dark square.',
      art: svg(DB, `${board()}${at(1, 2, false)}${at(1, 4, false)}
        <circle cx="${DX(2)}" cy="${DY(3)}" r="5" fill="#c8ff3d">${an('opacity', '1;1;0;0', '0;.3;.35;1', 3)}</circle>
        <circle cx="${DX(4)}" cy="${DY(3)}" r="5" fill="#c8ff3d">${an('opacity', '1;1;0;0', '0;.3;.35;1', 3)}</circle>
        <g>${path([[4, 3], [4, 3], [3, 4], [3, 4]], '0;.35;.6;1', 3)}${man(true)}</g>`) },
    { title: 'Capturing', text: 'Jump over an opponent onto the empty square behind it. Men capture backwards too.',
      art: svg(DB, `${board()}<g transform="translate(${DX(2)},${DY(3)})">${man(false)}${vanish(0.55, 3.2)}</g>
        <g>${path([[2, 1], [2, 1], [4, 3], [4, 3]], '0;.3;.6;1', 3.2)}${man(true)}</g>
        ${label(160, 196, '↙ backwards is fine', '#c8ff3d', 11)}`) },
    { title: 'Take the most', text: 'Capturing is compulsory. Keep jumping in one turn, and take the most pieces you can.',
      art: svg(DB, `${board()}<g transform="translate(${DX(1)},${DY(4)})">${man(false)}${vanish(0.75, 4)}</g>
        <g transform="translate(${DX(3)},${DY(2)})">${man(false)}${vanish(0.75, 4)}</g>
        <g transform="translate(${DX(5)},${DY(4)})">${man(false)}</g>
        <g>${path([[5, 0], [5, 0], [3, 2], [3, 2], [1, 4], [1, 4]], '0;.2;.4;.5;.7;1', 4)}${man(true)}</g>
        ${badge(160, 196, '2 pieces!', '#c8ff3d', '#1a1a1f', appear(0.72, 4))}`) },
    { title: 'Kings fly', text: 'Reach the far row to become a king. Kings move and capture any distance along a diagonal.',
      art: svg(DB, `${board()}<g>${path([[1, 2], [1, 2], [0, 3], [0, 3], [3, 0], [3, 0]], '0;.2;.35;.55;.8;1', 4)}${man(true)}
          <path d="M-7 -1l2-7 3 4 2-6 2 6 3-4 2 7z" fill="#e2a72e" opacity="0">${appear(0.36, 4)}</path></g>
        ${badge(160, 196, 'KING!', '#e2a72e', '#2a1a0e', appear(0.38, 4, 0.75))}`) },
    { title: 'Winning', text: 'Capture all their pieces, or leave them with no legal move. Long king-only endgames are drawn.',
      art: svg(DB, `${board()}<g transform="translate(${DX(3)},${DY(2)})">${man(false)}${vanish(0.5, 3.4)}</g>
        <g>${path([[3, 4], [3, 4], [1, 2], [1, 2]], '0;.25;.5;1', 3.4)}${man(true, true)}</g>
        ${badge(160, 108, 'YOU WIN', '#c8ff3d', '#1a1a1f', appear(0.55, 3.4))}`) },
  ],
  rules: [
    { h: 'Setup', items: ['International draughts: 10×10 board, played on the 50 dark squares.', 'Each player has 20 men. White sits at the bottom and moves first.'] },
    { h: 'Moving', items: ['A man moves one square diagonally forward to an empty square.', 'A king moves any number of empty squares along a diagonal, forwards or backwards.'] },
    { h: 'Capturing', items: [
      'Jump diagonally over an opponent piece onto the empty square right behind it (a king may land on any empty square beyond).',
      'Men capture forwards and backwards.', 'If you can capture, you must. If more than one capture is possible, you must take the line that captures the most pieces.',
      'Keep jumping in the same turn while you can. Captured pieces are removed after the whole jump, and a piece can only be jumped once.'] },
    { h: 'Kings', items: ['A man that ends its turn on the far row becomes a king.', 'A man that only passes through the far row during a capture does not become a king.'] },
    { h: 'End of the game', items: [
      'You win when your opponent has no pieces left or no legal move.', 'You also win if their clock runs out, or if they resign.',
      'Draws: 25 moves each with only kings and no capture; a lone king against three pieces after 16 moves each; against two after 5.'] },
    { h: 'Time', items: ['Each player has a clock (3+2, 5+3 or 10+5: minutes + seconds added per move). It only runs on your turn.'] },
  ],
};

// ---------- 4 in a row ----------
const CX = (c) => 70 + c * 30, CY = (r) => 30 + r * 30;
const c4 = (discs = '') => `<rect x="55" y="15" width="210" height="180" rx="14" fill="#2552c9"/>
  ${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => `<circle cx="${CX(c)}" cy="${CY(r)}" r="11" fill="#0b1230"/>`).join('')).join('')}${discs}`;
const disc = (r, c, red, extra = '') => `<circle cx="${CX(c)}" cy="${CY(r)}" r="11" fill="${red ? '#e3262e' : '#f5c518'}">${extra}</circle>`;
const drop = (r, c, red, from, to, dur) => `<circle cx="${CX(c)}" r="11" fill="${red ? '#e3262e' : '#f5c518'}">${an('cy', `-14;-14;${CY(r)};${CY(r)}`, `0;${from};${to};1`, dur)}</circle>`;

const connect4 = {
  slides: [
    { title: 'Drop a disc', text: 'Pick a column. Your disc falls to the lowest free space.',
      art: svg('#0b1230', c4(`${disc(5, 2, false)}${drop(5, 3, true, 0.2, 0.45, 2.8)}`)) },
    { title: 'Take turns', text: 'Red goes first, then yellow, one disc each.',
      art: svg('#0b1230', c4(`${disc(5, 3, true)}${drop(4, 3, false, 0.15, 0.35, 3.4)}${drop(5, 4, true, 0.55, 0.75, 3.4)}`)) },
    { title: 'Four in a line', text: 'Line up four of your discs: across, up and down, or diagonally.',
      art: svg('#0b1230', c4(`${disc(5, 0, true)}${disc(5, 1, false)}${disc(4, 1, true)}${disc(5, 2, false)}${disc(4, 2, false)}${disc(3, 2, true)}${disc(5, 3, false)}${disc(4, 3, true)}${disc(3, 3, false)}
        ${drop(2, 3, true, 0.15, 0.4, 3.4)}
        <line x1="${CX(0)}" y1="${CY(5)}" x2="${CX(3)}" y2="${CY(2)}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0">${appear(0.45, 3.4)}</line>`)) },
    { title: 'Block them', text: 'Watch your opponent: when they have three in a line, block the fourth spot.',
      art: svg('#0b1230', c4(`${disc(5, 1, false)}${disc(5, 2, false)}${disc(5, 3, false)}${disc(4, 2, true)}${drop(5, 4, true, 0.2, 0.42, 3.2)}
        ${badge(160, 14, 'Blocked!', '#c8ff3d', '#0b1230', appear(0.45, 3.2))}`)) },
    { title: 'Watch the clock', text: 'Your clock only runs on your turn. Run out of time and you lose. A full board with no four is a draw.',
      art: svg('#0b1230', `<circle cx="160" cy="100" r="62" fill="#14204a" stroke="#2552c9" stroke-width="8"/>
        <circle cx="160" cy="100" r="62" fill="none" stroke="#e3262e" stroke-width="8" stroke-dasharray="390" transform="rotate(-90 160 100)">${an('stroke-dashoffset', '0;390', '0;1', 4)}</circle>
        <line x1="160" y1="100" x2="160" y2="56" stroke="#fff" stroke-width="5" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="0 160 100;360 160 100" dur="4s" repeatCount="indefinite"/></line>
        ${label(160, 180, '1 min or 3 min each', '#fff', 13)}`) },
  ],
  rules: [
    { h: 'The board', items: ['7 columns, 6 rows. Red moves first.'] },
    { h: 'Playing', items: ['On your turn drop one disc into any column that is not full. It falls to the lowest empty space.'] },
    { h: 'Winning', items: ['The first player with four discs in a row (across, up and down, or diagonally) wins.', 'If the board fills up with no four in a row, it is a draw.', 'If your clock runs out, you lose. You can also resign.'] },
    { h: 'Time', items: ['1 minute or 3 minutes in total per player for the whole game.'] },
  ],
};

// ---------- whot ----------
const SHAPES = {
  circle: '<circle cx="0" cy="4" r="11" fill="#8c1b2f"/>',
  triangle: '<polygon points="0,-8 12,14 -12,14" fill="#8c1b2f"/>',
  cross: '<path d="M-4 -8h8v8h8v8h-8v8h-8v-8h-8v-8h8z" fill="#8c1b2f"/>',
  square: '<rect x="-10" y="-6" width="20" height="20" fill="#8c1b2f"/>',
  star: '<path d="M0 -9l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L0 7.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill="#8c1b2f"/>',
  whot: `<text x="0" y="9" text-anchor="middle" font-size="11" font-weight="900" fill="#8c1b2f" ${F}>WHOT</text>`,
};
const wc = (n, shape) => `<rect x="-20" y="-28" width="40" height="56" rx="6" fill="#fffaf0" stroke="#e9d9c0"/>${SHAPES[shape]}<text x="-15" y="-15" font-size="10" font-weight="900" fill="#8c1b2f" ${F}>${n}</text>`;
const back = '<rect x="-20" y="-28" width="40" height="56" rx="6" fill="#8c1b2f" stroke="#fffaf0" stroke-width="3"/>';
const place = (x, y, inner, extra = '') => `<g transform="translate(${x},${y})">${extra}${inner}</g>`;
const fly = (values, times, dur, inner) => `<g>${move(values, times, dur)}${inner}</g>`;
const WB = '#5a1825';
const table = (pile = ['7', 'circle'], market = true) => `${market ? place(70, 100, back) + label(70, 145, 'Market', '#e8b9c1', 11) : ''}${place(160, 100, wc(...pile))}`;
const seat = (x, y, name) => `${place(x, y, back)}${label(x, y + 44, name, '#ffe9ec', 11)}`;

const whot = {
  slides: [
    { title: 'Match the top card', text: 'Play a card with the same shape or the same number as the top card.',
      art: svg(WB, `${table(['7', 'circle'])}${place(250, 60, wc('3', 'triangle'))}${fly('160,170;160,170;160,100;160,100', '0;.25;.5;1', 3, wc('3', 'circle'))}
        ${label(250, 130, 'circle on circle ✓', '#c8ff3d', 12)}`) },
    { title: 'Go to market', text: 'No card that matches? Go to market: take one card and your turn ends.',
      art: svg(WB, `${table(['7', 'circle'])}${fly('70,100;70,100;160,175;160,175', '0;.25;.55;1', 3, back)}${label(250, 105, 'No match', '#ffb3c1', 13)}`) },
    { title: '1 · Hold on', text: 'Everyone holds and you play again straight away.',
      art: svg(WB, `${table(['7', 'circle'])}${seat(250, 45, 'Them')}${fly('160,170;160,170;160,100;160,100', '0;.15;.35;1', 4, wc('1', 'circle'))}
        ${fly('200,170;200,170;200,170;160,100;160,100', '0;.15;.6;.8;1', 4, wc('3', 'circle'))}
        ${badge(250, 110, 'Hold on!', '#c8ff3d', '#3a0d16', appear(0.36, 4))}`) },
    { title: '8 · Suspension', text: 'The next player misses their turn.',
      art: svg(WB, `${table(['7', 'circle'])}${seat(250, 45, 'Next')}${seat(70, 45, 'After')}${fly('160,170;160,170;160,100;160,100', '0;.2;.4;1', 3.4, wc('8', 'circle'))}
        ${badge(250, 105, 'Skipped', '#ff8da1', '#3a0d16', appear(0.45, 3.4))}`) },
    { title: '2 · Pick two, 5 · Pick three', text: 'The next player picks 2 (or 3), unless they block it with the same number. A block cancels it. Before a game you can choose to make 5 a plain card instead.',
      art: svg(WB, `${table(['7', 'circle'])}${seat(250, 45, 'Them')}${fly('160,170;160,170;160,100;160,100', '0;.1;.28;1', 4.4, wc('2', 'circle'))}
        ${badge(250, 105, 'Pick 2', '#ff8da1', '#3a0d16', appear(0.3, 4.4, 0.55))}
        ${fly('250,45;250,45;250,45;168,96;168,96', '0;.1;.55;.72;1', 4.4, wc('2', 'star'))}
        ${badge(160, 30, 'Blocked!', '#c8ff3d', '#3a0d16', appear(0.74, 4.4))}`) },
    { title: '14 · General market', text: 'Everyone else takes one card from the market, and you play again.',
      art: svg(WB, `${table(['7', 'circle'])}${seat(250, 45, 'P2')}${seat(250, 150, 'P3')}${fly('160,170;160,170;160,100;160,100', '0;.1;.3;1', 3.6, wc('14', 'circle'))}
        ${fly('70,100;70,100;250,45;250,45', '0;.4;.6;1', 3.6, back)}${fly('70,100;70,100;250,150;250,150', '0;.5;.7;1', 3.6, back)}`) },
    { title: '20 · Whot', text: 'Whot is wild: play it on anything and name the shape the next player must play.',
      art: svg(WB, `${table(['7', 'circle'])}${fly('160,170;160,170;160,100;160,100', '0;.15;.35;1', 3.4, wc('20', 'whot'))}
        <g opacity="0">${appear(0.42, 3.4)}<rect x="200" y="60" width="96" height="40" rx="20" fill="#fff"/>${place(222, 78, SHAPES.star)}${label(262, 85, 'Star!', '#8c1b2f', 14)}</g>`) },
    { title: 'Check up', text: 'First to play their last card wins. Your last card can’t be an action card (1, 2, 5, 8, 14 or 20). If the market runs out, the lowest total wins (stars count double).',
      art: svg(WB, `${table(['7', 'circle'])}${place(70, 100, wc('2', 'circle'))}<line x1="48" y1="70" x2="92" y2="130" stroke="#ff5c7a" stroke-width="5"/>
        ${fly('250,170;250,170;160,100;160,100', '0;.25;.5;1', 3.4, wc('4', 'circle'))}
        ${badge(160, 30, 'CHECK UP!', '#c8ff3d', '#3a0d16', appear(0.52, 3.4))}`) },
  ],
  rules: [
    { h: 'The cards', items: ['54 cards in five shapes: circle, triangle, cross, square and star, plus five Whot 20s.', 'Everyone gets the same number of cards (5, or 3 in Quick). The rest is the market; one card starts the pile.'] },
    { h: 'Your turn', items: ['Play one card that matches the top card by shape or number, or go to market (take one card).', 'After a Whot, play the shape that was named (or another Whot).'] },
    { h: 'Action cards', items: [
      '1 Hold on: everyone holds and you play again.', '8 Suspension: the next player misses their turn.',
      '2 Pick two / 5 Pick three: the next player picks 2 or 3 from the market. They can block it by playing the same number (a 2 on a 2, a 5 on a 5). A block cancels the pick: it is not added up and not passed to the next player.',
      'House rule, chosen under Card 5 before you play: with "Plain card", a 5 has no effect and you can finish on it.',
      '14 General market: every other player picks one card, then you play again.', '20 Whot: wild. Name the next shape.'] },
    { h: 'Winning', items: [
      'The first player to play their last card wins (check up).', 'Your last card must be a plain card. You can’t finish on 1, 2, 5, 8, 14 or 20: go to market instead. (5 is fine when it is set to be a plain card.)',
      'If the market runs out, everyone counts their cards: the lowest total wins (stars count double). Equal lowest = draw.'] },
    { h: 'Time', items: ['You have a short time for each turn. If it runs out, you go to market (or take the pick) automatically.'] },
  ],
};

// ---------- jackpot ----------
const JB = '#101a3d';
const star = (fill = '#23306b') => `<path d="M0 -10l3.5 7.2 8 1.1-5.8 5.6 1.4 8L0 8.2l-7.1 3.7 1.4-8-5.8-5.6 8-1.1z" fill="${fill}"/>`;
const jc = (inner, glow = false) => `<rect x="-17" y="-24" width="34" height="48" rx="6" fill="#f6f8ff" ${glow ? 'stroke="#ffe066" stroke-width="3"' : ''}/>${inner}`;
const jback = '<rect x="-17" y="-24" width="34" height="48" rx="6" fill="#2a3a7a" stroke="#f6f8ff" stroke-width="2.5"/>';
const SEATS = [[160, 168, 'You', 'A'], [262, 100, 'Opp', 'B'], [160, 32, 'Partner', 'A'], [58, 100, 'Opp', 'B']];
const seats = (extra = {}) => SEATS.map(([x, y, n, t], i) => `<g transform="translate(${x},${y})"><circle r="20" fill="${t === 'A' ? '#c8ff3d' : '#ff8fa3'}"/>
  ${label(0, 5, extra[i] || n[0], '#101a3d', 13)}</g>`).join('');

const jackpot = {
  slides: [
    { title: 'Teams of two', text: 'Partners sit apart, so you never pass cards to each other. 4, 6 or 8 players.',
      art: svg(JB, `${seats({ 0: 'A', 1: 'B', 2: 'A', 3: 'B' })}<line x1="160" y1="146" x2="160" y2="54" stroke="#c8ff3d" stroke-width="3" stroke-dasharray="6 6">${an('stroke-dashoffset', '0;-24', '0;1', 1)}</line>
        <line x1="82" y1="100" x2="238" y2="100" stroke="#ff8fa3" stroke-width="3" stroke-dasharray="6 6">${an('stroke-dashoffset', '0;-24', '0;1', 1)}</line>`) },
    { title: 'Pass one at a time', text: 'Only the player holding 5 cards passes one on to the next player, turn by turn round the table.',
      art: svg(JB, `${seats()}${[[160, 168, 262, 100], [262, 100, 160, 32], [160, 32, 58, 100], [58, 100, 160, 168]].map(([a, b, c, d]) => {
          const i = (x, y) => [x + (160 - x) * 0.45, y + (100 - y) * 0.45]; // start and land just inside each seat
          const [x1, y1] = i(a, b), [x2, y2] = i(c, d);
          return fly(`${x1},${y1};${x1},${y1};${x2},${y2};${x2},${y2}`, '0;.2;.6;1', 3, jback);
        }).join('')}`) },
    { title: 'Collect four of a kind', text: 'A normal deck of cards. Your goal: four of the same number (four Kings) or four of the same shape (four ♥).',
      art: svg(JB, `${['♠', '♥', '♦', '♣'].map((su, i) => `<g transform="translate(${88 + i * 48},100)" opacity="0">${appear(0.1 + i * 0.15, 3.6)}${jc(`<text x="-11" y="-6" font-size="13" font-weight="900" fill="${i % 3 ? '#d22d47' : '#15171c'}">K</text><text y="14" text-anchor="middle" font-size="20" fill="${i % 3 ? '#d22d47' : '#15171c'}">${su}</text>`, true)}</g>`).join('')}
        ${label(160, 170, 'Four Kings!', '#ffe066', 16)}`) },
    { title: 'Send your secret signal', text: 'Your team picks a secret gesture in the game. Holding four? Send it, without the others noticing.',
      art: svg(JB, `${seats({ 0: '🙂', 2: '🙂' })}<g transform="translate(160,168)" opacity="0">${appear(0.3, 3.6)}<circle r="22" fill="#c8ff3d"/><text y="8" text-anchor="middle" font-size="22">🥱</text></g>
        <g opacity="0">${appear(0.6, 3.6)}<rect x="176" y="18" width="110" height="28" rx="14" fill="#fff"/>${label(231, 37, 'That’s our sign!', '#101a3d', 11)}</g>`) },
    { title: 'Partner calls JACKPOT!', text: 'Your partner must call Jackpot within 20 seconds of your signal. You can’t call it for yourself.',
      art: svg(JB, `${seats()}<g opacity="0">${appear(0.25, 3.6)}<rect x="95" y="80" width="130" height="40" rx="20" fill="#f2b705"/>${label(160, 107, 'JACKPOT!', '#3a2a00', 18)}</g>
        ${badge(160, 150, 'Team A +1', '#c8ff3d', '#101a3d', appear(0.6, 3.6))}`) },
    { title: 'Suspect them', text: 'See an opponent signalling? Suspect them. Right: their hand is thrown away. Wrong: your team loses a point.',
      art: svg(JB, `${seats({ 1: '👀' })}<line x1="160" y1="148" x2="244" y2="110" stroke="#ff5c7a" stroke-width="4" stroke-dasharray="200" stroke-dashoffset="200">${an('stroke-dashoffset', '200;200;0;0', '0;.2;.45;1', 3.6)}</line>
        ${badge(262, 150, 'Caught!', '#ff5c7a', '#fff', appear(0.5, 3.6))}`) },
    { title: 'First to 2 wins', text: 'The first team to score 2 Jackpots wins the match.',
      art: svg(JB, `${label(110, 110, 'A', '#c8ff3d', 40)}${label(210, 110, 'B', '#ff8fa3', 40)}${label(110, 150, '2', '#fff', 28)}${label(210, 150, '1', '#fff', 28)}
        <text x="160" y="70" text-anchor="middle" font-size="38" opacity="0">🏆${appear(0.3, 3)}</text>`) },
  ],
  rules: [
    { h: 'Teams and seats', items: ['4, 6 or 8 players in teams of two. Seats alternate teams, so partners never pass to each other.', 'Each team gets a secret signal (a gesture) that only the two partners know.'] },
    { h: 'Passing', items: ['Everyone holds 4 cards. The starting player draws a fifth from the market, so only one player ever holds 5.', 'Turn by turn round the table, the player holding 5 passes one card of their choice to the next player, who then holds 5 and passes one on. You have 12 seconds to pass.', 'A card that every player at the table has passed on is a card nobody wants. The moment the last player passes it, the game takes it to the market by itself and the next player gets a new card instead, so the same few cards can never keep going round. If you are handed a card everyone else has already passed, you can also change it at the market yourself, then pass.'] },
    { h: 'Jackpot', items: [
      'Get four cards of the same number (four Kings, four 7s…) or the same shape (four ♥, four ♠…), then send your team’s signal in the game.', 'Your PARTNER calls Jackpot. It counts only if you really hold four alike and sent the signal in the last 20 seconds.',
      'A correct call scores 1 point for your team. A wrong call costs your team 1 point.', 'Signals sent outside the game (texts, calls) never count.'] },
    { h: 'Suspect', items: ['Anyone can suspect an opponent. If they hold four alike, their hand is thrown away and they get four new cards.', 'A wrong suspicion costs your team 1 point.'] },
    { h: 'Winning', items: ['The first team to 2 points wins.'] },
  ],
};

// ---------- blackjack ----------
const BB = '#145232';
const pc = (rank, suit, red = false) => `<rect x="-20" y="-28" width="40" height="56" rx="6" fill="#fff"/><text x="-15" y="-12" font-size="13" font-weight="900" ${F} fill="${red ? '#d22d47' : '#15171c'}">${rank}</text>
  <text x="2" y="20" text-anchor="middle" font-size="20" fill="${red ? '#d22d47' : '#15171c'}">${suit}</text>`;
const pback = '<rect x="-20" y="-28" width="40" height="56" rx="6" fill="#24304f" stroke="#fff" stroke-width="3"/>';
const deal = (x, y, inner, t, dur) => fly(`260,-40;260,-40;${x},${y};${x},${y}`, `0;${t};${Math.min(t + 0.15, 0.95)};1`, dur, inner);

const blackjack = {
  slides: [
    { title: 'You both play at once', text: 'No dealer: you and your opponent each play your own hand at the same time. You only see their first card.',
      art: svg(BB, `${place(140, 50, pc('9', '♣'))}${place(166, 50, pback)}${label(250, 55, 'Them', '#d9f5e5', 13)}
        ${deal(140, 148, pc('K', '♥', true), 0.1, 3)}${deal(166, 148, pc('7', '♠'), 0.35, 3)}${label(250, 153, 'You', '#d9f5e5', 13)}`) },
    { title: 'Card values', text: '2 to 10 are worth their number. J, Q and K are worth 10. An Ace is 1 or 11, whichever helps you.',
      art: svg(BB, `${place(70, 90, pc('7', '♦', true))}${place(140, 90, pc('Q', '♣'))}${place(210, 90, pc('A', '♠'))}${place(262, 90, pc('A', '♥', true))}
        ${label(70, 145, '7', '#fff', 14)}${label(140, 145, '10', '#fff', 14)}${label(236, 145, '1 or 11', '#c8ff3d', 14)}`) },
    { title: 'Hit or stand', text: 'Hit to take another card. Stand to keep what you have.',
      art: svg(BB, `${place(110, 100, pc('9', '♣'))}${place(136, 100, pc('7', '♦', true))}${deal(162, 100, pc('5', '♠'), 0.35, 3.4)}
        ${badge(240, 70, 'Hit', '#c8ff3d', '#0d2c1e')}${label(240, 130, '16 → 21!', '#fff', 16)}`) },
    { title: 'Double down', text: 'On your first two cards: take exactly one more card and the round counts double.',
      art: svg(BB, `${place(110, 100, pc('6', '♥', true))}${place(136, 100, pc('5', '♣'))}${deal(170, 100, `<g transform="rotate(90)">${pc('10', '♠')}</g>`, 0.35, 3.4)}
        ${badge(250, 80, '×2', '#f2b705', '#3a2a00')}${label(250, 130, '11 → 21', '#fff', 15)}`) },
    { title: 'Split a pair', text: 'Two cards of the same rank? Split them into two hands and play both. Split aces get one card each.',
      art: svg(BB, `${fly('140,100;140,100;95,100;95,100', '0;.2;.45;1', 3.6, pc('8', '♠'))}${fly('166,100;166,100;215,100;215,100', '0;.2;.45;1', 3.6, pc('8', '♥', true))}
        ${deal(121, 100, pc('3', '♦', true), 0.55, 3.6)}${deal(241, 100, pc('K', '♣'), 0.7, 3.6)}`) },
    { title: 'Bust and Blackjack', text: 'Over 21 is a bust and loses the round. A two-card 21 (Blackjack) beats any other 21.',
      art: svg(BB, `${place(70, 80, pc('10', '♣'))}${place(96, 80, pc('8', '♦', true))}${place(122, 80, pc('5', '♠'))}${badge(96, 140, 'BUST 23', '#ff5c7a', '#fff')}
        ${place(220, 80, pc('A', '♠'))}${place(246, 80, pc('K', '♥', true))}${badge(233, 140, 'BLACKJACK', '#c8ff3d', '#0d2c1e', appear(0.3, 3))}`) },
    { title: 'Win the match', text: 'Each round: win +1, lose −1, tie 0 (doubled hands count twice). Most points after all rounds wins.',
      art: svg(BB, `${['+1', '−1', '+2'].map((t, i) => `<g opacity="0">${appear(0.15 + i * 0.2, 3.6)}${badge(90 + i * 70, 90, `R${i + 1} ${t}`, t.startsWith('+') ? '#c8ff3d' : '#ff8da1', '#0d2c1e')}</g>`).join('')}
        <g opacity="0">${appear(0.75, 3.6)}${label(160, 150, 'Total +2: you win', '#fff', 16)}</g>`) },
  ],
  rules: [
    { h: 'The idea', items: ['Blackjack 1v1, no dealer. Both players play their own hand at the same time; closest to 21 without going over wins the round.', 'A match is 3 or 5 rounds. Each round both players get a freshly shuffled deck and two cards.'] },
    { h: 'What you see', items: ['Your own cards, and only the first card of each of your opponent’s hands, until the round is revealed.'] },
    { h: 'Your choices', items: [
      'Hit: take a card. Stand: stop.', 'Double: on your first two cards only, take exactly one more card; the hand counts twice.',
      'Split: with two cards of the same rank, play them as two separate hands. Split aces get one card each.', 'You have 25 seconds per decision; if time runs out you stand.'] },
    { h: 'Scoring', items: [
      'Card values: 2–10 as shown, J/Q/K = 10, Ace = 1 or 11.', 'Over 21 is a bust. If both bust, it’s a tie.',
      'A natural 21 (two cards, not after a split) beats any other 21. If everyone is dealt one at once, fresh cards are dealt.', 'Every one of your hands is compared with every one of theirs: win +1, lose −1, tie 0, times 2 for each doubled hand.',
      'Most points after all rounds wins the match; equal points is a draw.'] },
  ],
};

// ---------- word hunt ----------
const WGB = '#1f4a1e';
const grid = (x, y, size, letters, lit = []) => letters.split('').map((l, i) => `<g transform="translate(${x + (i % 4) * size},${y + Math.floor(i / 4) * size})">
  <rect width="${size - 4}" height="${size - 4}" rx="${size / 6}" fill="${lit.includes(i) ? '#c8ff3d' : '#fdf3d6'}"/>
  <text x="${(size - 4) / 2}" y="${size * 0.62}" text-anchor="middle" font-size="${size * 0.5}" font-weight="900" ${F} fill="#1f3a12">${l}</text></g>`).join('');
const LET = 'TOADRSEILNMGPHUC';
const wordhunt = {
  slides: [
    { title: 'Same letters for both', text: 'You and your opponent get the same 4×4 letters and 80 seconds.',
      art: svg(WGB, `${grid(30, 34, 30, LET)}${grid(170, 34, 30, LET)}${label(88, 170, 'You', '#e8ffe0', 13)}${label(228, 170, 'Them', '#e8ffe0', 13)}${label(160, 22, '⏱ 80s', '#c8ff3d', 14)}`) },
    { title: 'Swipe to spell', text: 'Slide your finger through touching letters, sideways or diagonally, then let go.',
      art: svg(WGB, `${grid(90, 22, 40, LET)}<polyline points="108,40 148,40 188,40 228,80" fill="none" stroke="#c8ff3d" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".8" stroke-dasharray="180" stroke-dashoffset="180">${an('stroke-dashoffset', '180;180;0;0', '0;.15;.6;1', 3.4)}</polyline>
        <g opacity="0">${appear(0.62, 3.4)}${label(50, 100, 'TOAD', '#fff', 18)}${label(50, 122, '+400', '#c8ff3d', 14)}</g>`) },
    { title: 'Word rules', text: 'Real English words of 3 letters or more. Each tile once per word, and each word counts once.',
      art: svg(WGB, `${label(160, 70, 'TOE ✓', '#c8ff3d', 26)}${label(160, 120, 'TOT ✗  (one T)', '#ffb3c1', 20)}${label(160, 165, 'XQZ ✗', '#ffb3c1', 20)}`) },
    { title: 'Longer words score more', text: '3 letters 100, 4 letters 400, 5 letters 800, 6 letters 1400, 7 letters 1800, 8+ letters 2200 and up.',
      art: svg(WGB, `${[[3, 100], [4, 400], [5, 800], [6, 1400], [7, 1800], [8, 2200]].map(([n, p], i) => `<rect x="${42 + i * 42}" y="${170 - p / 15}" width="30" height="${p / 15}" rx="5" fill="#c8ff3d">
        ${an('height', `0;${p / 15};${p / 15}`, '0;.4;1', 3)}${an('y', `170;${170 - p / 15};${170 - p / 15}`, '0;.4;1', 3)}</rect>${label(57 + i * 42, 188, n, '#e8ffe0', 12)}`).join('')}`) },
    { title: 'Most points wins', text: 'When the 80 seconds are up, the highest score wins.',
      art: svg(WGB, `${label(100, 90, 'You', '#e8ffe0', 14)}${label(220, 90, 'Them', '#e8ffe0', 14)}${label(100, 135, '3,600', '#c8ff3d', 28)}${label(220, 135, '2,900', '#fff', 28)}
        <text x="100" y="60" text-anchor="middle" font-size="30" opacity="0">🏆${appear(0.4, 3)}</text>`) },
  ],
  rules: [
    { h: 'The game', items: ['Both players get the same 4×4 grid of letters and 80 seconds.'] },
    { h: 'Making words', items: ['Swipe through touching letters: sideways, up and down, or diagonally.', 'Each tile can be used once per word. Words must be 3 letters or longer and in the English dictionary.', 'Each word scores once for you (your opponent can find the same word too).'] },
    { h: 'Points', items: ['3 letters: 100 · 4: 400 · 5: 800 · 6: 1400 · 7: 1800 · 8: 2200, then +400 for every extra letter.'] },
    { h: 'Winning', items: ['Highest score when time runs out wins. Equal scores is a draw.'] },
  ],
};

// ---------- archery ----------
const AB = '#9fd2ff';
const target = (x = 200, y = 100, r = 70) => `<rect y="140" width="320" height="60" fill="#5a9a3f"/>${['#f4f4f4', '#1d1d1d', '#2f7de1', '#e2343b', '#f2c418'].map((c, i) => `<circle cx="${x}" cy="${y}" r="${r - i * (r / 5)}" fill="${c}"/>`).join('')}`;
const arrow = '<line x1="-34" y1="0" x2="6" y2="0" stroke="#5a3a22" stroke-width="3"/><polygon points="6,-4 14,0 6,4" fill="#333"/><path d="M-34 0l-6-5M-34 0l-6 5" stroke="#c8ff3d" stroke-width="3"/>';
const wind = (x, y) => `<g transform="translate(${x},${y})"><line x1="0" y1="0" x2="44" y2="0" stroke="#0b2340" stroke-width="4"/><polygon points="44,-7 56,0 44,7" fill="#0b2340"/>${label(28, -10, 'wind', '#0b2340', 11)}</g>`;
const archery = {
  slides: [
    { title: 'Same wind, same time', text: 'You both shoot one arrow each end, with the same wind.',
      art: svg(AB, `${target()}${wind(30, 30)}${fly('20,90;20,90;188,92;188,92', '0;.2;.5;1', 3, arrow)}${fly('20,120;20,120;212,112;212,112', '0;.3;.6;1', 3, arrow.replace('#c8ff3d', '#ff8fa3'))}`) },
    { title: 'Draw and aim', text: 'Press and hold on the target to draw your bow. Move to aim, let go to shoot.',
      art: svg(AB, `${target()}<circle cx="200" cy="100" r="9" fill="none" stroke="#fff" stroke-width="3">${an('cx', '150;200;200', '0;.5;1', 3)}</circle>
        <rect x="30" y="170" width="100" height="10" rx="5" fill="#fff" opacity=".6"/><rect x="30" y="170" width="100" height="10" rx="5" fill="#c8ff3d">${an('width', '0;100;100', '0;.6;1', 3)}</rect>${label(80, 162, 'drawing…', '#0b2340', 11)}`) },
    { title: 'Aim into the wind', text: 'The wind pushes your arrow while it flies. Aim a little into it.',
      art: svg(AB, `${target()}${wind(30, 30)}<circle cx="180" cy="100" r="9" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 3"/>
        ${fly('20,100;20,100;198,100;198,100', '0;.25;.6;1', 3, arrow)}${label(150, 190, 'aim left → lands centre', '#0b2340', 12)}`) },
    { title: 'Steady the sway', text: 'Your sight sways while you hold. Let go as it crosses the middle.',
      art: svg(AB, `${target()}<circle r="9" fill="none" stroke="#fff" stroke-width="3"><animateMotion dur="2.4s" repeatCount="indefinite" path="M200,100 C230,70 230,130 200,100 C170,70 170,130 200,100"/></circle>
        ${label(80, 70, 'release', '#0b2340', 13)}${label(80, 90, 'on the gold', '#0b2340', 13)}`) },
    { title: 'Score', text: 'Gold scores 10, then 9, 8 and down to 1 at the edge. Most points after all arrows wins.',
      art: svg(AB, `${target(160, 100, 80)}${[10, 8, 6, 4, 2].map((n, i) => label(160, 106 - i * 16, n, i === 1 ? '#fff' : '#0b2340', 11)).join('')}`) },
  ],
  rules: [
    { h: 'Ends', items: ['A match is 5 arrows (or 3 in Quick). Each end, both players shoot one arrow with the same wind.'] },
    { h: 'Shooting', items: ['Press and hold on the target to draw the bow, move to aim, and let go to shoot.', 'Your sight sways while you hold the bow. The arrow lands where the sight was when you let go, pushed by the wind, plus a tiny random hand shake.'] },
    { h: 'Scoring', items: ['Rings score 10 (gold centre) down to 1 at the edge; a miss scores 0.', 'Most points after all arrows wins. Equal points is a draw.'] },
  ],
};


// ---------- chess ----------
const KX = (c) => 90 + c * 20, KY = (r) => 20 + r * 20;
const kboard = () => [0, 1, 2, 3, 4, 5, 6, 7].map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) =>
  `<rect x="${80 + c * 20}" y="${10 + r * 20}" width="20" height="20" fill="${(r + c) % 2 ? '#769656' : '#eeeed2'}"/>`).join('')).join('');
const kp = (glyph, white) => `<text y="7" text-anchor="middle" font-size="19" fill="${white ? '#fff' : '#222'}" stroke="${white ? '#222' : '#000'}" stroke-width="${white ? 0.9 : 0.5}" font-family="Segoe UI Symbol,Apple Symbols,DejaVu Sans,serif">${glyph}&#xFE0E;</text>`;
const kat = (r, c, glyph, white, extra = '') => `<g transform="translate(${KX(c)},${KY(r)})">${extra}${kp(glyph, white)}</g>`;
const kpath = (cells, times, dur) => move(cells.map(([r, c]) => `${KX(c)},${KY(r)}`).join(';'), times, dur);
const CB = '#1d2b1c';
const chess = {
  slides: [
    { title: 'Checkmate wins', text: 'Attack the enemy king so it has no escape: that’s checkmate, and you win.',
      art: svg(CB, `${kboard()}${kat(0, 6, '♚', false)}${kat(1, 5, '♟', false)}${kat(1, 6, '♟', false)}${kat(1, 7, '♟', false)}
        <g>${kpath([[7, 3], [7, 3], [0, 3], [0, 3]], '0;.25;.5;1', 3.4)}${kp('♜', true)}</g>
        ${badge(160, 104, 'CHECKMATE', '#c8ff3d', '#1d2b1c', appear(0.55, 3.4))}`) },
    { title: 'How the pieces move', text: 'Rooks move in straight lines, bishops diagonally, the queen both ways, the king one square.',
      art: svg(CB, `${kboard()}${kat(4, 3, '♛', true)}${[[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].map(([dr, dc], i) =>
        `<line x1="${KX(3)}" y1="${KY(4)}" x2="${KX(3 + dc * 4)}" y2="${KY(4 + dr * 4)}" stroke="#1475e1" stroke-width="4" stroke-linecap="round" opacity="0">${appear(0.08 * i, 3.2)}</line>`).join('')}
        ${kat(4, 3, '♛', true)}`) },
    { title: 'Knights jump', text: 'The knight moves in an L: two squares one way, one square to the side. It can jump over pieces.',
      art: svg(CB, `${kboard()}${kat(6, 1, '♙', true)}${kat(6, 2, '♙', true)}${kat(6, 3, '♙', true)}
        <g>${kpath([[7, 1], [7, 1], [5, 2], [5, 2]], '0;.3;.6;1', 3)}${kp('♞', true)}</g>`) },
    { title: 'Pawns', text: 'Pawns move forward one square (two on their first move) and capture diagonally. Reach the far side and become a queen.',
      art: svg(CB, `${kboard()}<g transform="translate(${KX(4)},${KY(1)})">${kp('♜', false)}${vanish(0.4, 3.6)}</g>
        <g>${kpath([[2, 3], [2, 3], [1, 4], [1, 4], [0, 4], [0, 4]], '0;.2;.38;.55;.7;1', 3.6)}${kp('♟', true)}</g>
        ${badge(160, 196, 'Pawn → Queen', '#c8ff3d', '#1d2b1c', appear(0.72, 3.6))}`) },
    { title: 'Castling', text: 'Once a game, the king can move two squares toward a rook, and the rook jumps over it. Neither may have moved, and the king can’t be in check.',
      art: svg(CB, `${kboard()}<g>${kpath([[7, 4], [7, 4], [7, 6], [7, 6]], '0;.25;.5;1', 3.4)}${kp('♚', true)}</g>
        <g>${kpath([[7, 7], [7, 7], [7, 7], [7, 5], [7, 5]], '0;.25;.5;.7;1', 3.4)}${kp('♜', true)}</g>`) },
    { title: 'Draws and the clock', text: 'No legal move but not in check is stalemate: a draw. So are repeating a position three times and 50 moves with no capture. Run out of time and you lose.',
      art: svg(CB, `<circle cx="160" cy="95" r="62" fill="#14204a" stroke="#769656" stroke-width="8"/>
        <circle cx="160" cy="95" r="62" fill="none" stroke="#e3262e" stroke-width="8" stroke-dasharray="390" transform="rotate(-90 160 95)">${an('stroke-dashoffset', '0;390', '0;1', 4)}</circle>
        ${label(160, 103, '½ – ½', '#fff', 26)}${label(160, 188, 'Bullet · Blitz · Rapid', '#eeeed2', 13)}`) },
  ],
  rules: [
    { h: 'Goal', items: ['Checkmate the other king: put it in check with no way out. White moves first.'] },
    { h: 'The pieces', items: ['King: one square any way. Queen: any distance straight or diagonal. Rook: straight. Bishop: diagonal. Knight: an L shape, jumping over pieces.',
      'Pawn: one square forward (two from its starting square), captures one square diagonally forward.'] },
    { h: 'Special moves', items: ['Castling: king two squares toward a rook that hasn’t moved, rook to the other side of it. Not out of, through, or into check.',
      'En passant: a pawn that just moved two squares past one of your pawns can be taken as if it moved one, on your next move only.',
      'Promotion: a pawn reaching the last row becomes a queen, rook, bishop or knight (your choice).'] },
    { h: 'Check', items: ['You can never leave your own king in check. If you’re in check, you must get out of it.'] },
    { h: 'End of the game', items: ['Checkmate wins. Resigning or running out of time loses.',
      'Draws: stalemate, the same position three times, 50 moves each without a capture or pawn move, or not enough pieces left to checkmate.'] },
    { h: 'Time', items: ['Bullet 1+0, Blitz 3+2 and 5+3, Rapid 10+5 (minutes + seconds added after each move).'] },
  ],
};

// ---------- ludo ----------
const LB = '#f7f4ec';
const lcell = (x, y, fill = '#fff') => `<rect x="${x}" y="${y}" width="22" height="22" fill="${fill}" stroke="#bbb" stroke-width=".8"/>`;
const lrow = (n, y, fills = {}) => Array.from({ length: n }, (_, i) => lcell(50 + i * 22, y, fills[i] || '#fff')).join('');
const ltok = (col) => `<circle r="9" fill="${col}" stroke="#fff" stroke-width="2.5"/>`;
const ldie = (n) => {
  const P = { 1: [[1, 1]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] }[n];
  return `<rect x="-17" y="-17" width="34" height="34" rx="7" fill="#fff" stroke="#1a2c38" stroke-width="2"/>${P.map(([x, y]) => `<circle cx="${-10 + x * 10}" cy="${-10 + y * 10}" r="3" fill="#1a2c38"/>`).join('')}`;
};
const LX = (i) => 61 + i * 22;
const ludo = {
  slides: [
    { title: 'Roll a 6 to start', text: 'All your tokens start in your yard. Roll a 6 to bring one out onto your start square.',
      art: svg(LB, `<rect x="20" y="40" width="70" height="70" rx="8" fill="#e53935"/><rect x="30" y="50" width="50" height="50" rx="6" fill="#fff"/>
        ${lrow(9, 120, { 0: '#e53935' })}${place(260, 70, ldie(6))}${fly(`55,75;55,75;${LX(0)},131;${LX(0)},131`, '0;.35;.6;1', 3.2, ltok('#e53935'))}`) },
    { title: 'Two dice', text: 'Roll both dice, then use each die on a token, or both dice on one token. Tap a glowing token; if it can move more than one way, pick the number.',
      art: svg(LB, `${lrow(10, 90)}${place(260, 40, ldie(4))}${fly(`${LX(1)},101;${LX(1)},101;${LX(2)},101;${LX(3)},101;${LX(4)},101;${LX(5)},101;${LX(5)},101`, '0;.2;.32;.44;.56;.68;1', 3.2, ltok('#e53935'))}`) },
    { title: 'Capture', text: 'Land on a single opponent token to eat it: it goes back to its yard and your token goes straight home.',
      art: svg(LB, `${lrow(10, 90)}<g transform="translate(${LX(6)},101)">${ltok('#1e88e5')}${vanish(0.55, 3.4)}</g>
        ${fly(`${LX(6)},101;${LX(6)},101;${LX(6)},101;160,180;160,180`, '0;.55;.6;.8;1', 3.4, `<g opacity="0">${appear(0.56, 3.4)}${ltok('#1e88e5')}</g>`)}
        ${fly(`${LX(2)},101;${LX(2)},101;${LX(6)},101;${LX(6)},101`, '0;.2;.55;1', 3.4, ltok('#e53935'))}${badge(160, 40, 'Roll again!', '#c8ff3d', '#1a2c38', appear(0.6, 3.4))}`) },
    { title: 'Safe squares and blocks', text: '★ squares are safe, and start squares too unless the table turned that off before the game. Two of your tokens together make a block that can’t be eaten.',
      art: svg(LB, `${lrow(10, 90, { 3: '#fff8d6' })}<text x="${LX(3)}" y="108" text-anchor="middle" font-size="18" fill="#c9a400">★</text>
        <g transform="translate(${LX(3)},101)">${ltok('#43a047')}</g><g transform="translate(${LX(7) - 5},101)">${ltok('#fbc02d')}</g><g transform="translate(${LX(7) + 5},101)">${ltok('#fbc02d')}</g>
        ${label(LX(3), 140, 'safe', '#1a2c38', 12)}${label(LX(7), 140, 'block', '#1a2c38', 12)}`) },
    { title: 'Get every token home', text: 'After one lap, go up your coloured home column. You need the exact number to finish. Only a double six earns another roll; three in a row lose your turn.',
      art: svg(LB, `${Array.from({ length: 5 }, (_, i) => lcell(70 + i * 30, 90, '#e53935')).join('')}<polygon points="230,80 270,101 230,122" fill="#e53935"/>
        ${fly('81,101;81,101;141,101;201,101;245,101;245,101', '0;.2;.45;.65;.8;1', 3.6, ltok('#e53935'))}${badge(160, 50, 'HOME!', '#c8ff3d', '#1a2c38', appear(0.82, 3.6))}`) },
  ],
  rules: [
    { h: 'Setup', items: ['2 to 4 players, 4 tokens each (2 in Quick). Everyone starts with all tokens in their yard.'] },
    { h: 'Your turn', items: ['Roll two dice (the server rolls them, so it’s fair). Use each die on a token, or add both dice together on one token.', 'A 6 on a die brings a token out onto your start square.', 'A die that can’t be used is skipped. If nothing can move, your turn passes.', 'In “1v1 · 2 yards each” you play two colours (8 tokens) and must bring all of them home.'] },
    { h: 'Extra rolls', items: ['Only a double six gives you another roll.', 'Three double 6s in a row: your turn ends.'] },
    { h: 'Eating', items: ['Land on a single opponent token to eat it: it goes back to its yard and your token goes straight home.', '★ squares are safe. Start squares are safe too, unless the table chose “Start squares: Not safe” before the game. Two tokens of the same colour on one square form a block that can’t be eaten.'] },
    { h: 'Winning', items: ['After going round the board, tokens move up their own home column. You need the exact roll to reach home.', 'The first player with every token home wins.'] },
    { h: 'Time', items: ['20 seconds per roll or move. If time runs out you lose that turn: nobody plays it for you.'] },
  ],
};

// ---------- 8-ball ----------
const PB = '#0f6e43';
const ball = (n, col, stripe = false) => `<circle r="9" fill="${stripe ? '#f8f6ef' : col}"/>${stripe ? `<rect x="-9" y="-4.5" width="18" height="9" fill="${col}"/>` : ''}
  ${n != null ? `<circle r="4" fill="#fff"/><text y="2.6" text-anchor="middle" font-size="6" font-weight="900" ${F} fill="#111">${n}</text>` : ''}`;
const table8 = () => `<rect x="20" y="20" width="280" height="160" rx="14" fill="#5b3416"/><rect x="34" y="34" width="252" height="132" fill="#0f6e43"/>
  ${[[34, 34], [160, 31], [286, 34], [34, 166], [160, 169], [286, 166]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#050505"/>`).join('')}`;
const pool = {
  slides: [
    { title: 'Break', text: 'Place the white ball behind the line and smash the rack. Slide to aim behind the cue, then pull the power cue on the right down and let go.',
      art: svg(PB, `${table8()}${[[210, 100], [226, 91], [226, 109], [242, 82], [242, 100], [242, 118]].map(([x, y], i) =>
        fly(`${x},${y};${x},${y};${x + (i % 3) * 18 + 10},${y + (i - 2.5) * 12};${x + (i % 3) * 18 + 10},${y + (i - 2.5) * 12}`, '0;.35;.6;1', 3, ball(null, ['#f5c518', '#d32f2f', '#1e4fd1', '#2e7d32', '#111', '#f57c00'][i], i % 2 === 1))).join('')}
        ${fly('80,100;80,100;196,100;150,96;150,96', '0;.1;.35;.6;1', 3, ball(null, '#f8f6ef'))}`) },
    { title: 'Solids or stripes', text: 'The first ball you pot after the break decides your group: solids (1–7) or stripes (9–15).',
      art: svg(PB, `${table8()}${place(110, 100, ball(3, '#d32f2f'))}${place(140, 85, ball(5, '#f57c00'))}${place(190, 110, ball(11, '#d32f2f', true))}${place(220, 90, ball(14, '#2e7d32', true))}
        ${label(125, 140, 'Solids', '#fff', 13)}${label(205, 140, 'Stripes', '#fff', 13)}`) },
    { title: 'Pot yours, shoot again', text: 'Pot one of your balls and you keep shooting. Miss and it’s their turn.',
      art: svg(PB, `${table8()}${fly('200,120;200,120;276,158;286,166', '0;.38;.65;.7', 3, ball(3, '#d32f2f'))}${fly('120,80;120,80;192,116;180,110', '0;.1;.38;1', 3, ball(null, '#f8f6ef'))}
        ${badge(160, 60, 'Shoot again!', '#c8ff3d', '#0f3a24', appear(0.7, 3))}`) },
    { title: 'Fouls', text: 'Potting the white, hitting nothing, hitting the wrong group first, or nothing reaching a cushion is a foul: the other player gets ball in hand anywhere.',
      art: svg(PB, `${table8()}${fly('120,140;120,140;280,162;286,166', '0;.2;.55;.6', 3.2, ball(null, '#f8f6ef'))}${badge(160, 80, 'SCRATCH', '#ff5c7a', '#fff', appear(0.6, 3.2))}${label(160, 120, 'Ball in hand →', '#fff', 13)}`) },
    { title: 'Sink the 8 last', text: 'Clear your group, then call a pocket and pot the 8 there to win. Pot the 8 early, in another pocket, or scratch on it, and you lose.',
      art: svg(PB, `${table8()}${fly('160,100;160,100;280,40;286,34', '0;.35;.65;.7', 3.2, ball(8, '#111'))}${badge(160, 140, 'YOU WIN', '#c8ff3d', '#0f3a24', appear(0.72, 3.2))}`) },
  ],
  rules: [
    { h: 'The break', items: ['The breaker places the cue ball behind the head string (the line near their end) and hits the rack. An 8 potted on the break goes back on its spot.'] },
    { h: 'Groups', items: ['The table is open until someone legally pots a ball after the break: that player takes that group (solids 1–7 or stripes 9–15), the other player the other.'] },
    { h: 'Your turn', items: ['Pot one of your own balls without a foul and you shoot again. Otherwise the turn passes.', 'You have 40 seconds per shot.'] },
    { h: 'Fouls', items: ['Potting the cue ball (scratch), hitting no ball, hitting the wrong group (or the 8) first, or no ball reaching a cushion or a pocket after the contact.',
      'After a foul the other player gets ball in hand: they place the cue ball anywhere.'] },
    { h: 'Winning', items: ['Pot the 8 after clearing your group. Before shooting at the 8, tap the pocket you are calling.', 'Potting the 8 before your group is cleared, into a pocket you did not call, or scratching while potting it, loses the game.', 'Running out of time is a foul: the other player gets ball in hand.'] },
  ],
};

// ---------- basketball ----------
const HB = '#22355c';
const bball = '<circle r="14" fill="#e8742a"/><path d="M-14 0h28M0 -14v28" stroke="#4a2205" stroke-width="1.6"/><ellipse rx="8" ry="14" fill="none" stroke="#4a2205" stroke-width="1.6"/>';
const hoop = (x = 160) => `<rect x="${x - 40}" y="22" width="80" height="50" rx="4" fill="#fff"/><rect x="${x - 14}" y="38" width="28" height="22" fill="none" stroke="#e53935" stroke-width="2.5"/>
  <ellipse cx="${x}" cy="76" rx="20" ry="4.5" fill="none" stroke="#f2551d" stroke-width="4"/><path d="M${x - 18} 78l6 22h24l6-22" fill="none" stroke="#fff" stroke-width="1.4"/>`;
const hoopsH = {
  slides: [
    { title: 'Pull back and let go', text: 'Touch the court and pull back, like a catapult: the dots show where the ball starts out. The further you pull, the harder it flies.',
      art: svg(HB, `<rect y="120" width="320" height="80" fill="#c98a4b"/>${hoop()}<path d="M160 190 Q160 150 160 120" stroke="#c8ff3d" stroke-width="5" stroke-linecap="round" fill="none" stroke-dasharray="80" stroke-dashoffset="80">${an('stroke-dashoffset', '80;0;0', '0;.25;1', 3)}</path>
        ${fly('160,175;160,175;160,30;160,82;160,96', '0;.28;.6;.75;1', 3, bball)}`) },
    { title: 'Swish 3, basket 2', text: 'A shot that touches nothing is a swish (3 points). One that goes in off the rim or the backboard is 2. Rim-outs and misses score nothing.',
      art: svg(HB, `<rect y="120" width="320" height="80" fill="#c98a4b"/>${hoop()}${fly('160,175;160,175;160,40;160,95', '0;.2;.55;.75', 3, bball)}${badge(250, 60, 'SWISH +3', '#c8ff3d', '#22355c', appear(0.72, 3))}`) },
    { title: 'Get on fire', text: 'Make three in a row and you’re on fire: every basket is worth 1 more until you miss. In the last 10 seconds every basket counts double.',
      art: svg(HB, `<rect y="120" width="320" height="80" fill="#c98a4b"/>${hoop()}<circle cx="160" cy="150" r="26" fill="#ff7a1a" opacity=".35">${an('r', '22;30;22', '0;.5;1', 1)}</circle><g transform="translate(160,150)">${bball}</g>
        ${label(160, 192, '🔥 ON FIRE +1', '#ff7a1a', 16)}`) },
    { title: 'The hoop moves', text: 'Every shot is from a new spot. After 15 seconds the hoop starts sliding up and down, faster later on. It stays where it was when you let go.',
      art: svg(HB, `<rect y="120" width="320" height="80" fill="#c98a4b"/><g>${move('-60,0;60,0;-60,0', '0;.5;1', 3)}${hoop()}</g><g transform="translate(160,175)">${bball}</g>`) },
    { title: '60 seconds, most points wins', text: 'You both shoot at the same time for 60 seconds. Highest score when the buzzer goes wins.',
      art: svg(HB, `${label(100, 90, 'You', '#fff', 14)}${label(220, 90, 'Them', '#fff', 14)}${label(100, 135, '34', '#c8ff3d', 34)}${label(220, 135, '28', '#fff', 34)}${label(160, 180, '⏱ 0:00', '#ff8da1', 16)}`) },
  ],
  rules: [
    { h: 'The round', items: ['Both players shoot at the same time for 60 seconds, each at their own hoop.'] },
    { h: 'Shooting', items: ['Touch anywhere and pull back, then let go. The direction of the pull aims, its length sets the strength; the dots show the start of the flight.', 'The ball flies with real physics: it can drop clean, rattle in off the rim, bank in off the backboard or bounce out. What you see is exactly what counts, there is no luck in it.', 'Every shot is from a new spot, the same spots in the same order for both players. You can shoot about every 0.6 seconds.'] },
    { h: 'Points', items: ['Swish (touches nothing): 3. Any other basket: 2. Rim-out or miss: 0.', 'Three baskets in a row puts you on fire: +1 on every basket until you miss.', 'Clutch time, the last 10 seconds: every basket counts double.'] },
    { h: 'Moving hoop', items: ['The hoop is still for the first 15 seconds, then slides up and down, and faster and further for the last 22 seconds. The shot is judged with the hoop where it was when you let go.'] },
    { h: 'Winning', items: ['After 3, 2, 1 you both shoot for 60 seconds. Most points wins. Equal points is a draw.'] },
  ],
};

// ---------- tanks ----------
const TB = '#16264a';
const ground = '<path d="M0 150 Q60 120 110 145 T210 130 T320 150 V200 H0Z" fill="#7a5a35"/><path d="M0 150 Q60 120 110 145 T210 130 T320 150" fill="none" stroke="#9bd04a" stroke-width="4"/>';
const tankG = (x, y, col, ang = -45) => `<g transform="translate(${x},${y})"><line x1="0" y1="-8" x2="${Math.cos(ang * Math.PI / 180) * 18}" y2="${-8 + Math.sin(ang * Math.PI / 180) * 18}" stroke="${col}" stroke-width="4" stroke-linecap="round"/>
  <rect x="-13" y="-8" width="26" height="12" rx="4" fill="${col}"/></g>`;
const tanksH = {
  slides: [
    { title: 'Aim and fire', text: 'Drag on the battlefield to turn your barrel, then pull the power bar down and let go. For an exact shot, set the angle and power with − and + and press Fire. Your last shots are kept: tap one to aim the same way again.',
      art: svg(TB, `${ground}${tankG(50, 134, '#c8ff3d')}${tankG(270, 142, '#ff8fa3', -135)}<path d="M62 120 Q160 -10 266 132" fill="none" stroke="#ffe066" stroke-width="3" stroke-dasharray="6 6"/>
        <circle r="5" fill="#ffe066"><animateMotion dur="2.6s" repeatCount="indefinite" path="M62 120 Q160 -10 266 132"/></circle>`) },
    { title: 'Mind the wind', text: 'The wind changes every turn and pushes your shell sideways. Aim to beat it.',
      art: svg(TB, `${ground}${tankG(50, 134, '#c8ff3d')}<g transform="translate(130,30)"><line x1="0" y1="0" x2="50" y2="0" stroke="#fff" stroke-width="4"/><polygon points="50,-7 62,0 50,7" fill="#fff"/>${label(30, -10, 'wind', '#fff', 11)}</g>
        <path d="M62 120 Q140 0 230 140" fill="none" stroke="#ffe066" stroke-width="3" stroke-dasharray="6 6" opacity=".4"/><path d="M62 120 Q160 0 290 150" fill="none" stroke="#ffe066" stroke-width="3"/>`) },
    { title: 'Weapons', text: 'Shell: unlimited. Big Bertha: huge blast (2 shots). Triple: three shells at once (2). Digger: blows a deep crater (1).',
      art: svg(TB, `${['Shell ∞', 'Big ×2', 'Triple ×2', 'Digger ×1'].map((w, i) => badge(70 + (i % 2) * 180, 70 + Math.floor(i / 2) * 60, w, i ? '#2f4553' : '#1475e1', '#fff', appear(i * 0.15, 3))).join('')}`) },
    { title: 'Craters and damage', text: 'Shells blow holes in the ground. The closer the blast to a tank, the more damage. Tanks sink into the craters.',
      art: svg(TB, `${ground}${tankG(240, 136, '#ff8fa3', -135)}<circle cx="235" cy="138" r="10" fill="#ffb347">${an('r', '0;0;34;0', '0;.3;.55;.7', 3)}${an('opacity', '1;1;.9;0', '0;.3;.55;.7', 3)}</circle>
        ${label(240, 100, '−28', '#ff5c7a', 18).replace('<text', `<text opacity="0"`).replace('</text>', `${appear(0.55, 3)}</text>`)}`) },
    { title: 'Knock them out', text: 'Each tank has 100 health. Knock the other to 0, or have more health when both run out of shots.',
      art: svg(TB, `${ground}${tankG(60, 134, '#c8ff3d')}<rect x="35" y="104" width="50" height="7" fill="#00e701"/><rect x="235" y="112" width="50" height="7" fill="rgba(255,255,255,.2)"/>
        <rect x="235" y="112" width="12" height="7" fill="#ff5c7a">${an('width', '50;12;0', '0;.5;.8', 3)}</rect>${badge(160, 60, 'K.O.', '#c8ff3d', '#16264a', appear(0.8, 3))}`) },
  ],
  rules: [
    { h: 'Turns', items: ['Players take turns firing. 8 shots each (5 in Quick). 30 seconds to aim each shot; if time runs out, that shot is lost.', 'Before firing you can drive left or right: 4 moves a game.'] },
    { h: 'Aiming', items: ['Drag on the battlefield to point your barrel. Pull the power bar on the right down (further = more power) and let go to fire. A dotted line shows the start of your arc.', 'The wind changes every turn and pushes shells sideways.'] },
    { h: 'Weapons', items: ['Shell: unlimited. Big Bertha: big blast, 2 uses. Triple: three spread shells, 2 uses. Digger: a deep crater with little damage, 1 use.'] },
    { h: 'Damage', items: ['Damage depends on how close the blast is to a tank, with a bonus for a direct hit. Craters change the ground and tanks settle into them.'] },
    { h: 'Winning', items: ['Bring the other tank to 0 health to win. If both run out of shots, more health wins; equal health is a draw.'] },
  ],
};

// ---------- racing ----------
const RB = '#1d3b2a';
// a bird's-eye road: a loop with kerbs, cars as little arrows
const loop = 'M60 40 H260 Q300 40 300 80 V120 Q300 160 260 160 H60 Q20 160 20 120 V80 Q20 40 60 40Z';
const road = `<path d="${loop}" fill="none" stroke="#30353d" stroke-width="34"/><path d="${loop}" fill="none" stroke="#e8e8e8" stroke-width="2" stroke-dasharray="6 8"/>
  <rect x="150" y="23" width="6" height="34" fill="#fff"/><rect x="150" y="23" width="3" height="6" fill="#111"/><rect x="153" y="29" width="3" height="6" fill="#111"/><rect x="150" y="35" width="3" height="6" fill="#111"/><rect x="153" y="41" width="3" height="6" fill="#111"/><rect x="150" y="47" width="3" height="6" fill="#111"/>`;
const rcar = (col) => `<g><rect x="-9" y="-5" width="18" height="10" rx="3" fill="${col}"/><rect x="-1" y="-4" width="5" height="8" rx="1" fill="#16324d"/></g>`;
const onLoop = (col, dur, begin = 0) => `<g>${rcar(col)}<animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" rotate="auto" path="${loop}"/></g>`;
const qbox = (x, y) => `<g transform="translate(${x},${y})"><rect x="-8" y="-8" width="16" height="16" rx="3" fill="#38bdf8" stroke="#fff" stroke-width="2"><animateTransform attributeName="transform" type="rotate" values="0;90" dur="1.6s" repeatCount="indefinite"/></rect>${label(0, 5, '?', '#fff', 12)}</g>`;
const racingH = {
  slides: [
    { title: 'Pick your car', text: 'Before the start you have 12 seconds to choose: hypercar, supercar, sports car, electric, 4x4, pickup, truck or road train. Then tap Ready.',
      art: svg(RB, `${[['#e53935', 'HYPER', 60], ['#1e88e5', '4x4', 160], ['#fbc02d', 'TRUCK', 260]].map(([c, t, x], i) => `<g opacity="0">${appear(i * 0.15, 3)}<rect x="${x - 42}" y="50" width="84" height="90" rx="12" fill="#213743" stroke="${i === 0 ? '#c8ff3d' : '#2f4553'}" stroke-width="3"/>
        <g transform="translate(${x},86) scale(2.2)">${rcar(c)}</g>${label(x, 128, t, '#fff', 12)}</g>`).join('')}${badge(160, 176, 'READY', '#c8ff3d', '#0b1a24', appear(0.6, 3))}`) },
    { title: '3, 2, 1, go!', text: 'Everyone starts together on the grid. Three laps of the Harbour Loop. Phones accelerate on their own; on a computer hold ↑ or W.',
      art: svg(RB, `${road}${label(160, 112, '3', '#fff', 40).replace('<text', '<text opacity="0"').replace('</text>', `${an('opacity', '0;1;0;0;0', '0;.05;.25;.26;1', 3)}</text>`)}
        ${label(160, 112, '2', '#fff', 40).replace('<text', '<text opacity="0"').replace('</text>', `${an('opacity', '0;0;1;0;0', '0;.25;.3;.5;1', 3)}</text>`)}
        ${label(160, 112, '1', '#fff', 40).replace('<text', '<text opacity="0"').replace('</text>', `${an('opacity', '0;0;1;0;0', '0;.5;.55;.75;1', 3)}</text>`)}
        ${label(160, 112, 'GO!', '#c8ff3d', 40).replace('<text', '<text opacity="0"').replace('</text>', `${an('opacity', '0;0;1;1', '0;.75;.8;1', 3)}</text>`)}`) },
    { title: 'Steer and brake', text: 'Phone: hold ◀ ▶ to steer and ⏬ to brake (keep holding to reverse). Computer: arrows or WASD. Stay on the tarmac: grass slows you down.',
      art: svg(RB, `${road}${onLoop('#c8ff3d', 5)}<g transform="translate(40,170)"><rect width="34" height="24" rx="6" fill="rgba(255,255,255,.15)"/>${label(17, 17, '◀', '#fff', 14)}</g>
        <g transform="translate(80,170)"><rect width="34" height="24" rx="6" fill="rgba(255,255,255,.15)"/>${label(17, 17, '▶', '#fff', 14)}</g><g transform="translate(246,170)"><rect width="34" height="24" rx="6" fill="rgba(255,255,255,.15)"/>${label(17, 17, '⏬', '#fff', 12)}</g>`) },
    { title: 'Item boxes', text: 'Drive through a ? box to grab an item, then tap the item button (Space on a computer). Hold one item at a time; boxes come back after 5 seconds.',
      art: svg(RB, `${road}${qbox(230, 30)}${qbox(230, 50)}${onLoop('#e53935', 5)}${badge(160, 108, '🚀 Missile!', '#c8ff3d', '#0b1a24', appear(0.3, 5, 0.7))}`) },
    { title: 'Attack', text: '🚀 Missile: locks on to the car right ahead of you and spins it out. 💣 Mine: drop it behind you. ⚡ Shock: slows down everyone ahead.',
      art: svg(RB, `<line x1="40" y1="100" x2="280" y2="100" stroke="#30353d" stroke-width="40"/><g transform="translate(250,100)">${rcar('#1e88e5')}<animateTransform attributeName="transform" type="rotate" values="0;0;720;720" keyTimes="0;.55;.8;1" dur="3s" additive="sum" repeatCount="indefinite"/></g>
        <g transform="translate(70,100)">${rcar('#e53935')}</g><circle r="5" fill="#ffcf3a" cy="100"><animate attributeName="cx" values="80;80;245;245" keyTimes="0;.15;.55;1" dur="3s" repeatCount="indefinite"/>${an('opacity', '1;1;0;0', '0;.54;.56;1', 3)}</circle>
        <circle cx="250" cy="100" r="4" fill="#ffb347" opacity="0">${an('r', '4;4;26;4', '0;.55;.7;1', 3)}${an('opacity', '0;0;.9;0', '0;.54;.6;.8', 3)}</circle>${label(160, 160, 'BOOM', '#ff5c7a', 16).replace('<text', '<text opacity="0"').replace('</text>', `${appear(0.56, 3, 0.85)}</text>`)}`) },
    { title: 'Defend and boost', text: '🛡️ Shield: blocks the next missile, mine or shock (8 seconds). 🔥 Nitro: a big burst of speed for 2.5 seconds.',
      art: svg(RB, `<line x1="20" y1="100" x2="300" y2="100" stroke="#30353d" stroke-width="40"/><g transform="translate(120,100)">${rcar('#43a047')}<ellipse rx="20" ry="14" fill="#4fd8ff" opacity=".35" stroke="#4fd8ff" stroke-width="2">${an('opacity', '.15;.45;.15', '0;.5;1', 1.6)}</ellipse></g>
        <g>${move('40,60;260,60', '0;1', 2)}${rcar('#fbc02d')}<path d="M-10 0 L-26 -4 L-22 0 L-26 4Z" fill="#ff9a1f"/></g>${label(160, 160, 'Shield blocks one hit · Nitro = speed', '#fff', 11)}`) },
    { title: 'Laps and winning', text: 'A lap counts only after you pass every checkpoint in order, so there are no shortcuts. First across the line after 3 laps wins the race and the pot.',
      art: svg(RB, `${road}${onLoop('#c8ff3d', 3.2)}${onLoop('#e53935', 3.4, 0.4)}${badge(160, 108, 'LAP 3/3', '#c8ff3d', '#0b1a24', appear(0.2, 3.2, 0.6))}${badge(160, 108, '🏆 1st!', '#f2b705', '#0b1a24', appear(0.65, 3.2))}`) },
  ],
  rules: [
    { h: 'The race', items: ['2 or 4 players, 3 laps of the Harbour Loop (Quick 1v1: 2 laps).', 'Pick a car on the grid in 12 seconds (or tap Ready sooner), then 3, 2, 1, go.', 'Everyone starts at the same moment. In 4-player races the grid is two by two; the order is drawn at random.'] },
    { h: 'Cars', items: [
      'Eight made-up cars: Vortex Zero (hypercar), Strada Fulmine (supercar), Kestrel GT (sports car), Volta S (electric), Ridgeback 4x4 (off-roader), Hauler XR (pickup), Titan Rig (truck) and Atlas Road Train (truck with trailer).',
      'Lighter cars are a little faster. Heavier ones push lighter cars aside, lose less speed on the grass and get over hits more quickly.',
      'Every car is available to everyone. No upgrades, nothing to buy.'] },
    { h: 'Controls', items: ['Phone: the car accelerates by itself. Hold ◀ ▶ to steer, hold ⏬ to brake (keep holding to reverse), tap the item button to use your item.', 'Computer: ←/→ or A/D steer, ↑/W accelerate, ↓/S brake and reverse, Space uses your item.'] },
    { h: 'Items', items: [
      'Drive through a ? box to get a random item. You hold one at a time. A box comes back 5 seconds after it is taken.',
      '🚀 Missile: flies along the road and locks on to the car directly ahead of you (if you are leading, it flies straight ahead). A hit spins the car out for about a second.',
      '💣 Mine: dropped behind you. It arms after a moment and spins out the first car that touches it (yours too). Mines vanish after 30 seconds.',
      '🛡️ Shield: blocks the next missile, mine or shock, for up to 8 seconds.',
      '🔥 Nitro: more speed and acceleration for 2.5 seconds.',
      '⚡ Shock: slows down every car ahead of you for a moment.',
      'What you get depends on your place: the leader gets more shields and mines, cars at the back get more missiles, nitro and shocks. Same rule for everyone.'] },
    { h: 'Laps and fairness', items: [
      'The server runs the race and decides everything. Your phone only sends your controls.',
      'Barriers keep everyone on the track, and a lap only counts after every checkpoint is passed in order, so there are no shortcuts.',
      'If your connection drops, your car lets go of the controls. Back within 10 seconds and you carry on; after 10 seconds your car stops and you are out of the race.',
      'Quitting a 1v1 race gives the win to the other player. In a 4-player race you are out and the race goes on.'] },
    { h: 'Winning', items: [
      'The first car across the line after the last lap wins the race and the whole pot (minus the fee). The race ends at that moment; everyone else is placed by how far they got.',
      'Time limit: 4 minutes 40 seconds for 3 laps (3 minutes 20 seconds for 2). If nobody finishes, the car furthest ahead wins. If nobody left the grid, the race is called off and anything put in is refunded.',
      'Practice races against the computer are free and unrated. Computer cars get a small speed help when they fall behind you and ease off when far ahead; real races have no help for anyone.'] },
  ],
};

// ---------- the quick duels ----------
const QB = '#1a2747';
const tile = (x, y, ch, bg = '#fdf3d6', fg = '#1f3a12', anim = '') => `<g transform="translate(${x},${y})">${anim}<rect x="-16" y="-20" width="32" height="40" rx="6" fill="${bg}"/>${label(0, 8, ch, fg, 20)}</g>`;
const emo = (x, y, e, size = 46, anim = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" ${anim ? 'opacity="0"' : ''}>${anim}${e}</text>`;

const wordduelH = {
  slides: [
    { title: 'One hidden word', text: 'You both see the same blanks and a clue (Animal, Food, Country…). Take turns.',
      art: svg(QB, `${badge(160, 34, 'Clue: Animal', '#1475e1', '#fff')}${[0, 1, 2, 3, 4].map((i) => tile(80 + i * 40, 110, '')).join('')}`) },
    { title: 'Guess letters', text: 'A right letter scores 10 for each time it appears, and you go again. A wrong letter costs 5 and passes the turn.',
      art: svg(QB, `${[['T', 1], ['', 0], ['G', 1], ['E', 1], ['', 0]].map(([c, on], i) => tile(80 + i * 40, 90, c, on ? '#c8ff3d' : '#fdf3d6')).join('')}
        ${badge(105, 160, 'E  +10', '#00b64f', '#fff', appear(0.2, 3))}${badge(220, 160, 'Z  −5', '#ff5c7a', '#fff', appear(0.5, 3))}`) },
    { title: 'Solve it early', text: 'Know the word? Solve it: +30, and +5 for every letter still hidden. The fewer guesses, the more you score. A wrong solve costs 15.',
      art: svg(QB, `${['T', 'I', 'G', 'E', 'R'].map((c, i) => tile(80 + i * 40, 90, c, '#c8ff3d')).join('')}${badge(160, 160, 'TIGER!  +40', '#c8ff3d', '#16264a', appear(0.3, 3))}`) },
  ],
  rules: [
    { h: 'Turns', items: ['The same word for both players, with a clue. On your turn: pick a letter, or solve the whole word.', 'A right letter keeps your turn; a wrong letter or a wrong solve passes it. 25 seconds a turn: out of time, the turn passes (no points lost).'] },
    { h: 'Points', items: ['Right letter: +10 for each time it is in the word.', 'Wrong letter: −5.', 'Solve: +30, plus 5 for every letter still hidden. Finding the last letter counts as solving (+30).', 'Wrong solve: −15.'] },
    { h: 'Winning', items: ['3 words (or 5). Who starts changes each word. Most points at the end wins; level is a draw.'] },
  ],
};

const pictureH = {
  slides: [
    { title: 'Read the picture', text: 'We drop a picture puzzle. SON written on rising steps = STEP SON. MIND over a line over MATTER = MIND OVER MATTER.',
      art: svg(QB, `<rect x="60" y="20" width="200" height="125" rx="12" fill="#fdfaf2"/><rect x="85" y="110" width="40" height="30" fill="#cfd8e3"/><rect x="125" y="88" width="40" height="52" fill="#b8c6d6"/><rect x="165" y="66" width="40" height="74" fill="#a2b4c8"/>
        ${label(105, 104, 'S', '#16202b', 22)}${label(145, 82, 'O', '#16202b', 22)}${label(185, 60, 'N', '#16202b', 22)}${badge(160, 175, 'STEP SON', '#c8ff3d', '#16264a', appear(0.45, 3.4))}`) },
    { title: 'Emoji pairs too', text: 'Some rounds are two pictures that make one word: sun + flower = SUNFLOWER.',
      art: svg(QB, `${emo(90, 115, '☀️')}${label(160, 108, '+', '#c8ff3d', 34)}${emo(230, 115, '🌸')}${badge(160, 170, 'SUNFLOWER', '#c8ff3d', '#16264a', appear(0.45, 3.4))}`) },
    { title: 'Type it first', text: 'The first right answer wins the round: 10 points, 15 if inside 10 seconds. Spaces, capitals and a small typo don\'t matter.',
      art: svg(QB, `${emo(90, 100, '🌧️', 40)}${label(160, 94, '+', '#c8ff3d', 30)}${emo(230, 100, '🎀', 40)}<rect x="60" y="130" width="200" height="34" rx="10" fill="#0f212e" stroke="#2f4553"/>${label(160, 153, 'rainbow', '#fff', 15)}${badge(160, 30, '+15  fast!', '#00b64f', '#fff', appear(0.5, 3))}`) },
    { title: 'Wrong guesses cost', text: 'Each wrong guess costs 2 points, so don\'t just spam. Stuck? Give up the picture and wait for the next.',
      art: svg(QB, `${emo(90, 100, '🔥', 40)}${label(160, 94, '+', '#c8ff3d', 30)}${emo(230, 100, '🪰', 40)}${badge(110, 160, '✗ fireman  −2', '#ff5c7a', '#fff', appear(0.2, 3))}${badge(230, 160, 'firefly ✔', '#00b64f', '#fff', appear(0.6, 3))}`) },
  ],
  rules: [
    { h: 'Rounds', items: ['5 pictures (or 3), word pictures and emoji pairs taking turns. Both players get the same picture at the same moment. 40 seconds a picture.', 'The answer\'s word lengths and first letter are shown from the start.', 'Spelling can be a little off: one slip in a short answer, two in a long one. Spaces and capitals never matter.'] },
    { h: 'Points', items: ['First right answer: +10, or +15 inside 10 seconds. That ends the round for both.', 'Each wrong guess: −2 (12 guesses at most per picture).', 'Nobody gets it in time: no points, and the answer is shown.'] },
    { h: 'Winning', items: ['Most points after the last picture wins; level is a draw.'] },
  ],
};

const numduelH = {
  slides: [
    { title: 'Hide a number', text: 'Both players secretly pick a whole number: 0 to 100 (or 0 to 1000). Both ends count.',
      art: svg(QB, `${badge(100, 100, 'You: 42', '#1475e1', '#fff')}${badge(220, 100, 'Them: ?', '#2f4553', '#fff')}`) },
    { title: 'Coin flip', text: 'A coin flip decides who guesses first. Then you take turns.',
      art: svg(QB, `${emo(160, 120, '🪙', 70)}<g>${an('opacity', '0;0;1;1', '0;.5;.55;1', 3)}${label(160, 175, 'You go first!', '#c8ff3d', 16)}</g>`) },
    { title: 'Higher or lower', text: 'Each guess at their number tells you higher or lower. Close in and find it before they find yours.',
      art: svg(QB, `<rect x="40" y="90" width="240" height="14" rx="7" fill="#2f4553"/><rect x="150" y="90" width="60" height="14" rx="7" fill="#c8ff3d"/>
        ${badge(90, 60, '50 ⬆ higher', '#1475e1', '#fff', appear(0.1, 3.5))}${badge(240, 60, '80 ⬇ lower', '#1475e1', '#fff', appear(0.4, 3.5))}${badge(180, 150, '67 🎯', '#00b64f', '#fff', appear(0.7, 3.5))}`) },
  ],
  rules: [
    { h: 'Start', items: ['Both hide a number at the same time (out of time: one is picked for you at random). A coin flip decides who guesses first.'] },
    { h: 'Turns', items: ['Take turns guessing the other player\'s number. Each guess is answered higher, lower, or found. 20 seconds a turn: out of time, that guess is lost.'] },
    { h: 'Winning', items: ['First to find the other number wins.', 'Fair turns: if the player who went first finds it, the other still gets that turn. If they find theirs too, it\'s a draw.'] },
  ],
};

const sq = (x, y, ch, fill = '#fdf6e3', n = '', a = '') => `<g transform="translate(${x},${y})">${a ? `<g opacity="0">${a}` : ''}<rect width="30" height="30" rx="5" fill="${fill}"/>${n ? `<text x="3" y="9" font-size="8" font-weight="700" ${F} fill="#1c2b36">${n}</text>` : ''}${ch ? `<text x="15" y="23" text-anchor="middle" font-size="18" font-weight="900" ${F} fill="#1c2b36">${ch}</text>` : ''}${a ? '</g>' : ''}</g>`;
const cwRow = (word, x, y, fill, t = null, n = '1') => [...word].map((c, i) => sq(x + i * 32, y, '', '#fdf6e3', i ? '' : n) + (t == null ? sq(x + i * 32, y, c, fill, i ? '' : n) : sq(x + i * 32, y, c, fill, i ? '' : n, appear(t + i * 0.05, 3.6)))).join('');
const crosswordH = {
  slides: [
    { title: 'One crossword, two players', text: 'You both get the same crossword at the same moment. Tap a square to pick a word, read its clue, and type.',
      art: svg(QB, `${cwRow('TIGER', 80, 50, '#cfe6ff', 0.2)}${sq(144, 18, '')}${sq(144, 82, '')}${sq(144, 114, '')}${badge(160, 170, 'Big cat with stripes', '#ffd54a', '#1c2b36')}`) },
    { title: 'First to solve it takes it', text: 'Fill the last letter and the word is checked by itself. Right: it is yours, 10 points a letter, and it shows for both of you.',
      art: svg(QB, `${cwRow('TIGER', 80, 40, '#c8ff3d', 0.15)}${cwRow('MOON', 96, 100, '#ff9d57', 0.5, '3')}${badge(80, 165, 'You +50', '#c8ff3d', '#16264a', appear(0.4, 3.6))}${badge(240, 165, 'Them +40', '#ff9d57', '#3a1a00', appear(0.72, 3.6))}`) },
    { title: 'Use the crossings', text: 'Every solved word leaves letters for the words that cross it, whoever solved it. Look there first.',
      art: svg(QB, `${cwRow('TIGER', 80, 80, '#c8ff3d')}${sq(144, 48, 'E', '#cfe6ff', '2', appear(0.3, 3))}${sq(144, 112, 'G', '#cfe6ff', '', appear(0.5, 3))}${badge(160, 175, 'EGG', '#ffd54a', '#1c2b36', appear(0.65, 3))}`) },
    { title: 'Stuck?', text: 'The light bulb shows you one letter for 10 points; only you see it. A wrong word costs 5. Skip with the arrows and come back.',
      art: svg(QB, `${cwRow('PIANO', 80, 60, '#fdf6e3').replace(/>[PIANO]<\/text>/g, '></text>')}${sq(80, 60, 'P', '#ffd9a0', '4', appear(0.35, 3))}${emo(160, 140, '💡', 34)}${badge(160, 175, 'one letter −10', '#ffb37c', '#3a1a00')}`) },
  ],
  rules: [
    { h: 'The crossword', items: ['Both players see the same grid and clues at the same time. Four levels: Easy (3 minutes), Medium (4), Hard (5) and Expert (6). Each has a bigger grid and harder clues than the one before.', 'Tap a square to pick its word; tap it again for the word going the other way. The arrows go to the next clue.'] },
    { h: 'Points', items: ['Solve a word first: +10 for each letter. It then belongs to you and fills in for both players.', 'Wrong word: −5, and your letters are cleared.', 'Light bulb: shows you the next letter of the word, −10. The other player does not see it.'] },
    { h: 'Winning', items: ['The game ends when every word is solved or time runs out. Most points wins; level is a draw.', 'The words nobody solved are shown at the end.'] },
  ],
};

// a word piece: a wide tile with part of a word on it
const wpc = (x, y, t, fill = '#fdf6e3', a = '', rot = 0) => { const w = 16 + t.length * 11; return `<g transform="translate(${x},${y}) rotate(${rot})" ${a ? 'opacity="0"' : ''}>${a}<rect width="${w}" height="30" rx="7" fill="${fill}"/><rect y="24" width="${w}" height="6" rx="3" fill="rgba(0,0,0,.16)"/><text x="${w / 2}" y="20" text-anchor="middle" font-size="15" font-weight="900" ${F} fill="#1c2b36">${t}</text></g>`; };
const pcSlot = (x, y, w = 38) => `<rect x="${x}" y="${y}" width="${w}" height="30" rx="7" fill="#0f1a30" stroke="#4a6187" stroke-dasharray="4 3"/>`;
const pcClue = (y, t) => `<text x="22" y="${y + 20}" font-size="12.5" font-weight="700" ${F} fill="#fff">${t}</text>`;
const piecesH = {
  slides: [
    { title: 'Pick a theme', text: 'Movies, Football, Food, Science, Money and more, or let us surprise you. You both get the same six clues and the same pile of word pieces.',
      art: svg(QB, `${badge(160, 30, '🎬 MOVIES', '#ffd54a', '#1c2b36')}${pcClue(52, 'Snack at the cinema')}${pcSlot(196, 52)}${pcSlot(238, 52, 50)}${pcClue(92, 'The bad guy')}${pcSlot(196, 92)}${pcSlot(238, 92, 50)}${wpc(40, 150, 'CORN', '#fdf6e3', '', -5)}${wpc(112, 152, 'VIL', '#fdf6e3', '', 4)}${wpc(170, 149, 'POP', '#fdf6e3', '', -3)}${wpc(228, 152, 'LAIN', '#fdf6e3', '', 5)}`) },
    { title: 'Drag the pieces together', text: 'Drag a piece into a slot, or tap it to drop it into the row you picked. Tap a placed piece to send it back.',
      art: svg(QB, `${pcClue(52, 'Snack at the cinema')}${pcSlot(196, 52, 49)}${pcSlot(249, 52, 60)}${wpc(196, 52, 'POP', '#fdf6e3', appear(0.25, 3.4))}${wpc(249, 52, 'CORN', '#fdf6e3', appear(0.55, 3.4))}${wpc(112, 150, 'VIL', '#fdf6e3', '', 4)}${wpc(228, 152, 'LAIN', '#fdf6e3', '', 5)}${emo(150, 120, '👆', 30, appear(0.2, 3.4, 0.6))}`) },
    { title: 'A full row checks itself', text: 'Right: +10 for every piece, and +10 more if you built it before the other player. Wrong: −5 and the pieces go back.',
      art: svg(QB, `${pcClue(40, 'Snack at the cinema')}${wpc(196, 40, 'POP', '#c8ff3d')}${wpc(246, 40, 'CORN', '#c8ff3d')}${badge(110, 100, 'POPCORN  +20', '#c8ff3d', '#16264a', appear(0.2, 3.4))}${badge(240, 100, 'first  +10', '#ffd54a', '#1c2b36', appear(0.45, 3.4))}${pcClue(132, 'The bad guy')}${wpc(196, 132, 'VIL', '#ff8f8f')}${wpc(246, 132, 'CORN', '#ff8f8f')}${badge(160, 184, '✗  −5', '#ff5c7a', '#fff', appear(0.65, 3.4))}`) },
    { title: 'Race to the last word', text: 'Build every word first for +20, plus a point for every second left on the clock. The game ends there. Stuck? The light bulb puts the next piece in for 10 points.',
      art: svg(QB, `${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${52 + i * 20}" y="46" width="16" height="9" rx="4.5" fill="#c8ff3d"/>`).join('')}${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${152 + i * 20}" y="46" width="16" height="9" rx="4.5" fill="${i < 4 ? '#ff9d57' : '#2f4553'}"/>`).join('')}${label(108, 36, 'You', '#c8ff3d', 13)}${label(210, 36, 'Them', '#ffb37c', 13)}${badge(160, 100, 'All six first  +20', '#c8ff3d', '#16264a', appear(0.3, 3.4))}${emo(110, 165, '💡', 32)}${badge(200, 158, 'next piece −10', '#ffb37c', '#3a1a00')}`) },
  ],
  rules: [
    { h: 'The game', items: ['Pick a theme before you start (or Any theme for a surprise). Both players get the same six clues and the same pieces at the same moment, each on their own board. 2 and a half minutes.', 'An answer is cut into 1 to 4 pieces, and a piece can be anything from one letter to five. All the pieces sit mixed up in one tray under the clues.', 'Drag a piece into a slot, or tap a piece and it drops into the row you picked (tap a row to pick it). Tap a placed piece to send it back. Drop a piece on another to swap them.'] },
    { h: 'Points', items: ['A row is checked by itself the moment it is full. Right word: +10 for each piece.', 'First to build a word: +10 more. The lights at the top show how many each player has built.', 'Wrong word: −5, and the pieces go back to the tray.', 'Light bulb: puts the next piece of the picked word in place, −10.'] },
    { h: 'Winning', items: ['Build all six first: +20, plus 1 point for every second still on the clock, and the game ends at that moment. The faster you finish, the more you score. Otherwise it ends when time runs out.', 'Most points wins; level is a draw. You never see the other player\'s answers, only how many they have built.'] },
  ],
};

const rpsH = {
  slides: [
    { title: 'Throw at the same time', text: 'Pick rock, paper or scissors. Your throw stays hidden until both of you have thrown.',
      art: svg(QB, `${emo(90, 120, '✊', 60)}${label(160, 112, 'VS', '#c8ff3d', 22)}${emo(230, 120, '✌️', 60)}`) },
    { title: 'Who wins', text: 'Rock beats scissors. Scissors beats paper. Paper beats rock. The same throw is a tie: throw again.',
      art: svg(QB, `${emo(70, 90, '✊', 40)}${label(110, 84, '>', '#fff', 20)}${emo(150, 90, '✌️', 40)}${label(190, 84, '>', '#fff', 20)}${emo(230, 90, '✋', 40)}${label(268, 84, '>', '#fff', 20)}${emo(300, 90, '✊', 30)}
        ${badge(160, 160, 'Best of 3, 5, 7 or 11', '#c8ff3d', '#16264a')}`) },
  ],
  rules: [
    { h: 'Throws', items: ['Both players throw at the same time; nobody sees the other throw until both are in. 12 seconds a throw: out of time, a throw is made for you at random.', 'Rock beats scissors, scissors beats paper, paper beats rock. A tie doesn\'t count: throw again.'] },
    { h: 'Winning', items: ['Best of 3: first to 2 throws won. Best of 5: first to 3. Best of 7: first to 4. Best of 11: first to 6.'] },
  ],
};

// ---------- Block Duel, Bubble Shooter, Knockout, Sea Battle ----------
const cube = (x, y, c, anim = '') => `<g transform="translate(${x},${y})">${anim ? `<g opacity="0">${anim}` : ''}<rect width="20" height="20" rx="5" fill="${c}"/><rect x="4" y="4" width="12" height="11" rx="3" fill="#fff" opacity=".35"/>${anim ? '</g>' : ''}</g>`;
const grid8 = (x0, y0, n = 6) => Array.from({ length: n * n }, (_, i) => `<rect x="${x0 + (i % n) * 22}" y="${y0 + Math.floor(i / n) * 22}" width="20" height="20" rx="4" fill="#26356f"/>`).join('');
const blocksH = {
  slides: [
    { title: 'Same pieces, own board', text: 'You both get the same three pieces. Drag them onto your own board, in any order.',
      art: svg(QB, `${grid8(30, 34)}${cube(52, 122, '#ffd02e')}${cube(74, 122, '#ffd02e')}${cube(52, 144, '#ffd02e')}${cube(74, 144, '#ffd02e')}<g>${move('0,0;0,0;-124,0;-124,0', '0;.2;.6;1', 3)}${cube(220, 144, '#25c3f0')}${cube(242, 144, '#25c3f0')}${cube(264, 144, '#25c3f0')}</g>`) },
    { title: 'Fill a line to clear it', text: 'Full rows and columns burst. Two at once pays three times as much as one, three at once six times.',
      art: svg(QB, `${grid8(94, 34)}<g>${an('opacity', '1;1;0;0', '0;.5;.65;1', 2.6)}${[0, 1, 2, 3, 4, 5].map((i) => cube(94 + i * 22, 144, '#ff4d5e')).join('')}</g>${badge(250, 80, '+10', '#c8ff3d', '#16264a', appear(0.55, 2.6))}`) },
    { title: 'Keep the streak', text: 'Clear something at least every third piece and your streak grows: up to ×4 on every line.',
      art: svg(QB, `${emo(160, 96, '🔥', 54)}${badge(90, 150, '×1.5', '#ffb347', '#16264a', appear(0.1, 3))}${badge(160, 150, '×2', '#ff9330', '#16264a', appear(0.35, 3))}${badge(230, 150, '×2.5', '#ff4d5e', '#fff', appear(0.6, 3))}`) },
  ],
  rules: [
    { h: 'Playing', items: ['2 minutes (or 1). Both play at the same time and get exactly the same pieces in the same order.', 'Three pieces at a time; the next three come when all are down. Pieces do not turn.'] },
    { h: 'Points', items: ['1 for every square you put down.', 'Lines: one 10, two 30, three 60, four 100, times your streak.', 'An empty board after a clear: +150.', 'Nothing fits any more: the board bursts, −50, and you start clean.'] },
    { h: 'Winning', items: ['Most points when time runs out wins; level is a draw.'] },
  ],
};
const dotB = (x, y, c, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x - 4}" cy="${y - 5}" r="${r * 0.28}" fill="#fff" opacity=".75"/>`;
const bubblesH = {
  slides: [
    { title: 'Match three', text: 'Drag to aim, let go to shoot. Three or more of a colour touching each other pop. Shots bounce off the walls.',
      art: svg(QB, `${dotB(120, 40, '#2f9bff')}${dotB(147, 40, '#ff3f5f')}${dotB(174, 40, '#ff3f5f')}${dotB(201, 40, '#ffc21f')}<path d="M160 165 L230 100 L172 64" stroke="#fff" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" fill="none"/><g>${move('0,0;0,0;70,-65;1,-102;1,-102', '0;.2;.45;.7;1', 2.8)}${dotB(160, 168, '#ff3f5f')}</g>`) },
    { title: 'Drop the rest', text: 'Whatever was only hanging from them falls. Fallen bubbles score double.',
      art: svg(QB, `${dotB(133, 34, '#2f9bff')}${dotB(187, 34, '#ffc21f')}<g>${an('opacity', '1;1;0;0', '0;.35;.45;1', 2.6)}${dotB(160, 58, '#ff3f5f')}</g><g>${move('0,0;0,0;0,130;0,130', '0;.45;.85;1', 2.6)}${dotB(146, 82, '#2fcf6a')}${dotB(173, 82, '#b04bff')}</g>`) },
    { title: 'Send rows', text: 'Big pops push a row of bubbles onto the other board, and block rows coming at you. Past the red line and you are out.',
      art: svg(QB, `<rect x="40" y="25" width="100" height="150" rx="10" fill="#0c2a52"/><rect x="180" y="25" width="100" height="150" rx="10" fill="#0c2a52"/><path d="M182 150 h96" stroke="#ff5470" stroke-width="3" stroke-dasharray="8 6"/><g>${move('0,-24;0,-24;0,0;0,0', '0;.4;.6;1', 2.6)}${[0, 1, 2, 3].map((i) => dotB(194 + i * 24, 42, ['#ff3f5f', '#2f9bff', '#2fcf6a', '#ffc21f'][i], 11)).join('')}</g>${badge(90, 100, 'POP ×6', '#c8ff3d', '#16264a', appear(0.1, 2.6))}`) },
  ],
  rules: [
    { h: 'Playing', items: ['2 minutes (or 1). Both play at once with the same bubbles in the same order.', 'Tap the bubbles at the bottom to swap this one with the next.', 'Five shots without a pop (in a row) bring a row down on you.'] },
    { h: 'Points and rows', items: ['Popped: 10 each. Fallen: 20 each. Pops in a row pay up to double.', 'Every bubble past the first three fills your meter, fallen ones twice. A full meter sends a row, or cancels one on its way to you.', 'Rows sent to you land the next time you miss.', 'Clearing the board: +200.'] },
    { h: 'Winning', items: ['Bubbles across the red line: you are out and lose at once.', 'Otherwise most points when time runs out wins; level is a draw.'] },
  ],
};
const bearA = (x, y, c, anim = '') => `<g>${anim}<circle cx="${x}" cy="${y}" r="15" fill="${c}"/><circle cx="${x}" cy="${y - 3}" r="10" fill="#fff"/><circle cx="${x - 8}" cy="${y - 11}" r="4" fill="#fff"/><circle cx="${x + 8}" cy="${y - 11}" r="4" fill="#fff"/><circle cx="${x - 3}" cy="${y - 5}" r="1.6" fill="#222"/><circle cx="${x + 3}" cy="${y - 5}" r="1.6" fill="#222"/><circle cx="${x}" cy="${y - 1}" r="2" fill="#222"/></g>`;
const iceA = '<ellipse cx="160" cy="104" rx="120" ry="76" fill="#bfe6f5"/><ellipse cx="160" cy="100" rx="120" ry="74" fill="#f2fbff"/>';
const knockoutH = {
  slides: [
    { title: 'Aim every bear', text: 'Drag from a bear: the longer the arrow, the harder it goes. They can\'t see your aim, you can\'t see theirs.',
      art: svg('#1d7fae', `${iceA}${bearA(120, 135, '#ff5a3c')}${bearA(200, 60, '#2f8dff')}<path d="M128 122 L180 78" stroke="#ffc21f" stroke-width="7" stroke-linecap="round"/><path d="M190 69 L183 86 L172 74 Z" fill="#ffc21f"/>`) },
    { title: 'Launch together', text: 'When both are ready, everyone goes at once. Off the edge is out.',
      art: svg('#1d7fae', `${iceA}${bearA(120, 135, '#ff5a3c', move('0,0;0,0;62,-54;66,-58;66,-58', '0;.2;.5;.7;1', 2.8))}${bearA(205, 62, '#2f8dff', move('0,0;0,0;0,0;60,-42;60,-42', '0;.2;.48;.8;1', 2.8))}`) },
    { title: 'The ice shrinks', text: 'After every launch the cracked outer ring breaks away, with anyone still on it. Don\'t finish near the edge.',
      art: svg('#1d7fae', `<g>${an('opacity', '1;1;0;0', '0;.45;.6;1', 2.8)}${iceA}</g><ellipse cx="160" cy="100" rx="92" ry="56" fill="#f2fbff" stroke="#ff5a3c" stroke-width="2" stroke-dasharray="6 5"/>${bearA(160, 104, '#ff5a3c')}`) },
  ],
  rules: [
    { h: 'Each round', items: ['25 seconds to aim, then both launch at the same moment. A bear you don\'t aim stays put.', 'Bears bounce off each other: a hard straight hit passes nearly all the speed on.', 'After the launch the marked ring breaks off, and anyone on it goes in.'] },
    { h: 'Winning', items: ['Last team with a bear on the ice wins.', 'If both teams lose their last bears in the same round, the one that stayed on longer wins.', 'If the last ring is reached, most bears wins; level is a draw.'] },
  ],
};
const seaGrid = (x0, y0) => `<rect x="${x0}" y="${y0}" width="120" height="120" fill="#1fa0c4"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${x0 + i * 24} ${y0} v120 M${x0} ${y0 + i * 24} h120" stroke="#fff" stroke-opacity=".5"/>`).join('')}`;
const shipA = (x, y, len, v) => `<rect x="${x + 4}" y="${y + 4}" width="${v ? 16 : len * 24 - 8}" height="${v ? len * 24 - 8 : 16}" rx="8" fill="#dbe9f2" stroke="#5f7f9c" stroke-width="2"/>`;
const seaH = {
  slides: [
    { title: 'Hide your fleet', text: 'Drag a ship to move it, tap it to turn it, or shuffle until you like it. Ships never touch each other, not even at the corners.',
      art: svg('#0f4a78', `${seaGrid(100, 40)}${shipA(100, 40, 3)}${shipA(196, 64, 3, true)}${shipA(124, 112, 2)}`) },
    { title: 'Take a shot', text: 'Tap a square, then Fire (or tap it again). A hit gives you another shot. A miss passes the turn.',
      art: svg('#0f4a78', `${seaGrid(100, 40)}<circle cx="136" cy="76" r="7" fill="none" stroke="#fff" stroke-width="3"/>${emo(184, 110, '🔥', 24, appear(0.35, 2.6))}${emo(208, 110, '🔥', 24, appear(0.65, 2.6))}`) },
    { title: 'Sink them all', text: 'When a ship goes down, the water around it is marked for you: nothing can be there.',
      art: svg('#0f4a78', `${seaGrid(100, 40)}${shipA(124, 88, 3)}${[136, 160, 184].map((x) => emo(x, 108, '🔥', 20)).join('')}${[112, 136, 160, 184, 208].map((x) => `<circle cx="${x}" cy="76" r="3" fill="#fff"/><circle cx="${x}" cy="124" r="3" fill="#fff"/>`).join('')}`) },
  ],
  rules: [
    { h: 'Fleets', items: ['8×8: ships of 4, 3, 2 and 2 squares. 10×10: 5, 4, 3, 3 and 2.', 'Ships never touch, so there is always one square of water between them.'] },
    { h: 'Turns', items: ['Who fires first is random. 25 seconds a shot: out of time, the shot is lost.', 'A hit shoots again; a miss passes the turn.'] },
    { h: 'Winning', items: ['Sink every ship on the other side.'] },
  ],
};

export const HOWTO = { draft: draughts, connect4, whot, jackpot, blackjack, wordhunt, archery, chess, ludo, pool, hoops: hoopsH, tanks: tanksH, racing: racingH, wordduel: wordduelH, crossword: crosswordH, pieces: piecesH, picture: pictureH, numduel: numduelH, rps: rpsH, blocks: blocksH, bubbles: bubblesH, knockout: knockoutH, sea: seaH };
