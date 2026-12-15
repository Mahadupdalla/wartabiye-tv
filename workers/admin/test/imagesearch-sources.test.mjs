// Unit tests (no network) for the sources added on 15 Dec 2026: Wikipedia lead photo, Internet Archive, Cleveland
// Museum of Art, Wellcome Collection, DVIDS, and the source directory (A / B / C categories). Each provider answers
// from a fake reply shaped like its real API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROVIDERS } from '../src/imagesearch/providers.js';
import { verify, directoryEntry } from '../src/imagesearch/verify.js';
import { analyze } from '../src/imagesearch/analyze.js';
import { findImages, _resetLimits, providerStatus } from '../src/imagesearch/engine.js';
import { FLICKR_ACCOUNTS } from '../src/imagesearch/directory.js';

const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const seen = [];
function fake(routes) {
  globalThis.fetch = async (input, init = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url); seen.push({ u, headers: init.headers || {} });
    for (const [re, fn] of routes) if (re.test(u.href)) return fn(u);
    return J({ error: 'no fake for ' + u.href }, 404);
  };
}
const HSM_FILE = 'Hassan Sheikh Mohamud 2022.jpg';
const commonsReply = u => J({ query: { pages: [{ title: 'File:' + HSM_FILE, index: 1, imageinfo: [{ mime: 'image/jpeg', width: 2000, height: 1333,
  url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Hassan_Sheikh_Mohamud_2022.jpg', thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Hassan_Sheikh_Mohamud_2022.jpg/1280px-x.jpg',
  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Hassan_Sheikh_Mohamud_2022.jpg',
  extmetadata: { LicenseShortName: { value: 'Public domain' }, Artist: { value: 'U.S. Department of State' }, ImageDescription: { value: 'Hassan Sheikh Mohamud, President of Somalia' }, DateTimeOriginal: { value: '2022-06-01' }, ObjectName: { value: 'Hassan Sheikh Mohamud 2022' } } }] }] } });

