import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { verifyGithubOidc, ciTranslate, AUDIENCE } from '../src/ci.js';

const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const pair = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pub = { ...(await webcrypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const fetcher = async () => new Response(JSON.stringify({ keys: [pub] }));
const now = Math.floor(Date.now() / 1000);
const good = { iss: 'https://token.actions.githubusercontent.com', aud: AUDIENCE, repository: 'Mahadupdalla/wartabiye-tv', ref: 'refs/heads/main', exp: now + 300, iat: now };
async function sign(claims, key = pair.privateKey, kid = 'k1') {
  const h = enc({ alg: 'RS256', kid }), p = enc(claims);
  const s = Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', key, Buffer.from(h + '.' + p))).toString('base64url');
  return h + '.' + p + '.' + s;
}
const env = { REPO: 'Mahadupdalla/wartabiye-tv' };

test('a GitHub OIDC token of this repository is accepted', async () => {
  const c = await verifyGithubOidc(await sign(good), env, fetcher);
  assert.equal(c.repository, 'Mahadupdalla/wartabiye-tv');
});

test('tokens of another repository, audience, signer or an expired one are refused', async () => {
  await assert.rejects(verifyGithubOidc(await sign({ ...good, repository: 'someone/else' }), env, fetcher), /repository/);
  await assert.rejects(verifyGithubOidc(await sign({ ...good, aud: 'other' }), env, fetcher), /audience/);
  await assert.rejects(verifyGithubOidc(await sign({ ...good, iss: 'https://evil.example' }), env, fetcher), /issuer/);
  await assert.rejects(verifyGithubOidc(await sign({ ...good, exp: now - 10 }), env, fetcher), /expired/);
  await assert.rejects(verifyGithubOidc(await sign(good, other.privateKey), env, fetcher), /signature/);
  await assert.rejects(verifyGithubOidc(await sign(good, pair.privateKey, 'k9'), env, fetcher), /unknown key/);
  await assert.rejects(verifyGithubOidc('abc', env, fetcher), /not a token/);
});

test('/ci/translate translates only for a valid token', async () => {
  const AI = { run: async () => ({ response: JSON.stringify({ title: 'Mogadishu: 3 new centres', summary: 'Opened in 2026.', body: 'Text.', imageAlt: '' }) }) };
  const body = JSON.stringify({ lang: 'en', title: 'Muqdisho: 3 xarumood', summary: 'La furay 2026.', body: 'Qoraal.' });
  const req = t => new Request('https://x/ci/translate', { method: 'POST', headers: t ? { authorization: 'Bearer ' + t } : {}, body });
  assert.equal((await ciTranslate(req(null), { ...env, AI }, fetcher)).status, 403);
  assert.equal((await ciTranslate(req(await sign({ ...good, repository: 'x/y' })), { ...env, AI }, fetcher)).status, 403);
  const r = await ciTranslate(req(await sign(good)), { ...env, AI }, fetcher);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).title, 'Mogadishu: 3 new centres');
});

test('/ci/translate: job adverts from English into Somali (Jobs page); Somali -> Somali and unknown languages refused', async () => {
  const seen = [];
  const AI = { run: async (m, x) => { seen.push(x.messages[0].content); return { response: JSON.stringify({ title: 'Kaaliye maamul', summary: 'Shaqo 12 bilood ah.', body: '', imageAlt: '' }) }; } };
  const req = async b => new Request('https://x/ci/translate', { method: 'POST', headers: { authorization: 'Bearer ' + await sign(good) }, body: JSON.stringify(b) });
  const r = await ciTranslate(await req({ lang: 'so', from: 'en', title: 'Administrative assistant', summary: 'A 12-month job.' }), { ...env, AI }, fetcher);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).title, 'Kaaliye maamul');
  assert.match(seen[0], /Translate the English text you receive into Somali/);
  assert.equal((await ciTranslate(await req({ lang: 'so', title: 'Qoraal' }), { ...env, AI }, fetcher)).status, 400);
  assert.equal((await ciTranslate(await req({ lang: 'en', from: 'en', title: 'x' }), { ...env, AI }, fetcher)).status, 400);
  assert.equal((await ciTranslate(await req({ lang: 'xx', from: 'en', title: 'x' }), { ...env, AI }, fetcher)).status, 400);
});
