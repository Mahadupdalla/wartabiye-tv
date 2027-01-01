"""Shaqooyinka (the Jobs page, shaqooyin/): new jobs every hour, the jobs the owner posts, and worker profiles.

Owner's request (28 Dec 2026): a jobs page where a job seeker finds work and an employer finds workers; new jobs are
collected and added EVERY HOUR without the owner typing them ("adaa soo dhigaayo, Soomaaliya ka soo qaadaayo"), from
Somalia AND all over the world ("all world rabnaa meelkasta");
a worker's profile shows everything about them. Every job is shown in all 9 languages (so, en, ar, fr, nl, it, de, tr, es).

Owner's request (1 Jan 2027): 98% Somalia (ministries, immigration, the regional states Puntland, Jubaland, South West,
Galmudug, Hirshabelle, Banadir) and 2% East Africa, no jobs from outside. So only Somalia and East Africa adverts are kept
(region()), East Africa is at most 2 in 100 on the page, and Jobicy and Remotive are no longer read.

Where the jobs come from (official, free, allowed for re-use; nothing is scraped):
  * Official Somali government sites that publish vacancies through WordPress (GOV_WP).
  * ReliefWeb (UN OCHA): job adverts of the UN, NGOs, governments and companies, in Somalia (read first) and in
    every other country. API v2 with the repository variable RELIEFWEB_APPNAME (an approved appname, free:
    https://apidoc.reliefweb.int/), otherwise its public RSS feeds.
  * Jobicy: remote (online) jobs of companies all over the world, many open to applicants anywhere. Public API, no
    key; its rules: at most one pass an hour, keep Jobicy as the source and keep the Jobicy link (shown as "Ilaha").
  * Remotive: remote jobs worldwide. Public API, no key; its rules: at most 4 reads a day (so every 6 hours here),
    link back to the Remotive advert and name Remotive as the source.
The job's own employer is named (it is who hires); the advert's full text and the Apply button go to the original.
A job board is not a media outlet, so the owner's rule against naming other outlets in articles does not apply here;
the Jobs page still never shows anything from a news outlet.

Translation: the advert's title and a short summary (English) are translated into Somali and the 7 other languages.
  JOBS_TRANSLATOR=auto (default): Claude API when the secret ANTHROPIC_API_KEY is set (one call per job, model
  JOBS_MODEL, daily limit JOBS_DAILY_USD, default $1), otherwise the admin Worker's free Workers AI translator
  (workers/admin /ci/translate with from=en, GitHub OIDC login, at most JOBS_WORKER_PER_DAY jobs a day, default 10,
  so the owner's own articles keep their share of the free daily allowance). A job is shown only when all 9 languages
  are there; until then it waits for the next hour.
The owner's own jobs (data/jobs/posted/<id>.json) and worker profiles (data/jobs/profiles/<id>.json), written in
/admin/ in Somali, are translated the same way (from Somali), only the missing languages, never overwriting.

  python3 tools/jobs_feed.py fetch          read the sources, add new jobs to data/jobs/feed.json, drop closed ones
  python3 tools/jobs_feed.py translate      add the missing languages (feed, posted jobs, profiles)
  python3 tools/jobs_feed.py build          write data/jobs.json, the file the page reads (published items only)
  python3 tools/jobs_feed.py test           offline tests
"""
import datetime, glob, hashlib, html, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOBS = os.path.join(root, 'data', 'jobs')
FEED = os.path.join(JOBS, 'feed.json')
OUT = os.path.join(root, 'data', 'jobs.json')
LANGS = ('so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es')       # the 9 languages every item needs
EXTRA = ('zh', 'ru')                                              # the site also speaks these: page shows English text there
NAMES = {'so': 'Somali', 'en': 'English', 'ar': 'Modern Standard Arabic', 'fr': 'French', 'nl': 'Dutch', 'it': 'Italian',
         'de': 'German', 'tr': 'Turkish', 'es': 'Spanish'}
UA = 'WartabiyeTV-Jobs/1.0 (+https://www.wartabiyetv.com/shaqooyin/)'
KEEP_DAYS = 45            # an advert without a closing date is removed after this
MAX_JOBS = 400
PER_SOURCE = 40           # newest adverts read per source and run
SUMMARY_MAX = 420
MODEL = os.environ.get('JOBS_MODEL') or 'claude-opus-5-6'
MAX_USD_PER_DAY = float(os.environ.get('JOBS_DAILY_USD') or '1')
WORKER_PER_DAY = int(os.environ.get('JOBS_WORKER_PER_DAY') or '10')
PER_RUN = int(os.environ.get('JOBS_PER_RUN') or '8')
PRICE = {'claude-opus-5-6': (4e-6, 20e-6), 'claude-opus-5-5': (4e-6, 20e-6), 'claude-sonnet-5-6': (2e-6, 10e-6),
         'claude-haiku-5-5': (0.1e-6, 0.5e-6)}
EST_CALL_USD = 0.04


def now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)


def iso(t):
    return t.strftime('%Y-%m-%dT%H:%M:%SZ')


def parse_time(s):
    if not s:
        return None
    s = str(s).strip()
    for f in (lambda x: datetime.datetime.fromisoformat(x.replace('Z', '+00:00')),
              lambda x: datetime.datetime.strptime(x, '%a, %d %b %Y %H:%M:%S %z'),
              lambda x: datetime.datetime.strptime(x, '%a, %d %b %Y %H:%M:%S %Z').replace(tzinfo=datetime.timezone.utc),
              lambda x: datetime.datetime.strptime(x[:10], '%Y-%m-%d').replace(tzinfo=datetime.timezone.utc),
              lambda x: datetime.datetime.strptime(x, '%d %b %Y').replace(tzinfo=datetime.timezone.utc)):
        try:
            t = f(s)
            if t.tzinfo is None:
                t = t.replace(tzinfo=datetime.timezone.utc)
            return t.astimezone(datetime.timezone.utc).replace(microsecond=0)
        except Exception:
            pass
    return None


def load(path, default):
    try:
        return json.load(open(path, encoding='utf-8'))
    except Exception:
        return default


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write('\n')
    os.replace(tmp, path)


