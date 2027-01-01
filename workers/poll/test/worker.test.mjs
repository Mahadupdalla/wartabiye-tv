// Tests for the poll Worker, no network: a real SQLite database behind a D1-shaped binding and a fake website.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { _reset } from '../src/index.js';

class FakeD1 {
  constructor() { this.db = new DatabaseSync(':memory:'); }
  prepare(sql) {
    const db = this.db; let args = [];
    const st = { bind(...a) { args = a; return st; },
      async first() { return db.prepare(sql).get(...args) || null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: r.changes } }; } };
    return st;
  }
}
const SITE = 'https://www.wartabiyetv.com/', ORIGIN = 'https://www.wartabiyetv.com', W = 'https://wartabiye-poll.x.workers.dev';
let env, site;
beforeEach(() => {
  _reset();
  env = { DB: new FakeD1(), ALLOWED_ORIGINS: 'https://www.wartabiyetv.com,https://wartabiyetv.com', SITE_URL: SITE, POLL_SALT: 's' };
  site = { polls: [{ id: '2027-01-01-test', closesAt: new Date(Date.now() + 864e5).toISOString(), so: { q: 'Su’aal?', options: ['Haa', 'Maya', 'Ma hubo'] } },
    { id: '2026-12-01-old', closesAt: new Date(Date.now() - 1000).toISOString(), so: { q: 'Hore?', options: ['Haa', 'Maya'] } }] };
  globalThis.fetch = async url => { if (String(url).startsWith(SITE + 'data/polls.json')) return new Response(JSON.stringify(site)); throw new Error('unexpected ' + url); };
});
const vote = (body, ip = '1.1.1.1', origin = ORIGIN) => worker.fetch(new Request(W + '/v1/vote', { method: 'POST', body: JSON.stringify(body),
  headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, 'User-Agent': 'UA' } }), env);

test('a vote counts once per reader, results for everyone', async () => {
  let r = await (await vote({ id: '2027-01-01-test', choice: 1 })).json();
  assert.deepEqual([r.ok, r.already, r.counts, r.total], [true, false, [0, 1, 0], 1]);
  r = await (await vote({ id: '2027-01-01-test', choice: 0 })).json();
  assert.deepEqual([r.already, r.counts], [true, [0, 1, 0]], 'second vote of the same reader is ignored');
  r = await (await vote({ id: '2027-01-01-test', choice: 0 }, '2.2.2.2')).json();
  assert.deepEqual(r.counts, [1, 1, 0]);
  const g = await (await worker.fetch(new Request(W + '/v1/results?id=2027-01-01-test'), env)).json();
  assert.deepEqual([g.counts, g.total], [[1, 1, 0], 2]);
});
test('only listed, open polls and valid answers', async () => {
  assert.equal((await vote({ id: 'nope-poll', choice: 0 })).status, 404);
  assert.equal((await vote({ id: '2027-01-01-test', choice: 3 })).status, 400);
  assert.equal((await vote({ id: '2027-01-01-test', choice: '1x' })).status, 400);
  assert.equal((await vote({ id: '2026-12-01-old', choice: 0 })).status, 409, 'closed poll');
  assert.equal((await vote({ id: '2027-01-01-test', choice: 0 }, '3.3.3.3', 'https://evil.example')).status, 403, 'other website');
});
test('CORS only for the website, no voter data stored in the clear', async () => {
  const ok = await worker.fetch(new Request(W + '/v1/vote', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  const bad = await worker.fetch(new Request(W + '/v1/vote', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env);
  assert.equal(bad.headers.get('Access-Control-Allow-Origin'), null);
  await vote({ id: '2027-01-01-test', choice: 2 }, '9.9.9.9');
  const rows = env.DB.db.prepare('SELECT * FROM votes').all();
  assert.ok(rows.length === 1 && !JSON.stringify(rows).includes('9.9.9.9') && !JSON.stringify(rows).includes('UA'));
});
