"""War toos ah (live updates page) for big events (owner's request, 22 Dec 2026).

An article becomes a live page when its file data/news/<id>.json has a "live" record. The owner starts it and adds
updates in /admin/ (article editor -> "War toos ah"):

  "live": {
    "active": true,                       # false = coverage ended (the page stays, without the red TOOS label)
    "startedAt": "2026-12-22T16:00:00+03:00",
    "endedAt": "2026-12-22T22:00:00+03:00",          # only once ended
    "updates": [                          # newest first
      {"id": "u-mj1k2a", "at": "2026-12-22T16:40:00+03:00", "title": "optional short headline", "text": "Somali text",
       "image": "img/news/<file>.jpg", "imageAlt": "...", "imageCredit": "...",
       "en": {"title": "...", "text": "...", "status": "auto"}, "ar": {...}, ...}
    ]
  }

Rules kept here (used by build_news.py, build_pages.py, build_app_api.py and build_notifications.py):
  * an update without text, without a valid time, or timed in the future is left out; a photo that is not a real file
    under img/ is left out (the update stays, the article's own photo is still required for the page);
  * updates are shown newest first; "lastAt" = the newest update (or the start);
  * a live page counts as LIVE only while "active" is true AND the last update is less than STALE_HOURS old, so a page
    the editor forgot to close never stays "TOOS" forever;
  * the list files (data/lite/, data/news-lite.json) carry only the small summary {active, startedAt, lastAt, n}; the
    full updates are in data/story/<id>.json and data/news.json (the page polls data/story/<id>.json every minute).

  python3 tools/live_blog.py test
"""
import datetime, os, re

EAT = datetime.timezone(datetime.timedelta(hours=3))
STALE_HOURS = 24
LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru')


def parse(t):
    try:
        d = datetime.datetime.fromisoformat(str(t).replace('Z', '+00:00'))
        return d if d.tzinfo else d.replace(tzinfo=EAT)
    except Exception:
        return None


def _s(v):
    return v.strip() if isinstance(v, str) else ''


def normalize(n, root=None, now=None):
    """Clean the "live" record of a published article in place (data/news.json). Returns True when the article is live."""
    lv = n.get('live')
    if not isinstance(lv, dict):
        n.pop('live', None)
        return False
    now = now or datetime.datetime.now(EAT)
    ups = []
    for u in lv.get('updates') or []:
        if not isinstance(u, dict) or not _s(u.get('text')):
            continue
        at = parse(u.get('at'))
        if not at or at > now + datetime.timedelta(minutes=5):
            continue
        o = {k: u[k] for k in ('id', 'at', 'title', 'text', 'image', 'imageAlt', 'imageCredit') if _s(u.get(k))}
        o['id'] = re.sub(r'[^A-Za-z0-9_-]', '', _s(u.get('id'))) or 'u-' + at.strftime('%Y%m%d%H%M%S')
        img = _s(u.get('image')).lstrip('/')
        if img and img.startswith('img/') and (root is None or os.path.isfile(os.path.join(root, img))):
            o['image'] = img
            if root is not None:
                th = os.path.join(os.path.dirname(img), 'w480', os.path.splitext(os.path.basename(img))[0] + '.webp')
                if os.path.isfile(os.path.join(root, th)):
                    o['thumb'] = th
        else:
            for k in ('image', 'imageAlt', 'imageCredit'):
                o.pop(k, None)
        for lang in LANGS:
            t = u.get(lang)
            if isinstance(t, dict) and _s(t.get('text')):
                o[lang] = {k: _s(t.get(k)) for k in ('title', 'text', 'imageAlt', 'status') if _s(t.get(k))}
        ups.append((at, o))
    ups.sort(key=lambda x: x[0], reverse=True)
    started = parse(lv.get('startedAt')) or (ups[-1][0] if ups else parse(n.get('publishedAt')))
    last = ups[0][0] if ups else started
    out = {'active': lv.get('active') is not False, 'updates': [o for _, o in ups]}
    if started:
        out['startedAt'] = started.astimezone(EAT).isoformat(timespec='seconds')
    if last:
        out['lastAt'] = last.astimezone(EAT).isoformat(timespec='seconds')
    if parse(lv.get('endedAt')):
        out['endedAt'] = parse(lv['endedAt']).astimezone(EAT).isoformat(timespec='seconds')
    n['live'] = out
    # the page's "updated" time follows the newest update (dateModified for Google, "La cusbooneysiiyay" on the page)
    if last and (not parse(n.get('updatedAt')) or parse(n['updatedAt']) < last):
        n['updatedAt'] = out['lastAt']
    return is_live(n, now)


def is_live(n, now=None):
    lv = n.get('live') if isinstance(n, dict) else None
    if not isinstance(lv, dict) or lv.get('active') is False:
        return False
    last = parse(lv.get('lastAt') or lv.get('startedAt'))
    now = now or datetime.datetime.now(EAT)
    return bool(last) and (now - last).total_seconds() < STALE_HOURS * 3600