# ------------------------------------------------------------------ text
def text_of(h):
    """Plain text of an advert's HTML (paragraphs kept, tags and scripts removed)."""
    h = re.sub(r'(?is)<(script|style|iframe|object)[^>]*>.*?</\1>', ' ', str(h or ''))
    h = re.sub(r'(?i)<br\s*/?>|</p>|</li>|</h\d>|</div>|</tr>', '\n', h)
    h = re.sub(r'(?i)<li[^>]*>', '\n• ', h)
    h = re.sub(r'<[^>]+>', ' ', h)
    h = html.unescape(h).replace('\xa0', ' ')
    lines = [re.sub(r'[ \t\r\f\v]+', ' ', x).strip() for x in h.split('\n')]
    out, blank = [], False
    for x in lines:
        if not x:
            blank = True
            continue
        if blank and out and not x.startswith('• '):
            out.append('')
        out.append(x)
        blank = False
    return '\n'.join(out).strip()


def clip(s, n):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    if len(s) <= n:
        return s
    cut = s[:n]
    m = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
    if m > n * 0.5:
        return cut[:m + 1]
    return cut.rsplit(' ', 1)[0].rstrip(',;:') + '…'


BOILER = re.compile(r'(?i)^(about (us|the (company|organi[sz]ation|role|job))|who we are|organi[sz]ation(al)? (background|context)|background|'
                    r'job (description|summary|purpose)|position (summary|description)|overview|summary)\s*:?\s*$')


def summary_of(desc):
    """A short summary from the advert's first real sentences (headings like 'Background' skipped)."""
    parts = [p for p in (x.strip() for x in str(desc or '').split('\n')) if p and not BOILER.match(p) and len(p) > 25]
    return clip(' '.join(parts[:4]), SUMMARY_MAX)


def safe_url(u):
    u = str(u or '').strip()
    return u if re.match(r'^https://[^\s"<>]+$', u) else ''


def job_id(prefix, key):
    return prefix + '-' + re.sub(r'[^a-z0-9]+', '', str(key).lower())[:24] if re.fullmatch(r'[A-Za-z0-9_-]{1,24}', str(key)) \
        else prefix + '-' + hashlib.sha1(str(key).encode()).hexdigest()[:12]


# ------------------------------------------------------------------ sources
def http(url, data=None, headers=None, timeout=40):
    h = {'User-Agent': UA, 'Accept': 'application/json, application/rss+xml, application/xml;q=0.9, */*;q=0.5'}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h, method='POST' if data else 'GET')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def reliefweb_api(appname, somalia=True):
    body = {'limit': PER_SOURCE, 'sort': ['date.created:desc'], 'profile': 'full',
            'fields': {'include': ['title', 'url', 'url_alias', 'body', 'how_to_apply', 'date.created', 'date.closing', 'source.name',
                                   'source.shortname', 'city.name', 'country.name', 'type.name', 'career_categories.name', 'experience.name']}}
    if somalia:
        body['filter'] = {'field': 'country.iso3', 'value': 'SOM'}
    raw = http('https://api.reliefweb.int/v2/jobs?appname=' + urllib.parse.quote(appname), json.dumps(body).encode(),
               {'Content-Type': 'application/json'})
    out = []
    for it in json.loads(raw).get('data') or []:
        f = it.get('fields') or {}
        desc = text_of(f.get('body-html') or f.get('body') or '')
        names = lambda k: [x.get('name') for x in (f.get(k) or []) if x.get('name')]
        out.append({'id': job_id('rw', it.get('id')), 'source': 'ReliefWeb', 'url': safe_url(f.get('url_alias') or f.get('url')),
                    'org': ', '.join(names('source')[:2]), 'logo': '', 'country': ', '.join(names('country')[:2]) or ('Somalia' if somalia else ''),
                    'city': ', '.join(names('city')[:3]), 'remote': False, 'type': ', '.join(names('type')[:2]),
                    'category': ', '.join(names('career_categories')[:2]), 'level': ', '.join(names('experience')[:1]),
                    'postedAt': iso(parse_time((f.get('date') or {}).get('created')) or now()),
                    'closingAt': iso(parse_time((f.get('date') or {}).get('closing'))) if (f.get('date') or {}).get('closing') else '',
                    'title': clip(f.get('title'), 160), 'summary': summary_of(desc), 'original': clip(desc, 6000)})
    return out


RSS_SOMALIA = 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C216%29'   # C216 = Somalia
RSS_WORLD = 'https://reliefweb.int/jobs/rss.xml'


def reliefweb_rss(raw=None, url=RSS_SOMALIA):
    raw = raw if raw is not None else http(url)
    rss = ET.fromstring(raw)
    out = []
    for it in rss.iter('item'):
        g = lambda k: (it.findtext(k) or '').strip()
        link = safe_url(g('link'))
        if not link:
            continue
        desc_html = g('description')
        desc = text_of(desc_html)
        meta = {}
        # the feed's description starts with "Organization: …", "Country: …", "City: …", "Closing date: …" lines
        for line in desc.split('\n')[:12]:
            m = re.match(r'^(Organi[sz]ation|Country|City|Closing date|Posted|Source|Type|Career category|Experience)s?\s*:\s*(.+)$', line.strip(), re.I)
            if m:
                meta[m.group(1).lower()[:5]] = m.group(2).strip()
        body = '\n'.join(l for l in desc.split('\n') if not re.match(r'^(Organi[sz]ation|Country|City|Closing date|Posted|Source|Type|Career category|Experience)s?\s*:', l.strip(), re.I)).strip()
        num = re.search(r'/job/(\d+)', link)
        out.append({'id': job_id('rw', num.group(1) if num else link), 'source': 'ReliefWeb', 'url': link,
                    'org': meta.get('organ') or meta.get('sourc') or (it.findtext('author') or '').strip(), 'logo': '',
                    'country': meta.get('count') or ('Somalia' if 'C216' in url else ''), 'city': meta.get('city', ''), 'remote': False,
                    'type': meta.get('type', ''), 'category': meta.get('caree', ''), 'level': meta.get('exper', ''),
                    'postedAt': iso(parse_time(g('pubDate')) or now()),
                    'closingAt': iso(parse_time(meta['closi'])) if meta.get('closi') and parse_time(meta['closi']) else '',
                    'title': clip(g('title'), 160), 'summary': summary_of(body), 'original': clip(body, 6000)})
    return out[:PER_SOURCE]


