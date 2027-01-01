// Browser test of the Jobs page (shaqooyin/): 11 languages (9 required), desktop + phone, RTL, job page, worker profile,
// forms (validation only, nothing is sent), no text overflow. Uses a fixed test list instead of data/jobs.json.
//   node tools/jobs_page_test.js [--shots <dir>]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru'];
const NINE = LANGS.slice(0, 9);

const tr = (base) => Object.fromEntries(NINE.map(l => [l, { title: `${base.title} [${l}]`, summary: `${base.summary} [${l}]` }]));
const FIX = {
  updatedAt: new Date(Date.now() - 20 * 60e3).toISOString(), jobs: [
    { id: 'wt-1', own: true, source: 'Wartabiye TV', org: 'Hormuud Test Company', country: 'Somalia', city: 'Mogadishu', type: 'full-time',
      postedAt: new Date(Date.now() - 3 * 36e5).toISOString(), closingAt: new Date(Date.now() + 3 * 864e5).toISOString(),
      applyEmail: 'jobs@example.com', lang: 'so', t: tr({ title: 'Sarkaal xisaabaad', summary: 'Shirkad ayaa u baahan sarkaal xisaabaad oo 3 sano khibrad leh.' }) },
    { id: 'rw-4123456', source: 'ReliefWeb', url: 'https://reliefweb.int/job/4123456/x', org: 'Save the Children', country: 'Somalia', city: 'Baidoa',
      type: 'Job', category: 'Program/Project Management', postedAt: new Date(Date.now() - 26 * 36e5).toISOString(), closingAt: new Date(Date.now() + 20 * 864e5).toISOString(),
      original: 'Background\n\nWe are looking for a Programme Officer.\n• Lead education work\n• Report monthly', lang: 'en',
      t: tr({ title: 'Programme Officer - Education', summary: 'Lead education work in 3 districts of Bay region.' }) },
    { id: 'jy-991', source: 'Jobicy', url: 'https://jobicy.com/jobs/991-support', org: 'Acme Very Long Company Name International Holdings Limited',
      remote: true, geo: 'Anywhere', type: 'full-time', category: 'Supporting', postedAt: new Date(Date.now() - 5 * 36e5).toISOString(), lang: 'en',
      t: tr({ title: 'Customer Support Specialist with an extremely long title that should wrap nicely on small screens', summary: 'Help customers by chat.' }) },
    { id: 'rw-77', source: 'ReliefWeb', url: 'https://reliefweb.int/job/77/x', org: 'UNHCR', country: 'Kenya', city: 'Nairobi', type: 'Consultancy',
      postedAt: new Date(Date.now() - 50 * 36e5).toISOString(), lang: 'en', t: tr({ title: 'Protection Consultant', summary: 'Six-month consultancy.' }) },
    { id: 'gov-1', source: 'Ministry of Health, Puntland State of Somalia', url: 'https://example.gov.so/jobs/1', org: 'Ministry of Health, Puntland State of Somalia',
      country: 'Somalia', city: 'Garowe', type: 'Government', postedAt: new Date(Date.now() - 80 * 36e5).toISOString(), lang: 'en',
      t: tr({ title: 'District Medical Officer', summary: 'Lead the district health office.' }) }],
  profiles: [
    { id: 'faadumo-cali', name: 'Faadumo Cali', city: 'Hargeysa', country: 'Somaliland', skills: ['Daryeel', 'Excel', 'Af-Ingiriisi'], languages: ['Soomaali', 'English'],
      experience: [{ role: 'Kalkaaliso', org: 'Isbitaalka Test', years: '2019–2024' }], education: ['Diploma Kalkaalinta'], availability: 'Hadda',
      yearsExperience: 5, lang: 'so', t: tr({ title: 'Kalkaaliso caafimaad', summary: 'Waxaan ka shaqeeyay isbitaal 5 sano.' }) }]
};

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

let fails = 0;
const check = (c, what) => { console.log((c ? 'ok   ' : 'FAIL ') + what); if (!c) fails++; };

