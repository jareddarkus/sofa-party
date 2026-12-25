// Bumped by one every time something is published, and shown beside the logo.
export const VERSION = 'v1';

export function mark() {
  for (const logo of document.querySelectorAll('#loading img, h1.logo'))
    if (!logo.nextElementSibling?.classList.contains('ver')) logo.insertAdjacentHTML('afterend', `<small class="ver">${VERSION}</small>`);
  const who = document.getElementById('who');
  if (who) who.dataset.v = VERSION;
}
