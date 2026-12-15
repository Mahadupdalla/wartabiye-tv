// REAL image retrieval test (network): for every provider that needs no key (and every keyed one whose key is set),
// run a real search, then DOWNLOAD the best usable photo and check that the bytes are a real JPEG/PNG/WebP image.
// Also runs the whole engine on Somalia-first examples. Writes a Markdown report.
//   NODE_USE_ENV_PROXY=1 node test/imagesearch-real.mjs [report.md]     (the proxy variable only behind a proxy)
import { writeFileSync } from 'node:fs';
import { PROVIDERS, UA } from '../src/imagesearch/providers.js';
import { findImages, _resetLimits } from '../src/imagesearch/engine.js';
import { checkLicence } from '../src/imagesearch/licence.js';
import { directoryEntry } from '../src/imagesearch/verify.js';

const env = { ...process.env, SESSION_SECRET: 'real-test' };
// one realistic query per provider (what each collection is good for)
const Q = { wikipedia: 'Hassan Sheikh Mohamud', commons: 'Mogadishu', openverse: 'Mogadishu Somalia', nasa: 'Somalia drought', loc: 'Somalia',
  iarchive: 'Somalia', wellcome: 'Somalia', cleveland: 'Africa', aic: 'street photograph', flickr: 'Mogadishu', dvids: 'Somalia', smithsonian: 'Somalia',
  europeana: 'Somalia', unsplash: 'Nairobi', pexels: 'Nairobi', pixabay: 'Nairobi', met: 'photograph Africa' };
const MAGIC = b => (b[0] === 0xff && b[1] === 0xd8 ? 'jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b.slice(8, 12).toString() === 'WEBP' ? 'webp' : null);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const rows = [], fails = [];
for (const [id, P] of Object.entries(PROVIDERS)) {
  const missing = P.keys.filter(k => !env[k]);
  if (missing.length) { rows.push([id, 'needs key ' + missing.join(', '), '', '', '', '', '']); continue; }
  if (P.down) { rows.push([id, 'switched off: ' + P.down, '', '', '', '', '']); continue; }
  const t = Date.now();
  try {
    const res = await P.search(Q[id] || 'Somalia', env);
    const usable = res.filter(c => checkLicence(c.license, c.licenseUrl).ok && /^https:/.test(c.directUrl || ''));
    let got = null, why = usable.length ? '' : 'no result with a usable licence';
    for (const c of usable.slice(0, 3)) {
      const r = await fetch(c.directUrl, { headers: { 'user-agent': UA } }).catch(e => ({ ok: false, status: String(e.cause || e).slice(0, 60) }));
      if (!r.ok) { why = 'download HTTP ' + r.status; continue; }
      const b = Buffer.from(await r.arrayBuffer());
      const kind = MAGIC(b);
      if (!kind) { why = 'downloaded file is not an image'; continue; }
      got = { c, bytes: b.length, kind }; break;
    }
    rows.push([id, got ? 'WORKS' : 'no photo downloaded (' + why + ')', res.length, usable.length, got ? got.kind + ' ' + Math.round(got.bytes / 1024) + ' KB' : '',
      got ? `[${String(got.c.title || '').replace(/\|/g, '/').slice(0, 50)}](${got.c.pageUrl}) · ${got.c.author || '—'} · ${checkLicence(got.c.license, got.c.licenseUrl).name}` : '', (Date.now() - t) + ' ms']);
    if (!got) fails.push(id);
  } catch (e) { rows.push([id, 'FAILED: ' + String(e.message || e).slice(0, 80), '', '', '', '', (Date.now() - t) + ' ms']); fails.push(id); }
  console.log(rows[rows.length - 1].slice(0, 5).join(' | '));
  await sleep(1500);
}

// Somalia-first: the whole engine on real stories
const STORIES = [
  ['President of Somalia', { title: 'Madaxweyne Xasan Sheekh oo kulan la qaatay safiirro', en: { title: 'Somali President Hassan Sheikh Mohamud meets international diplomats in Mogadishu' } }],
  ['Somali security forces', { title: 'Ciidamada amniga oo howlgal ka sameeyay Muqdisho', en: { title: 'Somali security forces patrol Mogadishu' } }],
  ['Drought near Baidoa', { title: 'Abaar iyo barakac Baydhabo', en: { title: 'Drought displaces families near Baidoa, Somalia' } }],
];
const eng = [];
for (const [name, article] of STORIES) {
  _resetLimits(); await sleep(3000);
  const r = await findImages(env, { article: { publishedAt: new Date().toISOString(), ...article }, providers: ['wikipedia', 'commons', 'openverse', 'nasa', 'iarchive'] }, { log() {} });
  eng.push(['### ' + name, '', 'Verdict: **' + r.verdict + '** · providers: ' + Object.entries(r.providers).map(([k, s]) => k + '=' + s.state + (s.results != null ? '(' + s.results + ')' : '')).join(', '), '',
    ...r.candidates.map((c, i) => `${i + 1}. ${c.status} ${c.score} · [${String(c.title || '').slice(0, 60)}](${c.pageUrl}) · ${c.source} · ${c.licence.name} · date ${c.date || 'not stated'}${directoryEntry(c) ? ' · directory ' + directoryEntry(c)[0] : ''}`), '']);
  console.log(name, r.verdict, r.candidates.length);
}

const md = ['# Real image retrieval test', '', 'Run: ' + new Date().toISOString(), '',
  '| Provider | Result | Results | Usable licence | Downloaded | Photo (page · creator · licence) | Time |', '|---|---|---|---|---|---|---|',
  ...rows.map(r => '| ' + r.join(' | ') + ' |'), '', '## Whole engine, Somalia-first examples', '', ...eng.flat()];
if (process.argv[2]) writeFileSync(process.argv[2], md.join('\n') + '\n');
console.log(fails.length ? 'providers without a downloaded photo: ' + fails.join(', ') : 'every ready provider returned a real photo');
