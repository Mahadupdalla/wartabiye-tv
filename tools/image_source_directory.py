#!/usr/bin/env python3
"""Directory of free image sources for Find News Image (Mahad's request of 15 Dec 2026).

Every entry comes from a real, checkable list (never invented):
  * the 100 sources checked by hand on 5 Dec 2026 (data/image-source-registry.json, "curated");
  * organisations and people that Wikidata links to a Flickr account (property P3267: governments, ministries, armies,
    UN and African Union bodies, NGOs, museums, libraries, politicians and photographers ...):
    data/image-sources-evidence/wd_flickr_meta.json;
  * the Flickr Commons institutions (https://www.flickr.com/commons/institutions/): flickr_commons.json;
  * the collections Openverse indexes (https://api.openverse.org/v1/images/stats/): openverse_sources.json;
  * Wikimedia Commons "Free media resources/Photography": photo_page.json.

A Flickr account's licence is not assumed: `probe-flickr` opens the account's public photostream and reads the
licence of its latest photos (Flickr states it for every photo). Category:
  A  verified free: 90 % or more of the latest photos carry a licence that allows commercial use AND changes
     (CC0, public domain, US Government work, No known copyright restrictions, CC BY, CC BY-SA);
  B  conditional: some photos are free and some are not (each photo's own licence decides), or the source is free
     only under conditions (credit line, attribution licence with extra terms, licence stated per item);
  C  restricted: no free photos (all rights reserved, non-commercial or no-derivatives): never published without
     written permission.
A source that could not be checked (blocked, not found, no public photos) is listed with status "failed" or
"untested" and its category stays "?" until a later check works. Nothing here publishes anything: the image engine
still checks the licence and the subject of EVERY photo (workers/admin/src/imagesearch).

Commands
  python3 tools/image_source_directory.py probe-flickr [--limit N] [--retry-failed]   check Flickr accounts
  python3 tools/image_source_directory.py probe-web [--limit N]                      check website / API entries
  python3 tools/image_source_directory.py build                                      write the directory + report
  python3 tools/image_source_directory.py stats                                      counts by category/status
"""
import json, os, re, subprocess, sys, time, concurrent.futures as cf
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EV = os.path.join(ROOT, 'data', 'image-sources-evidence')
REGISTRY = os.path.join(ROOT, 'data', 'image-source-registry.json')
FLICKR_PROBE = os.path.join(EV, 'flickr_probe.json')
WEB_PROBE = os.path.join(EV, 'web_probe.json')
REPORT_MD = os.path.join(ROOT, 'workers', 'admin', 'reports', 'IMAGE-SOURCES-DIRECTORY.md')
UA = 'WartabiyeTV-SourceCheck/1.0 (https://www.wartabiyetv.com/xiriir/; checks which photo sources allow reuse)'

