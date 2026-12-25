// How good the phone's link to the television is: round trip in ms, and whether it is direct over the home network.
export const link = { ms: null, direct: false };
// Room connection over the Cloudflare relay, upgraded to a direct WebRTC channel when the network allows it.
import { SERVER } from './config.js';

const ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }] };

function socket(url, onMessage, onStatus) {
  let ws, timer, closed = false, delay = 500;
  const open = () => {
    ws = new WebSocket(url);
    ws.onopen = () => { delay = 500; onStatus(true); };
    ws.onmessage = e => onMessage(JSON.parse(e.data));
    ws.onclose = e => {
      onStatus(false);
      if (closed || e.code === 4000) return;
      timer = setTimeout(open, delay);
      delay = Math.min(delay * 2, 5000);
    };
  };
  open();
  const ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000);
  // phones drop sockets when the screen locks: reconnect as soon as the page is visible again
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (!document.hidden && ws.readyState > 1 && !closed) { clearTimeout(timer); open(); }
  });
  return {
    send: obj => ws.readyState === 1 && (ws.send(JSON.stringify(obj)), true),
    close: () => { closed = true; clearInterval(ping); ws.close(); },
  };
}

const wsUrl = (code, query) => `${SERVER.replace(/^http/, 'ws')}/room/${code}?${query}`;

export function hostRoom(code, key, { onJoin, onLeave, onData, onStatus = () => {} }) {
  const peers = new Map();   // player id -> { pc, channel }
  const drop = id => { peers.get(id)?.pc.close(); peers.delete(id); };
  const relay = (to, d) => sock.send({ to, d });
  async function signal(from, s) {
    if (s.sdp?.type === 'offer') {
      drop(from);
      const pc = new RTCPeerConnection(ICE);
      const peer = { pc, channel: null };
      peers.set(from, peer);
      pc.onicecandidate = e => e.candidate && relay(from, { rtc: { ice: e.candidate } });
      pc.ondatachannel = e => {
        const channel = peer.channel = e.channel;
        let newest = 0;
        channel.onmessage = m => {
          const d = JSON.parse(m.data);
          if (d.ping) return channel.readyState === 'open' && channel.send(JSON.stringify({ pong: d.ping }));
          // the fast lane can deliver out of order: an older position is worthless
          if (d._n) { if (d._n <= newest) return; newest = d._n; }
          onData(from, d);
        };
      };
      await pc.setRemoteDescription(s.sdp);
      await pc.setLocalDescription(await pc.createAnswer());
      relay(from, { rtc: { sdp: pc.localDescription } });
    } else if (s.ice) await peers.get(from)?.pc.addIceCandidate(s.ice).catch(() => {});
  }
  const sock = socket(wsUrl(code, `role=host&key=${key}`), msg => {
    if (msg.t === 'join') onJoin(msg.from);
    else if (msg.t === 'leave') { drop(msg.from); onLeave(msg.from); }
    else if (msg.t === 'msg') {
      if (msg.d.rtc) signal(msg.from, msg.d.rtc).catch(console.warn);
      else if (msg.d.ping) relay(msg.from, { pong: msg.d.ping });
      else onData(msg.from, msg.d);
    }
  }, onStatus);
  return {
    // views go through the relay so ordering is guaranteed
    send: (id, d) => relay(id, d),
    close: () => { peers.forEach((_, id) => drop(id)); sock.close(); },
  };
}

export function joinRoom(code, id, { onData, onHost, onStatus = () => {}, onLink }) {
  let pc, channel, fast, count = 0;
  const relay = d => sock.send({ d });
  async function upgrade() {
    pc?.close();
    if (!globalThis.RTCPeerConnection) return;
    pc = new RTCPeerConnection(ICE);
    // nothing waits in line behind a lost packet; streams of positions are not even re-sent
    channel = pc.createDataChannel('input', { ordered: false });
    fast = pc.createDataChannel('live', { ordered: false, maxRetransmits: 0 });
    pc.onicecandidate = e => e.candidate && relay({ rtc: { ice: e.candidate } });
    await pc.setLocalDescription(await pc.createOffer());
    relay({ rtc: { sdp: pc.localDescription } });
  }
  const sock = socket(wsUrl(code, `role=player&id=${id}`), msg => {
    if (msg.t === 'host') { onHost(msg.up); if (msg.up) upgrade().catch(console.warn); }
    else if (msg.t === 'msg') {
      const s = msg.d.rtc;
      if (msg.d.pong) heard(msg.d.pong, false);
      else if (!s) onData(msg.d);
      else if (s.sdp) pc?.setRemoteDescription(s.sdp).catch(() => {});
      else pc?.addIceCandidate(s.ice).catch(() => {});
    }
  }, onStatus);
  const heard = (at, direct) => {
    const ms = performance.now() - at;
    link.ms = link.ms == null || link.direct !== direct ? ms : link.ms * .7 + ms * .3;
    link.direct = direct;
    onLink?.(link);
  };
  const listen = () => { if (channel) channel.onmessage = m => { const d = JSON.parse(m.data); if (d.pong) heard(d.pong, true); }; };
  const beat = setInterval(() => {
    listen();
    const d = { ping: performance.now() };
    if (channel?.readyState === 'open') channel.send(JSON.stringify(d)); else relay(d);
  }, 1500);
  return {
    send: (d, live) => {
      const lane = live && fast?.readyState === 'open' ? fast : channel?.readyState === 'open' ? channel : null;
      if (!lane) return relay(d);
      lane.send(JSON.stringify(live ? { ...d, _n: ++count } : d));
    },
    close: () => { clearInterval(beat); pc?.close(); sock.close(); },
  };
}
