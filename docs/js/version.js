// Bumped by one every time something is published, and shown beside the logo.
export const VERSION = 'v6';

let extra = '';
// the television's frame rate, always in a corner: a slow picture feels exactly like a slow controller
export function meter() {
  const el = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'meter' }));
  let frames = 0, since = performance.now();
  const frame = now => {
    frames++;
    if (now - since >= 1000) { el.textContent = `${VERSION} · ${Math.round(frames * 1000 / (now - since))} fps`; frames = 0; since = now; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function mark(note) {
  if (note) extra = ' · ' + note;
  for (const logo of document.querySelectorAll('#loading img, h1.logo'))
    if (!logo.nextElementSibling?.classList.contains('ver')) logo.insertAdjacentHTML('afterend', `<small class="ver">${VERSION}</small>`);
  const who = document.getElementById('who');
  if (who) who.dataset.v = VERSION + extra;
}
