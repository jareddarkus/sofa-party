// Every secret word for "El impostor": [category, word].
import a from './words1.js';
import b from './words2.js';
import c from './words3.js';
import d from './words4.js';
import e from './words5.js';
import f from './words6.js';
import g from './words7.js';
import h from './words8.js';

export const CATEGORIES = Object.fromEntries(Object.entries({ ...a, ...b, ...c, ...d, ...e, ...f, ...g, ...h }).map(([name, list]) => [name, [...new Set(list.split(',').map(w => w.trim()).filter(Boolean))]]));
// each word once, under the first category that lists it
const seen = new Set();
export const WORDS = Object.entries(CATEGORIES).flatMap(([category, list]) => list.filter(w => !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())).map(word => [category, word]));
