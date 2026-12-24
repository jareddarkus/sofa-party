// The loading screen: gets everything ready up front, so nothing stutters later.
const box = document.getElementById('loading');
const fill = box?.querySelector('i'), amount = box?.querySelector('b');
if (box && localStorage.spanish === '1') box.querySelector('span').textContent = 'Cargando…';

export function progress(part) {
  if (!box) return;
  fill.style.transform = `scaleX(${part})`;
  amount.textContent = `${Math.round(part * 100)}%`;
}

// Runs a list of jobs a few at a time, moving the bar from one mark to another. A job that fails never stops the rest,
// and nobody waits for ever on a bad connection.
export async function run(jobs, from = 0, to = 1, together = 6) {
  let next = 0, done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      await Promise.race([Promise.resolve().then(job).catch(e => console.warn('loading', e)), new Promise(r => setTimeout(r, 20000))]);
      progress(from + (to - from) * ++done / jobs.length);
    }
  };
  await Promise.all(Array.from({ length: together }, worker));
}

export const file = path => () => fetch(path).then(r => r.blob());

export function finish() {
  if (!box) return;
  progress(1);
  box.classList.add('gone');
  setTimeout(() => box.remove(), 500);
}
