const local = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname) && new URLSearchParams(location.search).has('local');
export const SERVER = local ? 'http://127.0.0.1:8787' : 'https://sofa-party.pokequest-realtime.workers.dev';
export const PLAYER_COLORS = ['#ef6f6c', '#4f8fe0', '#f2b63c', '#4fb286', '#8d7bd6', '#ee8fb7', '#2fb8c6', '#a0724f'];
