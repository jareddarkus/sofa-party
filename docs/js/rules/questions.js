// Turns the fact tables into thousands of multiple-choice questions.
import * as ES from '../../data/trivia-data.js';
import * as EN from '../../data/trivia-en.js';

// each language brings its own facts and its own way of asking
const ASK = {
  es: { geo: 'Geografía', science: 'Ciencia', books: 'Libros', films: 'Cine', history: 'Historia', general: 'Cultura general', maths: 'Mates',
    continents: ['Europa', 'Asia', 'África', 'América', 'Oceanía'],
    capital: c => `¿Cuál es la capital de ${c}?`, capitalOf: c => `¿De qué país es capital ${c}?`, continent: c => `¿En qué continente está ${c}?`, inside: c => `¿Cuál de estos países está en ${c}?`,
    symbol: n => `¿Cuál es el símbolo químico del elemento ${n.toLowerCase()}?`, element: s => `¿Qué elemento tiene el símbolo ${s}?`,
    wrote: b => `¿Quién escribió «${b}»?`, byAuthor: a => `¿Cuál de estas obras es de ${a}?`,
    directed: f => `¿Quién dirigió «${f}»?`, released: f => `¿En qué año se estrenó «${f}»?`, byDirector: d => `¿Cuál de estas películas es de ${d}?`,
    when: e => `¿En qué año? ${e}`, before: '¿Qué ocurrió antes?', times: (x, y) => `¿Cuánto es ${x} × ${y}?` },
  en: { geo: 'Geography', science: 'Science', books: 'Books', films: 'Films', history: 'History', general: 'General knowledge', maths: 'Maths',
    continents: ['Europe', 'Asia', 'Africa', 'America', 'Oceania'],
    capital: c => `What is the capital of ${c}?`, capitalOf: c => `${c} is the capital of which country?`, continent: c => `On which continent is ${c}?`, inside: c => `Which of these countries is in ${c}?`,
    symbol: n => `What is the chemical symbol for ${n.toLowerCase()}?`, element: s => `Which element has the symbol ${s}?`,
    wrote: b => `Who wrote “${b}”?`, byAuthor: a => `Which of these works is by ${a}?`,
    directed: f => `Who directed “${f}”?`, released: f => `In which year was “${f}” released?`, byDirector: d => `Which of these films is by ${d}?`,
    when: e => `In which year? ${e}`, before: 'Which happened first?', times: (x, y) => `What is ${x} × ${y}?` },
};

const rows = text => text.split(/\n|,(?=[^ ])/).map(l => l.split('|'));

export function buildQuestions(rng = Math.random, lang = 'es') {
  const D = lang === 'es' ? ES : EN, T = ASK[lang === 'es' ? 'es' : 'en'];
  const out = [];
  const wrong = (pool, right, n = 3) => {
    const options = [...new Set(pool)].filter(x => x !== right);
    const picked = [];
    while (picked.length < n && options.length) picked.push(options.splice(Math.floor(rng() * options.length), 1)[0]);
    return picked;
  };
  const add = (cat, q, a, w) => out.push({ cat, q, a, wrong: w });

  const countries = rows(D.COUNTRIES);
  const continents = T.continents;
  for (const [country, capital, continent] of countries) {
    const near = countries.filter(c => c[2] === continent);
    const pool = near.length > 3 ? near : countries;
    add(T.geo, T.capital(country), capital, wrong(pool.map(c => c[1]), capital));
    if (country !== capital) add(T.geo, T.capitalOf(capital), country, wrong(pool.map(c => c[0]), country));
    add(T.geo, T.continent(country), continent, wrong(continents, continent));
    add(T.geo, T.inside(continent), country, wrong(countries.filter(c => c[2] !== continent).map(c => c[0]), country));
  }
  const elements = rows(D.ELEMENTS);
  for (const [name, symbol] of elements) {
    add(T.science, T.symbol(name), symbol, wrong(elements.map(e => e[1]), symbol));
    add(T.science, T.element(symbol), name, wrong(elements.map(e => e[0]), name));
  }
  const books = rows(D.BOOKS);
  for (const [book, author] of books) {
    add(T.books, T.wrote(book), author, wrong(books.map(b => b[1]), author));
    add(T.books, T.byAuthor(author), book, wrong(books.filter(b => b[1] !== author).map(b => b[0]), book));
  }
  const films = rows(D.FILMS);
  for (const [film, director, year] of films) {
    add(T.films, T.directed(film), director, wrong(films.map(f => f[1]), director));
    add(T.films, T.released(film), year, wrong([-6, -4, -3, -2, 2, 3, 4, 6].map(d => String(+year + d)).filter(y => +y <= 2025), year));
    add(T.films, T.byDirector(director), film, wrong(films.filter(f => f[1] !== director).map(f => f[0]), film));
  }
  const history = rows(D.HISTORY);
  for (const [event, year] of history) {
    const step = +year > 1900 ? [-12, -8, -5, -3, 3, 5, 8, 12] : [-150, -100, -60, -25, 25, 60, 100, 150];
    add(T.history, T.when(event), year, wrong(step.map(d => String(+year + d)).filter(y => +y <= 2025), year));
  }
  for (let i = 0; i < history.length; i++) for (const j of [7, 17]) {
    const a = history[i], b = history[(i + j) % history.length];
    if (a[1] === b[1]) continue;
    const first = +a[1] < +b[1] ? a : b, second = first === a ? b : a;
    add(T.history, T.before, first[0], [second[0]]);
  }
  for (const [q, a, ...w] of D.GENERAL.split('\n').map(l => l.split('|'))) add(T.general, q, a, w);
  // mental arithmetic
  for (let x = 3; x <= 12; x++) for (let y = x; y <= 15; y++) {
    const right = x * y;
    add(T.maths, T.times(x, y), String(right), wrong([right - x, right + x, right - y, right + y, right + 10, right - 2].filter(v => v > 0).map(String), String(right)));
  }
  return out;
}
