// The WeParty! logo: our own fat, rounded letters drawn as strokes, stacked into a sticker.
// The same drawing is used on the screens, the phones and the stadium banners.

// [path, width, colour group, tilt, drop, shine]
// the shine is one curved gleam per letter (two on the y and the !), lit from the top left and bent like the letter
const LETTERS = [
  ['M0 0 L17 80 L35 28 L53 80 L70 0', 70, 'we', -9, 4, 'M-1 19 L-3.5 6 Q-5 -3.5 3.5 -4'],
  ['M4 52 H48 C48 34 39 25 26 25 C12 25 3 37 3 52 C3 69 14 80 29 80 C38 80 44 77 48 71', 50, 'we', 5, -3, 'M2 41 Q5 26 20 22'],
  ['M4 80 V2 H27 C47 2 54 12 54 25 C54 40 43 49 27 49 H5', 54, 'party', -6, -6, 'M33 -1.5 Q52 -1 56.5 17'],
  ['M50 52 C50 36 40 26 26 26 C12 26 2 37 2 53 C2 69 12 80 26 80 C40 80 50 69 50 52 M50 28 V80', 50, 'party', 6, 4, 'M1 43 Q4 28 19 23'],
  ['M4 80 V28 M4 52 C6 35 18 24 36 28', 36, 'party', -5, -4, 'M7 37 Q15 23 30 23.5'],
  ['M14 6 V62 C14 78 25 83 38 76 M2 29 H35', 38, 'party', 7, 3, 'M10 16 Q8.5 2 17 2'],
  ['M2 27 L25 77 M48 27 L27 74 C21 91 14 99 2 98', 48, 'party', -5, -5, 'M-1.5 31 Q-3 23 4.5 23 M24 85 Q19 93 10 94.5'],
  ['M9 2 L8 50 M8 79 L8 79.5', 16, 'party', 10, -2, 'M5 18 Q3 -3 12.5 -2 M4.5 79 Q4.5 74.5 9.5 74.5'],
];
const INK = '#241c4a';
const FILL = { we: ['#2b2b36', '#000000'], party: ['#2f8cff', '#2457d6'] };

const star = (x, y, r, colour, turn = 0) => {
  const at = Array.from({ length: 10 }, (_, i) => { const a = turn + i * Math.PI / 5, k = i % 2 ? r * .46 : r; return `${(x + Math.sin(a) * k).toFixed(1)},${(y - Math.cos(a) * k).toFixed(1)}`; });
  return `<polygon points="${at.join(' ')}" fill="${colour}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
};
const bit = (x, y, turn, colour) => `<rect x="-8" y="-4" width="16" height="8" rx="3" fill="${colour}" transform="translate(${x} ${y}) rotate(${turn})"/>`;

export function logoSVG(size = null) {
  let x = 46;
  const placed = LETTERS.map(([d, w, group, tilt, drop, shine], i) => {
    const at = `translate(${x} ${48 + drop}) rotate(${tilt} ${w / 2} 45)`;
    x += w + (i === 1 ? 46 : 27);                                  // a breath between the two words
    return { d, at, group, i, shine };
  });
  const width = x + 24, height = 196;
  const layer = draw => placed.map(l => `<g class="lt" style="animation-delay:${l.i * .09}s"><g transform="${l.at}" fill="none" stroke-linecap="round" stroke-linejoin="round">${draw(l)}</g></g>`).join('');
  const line = (d, colour, w, extra = '') => `<path d="${d}" stroke="${colour}" stroke-width="${w}" ${extra}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"${size ? ` width="${size}" height="${size * height / width}"` : ''} aria-label="WeParty!" role="img">
<defs><linearGradient id="wp-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff27a"/><stop offset="1" stop-color="#ff9f1c"/></linearGradient></defs>
${layer(l => line(l.d, INK, 46, 'transform="translate(0 10)"') + line(l.d, INK, 46))}
${layer(l => line(l.d, l.group === 'we' ? 'url(#wp-gold)' : '#ffffff', 35))}
${layer(l => line(l.d, FILL[l.group][1], 22, 'transform="translate(0 2)"') + line(l.d, FILL[l.group][0], 19) + line(l.shine, '#ffffff', 4.5, 'opacity=".8"'))}
${star(24, 34, 19, '#ffd23f', -.3)}${star(width - 24, 40, 15, '#ff5fa2', .35)}${star(width - 62, 176, 11, '#4fe0c0', .2)}
${bit(70, 178, -24, '#ff5fa2')}${bit(width / 2 - 20, 18, 18, '#4fe0c0')}${bit(width / 2 + 52, 180, -12, '#ffd23f')}${bit(width - 130, 16, -30, '#8f6bff')}${bit(30, 120, 55, '#8f6bff')}
</svg>`;
}

// put it wherever there is an empty h1.logo
export function fillLogos(root = document) {
  for (const h of root.querySelectorAll('h1.logo:empty')) h.innerHTML = logoSVG();
}
