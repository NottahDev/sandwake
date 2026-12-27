// Private rooms. One browser hosts the match; this only introduces players to each other and
// relays traffic for anyone whose network will not allow a direct connection.
const PEOPLE = 8, OK = /^[A-Z]{4,6}$/, ID = /^[a-z0-9]{6,24}$/;
export function attach(wss) {
  const rooms = new Map(); // code -> { key, host, guests: Map(id -> ws) }
  const say = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  wss.on('connection', (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams, code = q.get('room') || '', role = q.get('role'), id = q.get('id') || '', key = q.get('key') || ''; const bye = (c, why) => { say(ws, { err: why }); ws.close(c, why); };
    if (!OK.test(code) || !ID.test(id)) return bye(4400, 'bad request'); let R = rooms.get(code); ws.alive = true; ws.n = 0; ws.on('pong', () => { ws.alive = true; });
    if (role === 'host') {
      if (key.length < 12) return bye(4400, 'bad request'); if (R && R.key !== key && R.host?.readyState === 1) return bye(4409, 'taken'); if (!R || R.key !== key) { R = { key, host: null, guests: new Map() }; rooms.set(code, R); } R.host?.terminate?.(); R.host = ws; say(ws, { ok: 1 }); for (const [g, s] of R.guests) { say(ws, { in: g }); say(s, { host: 1 }); }
      ws.on('message', m => { if (++ws.n > 2400) return; let d; try { d = JSON.parse(m); } catch { return; } const g = R.guests.get(d.to); if (g) say(g, { d: d.d }); });
      ws.on('close', () => { if (R.host !== ws) return; R.host = null; for (const s of R.guests.values()) say(s, { host: 0 }); setTimeout(() => { if (!R.host && rooms.get(code) === R) { for (const s of R.guests.values()) s.close(4410, 'host left'); rooms.delete(code); } }, 60000).unref?.(); });
    } else {
      if (!R || !R.host) return bye(4404, 'no such room'); if (R.guests.size >= PEOPLE - 1 && !R.guests.has(id)) return bye(4403, 'room full'); const old = R.guests.get(id); R.guests.set(id, ws); old?.terminate(); say(ws, { ok: 1 }); say(R.host, { in: id });
      ws.on('message', m => { if (++ws.n > 900) return; let d; try { d = JSON.parse(m); } catch { return; } say(R.host, { from: id, d: d.d }); });
      ws.on('close', () => { if (R.guests.get(id) !== ws) return; R.guests.delete(id); say(R.host, { out: id }); });
    }
    ws.on('error', () => {});
  });
  // every 10 s: drop dead sockets, refill message allowances
  setInterval(() => { for (const ws of wss.clients) { ws.n = 0; ws.beat = (ws.beat || 0) + 1; if (ws.beat % 2) continue; if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 10000).unref?.();
  return rooms;
}
