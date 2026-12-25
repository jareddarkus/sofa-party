// The instructions shown before each game, on the TV and on every phone: three pictures and a few words.
// Each entry: [what the finger does, text, text over the game's photo, goal picture, text]
const STEPS = {
  tictactoe: ['tap', 'Toca una casilla', 'Por turnos, en equipo', '🏆', 'Tres en línea, dos veces'],
  connect4: ['tap', 'Elige columna', 'Caen las fichas', '🏆', 'Junta cuatro'],
  chess: ['tap', 'Toca pieza y casilla', 'Os turnáis en equipo', '👑', 'Jaque mate'],
  conquest: ['tap', 'Toca tus hexágonos', 'Ataca a los vecinos', '🏝️', 'Ten más isla'],
  poker: ['tap', 'Iguala, sube o retírate', 'Tus cartas, solo en tu móvil', '💰', 'Acaba con más fichas'],
  werewolf: ['tap', 'Mira tu papel secreto', 'Hablad y votad', '🐺', 'Cazad al lobo'],
  impostor: ['tap', 'Mira tu palabra en secreto', 'Di una pista en voz alta', '🕵️', 'Votad al impostor'],
  karts: ['stick', 'Móvil en horizontal y gira', 'Derrapa en las curvas', '🏁', 'Llega primero'],
  planes: ['stick', 'Pilota con la palanca', 'Pasa por los aros', '🏁', 'Llega con más puntos'],
  sumo: ['stick', 'Muévete y da puñetazos', 'Tira a los demás', '🌊', 'No te caigas'],
  drawing: ['draw', 'Dibuja con el dedo', 'Los demás escriben qué es', '⚡', 'Rápido da más puntos'],
  whoismost: ['tap', 'Vota a alguien', 'Adivina qué votan', '🧠', 'Acierta más veces'],
  trivia: ['tap', 'Elige respuesta', 'Si fallas, se abre el suelo', '❤️', 'No pierdas tres vidas'],
  bowling: ['up', 'Gira el móvil para apuntar', 'Mantén, balancea y suelta', '🎳', 'Tira todos los bolos'],
  tennis: ['swing', 'Gira el móvil para apuntar', 'Golpea cuando llegue la bola', '🏆', 'Que no la devuelvan'],
  pingpong: ['swing', 'Gira el móvil para apuntar', 'Golpea cuando llegue la bola', '🏆', 'Que no la devuelvan'],
  archery: ['swing', 'Apunta moviendo el móvil', 'Mantén para tensar y suelta', '🎯', 'Ojo con el viento'],
  cooking: ['stick', 'Muévete y pulsa el botón', 'Coge, corta y cocina', '🛎️', 'Sirve en la campana verde'],
  football: ['stick', 'Muévete con la palanca', 'Dale una patada', '🥅', 'Marca cinco goles'],
  swords: ['swing', 'Corta moviendo el móvil', 'Cruza la espada para parar', '🌊', 'Tírale al agua'],
  creatures: ['tap', 'Elige bicho y ataque', 'Combate por turnos', '🏆', 'Sé el último en pie'],
};

const finger = '<g class="finger"><circle r="11" fill="#f6a04d" stroke="#fff" stroke-width="3"/></g>';
const arrow = d => `<path d="${d}" fill="none" stroke="#4fb286" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
const phone = inside => `<rect x="56" y="8" width="48" height="104" rx="10" fill="#fff" stroke="#4a3428" stroke-width="4"/><path d="M72 16h16" stroke="#4a3428" stroke-width="4" stroke-linecap="round"/>${inside}`;
const GESTURES = {
  tap: phone('<rect x="65" y="34" width="30" height="16" rx="8" fill="#eadfc8"/><rect x="65" y="58" width="30" height="16" rx="8" fill="#4fb286"/><rect x="65" y="82" width="30" height="16" rx="8" fill="#eadfc8"/>') + `<g transform="translate(86 68)">${finger}</g>`,
  up: phone(arrow('M80 80V36M68 48l12-12 12 12')) + `<g transform="translate(80 92)">${finger}</g>`,
  drag: phone('<circle cx="80" cy="44" r="15" fill="none" stroke="#ef6f6c" stroke-width="4"/><circle cx="80" cy="44" r="4" fill="#ef6f6c"/>' + arrow('M80 88L80 66')) + `<g transform="translate(80 88)">${finger}</g>`,
  stick: phone('<circle cx="80" cy="58" r="19" fill="#eadfc8"/><circle cx="87" cy="52" r="10" fill="#4fb286"/><circle cx="80" cy="93" r="10" fill="#ef6f6c"/>') + `<g transform="translate(90 56)">${finger}</g>`,
  draw: phone(arrow('M66 78c6-40 14 6 20-18s8-14 9-22')) + `<g transform="translate(70 70)">${finger}</g>`,
  swing: `<g class="swing">${phone('<circle cx="80" cy="60" r="12" fill="#4fb286"/>')}</g>` + arrow('M34 36c-14 16-14 32 0 48M126 36c14 16 14 32 0 48'),
};

// Volleyball has more than one gesture, so each gets its own card.
const move = (path, color, extra = '') => `<svg viewBox="0 0 160 120">${phone(`<path d="${path}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>${extra}`)}</svg>`;
const VOLLEY = [
  [move('M80 88V40M64 56l16-16 16 16', '#2fae66'), 'Golpe hacia ARRIBA', 'Saca, recibe y coloca'],
  [move('M80 36v48M64 68l16 16 16-16', '#e2483d'), 'Latigazo hacia ABAJO', 'Remata. Hacia arriba, dejada'],
  [move('M80 92V46M66 58l14-14 14 14', '#2f6fe4', '<path d="M62 30h36" stroke="#2f6fe4" stroke-width="7" stroke-linecap="round"/>'), 'Súbelo cuando rematen', 'Bloquea, inclinado a su lado'],
  ['<svg viewBox="0 0 160 120"><circle cx="80" cy="60" r="46" fill="none" stroke="#2f6fe4" stroke-width="7"><animate attributeName="r" values="52;22;52" dur="1.6s" repeatCount="indefinite"/></circle><circle cx="80" cy="60" r="22" fill="none" stroke="#4a3428" stroke-width="3"/></svg>', 'Cuando el aro se cierre', 'Acaba apuntando a izquierda o derecha'],
];

export function stepsHTML(id) {
  if (id === 'volleyball') return `<ol class="steps four">${VOLLEY.map(([picture, first, then], i) => `<li style="--i:${i}"><div>${picture}<em>${i + 1}</em></div><span>${first}</span><small>${then}</small></li>`).join('')}</ol>
    <p><b>Tu personaje corre solo. La flecha sobre su cabeza dice qué gesto toca.</b></p>`;
  const [gesture, first, second, goal, third] = STEPS[id];
  const photo = new URL(`../assets/how/${id}.jpg`, import.meta.url).href;
  const pictures = [
    `<svg class="${gesture}" viewBox="0 0 160 120">${GESTURES[gesture]}</svg>`,
    `<img src="${photo}" alt="">`,
    `<b class="goal">${goal}</b>`,
  ];
  return `<ol class="steps">${[first, second, third].map((text, i) => `<li style="--i:${i}"><div>${pictures[i]}<em>${i + 1}</em></div><span>${text}</span></li>`).join('')}</ol>`;
}

// how long "¡Vamos!" stays locked, so nobody skips the pictures by accident
export const LOCK_MS = 1800;