def jobicy(raw=None):
    raw = raw if raw is not None else http('https://jobicy.com/api/jobs?count=%d' % PER_SOURCE)
    out = []
    for j in json.loads(raw).get('jobs') or []:
        url = safe_url(j.get('url'))
        if not url or not j.get('id'):
            continue
        desc = text_of(j.get('jobDescription') or j.get('jobExcerpt') or '')
        typ = j.get('jobType')
        out.append({'id': job_id('jy', j['id']), 'source': 'Jobicy', 'url': url, 'org': clip(j.get('companyName'), 90),
                    'logo': safe_url(j.get('companyLogo')) if j.get('companyLogo') else '', 'country': '', 'city': '',
                    'remote': True, 'geo': clip(j.get('jobGeo') or 'Anywhere', 60),
                    'type': ', '.join(typ) if isinstance(typ, list) else str(typ or ''),
                    'category': ', '.join(j.get('jobIndustry') or []) if isinstance(j.get('jobIndustry'), list) else str(j.get('jobIndustry') or ''),
                    'level': str(j.get('jobLevel') or '') if str(j.get('jobLevel') or '') != 'Any' else '',
                    'postedAt': iso(parse_time(j.get('pubDate')) or now()),
                    'closingAt': iso(parse_time(j.get('expiryDate'))) if parse_time(j.get('expiryDate')) else '',
                    'title': clip(html.unescape(j.get('jobTitle') or ''), 160),
                    'summary': summary_of(text_of(j.get('jobExcerpt') or '') or desc), 'original': clip(desc, 6000)})
    return out


def remotive(raw=None):
    raw = raw if raw is not None else http('https://remotive.com/api/remote-jobs?limit=%d' % PER_SOURCE)
    out = []
    for j in json.loads(raw).get('jobs') or []:
        url = safe_url(j.get('url'))
        if not url or not j.get('id'):
            continue
        desc = text_of(j.get('description') or '')
        out.append({'id': job_id('rm', j['id']), 'source': 'Remotive', 'url': url, 'org': clip(j.get('company_name'), 90),
                    'logo': safe_url(j.get('company_logo')), 'country': '', 'city': '', 'remote': True,
                    'geo': clip(j.get('candidate_required_location') or 'Worldwide', 60),
                    'type': str(j.get('job_type') or '').replace('_', ' '), 'category': str(j.get('category') or ''), 'level': '',
                    'salary': clip(j.get('salary'), 60), 'postedAt': iso(parse_time(j.get('publication_date')) or now()), 'closingAt': '',
                    'title': clip(html.unescape(j.get('title') or ''), 160), 'summary': summary_of(desc), 'original': clip(desc, 6000)})
    return out


def due(feed, name, hours):
    """A source with a reading limit (Remotive: 4 a day) is read only when its last read is old enough."""
    last = parse_time(((feed.get('lastRead') or {}).get(name)))
    return not last or now() - last >= datetime.timedelta(hours=hours) - datetime.timedelta(minutes=10)


def sources():
    app = (os.environ.get('RELIEFWEB_APPNAME') or '').strip()
    if app:
        rw = [('ReliefWeb Somalia', lambda: reliefweb_api(app, True), 0), ('ReliefWeb world', lambda: reliefweb_api(app, False), 0)]
    else:
        rw = [('ReliefWeb Somalia', lambda: reliefweb_rss(None, RSS_SOMALIA), 0), ('ReliefWeb world', lambda: reliefweb_rss(None, RSS_WORLD), 0)]
        # a feed gives only its newest adverts, so Somalia is also read by job type and by experience (more adverts)
        rw += [('ReliefWeb Somalia ' + k, (lambda q=q: reliefweb_rss(None, RSS_SOMALIA.replace('%28C216%29', '%28C216%29_%28' + q + '%29'))), 0)
               for k, q in (('jobs', 'TY263'), ('consultancies', 'TY264'), ('internships', 'TY265'), ('0-2y', 'E258'), ('3-4y', 'E259'),
                            ('5-9y', 'E260'), ('10y+', 'E261'))]
    # Mahad, 1 Jan 2027: "98% Somalia (ministries, immigration, the regional states) and 2% East Africa, no jobs from
    # outside". Jobicy and Remotive (remote jobs worldwide) are no longer read; the world feed is kept only for East Africa.
    # (Workday careers sites, WORKDAY below, answered 429 Too Many Requests to the hourly job on 1 Jan 2027: not read)
    return rw + [(n, (lambda u=u, n=n: wordpress_jobs(u, n)), 0) for n, u in GOV_WP]


# employers' own careers sites on Workday (their public job search, the same one the careers page uses): the adverts
# in Somalia (searched by the word "Somalia", kept only when the advert's place is in Somalia or East Africa)
WORKDAY = [('UNHCR', ('unhcr.wd3.myworkdayjobs.com', 'unhcr', 'External', 'UNHCR')),
           ('WFP', ('wfp.wd3.myworkdayjobs.com', 'wfp', 'job_openings', 'World Food Programme (WFP)')),
           ('IRC', ('rescue.wd1.myworkdayjobs.com', 'rescue', 'rescue_careers', 'International Rescue Committee (IRC)'))]


def posted_ago(s, t=None):
    """Workday's "Posted Today", "Posted Yesterday", "Posted 3 Days Ago", "Posted 30+ Days Ago" as a time."""
    t = t or now()
    s = str(s or '').lower()
    if 'today' in s:
        return t
    if 'yesterday' in s:
        return t - datetime.timedelta(days=1)
    m = re.search(r'(\d+)\+?\s*day', s)
    return t - datetime.timedelta(days=int(m.group(1))) if m else t


def workday_jobs(host, tenant, site, org, raw=None, detail=None):
    base = f'https://{host}/wday/cxs/{tenant}/{site}'
    if raw is None:
        raw = http(base + '/jobs', json.dumps({'appliedFacets': {}, 'limit': 20, 'offset': 0, 'searchText': 'Somalia'}).encode(),
                   {'Content-Type': 'application/json', 'Accept': 'application/json'})
    out = []
    for it in (json.loads(raw).get('jobPostings') or []):
        path, title = it.get('externalPath') or '', clip(it.get('title'), 160)
        place = str(it.get('locationsText') or '')
        if not path.startswith('/job/') or not title:
            continue
        j = {'id': job_id('wd', tenant + '-' + path.rsplit('_', 1)[-1]), 'source': org, 'url': f'https://{host}/en-US/{site}{path}',
             'org': org, 'logo': '', 'country': '', 'city': place, 'remote': False, 'type': 'Job', 'category': '', 'level': '',
             'postedAt': iso(posted_ago(it.get('postedOn'))), 'closingAt': '', 'title': title, 'summary': '', 'original': ''}
        if not region(j) and not SO_RE.search(path):
            continue
        if not region(j):
            j['city'] = place if not re.match(r'^\d+ locations?$', place, re.I) else ''
            j['country'] = 'Somalia'
        try:
            d = detail(path) if detail else json.loads(http(base + path, headers={'Accept': 'application/json'}))
            info = d.get('jobPostingInfo') or {}
            desc = text_of(info.get('jobDescription') or '')
            j['summary'], j['original'] = summary_of(desc), clip(desc, 6000)
            if info.get('endDate'):
                j['closingAt'] = iso(parse_time(info['endDate'])) if parse_time(info['endDate']) else ''
            if info.get('location') and not j['city']:
                j['city'] = str(info['location'])
        except Exception:
            pass
        j['summary'] = j['summary'] or title
        out.append(j)
    return out


