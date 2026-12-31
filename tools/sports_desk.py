"""Sports Desk: the 20 international sports sources, collected every 5 minutes into a Pending Review queue
(owner's request of 25 Dec 2026). Run by the 5-minute source loop (tools/fast_loop.sh sports_desk_cycle) on GitHub
Actions, day and night, whether or not anybody is signed in to /admin/.

  python3 tools/sports_desk.py probe [--out FILE]   test every candidate feed of every source (robots.txt, is it a feed,
                                                    items, newest article) -> data/sports/desk-sources-report.json
  python3 tools/sports_desk.py cycle --state DIR    one check: collect, de-duplicate, categorise, follow the drafts,
                                                    owner's decisions, write requests, automatic publishing (if on)
  python3 tools/sports_desk.py test                 offline self-test

What one check does (no AI, no paid service):
  1. collect: every enabled source in data/sports/desk.json, its working feeds only (official RSS / news sitemaps; a
     source with none is re-tested every 6 hours). Conditional GET (ETag / Last-Modified), honest User-Agent,
     robots.txt respected, at most 4 feeds at a time. A failing source never stops the others.
  2. each NEW story (never seen before): original publication time (the publisher's) and collection time recorded;
     duplicate check against everything on the website (link, headline, same names: tools/sports_writer.same_story;
     drafts and deleted stories included) and against the queue (the same story from another source = one item with
     "also"); categories (the 18 of desk.json); breaking / important; confirmed / reported / rumour from the headline.
     Every new story enters Pending Review. Only headline, link, time and the feed's own short summary are kept, for
     the editor; nothing of the publisher's text or photo is ever shown on the website.
  3. drafts: an item the owner asked to write ("drafting"), and with "autoDraft": "breaking" every breaking story
     (draftsPerDay), goes to requests.json (branch sports-desk). The hourly news task writes it in Wartabiye TV's own
     words in Somali + 8 languages as a DRAFT ("heldBy": "sports-review"); with a working ANTHROPIC_API_KEY this tool
     writes it itself (tools/sports_writer.py, same rules, $ cap usdPerDay). Drafts never publish themselves.
  4. review: every draft is checked (confirmed news, two sources, article standard, the Wartabiye-only credit rule,
     9 languages, verified free-licence photo). The result is stored in the draft ("sportsDesk.checks") for /admin/.
     Only when the owner has switched "autoPublish" on AND every check passes is the draft published.
  5. state for /admin/ -> Sports Desk: queue.json, status.json, requests.json (branch sports-desk).
"""
import concurrent.futures as cf
import datetime, glob, hashlib, json, os, re, sys, time, urllib.parse, urllib.request, urllib.error, urllib.robotparser
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import world_news as w

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = os.path.join(root, 'data', 'sports', 'desk.json')
DECISIONS = os.path.join(root, 'data', 'sports', 'desk-decisions.json')
REPORT = os.path.join(root, 'data', 'sports', 'desk-sources-report.json')
NEWS = os.path.join(root, 'data', 'news')
EAT = datetime.timezone(datetime.timedelta(hours=3))
UA = 'WartabiyeTV-SportsDesk/1.0 (+https://www.wartabiyetv.com/)'
FRESH_DAYS = 7                 # a feed whose newest article is older than this is "stale" (not working)
REDISCOVER_H = 6               # a source with no working feed is tested again after this many hours
FAILS_BEFORE_DROP = 6          # a working feed that fails this many checks in a row is tested again from scratch
MAX_ITEMS = 2500
WRITE_LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es')
SKIP = re.compile(r"\b(quiz|quizzes|live:|as it happened|live updates|live blog|in pictures|gallery|photos:|watch:|podcast|"
                  r"betting|odds|tips|predictions?|fantasy|crossword|newsletter|highlights|how to watch|tv channel|"
                  r"where to watch|live stream|best bets|picks?\b|parlay|promo code|bonus code|sportsbook|simulator|projections|mock draft|"
                  r"watch guide|best sports photos|in photos|test your|christmas quiz|bowl scores|schedule, games|tv schedule)\b", re.I)
BREAKING = re.compile(r"(?<!-)\bbreaking\b(?!-)|\bdies\b|\bdied\b|\bdeath\b|passed away|\bsacked\b|\bfired\b|\bresign|\bsteps down|"
                      r"\bappointed\b|new (manager|head coach|coach)|\bsigns\b|\bcompletes?\b|\bseals\b|world record|\bbanned\b|"
                      r"\bsuspended\b|\barrest|ruled out|season-ending|\bacl\b|\bretire|crowned|wins? (the )?(title|league|cup|final|grand slam|world)|"
                      r"\bchampions?\b(?! league)|\bunveiled\b|\bofficial\b|\bconfirmed?\b", re.I)
RUMOUR = re.compile(r"\blinked\b|\beyes\b|\beyeing\b|\btarget|\binterest(ed)? in\b|\bcould\b|\bset to\b|\bclose to\b|\bnearing\b|"
                    r"\btalks\b|\bconsider|\bmonitor|\bkeen\b|\bweigh|\brumou?r|\bgossip\b|\bin the frame\b|\bbid for\b|"
                    r"\boffer for\b|\bwant[s]?\b|\bpursu|\bchase\b|\bplot\b|\bstudying\b", re.I)
REPORTED = re.compile(r"\breported(ly)?\b|\breports?\b|\bsources\b|\bunderstood\b|\bexpected to\b|\blikely to\b|\bfears?\b|\bdoubt", re.I)
CONFIRMED = re.compile(r"\bofficial(ly)?\b|\bconfirm|\bannounce|\bsigns\b|\bcompletes?\b|\bappointed\b|\bsacked\b|\bwins?\b|\bwon\b|"
                       r"\bbeat[s]?\b|\bdefeat|\bdraw[s]?\b|\bdrew\b|\bdies\b|\bdied\b|\bretires?\b|\bnamed\b|\bthrash|\bstun|"
                       r"\bclaims?\b|\bseal|\bclinch|\bbanned\b|\bsuspended\b|\bruled out\b|\b\d{1,3}\s?-\s?\d{1,3}\b", re.I)
# features that are never news (the same list the sports pool uses, tools/sports_catchup.py)
FEATURE = re.compile(r"(?i)\bplayer ratings\b|\bratings\b|\bwhat we learned\b|\breview of 20\d\d\b|\b20\d\d review\b|\bhow good were\b|"
                     r"\bdealsheet\b|\bin 20\d\d:|\bpredicts?\b|\bwhat .{0,30} fans think\b|\bthe full story of\b|\btalking points\b|"
                     r"\bshould .{0,40}\?|\bprofile\b|\bpreview\b")
GROUP_SPORT = {'Cricket': 'cricket', 'Tennis': 'tennis', 'Basketball': 'basketball', 'Formula 1': 'formula1', 'Boxing and MMA': 'boxing'}
URL_SPORT = [(re.compile(r'/(cricket)/|cricinfo|cricbuzz', re.I), 'cricket'), (re.compile(r'/(tennis)/|atptour|wtatennis', re.I), 'tennis'),
             (re.compile(r'/(nba|basketball|wnba)/|nba\.com', re.I), 'basketball'), (re.compile(r'/(f1|formula1|formula-1|rpm)/|formula1\.com', re.I), 'formula1'),
             (re.compile(r'/(boxing|mma|ufc)/|ufc\.com', re.I), 'boxing'), (re.compile(r'/(football|soccer|futbol|premier-league|champions-league)/|/rss/1\d{4}$|marca', re.I), 'football'),
             (re.compile(r'/(nfl|mlb|nhl|golf|rugby|college-football|ncaa|cycling|athletics|horse-racing)/', re.I), 'other')]
OTHER_SPORT = re.compile(r"\bnfl\b|super bowl|quarterback|touchdown|\bmlb\b|baseball|\bnhl\b|hockey|\bgolf\b|\bpga\b|\brugby\b|"
                         r"\bncaa\b|college football|\bcycling\b|tour de france|\bnascar\b|indycar|\bdarts\b|snooker|\bwwe\b", re.I)
