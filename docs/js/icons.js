// The little pictures in the interface can be the usual emoji or Tabler icons. Swapping happens on whatever is on
// screen, so nothing else has to know which is in use. Playing pieces, cards and food stay as they are.
import { TABLER } from './tabler.js';

const FIND = new RegExp(`(${Object.keys(TABLER).join('|')})\\uFE0F?`, 'gu');
const LEAVE = 'svg, input, textarea, script, style, option, .grid, .playing, .ti';
let on = false;

function draw(node) {
  if (node.nodeType === 3) {
    const parent = node.parentElement;
    if (!parent || parent.closest(LEAVE)) return;
    FIND.lastIndex = 0;
    if (!FIND.test(node.data)) return;
    const parts = node.data.split(FIND);           // text, emoji, text, emoji, text…
    node.replaceWith(...parts.map((part, i) => {
      if (!(i % 2)) return part;
      const icon = document.createElement('span');
      icon.className = 'ti';
      icon.dataset.e = part;
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${TABLER[part]}</svg>`;
      return icon;
    }).filter(part => part !== ''));
  } else if (node.nodeType === 1 && !node.closest(LEAVE)) [...node.childNodes].forEach(draw);
}

export function useTabler(wanted) {
  if (wanted === on) return;
  on = wanted;
  if (on) draw(document.body);
  else for (const icon of document.querySelectorAll('.ti')) icon.replaceWith(icon.dataset.e);
}

// call once, after the translator has started watching, so words are translated before icons go in
export function watchIcons() {
  new MutationObserver(list => {
    if (!on) return;
    for (const m of list) m.type === 'characterData' ? draw(m.target) : m.addedNodes.forEach(draw);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
