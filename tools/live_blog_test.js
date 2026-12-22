// Browser test of the War toos ah live page (tools/live_blog.py, assets/app.js liveBlock / liveWatch).
// Usage: node tools/live_blog_test.js <site url> <live article id> [screenshot dir]
// Checks, on desktop and phone, in Somali, English and Arabic: the red TOOS label on the article and on the homepage,
// the live page first on the homepage, the updates newest first with their time, no Somali update on a translated page,
// LiveBlogPosting markup in the article HTML, and that a new update appears on the open page by itself (polling the
// article's data/story/<id>.json, here every 3 seconds). Exit code 1 on any problem.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [base, id, outDir] = [process.argv[2].replace(/\/?$/, '/'), process.argv[3], process.argv[4]];
  const storyFile = 'data/story/' + id + '.json';
  const original = fs.readFileSync(storyFile, 'utf8');
  const story = JSON.parse(original);
  const problems = [], fail = m => { problems.push(m); console.log('PROBLEM:', m); };
  const b = await chromium.launch();
  try {
    const html = fs.readFileSync('war/' + id + '.html', 'utf8');
    if (!/"@type": ?"LiveBlogPosting"/.test(html) || !/liveBlogUpdate/.test(html)) fail('article HTML has no LiveBlogPosting markup');
    if (!/class="liveblog/.test(html)) fail('article HTML has no live block for readers without JavaScript');
    for (const [w, h, name] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
      for (const lang of ['so', 'en', 'ar']) {
        const ctx = await b.newContext({ viewport: { width: w, height: h } });
        await ctx.addInitScript(l => { localStorage.setItem('wartabiye-lang', l); window.WT_LIVE_POLL = 3000; }, lang);
        const p = await ctx.newPage(); const errs = [];
        p.on('pageerror', e => errs.push(e.message));
        await p.goto(base + 'war/' + id + '.html', { waitUntil: 'networkidle' });
        await p.waitForSelector('#story .liveblog li.lbu', { timeout: 20000 }).catch(() => fail(`${name}/${lang}: no live updates on the article`));
        const want = (story.live.updates || []).filter(u => lang === 'so' ? u.text : u[lang] && u[lang].text).map(u => u.id);
        const r = await p.evaluate(() => ({
          ids: [...document.querySelectorAll('#story .liveblog li.lbu')].map(li => li.id),
          tag: !!document.querySelector('#story .liveblog .lvtag'), top: (document.querySelector('#story > .cat') || {}).textContent || '',
          times: [...document.querySelectorAll('#story .liveblog li.lbu time b')].map(t => t.textContent),
          overflow: document.documentElement.scrollWidth > innerWidth + 1, dir: document.documentElement.dir }));
        console.log(name, lang, JSON.stringify(r));
        if (JSON.stringify(r.ids) !== JSON.stringify(want)) fail(`${name}/${lang}: updates ${r.ids} instead of ${want}`);
        if (!r.tag || !r.top) fail(`${name}/${lang}: no TOOS label`);
        if (r.times.some(t => !/^\d\d:\d\d$/.test(t))) fail(`${name}/${lang}: update without a time`);
        if (r.overflow) fail(`${name}/${lang}: page wider than the screen`);
        if (lang === 'ar' && r.dir !== 'rtl') fail('ar: not right-to-left');
        if (outDir) { const el = await p.$('#story .liveblog'); if (el) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: `${outDir}/live-${name}-${lang}.png` }); } }
        // a new update arrives while the page is open
        if (lang !== 'ar') {
          const s2 = JSON.parse(original);
          const at = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 19) + '+03:00';
          s2.live.updates.unshift({ id: 'u-test', at, text: 'War cusub oo tijaabo ah.', en: { text: 'A new test update.', status: 'auto' } });
          s2.live.lastAt = at;
          fs.writeFileSync(storyFile, JSON.stringify(s2));
          const got = await p.waitForSelector('#story .liveblog li#u-test.new', { timeout: 15000 }).then(() => true, () => false);
          if (!got) fail(`${name}/${lang}: the new update did not appear by itself`);
          const first = await p.evaluate(() => (document.querySelector('#story .liveblog li.lbu') || {}).id);
          if (first !== 'u-test') fail(`${name}/${lang}: the new update is not first (${first})`);
          if (outDir && name === 'mobile') await (await p.$('#story .liveblog')).screenshot({ path: `${outDir}/live-${name}-${lang}-new.png` });
          fs.writeFileSync(storyFile, original);
        }
        if (errs.length) fail(`${name}/${lang}: script errors ${errs}`);
        // homepage: the live page is the top story and carries the TOOS label
        await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
        const hm = await p.evaluate(i => { const a = document.querySelector('#homeView a[href="war/' + i + '.html"]'); const all = [...document.querySelectorAll('#homeView a[href^="war/"]')].map(x => x.getAttribute('href'));
          const c = a && (a.closest('article, .card, a') || a); return { first: all[0], tag: !!(c && (c.querySelector('.lvtag') || (a.parentElement && a.parentElement.querySelector('.lvtag')))), any: !!document.querySelector('#homeView .lvtag') }; }, id);
        console.log(name, lang, 'home', JSON.stringify(hm));
        if (hm.first !== 'war/' + id + '.html') fail(`${name}/${lang}: live page is not first on the homepage (${hm.first})`);
        if (!hm.any) fail(`${name}/${lang}: no TOOS label on the homepage`);
        if (outDir && lang === 'so') await p.screenshot({ path: `${outDir}/home-${name}.png` });
        await ctx.close();
      }
    }
  } finally { fs.writeFileSync(storyFile, original); await b.close(); }
  console.log(problems.length ? problems.length + ' problem(s)' : 'live_blog_test: all checks passed');
  process.exit(problems.length ? 1 : 0);
})();
