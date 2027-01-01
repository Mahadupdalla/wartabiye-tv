/*! © 2026 Wartabiye TV. All Rights Reserved. */
/* Shaqooyinka (Jobs page). Reads ../data/jobs.json (tools/jobs_feed.py, every hour): jobs from Somalia and the whole world,
   the jobs Wartabiye TV posts itself and the worker profiles, each in 9 languages. Pages (hash):
     #               the jobs, with search, location and field filters
     #j-<id>         one job
     #shaqaale       the workers (profiles)        #p-<id>  one profile
     #dhig-shaqo     form: an employer sends a job #samee-profile  form: a job seeker sends a profile
   Forms go privately to Wartabiye TV through the site's form service (data/site.json "forms"), like the contact page;
   nothing a visitor types is published without the owner's check. All text is set with textContent (no HTML from data). */
(function () {
  'use strict';
  var I = window.WT_JOBS_I18N || {}, H = document.documentElement;
  var LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru'];
  var L = LANGS.indexOf(H.lang) >= 0 ? H.lang : 'so';
  var DATA = null, SITE = null, shown = 30;
  var F = { q: '', reg: '', kind: '', sort: 'new' };
  var V = document.getElementById('view');

  (function () {
    var b = document.getElementById('mBtn'), m = document.getElementById('siteMenu');
    if (!b || !m) return;
    function shut() { m.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); document.body.classList.remove('mopen'); }
    b.addEventListener('click', function () { var o = !m.classList.contains('open'); document.getElementById('mLinks').style.top = o ? Math.round(m.getBoundingClientRect().bottom) + 'px' : ''; m.classList.toggle('open', o); b.setAttribute('aria-expanded', o ? 'true' : 'false'); document.body.classList.toggle('mopen', o); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
    m.querySelectorAll('.mlinks a').forEach(function (a) { a.addEventListener('click', shut); });
  })();
  function T(k, v) {
    var s = (I[L] && I[L][k] != null) ? I[L][k] : (I.en[k] != null ? I.en[k] : k);
    if (v) Object.keys(v).forEach(function (n) { s = s.split('{' + n + '}').join(v[n]); });
    return s;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function safe(u) { u = String(u || ''); return /^https:\/\/[^\s"<>]+$/.test(u) ? u : ''; }
  function img(u) { u = String(u || ''); return safe(u) || (/^\/?img\/[\w\-./]+$/.test(u) && u.indexOf('..') < 0 ? '../' + u.replace(/^\//, '') : ''); }  // photos saved in /admin/ (img/jobs/)
  function txt(o) {   // the item's text in the page language (zh / ru: English; the 9 languages are always there)
    var t = o && o.t || {};
    return t[L] || ((L === 'zh' || L === 'ru') && t.en) || t[o.lang] || t.en || t.so || {};
  }
  var SO_MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar'];  // as on the news site
  var SO_DAYS = ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti'];
  function date(s) {
    var d = new Date(s); if (!s || isNaN(d)) return '';
    // weekday, day and month, no year (Mahad, 29 Dec 2026: easier to read)
    if (L === 'so') return SO_DAYS[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + SO_MONTHS[d.getUTCMonth()];
    try { return new Intl.DateTimeFormat(L, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }
  function ago(s) {
    var d = new Date(s); if (!s || isNaN(d)) return '';
    var h = Math.floor((Date.now() - d) / 36e5);
    if (h < 1) return T('ago_now'); if (h < 24) return T('ago_h', { n: h });
    return T('ago_d', { n: Math.floor(h / 24) });
  }
  function initials(s) { return String(s || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase() || '?'; }

  // ---------- buckets: location and field (the sources' own words are English; these are shown translated)
  // Mahad, 1 Jan 2027: 98% Somalia (ministries, immigration, the regional states), 2% East Africa, nothing from outside
  var EA = /kenya|ethiopia|djibouti|eritrea|uganda|tanzania|rwanda|burundi|south sudan|nairobi|addis ababa|jijiga|dadaab|garissa|kampala/i;
  var SO = /somali|soomaali|mogadishu|muqdisho|banadir|banaadir|hargeisa|hargeysa|garowe|kismayo|kismaayo|baidoa|baydhabo|bosaso|boosaaso|galkayo|gaalkacyo|beledweyne|beled weyne|dhusamareb|dhuusamareeb|jowhar|jawhar|puntland|jubb?aland|galmudug|hirshabee?lle|south ?west state|burao|borama|berbera|dhobley|doolow|dollow|luuq|bardhere|garbahaarey|afgooye|balcad|adado|cadaado|abudwak|qardho|xudur|hudur|baraawe|marka|merca/i;
  function where(j) {
    var s = [j.country, j.city, j.geo].join(' ');
    if (SO.test(s)) return 'so';
    if (EA.test(s)) return 'ea';
    return '';
  }
  var STATES = [   // the federal member states and Banadir, from the advert's place (and its organisation's name)
    ['pl', /puntland|garowe|garoowe|bosaso|boosaaso|qardho|galkayo|gaalkacyo|\beyl\b|nugaal/i],
    ['jl', /jubb?aland|kismayo|kismaayo|dhobley|dhoobley|afmadow|doolow|dollow|luuq|bardhere|baardheere|garbahaarey|beled hawo|\bgedo\b|lower juba|elwak/i],
    ['sw', /south ?west|koonfur galbeed|baidoa|baydhabo|burhakaba|xudur|hudur|wajid|barawe|baraawe|marka|merca|afgooye|qoryooley|wanlaweyn|bakool/i],
    ['gm', /galmudug|dhusamareb|dhuusamareeb|adado|cadaado|abudwak|cabudwaaq|guriceel|galgaduud|hobyo|haradhere/i],
    ['hs', /hirshabee?lle|jowhar|jawhar|beledweyne|beled weyne|balcad|bulo ?burde|hiiraan|mahaday/i],
    ['bnd', /banadir|banaadir|benadir|mogadishu|muqdisho/i]];
  function state(j) {
    if (where(j) === 'ea') return 'ea';
    var s = [j.city, j.country, j.org].join(' ');
    for (var i = 0; i < STATES.length; i++) if (STATES[i][1].test(s)) return STATES[i][0];
    return '';
  }
  function enTitle(j) { return (j.t && j.t.en && j.t.en.title) || txt(j).title || ''; }
  function isImm(j) { return /immigration|socdaal|citizenship/i.test([j.org, j.source, enTitle(j)].join(' ')); }
  function isGov(j) { return isImm(j) || /ministry|ministries|wasaarad|\bgovernment\b|state of somalia|\bstate government\b|civil service|\.gov\.so|national bureau|central bank of somalia|\bdowladda\b/i.test([j.org, j.source, j.type].join(' ')); }
  function isTender(j) { return /tender|\btors?\b|terms of reference|\beoi\b|expression of interest|request for (quotation|proposal)s?|\brf[qp]\b|invitation to bid|pre-bid|call for proposal/i.test(enTitle(j)); }
  var CATS = [
    ['health', /health|medical|nurs|doctor|clinic|pharma|nutrition|midwi|epidemi|wash\b|hygiene/i],
    ['edu', /educat|teach|school|tutor|lectur|training|curricul|learning/i],
    ['tech', /software|developer|engineer.*(software|data|devops|cloud)|\bit\b|ict|data|devops|cloud|frontend|backend|full.?stack|cyber|programm(er|ing)|tech/i],
    ['fin', /financ|account|audit|budget|payroll|treasur|grant|bookkeep|tax\b|economist/i],
    ['admin', /admin|office|assistant|secretar|human resources|\bhr\b|recruit|reception|clerk|operations/i],
    ['eng', /civil|construct|engineer|architect|electric|mechanic|water|shelter|infrastructure|surveyor/i],
    ['sales', /sales|marketing|business develop|growth|seo|brand|account executive|commercial/i],
    ['support', /support|customer|call cent|helpdesk|success/i],
    ['prog', /program|project|protection|humanitarian|monitoring|evaluation|m&e|meal|coordinat|livelihood|relief|cash|gender|advocacy|policy|research/i],
    ['log', /logistic|supply|procure|transport|driver|warehouse|fleet|shipping/i],
    ['design', /design|media|communicat|video|photo|journalis|writer|content|graphic|ux|ui\b/i]];
  function cat(j) {
    var s = [j.category, txt({ t: j.t, lang: 'en' }).title, j.t && j.t.en && j.t.en.title].join(' ');
    for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(s)) return CATS[i][0];
    return 'other';
  }
  var TYPES = [['full', /full/i], ['part', /part/i], ['intern', /intern/i], ['contract', /contract/i], ['free', /freelanc/i], ['temp', /temp/i], ['consult', /consult/i], ['vol', /volunt/i], ['job', /job/i]];
  function type(s) {
    var out = []; String(s || '').split(/[,;/]/).forEach(function (p) {
      for (var i = 0; i < TYPES.length; i++) if (TYPES[i][1].test(p)) { var k = T('t_' + TYPES[i][0]); if (out.indexOf(k) < 0) out.push(k); return; }
    }); return out.join(', ');
  }
  function placeOf(j) {
    if (j.remote) return T('remote') + (j.geo && !/anywhere|worldwide/i.test(j.geo) ? ' · ' + j.geo : '');
    return [j.city, j.country].filter(Boolean).join(', ');
  }

  // ---------- data
  function getJSON(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function load() {
    var a = getJSON('../data/jobs.json').then(function (d) { DATA = d; }, function (e) { DATA = { error: String(e), jobs: [], profiles: [] }; });
    var b = getJSON('../data/site.json').then(function (s) { SITE = s; }, function () { SITE = {}; });
    return Promise.all([a, b]);
  }

  // ---------- frame
  function frame() {
    H.lang = L; H.dir = L === 'ar' ? 'rtl' : 'ltr';
    document.title = T('pageTitle') + ': ' + T('heroTitle') + ' | Wartabiye TV';
    var set = function (id, k) { var e = document.getElementById(id); if (e) e.textContent = T(k); };
    set('heroTitle', 'heroTitle'); set('heroSub', 'heroSub'); set('newHourly', 'newHourly'); set('newsTxt', 'news'); document.querySelectorAll('#siteMenu [data-m]').forEach(function (a) { a.textContent = T(a.getAttribute('data-m')); }); set('mBtnTxt', 'mMenu');
    set('tabJobs', 'tabJobs'); set('tabWorkers', 'tabWorkers'); set('tabPost', 'tabPost'); set('tabProfile', 'tabProfile'); set('safety', 'safety');
    set('tagline', 'mTagline'); ['mSearch', 'mSaved'].forEach(function (id) { var e = document.getElementById(id); if (e) e.setAttribute('aria-label', T(id)); }); clock();
    document.getElementById('skip').textContent = T('details');
    var u = document.getElementById('updated'); u.textContent = DATA && DATA.updatedAt ? T('updated', { t: ago(DATA.updatedAt) }) : '';
    document.getElementById('langSel').value = L;
    document.getElementById('yr').textContent = new Date().getFullYear();
    
    stats();
    var on = document.querySelector('#tabs a.on'); heading(on ? on.dataset.tab : '');
  }
  function clock() {   // the date and time line at the top, like the news site
    var d = new Date(), loc = L === 'so' ? 'en-GB' : (L === 'zh' ? 'zh-CN' : L), a = document.getElementById('jToday'), b = document.getElementById('jTime');
    var SOD = ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti'], SOM = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Agoosto', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar'];
    try {
      if (a) a.textContent = L === 'so' ? SOD[d.getDay()] + ', ' + d.getDate() + ' ' + SOM[d.getMonth()] + ' ' + d.getFullYear() : d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (b) b.textContent = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {}
  }
  setInterval(clock, 20000);
  function stats() {   // the numbers under the title: open jobs, organisations, countries, languages
    var box = document.getElementById('stats'); if (!box) return; box.textContent = '';
    if (!DATA || DATA.error) return;
    var js = (DATA.jobs || []).filter(function (j) { return j.own || where(j); }), orgs = {}, cs = {};
    js.forEach(function (j) { if (j.org) orgs[j.org.toLowerCase()] = 1; String(j.country || '').split(',').forEach(function (c) { c = c.trim().toLowerCase(); if (c) cs[c] = 1; }); });
    [[js.length, 'stJobs'], [Object.keys(orgs).length, 'stOrgs'], [Object.keys(cs).length, 'stCountries'], [9, 'stLangs']].forEach(function (x) {
      if (!x[0]) return; var d = el('div', 'stat'); d.append(el('b', null, String(x[0])), el('span', null, T(x[1]))); box.append(d);
    });
  }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function heading(name) {   // the jobs list: "{n}+ jobs waiting for you here!" on a white band, as in Mahad's example (1 Jan 2027)
    var h = document.getElementById('heroTitle'), sub = document.getElementById('heroSub'), hero = document.querySelector('.hero');
    if (hero) hero.classList.toggle('plain', name === 'jobs'); document.body.classList.toggle('plainpage', name === 'jobs');
    if (!h) return;
    if (name === 'jobs' && DATA && !DATA.error) {
      var n = (DATA.jobs || []).filter(function (j) { return j.own || where(j); }).length;
      h.textContent = T('heroCount', { n: n });
      if (sub) { sub.textContent = ''; sub.append(el('span', null, T('heroFind') + ' ')); sub.append(el('b', 'pill', T('tabJobs'))); }
    } else { h.textContent = T('heroTitle'); if (sub) sub.textContent = T('heroSub'); }
  }
  function tab(name) { heading(name); document.querySelectorAll('#tabs a').forEach(function (a) { a.classList.toggle('on', a.dataset.tab === name); a.setAttribute('aria-current', a.dataset.tab === name ? 'page' : 'false'); }); }

  // ---------- jobs list
  function match(j) {
    var w = where(j); if (!w && !j.own) return false;
    if (F.reg && state(j) !== F.reg) return false;
    if (F.kind === 'gov' && !isGov(j)) return false;
    if (F.kind === 'imm' && !isImm(j)) return false;
    if (F.kind === 'org' && (isGov(j) || isTender(j))) return false;
    if (F.kind === 'tender' && !isTender(j)) return false;
    if (F.q) {
      var t = txt(j), en = (j.t && j.t.en) || {};
      var s = [t.title, t.summary, en.title, j.org, j.city, j.country, j.geo, j.category, j.type].join(' ').toLowerCase();
      return F.q.split(/\s+/).every(function (w) { return s.indexOf(w) >= 0; });
    }
    return true;
  }
  function logo(o, name) {
    var b = el('div', 'logo'), u = img(o.logo);
    if (u) { var i = new Image(); i.alt = ''; i.loading = 'lazy'; i.referrerPolicy = 'no-referrer'; i.src = u; i.onerror = function () { b.textContent = initials(name); }; b.append(i); }
    else { b.textContent = initials(name); b.classList.add('mono'); b.style.setProperty('--h', hue(name)); }
    return b;
  }
  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  var CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  var BAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/></svg>';
  var FIND = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
  function icon(html) { var s = el('span', 'ic'); s.innerHTML = html; return s; }   // fixed SVG strings above, never data
  function day(s) {   // Today, Yesterday, or the day and month: as on the card of the example Mahad sent (1 Jan 2027)
    var d = new Date(s); if (!s || isNaN(d)) return '';
    var n = new Date(), k = Math.floor((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) / 864e5);
    if (k <= 0) return T('grpToday'); if (k === 1) return T('grpYesterday');
    if (L === 'so') return d.getUTCDate() + ' ' + SO_MONTHS[d.getUTCMonth()];
    try { return new Intl.DateTimeFormat(L, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  var REG_NAMES = { bnd: 'r_bnd', pl: 'r_pl', jl: 'r_jl', sw: 'r_sw', gm: 'r_gm', hs: 'r_hs', ea: 'whereEa' };
  function card(j) {
    var t = txt(j), a = el('a', 'card' + (j.own ? ' own' : '')); a.href = '#j-' + encodeURIComponent(j.id);
    var top = el('div', 'ctop'); top.append(logo(j, j.org));
    var who = el('div', 'who');
    var h = el('h3', null, t.title || ''); h.dir = 'auto'; who.append(h);
    if (j.org) { var og = el('p', 'org', j.org); og.dir = 'auto'; who.append(og); }
    top.append(who); a.append(top);
    var tags = el('div', 'tags');
    var kind = isTender(j) ? ['tender', T('tagTender')] : isGov(j) ? ['gov', T('tagGov')] : ['job', T('tagJob')];
    var b = el('span', 'badge ' + kind[0]); b.append(icon(BAG), el('span', null, kind[1])); tags.append(b);
    if (j.own) tags.append(el('span', 'badge own', T('ownBadge')));
    var dd = day(j.postedAt || j.firstSeen); if (dd) { var m = el('span', 'meta'); m.append(icon(CAL), el('span', null, dd)); tags.append(m); }
    var st = state(j), pl = j.city || (st ? T(REG_NAMES[st]) : '') || j.country;
    if (pl) { var p = el('span', 'meta place'); var ps = el('span', null, pl); ps.dir = 'auto'; p.append(icon(PIN), ps); tags.append(p); }
    var c = new Date(j.closingAt);
    if (!isNaN(c) && c - Date.now() < 5 * 864e5) tags.append(el('span', 'badge soon', T('closesSoon', { d: date(j.closingAt) })));
    a.append(tags); return a;
  }
  function cta() {   // the band for employers and job seekers under the list
    var b = el('section', 'cta'), tx = el('div');
    tx.append(el('h2', null, T('ctaTitle')), el('p', null, T('ctaSub')));
    var r = el('div', 'row');
    var p1 = el('a', 'btn primary', T('tabPost')); p1.href = '#dhig-shaqo';
    var p2 = el('a', 'btn light', T('tabProfile')); p2.href = '#samee-profile';
    r.append(p1, p2); b.append(tx, r); return b;
  }
  var REGS = ['', 'bnd', 'pl', 'jl', 'sw', 'gm', 'hs', 'ea'];
  function regLabel(k) { return k ? T(REG_NAMES[k]) : T('regAll'); }
  function select(label, key, opts, cls) {
    var l = el('label', cls || null); l.append(el('span', null, label));
    var s = el('select'); opts.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; s.append(op); });
    s.value = F[key]; s.addEventListener('change', function () { F[key] = s.value; shown = 30; if (key === 'reg') chips(); drawList(); });
    l.append(s); return l;
  }
  var listBox, countBox, chipBox;
  function chips() {
    if (!chipBox) return; chipBox.textContent = '';
    REGS.forEach(function (k) {
      var c = el('button', 'qchip' + (F.reg === k ? ' on' : ''), regLabel(k)); c.type = 'button'; c.setAttribute('aria-pressed', F.reg === k ? 'true' : 'false');
      c.addEventListener('click', function () { F.reg = k; shown = 30; var s = document.querySelector('.filters .reg select'); if (s) s.value = k; chips(); drawList(); });
      chipBox.append(c);
    });
  }
  function renderJobs() {
    tab('jobs'); V.textContent = '';
    var f = el('form', 'filters'); f.setAttribute('role', 'search');
    f.addEventListener('submit', function (e) { e.preventDefault(); F.q = q.value.trim().toLowerCase(); shown = 30; drawList(); if (countBox.scrollIntoView) countBox.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    var ql = el('label', 'q'); ql.append(el('span', null, T('search')));
    var qw = el('div', 'qwrap'); qw.append(icon(FIND));
    var q = el('input'); q.type = 'search'; q.placeholder = T('searchPh'); q.value = F.q; q.autocomplete = 'off';
    q.addEventListener('input', function () { F.q = q.value.trim().toLowerCase(); shown = 30; drawList(); });
    qw.append(q); ql.append(qw); f.append(ql);
    f.append(select(T('region'), 'reg', REGS.map(function (k) { return [k, regLabel(k)]; }), 'reg'));
    f.append(select(T('kind'), 'kind', [['', T('regAll')], ['gov', T('kindGov')], ['imm', T('kindImm')], ['org', T('kindOrg')], ['tender', T('tagTender')]], 'kind'));
    f.append(select(T('sort'), 'sort', [['new', T('sortNew')], ['close', T('sortClose')]], 'sort'));
    var go = el('button', 'btn primary find'); go.type = 'submit'; go.append(icon(FIND), el('span', null, T('search'))); f.append(go);
    var sb = el('div', 'searchbox'); sb.append(f);
    chipBox = el('div', 'quick'); chipBox.setAttribute('role', 'group'); chipBox.setAttribute('aria-label', T('quick')); chips();
    sb.append(chipBox);
    countBox = el('p', 'count'); listBox = el('div');
    V.append(sb, countBox, listBox, cta()); drawList();
  }
  function drawList() {
    listBox.textContent = '';
    if (DATA.error) { listBox.append(el('p', 'empty', T('loadErr'))); countBox.textContent = ''; return; }
    var all = (DATA.jobs || []).filter(match);
    var close = function (j) { var c = new Date(j.closingAt); return isNaN(c) ? '9' : c.toISOString(); };
    all.sort(function (a, b) {
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (where(a) === 'ea') - (where(b) === 'ea') ||
        (F.sort === 'close' ? close(a).localeCompare(close(b)) : 0) ||
        String(b.postedAt || b.firstSeen || '').localeCompare(String(a.postedAt || a.firstSeen || ''));
    });
    countBox.textContent = T('nJobs', { n: all.length });
    if (!all.length) { listBox.append(el('p', 'empty', T('noJobs'))); return; }
    var g = el('div', 'list'); listBox.append(g);
    all.slice(0, shown).forEach(function (j) { g.append(card(j)); });
    if (all.length > shown) { var m = el('button', 'more', T('more')); m.type = 'button'; m.addEventListener('click', function () { shown += 30; drawList(); }); listBox.append(m); }
  }

  // ---------- one job
  function fact(dl, k, v) { if (!v) return; var d = el('div'); d.append(el('dt', null, T(k)), el('dd', null, v)); dl.append(d); }
  function shareRow(title) {
    var r = el('div', 'row'), url = location.href;
    var wa = el('a', 'btn wa', 'WhatsApp'); wa.href = 'https://wa.me/?text=' + encodeURIComponent(title + ' ' + url); wa.target = '_blank'; wa.rel = 'noopener';
    var sh = el('button', 'btn ghost', T('share')); sh.type = 'button';
    sh.addEventListener('click', function () {
      if (navigator.share) navigator.share({ title: title, url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { sh.textContent = T('copied'); });
    });
    r.append(wa, sh); return r;
  }
  function renderJob(id) {
    tab('jobs'); V.textContent = '';
    var j = (DATA.jobs || []).filter(function (x) { return x.id === id; })[0];
    var back = el('a', 'back', T('back')); back.href = '#'; V.append(back);
    if (!j) { V.append(el('p', 'empty', T('notFound'))); return; }
    var t = txt(j), d = el('div', 'detail'), main = el('article', 'panel jmain'), side = el('aside', 'panel jside');
    var head = el('div', 'head'); head.append(logo(j, j.org));
    var hb = el('div'); if (j.own) hb.append(el('span', 'tag own', T('ownBadge')));
    hb.append(el('h1', null, t.title || '')); if (j.org) hb.append(el('p', 'org', j.org)); head.append(hb); main.append(head);
    if (t.summary) main.append(el('p', 'summary', t.summary));
    if (t.body) main.append(el('p', 'summary', t.body));
    if (j.original && !j.own) {
      var det = el('details', 'orig'); det.append(el('summary', null, T('original')));
      var o = el('div', 'txt', j.original); o.lang = 'en'; o.dir = 'ltr'; det.append(o); main.append(det);
    }
    var dl = el('dl', 'facts');
    fact(dl, 'org', j.org); fact(dl, 'location', placeOf(j)); fact(dl, 'type', type(j.type)); fact(dl, 'level', j.level);
    fact(dl, 'salary', j.salary); fact(dl, 'posted', date(j.postedAt)); fact(dl, 'deadline', date(j.closingAt));
    fact(dl, 'srcLabel', j.source);
    side.append(dl);
    var url = safe(j.url) || safe(j.apply);
    var mail = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(j.applyEmail || '') ? j.applyEmail : '';
    if (url || mail) {
      var ap = el('a', 'btn primary', T('apply')); ap.href = url || 'mailto:' + mail; if (url) { ap.target = '_blank'; ap.rel = 'noopener nofollow'; }
      var r = el('div', 'row'); r.append(ap); side.append(r);
      side.append(el('p', 'note', T('applyNote')));
    }
    if (j.applyPhone) side.append(el('p', 'note', T('phone') + ': ' + j.applyPhone));
    if (j.apply && !safe(j.apply)) side.append(el('p', 'note', j.apply));
    side.append(shareRow(t.title || ''));
    side.append(el('p', 'warn', T('safety')));
    d.append(main, side); V.append(d);
    document.title = (t.title || '') + ' | ' + T('pageTitle') + ' | Wartabiye TV';
  }

  // ---------- workers
  function av(p, cls) {
    var a = el('div', 'av' + (cls ? ' ' + cls : '')), u = img(p.photo);
    if (u) { var i = new Image(); i.alt = p.name || ''; i.loading = 'lazy'; i.src = u; i.onerror = function () { a.textContent = initials(p.name); }; a.append(i); }
    else a.textContent = initials(p.name);
    return a;
  }
  function list(v) { return Array.isArray(v) ? v.filter(Boolean) : String(v || '').split(/[,\n]/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function renderWorkers() {
    tab('workers'); V.textContent = '';
    var h = el('div', 'formwrap'); h.style.maxWidth = 'none';
    h.append(el('h1', null, T('workersTitle')), el('p', null, T('workersSub'))); V.append(h);
    var ps = (DATA.profiles || []);
    if (!ps.length) {
      V.append(el('p', 'empty', T('noWorkers')));
      var c = el('p'); c.style.textAlign = 'center'; var a = el('a', 'btn primary', T('tabProfile')); a.href = '#samee-profile'; a.style.width = 'auto'; c.append(a); V.append(c);
      var wb = waBox(); if (wb) { wb.style.maxWidth = '760px'; wb.style.margin = '18px auto 0'; V.append(wb); }
      return;
    }
    V.append(el('p', 'count', T('nWorkers', { n: ps.length })));
    var g = el('div', 'list');
    ps.forEach(function (p) {
      var t = txt(p), a = el('a', 'card wcard'); a.href = '#p-' + encodeURIComponent(p.id);
      a.append(av(p)); var b = el('div', 'b'); b.append(el('h3', null, p.name), el('p', 'org', t.title || ''));
      var tags = el('div', 'tags'); var pl = [p.city, p.country].filter(Boolean).join(', '); if (pl) tags.append(el('span', 'tag', pl));
      if (p.yearsExperience) tags.append(el('span', 'tag', T('years', { n: p.yearsExperience })));
      b.append(tags); var sk = list(p.skills).slice(0, 4).join(' · '); if (sk) b.append(el('div', 'meta', sk));
      a.append(b); g.append(a);
    });
    V.append(g);
  }
  function renderProfile(id) {
    tab('workers'); V.textContent = '';
    var back = el('a', 'back', T('backWorkers')); back.href = '#shaqaale'; V.append(back);
    var p = (DATA.profiles || []).filter(function (x) { return x.id === id; })[0];
    if (!p) { V.append(el('p', 'empty', T('notFound'))); return; }
    var t = txt(p), d = el('div', 'detail'), m = el('article', 'panel profile'), s = el('aside', 'panel');
    var top = el('div', 'top'); top.append(av(p)); var hb = el('div'); hb.append(el('h1', null, p.name), el('p', 'org', t.title || ''));
    var pl = [p.city, p.country].filter(Boolean).join(', '); if (pl) hb.append(el('p', 'meta', pl)); top.append(hb); m.append(top);
    function sec(k, node) { var x = el('section', 'sec'); x.append(el('h2', null, T(k)), node); m.append(x); }
    if (t.summary) sec('about', el('p', null, t.summary));
    if (t.body) sec('experience', el('p', null, t.body));
    if (list(p.skills).length) { var c = el('div', 'chips'); list(p.skills).forEach(function (x) { c.append(el('span', null, x)); }); sec('skills', c); }
    if (Array.isArray(p.experience) && p.experience.length) {
      var ul = el('ul', 'tl'); p.experience.forEach(function (e) { if (!e) return; var li = el('li'); li.append(el('b', null, [e.role, e.org].filter(Boolean).join(' · '))); if (e.years) li.append(el('small', null, e.years)); ul.append(li); });
      sec('experience', ul);
    }
    if (Array.isArray(p.education) ? p.education.length : p.education) {
      var ed = el('ul', 'tl'); list(Array.isArray(p.education) ? p.education.map(function (e) { return typeof e === 'string' ? e : [e.degree, e.school, e.years].filter(Boolean).join(' · '); }) : p.education)
        .forEach(function (e) { ed.append(el('li', null, e)); }); sec('education', ed);
    }
    if (list(p.languages).length) { var lc = el('div', 'chips'); list(p.languages).forEach(function (x) { lc.append(el('span', null, x)); }); sec('languages', lc); }
    var dl = el('dl', 'facts'); fact(dl, 'availability', p.availability); if (p.yearsExperience) fact(dl, 'experience', T('years', { n: p.yearsExperience }));
    s.append(dl);
    var ct = p.contact || {};
    if (ct.phone || ct.email || ct.whatsapp) {
      var r = el('div', 'row');
      if (ct.whatsapp) { var w = el('a', 'btn wa', T('whatsapp')); w.href = 'https://wa.me/' + String(ct.whatsapp).replace(/[^\d]/g, ''); w.target = '_blank'; w.rel = 'noopener'; r.append(w); }
      if (ct.phone) { var ph = el('a', 'btn ghost', T('phone') + ': ' + ct.phone); ph.href = 'tel:' + String(ct.phone).replace(/[^\d+]/g, ''); r.append(ph); }
      if (ct.email && /^[^\s@<>"]+@[^\s@<>"]+$/.test(ct.email)) { var em = el('a', 'btn ghost', ct.email); em.href = 'mailto:' + ct.email; r.append(em); }
      s.append(r);
    }
    var h = el('h2', null, T('contactWorker')); h.style.fontSize = '18px'; h.style.marginTop = '16px'; s.append(h, el('p', 'note', T('contactNote')));
    s.append(form('contact', [
      fld('text', 'name', T('fName'), true), fld('email', 'email', T('fEmail'), true), fld('tel', 'phone', T('fPhone'), false),
      fld('textarea', 'message', T('fMsg'), true, 'full')], { profile: p.id + ' (' + p.name + ')' }, 'Shaqaale: ' + p.name, true));
    d.append(m, s); V.append(d);
    document.title = p.name + ' | ' + T('tabWorkers') + ' | Wartabiye TV';
  }

  // ---------- forms (private, to Wartabiye TV)
  function fld(type, name, label, req, cls) {
    var l = el('label', cls || null); var sp = el('span', null, label); if (!req) sp.append(' ', el('small', null, T('fOptional'))); l.append(sp);
    var i = type === 'textarea' ? el('textarea') : el('input'); if (type !== 'textarea') i.type = type; i.name = name; if (req) i.required = true;
    l.append(i, el('span', 'err')); return l;
  }
  function chk(name, label, req) {
    var l = el('label', 'check full'); var i = el('input'); i.type = 'checkbox'; i.name = name; if (req) i.required = true; l.append(i, el('span', null, label)); return l;
  }
  function form(kind, fields, extra, subject, narrow) {
    var f = el('form', 'form'); f.noValidate = true; var started = Date.now();
    if (narrow) f.style.gridTemplateColumns = '1fr';
    fields.forEach(function (x) { f.append(x); });
    f.append(chk('consent', T('fConsent'), true));
    var hp = el('label', 'hp'); hp.setAttribute('aria-hidden', 'true'); var hpi = el('input'); hpi.type = 'checkbox'; hpi.name = 'botcheck'; hpi.tabIndex = -1; hp.append('x', hpi); f.append(hp);
    var st = el('p', 'status'); st.setAttribute('role', 'status');
    var b = el('button', 'btn', T('fSend')); b.type = 'submit'; f.append(b, st, el('p', 'note full', T('privacy')));
    f.addEventListener('submit', function (e) {
      e.preventDefault(); st.textContent = ''; st.className = 'status';
      var ok = true;
      f.querySelectorAll('input,textarea').forEach(function (i) {
        var er = i.parentNode.querySelector('.err'); if (er) er.textContent = '';
        var bad = i.required && (i.type === 'checkbox' ? !i.checked : !i.value.trim()) ? T('fRequired')
          : (i.type === 'email' && i.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.value.trim())) ? T('fBadEmail') : '';
        if (bad) { ok = false; if (er) er.textContent = bad; else { st.textContent = bad; st.className = 'status bad'; } }
      });
      if (!ok) return;
      if (hpi.checked || Date.now() - started < 2500) { st.textContent = T('fError'); st.className = 'status bad'; return; }
      var cfg = (SITE && SITE.forms) || {}, key = String(cfg.accessKey || '').trim();
      var endpoint = safe(cfg.endpoint) || 'https://api.web3forms.com/submit';
      if (!key) { st.textContent = T('fOff'); st.className = 'status bad'; return; }
      var body = { access_key: key, subject: 'Wartabiye TV Shaqooyin: ' + subject, from_name: 'Wartabiye TV Shaqooyin', form: kind, language: L, page: location.href };
      Object.keys(extra || {}).forEach(function (k) { body[k] = extra[k]; });
      f.querySelectorAll('input,textarea,select').forEach(function (i) { if (i.name && i.name !== 'botcheck' && i.name !== 'consent') body[i.name] = i.type === 'checkbox' ? (i.checked ? 'yes' : 'no') : i.value.trim(); });
      var em = f.querySelector('input[name=email]'); if (em && em.value.trim()) body.replyto = em.value.trim();
      b.disabled = true; b.textContent = T('fSending');
      fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.success === false) throw new Error(j.message || r.status); }); })
        .then(function () { f.reset(); st.textContent = T('fSent'); st.className = 'status ok'; },
              function () { st.textContent = T('fError'); st.className = 'status bad'; })
        .then(function () { b.disabled = false; b.textContent = T('fSend'); });
    });
    return f;
  }
  function renderPost() {
    tab('post'); V.textContent = '';
    var w = el('div', 'formwrap'); w.append(el('h1', null, T('postTitle')), el('p', null, T('postSub')));
    w.append(form('job', [
      fld('text', 'company', T('fCompany'), true), fld('text', 'name', T('fPerson'), true),
      fld('tel', 'phone', T('fPhone'), true), fld('email', 'email', T('fEmail'), true),
      fld('text', 'job_title', T('fJobTitle'), true), fld('text', 'location', T('fLoc'), true),
      fld('text', 'job_type', T('fType'), false), fld('date', 'deadline', T('fDeadline'), false),
      fld('textarea', 'description', T('fDesc'), true, 'full'), fld('textarea', 'how_to_apply', T('fHow'), true, 'full')], {}, T('tabPost')));
    V.append(w);
  }
  function waNumber() { return String((SITE && (SITE.jobsWhatsapp || SITE.whatsapp)) || '').replace(/[^\d]/g, ''); }
  function waBox() {   // job seekers who would rather not fill in a form: a ready WhatsApp message to Wartabiye TV
    var n = waNumber(); if (n.length < 8) return null;
    var b = el('div', 'wabox'), tx = el('div'); tx.append(el('h2', null, T('waTitle')), el('p', null, T('waSub')));
    var a = el('a', 'btn wa', T('waBtn')); a.href = 'https://wa.me/' + n + '?text=' + encodeURIComponent(T('waTpl')); a.target = '_blank'; a.rel = 'noopener';
    b.append(tx, a); return b;
  }
  function renderProfileForm() {
    tab('profile'); V.textContent = '';
    var w = el('div', 'formwrap'); w.append(el('h1', null, T('profTitle')), el('p', null, T('profSub')));
    var wb = waBox(); if (wb) w.append(wb);
    w.append(form('profile', [
      fld('text', 'name', T('fName'), true), fld('tel', 'phone', T('fPhone'), true),
      fld('email', 'email', T('fEmail'), false), fld('text', 'city', T('fCity'), true),
      fld('text', 'job', T('fJob'), true, 'full'), fld('textarea', 'about', T('fAbout'), true, 'full'),
      fld('text', 'skills', T('fSkills'), true, 'full'), fld('textarea', 'experience', T('fExp'), false, 'full'),
      fld('text', 'education', T('fEdu'), false), fld('text', 'languages', T('fLangs'), false),
      fld('text', 'availability', T('fAvail'), false, 'full'), chk('show_contact', T('fShow'), false)], {}, T('tabProfile')));
    V.append(w);
  }

  // ---------- routing
  function route() {
    frame();
    if (!DATA) { V.textContent = ''; V.append(el('p', 'empty', T('loading'))); return; }
    var h = decodeURIComponent(location.hash.slice(1));
    H.classList.toggle('compact', /^(j-|p-)/.test(h));   // a job or a profile: a short header, the item first
    if (h.indexOf('j-') === 0) renderJob(h.slice(2));
    else if (h.indexOf('p-') === 0) renderProfile(h.slice(2));
    else if (h === 'shaqaale') renderWorkers();
    else if (h === 'dhig-shaqo') renderPost();
    else if (h === 'samee-profile') renderProfileForm();
    else renderJobs();
    if (h && h !== 'main') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  document.getElementById('langSel').addEventListener('change', function (e) {
    L = e.target.value; try { localStorage.setItem('wartabiye-lang', L); } catch (x) {} route();
  });
  document.getElementById('themeBtn').addEventListener('click', function () {
    var t = H.dataset.theme === 'dark' ? 'light' : 'dark'; H.dataset.theme = t; try { localStorage.setItem('wartabiye-theme', t); } catch (x) {}
  });
  route();
  load().then(route);
  window.WT_JOBS = { where: where, cat: cat, type: type, txt: txt };
})();
