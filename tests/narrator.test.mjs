import test from 'node:test';
import assert from 'node:assert/strict';
import { createNarrator } from '../docs/js/narrator.js';

test('the narrator remembers the votes and never leaves a gap in a sentence', () => {
  for (const spanish of [true, false]) {
    let seed = 1;
    const teller = createNarrator(() => (seed = seed * 48271 % 2147483647) / 2147483647, spanish);
    const people = ['Ana', 'Beto', 'Cris', 'Dani', 'Eva', 'Fito'].map((name, i) => ({ id: 'p' + i, name }));
    teller.remember({ p0: 'p5', p1: 'p5', p2: 'p0', p3: 'p0', p4: '-' }, 'p5', false, people);
    teller.remember({ p0: 'p1', p1: 'p0' }, null, false, people);
    const said = new Set();
    for (let i = 0; i < 400; i++) said.add(teller.remark({ alive: people.slice(0, 5), wolves: 1, day: 1 + (i % 30) }));
    for (const s of said) assert.ok(!/[{}]|undefined|null|NaN/.test(s), s);
    assert.ok(said.size > 100, `${said.size}`);
    assert.ok([...said].some(s => s.includes('Fito')), 'remembers the innocent who was thrown out');
    console.log([...said].slice(0, 8).join('\n'));
  }
});
