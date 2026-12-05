// News image engine: unit tests (licence, people, analysis, duplicates, rate limits) and integration tests of the
// whole search (/api/images/find) for the 10 required news examples. No network: the providers answer from a fake
// photo library that contains traps (a different politician, AI images, non-commercial licences, maps, small files,
// the same Commons file through Openverse, an agency photo). Live checks of the real providers run in GitHub Actions
// (.github/workflows/image-engine.yml → test/imagesearch-live.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLicence } from '../src/imagesearch/licence.js';
import { PEOPLE, peopleIn, captionNames } from '../src/imagesearch/entities.js';
import { analyze, buildQueries } from '../src/imagesearch/analyze.js';
import { verify } from '../src/imagesearch/verify.js';
import { dedupe, findImages, _resetLimits, providerStatus, signUrl } from '../src/imagesearch/engine.js';
import { imageFind, imageFetch } from '../src/images.js';

import { installFakeFetch, fake } from './imagesearch-fixtures.mjs';
installFakeFetch();
const env = { SESSION_SECRET: 'test-secret' };
const quiet = { log() {} };
const find = (article, extra = {}) => { _resetLimits(); return findImages(env, { article, providers: ['commons', 'openverse', 'nasa', 'loc'], ...extra }, quiet); };

// ---------------------------------------------------------------- unit tests
test('licence: commercial + changes only; NC, ND and unknown refused; PD/CC0/CC BY accepted', () => {
  assert.equal(checkLicence('CC BY-NC 2.0').ok, false);
  assert.equal(checkLicence('CC BY-ND 4.0').ok, false);
  assert.equal(checkLicence('').ok, false);
  assert.equal(checkLicence('All rights reserved').ok, false);
  assert.equal(checkLicence('No known copyright restrictions').ok, true);
  assert.equal(checkLicence(null, 'https://creativecommons.org/licenses/by-sa/4.0/').family, 'cc-by-sa');
  assert.equal(checkLicence(null, 'http://creativecommons.org/publicdomain/zero/1.0/').family, 'public-domain');
  assert.equal(checkLicence('CC BY 2.0').attribution, true);
  assert.equal(checkLicence('Pexels License').family, 'stock');
});
test('people: Somali and English spellings are the same person; captions need the family name', () => {
  assert.deepEqual(peopleIn('Xasan Sheekh Maxamuud ayaa kulan la qaatay').map(p => p.id), ['hsm']);
  assert.deepEqual(peopleIn('Madaxweyne Saciid Deni').map(p => p.id), ['deni']);
  assert.deepEqual(peopleIn('Axmed Madoobe iyo Farmaajo').map(p => p.id).sort(), ['farmaajo', 'madobe']);
  const hsm = PEOPLE.find(p => p.id === 'hsm');
  assert.equal(captionNames('President Hassan Sheikh Mohamud in Mogadishu', hsm), true);
  assert.equal(captionNames('Hassan Ali Khaire in Mogadishu', hsm), false); // another Hassan
});
test('analysis: who / where / what, and several precise searches', () => {
  const A = analyze({ title: 'Xasan Sheekh oo kulan la qaatay diblomaasiyiin', en: { title: 'Somali President Hassan Sheikh Mohamud meets international diplomats', summary: 'The meeting took place at Villa Somalia in Mogadishu.' } });
  assert.equal(A.mainPeople[0].id, 'hsm'); assert.equal(A.mainPlace.en, 'Mogadishu'); assert.ok(A.orgs.some(o => o.en === 'Villa Somalia')); assert.equal(A.topics[0].id, 'diplomacy');
  const q = buildQueries(A, 'headline');
  assert.ok(q.includes('Hassan Sheikh Mohamud meeting'), q.join(' | ')); assert.ok(q.includes('Hassan Sheikh Mohamud'));
  assert.ok(q.some(x => /Villa Somalia/.test(x))); assert.ok(q.length >= 3 && q.length <= 6);
  assert.ok(buildQueries(A, 'location').every(x => !/Hassan/.test(x)));
});
test('duplicates: the same Commons file from Commons and Openverse is shown once', () => {
  const a = { pageUrl: 'https://commons.wikimedia.org/wiki/File:A_b.jpg', directUrl: 'https://upload.wikimedia.org/x/thumb/a/ab/A_b.jpg/1280px-A_b.jpg' };
  const b = { pageUrl: 'https://commons.wikimedia.org/wiki/File:A%20b.jpg?uselang=en', directUrl: 'https://upload.wikimedia.org/x/a/ab/A_b.jpg' };
  assert.equal(dedupe([a, b]).length, 1);
});
test('providers without keys say which key they need; the keys never leave the server', () => {
  const s = providerStatus({});
  assert.deepEqual(s.find(x => x.id === 'unsplash').needs, ['UNSPLASH_ACCESS_KEY']);
  assert.equal(s.find(x => x.id === 'commons').ready, true);
  assert.equal(s.find(x => x.id === 'flickr').ready, false);
  assert.ok(!JSON.stringify(providerStatus({ PEXELS_API_KEY: 'secret-123' })).includes('secret-123'));
});
test('a provider that answers 429 is paused and reported, the others still answer', async () => {
  fake.openverseStatus = 429;
  const r = await find({ title: 'Mogadishu', en: { title: 'Somali National Army soldiers patrol Mogadishu' } });
  fake.openverseStatus = 200;
  assert.equal(r.providers.openverse.state, 'error'); assert.match(r.providers.openverse.errors[0], /429/);
  assert.ok(r.candidates.length > 0);
});

