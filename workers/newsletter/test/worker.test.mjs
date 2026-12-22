// Tests for the daily news email Worker, no network: a real SQLite database behind a D1-shaped binding and a fake
// Brevo + website (globalThis.fetch). Every email the fake Brevo receives is kept, so the tests read what a reader gets.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { T, digestEmail, dateText, validEmail, langOf, eatDay, runDaily } from '../src/index.js';

class FakeD1 {
  constructor() { this.db = new DatabaseSync(':memory:'); }
  prepare(sql) {
    const db = this.db; let args = [];
    const st = { bind(...a) { args = a; return st; },
      async first() { return db.prepare(sql).get(...args) || null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { db.prepare(sql).run(...args); return { success: true }; } };
    return st;
  }
}

const SITE = 'https://www.wartabiyetv.com/';
const ORIGIN = 'https://www.wartabiyetv.com';
const PUB = 'https://wartabiye-newsletter.wartabiye.workers.dev';
const TOKEN = 'a'.repeat(48);
const LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es'];
let env, mails, brevo, feed;

function makeFeed(now = Date.now()) {
  const langs = {};
  for (const l of LANGS) langs[l] = [1, 2, 3, 4, 5].map(i => ({ id: `s${i}`, title: `Title ${i} ${l} <b>`, summary: `Summary ${i} ${l}`, image: `${SITE}img/news/s${i}.jpg`, credit: i === 2 ? 'Jane / Wikimedia Commons · CC BY 4.0' : '', url: `${SITE}war/s${i}.html?lang=${l}` }));
  return { generatedAt: new Date(now - 3600e3).toISOString(), site: SITE, langs };
}

beforeEach(() => {
  env = { DB: new FakeD1(), BREVO_API_KEY: 'xkeysib-test', NEWSLETTER_ADMIN_TOKEN: TOKEN, ALLOWED_ORIGINS: 'https://www.wartabiyetv.com,https://wartabiyetv.com', SITE_URL: SITE, PUBLIC_URL: PUB, CONFIRM_PER_DAY: '100' };
  mails = []; brevo = { status: 200, failHeaders: false, senders: [{ email: 'wartabiyetv@gmail.com', active: true }] }; feed = makeFeed();
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith(SITE + 'data/newsletter.json')) return new Response(JSON.stringify(feed), { status: 200 });
    if (url === 'https://api.brevo.com/v3/senders') return new Response(JSON.stringify({ senders: brevo.senders }));
    if (url === 'https://api.brevo.com/v3/account') return new Response(JSON.stringify({ plan: [{ type: 'free', credits: 300 }] }));
    if (url === 'https://api.brevo.com/v3/smtp/email') {
      assert.equal(init.headers['api-key'], 'xkeysib-test');
      const b = JSON.parse(init.body);
      if (brevo.failHeaders && b.headers) return new Response(JSON.stringify({ code: 'invalid_parameter', message: 'headers not allowed' }), { status: 400 });
      if (brevo.status !== 200) return new Response(JSON.stringify({ message: 'nope' }), { status: brevo.status });
      mails.push(b); return new Response(JSON.stringify({ messageId: '<m' + mails.length + '>' }), { status: 201 });
    }
    throw new Error('unexpected fetch ' + url);
  };
});

const call = (path, init = {}) => worker.fetch(new Request(PUB + path, init), env);
const sub = (email, lang = 'so', extra = {}, ip = '1.2.3.4') => call('/v1/subscribe', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify({ email, lang, ...extra }) });
const linkOf = (m, kind) => (m.htmlContent.match(new RegExp(`${PUB}/v1/${kind}\\?t=[A-Za-z0-9_-]+`)) || [])[0];
const auth = { Authorization: 'Bearer ' + TOKEN };

test('helpers', () => {
  assert.ok(validEmail('a.b+c@example.co.uk')); assert.ok(!validEmail('a@b')); assert.ok(!validEmail('<x>@y.com')); assert.ok(!validEmail('a b@c.com'));
  assert.equal(langOf('ar-SA'), 'ar'); assert.equal(langOf('zh'), 'en'); assert.equal(langOf(''), 'en');
  const ms = Date.parse('2026-12-22T04:00:00Z');
  assert.equal(eatDay(ms), '2026-12-22'); assert.equal(eatDay(Date.parse('2026-12-21T22:30:00Z')), '2026-12-22');
  assert.equal(dateText('so', ms), 'Talaado, 22 Desembar 2026');
  for (const l of LANGS) { assert.ok(dateText(l, ms).includes('2026'), l); for (const k of Object.keys(T.en)) assert.ok(T[l][k] !== undefined && T[l][k] !== '', `${l}.${k}`); }
});