SPECIFIC = ['iibka-ciyaartoyda', 'champions-league', 'premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1',
            'kubadda-cagta-soomaaliya', 'kubadda-cagta-afrika', 'kubadda-cagta-caalamka', 'cricket', 'kubadda-koleyga',
            'teniska', 'formula-1', 'feerka-mma', 'natiijooyinka-tooska', 'falanqeynta-ciyaaraha', 'kubadda-cagta']
SPORT_CAT = {'cricket': 'cricket', 'basketball': 'kubadda-koleyga', 'tennis': 'teniska', 'formula1': 'formula-1', 'boxing': 'feerka-mma'}


def now():
    return datetime.datetime.now(EAT).replace(microsecond=0)


def iso(d):
    return d.astimezone(EAT).isoformat(timespec='seconds') if d else None


def ptime(s):
    return w.parse_date(s)


def load(p, default):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return default


def dump(p, obj, indent=1):
    os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=indent)
        f.write('\n')
    os.replace(tmp, p)


def norm(u):
    return w.norm_url(u or '')


def key_of(u):
    return hashlib.sha1(norm(u).encode()).hexdigest()[:16]


# ---------------------------------------------------------------- fetching (robots.txt kept for 12 hours)

class Net:
    def __init__(self, robots_cache=None):
        self.robots = robots_cache if robots_cache is not None else {}
        self._rp = {}

    def allowed(self, url):
        p = urllib.parse.urlsplit(url)
        base = f'{p.scheme}://{p.netloc}'
        c = self.robots.get(base)
        if not c or time.time() - c.get('at', 0) > 12 * 3600:
            body = ''
            try:
                req = urllib.request.Request(base + '/robots.txt', headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=15) as r:
                    body = r.read(500_000).decode('utf-8', 'replace')
            except urllib.error.HTTPError as e:
                body = 'User-agent: *\nDisallow: /\n' if e.code in (401, 403) else ''
            except Exception:
                body = ''
            c = self.robots[base] = {'at': time.time(), 'body': body[:200_000]}
            self._rp.pop(base, None)
        if base not in self._rp:
            rp = urllib.robotparser.RobotFileParser(); rp.parse(c['body'].splitlines()); self._rp[base] = rp
        return self._rp[base].can_fetch(UA, url)

    def get(self, url, cache=None, timeout=20):
        """-> (http status, bytes | None). 304 = not changed. Raises on errors (robots.txt refusal = PermissionError)."""
        if not self.allowed(url):
            raise PermissionError('robots.txt does not allow automated readers')
        h = {'User-Agent': UA, 'Accept': 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5'}
        c = (cache or {}).get(url) or {}
        if c.get('etag'): h['If-None-Match'] = c['etag']
        if c.get('lm'): h['If-Modified-Since'] = c['lm']
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
                data = r.read(6_000_000)
                if cache is not None:
                    cache[url] = {k: v for k, v in {'etag': r.headers.get('ETag'), 'lm': r.headers.get('Last-Modified')}.items() if v}
                return r.status, data
        except urllib.error.HTTPError as e:
            if e.code == 304:
                return 304, None
            raise


def parse(data):
    head = data.lstrip()[:600].lower()
    if b'<sitemapindex' in data[:1000]:
        raise ValueError('a sitemap index (no articles in it)')
    if not head.startswith((b'<?xml', b'<rss', b'<feed', b'<urlset')) and b'<rss' not in data[:600]:
        raise ValueError('not a feed (the address answers with a web page)')
    return w.parse_feed(data)


def err_text(e):
    if isinstance(e, urllib.error.HTTPError):
        return f'HTTP {e.code}' + (' (the site refuses automated readers)' if e.code in (401, 403, 406, 429) else ' (no feed at this address)' if e.code in (404, 410) else '')
    if isinstance(e, PermissionError):
        return str(e)
    return f'{type(e).__name__}: {str(e)[:140]}'


def test_feed(net, url, t=None):
    t = t or now()
    r = {'url': url}
    t0 = time.time()
    try:
        st, data = net.get(url, timeout=20)
        items = parse(data or b'')
        if not items:
            raise ValueError('the feed has no articles')
        dated = sorted([i for i in items if i.get('publishedAt')], key=lambda i: i['publishedAt'], reverse=True)
        top = (dated or items)[0]
        r.update(ok=True, items=len(items), dated=len(dated), newest={'title': top.get('title'), 'url': top.get('url'), 'publishedAt': top.get('publishedAt')})
        np = ptime(top.get('publishedAt'))
        if not dated:
            r.update(undated=True, note='no publication times in the feed: the collection time is recorded instead')
        elif np and (t - np).days > FRESH_DAYS:
            r.update(ok=False, error=f"stale: newest article {top.get('publishedAt')}")
    except Exception as e:
        r.update(ok=False, error=err_text(e))
    r['seconds'] = round(time.time() - t0, 1)
    return r


def classify(src, tests):
    """the source's integration status from its feed tests"""
    good = [x['url'] for x in tests if x.get('ok')]
    if good:
        return 'operational', good
    errs = ' '.join(x.get('error') or '' for x in tests)
    if 'robots.txt' in errs:
        return 'blocked-robots', []
    if re.search(r'HTTP (401|403|406|429)', errs):
        return 'refuses-automated-access', []
    if 'stale' in errs:
        return 'stale-feed', []
    if tests and all(re.search(r'URLError|timed out|TimeoutError|ConnectionReset|RemoteDisconnected', x.get('error') or '') for x in tests):
        return 'unreachable', []
    return 'no-public-feed', []


NEEDS = {
    'operational': 'Nothing: public RSS / news sitemap, no API key (headline, link and time only)',
    'blocked-robots': "The site's robots.txt does not allow automated readers: not collected (never worked around)",
    'refuses-automated-access': 'The site refuses automated readers (HTTP 401/403/406/429): not collected (never worked around). A licence from the publisher would be needed',
    'stale-feed': "The site's feed exists but has not been updated: not collected until it is",
    'no-public-feed': 'No public RSS feed or open API at any known address: not collected',
    'unreachable': 'The site did not answer (network error or time-out): re-tested every 6 hours',
}


class _Alt(__import__('html.parser').parser.HTMLParser):
    def __init__(self):
        super().__init__(); self.links = []

    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == 'link' and 'alternate' in (a.get('rel') or '') and re.search(r'(rss|atom)\+xml', a.get('type') or '') and a.get('href'):
            self.links.append(a['href'])


def discover(net, s):
    """feeds the publisher ADVERTISES itself: the "Sitemap:" lines of its robots.txt (news sitemaps) and the
    <link rel="alternate" type="application/rss+xml"> of its home page. Nothing is guessed or scraped."""
    out = []
    home = s['homepage']
    p = urllib.parse.urlsplit(home)
    base = f'{p.scheme}://{p.netloc}'
    try:
        net.allowed(home)
        body = (net.robots.get(base) or {}).get('body') or ''
        maps = re.findall(r'(?im)^\s*sitemap:\s*(\S+)', body)
        s['_robotsSitemaps'] = maps[:30]
        maps = [m for m in maps if not re.search(r'tag|author|categor|video|image|static|team|player|match|fixture|odds', m, re.I)]
        en = [m for m in maps if re.search(r'(/|_|-)en([-_/.]|gb|us|$)|english', m, re.I)]
        maps = en + [m for m in maps if m not in en]
        news = [m for m in maps if re.search(r'news|article|latest', m, re.I)]
        for m in maps[:6]:
            if m in news or len(news) >= 4:
                continue
            try:
                _, data = net.get(m, timeout=15)
                if data and b'<sitemapindex' in data[:1000]:
                    news += [x for x in re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', data.decode('utf-8', 'replace')) if re.search(r'news|article|latest', x, re.I) and not re.search(r'tag|author|categor', x, re.I)][:4]
            except Exception:
                pass
        out += news[:6]
    except Exception:
        pass
    try:
        _, data = net.get(home, timeout=15)
        pr = _Alt(); pr.feed((data or b'').decode('utf-8', 'replace')[:800_000])
        out += [urllib.parse.urljoin(home, x) for x in pr.links[:6]]
    except Exception:
        pass
    seen = set(s.get('feeds', []))
    out = [u for u in dict.fromkeys(out) if u not in seen]
    # an international publisher lists one sitemap per edition: keep the English ones when there are any
    en = [u for u in out if re.search(r'(/|_|-|\b)en([-_/.]|gb|us|$)|english|/uk/|-uk\b', u, re.I)]
    return (en or out)[:8]


def probe(out=REPORT):
    cfg = load(CFG, {})
    net = Net()
    t = now()
    rep = {'about': 'Result of tools/sports_desk.py probe on GitHub Actions: every candidate feed of each of the 20 sources, '
                    'tested one by one (robots.txt respected). "operational" = at least one feed answers with dated, '
                    'recent articles. The 5-minute check uses only the working feeds and re-tests the others every 6 hours.',
           'checkedAt': iso(t), 'sources': []}
    for s in cfg.get('sources', []):
        tests = [test_feed(net, u, t) for u in s.get('feeds', [])]
        st, good = classify(s, tests)
        found = []
        if st != 'operational':
            # the publisher's own advertised feeds (robots.txt sitemaps, home page RSS links)
            found = discover(net, s)
            extra = [test_feed(net, u, t) for u in found]
            for x in extra:
                x['discovered'] = True
            if any(x.get('ok') for x in extra):
                tests += extra
                st, good = classify(s, tests)
            else:
                tests += extra
        newest = max([x['newest'] for x in tests if x.get('ok') and (x.get('newest') or {}).get('publishedAt')], key=lambda n: n['publishedAt'], default=None)
        need = NEEDS[st]
        if s.get('paywall') and st == 'operational':
            need += '; full articles need a subscription (free headlines are used, facts confirmed elsewhere)'
        if s.get('note') and st != 'operational':
            need += '. ' + s['note']
        if s.get('_robotsSitemaps') is not None and st != 'operational':
            print(f"   robots.txt sitemaps of {s['name']}: {s.pop('_robotsSitemaps')[:12]}")
        s.pop('_robotsSitemaps', None)
        rep['sources'].append({'id': s['id'], 'name': s['name'], 'group': s.get('group'), 'homepage': s['homepage'], 'status': st,
                               'workingFeeds': good, 'discovered': found, 'newest': newest, 'needs': need, 'tests': tests})
        print(f"{s['name']:20} {st:26} {len(good)}/{len(tests)} feeds" + (f" | newest {newest['publishedAt']} {str(newest.get('title'))[:60]}" if newest else
              ' | ' + '; '.join(f"{x['url'][-40:]}: {x.get('error')}" for x in tests)[:300]))
    n_ok = sum(1 for x in rep['sources'] if x['status'] == 'operational')
    rep['summary'] = f"{n_ok} of {len(rep['sources'])} sources operational"
    print(rep['summary'])
    dump(out, rep)
    return rep


# ---------------------------------------------------------------- categories, breaking, confirmed / rumour

_CAT_RX = {}


def cat_rx(c):
    k = c['slug'] + '|' + c.get('keywords', '')
    if k not in _CAT_RX:
        _CAT_RX[k] = re.compile(c.get('keywords') or r'(?!x)x', re.I)
    return _CAT_RX[k]


def sport_of(src, feed, text, cfg=None, url=''):
    if src.get('sport'):
        return src['sport']
    if src.get('group') in GROUP_SPORT:
        return GROUP_SPORT[src['group']]
    # the article's own address first (/sport/cricket/...), then its words, then the feed it came from
    path = urllib.parse.urlsplit(url or '').path
    for rx, sp in URL_SPORT:
        if path and rx.search(path) and not rx.pattern.endswith('marca'):
            return sp
    for sp, rx in (('cricket', r'\bcricket|\bwicket|\bt20\b|\bipl\b|\bodi\b|\btest (match|series)\b|\bashes\b'), ('tennis', r'\btennis|\batp\b|\bwta\b|wimbledon|grand slam'),
                   ('basketball', r'\bnba\b|basketball|\bwnba\b'), ('formula1', r'formula (1|one)|\bf1\b|grand prix'),
                   ('boxing', r'\bboxing(?! day)|\bboxer|\bufc\b|\bmma\b|heavyweight|title fight|undisputed')):
        if re.search(rx, text, re.I):
            return sp
    for rx, sp in URL_SPORT:
        if rx.search(feed or ''):
            if sp == 'football' and (OTHER_SPORT.search(text) or any(re.search(cat_rx_kw, text, re.I) for cat_rx_kw in (r'\bnba\b', r'\bf1\b|grand prix', r'\btennis\b', r'\bcricket\b'))):
                break
            return sp
    for sp, rx in (('cricket', r'\bcricket|\bwicket|\bt20\b|\bipl\b|\bodi\b|\btest match'), ('tennis', r'\btennis|\batp\b|\bwta\b|wimbledon|grand slam'),
                   ('basketball', r'\bnba\b|basketball|\bwnba\b'), ('formula1', r'formula (1|one)|\bf1\b|grand prix'),
                   ('boxing', r'\bboxing(?! day)|\bboxer|\bufc\b|\bmma\b|heavyweight|title fight|undisputed')):
        if re.search(rx, text, re.I):
            return sp
    if OTHER_SPORT.search(text):
        return 'other'
    for c in (cfg or {}).get('categories', []):
        if c['slug'] in ('premier-league', 'champions-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1') and cat_rx(c).search(text):
            return 'football'
    return 'football' if re.search(r'football|soccer|premier league|la ?liga|serie a|bundesliga|ligue 1|champions league|uefa|fifa|\bfc\b|united|city\b|transfer|striker|goal', text, re.I) else 'other'


def categories(cfg, src, feed, title, desc, url=''):
    text = f'{title} \n {desc}'
    sp = sport_of(src, feed, text, cfg, url)
    cats = []
    on = {c['slug']: c for c in cfg.get('categories', []) if c.get('enabled', True)}
    for slug, c in on.items():
        csp = c.get('sport')
        if sp == 'football':
            if csp not in ('football', None):
                continue
        elif SPORT_CAT.get(sp) != slug and slug not in ('falanqeynta-ciyaaraha',):
            continue
        if slug == SPORT_CAT.get(sp) or (slug == 'kubadda-cagta' and sp == 'football') or cat_rx(c).search(title if slug in ('natiijooyinka-tooska', 'falanqeynta-ciyaaraha', 'iibka-ciyaartoyda') else text):
            cats.append(slug)
    if 'iibka-ciyaartoyda' in cats and re.search(r'transfer', feed or '', re.I) is None and not re.search(r'transfer|sign|loan|deal|bid|fee|contract|move|target|linked|swap|join', title, re.I):
        cats.remove('iibka-ciyaartoyda')
    if re.search(r'transfer|gossip|mercado-fichajes|12691', feed or '', re.I) and sp == 'football' and 'iibka-ciyaartoyda' in on and 'iibka-ciyaartoyda' not in cats \
            and re.search(r'transfer|sign|loan|deal|bid|fee|contract|move|target|linked|swap|join|fichaj|traspaso', title, re.I):
        cats.append('iibka-ciyaartoyda')
    cats.sort(key=lambda s: SPECIFIC.index(s) if s in SPECIFIC else 99)
    return sp, cats


def title_from_link(u):
    """a news sitemap without headlines: the headline words of the article's own address ("/news/arsenal-sack-arteta/x1")"""
    parts = [p for p in urllib.parse.urlsplit(u).path.split('/') if p]
    best = max(parts, key=lambda p: p.count('-'), default='')
    if best.count('-') < 2:
        return ''
    words = re.sub(r'\.(html?|php)$', '', best).split('-')
    words = [w for w in words if not re.fullmatch(r'[0-9a-f]{6,}|\d{5,}', w)]
    t = ' '.join(words).strip()
    return (t[:1].upper() + t[1:]) if len(t) > 10 else ''


def claim_of(title, desc=''):
    t = title or ''
    if RUMOUR.search(t) and not re.search(r'\b(signs|completes|official|confirmed|announce)', t, re.I):
        return 'rumour'
    if REPORTED.search(t):
        return 'reported'
    if CONFIRMED.search(t):
        return 'confirmed'
    return 'reported'


def importance(item):
    import sports_writer as sw
    s = sw.priority({'title': item.get('t'), 'description': item.get('d')})
    s += 3 * bool(item.get('brk')) + 2 * len(item.get('also') or []) + 2 * ('kubadda-cagta-soomaaliya' in (item.get('cats') or []))
    return round(s, 2)


# ---------------------------------------------------------------- duplicates

def site_index(days=7, t=None):
    """sports (and every other) article of the last days: links and headlines (drafts and owner-deleted ones included
    through tools/known_sources.py links when the history is there)."""
    t = t or now()
    cut = (t - datetime.timedelta(days=days)).strftime('%Y-%m-%d')
    urls, arts = {}, []
    for f in glob.glob(os.path.join(NEWS, '*.json')):
        b = os.path.basename(f)
        if b[:10] < cut:
            continue
        try:
            n = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        nid = n.get('id') or b[:-5]
        for u in [n.get('sourceUrl')] + [x.get('url') for x in (n.get('sources') or []) + (n.get('alsoReportedBy') or []) if isinstance(x, dict)]:
            if u:
                urls[norm(u)] = nid
        if n.get('section') == 'sports' or n.get('category') == 'Ciyaaraha':
            for tt in {n.get('originalTitle'), (n.get('en') or {}).get('title'), n.get('title')}:
                if tt:
                    arts.append({'id': nid, 'title': tt, 'published': n.get('published', True) is not False})
    return urls, arts


def same(a_title, b_title):
    import sports_writer as sw
    if not a_title or not b_title:
        return False
    fa, fb = fold(a_title), fold(b_title)
    if fa == fb:
        return True
    return sw.same_story({'title': a_title, 'source': 'a'}, {'title': b_title, 'source': 'b'})


def fold(s):
    import unicodedata
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


# ---------------------------------------------------------------- one check

def collect(cfg, state, t, net, log):
    """-> list of new items (raw)."""
    st = state.setdefault('sources', {})
    cache = state.setdefault('cache', {})
    rep = {x['id']: x for x in load(REPORT, {}).get('sources', [])}
    jobs = []
    for s in cfg.get('sources', []):
        ss = st.setdefault(s['id'], {'name': s['name']})
        ss['name'] = s['name']; ss['group'] = s.get('group')
        if not s.get('enabled', True):
            ss['status'] = 'disabled'; continue
        if 'working' not in ss and rep.get(s['id']):
            ss['working'] = rep[s['id']].get('workingFeeds') or []
            ss['status'] = rep[s['id']].get('status')
            ss['discoveredAt'] = rep[s['id']].get('checkedAtTs') or 0
        if not ss.get('working') and time.time() - ss.get('discoveredAt', 0) > REDISCOVER_H * 3600:
            jobs.append(('discover', s, None))
        for u in ss.get('working') or []:
            jobs.append(('feed', s, u))

    def run(job):
        kind, s, u = job
        if kind == 'discover':
            cand = list(dict.fromkeys(list(s.get('feeds', [])) + list((rep.get(s['id']) or {}).get('workingFeeds') or [])))
            return kind, s, None, [test_feed(net, x, t) for x in cand], None
        try:
            code, data = net.get(u, cache)
            return kind, s, u, code, (parse(data) if data else [])
        except Exception as e:
            return kind, s, u, 'error', err_text(e)

    found = []
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for kind, s, u, a, b in ex.map(run, jobs):
            ss = st[s['id']]
            if kind == 'discover':
                status, good = classify(s, a)
                ss.update(status=status, working=good, discoveredAt=time.time(), discoveryErrors=[f"{x['url']}: {x.get('error')}" for x in a if not x.get('ok')][:8])
                log.append(f"{s['name']}: re-tested {len(a)} feeds -> {status} ({len(good)} working)")
                if good:   # read them now
                    for g in good:
                        try:
                            _, data = net.get(g, cache)
                            found += [(s, g, i) for i in (parse(data) if data else [])]
                        except Exception:
                            pass
                    ss['lastOkAt'] = iso(t)
                continue
            fs = ss.setdefault('feeds', {}).setdefault(u, {})
            ss['lastCheckAt'] = iso(t)
            if a == 'error':
                fs['fails'] = fs.get('fails', 0) + 1; fs['error'] = b
                ss['lastError'] = f'{u}: {b}'; ss['lastErrorAt'] = iso(t)
                if fs['fails'] >= FAILS_BEFORE_DROP:
                    ss['working'] = [x for x in ss.get('working', []) if x != u]
                    ss['feeds'].pop(u, None)
                    if not ss['working']:
                        ss['status'] = 'unavailable'; ss['discoveredAt'] = time.time() - REDISCOVER_H * 3600 + 1800  # retry in 30 min
                    log.append(f"{s['name']}: {u} failed {FAILS_BEFORE_DROP} checks in a row, dropped")
                continue
            fs['fails'] = 0; fs.pop('error', None)
            ss['lastOkAt'] = iso(t); ss['status'] = 'operational'
            fs['lastOkAt'] = iso(t)
            if a == 304:
                continue
            if not fs.get('baseline'):
                # the first read of a feed: stories older than the max age are dropped by their time anyway; an undated
                # feed's current list is the starting point (only links that appear later are new)
                fs['baseline'] = iso(t)
                if b and not any(i.get('publishedAt') for i in b):
                    for i in b:
                        if i.get('url'):
                            state.setdefault('seen', {})[key_of(i['url'])] = iso(t)[:10]
                    continue
            found += [(s, u, i) for i in b]
    for s in cfg.get('sources', []):
        ss = st.get(s['id'], {})
        if s.get('enabled', True) and ss.get('working') and all((ss.get('feeds', {}).get(u, {}).get('fails', 0) > 0) for u in ss['working']):
            ss['status'] = 'failing'
    return found


def process(cfg, state, queue, found, t, site_urls, site_arts):
    """found -> new queue items (with duplicates marked). Returns counts."""
    sett = cfg.get('settings', {})
    max_age = float(sett.get('maxAgeHours') or 48)
    by_key = {x['k']: x for x in queue}
    cnt = {'new': 0, 'duplicate': 0, 'old': 0, 'skipped': 0}
    st = state['sources']
    recent = [x for x in queue if x.get('st') != 'duplicate']
    for s, feed, it in found:
        u = it.get('url')
        if u and not it.get('title'):
            it = dict(it, title=title_from_link(u), titleFromLink=True)
        if not u or not it.get('title'):
            continue
        k = key_of(u)
        if k in by_key or k in state.setdefault('seen', {}):
            if k in by_key and feed not in by_key[k].setdefault('feeds', [by_key[k].get('feed')]):
                by_key[k]['feeds'].append(feed)
            continue
        state['seen'][k] = iso(t)[:10]
        pub = ptime(it.get('publishedAt'))
        if pub and (t - pub).total_seconds() > max_age * 3600:
            cnt['old'] += 1; continue
        if pub and pub - t > datetime.timedelta(minutes=15):
            pub = None    # a time in the future is not trustworthy (some sitemaps stamp the file's time): the collection time is used
        title = it['title'].strip()[:300]
        if SKIP.search(title):
            cnt['skipped'] += 1; continue
        desc = (it.get('description') or '').strip()[:400]
        sp, cats = categories(cfg, s, feed, title, desc, u)
        if not cats:
            cnt['outOfScope'] = cnt.get('outOfScope', 0) + 1; continue   # a sport outside the 18 categories (NFL, MLB, rugby ...)
        item = {'k': k, 'url': u, 't': title, 'd': desc, 'src': s['id'], 'srcName': s['name'], 'feed': feed,
                'pub': iso(pub) if pub else None, 'pubSource': 'publisher' if pub else 'none (the feed gives no time)',
                'col': iso(t), 'sport': sp, 'cats': cats, 'cat': cats[0] if cats else None, 'claim': claim_of(title, desc), 'st': 'pending'}
        if it.get('titleFromLink'):
            item['titleFrom'] = 'link (the feed gives no headline)'
        if it.get('dateSource'):
            item['pubSource'] = it['dateSource']
        if it.get('image'):
            item['feedImage'] = it['image']   # internal only: the publisher's photo is never used on the website
        age_h = (t - pub).total_seconds() / 3600 if pub else None
        item['brk'] = bool(BREAKING.search(title)) and age_h is not None and age_h <= 3 and item['claim'] != 'rumour'
        # duplicates: the same link or story already on the website (any status), then the queue
        sid = site_urls.get(norm(u))
        if not sid:
            m = next((a for a in site_arts if same(title, a['title'])), None)
            sid = m['id'] if m else None
        if sid:
            item.update(st='duplicate', dup={'kind': 'site', 'id': sid})
        else:
            first = next((x for x in recent if (x['src'] != s['id'] and same(title, x['t'])) or fold(x['t']) == fold(title)), None)
            if first:
                item.update(st='duplicate', dup={'kind': 'queue', 'k': first['k'], 't': first['t'][:120]})
                if first['src'] != s['id']:
                    first.setdefault('also', []).append({'src': s['id'], 'srcName': s['name'], 'url': u, 't': title[:160], 'pub': item['pub']})
                if len(first.get('also') or []) >= 2 and first.get('pub') and (t - ptime(first['pub'])).total_seconds() < 3 * 3600:
                    first['brk'] = first.get('claim') != 'rumour'
                first['imp'] = importance(first)
        item['imp'] = importance(item)
        queue.append(item); by_key[k] = item
        if item['st'] != 'duplicate':
            recent.append(item)
        cnt['duplicate' if item['st'] == 'duplicate' else 'new'] += 1
        ss = st[s['id']]
        ss['collectedTotal'] = ss.get('collectedTotal', 0) + 1
        ss.setdefault('days', {})[iso(t)[:10]] = ss.get('days', {}).get(iso(t)[:10], 0) + 1
        if not ss.get('newestPub') or (item['pub'] or '') > ss['newestPub']:
            ss['newestPub'] = item['pub']; ss['newestTitle'] = title[:140]
        ss['lastNewAt'] = iso(t)
    return cnt


def desk_articles():
    """the drafts / articles that came from the Sports Desk: {queue key: article}"""
    out = {}
    for f in glob.glob(os.path.join(NEWS, '*.json')):
        try:
            txt = open(f, encoding='utf-8').read()
        except Exception:
            continue
        if '"sportsDesk"' not in txt:
            continue
        try:
            n = json.loads(txt)
        except Exception:
            continue
        k = (n.get('sportsDesk') or {}).get('key')
        if k:
            n['_file'] = f
            out[k] = n
    return out


def sync(queue, decisions, arts, t):
    """the queue status from the owner's decisions and the drafts (the website files win)."""
    dec = (decisions or {}).get('items') or {}
    for x in queue:
        d = dec.get(x['k']) or {}
        a = arts.get(x['k'])
        if a:
            x['art'] = a.get('id')
            sd = a.get('sportsDesk') or {}
            if a.get('published', True) is not False:
                x['st'] = 'published'
            elif a.get('heldBy') == 'sports-rejected':
                x['st'] = 'rejected'
            elif a.get('heldBy') == 'sports-review':
                x['st'] = 'review'
            elif sd.get('approvedAt'):
                x['st'] = 'approved'
            else:
                x['st'] = 'review'
            x['checks'] = sd.get('checks')
            continue
        if d.get('action') == 'reject':
            x['st'] = 'rejected'; x['decidedAt'] = d.get('at')
        elif d.get('action') == 'write':
            if x['st'] in ('pending', 'duplicate', 'rejected', 'drafting'):
                x['st'] = 'drafting'; x['requestedAt'] = d.get('at')
        elif d.get('action') == 'pending' and x['st'] in ('rejected', 'drafting'):
            x['st'] = 'pending'
        elif x.get('st') == 'drafting' and x.get('auto') is None:
            x['st'] = 'pending'
        if x['st'] == 'drafting' and x.get('writeFailed'):
            x['note'] = x['writeFailed']


def requests(cfg, state, queue, t):
    """items to write: the owner's requests first, then automatic breaking drafts (draftsPerDay)."""
    sett = cfg.get('settings', {})
    day = iso(t)[:10]
    made = state.setdefault('autoDrafts', {})
    made = {k: v for k, v in made.items() if k >= (t - datetime.timedelta(days=3)).strftime('%Y-%m-%d')}
    state['autoDrafts'] = made
    if sett.get('autoDraft') == 'breaking':
        room = int(sett.get('draftsPerDay') or 0) - len(made.get(day, []))
        cands = sorted([x for x in queue if x['st'] == 'pending' and x.get('brk') and x.get('cat') and x.get('pub') and not x.get('note')
                        and not FEATURE.search(x.get('t') or '')
                        and (t - ptime(x['pub'])).total_seconds() < 3 * 3600], key=lambda x: -x.get('imp', 0))
        for x in cands[:max(0, room)]:
            x['st'] = 'drafting'; x['auto'] = 'breaking'; x['requestedAt'] = iso(t)
            made.setdefault(day, []).append(x['k'])
    # STALE AUTOMATIC DRAFTS (31 Dec 2026: 46 automatic breaking requests from 25 to 31 Dec were still waiting, most of them
    # ratings, reviews and "what we learned" pieces, and the hourly task never reached them): an automatic draft that is not
    # written within maxAgeHours of the story, or that is a feature and not news, goes back to Pending Review for the owner.
    # The owner's own requests ("auto" None) are never dropped.
    max_age = float(sett.get('maxAgeHours') or 48)
    for x in queue:
        if x['st'] == 'drafting' and x.get('auto'):
            old = not x.get('pub') or (t - ptime(x['pub'])).total_seconds() > max_age * 3600
            if old or FEATURE.search(x.get('t') or ''):
                x['st'] = 'pending'; x['auto'] = None
                x['note'] = 'automatic draft not written in time' if old else 'automatic draft skipped: feature, not news'
    todo = [x for x in queue if x['st'] == 'drafting']
    todo.sort(key=lambda x: (x.get('auto') is not None, -(x.get('imp') or 0)))
    return [{'key': x['k'], 'title': x['t'], 'description': x['d'], 'url': x['url'], 'source': x['srcName'],
             'publishedAt': x.get('pub'), 'collectedAt': x['col'], 'category': x.get('cat'), 'categories': x.get('cats'),
             'sport': x.get('sport'), 'claim': x.get('claim'), 'breaking': x.get('brk'), 'requestedBy': 'owner' if not x.get('auto') else 'auto (breaking)',
             'alsoFrom': [{'publisher': a['srcName'], 'url': a['url'], 'headline': a['t']} for a in x.get('also') or []]} for x in todo]


# ---------------------------------------------------------------- review and automatic publishing

def checks(n):
    """every quality / verification rule a draft must pass before it may be published automatically.
    -> {rule: [ok, detail]}"""
    sd = n.get('sportsDesk') or {}
    out = {}
    claim = sd.get('claim') or 'reported'
    out['confirmed'] = [claim == 'confirmed', 'confirmed news' if claim == 'confirmed' else f'{claim}: only confirmed news is published automatically']
    srcs = {norm(x.get('url')) for x in (n.get('alsoReportedBy') or []) + (n.get('sources') or []) if isinstance(x, dict) and x.get('url')}
    srcs.discard(norm(n.get('sourceUrl')))
    official = bool((n.get('transfer') or {}).get('officialAnnouncement')) or bool(sd.get('official'))
    out['twoSources'] = [bool(srcs) or official, f'{len(srcs) + 1} sources' if srcs else ('official source' if official else 'only one source')]
    try:
        import article_quality
        errs = article_quality.check_article(n, new=True)[0]
    except Exception as e:
        errs = [f'article check failed: {e}']
    out['articleStandard'] = [not errs, 'complete article' if not errs else '; '.join(e.split(': ', 1)[-1] for e in errs)[:300]]
    try:
        import attribution
        left = attribution.residual(n, WRITE_LANGS)
    except Exception as e:
        left = [{'lang': '?', 'field': '?', 'names': [str(e)[:80]]}]
    out['wartabiyeOnly'] = [not left, 'no other outlet named' if not left else 'outlet named: ' + ', '.join(sorted({nm for x in left for nm in x['names']}))[:200]]
    miss = [l for l in WRITE_LANGS if not (isinstance(n.get(l), dict) and n[l].get('title') and n[l].get('summary') and (n[l].get('body') or not n.get('body')))]
    out['nineLanguages'] = [not miss, 'so + 8 languages' if not miss else 'missing: ' + ', '.join(miss)]
    img = n.get('image') or ''
    rights = n.get('imageRights') or {}
    ok_img = bool(img) and str(img).startswith('img/news/') and os.path.exists(os.path.join(root, img)) and not n.get('imagePending') \
        and rights.get('status', 'VERIFIED') in ('VERIFIED', 'ATTRIBUTION_REQUIRED') and bool(n.get('imageLicense') or rights.get('license')) \
        and not (sd.get('imageRejected') and sd.get('imageRejected') == img)
    out['verifiedPhoto'] = [ok_img, (f"{n.get('imageLicense') or rights.get('license')} photo" if ok_img else
                                     'no verified free-licence photo yet' if not img else 'photo not verified or rejected')]
    return out


def review(cfg, arts, t, log):
    """store the checks in every draft; publish the ones that pass everything when autoPublish is on.
    -> (changed files, published ids)"""
    auto = cfg.get('settings', {}).get('autoPublish') is True
    changed, published = [], []
    for k, n in arts.items():
        if n.get('heldBy') != 'sports-review' or n.get('published') is not False:
            continue
        f = n.pop('_file')
        c = checks(n)
        sd = n.setdefault('sportsDesk', {})
        allok = all(v[0] for v in c.values())
        before = json.dumps(sd.get('checks'), sort_keys=True)
        sd['checks'] = {k2: {'ok': v[0], 'detail': v[1]} for k2, v in c.items()}
        sd['readyToPublish'] = allok
        if auto and allok:
            n['published'] = True
            for x in ('heldBy', 'heldAt', 'imagePending', 'imageNote'):
                n.pop(x, None)
            sd['autoPublishedAt'] = iso(t)
            n['publishedAt'] = iso(t)   # dated when it goes live (like a rescued draft)
            published.append(n['id'])
            log.append(f"auto-published {n['id']} (every check passed)")
        elif json.dumps(sd['checks'], sort_keys=True) == before:
            continue
        with open(f, 'w', encoding='utf-8') as fh:
            json.dump(n, fh, ensure_ascii=False, indent=2); fh.write('\n')
        changed.append(f)
    return changed, published


# ---------------------------------------------------------------- the API writer (only with a working key)

def api_write(cfg, state, reqs, t, log, budget_s=420):
    """write up to one requested story per check with tools/sports_writer.py (Claude API). Without a working
    ANTHROPIC_API_KEY nothing is done here: the hourly news task writes the requests (requests.json)."""
    if not reqs or not os.environ.get('ANTHROPIC_API_KEY'):
        return []
    api = state.setdefault('api', {})
    if api.get('invalidAt') and time.time() - api.get('invalidTs', 0) < 6 * 3600:
        return []
    day = iso(t)[:10]
    usd = api.setdefault('usd', {})
    limit = float(cfg.get('settings', {}).get('usdPerDay') or 0)
    import sports_writer as sw
    if usd.get(day, 0) + sw.EST_CALL_USD > limit + 1e-9:
        log.append(f'API writer: daily limit ${limit:.2f} reached'); return []
    try:
        import anthropic
    except Exception:
        log.append('API writer: the anthropic package is not installed'); return []
    r = reqs[0]
    client = anthropic.Anthropic(max_retries=2, timeout=300)
    c = {'title': r['title'], 'description': r['description'], 'url': r['url'], 'publishedAt': r.get('publishedAt') or r['collectedAt'],
         'sourceName': r['source'], 'source': r['source'], 'alsoFrom': r.get('alsoFrom'), 'discoveredAt': r['collectedAt']}
    tries = state.setdefault('writeTries', {})
    tries[r['key']] = tries.get(r['key'], 0) + 1
    logc = []
    a, why = sw.ask_claude(client, c, logc, budget=limit - usd.get(day, 0))
    usd[day] = round(usd.get(day, 0) + sw.cost(logc), 4)
    api['usd'] = {k: v for k, v in usd.items() if k >= (t - datetime.timedelta(days=14)).strftime('%Y-%m-%d')}
    if a is None:
        if '401' in why or 'invalid x-api-key' in why or 'authentication' in why:
            api.update(invalidAt=iso(t), invalidTs=time.time(), error=why[:200])
            log.append('API writer: the ANTHROPIC_API_KEY secret is not valid (401); the hourly news task writes the drafts')
        else:
            log.append(f"API writer failed: {r['title'][:80]} | {why}")
            if tries[r['key']] >= 2 or 'API error' not in why:
                state.setdefault('writeFailed', {})[r['key']] = why[:200]
        return []
    api.pop('invalidAt', None); api.pop('error', None)
    if a.get('decision') != 'publish':
        state.setdefault('writeFailed', {})[r['key']] = 'Not written: ' + str(a.get('reason') or '')[:240]
        log.append(f"API writer refused: {r['title'][:80]} | {a.get('reason')}")
        return []
    bad = sw.validate(a)
    if bad:
        state.setdefault('writeFailed', {})[r['key']] = 'Not written: ' + ', '.join(bad)
        return []
    import known_sources
    ids = known_sources.collect()[0]
    n, refused = sw.build(c, a, now(), ids)
    sw.attribution_gate(n)
    mark_draft(n, r, a, None, t)       # a draft from the start: the photo step never publishes it
    sw.save(n)
    ok, note = sw.attach_photo(n, a)
    n = json.load(open(os.path.join(NEWS, n['id'] + '.json'), encoding='utf-8'))
    mark_draft(n, r, a, note if not ok else None, t)
    sw.save(n)
    log.append(f"API writer: wrote draft {n['id']} for review" + ('' if ok else f' (no photo: {note})'))
    return [n['id']]


def mark_draft(n, r, a, photo_note, t):
    """a desk draft: never published by itself; the internal source record stays in sportsDesk (admin only)."""
    claim = {'transfer-rumour': 'rumour', 'transfer-confirmed': 'confirmed', 'result': 'confirmed', 'news': 'confirmed'}.get((a or {}).get('storyType'), r.get('claim') or 'reported')
    n['published'] = False
    n['heldBy'] = 'sports-review'
    n['heldAt'] = iso(t)
    if photo_note:
        n['imagePending'] = True
        n['imageNote'] = photo_note[:400]
    n['sportsCategories'] = [c for c in (r.get('categories') or []) if c][:4]
    n['sportsDesk'] = {'key': r['key'], 'source': r['source'], 'sourceUrl': r['url'], 'originalTitle': r['title'],
                       'originalPublishedAt': r.get('publishedAt'), 'collectedAt': r['collectedAt'], 'claim': claim,
                       'category': r.get('category'), 'requestedBy': r.get('requestedBy'), 'draftedAt': iso(t),
                       'writer': 'sports-desk (Claude API)', 'official': bool((a or {}).get('officialAnnouncement'))}


# ---------------------------------------------------------------- status for /admin/

def status(cfg, state, queue, t, counts, log):
    rep = {x['id']: x for x in load(REPORT, {}).get('sources', [])}
    day = iso(t)[:10]
    by = {}
    for x in queue:
        by.setdefault(x['src'], []).append(x)
    srcs = []
    for s in cfg.get('sources', []):
        ss = state['sources'].get(s['id'], {})
        mine = by.get(s['id'], [])
        last24 = sum(1 for x in mine if x['col'] >= iso(t - datetime.timedelta(hours=24)))
        st = ss.get('status') or (rep.get(s['id']) or {}).get('status') or 'not tested yet'
        srcs.append({'id': s['id'], 'name': s['name'], 'group': s.get('group'), 'homepage': s['homepage'], 'enabled': s.get('enabled', True),
                     'status': st, 'connection': 'connected' if st == 'operational' else 'failing' if st in ('failing', 'unavailable') else 'not connected' if st != 'disabled' else 'disabled',
                     'workingFeeds': ss.get('working') or [], 'lastCheckAt': ss.get('lastCheckAt'), 'lastSuccessAt': ss.get('lastOkAt'),
                     'lastNewAt': ss.get('lastNewAt'), 'lastError': ss.get('lastError'), 'lastErrorAt': ss.get('lastErrorAt'),
                     'collected24h': last24, 'collectedToday': (ss.get('days') or {}).get(day, 0), 'collectedTotal': ss.get('collectedTotal', 0),
                     'inQueue': len(mine), 'newest': {'publishedAt': ss.get('newestPub'), 'title': ss.get('newestTitle')} if ss.get('newestPub') else None,
                     'needs': (rep.get(s['id']) or {}).get('needs') or NEEDS.get(st, ''), 'discoveryErrors': ss.get('discoveryErrors')})
    tally = {}
    for x in queue:
        tally[x['st']] = tally.get(x['st'], 0) + 1
    cats = {}
    for x in queue:
        for c in x.get('cats') or []:
            cats[c] = cats.get(c, 0) + 1
    api = state.get('api', {})
    return {'about': 'Sports Desk status (tools/sports_desk.py, every 5 minutes on GitHub Actions). Read by /admin/ -> Sports Desk.',
            'updatedAt': iso(t), 'intervalMinutes': 5, 'settings': cfg.get('settings'),
            'counts': tally, 'lastCheck': counts, 'categories': cats,
            'operational': sum(1 for x in srcs if x['status'] == 'operational'), 'sources': srcs,
            'writer': {'api': 'not configured' if not os.environ.get('ANTHROPIC_API_KEY') else
                       ('key not valid since ' + api['invalidAt']) if api.get('invalidAt') else 'on',
                       'usdToday': (api.get('usd') or {}).get(day, 0), 'hourlyTask': 'the hourly news task writes the requested drafts (requests.json)'},
            'log': (log + state.get('log', []))[:80]}


def cycle(state_dir):
    t = now()
    cfg = load(CFG, {})
    os.makedirs(state_dir, exist_ok=True)
    sp = lambda n: os.path.join(state_dir, n)
    state = load(sp('state.json'), {})
    queue = load(sp('queue.json'), {}).get('items', [])
    log = []
    if cfg.get('settings', {}).get('collect', True) is False:
        log.append('collection switched off in /admin/')
        found = []
    else:
        net = Net(state.setdefault('robots', {}))
        found = collect(cfg, state, t, net, log)
    site_urls, site_arts = site_index(t=t)
    counts = process(cfg, state, queue, found, t, site_urls, site_arts)
    counts['read'] = len(found)
    # an item that was in the queue first and is now on the website (the hourly task wrote it): duplicate of it
    arts = desk_articles()
    for x in queue:
        if x['st'] == 'pending' and x['k'] not in arts:
            sid = site_urls.get(norm(x['url']))
            if sid:
                x.update(st='duplicate', dup={'kind': 'site', 'id': sid})
    for k, why in (state.get('writeFailed') or {}).items():
        for x in queue:
            if x['k'] == k:
                x['writeFailed'] = why
    sync(queue, load(DECISIONS, {}), arts, t)
    reqs = requests(cfg, state, queue, t)
    written = api_write(cfg, state, reqs, t, log)
    if written:
        arts = desk_articles(); sync(queue, load(DECISIONS, {}), arts, t)
        reqs = [r for r in reqs if r['key'] not in arts]
    changed, published = review(cfg, arts, t, log)
    sync(queue, load(DECISIONS, {}), desk_articles(), t)
    # keep: 7 days (keepDays), never more than MAX_ITEMS (drafts / decided items are kept longest)
    keep = (t - datetime.timedelta(days=float(cfg.get('settings', {}).get('keepDays') or 7))).isoformat()
    queue = [x for x in queue if x['col'] >= keep or x['st'] in ('drafting', 'review', 'approved')]
    queue.sort(key=lambda x: (x.get('pub') or x['col']), reverse=True)
    if len(queue) > MAX_ITEMS:
        keepers = [x for x in queue if x['st'] in ('drafting', 'review', 'approved')]
        rest = [x for x in queue if x not in keepers]
        queue = keepers + rest[:MAX_ITEMS - len(keepers)]
        queue.sort(key=lambda x: (x.get('pub') or x['col']), reverse=True)
    seen_cut = (t - datetime.timedelta(days=10)).strftime('%Y-%m-%d')
    state['seen'] = {k: v for k, v in state.get('seen', {}).items() if v >= seen_cut}
    state['log'] = (log + state.get('log', []))[:80]
    stat = status(cfg, state, queue, t, counts, log)
    dump(sp('queue.json'), {'about': 'Sports Desk queue: every story collected in the last 7 days. Internal (admin only): the '
                                    'original headline and link are never shown on the website.', 'updatedAt': iso(t), 'items': queue}, indent=None)
    dump(sp('status.json'), stat)
    dump(sp('requests.json'), {'about': 'Stories the owner asked to write (and automatic breaking drafts). The hourly news task '
                                        'writes each as a DRAFT (tools/news_task_prompt.md, SPORTS DESK REQUESTS).', 'updatedAt': iso(t), 'items': reqs})
    dump(sp('state.json'), state, indent=None)
    print(f"sports desk: read {counts['read']}, new {counts['new']}, duplicates {counts['duplicate']}, old {counts['old']}, "
          f"skipped {counts['skipped']}; queue {len(queue)} ({', '.join(f'{k} {v}' for k, v in sorted(stat['counts'].items()))}); "
          f"{stat['operational']}/{len(stat['sources'])} sources operational; requests {len(reqs)}; drafts checked {len(changed)}")
    for x in log:
        print('  ' + x)
    for nid in written:
        print(f'drafted {nid}')
    for nid in published:
        print(f'published {nid}')
    return 0


# ---------------------------------------------------------------- self-test (no network)

def test():
    cfg = load(CFG, {})
    assert len(cfg['sources']) == 20, len(cfg['sources'])
    assert len(cfg['categories']) == 18, len(cfg['categories'])
    for c in cfg['categories']:
        for l in ('so',) + WRITE_LANGS:
            assert c.get(l), (c['slug'], l)
        cat_rx(c)
    src = {s['id']: s for s in cfg['sources']}
    cat = lambda sid, feed, title, desc='': categories(cfg, src[sid], feed, title, desc)
    sp, cs = cat('bbcsport', 'https://feeds.bbci.co.uk/sport/football/rss.xml', 'Arsenal beat Chelsea 2-1 in Premier League thriller')
    assert sp == 'football' and cs[0] == 'premier-league' and 'natiijooyinka-tooska' in cs and 'kubadda-cagta' in cs, cs
    sp, cs = cat('flashscore', 'https://www.flashscore.com/sitemap/fsnews-sitemap-news.xml', "Caulker's Column: Football on Boxing Day an important tradition despite player sacrifices")
    assert sp == 'football' and 'feerka-mma' not in cs, (sp, cs)
    sp, cs = cat('goal', 'https://www.goal.com/en/sitemap/google-news.xml', "De la Fuente: beating France tops Spain's wish list for 2027")
    assert 'natiijooyinka-tooska' not in cs, cs
    sp, cs = cat('skysports', 'https://www.skysports.com/rss/12691', 'Real Madrid set to bid for Wirtz')
    assert cs[0] == 'iibka-ciyaartoyda' and 'la-liga' in cs, cs
    sp, cs = cat('espncricinfo', 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml', 'India win by five wickets')
    assert sp == 'cricket' and cs == ['cricket'], (sp, cs)
    sp, cs = cat('nba', 'https://www.nba.com/news/rss.xml', 'Lakers top Celtics behind LeBron')
    assert sp == 'basketball' and cs[0] == 'kubadda-koleyga', cs
    sp, cs = cat('formula1', 'https://www.formula1.com/en/latest/all.xml', 'Verstappen takes pole in Abu Dhabi')
    assert cs == ['formula-1'], cs
    sp, cs = cat('ufc', 'https://www.ufc.com/rss/news', 'Title fight set for UFC 330')
    assert cs == ['feerka-mma'], cs
    sp, cs = cat('cbssports', 'https://www.cbssports.com/rss/headlines/', 'Chiefs quarterback ruled out for NFL playoff game')
    assert sp == 'other' and cs == [], (sp, cs)
    sp, cs = cat('bbcsport', 'https://feeds.bbci.co.uk/sport/football/african/rss.xml', 'Somalia Ocean Stars name squad for Cecafa')
    assert cs[0] == 'kubadda-cagta-soomaaliya', cs
    sp, cs = cat('goal', 'https://www.goal.com/feeds/en/news', 'Tactical analysis: why Barcelona press so high', '')
    assert 'falanqeynta-ciyaaraha' in cs and 'la-liga' in cs, cs
    assert title_from_link('https://www.flashscore.com/news/arsenal-sack-mikel-arteta-after-fulham-defeat/AbCd1234/') == 'Arsenal sack mikel arteta after fulham defeat'
    assert claim_of('Real Madrid set to bid for Wirtz') == 'rumour'
    assert claim_of('Liverpool complete signing of Guehi') == 'confirmed'
    assert claim_of('Salah ruled out reportedly for a month') == 'reported'
    assert claim_of('Chelsea beat Arsenal 2-0') == 'confirmed'
    assert same('Arsenal beat Chelsea 2-1 at the Emirates', 'Chelsea lose 2-1 to Arsenal at the Emirates')
    assert not same('Arsenal beat Chelsea', 'Real Madrid sign Wirtz')
    # duplicates, queue grouping and the Pending Review default
    t = datetime.datetime(2026, 12, 25, 12, 0, tzinfo=EAT)
    state = {'sources': {s: {} for s in src}}
    queue = []
    mk = lambda u, title, mins=30: {'url': u, 'title': title, 'description': '', 'publishedAt': iso(t - datetime.timedelta(minutes=mins))}
    found = [(src['bbcsport'], 'https://feeds.bbci.co.uk/sport/football/rss.xml', mk('https://www.bbc.com/sport/football/1', 'Arsenal sack Mikel Arteta after defeat by Fulham')),
             (src['skysports'], 'https://www.skysports.com/rss/12040', mk('https://www.skysports.com/x/2', 'Mikel Arteta sacked by Arsenal after Fulham defeat')),
             (src['espn'], 'https://www.espn.com/espn/rss/soccer/news', mk('https://www.espn.com/x/3', 'Mikel Arteta: Arsenal confirm sacking after Fulham loss')),
             (src['goal'], 'https://www.goal.com/feeds/en/news', mk('https://www.goal.com/x/4', 'Best bets for the weekend: odds and tips')),
             (src['marca'], 'https://e00-marca.uecdn.es/rss/en/football.xml', mk('https://www.marca.com/x/5', 'Real Madrid beat Sevilla 3-0', 60 * 60)),
             (src['cbssports'], 'https://www.cbssports.com/rss/headlines/soccer/', mk('https://www.cbssports.com/x/6', 'Liverpool beat Spurs 2-0 at Anfield')),
             (src['bbcsport'], 'https://feeds.bbci.co.uk/sport/football/rss.xml', mk('https://www.bbc.com/sport/football/1', 'Arsenal sack Mikel Arteta after defeat by Fulham'))]
    site_urls = {norm('https://www.cbssports.com/x/6'): '2026-12-25-liverpool-spurs'}
    c = process(cfg, state, queue, found, t, site_urls, [{'id': 'x', 'title': 'Something else entirely', 'published': True}])
    assert c == {'new': 1, 'duplicate': 3, 'old': 1, 'skipped': 1}, c
    first = queue[0]
    assert first['st'] == 'pending' and len(first['also']) == 2 and first['brk'] and first['pub'] and first['col'] == iso(t), first
    assert all(x['st'] == 'duplicate' for x in queue[1:]), [x['st'] for x in queue]
    assert queue[-1]['dup'] == {'kind': 'site', 'id': '2026-12-25-liverpool-spurs'}
    c2 = process(cfg, state, queue, [(src['skysports'], 'https://www.skysports.com/rss/12040', mk('https://www.skysports.com/x/9', 'Aston Villa latest: Buendia pens new deal')),
                                     (src['skysports'], 'https://www.skysports.com/rss/11095', mk('https://www.skysports.com/x/10', 'Aston Villa latest: Buendia pens new deal')),
                                     (src['athletic'], 'https://www.nytimes.com/athletic/rss/news/', mk('https://www.nytimes.com/athletic/x/11', 'Chiefs beat Broncos in NFL thriller'))], t, {}, [])
    assert c2 == {'new': 1, 'duplicate': 1, 'old': 0, 'skipped': 0, 'outOfScope': 1}, c2
    # decisions and requests
    cfg2 = json.loads(json.dumps(cfg)); cfg2['settings']['autoDraft'] = 'off'
    sync(queue, {'items': {first['k']: {'action': 'write', 'at': iso(t)}}}, {}, t)
    assert first['st'] == 'drafting'
    r = requests(cfg2, state, queue, t)
    assert len(r) == 1 and r[0]['key'] == first['k'] and r[0]['alsoFrom'], r
    sync(queue, {'items': {first['k']: {'action': 'reject', 'at': iso(t)}}}, {}, t)
    assert first['st'] == 'rejected'
    sync(queue, {'items': {first['k']: {'action': 'pending', 'at': iso(t)}}}, {}, t)
    assert first['st'] == 'pending'
    cfg2['settings']['autoDraft'] = 'breaking'; cfg2['settings']['draftsPerDay'] = 1
    r = requests(cfg2, state, queue, t)
    assert len(r) == 1 and r[0]['requestedBy'] == 'auto (breaking)', r
    assert not requests(cfg2, state, [dict(first, k='zz', st='pending')], t) and len(state['autoDrafts'][iso(t)[:10]]) == 1
    # a draft: checks and the automatic-publishing gate
    n = {'id': 't', 'title': 'Arsenal oo shaqada ka eryay Mikel Arteta', 'summary': 'Kooxda Arsenal ayaa maanta shaqada ka eryday tababare Mikel Arteta.',
         'body': 'x', 'published': False, 'heldBy': 'sports-review', 'sourceUrl': 'https://www.bbc.com/sport/football/1',
         'alsoReportedBy': [{'url': 'https://www.arsenal.com/news/x'}]}
    mark_draft(n, r[0], {'storyType': 'news'}, 'no photo', t)
    ck = checks(n)
    assert ck['confirmed'][0] and ck['twoSources'][0] and not ck['verifiedPhoto'][0] and not ck['nineLanguages'][0] and not ck['articleStandard'][0], ck
    assert n['published'] is False and n['heldBy'] == 'sports-review' and n['sportsDesk']['sourceUrl'], n
    mark_draft(n, r[0], {'storyType': 'transfer-rumour'}, None, t)
    assert not checks(n)['confirmed'][0]
    # sync with drafts
    arts = {first['k']: {'id': 'd1', 'published': False, 'heldBy': 'sports-review', 'sportsDesk': {'key': first['k']}}}
    sync(queue, {}, arts, t); assert first['st'] == 'review' and first['art'] == 'd1'
    arts[first['k']]['published'] = True; arts[first['k']].pop('heldBy')
    sync(queue, {}, arts, t); assert first['st'] == 'published'
    print('sports desk test OK: 20 sources, 18 categories, duplicates, decisions, requests, checks')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['test']:
        test()
    elif a[:1] == ['probe']:
        probe(a[a.index('--out') + 1] if '--out' in a else REPORT)
    elif a[:1] == ['cycle']:
        sys.exit(cycle(a[a.index('--state') + 1] if '--state' in a else '/tmp/desk'))
    else:
        print(__doc__)