(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const base = `http://127.0.0.1:${server.address().port}/shaqooyin/`;
  const browser = await chromium.launch();
  const errors = [];
  async function page(lang, view) {
    const ctx = await browser.newContext(view === 'phone' ? { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(l => { try { localStorage.setItem('wartabiye-lang', l); } catch (e) {} }, lang);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(lang + ' ' + view + ': ' + e.message));
    await p.route('**/data/jobs.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(FIX) }));
    await p.route('**/data/site.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ forms: { accessKey: 'test' } }) }));
    await p.route(/^https:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route('**/assets/stats.js', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    return { ctx, p };
  }
  const I = await (async () => { const w = {}; new Function('window', fs.readFileSync(path.join(root, 'shaqooyin/jobs-i18n.js'), 'utf8'))(w); return w.WT_JOBS_I18N; })();
  check(LANGS.every(l => I[l] && Object.keys(I.en).every(k => I[l][k])), 'every text exists in all 11 languages');

  for (const lang of LANGS) {
    for (const view of ['desktop', 'phone']) {
      const { ctx, p } = await page(lang, view);
      await p.goto(base); await p.waitForSelector('.card');
      const n = await p.locator('.list .card').count();
      const title = await p.locator('.card h3').first().textContent();
      const want = NINE.includes(lang) ? `[${lang}]` : '[en]';
      check(n === 4 && title.includes(want), `${lang} ${view}: 4 jobs (Somalia and East Africa; the job from outside is not shown), titles in ${want}`);
      check(await p.locator('a[href="#j-jy-991"]').count() === 0, `${lang} ${view}: no jobs from outside Somalia and East Africa`);
      check(await p.evaluate(() => document.documentElement.dir) === (lang === 'ar' ? 'rtl' : 'ltr'), `${lang} ${view}: direction`);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(over <= 1, `${lang} ${view}: nothing wider than the screen (${over}px)`);
      if (shots && (lang === 'so' || lang === 'ar' || lang === 'en')) await p.screenshot({ path: path.join(shots, `jobs-${lang}-${view}.png`), fullPage: false });
      if (lang === 'so' || lang === 'ar') {
        await p.selectOption('.filters .reg select', 'pl');
        check(await p.locator('.list .card').count() === 1, `${lang} ${view}: state filter Puntland → 1 job`);
        await p.selectOption('.filters .reg select', 'ea');
        check(await p.locator('.list .card').count() === 1, `${lang} ${view}: East Africa → 1 job`);
        await p.click('.quick .qchip:nth-child(1)');
        check(await p.locator('.list .card').count() === 4 && await p.inputValue('.filters .reg select') === '', `${lang} ${view}: the "All" button shows every job again`);
        await p.selectOption('.filters .kind select', 'gov');
        check(await p.locator('.list .card').count() === 1 && await p.locator('.list .badge.gov').count() === 1, `${lang} ${view}: government filter → the ministry job, with its badge`);
        await p.selectOption('.filters .kind select', '');
        await p.fill('.filters input', 'nairobi');
        check(await p.locator('.list .card').count() === 1, `${lang} ${view}: search "nairobi" → 1 job`);
        await p.fill('.filters input', '');
        await p.click('a[href="#j-rw-4123456"]');
        await p.waitForSelector('.detail h1');
        check((await p.locator('.btn.primary').getAttribute('href')) === 'https://reliefweb.int/job/4123456/x', `${lang} ${view}: job page, Apply goes to the advert`);
        check(await p.locator('details.orig').count() === 1, `${lang} ${view}: original advert text available`);
        if (shots) await p.screenshot({ path: path.join(shots, `job-${lang}-${view}.png`), fullPage: true });
        await p.goto(base + '#shaqaale'); await p.waitForSelector('.wcard');
        await p.click('.wcard'); await p.waitForSelector('.profile h1');
        check((await p.locator('.profile h1').textContent()) === 'Faadumo Cali' && await p.locator('.chips span').count() >= 3, `${lang} ${view}: profile with skills`);
        check(await p.locator('.sec').count() >= 4, `${lang} ${view}: profile sections (about, skills, experience, education, languages)`);
        if (shots) await p.screenshot({ path: path.join(shots, `profile-${lang}-${view}.png`), fullPage: true });
        await p.goto(base + '#samee-profile'); await p.waitForSelector('form');
        await p.click('form button[type=submit]');
        check(await p.locator('.err:not(:empty)').count() >= 5, `${lang} ${view}: profile form refuses empty required fields`);
        if (shots) await p.screenshot({ path: path.join(shots, `form-profile-${lang}-${view}.png`), fullPage: true });
        await p.goto(base + '#dhig-shaqo'); await p.waitForSelector('form');
        check(await p.locator('form input, form textarea').count() >= 10, `${lang} ${view}: post-a-job form`);
        const over2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(over2 <= 1, `${lang} ${view}: forms fit the screen`);
      }
      await ctx.close();
    }
  }
  // a form sends to the form service only after validation, with the person's text
  {
    const { ctx, p } = await page('so', 'desktop'); let sent = null;
    await p.route('https://api.web3forms.com/submit', r => { sent = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: '{"success":true}' }); });
    await p.goto(base + '#samee-profile'); await p.waitForSelector('form');
    const fill = async (n, v) => p.fill(`form [name=${n}]`, v);
    await fill('name', 'Test Qof'); await fill('phone', '+252610000000'); await fill('city', 'Muqdisho'); await fill('job', 'Darawal');
    await fill('about', 'Waxaan ahay darawal.'); await fill('skills', 'Wadid'); await p.check('form [name=consent]');
    await p.waitForTimeout(2600); await p.click('form button[type=submit]');
    await p.waitForSelector('.status.ok');
    check(sent && sent.form === 'profile' && sent.name === 'Test Qof' && sent.show_contact === 'no' && !('botcheck' in sent && sent.botcheck === 'on'), 'profile form: sent privately with the person\'s answers');
    await ctx.close();
  }
  check(!errors.length, 'no script errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); server.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall Jobs page tests passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