# official Somali government sites whose vacancies and terms of reference are published through WordPress
GOV_WP = [('Ministry of Energy and Water Resources (Federal Government of Somalia)',
           'https://moewr.gov.so/wp-json/wp/v2/awsm_job_openings?per_page=20')]

SO_RE = re.compile(r'somali|soomaali|mogadishu|muqdisho|banadir|banaadir|hargeisa|hargeysa|garowe|kismayo|kismaayo|baidoa|baydhabo|bosaso|boosaaso|'
                   r'galkayo|gaalkacyo|beledweyne|beled weyne|dhusamareb|dhuusamareeb|jowhar|jawhar|puntland|jubaland|jubbaland|galmudug|'
                   r'hirshabelle|hirshabeelle|south ?west state|burao|borama|berbera|dhobley|doolow|dollow|luuq|bardhere|garbahaarey|afgooye|'
                   r'balcad|adado|cadaado|abudwak|qardho|las anod|laascaanood|erigavo|ceerigaabo|xudur|hudur|baraawe|marka|merca', re.I)
EA_RE = re.compile(r'kenya|ethiopia|djibouti|eritrea|uganda|tanzania|rwanda|burundi|south sudan|nairobi|addis ababa|jijiga|dadaab|garissa|kampala', re.I)


def region(j):
    """'so' (Somalia), 'ea' (East Africa) or '' (elsewhere: not shown)."""
    s = ' '.join(str(j.get(k) or '') for k in ('country', 'city', 'geo'))
    if SO_RE.search(s):
        return 'so'
    if EA_RE.search(s):
        return 'ea'
    return ''


def wordpress_jobs(url, org, raw=None):
    raw = raw if raw is not None else http(url)
    out = []
    for it in json.loads(raw) or []:
        link = safe_url(it.get('link'))
        title = text_of((it.get('title') or {}).get('rendered') or '').replace('\n', ' ').strip()
        if not link or not title:
            continue
        desc = text_of((it.get('content') or {}).get('rendered') or '')
        out.append({'id': job_id('gov', url.split('/')[2] + '-' + str(it.get('id'))), 'source': org, 'url': link, 'org': org, 'logo': '',
                    'country': 'Somalia', 'city': '', 'remote': False, 'type': 'Government', 'category': '', 'level': '',
                    'postedAt': iso(parse_time(it.get('date_gmt') and it['date_gmt'] + 'Z') or now()), 'closingAt': '',
                    'title': clip(title, 160), 'summary': summary_of(desc) or clip(title, 160), 'original': clip(desc, 6000)})
    return out


def merge(feed, new, t):
    """Add new adverts (an advert already there keeps its translations), drop closed and old ones."""
    have = {j['id']: j for j in feed.get('jobs') or []}
    added = 0
    for j in new:
        if not j.get('title') or not j.get('url'):
            continue
        old = have.get(j['id'])
        j['en'] = {'title': j.pop('title'), 'summary': j.pop('summary')}
        if old:
            # the same advert: keep what was translated if the English text did not change
            if old.get('en') == j['en']:
                for k in LANGS + EXTRA:
                    if k != 'en' and old.get(k):
                        j[k] = old[k]
            j['firstSeen'] = old.get('firstSeen') or iso(t)
        else:
            j['firstSeen'] = iso(t)
            added += 1
        have[j['id']] = j
    keep = []
    for j in have.values():
        close = parse_time(j.get('closingAt'))
        posted = parse_time(j.get('postedAt')) or t
        if close and close + datetime.timedelta(days=1) < t:
            continue
        if not close and posted < t - datetime.timedelta(days=KEEP_DAYS):
            continue
        keep.append(j)
    # when there are too many, keep the translated (published) adverts first: they were being pushed out
    # by newer, untranslated ones and the Jobs page shrank (29-30 Dec 2026)
    done = lambda j: complete(j, 'en')
    keep.sort(key=lambda j: (done(j), j.get('postedAt') or ''), reverse=True)
    keep = keep[:MAX_JOBS]
    keep.sort(key=lambda j: j.get('postedAt') or '', reverse=True)
    feed['jobs'] = keep
    return added


def fetch():
    t = now()
    feed = load(FEED, {'jobs': []})
    status, total = [], 0
    feed.setdefault('lastRead', {})
    for name, fn, hours in sources():
        if hours and not due(feed, name, hours):
            status.append({'source': name, 'ok': True, 'skipped': f'read every {hours} hours'})
            continue
        try:
            got = [j for j in fn() if region(j)]
            n = merge(feed, got, t)
            total += n
            feed['lastRead'][name] = iso(t)
            status.append({'source': name, 'ok': True, 'read': len(got), 'new': n})
        except Exception as e:
            status.append({'source': name, 'ok': False, 'error': str(e)[:200]})
        time.sleep(1)
    feed['jobs'] = [j for j in feed.get('jobs') or [] if region(j)]
    feed['checkedAt'] = iso(t)
    feed['sources'] = status
    feed['about'] = 'Written every hour by tools/jobs_feed.py (.github/workflows/jobs.yml). Do not edit: the owner posts jobs in /admin/ (data/jobs/posted/).'
    save(FEED, feed)
    print(json.dumps(status, ensure_ascii=False))
    print(f'{total} new adverts, {len(feed["jobs"])} kept')


# ------------------------------------------------------------------ translation
def numbers(s):
    s = str(s or '').translate(str.maketrans('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'))
    return set(re.findall(r'\d+', s))


