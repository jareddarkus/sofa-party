// Sofa Party backend: a room relay (one Durable Object per room) and simple accounts in D1.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, authorization',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));

async function hash(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 20000 }, key, 256));
}

let ready;
const setup = db => ready ??= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE, salt TEXT, pass TEXT, name TEXT, look TEXT, wins INTEGER DEFAULT 0, played INTEGER DEFAULT 0)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user TEXT)'),
]).catch(e => { ready = null; throw e; });

const publicUser = u => ({ id: u.id, username: u.username, name: u.name, look: u.look ? JSON.parse(u.look) : null, wins: u.wins, played: u.played });

async function api(request, env, path) {
  await setup(env.DB);
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const session = async user => {
    const token = random(24);
    await env.DB.prepare('INSERT INTO sessions (token, user) VALUES (?, ?)').bind(token, user.id).run();
    return json({ token, user: publicUser(user) });
  };
  if (path === '/api/register') {
    const login = String(body.login ?? '').trim().toLowerCase(), password = String(body.password ?? '');
    if (login.length < 2 || login.length > 80) return json({ error: 'Escribe un usuario o correo' }, 400);
    if (password.length < 4) return json({ error: 'La contraseña necesita 4 letras o más' }, 400);
    const isEmail = login.includes('@');
    if (await env.DB.prepare('SELECT id FROM users WHERE username = ?1 OR email = ?1').bind(login).first()) return json({ error: 'Ese usuario ya existe' }, 409);
    const salt = random(16);
    const user = { id: random(12), username: isEmail ? null : login, email: isEmail ? login : null, name: String(body.name || login.split('@')[0]).slice(0, 14), look: body.look ? JSON.stringify(body.look).slice(0, 2000) : null, wins: 0, played: 0 };
    await env.DB.prepare('INSERT INTO users (id, username, email, salt, pass, name, look) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(user.id, user.username, user.email, salt, await hash(password, salt), user.name, user.look).run();
    return session(user);
  }
  if (path === '/api/login') {
    const login = String(body.login ?? '').trim().toLowerCase();
    const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?1 OR email = ?1').bind(login).first();
    if (!user || user.pass !== await hash(String(body.password ?? ''), user.salt)) return json({ error: 'Usuario o contraseña incorrectos' }, 401);
    return session(user);
  }
  const token = (request.headers.get('authorization') ?? '').replace('Bearer ', '');
  const user = token && await env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ?').bind(token).first();
  if (!user) return json({ error: 'Sesión caducada' }, 401);
  if (path === '/api/me') return json({ user: publicUser(user) });
  if (path === '/api/save') {
    if (body.name) user.name = String(body.name).slice(0, 14);
    if (body.look) user.look = JSON.stringify(body.look).slice(0, 2000);
    if (body.result) { user.played += 1; if (body.result === 'win') user.wins += 1; }
    await env.DB.prepare('UPDATE users SET name = ?, look = ?, wins = ?, played = ? WHERE id = ?').bind(user.name, user.look, user.wins, user.played, user.id).run();
    return json({ user: publicUser(user) });
  }
  return json({ error: 'No existe' }, 404);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    const room = url.pathname.match(/^\/room\/([A-Z0-9]{4})$/);
    if (room) return env.ROOMS.get(env.ROOMS.idFromName(room[1])).fetch(request);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request, env, url.pathname); }
      catch (e) { console.error(e); return json({ error: 'Algo ha fallado, prueba otra vez' }, 500); }
    }
    return new Response('Sofa Party', { headers: CORS });
  },
};

// The TV is the "host" socket; phones are "player" sockets. The room only forwards messages between them.
export class Room {
  constructor(state) { this.state = state; }

  async fetch(request) {
    if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'player';
    const id = role === 'host' ? 'host' : (url.searchParams.get('id') ?? random(6)).slice(0, 40);
    if (role === 'host') {
      const key = url.searchParams.get('key') ?? '';
      const saved = await this.state.storage.get('key');
      // a room belongs to the TV that opened it while that TV is connected
      if (saved && saved !== key && this.state.getWebSockets('host').length) return new Response('taken', { status: 409 });
      await this.state.storage.put('key', key);
    }
    for (const old of this.state.getWebSockets(id)) old.close(4000, 'replaced');
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id });
    if (role === 'host') {
      for (const ws of this.state.getWebSockets()) {
        const other = ws.deserializeAttachment().id;
        if (other !== 'host') { this.send(server, { t: 'join', from: other }); this.send(ws, { t: 'host', up: true }); }
      }
    } else {
      const host = this.state.getWebSockets('host')[0];
      this.send(server, { t: 'host', up: !!host });
      if (host) this.send(host, { t: 'join', from: id });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, message) { try { ws.send(JSON.stringify(message)); } catch { /* closing */ } }

  webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > 60000) return;
    if (data === 'ping') return this.send(ws, { t: 'pong' });
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    const { id } = ws.deserializeAttachment();
    if (id === 'host') {
      const targets = msg.to === '*' ? this.state.getWebSockets().filter(w => w.deserializeAttachment().id !== 'host') : this.state.getWebSockets(String(msg.to));
      for (const t of targets) this.send(t, { t: 'msg', d: msg.d });
    } else {
      const host = this.state.getWebSockets('host')[0];
      if (host) this.send(host, { t: 'msg', from: id, d: msg.d });
    }
  }

  webSocketClose(ws, code) { this.gone(ws, code); }
  webSocketError(ws) { this.gone(ws, 0); }

  gone(ws, code) {
    const { id } = ws.deserializeAttachment();
    try { ws.close(); } catch { /* already closed */ }
    if (code === 4000) return;
    if (id === 'host') {
      for (const other of this.state.getWebSockets()) if (other !== ws) this.send(other, { t: 'host', up: false });
    } else {
      const host = this.state.getWebSockets('host')[0];
      if (host) this.send(host, { t: 'leave', from: id });
    }
  }
}