test('double opt-in: subscribe -> one confirmation email -> confirm -> active', async () => {
  let r = await sub('Reader@Example.com', 'ar');
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(mails.length, 1);
  const m = mails[0];
  assert.equal(m.to[0].email, 'reader@example.com'); assert.equal(m.subject, T.ar.cSubject); assert.equal(m.sender.email, 'wartabiyetv@gmail.com'); assert.equal(m.sender.name, 'Wartabiye TV');
  assert.ok(m.htmlContent.includes('dir="rtl"'));
  const link = linkOf(m, 'confirm'); assert.ok(link);
  // not active yet: no morning email
  let s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.active, 0); assert.equal(s.pending, 1);
  r = await worker.fetch(new Request(link), env);
  assert.equal(r.status, 200); const html = await r.text(); assert.ok(html.includes(T.ar.okTitle));
  s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.active, 1); assert.equal(s.byLang.ar.active, 1);
  assert.ok(!JSON.stringify(s).includes('reader@'), 'stats never show addresses');
  // subscribing again: same answer, no new email (does not reveal anything, does not spam)
  r = await sub('reader@example.com', 'ar'); assert.deepEqual(await r.json(), { ok: true }); assert.equal(mails.length, 1);
});

test('refuses strangers, robots, bad input; limits per address and per visitor', async () => {
  let r = await call('/v1/subscribe', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{"email":"a@b.com"}' });
  assert.equal(r.status, 403);
  r = await sub('not-an-email'); assert.equal(r.status, 400);
  r = await sub('bot@example.com', 'so', { website: 'http://spam' }); assert.equal(r.status, 200); assert.equal(mails.length, 0, 'honeypot: nothing sent');
  await sub('p@example.com'); await sub('p@example.com'); assert.equal(mails.length, 1, 'no second confirmation within 10 minutes');
  for (let i = 0; i < 5; i++) await sub(`x${i}@example.com`, 'so', {}, '9.9.9.9');
  r = await sub('x5@example.com', 'so', {}, '9.9.9.9'); assert.equal(r.status, 200);
  r = await sub('x6@example.com', 'so', {}, '9.9.9.9'); assert.equal(r.status, 429, 'more than 6 an hour from one visitor');
  env.BREVO_API_KEY = ''; r = await sub('y@example.com'); assert.equal(r.status, 503);
  r = await call('/v1/stats'); assert.equal(r.status, 401);
  r = await call('/v1/run', { method: 'POST', headers: { Authorization: 'Bearer ' + 'b'.repeat(48) } }); assert.equal(r.status, 401);
});

test('a failed confirmation email leaves nothing stored', async () => {
  brevo.status = 500;
  const r = await sub('fail@example.com'); assert.equal(r.status, 502);
  const s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.pending, 0);
});

async function active(email, lang) {
  await sub(email, lang, {}, email); const m = mails[mails.length - 1];
  await worker.fetch(new Request(linkOf(m, 'confirm')), env);
}

