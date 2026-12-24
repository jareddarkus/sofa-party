// ¿Quién de nosotros?: alternate between voting on each other and guessing a friend's choice.
import { esc, scoreboard, nameTag } from './common.js';
import { WHO, DILEMMAS, WHO_EN, DILEMMAS_EN } from '../../data/questions-friends.js';

const ROUNDS = 8;
export default {
  create(ctx) {
    const players = ctx.players, score = Object.fromEntries(players.map(p => [p.id, 0]));
    const who = ctx.shuffle(ctx.options.spanish ? WHO : WHO_EN), dilemmas = ctx.shuffle(ctx.options.spanish ? DILEMMAS : DILEMMAS_EN), stars = ctx.shuffle(players);
    let round = 0, answers, waiting = [], timer, resolve;
    ctx.stage.floor('#e7c9f0', 40);
    const actors = players.map((p, i) => {
      const a = ctx.stage.actor(p);
      const x = (i - (players.length - 1) / 2) * 1.9;
      a.place(x, 0, -Math.abs(x) * .12).face(0, 14);
      nameTag(ctx, a);
      return a;
    });
    const actor = id => actors[players.findIndex(p => p.id === id)];
    ctx.stage.camera([0, 4.6, Math.max(11, players.length * 2)], [0, 1.6, 0], true);
    const hud = (title, extra = '') => ctx.hud(`${scoreboard(players, p => score[p.id])}<div class="panel high"><div class="big">${esc(title)}</div>${extra}</div><div class="bar"><span class="pill">Ronda ${round}/${ROUNDS}</span></div>`);

    function ask(ids, view, seconds, then) {
      answers = {};
      waiting = [...ids];
      resolve = then;
      players.forEach(p => ctx.view(p.id, ids.includes(p.id) ? view(p) : { k: 'msg', title: 'Espera…', text: 'Te toca mirar.' }));
      ctx.cancel(timer);
      timer = ctx.wait(seconds, done);
    }
    function done() {
      ctx.cancel(timer);
      waiting = [];
      const then = resolve;
      resolve = null;
      then?.(answers);
    }
    const show = seconds => ctx.wait(seconds, () => { actors.forEach(a => a.play('Idle')); next(); });

    function next() {
      if (round >= ROUNDS) {
        const top = Math.max(...Object.values(score));
        return ctx.end({ winners: players.filter(p => score[p.id] === top).map(p => p.id), scores: score });
      }
      round++;
      round % 2 ? voteRound() : guessRound();
    }

    function voteRound() {
      const question = `¿Quién de nosotros ${who.pop()}?`;
      hud(question, 'Vota con el móvil');
      ask(players.map(p => p.id), p => ({ k: 'buttons', title: question, two: true, options: players.map(o => ({ id: o.id, label: o.id === p.id ? `${o.name} (yo)` : o.name, color: o.color })) }), 30, votes => {
        const count = {};
        for (const v of Object.values(votes)) if (ctx.player(v)) count[v] = (count[v] ?? 0) + 1;
        const top = Math.max(0, ...Object.values(count));
        const chosen = Object.keys(count).filter(id => count[id] === top);
        for (const [voter, v] of Object.entries(votes)) if (chosen.includes(v)) score[voter] += 100;
        chosen.forEach(id => actor(id).play('Cheer'));
        ctx.sound('good');
        hud(question, `<div class="big">🫵 ${chosen.map(id => esc(ctx.player(id).name)).join(' y ') || 'Nadie'}</div>
          <div>${players.map(o => `<span style="color:${o.color};font-weight:900">${esc(o.name)}: ${count[o.id] ?? 0}</span>`).join(' · ')}</div><small>+100 a quien votó con la mayoría</small>`);
        players.forEach(p => ctx.view(p.id, { k: 'msg', title: chosen.includes(votes[p.id]) ? '¡Con la mayoría! +100' : 'Mira la tele' }));
        show(6);
      });
    }

    function guessRound() {
      const star = stars[(round / 2 - 1) % stars.length];
      const [template, ...options] = dilemmas.pop();
      const question = template.replace('{X}', star.name);
      const view = title => ({ k: 'buttons', title, options: options.map((o, i) => ({ id: String(i), label: o })) });
      hud(question, `<div class="answers" style="grid-template-columns:1fr 1fr 1fr">${options.map((o, i) => `<div style="background:${['#ef6f6c', '#4f8fe0', '#4fb286'][i]}">${esc(o)}</div>`).join('')}</div><small>${esc(star.name)} contesta en secreto, los demás adivinan</small>`);
      actor(star.id).play('Interact', false, 1.5);
      ask(players.map(p => p.id), p => view(p === star ? `Eres tú: ${question}` : question), 30, picks => {
        const right = picks[star.id];
        const hits = players.filter(p => p !== star && right !== undefined && picks[p.id] === right);
        hits.forEach(p => { score[p.id] += 150; actor(p.id).play('Cheer'); });
        score[star.id] += hits.length * 50;
        ctx.sound(hits.length ? 'good' : 'bad');
        hud(question, `<div class="big">${right === undefined ? `${esc(star.name)} no contestó` : esc(options[+right])}</div><div>${hits.length ? 'Aciertan: ' + hits.map(p => esc(p.name)).join(', ') : 'Nadie acierta 😅'}</div>`);
        players.forEach(p => ctx.view(p.id, { k: 'msg', title: hits.includes(p) ? '¡Acertaste! +150' : 'Mira la tele' }));
        show(6);
      });
    }

    next();
    return {
      input(id, msg) {
        if (!waiting.includes(id) || msg.a === undefined) return;
        answers[id] = msg.a;
        waiting = waiting.filter(x => x !== id);
        ctx.view(id, { k: 'msg', title: 'Hecho ✔' });
        ctx.sound('tap');
        if (!waiting.length) done();
      },
    };
  },
};
