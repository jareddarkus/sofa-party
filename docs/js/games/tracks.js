// Four circuits of our own. Each is a loop round a centre: how far out, and how high, every 22.5 degrees.
import { THREE } from '../stage.js';

export const SAMPLES = 720, HALF = 7.5, FLOOR = -1.5;
const RAMP_LENGTH = 10, RAMP_HEIGHT = 1.9, GAP = 11;

export const TRACKS = [
  { name: 'Playa Coco', sky: '#8fd0f4', ground: '#f4dc9b', surface: 'sand', road: '#8a8fa6', curb: ['#ef6f6c', '#ffffff'], side: '#c99a5b', liquid: '#2fb6d6', decor: 'beach',
    r: [104, 104, 104, 92, 70, 82, 112, 118, 100, 76, 66, 88, 106, 96, 84, 96], h: [0, 0, 0, 1, 3, 5, 5, 3, 1, 0, 0, 0, 2, 2, 0, 0], jumps: [.05] },
  { name: 'Bosque Pino', sky: '#a9d8f0', ground: '#74b857', surface: 'grass', road: '#7d7486', curb: ['#f2b63c', '#4a3428'], side: '#8a6440', liquid: '#3f8fd0', decor: 'forest',
    r: [96, 116, 96, 74, 90, 66, 86, 104, 120, 120, 118, 82, 64, 80, 106, 92], h: [0, 2, 6, 8, 6, 3, 1, 0, 0, 0, 0, 2, 4, 3, 1, 0], jumps: [.53] },
  { name: 'Cañón Rojo', sky: '#f7c9a0', ground: '#d9814f', surface: 'sand', road: '#8b6f6a', curb: ['#ffffff', '#b8452f'], side: '#a6502f', liquid: '#ff7a2a', decor: 'desert',
    r: [118, 118, 112, 84, 62, 72, 100, 96, 72, 92, 114, 114, 110, 80, 72, 98], h: [0, 0, 0, 3, 7, 7, 5, 2, 0, 0, 0, 0, 0, 3, 3, 1], jumps: [.035, .66] },
  { name: 'Cumbre Nevada', sky: '#bcd6f7', ground: '#eef4fb', surface: 'sand', road: '#6f7896', curb: ['#4f8fe0', '#ffffff'], side: '#b7c6dd', liquid: '#7fd4ee', decor: 'snow',
    r: [90, 72, 94, 116, 116, 114, 86, 70, 92, 70, 84, 110, 110, 110, 92, 106], h: [1, 3, 2, 0, 0, 0, 2, 5, 9, 7, 3, 0, 0, 0, 0, 1], jumps: [.22, .73] },
];

export function buildTrack(def) {
  const points = def.r.map((r, i) => { const a = i / def.r.length * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r, def.h[i], Math.sin(a) * r); });
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
  const list = curve.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
  const step = curve.getLength() / SAMPLES;
  const at = list.map((p, i) => {
    const a = list[(i + SAMPLES - 1) % SAMPLES], b = list[(i + 1) % SAMPLES];
    const fx = b.x - a.x, fz = b.z - a.z, d = Math.hypot(fx, fz) || 1;
    return { x: p.x, z: p.z, h: Math.max(0, p.y), fx: fx / d, fz: fz / d, rx: -fz / d, rz: fx / d, gap: false, ramp: false };
  });
  // a jump: the road rises to a lip and stops, and carries on a little further along
  const R = Math.round(RAMP_LENGTH / step), G = Math.round(GAP / step), jumps = [];
  for (const where of def.jumps) {
    const lip = Math.round(where * SAMPLES);
    for (let i = 0; i <= R; i++) { const s = at[(lip - R + i + SAMPLES) % SAMPLES]; s.h += RAMP_HEIGHT * i / R; s.ramp = true; }
    for (let i = 1; i <= G; i++) at[(lip + i) % SAMPLES].gap = true;
    jumps.push({ lip, from: (lip - R + SAMPLES) % SAMPLES, to: (lip + G + 1) % SAMPLES });
  }
  const wrap = i => ((i % SAMPLES) + SAMPLES) % SAMPLES;
  return {
    at, step, jumps, length: step * SAMPLES, wrap,
    sample: i => at[wrap(i)],
    // the nearest slice of road, looking around where we were
    near(x, z, from) {
      let best = from, far = Infinity;
      for (let i = from - 12; i <= from + 22; i++) { const s = at[wrap(i)], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < far) { far = d; best = i; } }
      return best;
    },
    // how far along the slice, how far to the side, and the road's height there (nothing over a gap)
    on(x, z, i) {
      const s = at[wrap(i)];
      const along = (x - s.x) * s.fx + (z - s.z) * s.fz, side = (x - s.x) * s.rx + (z - s.z) * s.rz;
      const other = at[wrap(i + (along >= 0 ? 1 : -1))], k = Math.min(1, Math.abs(along) / step);
      return { side, height: s.gap ? -Infinity : s.h + ((other.gap ? s.h : other.h) - s.h) * k };
    },
    // a point on the road, `side` to the right of the middle
    point(i, side = 0, up = 0) { const s = at[wrap(i)]; return new THREE.Vector3(s.x + s.rx * side, s.h + up, s.z + s.rz * side); },
  };
}