test('morning email: each reader once a day, in their language, 5 stories with photos, one-click unsubscribe', async () => {
  for (const l of LANGS) await active(`r-${l}@example.com`, l);
  mails = [];
  const now = Date.now();
  let r = await runDaily(env, { now });
  assert.equal(r.sent, 9); assert.equal(r.left, 0); assert.equal(r.error, null);
  for (const l of LANGS) {
    const m = mails.find(x => x.to[0].email === `r-${l}@example.com`);
    assert.ok(m, l);
    assert.equal(m.subject, T[l].subject.replace('{d}', dateText(l, now)));
    assert.equal((m.htmlContent.match(/<img src="https:\/\/www\.wartabiyetv\.com\/img\/news\//g) || []).length, 5, l);
    assert.ok(m.htmlContent.includes(`Title 1 ${l} &lt;b&gt;`), 'titles are escaped');
    assert.ok(m.htmlContent.includes(`${SITE}war/s1.html?lang=${l}`));
    assert.ok(m.htmlContent.includes('Jane / Wikimedia Commons'), 'photo credit kept');
    assert.ok(!/Sida ay baahisay|BBC|Hiiraan|VOA/i.test(m.htmlContent), 'no other outlet named');
    assert.ok(m.htmlContent.includes(T[l].unsub) && linkOf(m, 'unsubscribe'));
    assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/wartabiye-newsletter\.wartabiye\.workers\.dev\/v1\/unsubscribe\?t=/);
    assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.ok(m.textContent.includes(T[l].unsub));
    assert.ok(m.htmlContent.includes(`dir="${l === 'ar' ? 'rtl' : 'ltr'}"`));
  }
  // second run the same day: nothing new
  r = await runDaily(env, { now: now + 600e3 }); assert.equal(r.sent, 0); assert.equal(mails.length, 9);
  // next day: again
  r = await runDaily(env, { now: now + 86400e3 }); assert.equal(r.sent, 9);
  const s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.lastRun.sent, 9);
});

test('unsubscribe: GET shows a button, POST (or the email program one-click) deletes the address', async () => {
  await active('u@example.com', 'fr');
  await runDaily(env);
  const m = mails[mails.length - 1], link = linkOf(m, 'unsubscribe');
  let r = await worker.fetch(new Request(link), env);
  let html = await r.text(); assert.ok(html.includes(T.fr.uBtn) && html.includes('method="post"'));
  let s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.active, 1, 'GET alone does not unsubscribe');
  r = await worker.fetch(new Request(link, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env);
  html = await r.text(); assert.ok(html.includes(T.fr.uDone));
  s = await (await call('/v1/stats', { headers: auth })).json(); assert.equal(s.active, 0); assert.equal(s.pending, 0);
  const n = mails.length; await runDaily(env, { now: Date.now() + 86400e3 }); assert.equal(mails.length, n, 'no more emails');
  r = await worker.fetch(new Request(link), env); assert.ok((await r.text()).includes(T.en.uDone), 'used link: plain answer, nothing revealed');
  r = await worker.fetch(new Request(PUB + '/v1/confirm?t=nope'), env); assert.ok((await r.text()).includes(T.en.bad));
});

test('batches of 30, stops on the daily limit and goes on in the next run', async () => {
  await call('/v1/health');
  for (let i = 0; i < 40; i++) await env.DB.prepare("INSERT INTO subs (email, lang, status, token, created, confirmed) VALUES (?, 'so', 'active', ?, 1, 1)").bind(`b${i}@example.com`, 'tok' + String(i).padStart(30, '0')).run();
  let r = await runDaily(env); assert.equal(r.sent, 30); assert.equal(r.left, 10);
  brevo.status = 402; r = await runDaily(env); assert.equal(r.sent, 0); assert.equal(r.failed, 1); assert.equal(r.left, 10);
  brevo.status = 200; r = await runDaily(env); assert.equal(r.sent, 10); assert.equal(r.left, 0);
});

test('a stale or missing story list sends nothing; headers refused -> sent without them', async () => {
  await active('h@example.com', 'en'); mails = [];
  feed.generatedAt = new Date(Date.now() - 40 * 3600e3).toISOString();
  let r = await runDaily(env); assert.equal(r.sent, 0); assert.match(r.error, /older/);
  feed = makeFeed(); brevo.failHeaders = true;
  r = await runDaily(env); assert.equal(r.sent, 1); assert.equal(mails[0].headers, undefined); assert.ok(linkOf(mails[0], 'unsubscribe'));
});

test('a story without a photo or off the site is never sent', async () => {
  const f = makeFeed(); f.langs.en[0].image = ''; f.langs.en[1].url = 'https://elsewhere.example/x';
  const m = digestEmail(env, 'en', f.langs.en.filter(x => x.image && x.url.startsWith(SITE)), PUB + '/v1/unsubscribe?t=x');
  assert.equal((m.html.match(/<h2/g) || []).length, 3);
  feed = f; await active('p@example.com', 'en'); mails = [];
  await runDaily(env); assert.equal((mails[0].htmlContent.match(/<h2/g) || []).length, 3);
});

test('health, check and the owner test email', async () => {
  let j = await (await call('/v1/health')).json(); assert.deepEqual(j, { ok: true, configured: true });
  j = await (await call('/v1/check', { headers: auth })).json(); assert.equal(j.ok, true); assert.equal(j.sender, 'wartabiyetv@gmail.com');
  brevo.senders = [{ email: 'x@y.com', active: false }]; env.DB = new FakeD1();
  j = await (await call('/v1/check', { headers: auth })).json(); assert.equal(j.ok, false); assert.match(j.error, /no active sender/);
  brevo.senders = [{ email: 'wartabiyetv@gmail.com', active: true }]; env.DB = new FakeD1();
  const r = await call('/v1/test', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@example.com', lang: 'so' }) });
  assert.deepEqual(await r.json(), { ok: true, stories: 5 }); assert.equal(mails.at(-1).to[0].email, 'owner@example.com');
});
