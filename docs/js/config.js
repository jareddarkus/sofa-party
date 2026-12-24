const local = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname) && new URLSearchParams(location.search).has('local');
export const SERVER = local ? 'http://127.0.0.1:8787' : 'https://sofa-party.pokequest-realtime.workers.dev';
export const PLAYER_COLORS = ['#2f6fe4', '#e8443f', '#3aae5c', '#f2c21b', '#ee6fb0', '#4cc3ee', '#8a57cf', '#f5861f']   // p1..p8: azul, rojo, verde, amarillo, rosa, celeste, morado, naranja;
