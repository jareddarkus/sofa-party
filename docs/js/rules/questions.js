// Turns the fact tables into thousands of multiple-choice questions.
import * as D from '../../data/trivia-data.js';

const rows = text => text.split(/\n|,(?=[^ ])/).map(l => l.split('|'));

export function buildQuestions(rng = Math.random) {
  const out = [];
  const wrong = (pool, right, n = 3) => {
    const options = [...new Set(pool)].filter(x => x !== right);
    const picked = [];
    while (picked.length < n && options.length) picked.push(options.splice(Math.floor(rng() * options.length), 1)[0]);
    return picked;
  };
  const add = (cat, q, a, w) => out.push({ cat, q, a, wrong: w });

  const countries = rows(D.COUNTRIES);
  const continents = ['Europa', 'Asia', 'África', 'América', 'Oceanía'];
  for (const [country, capital, continent] of countries) {
    const near = countries.filter(c => c[2] === continent);
    const pool = near.length > 3 ? near : countries;
    add('Geografía', `¿Cuál es la capital de ${country}?`, capital, wrong(pool.map(c => c[1]), capital));
    if (country !== capital) add('Geografía', `¿De qué país es capital ${capital}?`, country, wrong(pool.map(c => c[0]), country));
    add('Geografía', `¿En qué continente está ${country}?`, continent, wrong(continents, continent));
    add('Geografía', `¿Cuál de estos países está en ${continent}?`, country, wrong(countries.filter(c => c[2] !== continent).map(c => c[0]), country));
  }
  const elements = rows(D.ELEMENTS);
  for (const [name, symbol] of elements) {
    add('Ciencia', `¿Cuál es el símbolo químico del elemento ${name.toLowerCase()}?`, symbol, wrong(elements.map(e => e[1]), symbol));
    add('Ciencia', `¿Qué elemento tiene el símbolo ${symbol}?`, name, wrong(elements.map(e => e[0]), name));
  }
  const books = rows(D.BOOKS);
  for (const [book, author] of books) {
    add('Libros', `¿Quién escribió «${book}»?`, author, wrong(books.map(b => b[1]), author));
    add('Libros', `¿Cuál de estas obras es de ${author}?`, book, wrong(books.filter(b => b[1] !== author).map(b => b[0]), book));
  }
  const films = rows(D.FILMS);
  for (const [film, director, year] of films) {
    add('Cine', `¿Quién dirigió «${film}»?`, director, wrong(films.map(f => f[1]), director));
    add('Cine', `¿En qué año se estrenó «${film}»?`, year, wrong([-6, -4, -3, -2, 2, 3, 4, 6].map(d => String(+year + d)).filter(y => +y <= 2025), year));
    add('Cine', `¿Cuál de estas películas es de ${director}?`, film, wrong(films.filter(f => f[1] !== director).map(f => f[0]), film));
  }
  const history = rows(D.HISTORY);
  for (const [event, year] of history) {
    const step = +year > 1900 ? [-12, -8, -5, -3, 3, 5, 8, 12] : [-150, -100, -60, -25, 25, 60, 100, 150];
    add('Historia', `¿En qué año? ${event}`, year, wrong(step.map(d => String(+year + d)).filter(y => +y <= 2025), year));
  }
  for (let i = 0; i < history.length; i++) for (const j of [7, 17]) {
    const a = history[i], b = history[(i + j) % history.length];
    if (a[1] === b[1]) continue;
    const first = +a[1] < +b[1] ? a : b, second = first === a ? b : a;
    add('Historia', '¿Qué ocurrió antes?', first[0], [second[0]]);
  }
  const provinces = rows(D.PROVINCES);
  for (const [province, community] of provinces) add('España', `¿En qué comunidad autónoma está la provincia de ${province}?`, community, wrong(provinces.map(p => p[1]), community));
  for (const [q, a, ...w] of D.GENERAL.split('\n').map(l => l.split('|'))) add('Cultura general', q, a, w);
  // mental arithmetic
  for (let x = 3; x <= 12; x++) for (let y = x; y <= 15; y++) {
    const right = x * y;
    add('Mates', `¿Cuánto es ${x} × ${y}?`, String(right), wrong([right - x, right + x, right - y, right + y, right + 10, right - 2].filter(v => v > 0).map(String), String(right)));
  }
  return out;
}
