// Sofa Party backend: a room relay (one Durable Object per room) and each name's character in D1.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));

let ready;
const setup = db => ready ??= db.prepare('CREATE TABLE IF NOT EXISTS players (name TEXT PRIMARY KEY, look TEXT)').run()
  .catch(e => { ready = null; throw e; });

// No accounts: a name is all there is, and the character somebody dressed up under it comes back with it.
async function api(request, env, path) {
  await setup(env.DB);
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const name = String(body.name ?? '').trim().toLowerCase().slice(0, 14);
  if (!name) return json({ error: 'Escribe tu nombre' }, 400);
  if (path === '/api/look') {
    const row = await env.DB.prepare('SELECT look FROM players WHERE name = ?').bind(name).first();
    return json({ look: row ? JSON.parse(row.look) : null });
  }
  if (path === '/api/save' && body.look) {
    await env.DB.prepare('INSERT INTO players (name, look) VALUES (?1, ?2) ON CONFLICT(name) DO UPDATE SET look = ?2')
      .bind(name, JSON.stringify(body.look).slice(0, 2000)).run();
    return json({ ok: true });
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
