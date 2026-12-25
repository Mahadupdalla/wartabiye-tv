// Local check of the Sports Desk screen (generated from live-local.mjs). Original: local check of the War toos ah card in the article editor (start a live page, add an update with a photo, end it). GitHub GraphQL is
// not reachable here, so the stand-in answers the content query from the local checkout; writes are kept in memory.
//   node test/live-local.mjs <out-dir>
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
const OUT = process.argv[2] || join(ADMIN, '.live-local'); mkdirSync(OUT, { recursive: true });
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
    writes.push(req.method + ' ' + u.pathname + ' ' + body.toString().slice(0, 40000));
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
const FIX = process.env.DESK_FIX || '/tmp/deskfix';
async function routes(ctx) {
  await ctx.route('https://raw.githubusercontent.com/**', async route => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/sports-desk\/(queue|status|requests)\.json$/);
    if (m) return route.fulfill({ status: 200, contentType: 'application/json', body: readFileSync(join(FIX, m[1] + '.json')) });
    const mm = u.pathname.match(/\/main\/(img\/.+)$/);
    if (mm && existsSync(join(ROOT, mm[1]))) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: readFileSync(join(ROOT, mm[1])) });
    return route.fulfill({ status: 404, body: '' });
  });
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await routes(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|wartabiyetv/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(W + '/'); await p.click('#signin'); await p.waitForURL(W + '/mfa');
  const secret = (await p.locator('.mono').textContent()).replace(/\s/g, '');
  await p.fill('#code', await totpAt(secret, Math.floor(Date.now() / 30000))); await p.waitForLoadState(); await sleep(800);
  if (await p.locator('button[type=submit]').count()) { await p.click('button[type=submit]').catch(() => {}); await p.waitForLoadState(); }
  await p.click('a.btn.primary'); await sleep(1500);
  await p.goto(W + '/#sportsdesk'); await p.waitForSelector('.kpis', { timeout: 30000 }); await sleep(800);
  await p.screenshot({ path: join(OUT, 'd1-pending.png'), fullPage: true });
  const rowsN = await p.locator('.arow').count(); console.log('pending rows:', rowsN);
  let n0 = writes.length;
  await p.locator('.arow').first().locator('button:text-is("Write Somali draft")').click(); await sleep(2500);
  const w1 = writes.slice(n0); console.log('write-draft writes:', w1.length, (w1.find(x => /git\/blobs/.test(x)) || '').slice(0, 260));
  for (const [tab, file] of [['Drafts to approve', 'd2-review'], ['Sources', 'd3-sources'], ['Categories', 'd4-categories'], ['Settings', 'd5-settings'], ['Duplicates', 'd6-duplicates'], ['Being written', 'd7-drafting']]) {
    await p.locator('.seg button', { hasText: tab }).first().click(); await sleep(800);
    if (tab === 'Drafts to approve') await p.waitForSelector('button:text-is("Approve & publish")', { timeout: 60000 });
    await p.screenshot({ path: join(OUT, file + '.png'), fullPage: true });
  }
  await p.locator('.seg button', { hasText: 'Drafts to approve' }).first().click(); await p.waitForSelector('button:text-is("Approve & publish")', { timeout: 60000 });
  console.log('draft cards:', await p.locator('button:text-is("Approve & publish")').count(), 'checks:', await p.locator('.deskchecks li').count());
  n0 = writes.length;
  await p.locator('button:text-is("Approve & publish")').first().click(); await sleep(4000);
  const w2 = writes.slice(n0); const blob = w2.find(x => /git\/blobs/.test(x)) || '';
  console.log('approve writes:', w2.length, 'published:true in blob:', blob.includes('published\\": true'), 'heldBy gone:', !blob.includes('sports-review'), 'approvedAt:', blob.includes('approvedAt'));
  await p.locator('.seg button', { hasText: 'Settings' }).first().click(); await sleep(500);
  n0 = writes.length;
  await p.locator('label.chk', { hasText: 'Publish automatically' }).locator('input').check();
  await p.locator('button:text-is("Save settings")').click(); await sleep(2500);
  console.log('settings writes:', writes.slice(n0).length, (writes.slice(n0).find(x => /git\/blobs/.test(x)) || '').slice(0, 160));
  await p.goto(W + '/#sports'); await sleep(2500); console.log('desk button on Sports News:', await p.locator('a[href="#sportsdesk"]').count());
  const m = await browser.newContext({ ...devices['iPhone 13'] }); await routes(m); await m.addCookies(await ctx.cookies());
  const mp = await m.newPage(); mp.on('pageerror', e => errs.push('mobile pageerror ' + e.message));
  await mp.goto(W + '/#sportsdesk'); await mp.waitForSelector('.kpis', { timeout: 30000 }); await sleep(900);
  await mp.screenshot({ path: join(OUT, 'm1-pending.png'), fullPage: true });
  console.log('mobile overflow:', await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  await mp.locator('.seg button', { hasText: 'Drafts to approve' }).first().click(); await mp.waitForSelector('button:text-is("Approve & publish")', { timeout: 60000 }); await sleep(500);
  await mp.screenshot({ path: join(OUT, 'm2-review.png'), fullPage: true });
  console.log('mobile overflow (review):', await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth));
} catch (e) { console.error(e); errs.push(String(e)); }
finally { console.log('errors:', errs.join('\n')); await browser.close(); dev.kill('SIGINT'); process.exit(errs.length ? 1 : 0); }