// ---------------------------------------------------------------- the 10 required examples
const titles = r => r.candidates.map(c => c.title);
const noWrongPerson = (r, wrong) => assert.ok(!r.candidates.some(c => wrong.test(c.title + ' ' + c.description)), 'unrelated person shown: ' + titles(r).join(' | '));
function common(r) {
  for (const c of r.candidates) {
    assert.ok(c.licence.name && c.licence.commercial !== false, 'licence ' + c.licence.name);
    assert.match(c.pageUrl, /^https:\/\//); assert.ok(c.attributionText.startsWith('Sawir: '));
    assert.ok(!/AI generated|REUTERS|Map of/i.test(c.title + c.description), 'trap shown: ' + c.title);
    assert.ok(!c.width || c.width >= 800);
    assert.ok(c.sig && c.score >= 0 && c.score <= 100);
  }
  assert.ok(r.candidates.length <= 5);
}
test('1. Hassan Sheikh Mohamud: only photos captioned with him; never the AI portrait or Farmaajo alone', async () => {
  const r = await find({ title: 'Madaxweyne Xasan Sheekh oo kulan la qaatay safiirro', en: { title: 'President Hassan Sheikh Mohamud meets international diplomats at Villa Somalia' }, publishedAt: '2024-03-03' });
  common(r); assert.equal(r.verdict, 'VERIFIED_IMAGE_FOUND');
  assert.ok(r.candidates.every(c => /Hassan Sheikh/.test(c.title + c.description)));
  assert.equal(r.candidates[0].title, 'Hassan Sheikh Mohamud meets diplomats at Villa Somalia 2024');
  assert.equal(r.candidates[0].checks.person, 'confirmed');
  assert.ok(r.rejected.some(x => x.reasons.some(y => /AI-generated/.test(y))));
  assert.ok(r.counts.unique < r.counts.found, 'the Openverse copy was removed');
  noWrongPerson(r, /^(?!.*Hassan Sheikh).*Farmaajo/);
});
test('2. Farmaajo: never a Hassan Sheikh-only photo', async () => {
  const r = await find({ title: 'Farmaajo oo ka hadlay doorashada', en: { title: 'Former president Mohamed Abdullahi Farmaajo speaks on the election' } });
  common(r); assert.ok(r.candidates.length >= 1);
  assert.ok(r.candidates.every(c => /Farmaajo|Abdullahi Mohamed/.test(c.title + c.description)));
  assert.ok(r.rejected.some(x => x.reasons.some(y => /different person|does not name/.test(y))));
});
test('3. Ahmed Madobe (Axmed Madoobe)', async () => {
  const r = await find({ title: 'Axmed Madoobe oo booqday Kismaayo', en: { title: 'Jubaland leader Ahmed Madobe visits Kismayo' } });
  common(r); assert.equal(r.verdict, 'VERIFIED_IMAGE_FOUND'); assert.match(r.candidates[0].title, /Ahmed Madobe/);
  assert.ok(r.candidates.every(c => /Madobe|Mohamed Islam/.test(c.title + c.description)));
});
test('4. Said Deni: the non-commercial photo is refused', async () => {
  const r = await find({ title: 'Saciid Deni oo khudbad ka jeediyay Garoowe', en: { title: 'Puntland president Said Deni addresses parliament in Garowe' } });
  common(r); assert.match(r.candidates[0].title, /Said Abdullahi Deni/);
  assert.ok(r.rejected.some(x => /Deni speech NC/.test(x.title) && x.reasons.some(y => /non-commercial/.test(y))));
});
test('5. Somalia Parliament: the parliament photo, not the seat map', async () => {
  const r = await find({ title: 'Golaha Shacabka oo kal fadhiga ku ansixiyay sharci', en: { title: 'Somali Federal Parliament session approves law in Mogadishu' } });
  common(r); assert.match(r.candidates[0].title, /Parliament session/);
  assert.ok(!titles(r).some(t => /Map of/.test(t)));
});
test('6. Mogadishu security: army patrol; the small file and the agency photo are refused', async () => {
  const r = await find({ title: 'Ciidamada amniga oo howlgal ka sameeyay Muqdisho', en: { title: 'Somali security forces patrol Mogadishu after attack' } });
  common(r); assert.match(r.candidates[0].title, /Army soldiers patrol/);
  assert.ok(r.rejected.some(x => x.reasons.some(y => /too small/.test(y))));
  assert.ok(r.rejected.some(x => /Reuters/.test(x.title) && x.reasons.some(y => /agency/.test(y))));
});
test('7. Somalia humanitarian emergency: Somalia, not Kenya', async () => {
  const r = await find({ title: 'Abaar ka dhacday Baydhabo, barakac badan', en: { title: 'Drought displaces thousands near Baidoa, humanitarian aid needed' } });
  common(r); assert.match(r.candidates[0].title, /Baidoa/);
  assert.ok(!r.candidates.some(c => /Kenya/.test(c.title + c.description) && c.status === 'VERIFIED'));
});
test('8. Somalia education', async () => {
  const r = await find({ title: 'Ardayda dugsiyada Muqdisho oo imtixaan galay', en: { title: 'Students in Mogadishu schools sit national exams' } });
  common(r); assert.match(r.candidates[0].title, /Students at school/);
});
test('9. Somalia international relations: the State Department meeting photo', async () => {
  const r = await find({ title: 'Soomaaliya iyo Mareykanka oo kulan diblomaasiyadeed yeeshay', en: { title: 'Hassan Sheikh Mohamud meets US Secretary of State on international relations' } });
  common(r); assert.ok(r.candidates.slice(0, 2).some(c => /Secretary of State/.test(c.title)));
});
test('10. International breaking news (earthquake in Turkey): no Somali photos', async () => {
  const r = await find({ title: 'Dhulgariir ka dhacay Turkiga', en: { title: 'Earthquake in Turkey: rescue teams search rubble' }, section: 'world' });
  common(r); assert.match(r.candidates[0].title, /Earthquake rescue Turkey/);
  assert.ok(!r.candidates.some(c => /Somalia|Mogadishu/.test(c.title)));
});
test('no verified image: a story about an unknown person gets NO_VERIFIED_IMAGE, never a random politician', async () => {
  const r = await find({ title: 'Wasiir cusub oo la magacaabay', en: { title: 'Abdullahi Nur Warsame named new Somali minister of fisheries' } });
  assert.ok(!r.candidates.some(c => /Hassan Sheikh|Farmaajo|Deni|Madobe/.test(c.title)), titles(r).join(' | '));
  assert.equal(r.verdict === "VERIFIED_IMAGE_FOUND", false); assert.ok(r.candidates.every(c => c.status === "CHECK"));
});

// ---------------------------------------------------------------- the HTTP routes
test('POST /api/images/find answers; bad input refused', async () => {
  _resetLimits();
  const req = body => new Request('https://admin.test/api/images/find', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  assert.equal((await imageFind(req({}), env)).status, 400);
  const j = await (await imageFind(req({ article: { title: 'Axmed Madoobe', en: { title: 'Ahmed Madobe in Kismayo' } }, providers: ['commons'] }), env)).json();
  assert.ok(j.candidates.length && j.analysis.people[0].name.includes('Madobe'));
});
test('download: a signed file from the search is allowed, an unsigned unknown host is refused', async () => {
  const url = 'https://evil.example/a.jpg';
  assert.equal((await imageFetch(new Request('https://admin.test/api/images/fetch?url=' + encodeURIComponent(url)), env)).status, 403);
  assert.equal((await imageFetch(new Request('https://admin.test/api/images/fetch?url=' + encodeURIComponent(url) + '&sig=forgedforgedforged'), env)).status, 403);
  const sig = await signUrl(env, url);
  assert.equal((await imageFetch(new Request('https://admin.test/api/images/fetch?url=' + encodeURIComponent(url) + '&sig=' + sig), env)).status, 200);
});

test('two-country story: a photo must show both countries; a photo naming another country is not verified', () => {
  const A = analyze({ title: 'Soomaaliya iyo Turkiga oo heshiis saxiixay', en: { title: 'Somalia and Turkey sign agreement' } });
  const base = { provider: 'commons', source: 'Wikimedia Commons', license: 'Public domain', author: 'X', pageUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg', directUrl: 'https://upload.wikimedia.org/a.jpg', width: 2000, height: 1300 };
  assert.equal(verify({ ...base, title: 'Somali and Turkish foreign ministers sign agreement in Ankara' }, A).status, 'VERIFIED');
  assert.notEqual(verify({ ...base, title: 'Somali community association meeting in Germany' }, A).status, 'VERIFIED');
  assert.notEqual(verify({ ...base, title: 'Ethiopia consulate meeting with Somali officials' }, A).status, 'VERIFIED');
});

test('Cloudflare free plan: never more than 50 subrequests, even with every source switched on', async () => {
  _resetLimits();
  let n = 0; const real = globalThis.fetch;
  globalThis.fetch = async (...a) => { n++; return real(...a).catch(() => new Response('{}', { headers: { 'content-type': 'application/json' } })); };
  const all = { SESSION_SECRET: 'x', UNSPLASH_ACCESS_KEY: 'k', PEXELS_API_KEY: 'k', PIXABAY_API_KEY: 'k', FLICKR_API_KEY: 'k', SMITHSONIAN_API_KEY: 'k', EUROPEANA_API_KEY: 'k' };
  const r = await findImages(all, { article: { title: 'Muqdisho', en: { title: 'Somali security forces patrol Mogadishu' } }, providers: ['commons', 'openverse', 'flickr', 'nasa', 'loc', 'smithsonian', 'europeana', 'aic', 'unsplash', 'pexels', 'pixabay'] }, quiet);
  globalThis.fetch = real;
  // fetches made + 2 cache operations per search (no Cache API in Node, so counted from the plan)
  const searches = Object.values(r.providers).reduce((a, s) => a + (s.queries || 0) + (s.errors ? s.errors.length : 0), 0);
  assert.ok(n + 2 * searches <= 50, 'subrequests ' + (n + 2 * searches));
  assert.ok(Object.values(r.providers).every(s => s.state === 'ok'), 'every source gets at least one search');
  assert.equal(r.providers.commons.state, 'ok');
});
test('dates: the upload date is not the date taken; an undated or old photo is never shown as the event', async () => {
  const r = await find({ title: 'Xasan Sheekh', en: { title: 'Hassan Sheikh Mohamud meets diplomats at Villa Somalia' }, publishedAt: '2026-12-05' });
  assert.ok(r.candidates.length);
  for (const c of r.candidates) assert.equal(c.imageKind, 'illustrative', c.title);
  const same = await find({ title: 'Xasan Sheekh', en: { title: 'Hassan Sheikh Mohamud meets diplomats at Villa Somalia' }, publishedAt: '2024-03-03' });
  assert.equal(same.candidates[0].imageKind, 'actual');
});
