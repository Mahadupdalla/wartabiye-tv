"""Build data/newsletter.json: the stories of the daily morning email (workers/newsletter sends it at 07:00 Nairobi time).

Run after tools/build_news.py (publish.yml does). For each of the 9 site languages (so, en, ar, fr, nl, it, de, tr, es) it
picks the TOP 5 stories of the last 24 hours:
  - only PUBLISHED articles that are already on the site, never one in the future;
  - only articles with their OWN photo (an image file of the site, never a placeholder) - no news without a photo;
  - only articles that are fully translated into that language (title and summary), so every link reads well;
  - breaking first, then important, then the newest; at most 2 sports stories, so the email is not only sport.
Every link is a page of www.wartabiyetv.com with ?lang=<language>, so the reader lands on the story in their language.
Photo credits are kept (licences such as CC BY need them); the story itself is always credited to Wartabiye TV.

  python3 tools/build_newsletter.py          (writes data/newsletter.json only when the stories changed)
  python3 tools/build_newsletter.py test     (self-test, no files written)
"""
import json, os, sys, datetime
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SITE = 'https://www.wartabiyetv.com/'
LANGS = ('so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es')
TOP = 5
HOURS = 24
MAX_SPORTS = 2
EAT = datetime.timezone(datetime.timedelta(hours=3))


def parse(t):
    try:
        d = datetime.datetime.fromisoformat(str(t).replace('Z', '+00:00'))
        return d if d.tzinfo else d.replace(tzinfo=EAT)
    except Exception:
        return None


def iso(d):
    return d.astimezone(EAT).isoformat(timespec='seconds')


def short(s, n=220):
    s = ' '.join(str(s or '').split())
    return s if len(s) <= n else s[:n - 1].rsplit(' ', 1)[0] + '…'


def photo_of(n, exists):
    """The article's own photo as a full https address, or None. JPEG/PNG first: every mail program shows those."""
    for key in ('image', 'large', 'thumb'):
        p = str(n.get(key) or '')
        if p.startswith('img/') and p.rsplit('.', 1)[-1].lower() in ('jpg', 'jpeg', 'png', 'webp') and exists(p):
            return SITE + p
    return None


def credit_of(n):
    c = ' '.join(str(n.get('imageCredit') or '').split())
    if not c or c == 'Wartabiye TV': return ''
    lic = ' '.join(str(n.get('imageLicense') or '').split())
    return c + (' · ' + lic if lic else '')


def text_of(n, lang):
    if lang == 'so':
        t, s = n.get('title'), n.get('summary')
    else:
        tr = n.get(lang)
        if not isinstance(tr, dict): return None
        t, s = tr.get('title'), tr.get('summary')
    t, s = ' '.join(str(t or '').split()), short(s)
    return (t, s) if t and s else None


def rank(n):
    return (1 if n.get('breaking') else 0, 1 if n.get('important') else 0, parse(n['publishedAt']).timestamp())


def build(news, now, exists):
    cutoff = now - datetime.timedelta(hours=HOURS)
    pool = []
    for n in news:
        when = parse(n.get('publishedAt'))
        if not n.get('id') or n.get('published') is False or not when or not (cutoff <= when <= now + datetime.timedelta(minutes=5)):
            continue
        if (n.get('imageInfo') or {}).get('status') == 'LICENSE_UNCLEAR':
            continue  # a photo whose licence is unclear never goes out by email
        img = photo_of(n, exists)
        if img: pool.append((n, img))
    pool.sort(key=lambda x: rank(x[0]), reverse=True)
    langs = {}
    for lang in LANGS:
        out, sports = [], 0
        for n, img in pool:
            tx = text_of(n, lang)
            if not tx: continue
            if n.get('section') == 'sports':
                if sports >= MAX_SPORTS: continue
                sports += 1
            out.append({'id': n['id'], 'title': tx[0], 'summary': tx[1], 'image': img, 'credit': credit_of(n),
                        'url': f"{SITE}war/{n['id']}.html?lang={lang}", 'section': n.get('section') or 'somalia',
                        'time': iso(parse(n['publishedAt'])), 'breaking': bool(n.get('breaking'))})
            if len(out) >= TOP: break
        langs[lang] = out
    return {'site': SITE, 'hours': HOURS, 'langs': langs}


def load(p, default):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return default


def main():
    now = datetime.datetime.now(EAT)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import news_store  # data/news.json index + data/news-parts/ (22 Dec 2026)
    news = news_store.load(root, {}).get('news', [])
    out = build(news, now, lambda p: os.path.isfile(os.path.join(root, p)))
    dst = os.path.join(root, 'data', 'newsletter.json')
    prev = load(dst, None)
    counts = ', '.join(f'{k} {len(v)}' for k, v in out['langs'].items())
    if prev and {k: prev.get(k) for k in out} == out:
        print(f'newsletter: {counts} (unchanged)'); return
    json.dump({'generatedAt': iso(now), **out}, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'newsletter: {counts} -> data/newsletter.json')


def test():
    now = datetime.datetime(2026, 12, 22, 6, 0, tzinfo=EAT)
    tr = {l: {'title': f'T {l}', 'summary': f'S {l}'} for l in LANGS if l != 'so'}

    def n(i, h, **k):
        return {'id': i, 'title': 'T ' + i, 'summary': 'S ' + i, 'publishedAt': iso(now - datetime.timedelta(hours=h)),
                'image': f'img/news/{i}.jpg', 'section': 'somalia', 'published': True, **tr, **k}
    news = [n('old', 30), n('future', -2), n('draft', 1, published=False), n('nophoto', 1, image=''), n('webonly', 1, image='https://x/y.jpg'),
            n('unclear', 1, imageInfo={'status': 'LICENSE_UNCLEAR'}), n('s1', 1, section='sports'), n('s2', 2, section='sports'),
            n('s3', 0.5, section='sports'), n('a', 5), n('b', 3, important=True), n('c', 8, breaking=True),
            n('d', 2, en=None, imageCredit='Jane / Wikimedia Commons', imageLicense='CC BY 4.0'), n('e', 4)]
    out = build(news, now, lambda p: 'missing' not in p)
    so = [x['id'] for x in out['langs']['so']]
    en = [x['id'] for x in out['langs']['en']]
    assert set(out['langs']) == set(LANGS)
    for bad in ('old', 'future', 'draft', 'nophoto', 'webonly', 'unclear'): assert bad not in so, bad
    assert so[0] == 'c' and so[1] == 'b', so  # breaking, then important
    assert len(so) == TOP and sum(1 for x in out['langs']['so'] if x['section'] == 'sports') <= MAX_SPORTS, so
    assert 'd' in so and 'd' not in en, 'an untranslated story stays out of that language'
    d = next(x for x in out['langs']['so'] if x['id'] == 'd')
    assert d['credit'] == 'Jane / Wikimedia Commons · CC BY 4.0' and d['url'].endswith('war/d.html?lang=so') and d['image'].startswith(SITE)
    assert all(x['url'].startswith(SITE) and x['image'].startswith(SITE + 'img/') for l in LANGS for x in out['langs'][l])
    assert out['langs']['ar'][0]['title'] == 'T ar'
    print('build_newsletter: all tests passed')


if __name__ == '__main__':
    test() if sys.argv[1:] == ['test'] else main()
