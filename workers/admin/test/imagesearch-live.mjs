// Live check of the news image engine against the REAL providers (runs in GitHub Actions: image-engine.yml).
// The same 10 news examples as the unit tests. Prints, for each example, what every provider answered and the
// candidates the editor would see (source, creator, licence, score, status), and writes a Markdown report.
//   node test/imagesearch-live.mjs [report.md]
// Keys are read from the environment (repository secrets) when present; without them those providers say needs-key.
import { writeFileSync } from 'node:fs';
import { findImages, providerStatus, _resetLimits } from '../src/imagesearch/engine.js';

const env = { ...process.env, SESSION_SECRET: 'live-test' };
const EXAMPLES = [
  ['Hassan Sheikh Mohamud', { title: 'Madaxweyne Xasan Sheekh oo kulan la qaatay safiirro', en: { title: 'Somali President Hassan Sheikh Mohamud meets international diplomats' } }],
  ['Mohamed Abdullahi Farmaajo', { title: 'Farmaajo oo ka hadlay doorashada', en: { title: 'Former president Mohamed Abdullahi Farmaajo speaks about the election' } }],
  ['Ahmed Madobe', { title: 'Axmed Madoobe oo booqday Kismaayo', en: { title: 'Jubaland president Ahmed Madobe in Kismayo' } }],
  ['Said Deni', { title: 'Saciid Deni oo khudbad ka jeediyay Garoowe', en: { title: 'Puntland president Said Abdullahi Deni speaks in Garowe' } }],
  ['Somalia Parliament', { title: 'Golaha Shacabka oo kulan yeeshay', en: { title: 'Somali Federal Parliament session in Mogadishu' } }],
  ['Mogadishu security', { title: 'Ciidamada amniga oo howlgal ka sameeyay Muqdisho', en: { title: 'Somali security forces patrol Mogadishu' } }],
  ['Somalia humanitarian emergency', { title: 'Abaar iyo barakac Baydhabo', en: { title: 'Drought displaces families near Baidoa, Somalia; humanitarian aid' } }],
  ['Somalia education', { title: 'Ardayda Muqdisho oo imtixaan galay', en: { title: 'Students in Mogadishu schools sit national exams' } }],
  ['Somalia international relations', { title: 'Soomaaliya iyo Turkiga oo heshiis kala saxiixday', en: { title: 'Somalia and Turkey sign agreement on international relations' } }],
  ['International breaking news', { title: 'Dhulgariir ka dhacay Turkiga', en: { title: 'Earthquake in Turkey: rescue teams search rubble' }, section: 'world' }],
];
const out = ['# News image engine: live provider check', '', 'Run: ' + new Date().toISOString(), '', '## Providers', '',
  '| Provider | Ready | Needs |', '|---|---|---|', ...providerStatus(env).map(p => `| ${p.name} | ${p.ready ? 'yes' : 'no'} | ${p.needs.join(', ')} |`), ''];
const totals = {};
for (const [name, article] of EXAMPLES) {
  _resetLimits(); // each example stands for one editor search (the per-minute limits are per search session here)
  await new Promise(r => setTimeout(r, 4000));
  const r = await findImages(env, { article, providers: Object.keys(providerStatus(env).reduce((o, p) => (o[p.id] = 1, o), {})) }, { log() {} });
  out.push('## ' + name, '', 'Searches: ' + r.queries.map(q => '`' + q + '`').join(', '), '',
    'Providers: ' + Object.entries(r.providers).map(([k, s]) => `${k}=${s.state}${s.results != null ? '(' + s.results + ')' : ''}${s.errors ? ' [' + s.errors[0] + ']' : ''}`).join(' · '), '',
    `Verdict: **${r.verdict}** · found ${r.counts.found}, unique ${r.counts.unique}, shown ${r.candidates.length}, rejected ${r.counts.rejected}`, '');
  for (const [k, s] of Object.entries(r.providers)) { totals[k] = totals[k] || { ok: 0, err: 0, results: 0, state: s.state }; if (s.queries) totals[k].ok++; if (s.errors) totals[k].err++; totals[k].results += s.results || 0; }
  if (r.candidates.length) {
    out.push('| # | Status | Score | Title | Source | Creator | Licence | Page |', '|---|---|---|---|---|---|---|---|');
    r.candidates.forEach((c, i) => out.push(`| ${i + 1} | ${c.status} | ${c.score} | ${String(c.title || '').replace(/\|/g, '/').slice(0, 70)} | ${c.source} | ${String(c.author || '—').replace(/\|/g, '/').slice(0, 40)} | ${c.licence.name} | [open](${c.pageUrl}) |`));
    out.push('');
  }
  const why = {}; r.rejected.forEach(x => x.reasons.forEach(y => { const k = y.replace(/\(.*\)/, '').trim(); why[k] = (why[k] || 0) + 1; }));
  if (Object.keys(why).length) out.push('Rejected because: ' + Object.entries(why).map(([k, n]) => `${k} ×${n}`).join(' · '), '');
  console.log(name.padEnd(34), r.verdict.padEnd(22), r.candidates.slice(0, 3).map(c => c.status[0] + c.score + ' ' + String(c.title).slice(0, 40)).join(' | '));
}
out.push('## Provider totals', '', '| Provider | Searches answered | Searches failed | Results |', '|---|---|---|---|', ...Object.entries(totals).map(([k, t]) => `| ${k} | ${t.ok} | ${t.err} | ${t.results} |`));
writeFileSync(process.argv[2] || 'image-engine-live.md', out.join('\n') + '\n');
console.log('\n===== REPORT =====\n' + out.join('\n'));
console.log('\n' + Object.entries(totals).map(([k, t]) => `${k}: answered ${t.ok}, failed ${t.err}, results ${t.results}`).join('\n'));
