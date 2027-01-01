/* Wartabiye TV daily poll (1 Jan 2027, owner's pick "daily poll"): counts the readers' votes.
 *
 * The polls themselves are published by the website (data/polls.json, tools/daily_poll.py): a question about one of
 * the day's main stories with 2 to 4 answers, in every site language. This Worker only counts votes.
 * One vote per reader and poll: the reader is known only by a one-way hash of (salt, poll, IP address, browser), never
 * stored in the clear; no names, no accounts, no cookies. A vote counts only for a poll that data/polls.json lists and
 * that is still open.
 *
 *   GET  /v1/health                 {"ok":true}
 *   GET  /v1/results?id=<poll>      {"ok":true,"id","counts":[n,…],"total"}
 *   POST /v1/vote  {id, choice}     {"ok":true,"counts","total","already":bool}   (browser, allowed origins only)
 *
 *   DB          (D1)      table votes (created here)
 *   POLL_SALT   (secret)  made by .github/workflows/poll-deploy.yml
 */
const ID_RE = /^[a-z0-9-]{3,80}$/;
const LIST_TTL = 120e3;
const enc = new TextEncoder();
let ready = null, list = null, listAt = 0;

function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const ok = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(o);
  return ok ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' };
}

function json(obj, status, h) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
}

async function db(env) {
  if (!ready) ready = env.DB.prepare('CREATE TABLE IF NOT EXISTS votes (poll TEXT NOT NULL, voter TEXT NOT NULL, choice INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (poll, voter))').run()
    .catch(e => { ready = null; throw e; });
  await ready;
  return env.DB;
}

export async function polls(env, now = Date.now()) {
  if (list && now - listAt < LIST_TTL) return list;
  const r = await fetch(String(env.SITE_URL || 'https://www.wartabiyetv.com/') + 'data/polls.json?t=' + Math.floor(now / LIST_TTL), { cf: { cacheTtl: 60 } });
  if (!r.ok) throw new Error('polls ' + r.status);
  const j = await r.json();
  list = new Map((j.polls || []).filter(p => p && ID_RE.test(p.id || '')).map(p => [p.id, p]));
  listAt = now;
  return list;
}
export function _reset() { ready = null; list = null; listAt = 0; }

function nOptions(p) { const o = p && p.so && p.so.options; return Array.isArray(o) ? o.length : 0; }

async function counts(D, id, n) {
  const rows = (await D.prepare('SELECT choice, COUNT(*) AS c FROM votes WHERE poll = ? GROUP BY choice').bind(id).all()).results || [];
  const out = Array.from({ length: n }, () => 0);
  for (const r of rows) if (r.choice >= 0 && r.choice < n) out[r.choice] = Number(r.c);
  return { counts: out, total: out.reduce((a, b) => a + b, 0) };
}

async function voterKey(env, id, req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const ua = (req.headers.get('User-Agent') || '').slice(0, 200);
  const d = await crypto.subtle.digest('SHA-256', enc.encode([env.POLL_SALT || 'wartabiye-poll', id, ip, ua].join('\n')));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      if (url.pathname === '/v1/health') return json({ ok: true }, 200, h);
      if (url.pathname === '/v1/results' && req.method === 'GET') {
        const id = url.searchParams.get('id') || '';
        const p = ID_RE.test(id) && (await polls(env)).get(id);
        if (!p) return json({ ok: false, error: 'unknown poll' }, 404, h);
        return json({ ok: true, id, ...(await counts(await db(env), id, nOptions(p))) }, 200, h);
      }
      if (url.pathname === '/v1/vote' && req.method === 'POST') {
        if (!h['Access-Control-Allow-Origin']) return json({ ok: false, error: 'origin' }, 403, h);
        let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'bad request' }, 400, h); }
        const id = String(b && b.id || ''), choice = Number(b && b.choice);
        const p = ID_RE.test(id) && (await polls(env)).get(id);
        if (!p) return json({ ok: false, error: 'unknown poll' }, 404, h);
        const n = nOptions(p);
        if (!Number.isInteger(choice) || choice < 0 || choice >= n) return json({ ok: false, error: 'bad choice' }, 400, h);
        const closes = Date.parse(p.closesAt || '');
        const D = await db(env);
        if (!isNaN(closes) && Date.now() > closes) return json({ ok: false, error: 'closed', ...(await counts(D, id, n)) }, 409, h);
        const key = await voterKey(env, id, req);
        const r = await D.prepare('INSERT OR IGNORE INTO votes (poll, voter, choice, at) VALUES (?, ?, ?, ?)').bind(id, key, choice, Date.now()).run();
        const already = !!(r && r.meta && r.meta.changes === 0);
        return json({ ok: true, id, already, ...(await counts(D, id, n)) }, 200, h);
      }
      return json({ ok: false, error: 'not found' }, 404, h);
    } catch (e) {
      return json({ ok: false, error: 'unavailable' }, 503, h);
    }
  }
};
