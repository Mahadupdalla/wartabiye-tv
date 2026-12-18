// Browser test of the language switcher (Somali, English, Arabic, French, Dutch, Italian, German, Turkish) on desktop and mobile.
// Usage: node tools/lang_test.js <site url> [screenshot dir]. Exit code 1 on any problem.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const base = process.argv[2], outDir = process.argv[3] || '.';
  const news = JSON.parse(fs.readFileSync('data/news.json', 'utf8')).news;
  const b = await chromium.launch(); const problems = [];
  const fail = m => { problems.push(m); console.log('PROBLEM:', m) };
  const LANGS = { so: 'ltr', en: 'ltr', ar: 'rtl', fr: 'ltr', nl: 'ltr', it: 'ltr', de: 'ltr', tr: 'ltr', es: 'ltr' };
  for (const [w, h, name] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    // first visit (no saved choice): English, the site's default since 18 Dec 2026
    const first = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, btn: document.getElementById('langName').textContent }));
    console.log(name, 'first visit', JSON.stringify(first));
    if (first.lang !== 'en' || first.dir !== 'ltr') fail(name + ': first visit is not English');
    let soCards = Infinity;   // counted when Somali is picked (the first language in the loop below)
    for (const lang of Object.keys(LANGS)) {
      // the switcher must be visible in the header (logo band), inside the screen
      const box = await p.locator('#langBtn').boundingBox();
      if (!box || box.x < 0 || box.x + box.width > w + 1 || box.y > 160) fail(`${name}: switcher not visible in the header (${JSON.stringify(box)})`);
      await p.click('#langBtn'); await p.waitForTimeout(150);
      const mbox = await p.locator('#langMenu').boundingBox();
      if (!mbox || mbox.x < 0 || mbox.x + mbox.width > w + 1) fail(`${name}: language menu outside the screen (${JSON.stringify(mbox)})`);
      await p.click(`#langMenu [data-lang="${lang}"]`); await p.waitForTimeout(300);
      const r = await p.evaluate(() => {
        const cards = new Set([...document.querySelectorAll('#homeView a[href^="war/"]')].map(a => a.getAttribute('href'))).size;
        return { lang: document.documentElement.lang, dir: document.documentElement.dir, nav: [...document.querySelectorAll('#links a')].map(a => a.textContent).join(' | '),
          lead: (document.querySelector('.tile.big h2') || {}).textContent, cards, gap: (document.querySelector('.trgap') || {}).textContent || '', overflow: document.documentElement.scrollWidth > innerWidth,
          latest: document.getElementById('listTitle').textContent, footer: document.querySelector('.fbot').innerText.replace(/\s+/g, ' ') };
      });
      console.log(name, lang, JSON.stringify(r));
      if (r.lang !== lang || r.dir !== LANGS[lang]) fail(`${name} ${lang}: html lang/dir is ${r.lang}/${r.dir}`);
      // an article not yet translated into this language is left out of its lists on purpose; the page must then say so
      // ("N articles are not translated yet", with a button to read them in Somali)
      if (lang === 'so') soCards = r.cards;
      if (r.cards > soCards || (r.cards < soCards && !r.gap)) fail(`${name} ${lang}: ${r.cards} articles shown, Somali shows ${soCards}${r.gap ? '' : ', and no "not translated yet" notice'}`);
      if (r.overflow) fail(`${name} ${lang}: page scrolls sideways`);
      const leadItem = news.find(n => n.title === r.lead || (n[lang] && n[lang].title === r.lead));
      if (!leadItem) fail(`${name} ${lang}: lead headline not found in news.json`);
      else if (lang !== 'so' && leadItem[lang] && leadItem[lang].title !== r.lead) fail(`${name} ${lang}: lead headline is not translated`);
      await p.screenshot({ path: `${outDir}/lang-${name}-${lang}.png` });
      // remembered after a reload
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
      const kept = await p.evaluate(() => document.documentElement.lang);
      if (kept !== lang) fail(`${name} ${lang}: language not remembered after reload (${kept})`);
    }
    // every article opens in every language with the right headline
    if (name === 'desktop') for (const lang of Object.keys(LANGS)) {
      await p.evaluate(l => { localStorage.setItem('wartabiye-lang', l) }, lang); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400);
      let bad = 0;
      for (const it of news) {
        await p.evaluate(id => location.hash = 'war-' + encodeURIComponent(id), it.id); await p.waitForTimeout(120);
        const s = await p.evaluate(() => { const a = document.getElementById('story'); const un = a.querySelector('.trnone');
          return { h1: (a.querySelector('h1') || {}).textContent, none: !!un, soBtn: !!(un && un.querySelector('button[lang="so"]')) } });
        if (lang !== 'so' && !it[lang]) {
          // no translation: the page says so plainly and offers Somali (no mixed-language text is shown)
          if (!s.none) { bad++; fail(`${lang} article ${it.id}: untranslated article does not show the "translation unavailable" notice`) }
          else if (!s.soBtn) fail(`${lang} article ${it.id}: "translation unavailable" notice has no Somali button`);
          continue;
        }
        const want = lang !== 'so' ? it[lang].title : it.title;
        if (s.h1 !== want) { bad++; fail(`${lang} article ${it.id}: headline "${s.h1}"`) }
      }
      console.log('articles in', lang, bad ? bad + ' wrong' : 'all ' + news.length + ' OK');
      if (lang === 'ar') { await p.evaluate(id => location.hash = 'war-' + encodeURIComponent(id), news[0].id); await p.waitForTimeout(300); await p.screenshot({ path: `${outDir}/lang-story-ar.png`, fullPage: true }) }
    }
    // search works in the chosen language
    if (name === 'desktop') {
      const it = news.find(n => n.en); if (it) {
        await p.evaluate(() => { localStorage.setItem('wartabiye-lang', 'en'); location.hash = 'hoyga' }); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400);
        await p.click('#searchBtn'); await p.fill('#q', it.en.title.split(' ').slice(0, 3).join(' ')); await p.waitForTimeout(300);
        const found = await p.evaluate(t => [...document.querySelectorAll('#list h3')].some(h => h.textContent === t), it.en.title);
        console.log('search in English finds', JSON.stringify(it.en.title), found); if (!found) fail('search in English');
      }
    }
    if (errs.length) fail(name + ' page errors: ' + errs.join('; '));
    await ctx.close();
  }
  await b.close();
  console.log(problems.length ? 'PROBLEMS: ' + problems.length : 'LANGUAGES OK');
  process.exit(problems.length ? 1 : 0);
})();
