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
        peer.channel = e.channel;
        e.channel.onmessage = m => onData(from, JSON.parse(m.data));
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
      else onData(msg.from, msg.d);
    }
  }, onStatus);
  return {
    // views go through the relay so ordering is guaranteed
    send: (id, d) => relay(id, d),
    close: () => { peers.forEach((_, id) => drop(id)); sock.close(); },
  };
}

export function joinRoom(code, id, { onData, onHost, onStatus = () => {} }) {
  let pc, channel;
  const relay = d => sock.send({ d });
  async function upgrade() {
    pc?.close();
    if (!globalThis.RTCPeerConnection) return;
    pc = new RTCPeerConnection(ICE);
    channel = pc.createDataChannel('input', { ordered: true });
    pc.onicecandidate = e => e.candidate && relay({ rtc: { ice: e.candidate } });
    await pc.setLocalDescription(await pc.createOffer());
    relay({ rtc: { sdp: pc.localDescription } });
  }
  const sock = socket(wsUrl(code, `role=player&id=${id}`), msg => {
    if (msg.t === 'host') { onHost(msg.up); if (msg.up) upgrade().catch(console.warn); }
    else if (msg.t === 'msg') {
      const s = msg.d.rtc;
      if (!s) onData(msg.d);
      else if (s.sdp) pc?.setRemoteDescription(s.sdp).catch(() => {});
      else pc?.addIceCandidate(s.ice).catch(() => {});
    }
  }, onStatus);
  return {
    send: d => { if (channel?.readyState === 'open') channel.send(JSON.stringify(d)); else relay(d); },
    close: () => { pc?.close(); sock.close(); },
  };
}