test('Wikipedia: the lead photo comes from Commons with its licence, plus Wikipedia\'s description of the person', async () => {
  fake([[/en\.wikipedia\.org/, () => J({ query: { pages: [{ title: 'Hassan Sheikh Mohamud', pageimage: HSM_FILE.replace(/ /g, '_'), description: 'President of Somalia since 2022', fullurl: 'https://en.wikipedia.org/wiki/Hassan_Sheikh_Mohamud' }] } })],
    [/commons\.wikimedia\.org/, commonsReply]]);
  const r = await PROVIDERS.wikipedia.search('Hassan Sheikh Mohamud', { WIKIMEDIA_API_TOKEN: 'tok' });
  assert.equal(r.length, 1);
  assert.equal(r[0].provider, 'wikipedia'); assert.equal(r[0].license, 'Public domain'); assert.equal(r[0].personDescription, 'President of Somalia since 2022');
  assert.match(r[0].pageUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.equal(seen.at(-1).headers.authorization, 'Bearer tok', 'the owner\'s Wikimedia token is sent to api.php');
  // a Wikipedia page whose photo is a non-free local file: Commons has no such file, nothing is returned
  fake([[/en\.wikipedia\.org/, () => J({ query: { pages: [{ title: 'X', pageimage: 'Local_logo.png' }] } })], [/commons\.wikimedia\.org/, () => J({ query: { pages: [{ title: 'File:Local logo.png', missing: true }] } })]]);
  assert.deepEqual(await PROVIDERS.wikipedia.search('X', {}), []);
});

test('Wikipedia: a FORMER office-holder is flagged to the editor', () => {
  const A = analyze({ title: 'Farmaajo', en: { title: 'Former president Mohamed Abdullahi Farmaajo speaks' } });
  const v = verify({ provider: 'wikipedia', title: 'Mohamed Abdullahi Farmaajo', description: 'Mohamed Abdullahi Farmaajo', license: 'CC BY 2.0', author: 'AMISOM', pageUrl: 'https://commons.wikimedia.org/wiki/File:F.jpg', directUrl: 'https://upload.wikimedia.org/f.jpg', width: 1600, height: 1000, personDescription: 'Former President of Somalia' }, A);
  assert.ok(v.notes.some(n => /FORMER/.test(n)));
});

test('Internet Archive: only CC0 / public domain / CC BY / BY-SA items, largest image file, real page link', async () => {
  fake([[/advancedsearch\.php/, u => { assert.match(u.searchParams.get('q'), /mediatype:image/); assert.match(u.searchParams.get('q'), /licenseurl/); return J({ response: { docs: [{ identifier: 'american-soldiers-in-somalia', title: 'American Soldiers in Somalia', licenseurl: 'http://creativecommons.org/publicdomain/mark/1.0/', date: '1993-01-01', creator: 'US Army' }] } }); }],
    [/archive\.org\/metadata/, () => J({ files: [{ name: 'small.jpg', format: 'JPEG', width: '300' }, { name: 'American Soldiers in Somalia.jpg', format: 'JPEG', width: '2400', height: '1600' }, { name: 'x_thumb.jpg', format: 'JPEG Thumb' }] })]]);
  const r = await PROVIDERS.iarchive.search('Somalia', {});
  assert.equal(r.length, 1);
  assert.equal(r[0].directUrl, 'https://archive.org/download/american-soldiers-in-somalia/American%20Soldiers%20in%20Somalia.jpg');
  assert.equal(r[0].licenseUrl, 'https://creativecommons.org/publicdomain/mark/1.0/'); assert.equal(r[0].width, 2400);
  assert.equal(r[0].pageUrl, 'https://archive.org/details/american-soldiers-in-somalia');
});

test('Cleveland Museum of Art: CC0 photographs only', async () => {
  fake([[/clevelandart/, () => J({ data: [{ id: 1, title: 'Street, Nairobi', share_license_status: 'CC0', type: 'Photograph', creation_date: '1960', url: 'https://www.clevelandart.org/art/1', creators: [{ description: 'A. Photographer' }], images: { web: { url: 'https://openaccess-cdn.clevelandart.org/1/web.jpg', width: 900 }, print: { url: 'https://openaccess-cdn.clevelandart.org/1/print.jpg', width: 3400, height: 2200 } } },
    { id: 2, title: 'Copyrighted', share_license_status: 'Copyrighted', type: 'Photograph', images: { web: { url: 'https://x/2.jpg' } } }] })]]);
  const r = await PROVIDERS.cleveland.search('Nairobi', {});
  assert.equal(r.length, 1); assert.equal(r[0].license, 'CC0'); assert.equal(r[0].width, 3400); assert.equal(r[0].mediaType, 'photo');
});

test('Wellcome Collection: licence from the API, IIIF image at 1280 px', async () => {
  fake([[/wellcomecollection/, u => { assert.match(u.searchParams.get('locations.license'), /cc-0/); return J({ results: [{ id: 'abc', locations: [{ url: 'https://iiif.wellcomecollection.org/image/B1/info.json', license: { id: 'cc-by', url: 'https://creativecommons.org/licenses/by/4.0/' } }], source: { id: 'w1', title: 'Clinic in Mogadishu', contributors: [{ agent: { label: 'WHO' } }] } }] }); }]]);
  const r = await PROVIDERS.wellcome.search('Somalia', {});
  assert.equal(r[0].license, 'CC BY 4.0'); assert.equal(r[0].author, 'WHO');
  assert.equal(r[0].directUrl, 'https://iiif.wellcomecollection.org/image/B1/full/1280,/0/default.jpg');
});

test('DVIDS: needs its free key; US Government work, full image from the asset call', async () => {
  assert.deepEqual(providerStatus({}).find(p => p.id === 'dvids').needs, ['DVIDS_API_KEY']);
  fake([[/dvidshub\.net\/search/, () => J({ results: [{ id: 'image:1', title: 'AFRICOM commander visits Mogadishu', url: 'https://www.dvidshub.net/image/1', unit_name: 'U.S. Africa Command', thumbnail: { url: 'https://cdn/t.jpg' }, date_published: '2026-11-02' }] })],
    [/dvidshub\.net\/asset/, () => J({ results: { image: 'https://cdn/full.jpg', dimensions: { width: 4000, height: 2667 }, credit: [{ name: 'Sgt. A. Smith' }], description: 'Mogadishu, Somalia' } })]]);
  const r = await PROVIDERS.dvids.search('Somalia', { DVIDS_API_KEY: 'k' });
  assert.equal(r[0].directUrl, 'https://cdn/full.jpg'); assert.equal(r[0].author, 'Sgt. A. Smith'); assert.match(r[0].license, /Public domain/); assert.equal(r[0].source, 'DVIDS (U.S. Africa Command)');
});

test('engine: the Wikipedia lookup uses only the names of people in the story', async () => {
  const asked = [];
  fake([[/en\.wikipedia\.org/, u => { asked.push(u.searchParams.get('titles')); return J({ query: { pages: [] } }); }]]);
  _resetLimits();
  const r = await findImages({}, { article: { title: 'Xasan Sheekh', en: { title: 'Hassan Sheikh Mohamud meets diplomats in Mogadishu' } }, providers: ['wikipedia'] }, { log() {} });
  assert.deepEqual(asked, ['Hassan Sheikh Mohamud']);
  _resetLimits();
  const r2 = await findImages({}, { article: { title: 'Abaar', en: { title: 'Drought near Baidoa' } }, providers: ['wikipedia'] }, { log() {} });
  assert.equal(r2.providers.wikipedia.state, 'skipped');
  assert.equal(r2.verdict, 'NO_VERIFIED_IMAGE');
});

test('directory: categories A/B/C/?, every entry has its source link and licence facts, no duplicates', () => {
  const d = JSON.parse(readFileSync(new URL('../../../data/image-source-registry.json', import.meta.url)));
  assert.ok(d.sources.length >= 1000, 'at least 1,000 entries');
  const ids = new Set(), urls = new Set();
  for (const s of d.sources) {
    assert.ok(['A', 'B', 'C', '?'].includes(s.category), s.id);
    assert.match(s.url, /^https?:\/\//, s.id);
    assert.ok(!ids.has(s.id), 'duplicate id ' + s.id); ids.add(s.id);
    const u = s.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); assert.ok(!urls.has(u), 'duplicate url ' + u); urls.add(u);
    if (s.category === 'A' || s.category === 'B') { assert.ok(s.license, 'licence for ' + s.id); assert.ok(s.commercialUse, s.id); }
    // a Flickr account is A only when its checked photos are (almost) all free
    if (/^Flickr account/.test(s.type) && s.category === 'A') assert.ok(s.sample.free / s.sample.photos >= 0.9, s.id);
    if (/^Flickr account/.test(s.type) && s.category === 'C') assert.equal(s.sample.free, 0, s.id);
    if (s.category === '?') assert.notEqual(s.checkStatus, 'working', s.id);
  }
  assert.equal(d.counts.total, d.sources.length);
});

test('directory: a photo from a checked Somalia source is marked and ranked higher; unknown accounts are not', () => {
  const [acct, entry] = Object.entries(FLICKR_ACCOUNTS).find(([, e]) => e[2] <= 2) || Object.entries(FLICKR_ACCOUNTS)[0];
  const c = { provider: 'openverse', title: 'Mogadishu port', license: 'CC BY 2.0', author: 'x', pageUrl: 'https://www.flickr.com/photos/' + acct + '/123', directUrl: 'https://live.staticflickr.com/1.jpg', width: 1600, height: 1000 };
  assert.deepEqual(directoryEntry(c), entry);
  assert.equal(directoryEntry({ ...c, pageUrl: 'https://www.flickr.com/photos/not-in-directory/1' }), null);
  const A = analyze({ title: 'Dekedda Muqdisho', en: { title: 'Mogadishu port expansion' } });
  const a = verify(c, A), b = verify({ ...c, pageUrl: 'https://www.flickr.com/photos/not-in-directory/1' }, A);
  assert.ok(a.score >= b.score); assert.equal(a.checks.directory, entry[0]);
});
