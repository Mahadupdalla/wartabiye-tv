"""Business directory (1 Jan 2027, owner's pick "business directory"): Somali businesses that pay to be listed.

  data/businesses/<slug>.json   one business, entered in /admin/ → "Tusaha Ganacsiyada": name, category, city, phone,
                                WhatsApp, website, logo, a short Somali description, "paidUntil" (the listing shows
                                until that day), "featured" (first in the list), "hidden".
  data/businesses.json          what the website reads (#ganacsiyada): the listings that are paid up and not hidden,
                                with the description in all eleven languages ("tr", made here with Claude and made again
                                whenever the Somali description changes).

No business is ever invented: the directory shows only what the newsroom entered. Empty = the page invites businesses.

  python3 tools/build_businesses.py          translate what changed + data/businesses.json
  python3 tools/build_businesses.py test
"""
import glob, hashlib, json, os, re, sys
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']
OTHER = LANGS[1:]
DIR = os.path.join(ROOT, 'data', 'businesses')
OUT = os.path.join(ROOT, 'data', 'businesses.json')
CATEGORIES = ['hotel', 'restaurant', 'shop', 'health', 'education', 'travel', 'money', 'telecom', 'realestate', 'transport',
              'construction', 'services', 'other']
EAT = timezone(timedelta(hours=3))
TR_SYSTEM = """Translate this short Somali business description into en, ar, fr, nl, it, de, tr, es, zh (Simplified Chinese),
ru. Keep names, phone numbers and places as they are. Same meaning, no additions. Answer only JSON: {"en": "...", ..., "ru": "..."}"""


def _hash(t):
    return hashlib.sha256(t.encode()).hexdigest()[:16]


def _url(u):
    u = str(u or '').strip()
    return u if re.match(r'^https://[^\s<>"]+$', u) else ''


def _phone(p):
    p = re.sub(r'[^\d+]', '', str(p or ''))
    return p if re.match(r'^\+?\d{7,15}$', p) else ''


def load():
    out = []
    for p in sorted(glob.glob(os.path.join(DIR, '*.json'))):
        try:
            d = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        d['_path'] = p
        d['_slug'] = os.path.basename(p)[:-5]
        out.append(d)
    return out


def translate(items, ask):
    n = 0
    for d in items:
        t = ' '.join(str(d.get('description') or '').split())[:600]
        if not t:
            continue
        tr = d.get('tr') if isinstance(d.get('tr'), dict) else {}
        if d.get('trHash') == _hash(t) and all(isinstance(tr.get(l), str) and tr[l].strip() for l in OTHER):
            continue
        try:
            got = ask(t) or {}
        except Exception as e:
            print(f'::warning::{d["_slug"]}: translation failed ({str(e)[:120]})')
            continue
        if all(isinstance(got.get(l), str) and got[l].strip() for l in OTHER):
            d['tr'] = {l: got[l].strip()[:800] for l in OTHER}
            d['trHash'] = _hash(t)
            p = d.pop('_path'); s = d.pop('_slug')
            with open(p, 'w', encoding='utf-8') as f:
                json.dump(d, f, ensure_ascii=False, indent=1)
                f.write('\n')
            d['_path'], d['_slug'] = p, s
            n += 1
    return n


def public(items, today=None):
    today = today or datetime.now(EAT).strftime('%Y-%m-%d')
    out = []
    for d in items:
        name = ' '.join(str(d.get('name') or '').split())[:80]
        if not name or d.get('hidden'):
            continue
        until = str(d.get('paidUntil') or '')[:10]
        if until and until < today:
            continue   # the paid period is over
        t = ' '.join(str(d.get('description') or '').split())[:600]
        tr = d.get('tr') or {}
        desc = {'so': t}
        if t and d.get('trHash') == _hash(t):
            desc.update({l: tr[l] for l in OTHER if isinstance(tr.get(l), str)})
        cat = d.get('category') if d.get('category') in CATEGORIES else 'other'
        logo = str(d.get('logo') or '')
        out.append({'id': d['_slug'], 'name': name, 'category': cat, 'city': ' '.join(str(d.get('city') or '').split())[:60],
                    'phone': _phone(d.get('phone')), 'whatsapp': _phone(d.get('whatsapp')), 'website': _url(d.get('website')),
                    'logo': logo if re.match(r'^(img/[\w./-]+|https://[^\s<>"]+)$', logo) else '',
                    'featured': bool(d.get('featured')), 'desc': desc})
    out.sort(key=lambda x: (not x['featured'], x['name'].lower()))
    return {'generatedAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'businesses': out}


def build(ask=None):
    items = load()
    if ask is None and os.environ.get('ANTHROPIC_API_KEY'):
        import daily_poll
        ask = lambda t: daily_poll.claude(TR_SYSTEM, t)
    n = translate(items, ask) if ask else 0
    data = public(load())
    try:
        old = json.load(open(OUT, encoding='utf-8'))
    except Exception:
        old = None
    if not old or old.get('businesses') != data['businesses']:
        with open(OUT, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')
    print(f'businesses: {len(data["businesses"])} listed, {n} translated')
    return data


def _test():
    import tempfile, shutil
    global DIR, OUT
    keep = DIR, OUT
    tmp = tempfile.mkdtemp()
    DIR, OUT = os.path.join(tmp, 'b'), os.path.join(tmp, 'b.json')
    os.makedirs(DIR)
    try:
        def w(slug, **d):
            json.dump(d, open(os.path.join(DIR, slug + '.json'), 'w'))
        w('hotel-a', name='Hotel A', category='hotel', city='Muqdisho', phone='+252 61 000 0000', website='https://a.example', description='Hotel wanaagsan.', paidUntil='2099-01-01')
        w('old-b', name='Old B', category='shop', description='x', paidUntil='2020-01-01')
        w('hid-c', name='Hidden C', hidden=True)
        w('feat-d', name='Zed D', category='nope', featured=True, website='javascript:alert(1)', whatsapp='abc')
        data = build(lambda t: {l: f'{l}:{t}' for l in OTHER})
        b = data['businesses']
        assert [x['id'] for x in b] == ['feat-d', 'hotel-a'], b
        assert b[0]['category'] == 'other' and b[0]['website'] == '' and b[0]['whatsapp'] == ''
        assert b[1]['phone'] == '+252610000000' and b[1]['desc']['ru'] == 'ru:Hotel wanaagsan.'
        print('build_businesses test ok')
    finally:
        DIR, OUT = keep
        shutil.rmtree(tmp)


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else build()
