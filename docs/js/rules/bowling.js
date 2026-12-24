// Ten-pin scoring over any number of frames. rolls: flat list of pins per ball.
export function score(rolls, frames) {
  let total = 0, i = 0;
  for (let f = 0; f < frames && i < rolls.length; f++) {
    const a = rolls[i], b = rolls[i + 1] ?? 0;
    if (a === 10) { total += 10 + b + (rolls[i + 2] ?? 0); i += 1; }
    else if (a + b === 10) { total += 10 + (rolls[i + 2] ?? 0); i += 2; }
    else { total += a + b; i += 2; }
  }
  return total;
}
// where the player stands: { frame, ball, fresh (rack all pins again), done }
export function progress(rolls, frames) {
  let i = 0;
  for (let f = 0; f < frames - 1; f++) {
    if (i >= rolls.length) return { frame: f, ball: 0, fresh: true, done: false };
    if (rolls[i] === 10) { i += 1; continue; }
    if (i + 1 >= rolls.length) return { frame: f, ball: 1, fresh: false, done: false };
    i += 2;
  }
  const last = rolls.slice(i), frame = frames - 1;
  const [a, b] = last;
  if (!last.length) return { frame, ball: 0, fresh: true, done: false };
  if (last.length === 1) return { frame, ball: 1, fresh: a === 10, done: false };
  if (last.length === 2) {
    if (a !== 10 && a + b < 10) return { frame, ball: 1, fresh: false, done: true };
    return { frame, ball: 2, fresh: a + b === 10 || b === 10, done: false };
  }
  return { frame, ball: 2, fresh: false, done: true };
}
