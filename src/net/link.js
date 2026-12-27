// Gets two browsers talking. Tries a direct WebRTC link first; if the network refuses, traffic
// goes through the room server instead. Callers only see send(obj, reliable) and callbacks.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }, DIRECT_WAIT = 5000;
const rand = (n, set) => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map(x => set[x % set.length]).join(''); };
export const newCode = () => rand(4, 'ABCDEFGHJKMNPQRSTUVWXYZ'), newId = () => rand(12, 'abcdefghijkmnpqrstuvwxyz23456789');
const url = p => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/room?${new URLSearchParams(p)}`;

class Peer {
  constructor(id, relay) { this.id = id; this.relay = relay; this.path = null; this.q = []; }
  send(o, rel) { const s = JSON.stringify(o); if (this.path === 'direct') { const c = rel ? this.r : this.u; if (c.readyState !== 'open' || (!rel && c.bufferedAmount > 60000)) return; c.send(s); } else this.relay({ g: s }); }
  wire(c) { if (c.label === 'r') this.r = c; else this.u = c; c.onmessage = e => { if (!this.path) this.path = 'direct'; this.got(e.data); }; c.onopen = () => { if (this.r?.readyState === 'open' && this.u?.readyState === 'open') this.onDirect?.(); }; c.onclose = () => { if (this.path === 'direct') this.onLost?.(); }; }
  got(s) { let o; try { o = JSON.parse(s); } catch { return; } this.onData?.(o); }
  close() { this.path = 'closed'; try { this.pc?.close(); } catch { /* gone */ } }
}

export class HostRoom {
  constructor(on) { this.on = on; this.code = newCode(); this.key = newId() + newId(); this.id = newId(); this.peers = new Map(); this.open(); }
  open() {
    const ws = this.ws = new WebSocket(url({ room: this.code, role: 'host', id: this.id, key: this.key })); let up = false;
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.ok) { up = true; this.tries = 0; this.on.ready(this.code); } else if (m.err === 'taken') { this.code = newCode(); } else if (m.in) this.meet(m.in); else if (m.out) this.lost(m.out); else if (m.from) this.hear(m.from, m.d); };
    ws.onclose = () => { if (this.done) return; if (!up && (this.tries = (this.tries || 0) + 1) > 6) { this.on.fail('Could not reach the room server.'); return; } setTimeout(() => !this.done && this.open(), up ? 400 : 700 * (this.tries || 1)); }; // the server recycles sockets every few minutes; direct links do not notice
  }
  tell(to, d) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ to, d })); }
  meet(id) { let p = this.peers.get(id); if (p) { clearTimeout(p.gone); return; } p = new Peer(id, d => this.tell(id, d)); this.peers.set(id, p); p.onData = o => { if (o.t === 'quit') { this.drop(id); return; } if (!p.met) { p.met = true; this.on.join(p); } this.on.data(p, o); }; p.onLost = () => this.drop(id); }
  hear(id, d) { const p = this.peers.get(id); if (!p || !d) return; if (d.g) { if (p.path === 'direct') return; p.path = 'relay'; p.got(d.g); } else if (d.offer) this.answer(p, d.offer); else if (d.ice) p.pc?.addIceCandidate(d.ice).catch(() => {}); }
  async answer(p, offer) { try { p.pc?.close(); const pc = p.pc = new RTCPeerConnection(ICE); pc.ondatachannel = e => p.wire(e.channel); pc.onicecandidate = e => e.candidate && this.tell(p.id, { ice: e.candidate }); pc.onconnectionstatechange = () => { if (p.path !== 'direct') return; if (pc.connectionState === 'failed') this.drop(p.id); else if (pc.connectionState === 'disconnected') this.doubt(p, 6000); }; await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); this.tell(p.id, { answer: pc.localDescription }); } catch { /* the guest will fall back to the relay */ } }
  // a direct link outlives the room server's sockets, so only believe a departure once the link itself is down
  doubt(p, ms) { clearTimeout(p.gone); p.gone = setTimeout(() => { if (p.pc?.connectionState !== 'connected') this.drop(p.id); }, ms); }
  lost(id) { const p = this.peers.get(id); if (!p) return; if (p.path === 'direct') { this.doubt(p, 7000); return; } clearTimeout(p.gone); p.gone = setTimeout(() => this.drop(id), 12000); }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); p.close(); if (p.met) this.on.leave(p); }
  close() { this.done = true; for (const p of this.peers.values()) p.close(); this.ws.close(); }
}

export class GuestRoom {
  constructor(code, on) { this.on = on; this.code = code.toUpperCase(); this.id = newId(); this.peer = null; this.miss = 0; this.open(); }
  open() {
    const ws = this.ws = new WebSocket(url({ room: this.code, role: 'join', id: this.id })); let up = false, why = '';
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.err) { why = m.err; return; } if (m.ok) { up = true; if (!this.peer) this.dial(); } else if (m.d) this.hear(m.d); };
    ws.onclose = () => { if (this.done || this.peer?.path === 'direct') return; if (why === 'room full') { this.on.fail('That room is full.'); return; } if (++this.miss > 12) { this.on.fail(why === 'no such room' ? 'No room with that code is open right now.' : 'Could not reach the room server.'); return; } setTimeout(() => !this.done && this.open(), up ? 300 : 500 + this.miss * 120); };
  }
  tell(d) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ d })); }
  hear(d) { const p = this.peer; if (!p) return; if (d.g) { if (p.path === 'relay') p.got(d.g); } else if (d.answer) p.pc?.setRemoteDescription(d.answer).catch(() => {}); else if (d.ice) p.pc?.addIceCandidate(d.ice).catch(() => {}); }
  async dial() {
    const p = this.peer = new Peer('h', d => this.tell(d)); p.onData = o => this.on.data(o); p.onLost = () => { if (!this.done) this.on.fail('Lost the connection to the host.'); }; const go = path => { if (p.path) return; p.path = path; clearTimeout(t); this.on.ready(p, path); }; const t = setTimeout(() => go('relay'), DIRECT_WAIT);
    if (new URLSearchParams(location.search).has('relay')) { go('relay'); return; }
    try { const pc = p.pc = new RTCPeerConnection(ICE); p.onDirect = () => go('direct'); p.wire(pc.createDataChannel('r')); p.wire(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); pc.onicecandidate = e => e.candidate && this.tell({ ice: e.candidate }); pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && p.path === 'direct' && !this.done) this.on.fail('Lost the connection to the host.'); }; await pc.setLocalDescription(await pc.createOffer()); this.tell({ offer: pc.localDescription }); } catch { go('relay'); }
  }
  close() { if (!this.done && this.peer?.path) this.peer.send({ t: 'quit' }, true); this.done = true; setTimeout(() => { this.peer?.close(); this.ws.close(); }, 60); }
}
