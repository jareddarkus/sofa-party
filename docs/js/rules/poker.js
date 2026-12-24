// Texas hold'em hand ranking. Cards are strings like "A♠", "T♥".
export const RANKS = '23456789TJQKA';
export const SUITS = '♠♥♦♣';
export const deck = () => [...SUITS].flatMap(s => [...RANKS].map(r => r + s));
export const HANDS = ['Carta alta', 'Pareja', 'Doble pareja', 'Trío', 'Escalera', 'Color', 'Full', 'Póker', 'Escalera de color'];
export const pretty = c => c.replace('T', '10');

// score of exactly five cards: array compared element by element
export function score5(cards) {
  const values = cards.map(c => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a);
  const flush = cards.every(c => c[1] === cards[0][1]);
  const unique = [...new Set(values)];
  let straight = 0;
  if (unique.length === 5) {
    if (values[0] - values[4] === 4) straight = values[0];
    else if (values[0] === 14 && values[1] === 5) straight = 5;
  }
  const groups = unique.map(v => [values.filter(x => x === v).length, v]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const kickers = groups.map(g => g[1]);
  if (straight && flush) return [8, straight];
  if (groups[0][0] === 4) return [7, ...kickers];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...kickers];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (groups[0][0] === 3) return [3, ...kickers];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...kickers];
  if (groups[0][0] === 2) return [1, ...kickers];
  return [0, ...values];
}
export function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
}
export function best(cards) {
  let top = null;
  const n = cards.length;
  const pick = (start, chosen) => {
    if (chosen.length === 5) { const s = score5(chosen); if (!top || compare(s, top) > 0) top = s; return; }
    for (let i = start; i <= n - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return top;
}

// split the pot (with side pots) between the hands still in. seats: [{ id, total, folded, score }]
export function payouts(seats) {
  const out = Object.fromEntries(seats.map(s => [s.id, 0]));
  const levels = [...new Set(seats.filter(s => s.total > 0).map(s => s.total))].sort((a, b) => a - b);
  let previous = 0, carry = 0;
  for (const level of levels) {
    const pot = seats.reduce((sum, s) => sum + Math.max(0, Math.min(s.total, level) - previous), 0) + carry;
    const eligible = seats.filter(s => !s.folded && s.total >= level);
    previous = level;
    if (!eligible.length) { carry = pot; continue; }
    carry = 0;
    const top = eligible.reduce((b, s) => !b || compare(s.score ?? [0], b) > 0 ? s.score ?? [0] : b, null);
    const winners = eligible.filter(s => compare(s.score ?? [0], top) === 0);
    winners.forEach((w, i) => out[w.id] += Math.floor(pot / winners.length) + (i < pot % winners.length ? 1 : 0));
  }
  if (carry) { const w = seats.find(s => !s.folded); out[w.id] += carry; }
  return out;
}