def ok(src, t):
    """'' when a translation can be used (title and summary there, the same numbers), else why not."""
    if not str(t.get('title') or '').strip():
        return 'no title'
    if src.get('summary') and not str(t.get('summary') or '').strip():
        return 'no summary'
    extra = numbers(t.get('title', '') + ' ' + t.get('summary', '')) - numbers(src.get('title', '') + ' ' + src.get('summary', ''))
    if extra:
        return f'numbers not in the original: {sorted(extra)[:6]}'
    for k in ('title', 'summary'):   # a broken translation repeats one word ("Qalabka Qalabka Qalabka …", 1 Jan 2027)
        w = re.findall(r'\w+', str(t.get(k) or '').lower())
        if len(w) >= 6 and max(w.count(x) for x in set(w)) > max(4, len(w) * 0.3):
            return f'{k}: one word repeated'
    return ''


class Worker:
    """The admin Worker's free translator (workers/admin /ci/translate), the same login as tools/owner_translate.py."""
    def __init__(self, base):
        self.base, self.tok, self.tok_at = base.rstrip('/') + '/', '', 0

    def token(self):
        if self.tok and time.time() - self.tok_at < 180:
            return self.tok
        url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=wartabiye-admin'
        req = urllib.request.Request(url, headers={'Authorization': 'bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
        with urllib.request.urlopen(req, timeout=30) as r:
            self.tok, self.tok_at = json.load(r)['value'], time.time()
        return self.tok

    def one(self, lang, src, frm):
        body = json.dumps({'lang': lang, 'from': frm, 'title': src.get('title', ''), 'summary': src.get('summary', ''),
                           'body': src.get('body', '')}).encode()
        req = urllib.request.Request(self.base + 'ci/translate', data=body, method='POST', headers={
            'Authorization': 'Bearer ' + self.token(), 'Content-Type': 'application/json', 'User-Agent': 'wartabiye-jobs'})
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f'worker {e.code}: {e.read()[:400].decode("utf-8", "replace")}')

    def all(self, src, frm, langs):
        res = {}
        for lang in langs:
            r = self.one(lang, src, frm)
            res[lang] = {k: str(r.get(k) or '').strip() for k in ('title', 'summary', 'body') if r.get(k)}
        return res, 0.0


SYSTEM = """You translate job adverts and job seekers' profiles for the Jobs page of Wartabiye TV (wartabiyetv.com), a Somali news website.
You receive a short text (a title, a summary and sometimes a body) in {src}. Translate it faithfully into each language asked for, in clear, natural, standard language: Somali (so), English (en), Modern Standard Arabic (ar), French (fr), Dutch (nl), Italian (it), German (de), Turkish (tr), Spanish (es).
Rules: keep every name of an organisation, company, person, place and every number, date and amount exactly (Western digits 0-9 in every language); keep job titles accurate (in Somali use the words Somali readers use, for example "Sarkaal", "Kaaliye", "Maamule", "Isku-duwe", "Khabiir"); add nothing that is not in the text (no advice, no notes, no sources, no links); keep the paragraph breaks of a body. Answer with the JSON object only."""


class Claude:
    def __init__(self):
        import anthropic
        self.anthropic = anthropic
        self.client = anthropic.Anthropic(max_retries=2, timeout=180)

    def all(self, src, frm, langs):
        fields = [k for k in ('title', 'summary', 'body') if src.get(k)]
        obj = {'type': 'object', 'additionalProperties': False, 'required': fields,
               'properties': {k: {'type': 'string'} for k in fields}}
        schema = {'type': 'object', 'additionalProperties': False, 'required': list(langs), 'properties': {l: obj for l in langs}}
        user = (f'Source language: {NAMES[frm]}\nTranslate into: {", ".join(langs)}\n\n'
                + json.dumps({k: src[k] for k in fields}, ensure_ascii=False))
        with self.client.messages.stream(
                model=MODEL, max_tokens=16000,
                system=[{'type': 'text', 'text': SYSTEM.format(src=NAMES[frm]), 'cache_control': {'type': 'ephemeral'}}],
                messages=[{'role': 'user', 'content': user}],
                output_config={'effort': 'low', 'format': {'type': 'json_schema', 'schema': schema}}) as s:
            msg = s.get_final_message()
        u = msg.usage
        pin, pout = PRICE.get(MODEL, PRICE['claude-opus-5-6'])
        usd = (u.input_tokens or 0) * pin + (u.output_tokens or 0) * pout + (getattr(u, 'cache_read_input_tokens', 0) or 0) * pin / 10
        if msg.stop_reason != 'end_turn':
            raise RuntimeError(f'Claude stopped: {msg.stop_reason}')
        text = ''.join(b.text for b in msg.content if getattr(b, 'type', '') == 'text')
        return json.loads(text), usd


def free_translator():
    if os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL') and os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN'):
        url = (load(os.path.join(root, 'data', 'admin.json'), {}) or {}).get('url') or ''
        if url.startswith('https://'):
            return Worker(url)
    return None


def bad_key(e):
    """The Claude key is refused (401 / 403): the free translator takes over for this run."""
    return bool(re.search(r'\b(401|403)\b|invalid x-api-key|authentication_error|permission_error', str(e)))


def translator():
    mode = (os.environ.get('JOBS_TRANSLATOR') or 'auto').strip().lower()
    if mode in ('auto', 'claude') and os.environ.get('ANTHROPIC_API_KEY'):
        try:
            return Claude(), 'claude'
        except ImportError:
            print('::warning::anthropic package missing; using the free translator')
    if mode == 'claude':
        print('::warning::JOBS_TRANSLATOR=claude but no ANTHROPIC_API_KEY; using the free translator')
    w = free_translator()
    return (w, 'worker') if w else (None, '')


def missing(item, frm):
    return [l for l in LANGS if l != frm and not (item.get(l) or {}).get('title')]


def source_text(item, frm):
    if frm == 'en':
        return dict(item.get('en') or {})
    return {k: str(item.get(k) or '').strip() for k in ('title', 'summary', 'body') if str(item.get(k) or '').strip()}


def add(item, frm, tr_fn):
    src = source_text(item, frm)
    want = missing(item, frm)
    if not want or not src.get('title'):
        return 0, 0.0
    got, usd = tr_fn(src, frm, want)
    n = 0
    for lang in want:
        t = {k: str(v).strip() for k, v in (got.get(lang) or {}).items() if k in src and str(v).strip()}
        why = ok(src, t)
        if why:
            print(f'  {item.get("id")} {lang}: not used ({why})')
            continue
        t['status'] = 'auto'
        item[lang] = t
        n += 1
    return n, usd


