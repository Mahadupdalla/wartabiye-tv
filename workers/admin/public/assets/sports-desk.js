// Wartabiye TV admin: Sports News -> Sports Desk (owner's request of 25 Dec 2026).
// The 20 international sports sources are collected every 5 minutes by tools/sports_desk.py inside the source loop on
// GitHub Actions (also when nobody is signed in). Its queue, source status and write requests live on branch
// "sports-desk" (read here from raw.githubusercontent.com); the owner's choices are saved on main in ONE small file each:
//   data/sports/desk.json            sources on/off, the 18 categories, automatic drafts / publishing settings
//   data/sports/desk-decisions.json  per story: "write" (Somali draft, 9 languages), "reject", "pending" (restore)
// Every new story starts in Pending Review. A draft (data/news/<id>.json, "heldBy": "sports-review") is published only
// here ("Approve & publish") or, when the owner switches it on, automatically after every quality check passes.
// The original source and headline are internal: they are shown in this dashboard only, never on the website.
(function () {
  'use strict';
  var C = function () { return window.WTV_C; };
  var I = function () { return window.WTV_IMG; };
  var W = function () { return window.WTV; };
  var h = function () { return W().h.apply(null, arguments); };
  var CFG = 'data/sports/desk.json', DEC = 'data/sports/desk-decisions.json', REP = 'data/sports/desk-sources-report.json';
  var TABS = [['pending', 'Pending Review'], ['drafting', 'Being written'], ['review', 'Drafts to approve'], ['approved', 'Approved'], ['published', 'Published'],
    ['rejected', 'Rejected'], ['duplicate', 'Duplicates'], ['sources', 'Sources'], ['categories', 'Categories'], ['settings', 'Settings']];
  var CLAIM = { confirmed: ['ok', 'Confirmed'], reported: ['warn', 'Reported'], rumour: ['bad', 'Rumour'] };
  var STATUS = { operational: ['ok', 'Connected'], failing: ['warn', 'Failing'], unavailable: ['bad', 'Unavailable'], 'blocked-robots': ['bad', 'Blocked (robots.txt)'],
    'refuses-automated-access': ['bad', 'Refuses automated access'], 'no-public-feed': ['bad', 'No public feed / API'], 'stale-feed': ['warn', 'Feed not updated'],
    unreachable: ['warn', 'Not answering'], disabled: ['', 'Switched off'] };
  var S = { tab: 'pending', cat: '', src: '', q: '', limit: 80, data: null };

  function repo() { return C().repo(); }
  function raw(path) {
    return fetch('https://raw.githubusercontent.com/' + repo() + '/sports-desk/' + path + '?cb=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function readMain(path) {
    return C().gh('GET', '/repos/' + repo() + '/contents/' + path + '?ref=main').then(function (f) {
      var bin = atob(String(f.content || '').replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { json: JSON.parse(new TextDecoder().decode(bytes)), sha: f.sha };
    }, function (e) { if (e.status === 404) return { json: null, sha: null }; throw e; });
  }
  function ago(t) { return t ? W().ago(t) : '—'; }
  function when(t) { return t ? C().fmtDate(t) : '—'; }
  function chip(tone, text, title) { return h('span', { class: 'chip ' + (tone || ''), text: text, title: title || null }); }
  function check(v, label) { var c = h('input', { type: 'checkbox' }); c.checked = !!v; return h('label', { class: 'chk' }, c, h('span', { text: label })); }
  function catName(slug) { var c = ((S.data && S.data.cfg.categories) || []).find(function (x) { return x.slug === slug; }); return c ? c.en : slug; }

  function loadAll() {
    return Promise.all([raw('queue.json'), raw('status.json'), readMain(CFG), readMain(DEC), readMain(REP).catch(function () { return { json: null }; })]).then(function (r) {
      S.data = { queue: (r[0] && r[0].items) || [], queueAt: r[0] && r[0].updatedAt, status: r[1] || {}, cfg: r[2].json || {}, cfgSha: r[2].sha,
        dec: r[3].json || { items: {} }, decSha: r[3].sha, report: r[4].json };
      return S.data;
    });
  }

  // ------------------------------------------------------------------ saving the owner's choices (one commit each)
  function saveDecision(keys, action) {
    return readMain(DEC).then(function (f) {
      var d = f.json || { about: '', items: {} }; d.items = d.items || {};
      var me = (W().me() || {}).login || 'owner', at = C().nowMogadishu();
      keys.forEach(function (k) { d.items[k] = { action: action, at: at, by: me }; });
      return C().commitFiles([{ path: DEC, text: JSON.stringify(d, null, 1) + '\n', expect: f.sha }],
        'Maamul (Sports Desk): ' + keys.length + ' ' + ({ write: 'qoraal la codsaday', reject: 'la diiday', pending: 'dib loo celiyay' }[action] || action));
    }).then(function () {
      keys.forEach(function (k) { var x = S.data.queue.find(function (q) { return q.k === k; }); if (x) { x.st = action === 'write' ? 'drafting' : action === 'reject' ? 'rejected' : 'pending'; x._local = true; } });
      C().toast(action === 'write' ? 'Saved. The Somali draft (9 languages) is written by the next news run and appears under “Drafts to approve”.' :
        action === 'reject' ? 'Rejected. It will not be written or published.' : 'Back in Pending Review.');
    });
  }
  function saveCfg(mutate, msg) {
    return readMain(CFG).then(function (f) {
      var c = f.json; mutate(c);
      return C().commitFiles([{ path: CFG, text: JSON.stringify(c, null, 1) + '\n', expect: f.sha }], 'Maamul (Sports Desk): ' + msg).then(function () { S.data.cfg = c; C().toast('Saved. The 5-minute check uses it from its next run.'); });
    }).catch(function (e) { C().toast(e.message, true); });
  }

  // ------------------------------------------------------------------ the screen
  function render(el) {
    el.innerHTML = ''; el.append(C().loadingBox('Reading the Sports Desk queue and the 20 sources…'));
    loadAll().then(function () { draw(el); }).catch(function (e) { C().failBox(el, e, function () { render(el); }); });
  }
  function counts() {
    var c = {}; S.data.queue.forEach(function (x) { c[x.st] = (c[x.st] || 0) + 1; }); return c;
  }
  function draw(el) {
    var D = S.data, st = D.status || {}, cn = counts(), srcs = st.sources || [];
    el.innerHTML = '';
    var auto = (D.cfg.settings || {}).autoPublish === true;
    el.append(h('div', { class: 'hero' }, h('div', null, h('h2', { text: 'Sports Desk' }),
      h('p', { text: 'The 20 international sports sources, checked every 5 minutes on GitHub Actions (day and night, also when nobody is signed in). Every new story waits here in Pending Review. Original sources and headlines are internal and never shown on the website.' })),
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: '#sports', html: W().ic('file') + '<span>Sports articles</span>' }),
        h('button', { class: 'btn', type: 'button', html: W().ic('refresh') + '<span>Reload</span>', onclick: function () { render(el); } }))));
    var lastAge = st.updatedAt ? (Date.now() - Date.parse(st.updatedAt)) / 60000 : null;
    var k = function (label, val, note, cls, tab) {
      return h(tab ? 'a' : 'div', { class: 'card kpi ' + (cls || ''), href: tab ? '#sportsdesk' : null, onclick: tab ? function (e) { e.preventDefault(); S.tab = tab; draw(el); } : null },
        h('div', { class: 'lab', text: label }), h('div', { class: 'val', text: String(val) }), note ? h('div', { class: 'note', text: note }) : null);
    };
    el.append(h('div', { class: 'grid kpis' },
      k('Sources connected', (st.operational || 0) + ' / ' + (srcs.length || 20), 'last check ' + ago(st.updatedAt) + (lastAge != null && lastAge > 20 ? ' (late)' : ''), lastAge != null && lastAge > 20 ? 'badk' : 'good', 'sources'),
      k('Collected (24 h)', srcs.reduce(function (a, s) { return a + (s.collected24h || 0); }, 0), 'every 5 minutes'),
      k('Pending Review', cn.pending || 0, 'waiting for you', '', 'pending'),
      k('Being written', cn.drafting || 0, 'Somali draft requested', '', 'drafting'),
      k('Drafts to approve', cn.review || 0, '9 languages, checked', (cn.review ? 'good' : ''), 'review'),
      k('Approved', cn.approved || 0, 'waiting for a photo', '', 'approved'),
      k('Published', cn.published || 0, 'live on the website', '', 'published'),
      k('Rejected', cn.rejected || 0, '', '', 'rejected'),
      k('Duplicates', cn.duplicate || 0, 'already on the site or in the queue', '', 'duplicate'),
      k('Automatic publishing', auto ? 'On' : 'Off', auto ? 'only drafts that pass every check' : 'you approve every story', auto ? 'good' : '', 'settings')));
    var seg = h('div', { class: 'seg', role: 'tablist' });
    TABS.forEach(function (t) { seg.append(h('button', { type: 'button', 'aria-pressed': String(S.tab === t[0]), text: t[1] + (cn[t[0]] != null ? ' (' + cn[t[0]] + ')' : ''), onclick: function () { S.tab = t[0]; S.limit = 80; draw(el); } })); });
    el.append(h('div', { class: 'filters', style: 'margin-top:16px' }, seg));
    var body = h('div'); el.append(body);
    if (S.tab === 'sources') return drawSources(body, el);
    if (S.tab === 'categories') return drawCategories(body, el);
    if (S.tab === 'settings') return drawSettings(body, el);
    if (S.tab === 'review' || S.tab === 'approved') return drawDrafts(body, el);
    drawQueue(body, el);
  }

  // ------------------------------------------------------------------ queue lists
  function drawQueue(body, el) {
    var D = S.data;
    var cats = C().sel(S.cat, [['', 'All categories']].concat((D.cfg.categories || []).map(function (c) { return [c.slug, c.en]; })));
    var src = C().sel(S.src, [['', 'All sources']].concat((D.cfg.sources || []).map(function (s) { return [s.id, s.name]; })));
    var q = C().inp(S.q, { type: 'search', placeholder: 'Search headlines' });
    cats.onchange = function () { S.cat = cats.value; draw(el); }; src.onchange = function () { S.src = src.value; draw(el); };
    q.oninput = function () { S.q = q.value; clearTimeout(q._t); q._t = setTimeout(function () { draw(el); var n = el.querySelector('input[type=search]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 350); };
    body.append(h('div', { class: 'toolbar' }, h('div', { class: 'tb-row' }, cats, src, q)));
    var ql = S.q.toLowerCase();
    var items = D.queue.filter(function (x) { return x.st === S.tab && (!S.cat || (x.cats || []).indexOf(S.cat) >= 0) && (!S.src || x.src === S.src) && (!ql || String(x.t).toLowerCase().indexOf(ql) >= 0); });
    if (S.tab === 'pending') items.sort(function (a, b) { return (b.brk - a.brk) || ((b.imp || 0) - (a.imp || 0)) || String(b.pub || b.col).localeCompare(String(a.pub || a.col)); });
    var sel = {};
    var bulk = h('div', { class: 'row', style: 'gap:8px;margin:0 0 10px' });
    if (S.tab === 'pending') {
      bulk.append(h('button', { class: 'btn small primary', type: 'button', text: 'Write Somali drafts for the ticked stories', onclick: function () { var ks = Object.keys(sel).filter(function (k) { return sel[k]; }); if (!ks.length) return C().toast('Tick one or more stories first.', true); saveDecision(ks, 'write').then(function () { draw(el); }).catch(function (e) { C().toast(e.message, true); }); } }),
        h('button', { class: 'btn small', type: 'button', text: 'Reject the ticked stories', onclick: function () { var ks = Object.keys(sel).filter(function (k) { return sel[k]; }); if (!ks.length) return C().toast('Tick one or more stories first.', true); saveDecision(ks, 'reject').then(function () { draw(el); }).catch(function (e) { C().toast(e.message, true); }); } }));
      body.append(bulk);
    }
    var info = { pending: 'New stories from the 20 sources, newest and most important first. “Write Somali draft” asks the next hourly news run to verify the story in a second source and write it in Wartabiye TV’s own words in Somali and the 8 other languages, as a draft for you to approve.',
      drafting: 'Requested drafts. The hourly news run writes them (at most 4 per run); a story that cannot be verified in a second source is not written.',
      published: 'Stories from the Sports Desk that are live on the website.', rejected: 'Rejected stories are never written or published. “Restore” puts one back in Pending Review.',
      duplicate: 'The same story is already on the website (any status) or in the queue from another source: nothing is written twice.' }[S.tab];
    if (info) body.append(h('p', { class: 'sub', text: info }));
    if (!items.length) { body.append(h('div', { class: 'empty', text: S.data.queue.length ? 'Nothing here.' : 'The queue is empty: the first 5-minute check after this update fills it.' })); return; }
    var list = h('div', { class: 'card', style: 'padding:0' });
    items.slice(0, S.limit).forEach(function (x) { list.append(row(x, sel, el)); });
    body.append(list);
    if (items.length > S.limit) body.append(h('p', null, h('button', { class: 'btn', type: 'button', text: 'Show more (' + (items.length - S.limit) + ')', onclick: function () { S.limit += 120; draw(el); } })));
  }
  function row(x, sel, el) {
    var cl = CLAIM[x.claim] || CLAIM.reported;
    var box = S.tab === 'pending' ? h('input', { type: 'checkbox', 'aria-label': 'Select' }) : null;
    if (box) box.onchange = function () { sel[x.k] = box.checked; };
    var acts = h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' });
    var act = function (label, action, primary) { return h('button', { class: 'btn small' + (primary ? ' primary' : ''), type: 'button', text: label, onclick: function (e) { e.target.disabled = true; saveDecision([x.k], action).then(function () { draw(el); }).catch(function (er) { e.target.disabled = false; C().toast(er.message, true); }); } }); };
    if (x.st === 'pending') acts.append(act('Write Somali draft', 'write', true), act('Reject', 'reject'));
    if (x.st === 'drafting') acts.append(act('Cancel request', 'pending'));
    if (x.st === 'rejected' || x.st === 'duplicate') acts.append(act(x.st === 'duplicate' ? 'Write anyway' : 'Restore', x.st === 'duplicate' ? 'write' : 'pending'));
    if (x.art) acts.append(h('a', { class: 'btn small', href: '#articles?edit=' + encodeURIComponent(x.art), text: 'Open article' }));
    if (x.dup && x.dup.kind === 'site') acts.append(h('a', { class: 'btn small', href: '#articles?edit=' + encodeURIComponent(x.dup.id), text: 'Existing article' }));
    acts.append(h('a', { class: 'btn small', href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Original (internal)' }));
    return h('div', { class: 'arow', style: 'display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border-bottom:1px solid var(--line)' }, box,
      h('div', { style: 'flex:1;min-width:0' },
        h('b', { text: x.t }),
        x.d ? h('div', { class: 'sub', style: 'margin:2px 0 4px', text: x.d.slice(0, 220) }) : null,
        h('div', { class: 'chips', style: 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0' },
          x.brk ? chip('st-brk', 'Breaking') : null, chip(cl[0], cl[1], 'From the headline. The writer verifies it before anything is written.'),
          (x.cats || []).slice(0, 3).map(function (c, i) { return chip(i ? '' : 'info', catName(c)); }),
          (x.also || []).length ? chip('ok', 'Also in ' + x.also.length + ' more source' + (x.also.length > 1 ? 's' : ''), x.also.map(function (a) { return a.srcName; }).join(', ')) : null,
          x.dup ? chip('warn', x.dup.kind === 'site' ? 'Already on the website' : 'Same story in the queue', x.dup.t || x.dup.id) : null,
          x.writeFailed ? chip('bad', 'Not written', x.writeFailed) : null),
        h('small', { class: 'hint', text: x.srcName + ' · published ' + (x.pub ? when(x.pub) : 'time not given by the source') + ' · collected ' + when(x.col) + (x.requestedAt ? ' · requested ' + when(x.requestedAt) : '') }),
        x.writeFailed ? h('small', { class: 'hint warnt', text: ' ' + x.writeFailed }) : null),
      acts);
  }

  // ------------------------------------------------------------------ drafts: review, photo, approve
  function drawDrafts(body, el) {
    var keys = S.data.queue.filter(function (x) { return x.st === S.tab && x.art; });
    body.append(h('p', { class: 'sub', text: S.tab === 'review' ? 'Somali drafts written from the queue, with the 8 translations. Check the text and the photo, then approve. “Approve & publish” puts a story live (2–5 minutes); a story without a verified photo waits in “Waiting for photo” first (no photo, no publication).' :
      'Approved stories that wait for a verified photo. They go live as soon as a photo is added (here or in Articles → Waiting for photo).' }));
    if (!keys.length) { body.append(h('div', { class: 'empty', text: S.tab === 'review' ? 'No draft waits for approval.' : 'Nothing waits for a photo.' })); return; }
    var list = h('div'); body.append(list); list.append(C().loadingBox('Opening the drafts…'));
    C().load(true).then(function () { return C().ensurePeriod ? C().ensurePeriod(30) : null; }).then(function () {
      list.innerHTML = '';
      keys.forEach(function (x) {
        var a = C().store().articles.find(function (n) { return n.id === x.art; });
        list.append(a ? draft(a, x, el) : h('div', { class: 'card' }, h('b', { text: x.t }), h('p', { class: 'sub', text: 'The draft file ' + x.art + ' was not found (deleted?).' })));
      });
    }).catch(function (e) { list.innerHTML = ''; list.append(W().errBox(e)); });
  }
  var CHECKNAME = { confirmed: 'Confirmed news', twoSources: 'Two sources', articleStandard: 'Article standard', wartabiyeOnly: 'Wartabiye TV credit only', nineLanguages: '9 languages', verifiedPhoto: 'Verified photo' };
  function draft(a, x, el) {
    var sd = a.sportsDesk || {}, ck = sd.checks || {};
    var img = a.image ? h('img', { src: 'https://raw.githubusercontent.com/' + repo() + '/main/' + a.image, referrerpolicy: 'no-referrer', alt: a.imageAlt || '', style: 'width:220px;max-width:100%;border-radius:10px;object-fit:cover;aspect-ratio:16/10' }) : h('div', { class: 'noimg', style: 'width:220px;aspect-ratio:16/10', text: 'No photo yet' });
    var checks = h('ul', { class: 'deskchecks', style: 'list-style:none;padding:0;margin:10px 0;display:grid;gap:5px' });
    Object.keys(CHECKNAME).forEach(function (k2) { var c = ck[k2]; checks.append(h('li', { style: 'display:flex;gap:8px;align-items:baseline;flex-wrap:wrap' }, chip(c ? (c.ok ? 'ok' : 'bad') : '', c ? (c.ok ? '✓' : '✗') : '…'), h('b', { text: CHECKNAME[k2] }), h('small', { class: 'hint', text: c ? c.detail : 'checked by the next 5-minute run' }))); });
    var rights = a.imageRights || {};
    var photoActs = h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;margin-top:6px' },
      a.image && sd.image !== 'approved' ? h('button', { class: 'btn small', type: 'button', text: 'Approve photo', onclick: function () { saveArticle(a, function (n) { n.sportsDesk = Object.assign({}, n.sportsDesk, { image: 'approved', imageApprovedAt: C().nowMogadishu() }); }, 'sawirka waa la ansixiyay', el); } }) : null,
      a.image && sd.image === 'approved' ? chip('ok', 'Photo approved') : null,
      a.image ? h('button', { class: 'btn small', type: 'button', text: 'Reject photo', onclick: function () { if (!confirm('Remove this photo from the draft?')) return; saveArticle(a, function (n) {
        n.sportsDesk = Object.assign({}, n.sportsDesk, { image: 'rejected', imageRejected: n.image });
        ['image', 'imageAlt', 'imageCredit', 'imageLicense', 'imageSourceUrl', 'imageKind', 'thumb'].forEach(function (f) { delete n[f]; });
        ['en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru'].forEach(function (l) { if (n[l] && typeof n[l] === 'object') delete n[l].imageAlt; });
        n.imagePending = true; n.imageNote = 'Sawirka waa la diiday (maamul): sawir kale geli.';
      }, 'sawirka waa la diiday', el); } }) : null,
      h('button', { class: 'btn small', type: 'button', text: a.image ? 'Replace photo' : 'Find a photo', onclick: function () { I().searchModal(a, function (res) { I().savePick(a, res).then(function () { render(el); }); }); } }));
    var approve = h('button', { class: 'btn primary', type: 'button', text: 'Approve & publish', onclick: function () { approveDraft(a, el); } });
    var reject = h('button', { class: 'btn', type: 'button', text: 'Reject draft', onclick: function () { if (!confirm('Reject this draft? It stays in the files as a rejected draft and is never published.')) return;
      saveArticle(a, function (n) { n.heldBy = 'sports-rejected'; n.published = false; n.sportsDesk = Object.assign({}, n.sportsDesk, { rejectedAt: C().nowMogadishu(), rejectedBy: (W().me() || {}).login }); }, 'qabyo la diiday', el); } });
    var cl = CLAIM[sd.claim] || CLAIM.reported;
    return h('div', { class: 'card', style: 'margin-bottom:14px' },
      h('div', { style: 'display:flex;gap:16px;flex-wrap:wrap' },
        h('div', null, img, a.image ? h('small', { class: 'hint', style: 'display:block;max-width:220px', text: [a.imageCredit, a.imageLicense || rights.license, rights.status].filter(Boolean).join(' · ') }) : null, photoActs),
        h('div', { style: 'flex:1;min-width:260px' },
          h('div', { class: 'chips', style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px' }, chip(cl[0], cl[1]), (a.sportsCategories || x.cats || []).slice(0, 3).map(function (c) { return chip('info', catName(c)); }), sd.readyToPublish ? chip('ok', 'Every check passed') : chip('warn', 'Check before publishing')),
          h('h3', { text: a.title, style: 'margin:4px 0' }), h('p', { text: a.summary }),
          h('details', null, h('summary', { text: 'Read the full Somali text' }), h('div', { style: 'white-space:pre-wrap;margin-top:8px', text: a.body || '' })),
          checks,
          h('small', { class: 'hint', text: 'Internal source: ' + (sd.source || a.source || '') + ' · original time ' + when(sd.originalPublishedAt) + ' · collected ' + when(sd.collectedAt) + ' · drafted ' + when(sd.draftedAt) + ' by ' + (sd.writer || 'the news task') }),
          h('div', { class: 'row', style: 'gap:8px;margin-top:10px;flex-wrap:wrap' }, approve, reject, h('a', { class: 'btn', href: '#articles?edit=' + encodeURIComponent(a.id), text: 'Edit in the editor' }), h('a', { class: 'btn', href: x.url, target: '_blank', rel: 'noopener noreferrer', text: 'Original (internal)' })))));
  }
  function base(a) { var n = JSON.parse(JSON.stringify(a)); Object.keys(n).forEach(function (k) { if (k.charAt(0) === '_') delete n[k]; }); return n; }
  function saveArticle(a, mutate, msg, el) {
    var n = base(a); mutate(n);
    return C().commitFiles([{ path: a._file || 'data/news/' + a.id + '.json', text: C().json2(n), expect: a._sha }], 'Maamul (Sports Desk): ' + msg + ' "' + a.id + '"')
      .then(function () { C().toast('Saved.'); return C().load(true); }).then(function () { render(el); }).catch(function (e) { C().toast(e.message, true); });
  }
  function approveDraft(a, el) {
    var n = base(a), sd = n.sportsDesk = Object.assign({}, n.sportsDesk), me = (W().me() || {}).login || 'owner', now = C().nowMogadishu();
    var photo = !!(n.image && !n.imagePending);
    var failed = Object.keys(sd.checks || {}).filter(function (k2) { return !sd.checks[k2].ok && k2 !== 'nineLanguages' && k2 !== 'verifiedPhoto'; });
    if (failed.length && !confirm('These checks did not pass: ' + failed.map(function (k2) { return CHECKNAME[k2] + ' (' + sd.checks[k2].detail + ')'; }).join('; ') + '. Publish anyway? (You can fix the text first with “Edit in the editor”.)')) return;
    if (sd.claim === 'rumour' && !confirm('This is a transfer RUMOUR. It is published with the “Xan:” (Rumour) label and says the clubs have not confirmed it. Continue?')) return;
    if (!confirm(photo ? 'Publish this story now? It goes live in 2–5 minutes.' : 'This draft has no verified photo, so it cannot go live yet (no photo, no publication). Approve it now? It goes live as soon as a photo is added.')) return;
    sd.approvedAt = now; sd.approvedBy = me;
    delete n.heldBy; delete n.heldAt;
    if (photo) { n.published = true; delete n.imagePending; delete n.imageNote; sd.publishedAt = now; }
    else { n.published = false; n.imagePending = true; n.imageNote = n.imageNote || 'Waa la ansixiyay (Sports Desk): wuxuu sugayaa sawir sax ah.'; }
    var todo = C().langsToDo ? C().langsToDo(n, false) : [];
    C().toast(photo ? 'Publishing…' : 'Saving…');
    (todo.length ? C().trStatus().then(function (on) { return on ? C().translateArticle(n, todo) : null; }) : Promise.resolve()).then(function () {
      return C().commitFiles([{ path: a._file || 'data/news/' + a.id + '.json', text: C().json2(n), expect: a._sha }], 'Maamul (Sports Desk): ' + (photo ? 'la daabacay' : 'la ansixiyay, sugaya sawir') + ' "' + a.id + '"');
    }).then(function (cm) {
      if (photo) C().track('Sports Desk: published', cm, { id: n.id, expect: 'present', title: n.title, image: n.image }, C().articleUrl(n.id));
      else C().toast('Approved. It waits in “Waiting for photo” until a photo is added.');
      var x = S.data.queue.find(function (q) { return q.art === a.id; }); if (x) x.st = photo ? 'published' : 'approved';
      return C().load(true).then(function () { draw(el); });
    }).catch(function (e) { C().toast(e.message, true); });
  }

  // ------------------------------------------------------------------ sources
  function drawSources(body, el) {
    var D = S.data, st = {}, rep = {};
    ((D.status || {}).sources || []).forEach(function (s) { st[s.id] = s; });
    ((D.report || {}).sources || []).forEach(function (s) { rep[s.id] = s; });
    body.append(h('p', { class: 'sub', text: 'Each source is read only through the official feeds it publishes (RSS / news sitemaps), with its robots.txt respected: headline, link and time only. A source that blocks automated readers or has no feed is never worked around; it is tested again every 6 hours and connects by itself if a feed appears. ' + (D.report ? 'Full test of every feed: ' + when(D.report.checkedAt) + ' (' + D.report.summary + ').' : '') }));
    var t = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Source', 'Status', 'Last successful collection', 'Collected (24 h / total)', 'In the queue', 'Notes', 'On'].map(function (x) { return h('th', { text: x }); }))));
    var tb = h('tbody'); t.append(tb);
    (D.cfg.sources || []).forEach(function (s) {
      var x = st[s.id] || {}, r = rep[s.id] || {}, code = s.enabled === false ? 'disabled' : (x.status || r.status || 'not tested'), sc = STATUS[code] || ['', code];
      var on = h('input', { type: 'checkbox', 'aria-label': 'Collect ' + s.name }); on.checked = s.enabled !== false;
      on.onchange = function () { saveCfg(function (c) { c.sources.forEach(function (y) { if (y.id === s.id) y.enabled = on.checked; }); }, s.name + (on.checked ? ' waa la shiday' : ' waa la damiyay')).then(function () { draw(el); }); };
      var feeds = x.workingFeeds || r.workingFeeds || [];
      tb.append(h('tr', null,
        h('td', null, h('b', { text: s.name }), h('br'), h('small', { class: 'hint', text: s.group })),
        h('td', null, chip(sc[0], sc[1]), h('br'), h('small', { class: 'hint', text: feeds.length ? feeds.length + ' feed' + (feeds.length > 1 ? 's' : '') : '' })),
        h('td', { text: x.lastSuccessAt ? ago(x.lastSuccessAt) : '—', title: x.lastSuccessAt ? when(x.lastSuccessAt) : '' }),
        h('td', { text: (x.collected24h || 0) + ' / ' + (x.collectedTotal || 0) }),
        h('td', { text: String(x.inQueue || 0) }),
        h('td', null, h('small', { text: (x.needs || r.needs || '') + (x.lastError && code !== 'operational' ? ' Last error: ' + x.lastError : '') })),
        h('td', null, on)));
    });
    body.append(h('div', { class: 'card tablewrap big' }, t));
  }

  // ------------------------------------------------------------------ categories
  function drawCategories(body, el) {
    var D = S.data, cnt = (D.status || {}).categories || {};
    body.append(h('p', { class: 'sub', text: 'Every collected story is filed automatically in these categories (from its headline, summary, source and section). Each category also has its own page on the website (wararka/<address>/) once it has 3 published stories. Switch a category off to stop filing stories in it; edit the keywords (separated by |) to change what belongs in it.' }));
    var rows = [];
    var t = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Category', 'Somali name', 'Stories in the queue', 'Keywords', 'On'].map(function (x) { return h('th', { text: x }); }))));
    var tb = h('tbody'); t.append(tb);
    (D.cfg.categories || []).forEach(function (c) {
      var so = C().inp(c.so), kw = C().inp(c.keywords || ''), on = h('input', { type: 'checkbox' }); on.checked = c.enabled !== false;
      rows.push({ c: c, so: so, kw: kw, on: on });
      tb.append(h('tr', null, h('td', null, h('b', { text: c.en }), h('br'), h('small', { class: 'hint', text: 'wararka/' + c.slug + '/' })), h('td', null, so), h('td', { text: String(cnt[c.slug] || 0) }), h('td', null, kw), h('td', null, on)));
    });
    var save = h('button', { class: 'btn primary', type: 'button', text: 'Save categories', onclick: function () {
      for (var i = 0; i < rows.length; i++) { try { new RegExp(rows[i].kw.value, 'i'); } catch (e) { return C().toast('Keywords of ' + rows[i].c.en + ' are not valid: ' + e.message, true); } }
      saveCfg(function (cfg) { cfg.categories.forEach(function (c) { var r = rows.find(function (x) { return x.c.slug === c.slug; }); if (r) { c.so = r.so.value.trim() || c.so; c.keywords = r.kw.value.trim(); c.enabled = r.on.checked; } }); }, 'qaybaha ciyaaraha');
    } });
    body.append(h('div', { class: 'card tablewrap big' }, t), h('p', null, save));
  }

  // ------------------------------------------------------------------ settings
  function drawSettings(body, el) {
    var s = Object.assign({}, S.data.cfg.settings || {}), w = (S.data.status || {}).writer || {};
    var collect = check(s.collect !== false, 'Collect new stories every 5 minutes');
    var ad = C().sel(s.autoDraft || 'off', [['off', 'Only when I ask (Write Somali draft)'], ['breaking', 'Also write breaking news automatically (as drafts for my approval)']]);
    var per = C().inp(s.draftsPerDay == null ? 8 : s.draftsPerDay, { type: 'number', min: 0, max: 40 });
    var usd = C().inp(s.usdPerDay == null ? 3 : s.usdPerDay, { type: 'number', min: 0, max: 50, step: '0.5' });
    var ap = check(s.autoPublish === true, 'Publish automatically when every quality check passes');
    var save = h('button', { class: 'btn primary', type: 'button', text: 'Save settings', onclick: function () {
      var on = ap.querySelector('input').checked;
      if (on && !(S.data.cfg.settings || {}).autoPublish && !confirm('Switch automatic publishing on? From now on, a Sports Desk draft goes live WITHOUT your approval when ALL checks pass: confirmed news (no rumours), two sources or an official source, the full article standard, no other outlet named, all 9 languages and a verified free-licence photo. Everything else still waits for you.')) return;
      saveCfg(function (c) { Object.assign(c.settings, { collect: collect.querySelector('input').checked, autoDraft: ad.value, draftsPerDay: Math.max(0, parseInt(per.value, 10) || 0), usdPerDay: Math.max(0, parseFloat(usd.value) || 0), autoPublish: on }); }, 'dejinta').then(function () { draw(el); });
    } });
    body.append(h('div', { class: 'grid cols-2' },
      h('div', { class: 'card' }, h('h3', { text: 'Collection and drafts' }), collect,
        C().field('Somali drafts', ad, 'A draft is always written in Wartabiye TV’s own words after the facts are checked in a second source, in Somali and the 8 other languages.'),
        C().field('Automatic breaking-news drafts per day (at most)', per),
        C().field('Daily spending limit for the Claude API writer (US$)', usd, 'Used only when the ANTHROPIC_API_KEY secret works (now: ' + (w.api || 'unknown') + (w.usdToday ? ', $' + w.usdToday + ' today' : '') + '). Otherwise the hourly news run writes the drafts at no extra cost.')),
      h('div', { class: 'card' }, h('h3', { text: 'Automatic publishing' }), ap,
        h('p', { class: 'sub', text: 'Off by default: you approve every story. When on, a draft is published only if ALL of these pass (they are shown on every draft): confirmed news, never a report or rumour; two sources or an official source; the article standard; Wartabiye TV credit only; all 9 languages; a verified free-licence photo of the right subject.' }))),
      h('p', null, save));
  }

  window.WTV_VIEWS = window.WTV_VIEWS || {};
  window.WTV_VIEWS.sportsdesk = render;
  window.WTV_DESK = { render: render };
})();