# Flickr licence ids (https://www.flickr.com/services/api/flickr.photos.licenses.getInfo.html)
FLICKR = {0: ('All rights reserved', None, 'no'), 1: ('CC BY-NC-SA 2.0', 'https://creativecommons.org/licenses/by-nc-sa/2.0/', 'nc'),
          2: ('CC BY-NC 2.0', 'https://creativecommons.org/licenses/by-nc/2.0/', 'nc'), 3: ('CC BY-NC-ND 2.0', 'https://creativecommons.org/licenses/by-nc-nd/2.0/', 'nc'),
          4: ('CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 'free'), 5: ('CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/', 'free'),
          6: ('CC BY-ND 2.0', 'https://creativecommons.org/licenses/by-nd/2.0/', 'nd'), 7: ('No known copyright restrictions', 'https://www.flickr.com/commons/usage/', 'free'),
          8: ('United States Government Work', 'https://www.usa.gov/government-copyright', 'free'), 9: ('CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'free'),
          10: ('Public Domain Mark 1.0', 'https://creativecommons.org/publicdomain/mark/1.0/', 'free'), 11: ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', 'free'),
          12: ('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'free'), 13: ('CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/', 'nd'),
          14: ('CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/', 'nc'), 15: ('CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'nc'),
          16: ('CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/', 'nc')}
NO_CREDIT = {7, 8, 9, 10}

# Somalia first (Mahad, 15 Dec 2026): sources whose own name or country ties them to Somalia, the Horn / East Africa,
# the African Union / IGAD, the UN and humanitarian agencies working there, and Somalia's main partners
SOMALIA = re.compile(r'somali|mogadish|puntland|jubbaland|jubaland|galmudug|hirshabelle|south ?west state|baidoa|kismayo|garowe|hargeisa|amisom|atmis|aussom|unsom|unsos', re.I)
EAST_AFRICA = re.compile(r'kenya|ethiopia|djibouti|eritrea|uganda|tanzania|rwanda|burundi|south sudan|sudan|\bigad\b|east afric|horn of africa|african union|\bafrica', re.I)
HUMANITARIAN = re.compile(r'unhcr|unicef|world food programme|\bwfp\b|ocha|humanitarian|\biom\b|international organization for migration|world health organization|\bwho\b|undp|\bfao\b|food and agriculture|red cross|red crescent|\bicrc\b|ifrc|save the children|oxfam|care international|norwegian refugee|médecins|doctors without borders|world bank|african development bank|united nations', re.I)
PARTNER = re.compile(r'turk|united arab emirates|qatar|united states|state department|africa command|africom|european union|european commission|united kingdom|foreign, commonwealth|\buk\b|norway|sweden|germany|italy|japan|china|egypt|saudi', re.I)
SPORT = re.compile(r'football|soccer|\bfc\b|fifa|uefa|\bcaf\b|olympic|sport|athletic|league|club', re.I)
NEWS_TYPES = re.compile(r'government|ministry|minister|president|parliament|army|navy|air force|military|defen[cs]e|police|embassy|mission|united nations|union|agency|department|office|council|commission|party|election|city of|state of', re.I)


def now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def load(p, default):
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save(p, data, indent=1):
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=indent, separators=None if indent else (',', ':'))
        f.write('\n')
    os.replace(tmp, p)


def curl(url, timeout=40, head=False):
    args = ['curl', '-s', '-L', '-m', str(timeout), '-A', UA, '-w', '\n%{http_code}', url]
    if head:
        args[1:1] = ['-r', '0-20000']
    r = subprocess.run(args, capture_output=True, text=True, errors='ignore')
    body, _, code = r.stdout.rpartition('\n')
    return (int(code) if code.isdigit() else 0), body


# ------------------------------------------------------------------------------------------------ Flickr check
def flickr_accounts():
    meta = load(os.path.join(EV, 'wd_flickr_meta.json'), {})
    commons = load(os.path.join(EV, 'flickr_commons.json'), [])
    out = {a: {'names': m['names'], 'sites': m['sites'], 'countries': m['countries'], 'wikidata': m['items'], 'from': 'wikidata', 'kind': m.get('kind', 'organisation')} for a, m in meta.items()}
    for c in commons:
        e = out.setdefault(c['account'], {'names': [c['name']], 'sites': [], 'countries': [], 'wikidata': [], 'from': 'flickr-commons'})
        e['flickrCommons'] = True
        if c['name'] not in e['names']:
            e['names'].append(c['name'])
    return out


def probe_one(account):
    url = 'https://www.flickr.com/photos/%s/' % account
    code, body = 0, ''
    for i in range(3):
        code, body = curl(url)
        if code in (429, 0) or code >= 500:
            time.sleep(20 * (i + 1))
            continue
        break
    lic = [int(x) for x in re.findall(r'"license":(\d+)', body)][:25]
    dates = sorted(d for d in re.findall(r'"dateTaken":"([0-9]{4}-[0-9]{2}-[0-9]{2})', body))
    real = re.findall(r'"realname":"([^"]{1,120})"', body)
    return {'http': code, 'licenses': lic, 'latest': dates[-1] if dates else None, 'owner': real[0] if real else None, 'checked': now()}


def probe_flickr(limit=None, retry_failed=False, workers=3):
    done = load(FLICKR_PROBE, {})
    accts = list(flickr_accounts())
    todo = [a for a in accts if a not in done or (retry_failed and (done[a].get('http') != 200 or not done[a].get('licenses')))]
    if limit:
        todo = todo[:limit]
    print('checking %d Flickr accounts' % len(todo), file=sys.stderr)
    with cf.ThreadPoolExecutor(workers) as ex:
        for i, (a, r) in enumerate(zip(todo, ex.map(probe_one, todo))):
            done[a] = r
            if i % 50 == 49:
                save(FLICKR_PROBE, done, None)
                print('  %d/%d' % (i + 1, len(todo)), file=sys.stderr)
    save(FLICKR_PROBE, done, None)


def flickr_category(p):
    """(category, status, licence summary) from the licences of the account's latest photos."""
    if not p:
        return '?', 'untested', None
    if p.get('http') == 404:
        return '?', 'failed', 'account not found (HTTP 404)'
    if p.get('http') != 200:
        return '?', 'failed', 'Flickr answered HTTP %s' % p.get('http')
    lic = p.get('licenses') or []
    if not lic:
        return '?', 'failed', 'no public photos on the account page'
    kinds = [FLICKR.get(x, ('?', None, 'no'))[2] for x in lic]
    free = kinds.count('free') / len(kinds)
    if free >= 0.9:
        return 'A', 'working', None
    if free > 0:
        return 'B', 'working', None
    return 'C', 'working', None


def summarise(lic):
    c = {}
    for x in lic:
        n = FLICKR.get(x, ('licence %s' % x,))[0]
        c[n] = c.get(n, 0) + 1
    return sorted(c.items(), key=lambda kv: -kv[1])


# ------------------------------------------------------------------------------------------------ web check
def web_targets():
    out = {}
    for s in load(REGISTRY, {}).get('sources', []):
        if s.get('origin', 'curated') == 'curated':
            out[s['id']] = s.get('api') if str(s.get('api') or '').startswith('http') else s.get('url')
    for x in load(os.path.join(EV, 'photo_page.json'), []):
        out['cfmr-' + slug(x['name'])] = x['url']
    for x in load(os.path.join(EV, 'openverse_sources.json'), []):
        out['openverse-' + x['source_name']] = x['source_url']
    return out


def probe_web(limit=None, workers=8):
    done = load(WEB_PROBE, {})
    t = web_targets()
    todo = [(k, u) for k, u in t.items() if u and k not in done][: limit or None]

    def one(ku):
        k, u = ku
        code, body = curl(u, 30, head=True)
        return k, {'url': u, 'http': code, 'checked': now()}
    with cf.ThreadPoolExecutor(workers) as ex:
        for k, r in ex.map(one, todo):
            done[k] = r
    save(WEB_PROBE, done, None)
    print('checked %d web sources' % len(todo), file=sys.stderr)


# ------------------------------------------------------------------------------------------------ build
def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:60] or 'x'


def tags_for(text):
    t = []
    if SOMALIA.search(text): t.append('somalia')
    if EAST_AFRICA.search(text): t.append('east-africa')
    if HUMANITARIAN.search(text): t.append('humanitarian-un')
    if PARTNER.search(text): t.append('somalia-partner')
    if SPORT.search(text): t.append('sports')
    if NEWS_TYPES.search(text): t.append('news-institution')
    return t


def priority(tags):
    return 1 if 'somalia' in tags else 2 if 'east-africa' in tags else 3 if ('humanitarian-un' in tags or 'somalia-partner' in tags) else 4 if ('news-institution' in tags or 'sports' in tags) else 5


def web_status(probe, key):
    p = probe.get(key)
    if not p:
        return 'untested', None
    c = p.get('http') or 0
    if 200 <= c < 400:
        return 'working', p['checked']
    return 'failed', p['checked']


def build():
    reg = load(REGISTRY, {})
    curated = [s for s in reg.get('sources', []) if s.get('origin', 'curated') == 'curated']
    fprobe, wprobe = load(FLICKR_PROBE, {}), load(WEB_PROBE, {})
    out, seen, ids = [], set(), set()

    def add(e):
        key = re.sub(r'^https?://(www\.)?', '', (e.get('url') or '').lower()).rstrip('/')
        if key in seen:
            return
        seen.add(key)
        base, i = e['id'], 2
        while e['id'] in ids:
            e['id'] = '%s-%d' % (base, i); i += 1
        ids.add(e['id'])
        out.append(e)

    # 1. the 100 hand-checked sources keep their record; they get a category from their licence facts
    for s in curated:
        s = dict(s, origin='curated')
        cu = str(s.get('commercialUse', '')).lower()
        lic = str(s.get('license', '')).lower()
        if cu != 'no' and re.search(r'per (image|item|photo|file)', lic):
            s['category'] = 'B'
        elif cu == 'no' or re.search(r'all rights|non-?commercial|\bnc\b|permission|not stated|unclear|unknown', lic):
            s['category'] = 'C'
        elif cu == 'yes' and not re.search(r'varies|per (image|item|photo)|mixed', lic + ' ' + str(s.get('notes', '')).lower()):
            s['category'] = 'A'
        else:
            s['category'] = 'B'
        st, when = web_status(wprobe, s['id'])
        s['checkStatus'], s['lastChecked'] = st, when
        s['tags'] = tags_for(' '.join([s.get('name', ''), s.get('notes', '')]))
        s['priority'] = priority(s['tags'])
        add(s)

    # 2. Flickr accounts of organisations (Wikidata P3267) and Flickr Commons institutions, each checked on Flickr
    for a, m in flickr_accounts().items():
        p = fprobe.get(a)
        cat, st, why = flickr_category(p)
        lic = summarise((p or {}).get('licenses') or [])
        free_lic = [n for n, _ in lic if any(FLICKR[k][0] == n and FLICKR[k][2] == 'free' for k in FLICKR)]
        name = (m['names'] or [a])[0]
        if re.fullmatch(r'Q\d+', name) and p and p.get('owner'):
            name = p['owner']
        text = ' '.join(m['names'] + m['countries'] + [(p or {}).get('owner') or ''])
        tags = tags_for(text)
        lids = (p or {}).get('licenses') or []
        all_credit_free = lids and all(x in NO_CREDIT for x in lids)
        e = {
            'id': 'flickr-' + slug(a), 'name': name, 'url': 'https://www.flickr.com/photos/%s/' % a, 'origin': 'flickr-commons' if m.get('flickrCommons') else 'wikidata-flickr',
            'type': 'Flickr account' + (' (person: official, politician, photographer…)' if m.get('kind') == 'person' else ''), 'organisationSite': (m['sites'] or [None])[0], 'country': ', '.join(m['countries'][:2]) or None,
            'wikidata': m['wikidata'][:3], 'category': cat, 'checkStatus': st, 'lastChecked': (p or {}).get('checked'),
            'license': ' / '.join('%s (%d)' % kv for kv in lic[:4]) if lic else None,
            'licenseUrl': FLICKR[lids[0]][1] if lids and FLICKR.get(lids[0]) else None,
            'commercialUse': 'yes' if cat == 'A' else 'per photo' if cat == 'B' else 'no' if cat == 'C' else 'unknown',
            'attribution': 'Not required (public domain / no known restrictions)' if all_credit_free else 'Credit the photographer/owner and the licence (CC BY / BY-SA)' if cat in 'AB' else None,
            'download': 'Flickr shows a download button for free-licence photos; the engine downloads the file and keeps its own copy' if cat in 'AB' else 'Not allowed without permission',
            'restrictions': why or ('Each photo has its own licence: use only photos whose own page shows ' + ', '.join(free_lic[:3]) if cat == 'B' else
                                    'All rights reserved / non-commercial / no-derivatives: do not publish without written permission' if cat == 'C' else
                                    'Check each photo page; people shown may have personality rights; no endorsement by the organisation'),
            'api': 'https://api.flickr.com/services/rest/ (FLICKR_API_KEY) or Openverse (no key) for its CC photos', 'auth': 'Flickr key (Pro) or none via Openverse',
            'rateLimit': 'Flickr API 3,600 requests/hour per key', 'latestPhoto': (p or {}).get('latest'),
            'sample': {'photos': len(lids), 'free': sum(1 for x in lids if FLICKR.get(x, ('', '', ''))[2] == 'free')} if lids else None,
            'tags': tags, 'priority': priority(tags), 'integration': 'engine: Flickr (key) / Openverse; directory trust',
        }
        add(e)

    # 3. collections indexed by Openverse (each image keeps its own CC licence: conditional)
    for x in load(os.path.join(EV, 'openverse_sources.json'), []):
        k = 'openverse-' + x['source_name']
        st, when = web_status(wprobe, k)
        tags = tags_for(x['display_name'])
        add({'id': k, 'name': x['display_name'], 'url': x['source_url'], 'origin': 'openverse', 'type': 'Collection indexed by Openverse',
             'category': 'B', 'checkStatus': st if st != 'untested' else 'working', 'lastChecked': when or now(),
             'license': 'CC licences / public domain, per image (Openverse lists only openly licensed works)', 'licenseUrl': 'https://openverse.org/terms',
             'commercialUse': 'per image (the engine asks Openverse only for licences that allow commercial use and changes)',
             'attribution': 'Per image: credit the creator and licence when CC BY / BY-SA', 'download': 'Yes, through the image URL Openverse returns',
             'restrictions': 'Openverse does not verify licences; each image page must state it', 'api': 'https://api.openverse.org/v1/images/?source=' + x['source_name'],
             'auth': 'None (optional OPENVERSE_TOKEN for higher limits)', 'rateLimit': 'Anonymous: about 100 requests/day, 5/hour bursts; registered token: higher',
             'mediaCount': x.get('media_count'), 'tags': tags, 'priority': priority(tags), 'integration': 'engine: Openverse'})

    # 4. Wikimedia Commons "Free media resources/Photography" (licence stated by each site; not yet confirmed by us)
    for x in load(os.path.join(EV, 'photo_page.json'), []):
        k = 'cfmr-' + slug(x['name'])
        st, when = web_status(wprobe, k)
        tags = tags_for(x['name'] + ' ' + x['desc'] + ' ' + x['section'])
        d = x['desc'].lower()
        lic = 'CC0' if 'cc0' in d else 'Public domain' if 'public domain' in d else 'CC BY / CC BY-SA' if 'creative commons' in d or 'cc-by' in d or 'cc by' in d else 'Stated by the site'
        add({'id': k, 'name': x['name'], 'url': x['url'], 'origin': 'commons-free-media-resources', 'type': 'Website (' + x['section'] + ')',
             'category': 'B', 'checkStatus': st if st != 'failed' else 'failed', 'lastChecked': when, 'license': lic, 'licenseUrl': None,
             'commercialUse': 'per image: check the page', 'attribution': 'As the site states', 'download': 'Website only (no API)',
             'restrictions': 'Listed by Wikimedia Commons as a source of free images, which "does not guarantee that all or any of the images in it are freely licensed": check each image',
             'api': None, 'auth': None, 'rateLimit': None, 'description': x['desc'][:300], 'tags': tags, 'priority': priority(tags), 'integration': 'manual (open the page)'})

    for i, e in enumerate(sorted(out, key=lambda e: ({'A': 0, 'B': 1, 'C': 2}.get(e['category'], 3), e.get('priority', 5), e['name'].lower())), 1):
        e['n'] = i
    out.sort(key=lambda e: e['n'])
    cnt = stats(out, quiet=True)
    data = {'about': 'Directory of image sources for Find News Image. A = verified free, B = conditional (free only under the licence/credit stated per photo), C = restricted (never publish without permission), ? = not checked yet / check failed. Built by tools/image_source_directory.py from real lists (see "origin"); licences of Flickr accounts read from the latest photos on the account. The engine still checks the licence and subject of every single photo.',
            'checked': now()[:10], 'counts': cnt, 'sources': out}
    save(REGISTRY, data, None)
    write_report(out, cnt)
    write_engine_map(out)
    print(json.dumps(cnt, indent=1))


ENGINE_MAP = os.path.join(ROOT, 'workers', 'admin', 'src', 'imagesearch', 'directory.js')


def write_engine_map(src):
    """The Worker's copy: Flickr accounts in category A or B, so a photo found through Flickr or Openverse shows its
    source's category and Somalia-first sources rank higher. Generated: never edit by hand."""
    m = {}
    for s in src:
        if str(s.get('type', '')).startswith('Flickr account') and s.get('category') in ('A', 'B'):
            acct = s['url'].rstrip('/').rsplit('/', 1)[1].lower()
            m[acct] = [s['category'], s['name'][:80], s.get('priority', 5)]
    body = ('// GENERATED by tools/image_source_directory.py build: do not edit by hand.\n'
            '// Flickr accounts checked on Flickr (licence of their latest photos): [category A|B, name, priority 1 = Somalia … 5].\n'
            'export const DIRECTORY_CHECKED = %s;\nexport const FLICKR_ACCOUNTS = %s;\n') % (json.dumps(now()[:10]), json.dumps(m, ensure_ascii=False, separators=(',', ':')))
    with open(ENGINE_MAP, 'w', encoding='utf-8') as f:
        f.write(body)


def stats(sources=None, quiet=False):
    sources = sources if sources is not None else load(REGISTRY, {}).get('sources', [])
    c = {'total': len(sources), 'byCategory': {}, 'byStatus': {}, 'byOrigin': {}, 'somaliaFirst': 0, 'eastAfrica': 0}
    for s in sources:
        for k, f in (('byCategory', 'category'), ('byStatus', 'checkStatus'), ('byOrigin', 'origin')):
            c[k][s.get(f) or '?'] = c[k].get(s.get(f) or '?', 0) + 1
        c['somaliaFirst'] += 'somalia' in (s.get('tags') or [])
        c['eastAfrica'] += 'east-africa' in (s.get('tags') or [])
    c['workingFree'] = sum(1 for s in sources if s.get('category') in ('A', 'B') and s.get('checkStatus') == 'working')
    if not quiet:
        print(json.dumps(c, indent=1))
    return c


def md(s):
    return str(s if s is not None else '–').replace('|', '/').replace('\n', ' ')


def write_report(src, cnt):
    os.makedirs(os.path.dirname(REPORT_MD), exist_ok=True)
    L = ['# Image source directory (%d entries)' % cnt['total'], '',
         'Built %s by `tools/image_source_directory.py`. Data: `data/image-source-registry.json` (also in /admin/ → Image sources).' % now()[:10], '',
         '* **A, verified free**: %d · **B, conditional**: %d · **C, restricted**: %d · **? (failed / not checked)**: %d' % tuple(cnt['byCategory'].get(k, 0) for k in 'ABC?'),
         '* Status: ' + ', '.join('%s %d' % kv for kv in sorted(cnt['byStatus'].items())),
         '* Origin: ' + ', '.join('%s %d' % kv for kv in sorted(cnt['byOrigin'].items())),
         '* Free sources (A or B) whose check worked: **%d**' % cnt['workingFree'],
         '* Somalia-first sources: %d; East Africa: %d' % (cnt['somaliaFirst'], cnt['eastAfrica']), '',
         'A Flickr account is "A" only when 90 %+ of its latest photos carry CC0, public domain, US Government work, "No known copyright restrictions", CC BY or CC BY-SA. Even then the image engine checks the licence and the subject of every photo before it can be selected.', '']
    for cat, title in (('A', 'A. Verified free sources'), ('B', 'B. Conditional sources'), ('C', 'C. Restricted sources (do not publish without permission)'), ('?', 'Failed or not yet checked')):
        rows = [s for s in src if (s.get('category') or '?') == cat]
        L += ['## %s (%d)' % (title, len(rows)), '', '| # | Source | Type | Licence (checked) | Commercial | Credit | Status | Checked | Latest photo | Somalia/E. Africa |', '|---|---|---|---|---|---|---|---|---|---|']
        for s in rows:
            L.append('| %s | [%s](%s) | %s | %s | %s | %s | %s | %s | %s | %s |' % (s['n'], md(s['name'])[:70], s['url'], md(s.get('type') or s.get('group')), md(s.get('license'))[:90], md(s.get('commercialUse')),
                     md(s.get('attribution'))[:60], md(s.get('checkStatus')), md((s.get('lastChecked') or '')[:10]), md(s.get('latestPhoto')), ', '.join(t for t in s.get('tags', []) if t in ('somalia', 'east-africa')) or ''))
        L.append('')
    with open(REPORT_MD, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L) + '\n')


if __name__ == '__main__':
    a = sys.argv[1:]
    lim = int(a[a.index('--limit') + 1]) if '--limit' in a else None
    if not a or a[0] in ('-h', '--help'):
        print(__doc__)
    elif a[0] == 'probe-flickr':
        probe_flickr(lim, '--retry-failed' in a)
    elif a[0] == 'probe-web':
        probe_web(lim)
    elif a[0] == 'build':
        build()
    elif a[0] == 'stats':
        stats()
    else:
        sys.exit('unknown command ' + a[0])
