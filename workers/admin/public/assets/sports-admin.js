// Wartabiye TV admin: Sports News -> "Fetch Sports News & Free Images".
// The sports news itself is fetched, checked in two sources and written in Somali (with the eight translations) by the
// news automation (tools/news_task_prompt.md, tools/sports_writer.py); a story without a legal photo waits as a draft
// in "Sugaya sawir". This screen reloads those drafts from the repository, finds a free-licence photo for each one
// (Wikipedia lead photo, Wikimedia Commons, Openverse; never Getty, Reuters, AP, AFP, BBC, Sky or ESPN photos), lets the
// owner preview and swap it, and publishes every chosen story in ONE commit (one publish run, no 403/502 from many
// commits). Identity rule (owner, 29 Nov 2026): a photo is offered automatically only when its own title or caption
// names the story's subject; anything else stays for the owner to choose by hand.
(function () {
  'use strict';
  var C = function () { return window.WTV_C; };
  var I = function () { return window.WTV_IMG; };
  var W = function () { return window.WTV; };
  var h = function () { return W().h.apply(null, arguments); };
  var DAYS = 7, MAX = 30;
  // the photo's caption in every language: "<subject>, file photo" (the subject is a name, the same in every language)
  var ALT = { so: '{s}, sawir hore', en: '{s}, file photo', ar: '{s}، صورة أرشيفية', fr: "{s}, photo d'archives", nl: '{s}, archieffoto',
    it: "{s}, foto d'archivio", de: '{s}, Archivbild', tr: '{s}, arşiv fotoğrafı', es: '{s}, foto de archivo' };
  var STOP = /^(the|a|an|in|on|at|of|for|and|after|before|with|as|to|from|by|vs|v|how|why|what|who|is|are|was|be|his|her|their|new|first|second|third|fc|var)$/i;

  function fold(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  // names in the English headline: runs of capitalised words ("Erling Haaland", "Paris Saint-Germain", "PSG")
  function subjects(a) {
    var t = String((a.en && a.en.title) || '').replace(/[“”"'’‘:;,.!?()]/g, ' | ');   // punctuation ends a name
    var out = [], run = [];
    t.split(/\s+/).concat(['']).forEach(function (w, i) {
      if (/^[A-ZÀ-Þ][\wÀ-ÿ-]*$/.test(w) && !(STOP.test(w) && !run.length)) run.push(w);
      else { if (run.length) out.push(run.join(' ')); run = []; }
    });
    // headline order: the main subject comes first ("PSG beat Paris FC" -> PSG, never the beaten team first). The
    // competition is left out: a league logo, trophy or crowd photo is never the photo of a story (owner, 29 Nov 2026)
    var comp = fold(a.competition);
    out = out.filter(function (x) { return x.length > 2 && !/^\d/.test(x) && !(comp && comp.indexOf(fold(x)) >= 0); });
    return out.filter(function (x, i) { return out.indexOf(x) === i; }).slice(0, 3);
  }
  // the candidate's own title / caption must name the subject (every word of it)
  function names(c, subject) {
    var own = ' ' + fold([c.title, c.provider === 'openverse' ? '' : c.description].join(' ')) + ' ';
    return fold(subject).split(' ').every(function (w) { return own.indexOf(' ' + w + ' ') >= 0; });
  }
  function usable(a, c) {
    var st = I().statusOf({ sourceType: c.sourceType || 'web', pageUrl: c.pageUrl, photographer: c.author, license: c.license, licenseUrl: c.licenseUrl });
    return (st === 'VERIFIED' || st === 'ATTRIBUTION_REQUIRED') && !I().conflicts(a.id, null, null, [c.pageUrl, c.directUrl]).length ? st : null;
  }
  function search(q, provider) {
    return fetch('/api/images/search?' + new URLSearchParams({ q: q, provider: provider }), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); }).then(function (j) { return j.results || []; }, function () { return []; });
  }
  // candidates for one story: for each subject, Wikipedia lead photo -> Commons -> Openverse; stop at the first subject
  // that gives photos naming it
  function find(a) {
    var subs = subjects(a), found = [];
    var chain = Promise.resolve();
    subs.forEach(function (s) {
      ['wikipedia', 'commons', 'openverse'].forEach(function (p) {
        chain = chain.then(function () {
          if (found.length >= 3) return;
          return search(s, p).then(function (res) {
            res.forEach(function (c) {
              var st = usable(a, c);
              if (st && names(c, s) && !found.some(function (x) { return x.directUrl === c.directUrl || x.pageUrl === c.pageUrl; })) { c._st = st; c._subject = s; c._q = s; found.push(c); }
            });
          });
        });
      });
    });
    return chain.then(function () { return { subjects: subs, cands: found }; });
  }

  function pending() {
    var since = Date.now() - DAYS * 86400e3;
    return C().store().articles.filter(function (a) {
      return a.section === 'sports' && a.published === false && a.imagePending && !a._partial && Date.parse(a.publishedAt || 0) > since;
    }).slice(0, MAX);
  }

  // ------------------------------------------------------------------ the screen
  function open(after) {
    var body = h('div', { class: 'sportsfetch' }), list = h('div', { class: 'imgrows' }), info = h('p', { class: 'sub' });
    var rows = [];
    var pub = h('button', { class: 'btn primary', type: 'button', text: 'Publish the chosen stories (one commit)', disabled: '', onclick: function () { publish(rows, m, after); } });
    body.append(info, list);
    var m = C().modal('Fetch Sports News & Free Images', body, [pub]);
    list.append(C().loadingBox('Reading the newest sports stories from the website files…'));
    C().load(true).then(function () { return C().ensurePeriod ? C().ensurePeriod(DAYS) : null; }).then(function () { return I().loadExtra(true); }).then(function () {
      var arts = pending();
      list.innerHTML = '';
      info.textContent = arts.length + ' sports ' + (arts.length === 1 ? 'story waits' : 'stories wait') + ' for a photo (last ' + DAYS + ' days). Photos come only from Wikipedia / Wikimedia Commons and Openverse with a free licence (CC0, CC BY, CC BY-SA, public domain); the credit is shown under the photo. A photo is picked automatically only when its own caption names the player, club or venue: check every one before publishing.';
      if (!arts.length) { list.append(h('div', { class: 'empty', text: 'No sports story is waiting for a photo. New stories arrive from the news automation; press this button again later.' })); return; }
      arts.forEach(function (a) { var r = { a: a, cands: [], i: 0, pick: null, on: false }; rows.push(r); list.append(r.el = h('div', { class: 'ir' })); draw(r); });
      // one story at a time, so the photo providers are not flooded (Commons answers HTTP 429 to bursts)
      return rows.reduce(function (p, r) {
        return p.then(function () {
          r.busy = true; draw(r);
          return find(r.a).then(function (res) {
            r.busy = false; r.subjects = res.subjects; r.cands = res.cands; r.on = !!res.cands.length && r.a.heldBy !== 'photo-check'; draw(r); refresh();
          });
        });
      }, Promise.resolve());
    }).catch(function (e) { list.innerHTML = ''; list.append(W().errBox(e)); });
    function refresh() {
      var n = rows.filter(function (r) { return r.on && (r.pick || r.cands[r.i]); }).length;
      pub.textContent = n ? 'Publish ' + n + ' ' + (n === 1 ? 'story' : 'stories') + ' (one commit)' : 'Publish the chosen stories (one commit)';
      if (n) pub.removeAttribute('disabled'); else pub.setAttribute('disabled', '');
    }
    function draw(r) {
      var a = r.a, c = r.pick ? null : r.cands[r.i], el = r.el;
      el.innerHTML = '';
      var img = r.pick ? h('img', { src: r.pick.url, alt: '' }) : c ? h('img', { src: c.thumb || c.directUrl, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }) : h('div', { class: 'noimg', text: r.busy ? 'Searching…' : 'No photo' });
      var subj = r.pick ? (r.pickSubject || '') : c ? c._subject : (r.subjects || [])[0] || '';
      if (!r.alt || r.altFor !== subj) { r.alt = subj ? ALT.so.replace('{s}', subj) : ''; r.altFor = subj; }
      var alt = C().inp(r.alt, { 'aria-label': 'Photo caption (Somali)' }); alt.addEventListener('input', function () { r.alt = alt.value; });
      var box = h('input', { type: 'checkbox', 'aria-label': 'Publish this story' }); box.checked = r.on; if (!c && !r.pick) box.disabled = true;
      box.addEventListener('change', function () { r.on = box.checked; refresh(); });
      var meta = h('div', { class: 'ir-m' }, h('b', { text: a.title }),
        h('div', { class: 'ir-c' }, a.competition ? h('span', { class: 'chip', text: a.competition }) : null, h('span', { class: 'chip st-draft', text: 'Waiting for photo' }),
          a.heldBy === 'photo-check' ? h('span', { class: 'chip warn', title: 'An earlier photo showed the wrong person: check this one carefully', text: 'Held by photo check' }) : null,
          c ? I().chipFor(c._st) : null),
        c ? h('small', null, 'Photo: ', /^https:/.test(c.pageUrl) ? h('a', { href: c.pageUrl, target: '_blank', rel: 'noopener', text: c.source || 'source' }) : c.source, c.author ? ' · ' + c.author : '', c.license ? ' · ' + c.license : '', ' · ' + (c.title || '').slice(0, 80)) : null,
        r.pick ? h('small', { text: 'Photo chosen by hand: ' + (r.pick.rights.source || '') + (r.pick.rights.photographer ? ' · ' + r.pick.rights.photographer : '') + ' · ' + (r.pick.rights.license || '') }) : null,
        !c && !r.pick && !r.busy ? h('small', { class: 'hint warnt', text: 'No free photo whose caption names ' + ((r.subjects || []).join(', ') || 'the story’s subject') + '. Use “Search” or upload one in Articles.' }) : null,
        (c || r.pick) ? C().field('Photo caption (Somali; the 8 translations follow it)', alt) : null);
      var acts = h('div', { class: 'ir-a' },
        h('label', { class: 'row', style: 'gap:6px' }, box, h('span', { text: 'Publish' })),
        r.cands.length > 1 && !r.pick ? h('button', { class: 'btn small', type: 'button', text: 'Swap photo (' + (r.i + 1) + '/' + r.cands.length + ')', onclick: function () { r.i = (r.i + 1) % r.cands.length; draw(r); } }) : null,
        h('button', { class: 'btn small', type: 'button', text: 'Search', onclick: function () {
          I().searchModal(a, function (res) { r.pick = res; r.pickSubject = res.fields.imageAlt; r.alt = res.fields.imageAlt; r.altFor = r.pickSubject; r.on = true; draw(r); refresh(); });
        } }),
        h('a', { class: 'btn small', href: '#articles?edit=' + encodeURIComponent(a.id), text: 'Open', onclick: function () { m.remove(); } }));
      el.append(h('div', { class: 'ir-img' }, img), meta, acts);
    }
  }

  // ------------------------------------------------------------------ publishing: every chosen story in ONE commit
  function sha256(bytes) { return crypto.subtle.digest('SHA-256', bytes).then(function (d) { return Array.from(new Uint8Array(d)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }); }
  function dhashOf(url) {
    return new Promise(function (res) {
      var im = new Image(); im.onload = function () {
        var c = document.createElement('canvas'); c.width = 17; c.height = 16; var g = c.getContext('2d'); g.drawImage(im, 0, 0, 17, 16);
        var d = g.getImageData(0, 0, 17, 16).data, px = [];
        for (var i = 0; i < d.length; i += 4) px.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        var bits = ''; for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) bits += px[y * 17 + x] > px[y * 17 + x + 1] ? '1' : '0';
        var hex = ''; for (var k = 0; k < 256; k += 4) hex += parseInt(bits.slice(k, k + 4), 2).toString(16); res(hex);
      }; im.onerror = function () { res(null); }; im.src = url;
    });
  }
  function clean(o) { Object.keys(o).forEach(function (k) { if (o[k] == null || o[k] === '') delete o[k]; }); return o; }
  // download the automatically found photo and build the same record as "Search for another" in Image sources
  function prepare(r) {
    if (r.pick) return Promise.resolve(r.pick);
    var a = r.a, c = r.cands[r.i];
    return fetch('/api/images/fetch?url=' + encodeURIComponent(c.directUrl), { credentials: 'same-origin' }).then(function (res) {
      if (!res.ok) return res.json().then(function (j) { throw new Error(j.error || 'download failed'); });
      return res.blob();
    }).then(function (blob) {
      return blob.arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), url = URL.createObjectURL(blob);
        return Promise.all([sha256(bytes), dhashOf(url)]).then(function (x) {
          var sh = x[0], dh = x[1], cf = I().conflicts(a.id, sh, dh, [c.pageUrl, c.directUrl]);
          if (cf.length) throw new Error('the photo is already used by “' + (cf[0].title || cf[0].article) + '”');
          var ext = /png/.test(blob.type) ? 'png' : /webp/.test(blob.type) ? 'webp' : 'jpg', now = C().nowMogadishu(), me = (W().me() || {}).login || 'owner';
          var rights = clean({ source: c.source, sourceType: c.sourceType, provider: c.provider, directUrl: c.directUrl, pageUrl: c.pageUrl, photographer: c.author, license: c.license, licenseUrl: c.licenseUrl,
            retrievedAt: now, imageDate: c.date ? String(c.date).slice(0, 20) : null, searchQuery: c._q, selectedBy: 'admin-sports', sha256: sh, dhash: dh, status: c._st,
            attributionRequired: c._st === 'ATTRIBUTION_REQUIRED', commercialUse: true, modification: true, approval: 'approved', approvedAt: now, approvedBy: me });
          return { bytes: bytes, url: url, path: 'img/news/' + a.id + '-' + sh.slice(0, 8) + '.' + ext, rights: rights,
            fields: { imageCredit: c.author ? c.author + ' / ' + c.source : c.source, imageLicense: c.license, imageSourceUrl: c.pageUrl, imageKind: 'illustrative' } };
        });
      });
    });
  }
  function publish(rows, m, after) {
    var chosen = rows.filter(function (r) { return r.on && (r.pick || r.cands[r.i]); });
    if (!chosen.length) return;
    var noAlt = chosen.filter(function (r) { return !String(r.alt || '').trim(); });
    if (noAlt.length) return C().toast('Write a Somali photo caption for: ' + noAlt[0].a.title, true);
    if (!confirm('Publish ' + chosen.length + ' sports ' + (chosen.length === 1 ? 'story' : 'stories') + ' with these photos? Everything is saved in one commit and goes live in 2–5 minutes.')) return;
    var changes = [], done = [], failed = [], shas = {};
    C().toast('Preparing ' + chosen.length + ' photos and translations…');
    var translating = C().trStatus ? C().trStatus() : Promise.resolve(false);
    chosen.reduce(function (p, r) {
      return p.then(function () {
        return prepare(r).then(function (res) {
          if (shas[res.rights.sha256]) throw new Error('the same photo is chosen for two stories');
          shas[res.rights.sha256] = 1;
          var a = r.a, n = JSON.parse(JSON.stringify(a)), subj = r.altFor || '';
          Object.keys(n).forEach(function (k) { if (k.charAt(0) === '_') delete n[k]; });
          var prev = (a.imageRights && a.imageRights.history) || [];
          n.imageRights = Object.assign({}, res.rights, { history: prev.slice(-19) });
          Object.assign(n, res.fields, { image: res.path, imageAlt: String(r.alt).trim(), published: true });
          ['imagePending', 'imageNote', 'heldBy'].forEach(function (k) { delete n[k]; });
          // the caption in the 8 languages: the same subject with "file photo" (only when the Somali caption is the default)
          var std = subj && n.imageAlt === ALT.so.replace('{s}', subj);
          ['en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es'].forEach(function (l) { if (n[l] && typeof n[l] === 'object') { if (std) n[l].imageAlt = ALT[l].replace('{s}', subj); else delete n[l].imageAlt; } });
          // every published story in all 9 languages: missing ones are translated here (Workers AI) when available
          var todo = C().langsToDo ? C().langsToDo(n, false) : [];
          return (todo.length ? translating.then(function (on) { return on ? C().translateArticle(n, todo) : null; }) : Promise.resolve()).then(function () {
            changes.push({ path: res.path, bytes: res.bytes, expect: null }, { path: a._file || 'data/news/' + a.id + '.json', text: C().json2(n), expect: a._sha });
            done.push(n);
          });
        }).catch(function (e) { failed.push(r.a.title + ': ' + e.message); });
      });
    }, Promise.resolve()).then(function () {
      if (!done.length) throw new Error('Nothing could be prepared. ' + failed.join(' · '));
      return C().commitFiles(changes, 'Ciyaaraha: ' + done.length + ' war oo sawir bilaash ah leh ayaa la daabacay (maamul, hal commit)');
    }).then(function (cm) {
      C().track('Sports: ' + done.length + ' stories published', cm, { id: done[0].id, expect: 'present', title: done[0].title, image: done[0].image }, C().articleUrl(done[0].id));
      m.remove();
      C().toast(done.length + ' sports ' + (done.length === 1 ? 'story' : 'stories') + ' saved in one commit. Publishing now.' + (failed.length ? ' Not published: ' + failed.join(' · ') : ''), !!failed.length);
      return C().load(true).then(function () { if (after) after(); });
    }).catch(function (e) { C().toast(e.message, true); });
  }

  window.WTV_SPORTS = { open: open, subjects: subjects, names: names };
})();
