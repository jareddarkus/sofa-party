// k-in-a-row on a grid (tic-tac-toe and connect four), with a small minimax for the bots.
export function winner(cells, cols, rows, k) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v = cells[r * cols + c];
    if (v === null) continue;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const line = [r * cols + c];
      for (let i = 1; i < k; i++) {
        const x = c + dc * i, y = r + dr * i;
        if (x < 0 || x >= cols || y < 0 || y >= rows || cells[y * cols + x] !== v) break;
        line.push(y * cols + x);
      }
      if (line.length === k) return { side: v, line };
    }
  }
  return null;
}

export const dropCell = (cells, cols, rows, col) => {
  for (let r = rows - 1; r >= 0; r--) if (cells[r * cols + col] === null) return r * cols + col;
  return -1;
};

// gravity = true means moves are columns
export function bestMove(cells, cols, rows, k, side, gravity, depth, rng = Math.random) {
  const moves = () => gravity
    ? Array.from({ length: cols }, (_, c) => ({ move: c, cell: dropCell(cells, cols, rows, c) })).filter(m => m.cell >= 0).sort((a, b) => Math.abs(a.move - (cols - 1) / 2) - Math.abs(b.move - (cols - 1) / 2))
    : cells.map((v, i) => ({ move: i, cell: i })).filter(m => cells[m.cell] === null);
  function score(who) {
    let total = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const ex = c + dc * (k - 1), ey = r + dr * (k - 1);
      if (ex < 0 || ex >= cols || ey < 0 || ey >= rows) continue;
      let mine = 0, theirs = 0;
      for (let i = 0; i < k; i++) {
        const v = cells[(r + dr * i) * cols + c + dc * i];
        if (v === who) mine++; else if (v !== null) theirs++;
      }
      if (!theirs) total += mine * mine; else if (!mine) total -= theirs * theirs * 1.1;
    }
    return total;
  }
  function search(who, d, alpha, beta) {
    const list = moves();
    if (!list.length) return { value: 0 };
    let best = null;
    for (const m of list) {
      cells[m.cell] = who;
      let value;
      if (winner(cells, cols, rows, k)) value = 10000 + d;
      else if (d === 0) value = score(who);
      else value = -search(1 - who, d - 1, -beta, -alpha).value;
      cells[m.cell] = null;
      if (!best || value > best.value || (value === best.value && d === depth && rng() < .25)) best = { value, move: m.move };
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return best;
  }
  return search(side, depth, -Infinity, Infinity).move;
}