def translate():
    tr, kind = translator()
    if not tr:
        print('no translator here (outside GitHub Actions, no ANTHROPIC_API_KEY): nothing translated')
        return
    t = now()
    feed = load(FEED, {'jobs': []})
    day = t.strftime('%Y-%m-%d')
    use = feed.get('usage') if (feed.get('usage') or {}).get('day') == day else {'day': day, 'usd': 0.0, 'jobs': 0}
    done = 0
    todo = [j for j in feed.get('jobs') or [] if missing(j, 'en')]
    # Somalia first, then the newest
    todo.sort(key=lambda j: ('somalia' not in str(j.get('country') or '').lower(), ''.join(chr(255 - ord(c)) for c in (j.get('postedAt') or ''))))
    for j in todo[:PER_RUN]:
        if kind == 'claude' and use['usd'] + EST_CALL_USD > MAX_USD_PER_DAY:
            print(f'daily limit ${MAX_USD_PER_DAY:g} reached'); break
        if kind == 'worker' and use['jobs'] >= WORKER_PER_DAY:
            print(f'free translator: {WORKER_PER_DAY} jobs today, the rest wait for tomorrow'); break
        try:
            n, usd = add(j, 'en', tr.all)
        except Exception as e:
            print(f'  {j["id"]}: {str(e)[:200]}')
            if kind == 'claude' and bad_key(e):
                w = free_translator()
                if not w:
                    break
                print('::warning::the ANTHROPIC_API_KEY secret is refused; using the free translator')
                tr, kind = w, 'worker'
                try:
                    n, usd = add(j, 'en', tr.all)
                except Exception as e2:
                    print(f'  {j["id"]}: {str(e2)[:200]}')
                    if 'quota' in str(e2):
                        break
                    continue
            elif 'quota' in str(e):
                break
            else:
                continue
        use['usd'] = round(use['usd'] + usd, 4)
        use['jobs'] += 1
        done += 1
        print(f'  {j["id"]}: +{n} languages')
        feed['usage'] = use
        save(FEED, feed)          # a run stopped later keeps what was translated
    feed['usage'] = use
    feed['translator'] = kind
    save(FEED, feed)
    # the owner's jobs and the worker profiles (written in Somali in /admin/; "lang" may say otherwise)
    for path in sorted(glob.glob(os.path.join(JOBS, 'posted', '*.json')) + glob.glob(os.path.join(JOBS, 'profiles', '*.json'))):
        item = load(path, None)
        if not isinstance(item, dict) or item.get('published') is False:
            continue
        frm = item.get('lang') if item.get('lang') in LANGS else 'so'
        if frm != 'so':
            # the owner wrote it in another language: the text fields are the original, the Somali comes from translation
            pass
        try:
            n, _ = add(item, frm, tr.all)
        except Exception as e:
            print(f'  {os.path.basename(path)}: {str(e)[:200]}')
            if kind == 'claude' and bad_key(e) and free_translator():
                tr, kind = free_translator(), 'worker'
            continue
        if n:
            save(path, item)
            print(f'  {os.path.basename(path)}: +{n} languages')
    print(f'{done} adverts translated ({kind})')


# ------------------------------------------------------------------ the page's file
def complete(item, frm):
    return not missing(item, frm)


PUBLIC_PROFILE = ('id', 'name', 'photo', 'city', 'country', 'category', 'skills', 'languages', 'experience', 'education',
                  'availability', 'yearsExperience', 'updated', 'gender', 'contact')


def public_item(item, frm, fields):
    o = {k: item[k] for k in fields if item.get(k) not in (None, '', [])}
    texts = {}
    for lang in LANGS + EXTRA:
        src = source_text(item, frm) if lang == frm else (item.get(lang) or {})
        t = {k: v for k, v in src.items() if k in ('title', 'summary', 'body') and v}
        if t:
            texts[lang] = t
    o['t'] = texts
    o['lang'] = frm
    return o


# Hiring organisations' logos (Wikimedia Commons), shown on the job cards (Mahad, 1 Jan 2027).
# First match wins, so the specific agencies come before the general United Nations emblem.
LOGOS = [
    (r'\bUNHCR\b|refugee agency|High Commissioner for Refugees', 'unhcr'),
    (r'\bWFP\b|World Food Programme', 'wfp'),
    (r'\bUNDP\b|Development Programme', 'undp'),
    (r'\bUNOPS\b|Project Services', 'unops'),
    (r'\bIOM\b|Organization for Migration', 'iom'),
    (r'\bUNICEF\b', 'unicef'),
    (r'\bWHO\b|World Health Organization', 'who'),
    (r'\bIRC\b|International Rescue Committee', 'irc'),
    (r'Save the Children', 'savechildren'),
    (r'\bUN\b|United Nations|\bUNSOS\b|\bUNV\b|\bOCHA\b', 'un'),
]


def org_logo(org):
    for rx, key in LOGOS:
        if re.search(rx, org or '', re.I):
            return 'img/jobs/logos/%s.png' % key
    return ''


