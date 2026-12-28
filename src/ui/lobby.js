// The "play with friends" panel: host a room, share a link, or join with a code.
import { HostRoom, GuestRoom } from '../net/link.js';
import { Host, Guest } from '../net/session.js';
import { LIVERIES } from '../sim/config.js';
const $ = i => document.getElementById(i);
// on when it was built for a server, or when the page was let in by the studio's own playtest house, which leaves a cookie to say so
const house = () => { try { return /(^|;\s*)cgs_house=1(;|$)/.test(document.cookie); } catch { return false; } };
export const ONLINE = import.meta.env.VITE_ONLINE === '1' || house();
export class Lobby {
  /** hooks: me() -> {name, livery}, terrain, begin(W, worm, mode), roster(id), leave(message), feed(text) */
  constructor(hooks) { this.h = hooks; this.net = null; this.room = null; if (!ONLINE) return; $('goNet').hidden = false; $('goNet').onclick = () => this.open(); $('netBack').onclick = () => this.leave(); $('netHost').onclick = () => this.host(); $('netJoin').onsubmit = e => { e.preventDefault(); this.join($('netCode').value); }; $('netCopy').onclick = () => this.copy(); $('netRace').onclick = () => this.start('race'); $('netOpen').onclick = () => this.start('open'); $('netOrb').onclick = () => this.start('orb'); }
  // tell the host straight away when a guest closes the tab
  bye() { if (this.room && this.net?.role === 'guest') this.room.close(); }
  auto() { addEventListener('pagehide', () => this.bye()); const r = new URLSearchParams(location.search).get('room'); if (ONLINE && r) { this.open(); $('netCode').value = r.toUpperCase(); this.say('Ready to join. Set your name, then press Join.'); } }
  open() { $('title').classList.add('net'); $('net').hidden = false; if (!this.net) this.view('pick'); }
  view(v) { for (const [i, on] of [['netPick', v === 'pick'], ['netRoom', v === 'room'], ['netStart', v === 'room' && this.net?.role === 'host']]) $(i).hidden = !on; }
  say(t) { $('netSay').textContent = t; }
  host() { const m = this.h.me(); this.say('Opening a room'); $('netHost').disabled = true; const N = this.net = new Host({ ...m, terrain: this.h.terrain(), on: { lobby: l => this.list(l), joined: n => this.h.feed(`${n} joined`), left: n => this.h.feed(`${n} left`) } }); this.room = new HostRoom({ ready: code => { this.code = code; $('netBig').textContent = code; $('netHost').disabled = false; this.view('room'); this.say('Send the link to your friends. Start whenever you like; anyone late drops straight in.'); N.lobby(); }, join: p => N.join(p), data: (p, o) => N.receive(p.id, o), leave: p => N.leave(p.id), fail: t => { $('netHost').disabled = false; this.leave(t); } }); }
  join(code) { code = (code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length < 4) { this.say('Room codes are four letters.'); return; } if (this.room) return; this.say('Finding the room'); $('netGo').disabled = true; const m = this.h.me(); this.room = new GuestRoom(code, { ready: (peer, path) => { $('netGo').disabled = false; this.path = path; this.code = code; $('netBig').textContent = code; this.net = new Guest({ ...m, terrain: this.h.terrain(), peer, on: { lobby: l => { this.list(l); }, start: (W, w, mode) => { this.hide(); this.h.begin(W, w, mode); }, roster: id => this.h.roster(id), end: t => this.leave(t) } }); this.view('room'); this.say(path === 'direct' ? 'You are in. Waiting for the host to start.' : 'You are in, through the relay. Waiting for the host to start.'); }, data: o => this.net?.receive(o), fail: t => { $('netGo').disabled = false; this.leave(t); } }); }
  start(mode) { const W = this.net.start(mode); this.hide(); this.h.begin(W, W.worms[0], mode); }
  list(l) { const L = $('netList'); L.textContent = ''; for (const p of l) { const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('b'), s = document.createElement('span'); const c = LIVERIES[p.livery] || LIVERIES[0]; i.style.background = `conic-gradient(from 200deg,${c.shell} 0 42%,${c.cloth} 0 72%,${c.glow} 0)`; b.textContent = p.name; s.textContent = p.host ? 'host' : p.ping ? `${p.ping} ms` : ''; li.append(i, b, s); L.append(li); } $('netCount').textContent = `${l.length} of 8 riders. Bots fill the empty saddles.`; }
  link() { const u = new URL(location.origin + location.pathname), inv = document.cookie.split(/;\s*/).find(c => c.startsWith('swi='))?.slice(4); if (inv) u.searchParams.set('invite', decodeURIComponent(inv)); u.searchParams.set('room', this.code); return u.href; }
  async copy() { try { await navigator.clipboard.writeText(this.link()); $('netCopy').textContent = 'Link copied'; } catch { $('netLink').hidden = false; $('netLink').value = this.link(); $('netLink').select(); } setTimeout(() => { $('netCopy').textContent = 'Copy invite link'; }, 1800); }
  hide() { $('net').hidden = true; $('title').classList.remove('net'); }
  back() { this.open(); this.view('room'); } // host returns to the lobby between matches
  leave(msg = '') { const was = this.net; if (was?.role === 'host') was.end(); const r = this.room; this.net = this.room = null; if (r) setTimeout(() => r.close(), was?.role === 'host' ? 150 : 0); $('netHost').disabled = $('netGo').disabled = false; this.h.leave(msg, !!was); if (msg) { this.open(); this.view('pick'); this.say(msg); } else { this.hide(); this.say(''); } }
}
