import { cyl, box, THREE } from '../stage.js';
import { deck, best, payouts, pretty, HANDS, RANKS } from '../rules/poker.js';
import { esc, nameTag } from './common.js';

const MAX_HANDS = 10;
const face = c => `<span class="playing ${/[♥♦]/.test(c) ? 'red' : ''}">${pretty(c)}</span>`;

export default {
  create(ctx) {
    const seats = ctx.players.map(p => ({ id: p.id, p, stack: 1000 }));
    let dealer = ctx.rand(seats.length), handNo = 0, cards, board, street, current, minRaise, turn, timer, message = '', revealed = false;
    ctx.stage.floor('#7a5a44', 50, -1.4);
    const felt = ctx.stage.add(cyl(4.6, 4.6, .3, '#2f8f63', 0, -.15, 0, 48));
    const rim = ctx.stage.add(cyl(4.9, 4.9, .24, '#8a5a3c', 0, -.22, 0, 48));
    felt.scale.z = rim.scale.z = .72;
    const chips = new THREE.Group();
    ctx.stage.add(chips);
    seats.forEach((s, i) => {
      const a = i / seats.length * Math.PI * 2 + Math.PI / 2 + Math.PI / seats.length;
      s.x = Math.cos(a) * 5.6; s.z = Math.sin(a) * 4.2;
      s.actor = ctx.stage.actor(s.p);
      s.actor.idle = 'Sit_Chair_Idle';
      s.actor.place(s.x, -1.1, s.z).face(0, 0).play('Sit_Chair_Idle');
      nameTag(ctx, s.actor);
      ctx.stage.add(box(1.2, .2, 1.2, '#8a5a3c', s.x * 1.04, -1.3, s.z * 1.04));
    });
    ctx.stage.camera([0, 10.5, 11.5], [0, -.4, .3], true);

    const inHand = () => seats.filter(s => !s.folded && !s.out);
    const canAct = () => inHand().filter(s => s.stack > 0);
    const pot = () => seats.reduce((n, s) => n + (s.total ?? 0), 0);
    const nextSeat = (i, ok) => { for (let k = 1; k <= seats.length; k++) { const j = (i + k) % seats.length; if (ok(seats[j])) return j; } return -1; };

    function drawChips() {
      chips.clear();
      seats.forEach(s => {
        const n = Math.min(12, Math.ceil((s.bet ?? 0) / 40));
        for (let k = 0; k < n; k++) chips.add(cyl(.2, .2, .08, s.p.color, s.x * .55, .05 + k * .085, s.z * .55, 16));
      });
      const n = Math.min(40, Math.ceil((pot() - seats.reduce((t, s) => t + (s.bet ?? 0), 0)) / 60));
      for (let k = 0; k < n; k++) chips.add(cyl(.2, .2, .08, ['#ef6f6c', '#f7d154', '#4f8fe0'][k % 3], (k % 4 - 1.5) * .45, .05 + Math.floor(k / 4) * .085, -.9, 16));
    }

    function hud() {
      drawChips();
      const rows = seats.map((s, i) => `<span class="pill" style="border-color:${s.p.color};opacity:${s.folded || s.out ? .45 : 1};${i === turn ? 'background:#f7d154' : ''}">${i === dealer ? '🔘 ' : ''}${esc(s.p.name)} · ${s.stack}${s.bet ? ` <small>(${s.bet})</small>` : ''}</span>`).join('');
      const shown = revealed ? inHand().map(s => `<div style="display:inline-block;margin:.3em .8em"><b style="color:${s.p.color}">${esc(s.p.name)}</b><div class="cards">${cards[s.id].map(face).join('')}</div><small>${s.score ? HANDS[s.score[0]] : ''}</small></div>`).join('') : '';
      ctx.hud(`<div class="bar" style="flex-wrap:wrap;justify-content:center;width:96%;white-space:normal">${rows}</div>
        <div class="panel low"><div class="big">Bote: ${pot()}</div><div class="cards">${[0, 1, 2, 3, 4].map(i => board[i] ? face(board[i]) : '<span class="playing back"></span>').join('')}</div>${shown ? `<div>${shown}</div>` : ''}<div class="big">${esc(message)}</div></div>`);
    }

    function handName(s) {
      if (board.length) return HANDS[best([...cards[s.id], ...board])[0]];
      return cards[s.id][0][0] === cards[s.id][1][0] ? 'Pareja' : '';
    }
    function views() {
      seats.forEach((s, i) => {
        const mine = i === turn;
        const view = { k: 'cards', title: s.out ? 'Sin fichas' : mine ? '¡Te toca!' : s.folded ? 'Te has retirado' : 'Espera…', cards: s.out ? [] : cards[s.id].map(pretty), info: s.out ? '' : [`Tienes ${s.stack} fichas`, handName(s)].filter(Boolean).join(' · '), options: [] };
        if (mine) {
          const toCall = current - s.bet;
          const o = view.options;
          o.push({ id: 'fold', label: 'Me retiro', color: '#8a8f98' });
          o.push(toCall ? { id: 'call', label: toCall >= s.stack ? `All-in ${s.stack}` : `Igualar ${toCall}`, color: '#4f8fe0' } : { id: 'call', label: 'Paso', color: '#4fb286' });
          const raise = to => Math.min(s.bet + s.stack, to);
          const half = raise(current + Math.max(minRaise, Math.round(pot() / 2 / 10) * 10)), full = raise(current + Math.max(minRaise * 2, pot()));
          if (s.stack > toCall) {
            if (half < s.bet + s.stack) o.push({ id: 'r' + half, label: `Subir a ${half}`, color: '#f6a04d' });
            if (full > half && full < s.bet + s.stack) o.push({ id: 'r' + full, label: `Subir a ${full}`, color: '#f6a04d' });
            o.push({ id: 'r' + (s.bet + s.stack), label: `¡All-in! (${s.stack})`, color: '#ef6f6c' });
          }
          view.bot = rng => botChoice(s, toCall, half, rng);
        }
        ctx.view(s.id, view);
      });
    }
    function botChoice(s, toCall, half, rng) {
      let strength;
      if (!board.length) {
        const [a, b] = cards[s.id].map(c => RANKS.indexOf(c[0]));
        strength = (a + b) / 30 + (a === b ? .35 : 0) + (cards[s.id][0][1] === cards[s.id][1][1] ? .08 : 0);
      } else {
        const score = best([...cards[s.id], ...board]);
        strength = [.15, .45, .7, .8, .85, .88, .94, .98, 1][score[0]];
      }
      strength += rng() * .3 - .1;
      if (strength > .85 && s.stack > toCall) return { a: 'r' + Math.min(half, s.bet + s.stack) };
      if (toCall && strength < .3 + Math.min(.4, toCall / 600)) return { a: 'fold' };
      return { a: 'call' };
    }

    function put(s, amount) {
      const n = Math.min(amount, s.stack);
      s.stack -= n; s.bet += n; s.total += n;
    }

    function deal() {
      seats.forEach(s => { s.out = s.stack <= 0; });
      const alive = seats.filter(s => !s.out);
      if (alive.length < 2 || handNo >= MAX_HANDS) return finish();
      handNo++;
      revealed = false;
      message = `Mano ${handNo} de ${MAX_HANDS}`;
      const d = ctx.shuffle(deck());
      cards = {}; board = []; street = 0;
      seats.forEach(s => { s.bet = s.total = 0; s.folded = s.out; s.score = null; s.acted = false; cards[s.id] = s.out ? [] : [d.pop(), d.pop()]; });
      cards.deck = d;
      dealer = nextSeat(dealer, s => !s.out);
      const small = alive.length === 2 ? dealer : nextSeat(dealer, s => !s.out);
      const big = nextSeat(small, s => !s.out);
      const blind = 10 * 2 ** Math.floor((handNo - 1) / 3);
      put(seats[small], blind); put(seats[big], blind * 2);
      current = blind * 2; minRaise = blind * 2;
      ctx.sound('card');
      ask(big);
    }

    // find who acts after seat i, or move to the next street
    function ask(i) {
      ctx.cancel(timer);
      const pending = s => !s.folded && !s.out && s.stack > 0 && (!s.acted || s.bet < current);
      const lonely = canAct().length === 1 && canAct()[0].bet >= current;
      turn = inHand().length < 2 || lonely ? -1 : nextSeat(i, pending);
      hud();
      views();
      if (turn < 0) { timer = ctx.wait(1, advance); return; }
      ctx.buzz(seats[turn].id);
      timer = ctx.wait(40, () => act(seats[turn].bet < current ? 'fold' : 'call'));
    }

    function act(a) {
      const s = seats[turn];
      s.acted = true;
      if (a === 'fold') { s.folded = true; s.actor.play('Sit_Floor_Idle'); message = `${s.p.name} se retira`; }
      else if (a === 'call') { message = current > s.bet ? `${s.p.name} iguala` : `${s.p.name} pasa`; put(s, current - s.bet); ctx.sound(message.endsWith('pasa') ? 'tap' : 'place'); }
      else {
        const to = Math.min(+a.slice(1), s.bet + s.stack);
        if (to > current) {
          minRaise = Math.max(minRaise, to - current);
          current = to;
          seats.forEach(o => { if (o !== s) o.acted = false; });
        }
        put(s, to - s.bet);
        message = s.stack ? `${s.p.name} sube a ${to}` : `¡${s.p.name} va con todo!`;
        s.actor.play(s.stack ? 'Interact' : 'Cheer', false, 1.2);
        ctx.sound(s.stack ? 'place' : 'bell');
      }
      ask(turn);
    }

    function advance() {
      if (inHand().length < 2) return showdown(false);
      if (street === 3) return showdown(true);
      street++;
      board.push(...Array.from({ length: street === 1 ? 3 : 1 }, () => cards.deck.pop()));
      seats.forEach(s => { s.bet = 0; s.acted = false; });
      current = 0; minRaise = 20;
      message = ['', 'El flop', 'El turn', 'El river'][street];
      ctx.sound('card');
      ask(dealer);
    }

    function showdown(show) {
      turn = -1;
      if (show) inHand().forEach(s => s.score = best([...cards[s.id], ...board]));
      const win = payouts(seats.map(s => ({ id: s.id, total: s.total, folded: s.folded, score: s.score })));
      const winners = seats.filter(s => win[s.id] > 0 && (!show || win[s.id] > s.total || inHand().length === 1));
      seats.forEach(s => { s.stack += win[s.id]; s.bet = s.total = 0; });
      revealed = show;
      message = winners.length ? `${winners.map(s => s.p.name).join(' y ')} se lleva ${winners.map(s => win[s.id]).join(' y ')}${show ? ' con ' + HANDS[winners[0].score[0]] : ''}` : 'Bote repartido';
      winners.forEach(s => s.actor.play('Cheer', false, 3));
      ctx.sound('good');
      hud();
      views();
      ctx.wait(show ? 6 : 2.5, () => { seats.forEach(s => s.actor.play('Sit_Chair_Idle')); deal(); });
    }

    function finish() {
      turn = -1;
      const top = Math.max(...seats.map(s => s.stack));
      ctx.end({ winners: seats.filter(s => s.stack === top).map(s => s.id), scores: Object.fromEntries(seats.map(s => [s.id, s.stack])) });
    }

    deal();
    return {
      input(id, msg) {
        if (turn < 0 || id !== seats[turn].id) return;
        const a = String(msg.a);
        if (a === 'fold' || a === 'call' || /^r\d+$/.test(a)) act(a);
      },
    };
  },
};