def build(write=True):
    t = now()
    feed = load(FEED, {'jobs': []})
    jobs = []
    for j in feed.get('jobs') or []:
        if not complete(j, 'en'):
            continue
        if not region(j):
            continue
        o = public_item(j, 'en', ('id', 'source', 'url', 'org', 'logo', 'country', 'city', 'remote', 'geo', 'type', 'category',
                                  'level', 'salary', 'postedAt', 'closingAt', 'original'))
        if not o.get('logo') and org_logo(o.get('org')):
            o['logo'] = org_logo(o.get('org'))
        jobs.append(o)
    # 98% Somalia, 2% East Africa (Mahad, 1 Jan 2027): at least one East Africa job, at most 2 in every 100
    so = [j for j in jobs if region(j) == 'so']
    ea = sorted((j for j in jobs if region(j) == 'ea'), key=lambda j: j.get('postedAt') or '', reverse=True)
    jobs = [j for j in jobs if j in so or j in ea[:max(1, len(so) * 2 // 98)]]
    posted = []
    for path in sorted(glob.glob(os.path.join(JOBS, 'posted', '*.json'))):
        p = load(path, None)
        if not isinstance(p, dict) or p.get('published') is False or not p.get('title'):
            continue
        close = parse_time(p.get('closingAt'))
        if close and close + datetime.timedelta(days=1) < t:
            continue
        p.setdefault('id', os.path.splitext(os.path.basename(path))[0])
        frm = p.get('lang') if p.get('lang') in LANGS else 'so'
        if not complete(p, frm):
            continue
        o = public_item(p, frm, ('id', 'org', 'logo', 'country', 'city', 'remote', 'type', 'category', 'level', 'postedAt',
                                 'closingAt', 'salary', 'apply', 'applyEmail', 'applyPhone', 'url', 'featured'))
        o['source'] = 'Wartabiye TV'
        o['own'] = True
        posted.append(o)
    profiles = []
    for path in sorted(glob.glob(os.path.join(JOBS, 'profiles', '*.json'))):
        p = load(path, None)
        if not isinstance(p, dict) or p.get('published') is False or not p.get('name') or not p.get('title'):
            continue
        p.setdefault('id', os.path.splitext(os.path.basename(path))[0])
        frm = p.get('lang') if p.get('lang') in LANGS else 'so'
        if not complete(p, frm):
            continue
        o = public_item(p, frm, PUBLIC_PROFILE)
        if not p.get('showContact'):
            o.pop('contact', None)    # employers then contact the worker through Wartabiye TV's form
        profiles.append(o)
    allj = sorted(posted, key=lambda j: (not j.get('featured'), ''.join(chr(255 - ord(c)) for c in (j.get('postedAt') or '')))) + jobs
    data = {'updatedAt': iso(t), 'checkedAt': feed.get('checkedAt') or '', 'jobs': allj, 'profiles': profiles,
            'waiting': sum(1 for j in feed.get('jobs') or [] if not complete(j, 'en'))}
    if write:
        save(OUT, data)
        print(f'data/jobs.json: {len(allj)} jobs ({len(posted)} posted by Wartabiye TV), {len(profiles)} profiles, {data["waiting"]} waiting for translation')
    return data


# ------------------------------------------------------------------ tests
def test():
    fails = []

    def check(c, what):
        print(('ok   ' if c else 'FAIL ') + what)
        if not c:
            fails.append(what)

    check(org_logo('UN Volunteers (UNV) for UNHCR').endswith('/unhcr.png'), 'logo: UNV for UNHCR gets the UNHCR logo')
    check(org_logo('United Nations Support Office in Somalia (UNSOS)').endswith('/un.png'), 'logo: UNSOS gets the UN emblem')
    check(org_logo('Consilient') == '', 'logo: unknown org gets none (initials tile)')
    check(all(os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img', 'jobs', 'logos', k + '.png'))
              for _, k in LOGOS), 'logo: every logo file exists')

    rss = b'''<?xml version="1.0"?><rss version="2.0"><channel><title>Jobs</title>
<item><title>Programme Officer - Education</title><link>https://reliefweb.int/job/4123456/programme-officer-education</link>
<pubDate>Sun, 28 Dec 2026 08:00:00 +0000</pubDate>
<description>&lt;div class="tag source"&gt;Organization: Save the Children&lt;/div&gt;&lt;div class="tag country"&gt;Country: Somalia&lt;/div&gt;&lt;div class="tag city"&gt;City: Baidoa&lt;/div&gt;&lt;div class="date closing"&gt;Closing date: 15 Jan 2027&lt;/div&gt;&lt;p&gt;Background&lt;/p&gt;&lt;p&gt;We are looking for a Programme Officer to lead education work for 3 districts in Bay region.&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</description></item>
<item><title>No link</title></item></channel></rss>'''
    r = reliefweb_rss(rss)
    check(len(r) == 1, 'RSS: one advert read, an item without a link skipped')
    a = r[0]
    check(a['id'] == 'rw-4123456' and a['org'] == 'Save the Children' and a['city'] == 'Baidoa', 'RSS: id, organisation and city')
    check(a['closingAt'] == '2027-01-15T00:00:00Z', 'RSS: closing date')
    check('alert' not in a['original'] and a['summary'].startswith('We are looking for'), 'RSS: script removed, heading skipped in the summary')
    jy = json.dumps({'jobs': [{'id': 991, 'url': 'https://jobicy.com/jobs/991-support', 'jobTitle': 'Customer Support &amp; Success',
                               'companyName': 'Acme', 'companyLogo': False, 'jobIndustry': ['Supporting'], 'jobType': ['full-time'],
                               'jobGeo': 'Anywhere', 'jobLevel': 'Any', 'jobExcerpt': 'Help 2000 customers every month by chat and email.',
                               'jobDescription': '<p>Help customers.</p>', 'pubDate': '2026-12-28T07:00:00Z', 'expiryDate': None},
                              {'id': 5, 'url': 'javascript:alert(1)', 'jobTitle': 'Bad'}]}).encode()
    j = jobicy(jy)
    check(len(j) == 1 and j[0]['id'] == 'jy-991' and j[0]['remote'] and j[0]['title'] == 'Customer Support & Success', 'Jobicy: advert read, unsafe link refused')
    check(j[0]['logo'] == '' and j[0]['level'] == '', 'Jobicy: no logo, level "Any" left out')
    rm = remotive(json.dumps({'jobs': [{'id': 77, 'url': 'https://remotive.com/remote-jobs/dev/x-77', 'title': 'Data Analyst',
                                        'company_name': 'Beta', 'company_logo': 'https://remotive.com/job/77/logo', 'category': 'Data',
                                        'job_type': 'full_time', 'publication_date': '2026-12-27T10:00:00', 'candidate_required_location': 'Worldwide',
                                        'salary': '$40k', 'description': '<p>Analyse data for 12 teams.</p>'}]}).encode())
    check(len(rm) == 1 and rm[0]['id'] == 'rm-77' and rm[0]['type'] == 'full time' and rm[0]['geo'] == 'Worldwide', 'Remotive: advert read')
    check(due({'lastRead': {'Remotive': iso(now() - datetime.timedelta(hours=2))}}, 'Remotive', 6) is False
          and due({}, 'Remotive', 6), 'Remotive: read at most every 6 hours')
    check(reliefweb_rss(rss, RSS_WORLD)[0]['country'] == 'Somalia', 'RSS world feed: the country comes from the advert')
    t = parse_time('2026-12-28T10:00:00Z')
    feed = {'jobs': []}
    check(merge(feed, r + j, t) == 2 and len(feed['jobs']) == 2, 'merge: two new adverts')
    feed['jobs'][0]['so'] = {'title': 'x', 'summary': 'y'}
    again = reliefweb_rss(rss) + jobicy(jy)
    check(merge(feed, again, t) == 0, 'merge: the same adverts are not new again')
    check(any(x.get('so') for x in feed['jobs']), 'merge: translations of an unchanged advert are kept')
    old = dict(jobicy(jy)[0], id='jy-1', postedAt='2026-10-01T00:00:00Z')
    closed = dict(reliefweb_rss(rss)[0], id='rw-2', closingAt='2026-12-01T00:00:00Z')
    merge(feed, [old, closed], t)
    check({x['id'] for x in feed['jobs']} == {'rw-4123456', 'jy-991'}, 'merge: closed and old adverts removed')
    global MAX_JOBS
    keep_max, MAX_JOBS = MAX_JOBS, 1
    tr = {'id': 'jy-1', 'title': 'Old', 'summary': 's', 'url': 'https://x/1', 'postedAt': iso(t - datetime.timedelta(days=3))}
    nw = {'id': 'jy-2', 'title': 'New', 'summary': 's', 'url': 'https://x/2', 'postedAt': iso(t)}
    f2 = {'jobs': []}; merge(f2, [dict(tr)], t)
    for l in LANGS:
        if l != 'en': f2['jobs'][0][l] = {'title': 'T', 'summary': 'S'}
    merge(f2, [dict(tr), dict(nw)], t)
    MAX_JOBS = keep_max
    check([x['id'] for x in f2['jobs']] == ['jy-1'], 'merge: a translated advert is kept before a newer untranslated one')
    src = {'title': 'Programme Officer', 'summary': 'Lead work in 3 districts.'}
    check(ok(src, {'title': 'Sarkaal', 'summary': '3 degmo.'}) == '', 'check: a good translation is used')
    check(ok(src, {'title': 'Sarkaal', 'summary': '4 degmo.'}).startswith('numbers'), 'check: a translation with a new number is refused')
    check(ok(src, {'title': '', 'summary': 'x'}) == 'no title', 'check: no title refused')
    fake = lambda s, frm, langs: ({l: {'title': 'T-' + l, 'summary': 'S 3 ' + l} for l in langs}, 0.0)
    item = {'id': 'x', 'en': {'title': 'Officer 3', 'summary': 'S 3'}}
    n, _ = add(item, 'en', fake)
    check(n == 8 and complete(item, 'en'), 'translate: the 8 missing languages added from English')
    prof = {'id': 'p1', 'name': 'Faadumo', 'title': 'Kalkaaliso caafimaad', 'summary': 'Waxaan ka shaqeeyay 5 sano.', 'skills': ['Daryeel'],
            'contact': {'phone': '+252 61 0000000'}, 'showContact': False}
    n, _ = add(prof, 'so', lambda s, frm, langs: ({l: {'title': 'Nurse', 'summary': 'Worked 5 years.'} for l in langs}, 0.0))
    check(n == 8 and 'so' not in [l for l in LANGS if prof.get(l)], 'translate: a Somali profile gets the 8 other languages')
    pub = public_item(prof, 'so', PUBLIC_PROFILE)
    if not prof.get('showContact'):
        pub.pop('contact', None)
    check('contact' not in pub and pub['t']['so']['title'] == 'Kalkaaliso caafimaad' and pub['t']['en']['title'] == 'Nurse',
          'build: a profile shows its 9 languages, no contact without the person\'s consent')
    check(text_of('<p>A&amp;B</p><ul><li>one</li><li>two</li></ul>') == 'A&B\n• one\n• two', 'text: HTML to plain text with bullets')
    check(bad_key(RuntimeError('401 invalid x-api-key')) and not bad_key(RuntimeError('overloaded 529')), 'a refused Claude key is recognised')
    check(job_id('jy', 'abc 1/2').startswith('jy-') and job_id('rw', '123') == 'rw-123', 'ids')
    check(ok({'title': 'Officer, P2', 'summary': 'The position is in OCHA.'}, {'title': 'Qalabka ' * 9, 'summary': 'x'}) == 'title: one word repeated'
          and ok({'title': 'Officer', 'summary': 'A b'}, {'title': 'Sarkaal', 'summary': 'Shaqadu waa shaqo wanaagsan oo shaqo leh.'}) == '',
          'a translation that repeats one word is refused')
    check(region({'country': 'Somalia'}) == 'so' and region({'city': 'Garowe'}) == 'so' and region({'country': 'Kenya'}) == 'ea'
          and region({'country': 'France'}) == '' and region({'remote': True}) == '', 'region: Somalia, East Africa, elsewhere (not shown)')
    wp = wordpress_jobs('https://moewr.gov.so/wp-json/wp/v2/awsm_job_openings', 'Ministry X', json.dumps([
        {'id': 7, 'date_gmt': '2026-12-30T08:00:00', 'link': 'https://moewr.gov.so/jobs/tor-x/', 'title': {'rendered': 'TOR FMS Specialist'},
         'content': {'rendered': '<p>Terms of reference for 1 specialist.</p>'}}, {'id': 8, 'link': 'javascript:x', 'title': {'rendered': 'bad'}}]))
    check(len(wp) == 1 and wp[0]['id'].startswith('gov-') and wp[0]['country'] == 'Somalia' and wp[0]['title'] == 'TOR FMS Specialist'
          and wp[0]['postedAt'].startswith('2026-12-30'), 'government WordPress feed: an advert read, a bad link skipped')
    wd = workday_jobs('unhcr.wd3.myworkdayjobs.com', 'unhcr', 'External', 'UNHCR', json.dumps({'jobPostings': [
        {'title': 'Legal Intern', 'externalPath': '/job/Mogadishu-Somalia/Legal-Intern_JR2666786', 'locationsText': 'Mogadishu, Somalia', 'postedOn': 'Posted 3 Days Ago'},
        {'title': 'Driver', 'externalPath': '/job/Geneva/Driver_JR1', 'locationsText': 'Geneva', 'postedOn': 'Posted Today'}]}),
        detail=lambda p: {'jobPostingInfo': {'jobDescription': '<p>Support the legal unit in Mogadishu.</p>', 'endDate': '2027-01-20'}})
    check(len(wd) == 1 and wd[0]['url'] == 'https://unhcr.wd3.myworkdayjobs.com/en-US/External/job/Mogadishu-Somalia/Legal-Intern_JR2666786'
          and wd[0]['id'].startswith('wd-') and wd[0]['closingAt'].startswith('2027-01-20') and region(wd[0]) == 'so'
          and 'legal unit' in wd[0]['summary'], 'Workday careers site: a Somalia advert read with its closing date, one elsewhere skipped')
    print('\n' + ('all jobs tests passed' if not fails else f'{len(fails)} FAILED'))
    return 0 if not fails else 1


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'fetch':
        fetch()
    elif cmd == 'translate':
        translate()
    elif cmd == 'build':
        build()
    elif cmd == 'test':
        sys.exit(test())
    else:
        print(__doc__)
        sys.exit(2)
