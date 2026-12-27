// Runs in front of every request on Vercel. Fails closed: no INVITE_CODE, no entry.
import { next } from '@vercel/functions';
import { gate } from './server/gate.js';
export default async function middleware(req) { const r = await gate(new URL(req.url), req.headers.get('cookie'), process.env.INVITE_CODE); if (!r) return next(); const h = new Headers(); for (const [k, v] of r.headers) h.append(k, v); return new Response(r.body, { status: r.status, headers: h }); }