def lite(lv):
    """The small summary the list files carry (no update texts)."""
    if not isinstance(lv, dict):
        return None
    return {k: v for k, v in {'active': lv.get('active') is not False, 'startedAt': lv.get('startedAt'), 'lastAt': lv.get('lastAt'),
                              'endedAt': lv.get('endedAt'), 'n': len(lv.get('updates') or [])}.items() if v not in (None, '')}


def u_text(u, lang, key):
    """An update's text in `lang`; None when that language has no translation (Somali is the update's own text)."""
    if lang == 'so':
        return _s(u.get(key))
    t = u.get(lang)
    if isinstance(t, dict) and _s(t.get('text')):
        return _s(t.get(key))
    return None


def updates_in(n, lang):
    """The updates readable in `lang` (a translated page never shows a Somali update)."""
    lv = n.get('live') if isinstance(n.get('live'), dict) else {}
    return [u for u in lv.get('updates') or [] if u_text(u, lang, 'text')]


def hhmm(t):
    d = parse(t)
    return d.astimezone(EAT).strftime('%H:%M') if d else ''


def app_body(n, lang, body):
    """The article text for the app (api/v1): the live updates first, newest first, each under its time, then the text.
    Installed app versions show them without an app update."""
    ups = updates_in(n, lang)
    if not ups:
        return body
    parts = []
    for u in ups:
        d = parse(u.get('at'))
        head = d.astimezone(EAT).strftime('%d.%m %H:%M') + ' (EAT)' if d else ''
        t = u_text(u, lang, 'title')
        parts.append('## ' + head + (' · ' + t if t else ''))
        parts.append(u_text(u, lang, 'text'))
    return '\n\n'.join(parts + ([body] if body else []))


def ld_updates(n, lang, url, img_url):
    """schema.org BlogPosting items for LiveBlogPosting.liveBlogUpdate (newest first)."""
    out = []
    for u in updates_in(n, lang)[:50]:
        text = u_text(u, lang, 'text')
        o = {'@type': 'BlogPosting', 'headline': (u_text(u, lang, 'title') or text)[:110], 'articleBody': text,
             'datePublished': u.get('at'), 'url': url + '#' + u['id'],
             'author': {'@type': 'NewsMediaOrganization', 'name': 'Wartabiye TV'}}
        if u.get('image'):
            o['image'] = img_url(u['image'])
        out.append(o)
    return out


def test():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    now = datetime.datetime(2026, 12, 22, 18, 0, tzinfo=EAT)
    n = {'id': 'x', 'publishedAt': '2026-12-22T15:00:00+03:00', 'live': {'active': True, 'startedAt': '2026-12-22T15:00:00+03:00', 'updates': [
        {'id': 'u1', 'at': '2026-12-22T15:10:00+03:00', 'text': 'Kow', 'en': {'text': 'One', 'status': 'auto'}},
        {'id': 'u3', 'at': '2026-12-22T19:30:00+03:00', 'text': 'Mustaqbal'},                       # future: left out
        {'id': 'u2', 'at': '2026-12-22T17:20:00+03:00', 'title': 'Cinwaan', 'text': 'Labo', 'image': 'img/news/nothing-here.jpg'},
        {'id': 'u4', 'at': '2026-12-22T16:00:00+03:00', 'text': '  '},                              # empty: left out
        {'id': 'u5', 'at': 'bad', 'text': 'x'}]}}
    assert normalize(n, root, now) is True
    ids = [u['id'] for u in n['live']['updates']]
    assert ids == ['u2', 'u1'], ids
    assert 'image' not in n['live']['updates'][0], 'missing photo file is dropped'
    assert n['live']['lastAt'] == '2026-12-22T17:20:00+03:00' and n['updatedAt'] == n['live']['lastAt']
    assert [u['id'] for u in updates_in(n, 'en')] == ['u1'], 'a translated page shows only translated updates'
    assert lite(n['live']) == {'active': True, 'startedAt': '2026-12-22T15:00:00+03:00', 'lastAt': '2026-12-22T17:20:00+03:00', 'n': 2}
    assert not is_live(n, now + datetime.timedelta(hours=STALE_HOURS + 1)), 'stale live page is no longer LIVE'
    n['live']['active'] = False
    assert not is_live(n, now)
    b = app_body(n, 'so', 'Qoraal')
    assert b.startswith('## 22.12 17:20 (EAT) · Cinwaan\n\nLabo') and b.endswith('Qoraal'), b
    assert app_body(n, 'de', 'Text') == 'Text'
    m = {'id': 'y', 'live': 'bad'}
    assert normalize(m, root, now) is False and 'live' not in m
    ld = ld_updates(n, 'so', 'https://x/war/x.html', lambda p: 'https://x/' + p)
    assert ld[0]['headline'] == 'Cinwaan' and ld[0]['url'].endswith('#u2')
    print('live_blog: all tests passed')


if __name__ == '__main__':
    import sys
    if sys.argv[1:] == ['test']:
        test()
