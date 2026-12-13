"""Source probe for the owner's list of 100 Somali sources (data/world/sources.json, "ownerListNo"; 13 Dec 2026).

Runs on GitHub's runners (open internet) from .github/workflows/sources-probe.yml. For every source marked "probe": true
it looks for an OFFICIAL feed only, in this order: a feed already in the file, the feed the homepage declares
(<link rel="alternate" type="application/rss+xml">), then the usual WordPress / news-sitemap addresses (/feed/, /rss/,
/rss.xml, /news-sitemap.xml). robots.txt is respected with the collectors' own user agent. A source WORKS when a feed
parses, has at least one item with a title and a time from the last 7 days.

  python3 tools/source_probe.py            report only (data/world/source-probe.json is written, sources.json unchanged)
  python3 tools/source_probe.py --apply    also switch working sources on (feed saved, enabled, verified) and record
                                           why the others stay off; a source that stops working for 3 probes in a row
                                           is switched off again
  python3 tools/source_probe.py test       offline self-test

Facts only: the collectors read headline, link and time; Wartabiye TV writes its own report; the outlet is never named
in an article and its photos are never used (imagePolicy all-rights-reserved).
"""
import datetime, json, os, re, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import world_news as w

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(root, 'data', 'world', 'sources.json')
OUT = os.path.join(root, 'data', 'world', 'source-probe.json')
PATHS = ('/feed/', '/rss/', '/rss.xml', '/feed', '/news-sitemap.xml', '/sitemap-news.xml')
FRESH_DAYS = 7


def declared_feeds(page, base):
    out = []
    for m in re.finditer(r'<link\b[^>]*>', page, re.I):
        tag = m.group(0)
        if re.search(r'type=["\']application/(rss|atom)\+xml', tag, re.I):
            h = re.search(r'href=["\']([^"\']+)', tag, re.I)
            if h and not re.search(r'comments', h.group(1), re.I): out.append(urllib.parse.urljoin(base, h.group(1)))
    return out


def fresh_items(items, now):
    n = 0
    for it in items:
        d = w.parse_date(it.get('publishedAt') or '')
        if it.get('title') and d and (now - d).days < FRESH_DAYS and d <= now + datetime.timedelta(hours=2): n += 1
    return n


def probe(s, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    home = (s.get('homepage') or '').rstrip('/')
    tried, cands = [], [f['url'] for f in s.get('feeds', []) if f.get('type') in ('rss', 'sitemap')]
    if home:
        try:
            if w.allowed(home + '/'):
                cands += declared_feeds(w.get(home + '/', timeout=20).decode('utf-8', 'replace'), home + '/')
        except Exception as e:
            tried.append({'url': home + '/', 'result': 'homepage: ' + str(e)[:80]})
        cands += [home + p for p in PATHS]
    seen = set()
    for u in cands:
        if u in seen: continue
        seen.add(u)
        try:
            if not w.allowed(u): tried.append({'url': u, 'result': 'robots.txt does not allow'}); continue
            data = w.get(u, check=False, timeout=20)
            if not data.lstrip()[:300].lower().startswith((b'<?xml', b'<rss', b'<feed', b'<urlset')) and b'<rss' not in data[:500]:
                tried.append({'url': u, 'result': 'not a feed'}); continue
            items = w.parse_feed(data); fr = fresh_items(items, now)
            tried.append({'url': u, 'result': f'{len(items)} items, {fr} from the last {FRESH_DAYS} days'})
            if fr:
                kind = 'sitemap' if b'<urlset' in data[:2000] else 'rss'
                return {'state': 'working', 'feed': {'type': kind, 'url': u, 'maxAgeDays': 3}, 'fresh': fr, 'tried': tried}
            if items: stale = True
        except Exception as e:
            tried.append({'url': u, 'result': str(e)[:80]})
    if not home: state = 'no-address'
    elif any('items' in t['result'] for t in tried): state = 'stale'
    elif any('robots' in t['result'] for t in tried): state = 'robots-refused'
    elif all(t['result'].startswith('homepage') or 'Errno' in t['result'] or 'timed out' in t['result'] or 'urlopen' in t['result'] for t in tried): state = 'unreachable'
    else: state = 'no-feed'
    return {'state': state, 'tried': tried[:8]}


def main(apply=False):
    d = json.load(open(SRC))
    todo = [s for s in d['sources'] if s.get('probe')]
    with ThreadPoolExecutor(8) as ex:
        res = dict(zip([s['id'] for s in todo], ex.map(probe, todo)))
    stamp = w.iso(datetime.datetime.now(datetime.timezone.utc))
    for s in todo:
        r = res[s['id']]
        if not apply: continue
        pr = s.setdefault('probeResult', {})
        pr.update({'checkedAt': stamp[:10], 'state': r['state']})
        if r['state'] == 'working':
            s['feeds'] = [r['feed']]; s['enabled'] = True; s['verified'] = True; pr['fails'] = 0
        else:
            pr['fails'] = pr.get('fails', 0) + 1
            if s.get('enabled') and pr['fails'] >= 3: s['enabled'] = False
    if apply:
        json.dump(d, open(SRC, 'w'), ensure_ascii=False, indent=1); open(SRC, 'a').write('\n')
    rep = {'note': 'Owner\'s 100-source list: probe of the sources not yet switched on (tools/source_probe.py). Internal; never shown to readers.',
           'checkedAt': stamp, 'counts': {}, 'sources': []}
    for s in todo:
        r = res[s['id']]; rep['counts'][r['state']] = rep['counts'].get(r['state'], 0) + 1
        rep['sources'].append({'n': s.get('ownerListNo'), 'id': s['id'], 'name': s['name'], 'state': r['state'],
                               'feed': (r.get('feed') or {}).get('url'), 'fresh7d': r.get('fresh'), 'tried': r['tried']})
    rep['sources'].sort(key=lambda x: x['n'] or 999)
    json.dump(rep, open(OUT, 'w'), ensure_ascii=False, indent=1)
    print('PROBE', json.dumps(rep['counts']))
    for x in rep['sources']: print(f"{x['n']:>3} {x['state']:<15} {x['name'][:34]:<34} {x['feed'] or ''} {x['fresh7d'] or ''}")


def test():
    page = '<link rel="alternate" type="application/rss+xml" href="/feed/"><link rel="alternate" type="application/rss+xml" href="/comments/feed/">'
    assert declared_feeds(page, 'https://x.so/') == ['https://x.so/feed/']
    now = datetime.datetime(2026, 12, 13, tzinfo=datetime.timezone.utc)
    items = [{'title': 'a', 'publishedAt': '2026-12-12T10:00:00+00:00'}, {'title': 'b', 'publishedAt': '2026-11-01T10:00:00+00:00'}, {'title': '', 'publishedAt': '2026-12-12T10:00:00+00:00'}]
    assert fresh_items(items, now) == 1
    d = json.load(open(SRC))
    nos = sorted(s['ownerListNo'] for s in d['sources'] if 'ownerListNo' in s)
    assert nos == list(range(1, 101)), 'the owner list must hold numbers 1-100 exactly once'
    assert all(not s.get('enabled') for s in d['sources'] if s.get('probe') and not s.get('verified')), 'an unverified probe source is never on'
    print('SOURCE PROBE OK')


if __name__ == '__main__':
    a = sys.argv[1:]
    test() if a[:1] == ['test'] else main('--apply' in a)
