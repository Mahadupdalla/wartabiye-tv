// Local look at /admin/ -> Find News Image (engine answers from test/imagesearch-fixtures.mjs). FIND_FIXTURE=<json> node test/imagesearch-local.mjs <out>
// The website files and the image providers are answered from the local checkout / fixed answers.
// (based on content-local.mjs) GitHub GraphQL is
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
const writes = [];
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
    writes.push(req.method + ' ' + u.pathname + ' ' + body.toString().slice(0, 200000));
    if (u.pathname.endsWith('/git/blobs')) return send(201, { sha: 'b' + writes.length });
    if (u.pathname.endsWith('/git/trees')) return send(201, { sha: 't' + writes.length });
    if (u.pathname.endsWith('/git/commits')) return send(201, { sha: 'c' + writes.length });
    if (/\/git\/refs\/heads\/main$/.test(u.pathname)) return send(200, { object: { sha: 'c' } });
    return send(403, { message: 'local' });
  }
  if (/\/git\/ref\/heads\/main$/.test(u.pathname)) return send(200, { object: { sha: 'localhead' } });
  if (/\/git\/commits\//.test(u.pathname)) return send(200, { tree: { sha: 'localtree' } });
  const m = u.pathname.match(/\/contents\/(.+)$/);
  if (m) { const f = join(ROOT, decodeURIComponent(m[1])); return existsSync(f) ? send(200, { sha: sha(readFileSync(f)) }) : send(404, { message: 'Not Found' }); }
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
const SITE = 'https://www.wartabiyetv.com/';
async function routes(ctx) {
  await ctx.route(SITE + '**', r => { const u = new URL(r.request().url()); const f = join(ROOT, decodeURIComponent(u.pathname)); return existsSync(f) && statSync(f).isFile() ? r.fulfill({ body: readFileSync(f), contentType: /json$/.test(f) ? 'application/json' : /jpe?g$/.test(f) ? 'image/jpeg' : /webp$/.test(f) ? 'image/webp' : /png$/.test(f) ? 'image/png' : 'text/plain' }) : r.fulfill({ status: 404, body: 'nf' }); });
  const pic = readFileSync(join(ROOT, 'img', 'category', 'soomaaliya.jpg'));
  const FX = JSON.parse(readFileSync(process.env.FIND_FIXTURE, 'utf8'));
  const swap = c => ({ ...c, thumb: SITE + 'img/category/w480/' + ['soomaaliya', 'amniga', 'adduunka', 'siyaasadda', 'bulshada'][c.title.length % 5] + '.webp', directUrl: SITE + 'img/category/soomaaliya.jpg' });
  let n = 0;
  await ctx.route('**/api/images/find', r => { n++; const j = JSON.parse(r.request().postData() || '{}').mode === 'person' ? FX.b : FX.a; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...j, candidates: j.candidates.map(swap) }) }); });
  await ctx.route('**/api/images/providers', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ providers: FX.p }) }));
  await ctx.route('**/api/images/fetch?**', r => r.fulfill({ contentType: 'image/jpeg', body: pic }));
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await routes(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  let answer = 'Madaxweyne Xasan Sheekh oo Muqdisho jooga, sawir hore';
  p.on('dialog', d => d.type() === 'prompt' ? d.accept(answer) : d.accept());
  await p.goto(W + '/'); await p.click('#signin'); await p.waitForURL(W + '/mfa');
  const secret = (await p.locator('.mono').textContent()).replace(/\s/g, '');
  await p.fill('#code', await totpAt(secret, Math.floor(Date.now() / 30000))); await p.waitForLoadState(); await sleep(800);
  if (await p.locator('button[type=submit]').count()) { await p.click('button[type=submit]').catch(() => {}); await p.waitForLoadState(); }
  await p.click('a.btn.primary'); await sleep(1500);
  await p.goto(W + '/#images'); await p.waitForSelector('.ir', { timeout: 30000 }); await sleep(1500);
  await p.screenshot({ path: join(OUT, 'f0-sources.png') });
  await p.click('summary:has-text("Directory of")'); await sleep(400); await p.screenshot({ path: join(OUT, 'f0b-directory.png') });
  await p.locator('.ir .btn.primary').first().click(); await p.waitForSelector('.modal .idet');
  await p.click('.modal button:text-is("Search for another")'); await p.waitForSelector('.modal .fni-card'); await sleep(1200);
  await p.screenshot({ path: join(OUT, 'f1-find.png'), fullPage: false });
  await p.locator('.modal-card').last().screenshot({ path: join(OUT, 'f1-find-full.png') });
  await p.locator('.fni-card').first().scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('.modal-card:last-of-type') && document.querySelectorAll('.fni-card')[0].scrollIntoView({ block: 'start' })); await sleep(400); await p.screenshot({ path: join(OUT, 'f1b-cards.png') });
  console.log('cards:', (await p.locator('.fni-card').allInnerTexts()).map(t => t.replace(/\n/g, ' ').slice(0, 220)).join(' || '));
  await p.click('.modal summary:has-text("refused")'); await sleep(300); await p.locator('.fni-rej').screenshot({ path: join(OUT, 'f2-rejected.png') });
  await p.locator('.fni-card button:text-is("Preview")').first().click(); await sleep(800); await p.screenshot({ path: join(OUT, 'f3-preview.png') });
  await p.locator('.modal button:text-is("Close")').last().click();
  await p.click('.modal .seg button:text-is("Search by person")'); await p.waitForSelector('.banner.bad'); await sleep(600);
  await p.screenshot({ path: join(OUT, 'f4-no-verified.png') });
  await p.click('.modal .seg button:text-is("Search by headline")'); await p.waitForSelector('.modal .fni-card'); await sleep(600);
  // reject: the card goes away
  const n0 = await p.locator('.fni-card').count();
  await p.locator('.fni-card button:text-is("Reject")').last().click(); await sleep(300);
  console.log('REJECT', n0, '->', await p.locator('.fni-card').count());
  const before = writes.length;
  await p.locator('.fni-card button:text-is("Select")').first().click(); await sleep(3000);
  const sw = writes.slice(before);
  const tree = sw.find(w => /git\/trees/.test(w)) || '';
  console.log('SELECT commits:', sw.filter(w => /git\/commits/.test(w)).length, '| new photo in tree:', /img\/news\/[^"]+-[0-9a-f]{8}\.jpg/.test(tree), '| old photo removed (sha null):', /"sha":null/.test(tree));
  const blob = sw.find(w => /git\/blobs/.test(w) && /content/.test(w)) || '';
  console.log('SELECT published flag:', (blob.match(/\\"published\\": (true|false)/) || [])[1], 'imagePending:', /imagePending/.test(blob), 'kind:', (blob.match(/\\"imageKind\\": \\"(\w+)/) || [])[1]);
  // replacement: an article that already has a photo
  await p.goto(W + '/#images'); await p.waitForSelector('.ir'); await p.click('.seg button:has-text("Verified (")'); await sleep(500);
  await p.locator('.ir .btn.primary').first().click(); await p.waitForSelector('.modal .idet');
  await p.click('.modal button:text-is("Search for another")'); await p.waitForSelector('.modal .fni-card'); await sleep(500);
  const b2 = writes.length; await p.locator('.fni-card button:text-is("Select")').first().click(); await sleep(3500);
  const t2 = writes.slice(b2).find(w => /git\/trees/.test(w)) || '';
  console.log('REPLACE commits:', writes.slice(b2).filter(w => /git\/commits/.test(w)).length, '| old photo removed:', /"sha":null/.test(t2), '| published kept:', (writes.slice(b2).find(w => /blobs/.test(w) && /published/.test(w)) || '').match(/\\"published\\": (true|false)/)?.[1] ?? 'not set (published)');
  // upload your own photo from the same window
  await p.goto(W + '/#images'); await p.waitForSelector('.ir'); await p.locator('.ir .btn.primary').nth(1).click(); await p.waitForSelector('.modal .idet');
  await p.click('.modal button:text-is("Search for another")'); await p.waitForSelector('.modal .fni-card, .modal .banner.bad'); await sleep(500);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.modal button:text-is("Upload your own photo")')]);
  await fc.setFiles(join(ROOT, 'img', 'category', 'soomaaliya.jpg')); await p.waitForSelector('.crop-cv'); await sleep(500);
  await p.locator('.modal input[type=checkbox]').last().check(); const b3 = writes.length;
  await p.click('.modal button:text-is("Use this photo")'); await sleep(3500);
  const ub = writes.slice(b3).find(w => /blobs/.test(w) && /imageAlt/.test(w)) || '';
  console.log('UPLOAD alt saved:', /imageAlt\\": \\"[^\\]/.test(ub), '| status:', (ub.match(/EDITOR_UPLOAD/) || ['?'])[0]);
  console.log('UPLOAD commits:', writes.slice(b3).filter(w => /git\/commits/.test(w)).length, writes.slice(b3).filter(w => /git\/commits/.test(w)).map(w => w.slice(0, 160)).join(' '));
  const m = await browser.newContext({ ...devices['iPhone 13'] }); await routes(m); await m.addCookies(await ctx.cookies());
  const mp = await m.newPage(); await mp.goto(W + '/#images'); await mp.waitForSelector('.ir'); await sleep(600);
  await mp.locator('.ir .btn.primary').first().click(); await mp.waitForSelector('.modal .idet');
  await mp.click('.modal button:text-is("Search for another")'); await mp.waitForSelector('.modal .fni-card'); await sleep(1000);
  await mp.screenshot({ path: join(OUT, 'f5-mobile.png') });
  console.log('mobile overflow:', await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth));
} catch (e) { console.error(e); }
finally { console.log('errors:', errs.join('\n')); await browser.close(); dev.kill('SIGINT'); process.exit(0); }
