// Quick local look at the content screens (articles, editor, media, homepage) on this computer. GitHub GraphQL is
// not reachable here, so the stand-in answers the content query from the local checkout; writes are kept in memory.
//   node test/content-local.mjs <out-dir>
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { totpAt } from '../src/util.js';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), ADMIN = join(HERE, '..'), ROOT = join(ADMIN, '..', '..');
const OUT = process.argv[2] || join(ADMIN, '.content-local'); mkdirSync(OUT, { recursive: true });
const W = 'http://localhost:8787', GH = 'http://localhost:8790';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + b.length + '\0'), b])).digest('hex');
const writes = [], calls = [];
function tree(dir, text) {
  const p = join(ROOT, dir); if (!existsSync(p)) return null;
  return { entries: readdirSync(p).map(name => { const f = join(p, name), st = statSync(f), isF = st.isFile(); const b = isF ? readFileSync(f) : null;
    return { name, oid: isF ? sha(b) : 'tree', type: isF ? 'blob' : 'tree', object: isF ? (text ? { text: b.toString() } : { byteSize: b.length }) : {} }; }) };
}
http.createServer(async (req, res) => {
  const u = new URL(req.url, GH);
  const body = await new Promise(r => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });
  const send = (s, o) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/login/oauth/authorize') { res.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?code=x&state=${u.searchParams.get('state')}` }); return res.end(); }
  if (u.pathname === '/login/oauth/access_token') return send(200, { access_token: 'ghu_local', expires_in: 28800, refresh_token: 'r' });
  if (u.pathname.startsWith('/applications/')) { res.writeHead(204); return res.end(); }
  if (u.pathname === '/user') return send(200, { login: 'Mahadupdalla', id: 216855903, name: 'Mahad' });
  if (/^\/repos\/[^/]+\/[^/]+$/.test(u.pathname)) return send(200, { full_name: 'Mahadupdalla/wartabiye-tv', permissions: { admin: true, push: true } });
  if (u.pathname === '/graphql') {
    const q = JSON.parse(body.toString()).query;
    const bl = [...q.matchAll(/(b\d+):object\(oid:"([^"]+)"\)/g)];
    // GQL_502_OVER=<n>: answer 502 like GitHub does when a query is too slow, for every batch larger than n
    if (bl.length && process.env.GQL_502_OVER && bl.length > +process.env.GQL_502_OVER) return send(502, '<html>502 Bad Gateway</html>');
    if (bl.length) {
      const byOid = {}; for (const d of ['data/news', 'data/trash/news']) for (const e of (tree(d, true) || { entries: [] }).entries) byOid[e.oid] = e.object.text;
      return send(200, { data: { repository: Object.fromEntries(bl.map(([, k, oid]) => [k, byOid[oid] != null ? { text: byOid[oid] } : null])) } });
    }
    const al = [...q.matchAll(/(f\d+):object\(expression:"([^"]+)"\)/g)];
    if (al.length) {   // files(): main = this checkout, live-data = data/live-feeds
      const repository = {};
      for (const [, k, ex] of al) {
        const [ref, path] = ex.split(/:(.*)/s);
        const local = ref === 'live-data' ? join('data', 'live-feeds', path) : path;
        const f = join(ROOT, local);
        if (!existsSync(f)) { repository[k] = null; continue; }
        if (statSync(f).isDirectory()) { repository[k] = tree(local, true); continue; }
        const b = readFileSync(f); repository[k] = { oid: sha(b), text: b.toString() };
      }
      return send(200, { data: { repository } });
    }
    const s = readFileSync(join(ROOT, 'data', 'site.json'));
    return send(200, { data: { repository: { ref: { target: { oid: 'localhead' } }, news: tree('data/news', true), trash: tree('data/trash/news', true), site: { oid: sha(s), text: s.toString() }, imgs: tree('img/news', false) } } });
  }
  if (req.method !== 'GET') {
    writes.push(req.method + ' ' + u.pathname + ' ' + body.toString());
    if (u.pathname.endsWith('/git/blobs')) return send(201, { sha: 'b' + writes.length });
    if (u.pathname.endsWith('/git/trees')) return send(201, { sha: 't' + writes.length });
    if (u.pathname.endsWith('/git/commits')) return send(201, { sha: 'c' + writes.length });
    if (/\/git\/refs\/heads\/main$/.test(u.pathname)) return send(200, { object: { sha: 'c' } });
    return send(403, { message: 'local' });
  }
  const tm = u.pathname.match(/\/git\/trees\/(.+)$/);
  if (tm) {   // REST trees ("main:<folder>"), as content.js load() lists the folders
    const dir = decodeURIComponent(tm[1]).replace(/^main:/, ''), d = join(ROOT, dir);
    if (!existsSync(d)) return send(404, { message: 'Not Found' });
    return send(200, { truncated: false, tree: readdirSync(d).map(name => { const f = join(d, name), st = statSync(f), isF = st.isFile(); return { path: name, type: isF ? 'blob' : 'tree', sha: isF ? sha(readFileSync(f)) : 'tree', size: isF ? st.size : undefined }; }) });
  }
  const bm = u.pathname.match(/\/git\/blobs\/([0-9a-f]{40})$/);
  if (bm) { for (const dir of ['data/news', 'data/trash/news']) for (const name of readdirSync(join(ROOT, dir))) { const b = readFileSync(join(ROOT, dir, name)); if (sha(b) === bm[1]) return send(200, { sha: bm[1], content: b.toString('base64'), encoding: 'base64' }); } return send(404, { message: 'Not Found' }); }
  if (/\/git\/ref\/heads\/main$/.test(u.pathname)) return send(200, { object: { sha: 'localhead' } });
  if (/\/git\/commits\//.test(u.pathname)) return send(200, { tree: { sha: 'localtree' } });
  const m = u.pathname.match(/\/contents\/(.+)$/);
  if (m) { const f = join(ROOT, decodeURIComponent(m[1])); return existsSync(f) && statSync(f).isFile() ? send(200, { sha: sha(readFileSync(f)), content: readFileSync(f).toString('base64'), encoding: 'base64' }) : send(404, { message: 'Not Found' }); }
  if (/\/actions\/workflows$/.test(u.pathname)) return send(200, { workflows: readdirSync(join(ROOT, '.github', 'workflows')).map((f, i) => ({ id: i + 1, name: f.replace('.yml', ''), path: '.github/workflows/' + f, state: f === 'live-status.yml' ? 'disabled_manually' : 'active', html_url: 'https://github.com/x' })) });
  if (/\/actions\/runs$/.test(u.pathname)) return send(200, { workflow_runs: [{ id: 9, name: 'Daabac bogga (publish)', path: '.github/workflows/publish.yml', status: 'completed', conclusion: 'success', created_at: new Date(Date.now() - 6e5).toISOString(), updated_at: new Date(Date.now() - 4e5).toISOString(), html_url: 'https://github.com/x', display_title: 'test', run_attempt: 1 },
    { id: 8, name: 'feeds', path: '.github/workflows/world-feeds.yml', status: 'completed', conclusion: 'failure', created_at: new Date(Date.now() - 9e5).toISOString(), updated_at: new Date(Date.now() - 8e5).toISOString(), html_url: 'https://github.com/x', display_title: 't', run_attempt: 2 }] });
  if (/\/commits$/.test(u.pathname)) return send(200, [{ html_url: 'https://github.com/x', commit: { message: 'Maamul: wax ka beddel', author: { name: 'Mahad', date: new Date().toISOString() } } }]);
  if (/actions\/workflows\/publish.yml\/runs/.test(u.pathname)) return send(200, { workflow_runs: [{ created_at: new Date().toISOString(), status: 'in_progress', run_started_at: new Date().toISOString() }] });
  return send(200, {});
}).listen(8790);
const vars = { GITHUB_WEB: GH, GITHUB_API: GH, GITHUB_CLIENT_ID: 'Iv1.l', GITHUB_CLIENT_SECRET: 's', SESSION_SECRET: 'local-'.repeat(8) };
const wr = (args, o = {}) => spawn(join(ADMIN, 'node_modules', '.bin', 'wrangler'), args, { cwd: ADMIN, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, ...o });
const PERSIST = join(OUT, 'state-' + Date.now());
await new Promise((ok, no) => wr(['d1', 'migrations', 'apply', 'wartabiye-admin', '--local', '--persist-to', PERSIST]).on('exit', c => c ? no(new Error('mig')) : ok()));
const dev = wr(['dev', '--port', '8787', '--ip', '127.0.0.1', '--persist-to', PERSIST, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])]);
let log = ''; dev.stdout.on('data', d => log += d); dev.stderr.on('data', d => log += d);
for (let i = 0; i < 60; i++) { try { if ((await fetch(W + '/health')).ok) break; } catch {} await sleep(1000); }
const browser = await chromium.launch();
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|wartabiyetv/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(W + '/'); await p.click('#signin'); await p.waitForURL(W + '/mfa');
  const secret = (await p.locator('.mono').textContent()).replace(/\s/g, '');
  await p.fill('#code', await totpAt(secret, Math.floor(Date.now() / 30000))); await p.waitForLoadState(); await sleep(800);
  if (await p.locator('button[type=submit]').count()) { await p.click('button[type=submit]').catch(() => {}); await p.waitForLoadState(); }
  await p.click('a.btn.primary'); await sleep(1500);
  // stand-in translator: "[<lang>] <text>" so the test can see which language each text went to
  await p.route('**/api/translate', async r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { enabled: true } });
    const b = JSON.parse(r.request().postData()); calls.push(b.from + '>' + b.lang);
    const f = s => s ? '[' + b.lang + '] ' + s : '';
    return r.fulfill({ json: { title: f(b.title), summary: f(b.summary), body: f(b.body), imageAlt: f(b.imageAlt), engine: 'llm', warn: '' } });
  });
  await p.goto(W + '/#articles'); await p.reload(); await p.waitForSelector('.arow', { timeout: 20000 }); await sleep(800);
  // 1) a new article typed in English: "Written in" follows the text
  await p.goto(W + '/#articles?new'); await p.waitForSelector('.editor'); await sleep(300);
  await p.locator('.ed-main input').first().fill('Mogadishu hosts the regional security meeting');
  await p.locator('.ed-main textarea').nth(1).fill('The meeting was held in Mogadishu on Tuesday and it was attended by the ministers of the region. They said that the talks will continue with the support of the partners.');
  await sleep(200);
  console.log('new article guessed:', await p.locator('.ed-main select').inputValue(), '|', await p.locator('.ed-main h3').innerText());
  await p.screenshot({ path: join(OUT, 'l1-new-english.png'), fullPage: true });
  // 2) an existing article with a photo, rewritten in English and updated
  await p.goto(W + '/#articles'); await p.waitForSelector('.arow'); await sleep(500);
  await p.locator('.arow .btn.primary').first().click(); await p.waitForSelector('.editor'); await sleep(500);
  console.log('existing article language:', await p.locator('.ed-main select').inputValue());
  await p.selectOption('.ed-main select', 'en');
  await p.locator('.ed-main input').first().fill('Mogadishu hosts the regional security meeting');
  await p.locator('.ed-main textarea').nth(0).fill('');
  await p.locator('.ed-main textarea').nth(1).fill('The meeting was held in Mogadishu on Tuesday.\n\nThe ministers said the talks will continue.');
  const tabs = await p.locator('.seg button:visible').allInnerTexts(); console.log('translation tabs:', tabs.join(', '));
  await p.screenshot({ path: join(OUT, 'l2-existing-english.png'), fullPage: true });
  const before = writes.length;
  await p.click('.ed-bar button:text-is("Update")'); await sleep(3000);
  console.log('translations asked:', calls.join(' '));
  const blob = writes.slice(before).find(w => /git\/blobs/.test(w) && /origLang/.test(Buffer.from(JSON.parse(w.split(' ').slice(2).join(' ')).content || '', 'base64').toString() + w));
  let n = null; for (const w of writes.slice(before)) { try { const j = JSON.parse(w.split(' ').slice(2).join(' ')); const t = j.encoding === 'base64' ? Buffer.from(j.content, 'base64').toString() : j.content; if (t && /"origLang"/.test(t)) n = JSON.parse(t); } catch {} }
  if (!n) console.log('writes:', writes.slice(before).map(w => w.slice(0, 200)).join('\n'));
  else console.log(JSON.stringify({ origLang: n.origLang, so: n.title, soStatus: n.soStatus, en: n.en, fr: n.fr && n.fr.title, id: n.id }, null, 1));
  // 3) a new English article published: nothing is saved as Somali until the Somali translation exists
  calls.length = 0; const b2 = writes.length;
  await p.goto(W + '/#articles?new'); await p.waitForSelector('.editor'); await sleep(300);
  await p.locator('.ed-main input').first().fill('Ministers agree on a new plan for the port');
  await p.locator('.ed-main textarea').nth(1).fill('The ministers met in Berbera on Monday and they agreed on the plan for the port. The plan will be presented to the parliament in January.');
  await p.click('button:text-is("Choose from library")'); await sleep(1500);
  await p.locator('.modal .mitem:not(.used)').first().click().catch(e => console.log('lib', e.message)); await sleep(500);
  await p.click('.ed-bar button:text-is("Publish")'); await sleep(3000);
  console.log('new: translations asked:', calls.join(' '));
  console.log('new: errors shown:', await p.locator('.ed-errs').innerText({ timeout: 2000 }).catch(() => '(editor closed: saved)'));
  let n2 = null; for (const w of writes.slice(b2)) { try { const j = JSON.parse(w.split(' ').slice(2).join(' ')); const t = j.encoding === 'base64' ? Buffer.from(j.content, 'base64').toString() : j.content; if (t && /"origLang"/.test(t)) n2 = JSON.parse(t); } catch {} }
  console.log('new saved:', n2 && JSON.stringify({ id: n2.id, origLang: n2.origLang, so: n2.title, soStatus: n2.soStatus, en: n2.en && n2.en.title, enStatus: n2.en && n2.en.status, de: n2.de && n2.de.title, hasSoEnglish: n2.title === n2.en.title }));
  // 4) the Somali translation fails: nothing is saved, the owner is told
  await p.unroute('**/api/translate');
  await p.route('**/api/translate', r => r.request().method() === 'GET' ? r.fulfill({ json: { enabled: true } }) : r.fulfill({ status: 502, json: { error: 'failed' } }));
  const b3 = writes.length;
  await p.goto(W + '/#articles'); await p.waitForSelector('.arow'); await sleep(500);
  await p.locator('.arow .btn.primary').nth(1).click(); await p.waitForSelector('.editor'); await sleep(500);
  await p.selectOption('.ed-main select', 'en');
  await p.locator('.ed-main input').first().fill('Ministers agree on a new plan for the airport');
  await p.locator('.ed-main textarea').nth(1).fill('The ministers met in Berbera on Monday and they agreed on the plan for the airport.');
  await p.click('.ed-bar button:text-is("Update")'); await sleep(3000);
  console.log('fail: writes', writes.length - b3, '| shown:', (await p.locator('.ed-errs').innerText()).replace(/\n/g, ' '));
  await p.screenshot({ path: join(OUT, 'l3-fail.png'), fullPage: true });
} catch (e) { console.error(e); }
finally { console.log('errors:', errs.join('\n')); await browser.close(); dev.kill('SIGINT'); process.exit(0); }
