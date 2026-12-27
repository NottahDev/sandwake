// Vercel Function: the WebSocket room server.
import http from 'node:http'; import { WebSocketServer } from 'ws'; import { attach } from '../server/rooms.js'; import { allowed } from '../server/gate.js';
const server = http.createServer((req, res) => { res.writeHead(426, { 'content-type': 'text/plain' }); res.end('WebSocket only'); });
const wss = new WebSocketServer({ server, maxPayload: 1 << 18, verifyClient: ({ req }, done) => { allowed(req.headers.cookie, process.env.INVITE_CODE).then(ok => done(ok, 401, 'invite needed')); } });
attach(wss);
export default server;
