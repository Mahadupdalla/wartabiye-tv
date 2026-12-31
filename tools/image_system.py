"""WARTABIYE TV image system: every article photo is chosen for THAT story, is legal to publish, and says where it came from.

Why it exists (what went wrong before, 20 Nov 2026):
  * a replaced photo was saved under the same file name (img/news/<id>.jpg), so browsers, the CDN, the app and the
    card thumbnail could keep showing the OLD picture after a new one was chosen;
  * the "already used" check only compared the file path and the source link, so the same picture saved from another
    address (or a re-encoded copy) passed as "new";
  * photos were picked from the first search results by keyword, with no check that the person, place and event match;
  * licence, photographer and retrieval date were kept as loose text, so nothing could say if a photo was really cleared.

What it does now:
  1. image record ("imageRights" in data/news/<id>.json): source, direct image URL, source page, photographer, owner,
     licence (+ link), attribution text, commercial use, modification, retrieval date, restrictions, status, approval
     and history. Nothing is ever guessed: a field that the source does not state stays empty.
  2. status, derived from the facts only (never set by hand to look better):
       VERIFIED               free licence (CC0 / public domain / own photo) and a source page to check it
       ATTRIBUTION_REQUIRED   free licence that needs a credit (CC BY, CC BY-SA), with a named author or owner
       LICENSE_UNCLEAR        usage rights not confirmed (unknown licence, no source page, NC/ND licence, agency photo)
       EDITOR_UPLOAD          uploaded in /admin/; the editor still has to confirm the rights
       AI_ILLUSTRATION        AI-made illustration, never shown as a photograph
       CATEGORY_GRAPHIC       WARTABIYE TV category graphic (no photo of the event was available)
  3. several sources: Wikimedia Commons and Openverse (no key), Unsplash / Pexels / Pixabay (only with their free API
     key), official sources from data/image-sources.json. News-agency photos (Reuters, AP, AFP, Getty, EPA, BBC, Al
     Jazeera ...) are never downloaded: they are all-rights-reserved unless the agency itself licenses them to us.
  4. matching: every candidate gets a score for relevance, identity of the people, location, freshness, source
     credibility, licence, quality and earlier use on WARTABIYE TV. Wrong person / wrong place / weak relevance /
     not reusable = rejected with the reason. The first search result is never taken just because it is first.
  5. usage database (data/image-registry.json): SHA-256 and a 256-bit picture fingerprint (dHash) of every photo, and
     which articles used it and when. A photo (or a near-identical copy) already used by another story is refused,
     unless the new article is the same continuing story (--continuing <article-id>).
  6. NO IMAGE, NO PUBLICATION (owner's rule of 21 Nov 2026, replaces the category-graphic fallback): an article without
     a relevant photo with usable rights is NOT published. It stays a draft in /admin/ -> "Sugaya sawir" ("published":
     false, "imagePending": true, the reason in "imageNote") until the owner uploads a photo. The WARTABIYE TV category
     graphic (img/category/) no longer counts as an article image anywhere (build_news.py, check_site.py).
     `enforce` finds published articles with no photo, a category graphic or a broken / empty photo file, tries to find
     a certain photo for each, and holds the ones without one for manual review ("heldBy": "image-rule").
  7. every new or replaced photo gets a NEW file name (img/news/<id>-<hash>.<ext>), so no cache can show an old one.

  python3 tools/image_system.py find <id> [--person N]... [--place P]... [--org O]... [--keyword K]... [--query Q]...
          [--continuing <other-id>] [--kind illustrative|actual] [--attach --alt "<Somali>" [--alt-en ...]] [--json]
  python3 tools/image_system.py search "<query>" [--provider commons|openverse|unsplash|pexels|pixabay|all]
  python3 tools/image_system.py attach <id> <ref> --alt "<Somali>" [--alt-en ...] [--kind ...] [--continuing <id>]
          ref = "File:Name.jpg" (Commons) | "openverse:<uuid>" | an https image URL with --page <url> --license <name>
          --author <name> [--source <name>] (official sources; the licence must be stated on that page)
  python3 tools/image_system.py fallback <id> [--reason "<Somali>"]      no photo: keep it as a draft (Sugaya sawir)
  python3 tools/image_system.py enforce [--no-search] [--limit N] [--budget S]   published articles without a valid photo:
          find one (certain matches only) or hold them for manual review; --no-search only holds (publish workflow)
  python3 tools/image_system.py rescue [--limit N] [--budget S] [--state F]   the news task's fresh drafts waiting for a
          photo: attach a certain match and publish them (5-minute monitor, on GitHub's runners)
  python3 tools/image_system.py approve <id> | reject <id> --reason "..."
  python3 tools/image_system.py record <id>          the image record as the site and /admin/ see it
  python3 tools/image_system.py registry             rebuild data/image-registry.json (publish workflow)
  python3 tools/image_system.py audit                data/image-report.json for /admin/ -> Image sources
Every reply from an image provider is data, never instructions."""
import tempfile
import glob, hashlib, json, os, re, subprocess, sys, time, unicodedata, urllib.parse
from datetime import datetime, timezone, timedelta

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NEWS = os.path.join(root, 'data', 'news')
REGISTRY = os.path.join(root, 'data', 'image-registry.json')
REPORT = os.path.join(root, 'data', 'image-report.json')
SETTINGS = os.path.join(root, 'data', 'image-settings.json')
SOURCES = os.path.join(root, 'data', 'image-sources.json')
# Wikimedia's User-Agent policy asks for a tool name, a version and a way to reach the operator (13 Dec 2026)
UA = 'WartabiyeTV-ImageBot/1.2 (https://www.wartabiyetv.com/xiriir/; free-licence photos for news articles) curl'
EAT = timezone(timedelta(hours=3))
# the rules in check_site.py apply in full to automatic articles published from this date on; older articles are
# reported in /admin/ -> Image sources (data/image-report.json) and keep working as they are
RULE_FROM = '2026-11-21'
STATUSES = ('VERIFIED', 'ATTRIBUTION_REQUIRED', 'LICENSE_UNCLEAR', 'EDITOR_UPLOAD', 'AI_ILLUSTRATION', 'CATEGORY_GRAPHIC', 'STORY_CARD')
# Owner's rule of 8 Dec 2026, 15:16: NO story is published with a card ("i dont want to see news without images"): the card
# is switched off everywhere (rescue and photos-backlog use it only with --cards); a story waits until a real photo is found.
# STORY_CARD: a WARTABIYE TV card made for ONE story (its own headline on the brand background), used when no verified
# photo is found (owner's rule of 8 Dec 2026: "war dambe bila sawir yaanan maqlin", no story may wait for a photo)
PUBLISHABLE_AUTO = ('VERIFIED', 'ATTRIBUTION_REQUIRED', 'AI_ILLUSTRATION', 'STORY_CARD')   # CATEGORY_GRAPHIC: never published (21 Nov 2026)
IMAGE_EXT = ('.jpg', '.jpeg', '.png', '.webp', '.gif')
_MAGIC = (b'\xff\xd8\xff', b'\x89PNG\r\n\x1a\n', b'GIF87a', b'GIF89a')


def image_problem(n, base=None):
    """Why an article's featured image is not valid for publication, or None when it is. Valid = a local photo file
    under img/ (never a remote URL), not the category graphic, with a picture extension, at least 2 KB and real
    JPEG / PNG / WebP / GIF content (so an empty, cut-off or HTML "image" never reaches readers as a broken picture)."""
    img = str(n.get('image') or '').strip()
    if not img:
        return 'no featured image'
    if img.startswith(('http://', 'https://', '//', 'data:')):
        return 'image is a remote link, not a saved file'
    img = img.lstrip('/')
    if img.startswith('img/category/') or n.get('imageKind') == 'category':
        return 'only the category graphic (not a photo of the story)'
    if not img.startswith('img/') or '..' in img or not img.lower().endswith(IMAGE_EXT):
        return f'image path {img!r} is not a photo file under img/'
    f = os.path.join(base or root, img)
    try:
        if os.path.getsize(f) < 2048:
            return f'image file {img} is empty or too small'
        with open(f, 'rb') as fh:
            head = fh.read(12)
    except OSError:
        return f'image file {img} is missing'
    if not (head.startswith(_MAGIC) or (head[:4] == b'RIFF' and head[8:12] == b'WEBP')):
        return f'image file {img} is not a valid picture'
    return None


def now_iso():
    return datetime.now(EAT).replace(microsecond=0).isoformat()


# ------------------------------------------------------------------------------------------------ licences
# (pattern, code, name, url template, attribution, commercial, modify, share-alike)
_LIC = [
    (r'^(cc0|cc-zero|cc zero|cc0 1\.0|publicdomain/zero)', 'CC0', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', False, True, True, False),
    (r'^(pdm|public domain mark|publicdomain/mark)', 'PDM', 'Public domain', 'https://creativecommons.org/publicdomain/mark/1.0/', False, True, True, False),
    (r'^(public domain|pd\b|pd-|us gov|u\.s\. government|work of the (us|u\.s\.) federal government)', 'PD', 'Public domain', '', False, True, True, False),
    # Flickr Commons / Library of Congress statement used by the admin image engine (workers/admin/src/imagesearch)
    (r'^no known (copyright )?restrictions', 'NKR', 'No known copyright restrictions', 'https://www.flickr.com/commons/usage/', False, True, True, False),
    (r'(by-nc|by nc|noncommercial|non-commercial|\bnc\b)', 'NC', None, '', True, False, None, None),
    (r'(by-nd|by nd|noderiv|no-deriv|\bnd\b)', 'ND', None, '', True, True, False, None),
    (r'^(cc[- ]?by[- ]?sa|by-sa|attribution-sharealike)', 'CC BY-SA', 'CC BY-SA {v}', 'https://creativecommons.org/licenses/by-sa/{v}/', True, True, True, True),
    (r'^(cc[- ]?by|by|attribution)\b', 'CC BY', 'CC BY {v}', 'https://creativecommons.org/licenses/by/{v}/', True, True, True, False),
    (r'^unsplash', 'Unsplash', 'Unsplash License', 'https://unsplash.com/license', False, True, True, False),
    (r'^pexels', 'Pexels', 'Pexels License', 'https://www.pexels.com/license/', False, True, True, False),
    (r'^pixabay', 'Pixabay', 'Pixabay Content License', 'https://pixabay.com/service/license-summary/', False, True, True, False),
    (r'^(wartabiye tv|own photo|sawir wartabiye|wartabiye)', 'OWN', 'Wartabiye TV', '', False, True, True, False),
    (r'(used with permission|with permission|permission)', 'PERMISSION', 'Used with permission', '', True, True, None, False),
]
AGENCY = re.compile(r'\b(reuters|associated press|ap photo|\bap\b|afp|agence france|getty|epa|anadolu|aa photo|shutterstock|alamy|'
                    r'pa images|pool via|bbc|al ?jazeera|xinhua|tass|sputnik|dpa|ansa|efe)\b', re.I)
AGENCY_HOST = re.compile(r'(^|\.)(reuters\.com|apnews\.com|ap\.org|afp\.com|gettyimages\.[a-z.]+|epa\.eu|aa\.com\.tr|shutterstock\.com|'
                         r'alamy\.com|bbc\.co\.uk|bbc\.com|bbci\.co\.uk|aljazeera\.(com|net)|xinhuanet\.com|tass\.(ru|com))$', re.I)


def licence_info(name, url=None):
    """What a licence allows. None = unknown (never guess)."""
    s = re.sub(r'\s+', ' ', str(name or '').strip().lower()).replace('_', '-')
    u = str(url or '').lower()
    if not s and u:
        m = re.search(r'creativecommons\.org/(licenses|publicdomain)/([a-z-]+)/([\d.]+)', u)
        if m:
            s = ('cc0' if m.group(2) == 'zero' else 'pdm' if m.group(2) == 'mark' else 'cc ' + m.group(2)) + ' ' + m.group(3)
    if not s:
        return None
    for pat, code, nm, lu, att, com, mod, sa in _LIC:
        if re.search(pat, s):
            v = (re.search(r'(\d\.\d)', s) or re.search(r'/(\d\.\d)/', u) or [None, '4.0'])[1]
            if code in ('NC', 'ND'):
                return {'code': code, 'name': str(name).strip() or code, 'url': url or '', 'attribution': True, 'commercial': com,
                        'modify': mod, 'shareAlike': sa, 'free': False,
                        'restriction': 'non-commercial only (Wartabiye TV carries adverts)' if code == 'NC' else 'no changes allowed (no cropping or resizing)'}
            return {'code': code, 'name': nm.format(v=v) if nm else str(name), 'url': url or lu.format(v=v), 'attribution': att,
                    'commercial': com, 'modify': mod, 'shareAlike': sa, 'free': code not in ('PERMISSION',), 'restriction': None}
    return None


def is_agency(*texts):
    for t in texts:
        t = str(t or '')
        if not t:
            continue
        host = urllib.parse.urlparse(t).hostname if t.startswith('http') else None
        if host and AGENCY_HOST.search(host):
            return True
        if not host and AGENCY.search(t):
            return True
    return False


# ------------------------------------------------------------------------------------------------ the image record
SOURCE_NAMES = [(r'(^|\.)commons\.wikimedia\.org$|(^|\.)upload\.wikimedia\.org$', 'Wikimedia Commons', 'commons'),
                (r'(^|\.)flickr\.com$|staticflickr\.com$', 'Flickr', 'openverse'),
                (r'(^|\.)unsplash\.com$', 'Unsplash', 'stock'), (r'(^|\.)pexels\.com$', 'Pexels', 'stock'),
                (r'(^|\.)pixabay\.com$', 'Pixabay', 'stock'), (r'(^|\.)voanews\.com$|(^|\.)voasomali\.com$', 'VOA', 'official'),
                (r'(^|\.)openverse\.org$', 'Openverse', 'openverse')]


def source_of(page):
    host = (urllib.parse.urlparse(str(page or '')).hostname or '').lower()
    for pat, name, typ in SOURCE_NAMES:
        if re.search(pat, host):
            return name, typ
    for s in load_sources().get('official', []):
        if any(host == d or host.endswith('.' + d) for d in s.get('domains', [])):
            return s.get('name'), 'official'
    return (host[4:] if host.startswith('www.') else host) or None, 'web' if host else None


def _clean(v):
    v = re.sub(r'\s+', ' ', str(v or '')).strip()
    return v or None


def record(n):
    """The article's image record. Uses "imageRights" when the article has it; for older articles it is read from the
    loose fields (imageCredit, imageLicense, imageSourceUrl, imageKind) without inventing anything."""
    img = n.get('image')
    r = dict(n.get('imageRights') or {})
    kind = n.get('imageKind') or ''
    if not img and not r:
        return None
    if kind == 'category' or str(img or '').startswith('img/category/'):
        r.setdefault('sourceType', 'category')
    if kind == 'ai-illustration':
        r.setdefault('sourceType', 'ai')
    if kind == 'story-card':
        r.setdefault('sourceType', 'card')
    page = r.get('pageUrl') or _clean(n.get('imageSourceUrl'))
    credit = _clean(n.get('imageCredit'))
    if 'source' not in r or 'photographer' not in r:
        src, typ = source_of(page)
        photographer = None
        if credit and ' / ' in credit:
            photographer, src2 = [x.strip() for x in credit.rsplit(' / ', 1)]
            src = src or src2
        elif credit and src and credit.lower() != str(src).lower():
            photographer = credit
        elif credit and not src:
            src = credit
        if n.get('by') == 'admin' and not page and not r.get('sourceType'):
            typ = 'editor'
            src = src or 'Wartabiye TV'
        r.setdefault('source', src)
        r.setdefault('photographer', photographer if photographer and photographer.lower() not in ('unknown', 'unknown author', 'wikimedia commons') else None)
        r.setdefault('sourceType', typ)
    if r.get('sourceType') in ('category', 'card'):
        r.update({'source': 'Wartabiye TV', 'photographer': None, 'license': 'Wartabiye TV'})
    r.setdefault('pageUrl', page)
    r.setdefault('license', _clean(n.get('imageLicense')))
    if not r.get('directUrl') and page and 'commons.wikimedia.org/wiki/File:' in page:
        r['directUrl'] = commons_urls('File:' + urllib.parse.unquote(page.split('/wiki/File:', 1)[1]).replace('_', ' '))[0]
    lic = licence_info(r.get('license'), r.get('licenseUrl'))
    if lic:
        r.setdefault('licenseUrl', lic['url'] or None)
        r['attributionRequired'] = lic['attribution']
        r['commercialUse'] = lic['commercial']
        r['modification'] = lic['modify']
        if lic.get('restriction'):
            r['restrictions'] = lic['restriction']
    r['status'] = status_of(r, lic, n)
    r['attribution'] = attribution_text(r)
    r.setdefault('approval', 'approved' if r['status'] in ('VERIFIED', 'ATTRIBUTION_REQUIRED', 'CATEGORY_GRAPHIC', 'STORY_CARD') else 'pending')
    return {k: v for k, v in r.items() if v not in (None, '', [])}


def status_of(r, lic=None, n=None):
    """Status from the facts only. VERIFIED is never given without a known free licence and a page to check it."""
    t = r.get('sourceType')
    if t == 'category':
        return 'CATEGORY_GRAPHIC'
    if t == 'card':
        return 'STORY_CARD'
    if t == 'ai':
        return 'AI_ILLUSTRATION'
    lic = lic if lic is not None else licence_info(r.get('license'), r.get('licenseUrl'))
    if t == 'editor':
        if r.get('rightsConfirmedBy') and lic and lic['free'] and (lic['code'] == 'OWN' or r.get('pageUrl')):
            return 'VERIFIED' if not lic['attribution'] else 'ATTRIBUTION_REQUIRED'
        return 'EDITOR_UPLOAD'
    if is_agency(r.get('pageUrl'), r.get('directUrl'), r.get('photographer'), r.get('owner'), r.get('source') if t not in ('commons', 'openverse') else None):
        return 'LICENSE_UNCLEAR'
    if not lic or not lic['free'] or not str(r.get('pageUrl') or '').startswith('https://'):
        return 'LICENSE_UNCLEAR'
    if lic['attribution']:
        return 'ATTRIBUTION_REQUIRED' if (r.get('photographer') or r.get('owner')) else 'LICENSE_UNCLEAR'
    return 'VERIFIED'


def attribution_text(r):
    """The visible credit, e.g. "Photo: Wikimedia Commons | Photographer: Jane Doe | License: CC BY 4.0"."""
    if r.get('sourceType') == 'category':
        return 'Wartabiye TV'
    parts = []
    if r.get('source'):
        parts.append('Photo: ' + r['source'])
    if r.get('photographer'):
        parts.append('Photographer: ' + r['photographer'])
    elif r.get('owner'):
        parts.append('Owner: ' + r['owner'])
    if r.get('license'):
        parts.append('License: ' + r['license'])
    return ' | '.join(parts) or None


PUBLIC_KEYS = ('source', 'pageUrl', 'photographer', 'owner', 'license', 'licenseUrl', 'status', 'attributionRequired', 'modified')


def public(rec):
    """What the website shows under the photo. Internal notes (score, history, approval) never reach readers."""
    return {k: rec[k] for k in PUBLIC_KEYS if rec and rec.get(k) not in (None, '')} if rec else None


# ------------------------------------------------------------------------------------------------ settings & sources
def _json(p, default):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return default


def load_settings():
    s = {'noPhoto': 'hold', 'providers': ['wikipedia', 'commons', 'openverse', 'flickr', 'dvids', 'pexels', 'pixabay'],
         'minWidth': 800, 'minScore': 0.6, 'stockForPeople': False, 'aiIllustrations': False}
    s.update(_json(SETTINGS, {}))
    # Flickr (30 Dec 2026) right after Openverse even when the saved list is older; Unsplash never (hotlinking, see above)
    pr = [x for x in s['providers'] if x != 'unsplash']
    if 'flickr' not in pr:
        pr.insert(pr.index('openverse') + 1 if 'openverse' in pr else len(pr), 'flickr')
    if 'dvids' not in pr:   # DVIDS (31 Dec 2026) right after Flickr
        pr.insert(pr.index('flickr') + 1, 'dvids')
    s['providers'] = pr
    s['noPhoto'] = 'hold'   # owner's rule of 21 Nov 2026: no image, no publication (the category graphic is never used)
    return s


def load_sources():
    return _json(SOURCES, {'official': [], 'agencies': []})


# ------------------------------------------------------------------------------------------------ categories
CATEGORY_GRAPHICS = {
    'Siyaasadda': 'siyaasadda', 'Amniga': 'amniga', 'Bulshada': 'bulshada', 'Dhaqaalaha': 'dhaqaalaha',
    'Adduunka': 'adduunka', 'Ciyaaraha': 'ciyaaraha', 'Teknolojiyadda': 'teknolojiyadda', 'Caafimaadka': 'caafimaadka',
    'Waxbarashada': 'waxbarashada', 'Fikrad': 'fikrad', 'Degdeg': 'degdeg', 'Soomaaliya': 'soomaaliya', 'Afrika': 'afrika',
}
TOPIC_GRAPHICS = {'health': 'caafimaadka', 'education': 'waxbarashada', 'technology': 'teknolojiyadda', 'cybersecurity': 'teknolojiyadda',
                  'science': 'teknolojiyadda', 'economy': 'dhaqaalaha', 'politics': 'siyaasadda', 'climate': 'bulshada'}


def category_graphic(n):
    slug = TOPIC_GRAPHICS.get(n.get('topic')) or CATEGORY_GRAPHICS.get(n.get('category')) or \
        ('ciyaaraha' if n.get('section') == 'sports' else 'adduunka' if n.get('section') == 'world' else 'soomaaliya')
    p = f'img/category/{slug}.jpg'
    return p if os.path.isfile(os.path.join(root, p)) else 'img/category/wartabiye.jpg'


# ------------------------------------------------------------------------------------------------ hashing & registry
def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 16), b''):
            h.update(b)
    return h.hexdigest()


def dhash(path, n=16):
    """256-bit difference hash: the same picture re-encoded or resized gives (almost) the same value; different photos
    differ in well over 60 bits (measured on the 1,040 photos of the site, 20 Nov 2026)."""
    try:
        from PIL import Image
        im = Image.open(path).convert('L').resize((n + 1, n), Image.LANCZOS)
        px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata())
    except Exception:
        return None
    bits = 0
    for y in range(n):
        for x in range(n):
            bits = (bits << 1) | (1 if px[y * (n + 1) + x] > px[y * (n + 1) + x + 1] else 0)
    return f'{bits:0{n * n // 4}x}'


def hamming(a, b):
    return bin(int(a, 16) ^ int(b, 16)).count('1') if a and b else 64


NEAR = 40  # bits out of 256: a near-identical copy of the same photo


def articles(include_trash=True):
    out = []
    for d in [NEWS] + ([os.path.join(root, 'data', 'trash', 'news')] if include_trash else []):
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if f.endswith('.json'):
                try:
                    a = json.load(open(os.path.join(d, f), encoding='utf-8'))
                except Exception:
                    continue
                a.setdefault('id', f[:-5])
                a['_deleted'] = d != NEWS
                out.append(a)
    return out


def norm_url(u):
    # the query is part of the address for pages like commons.wikimedia.org/w/index.php?curid=123 (every Commons
    # photo found through Openverse has one), so only tracking parameters and Commons size options are dropped
    u = urllib.parse.unquote(str(u or '')).strip()
    if not u:
        return None
    base, _, q = u.partition('?')
    keep = [kv for kv in q.split('&') if kv and kv.split('=')[0].lower() in ('curid', 'title', 'id', 'oldid', 'v', 'photo', 'image')]
    return (base.rstrip('/') + ('?' + '&'.join(sorted(keep)) if keep else '')).lower()


def build_registry(save=True):
    """data/image-registry.json: every photo file (by content), its fingerprint and every article that used it.
    Earlier uses are kept, so a photo of a past event is still known after its article changed photo or was deleted."""
    old = _json(REGISTRY, {}).get('images', {})
    by_path = {}
    for k, v in old.items():
        for p in v.get('files', []):
            by_path[p] = k
    images = {}
    for k, v in old.items():  # history: keep, mark as past until seen again
        images[k] = dict(v, uses=[dict(u, current=False) for u in v.get('uses', [])])
    for a in articles():
        img = str(a.get('image') or '').lstrip('/')
        if not img or img.startswith('img/category/'):
            continue
        p = os.path.join(root, img)
        if not os.path.isfile(p):
            continue
        st = os.stat(p)
        key = None
        prev = images.get(by_path.get(img) or '')
        if prev and prev.get('size') == st.st_size:
            key = by_path[img]
        if not key:
            key = sha256(p)
        e = images.setdefault(key, {'files': [], 'uses': []})
        e['size'] = st.st_size
        if not e.get('dhash'):
            e['dhash'] = dhash(p)
        if img not in e['files']:
            e['files'].append(img)
        rec = record(a) or {}
        # a photo with the Wartabiye TV logo: also remember the picture as its source served it (brand())
        for k, rk in (('originalSha256', 'originalSha256'), ('originalDhash', 'originalDhash')):
            if rec.get(rk):
                e[k] = rec[rk]
        for u in (rec.get('pageUrl'), rec.get('directUrl')):
            nu = norm_url(u)
            if nu and nu not in e.setdefault('sources', []):
                e['sources'].append(nu)
        use = next((u for u in e['uses'] if u.get('article') == a['id']), None)
        if not use:
            use = {'article': a['id'], 'from': a.get('publishedAt')}
            e['uses'].append(use)
        use.update({'current': not a['_deleted'], 'deleted': a['_deleted'] or None, 'title': (a.get('title') or '')[:120]})
    # photos an article had before (imageRights.history): remembered by their source link even when the file is gone
    for a in articles():
        for h in (a.get('imageRights') or {}).get('history') or []:
            src = norm_url(h.get('pageUrl'))
            if not h.get('image') or str(h['image']).startswith('img/category/'):
                continue
            key = by_path.get(h['image']) or next((k for k, e in images.items() if h['image'] in e.get('files', []) or (src and src in e.get('sources', []))), None)
            if not key:
                if not src:
                    continue
                key = 'history:' + hashlib.sha1(src.encode()).hexdigest()
            e = images.setdefault(key, {'files': [], 'uses': [], 'sources': [src] if src else []})
            if src and src not in e.setdefault('sources', []):
                e['sources'].append(src)
            if not any(u.get('article') == a['id'] for u in e['uses']):
                e['uses'].append({'article': a['id'], 'from': a.get('publishedAt'), 'until': h.get('at'), 'current': False, 'title': (a.get('title') or '')[:120]})
    for k in list(images):
        images[k]['files'] = [f for f in images[k]['files'] if os.path.isfile(os.path.join(root, f))] or images[k]['files'][:1]
        images[k]['uses'] = [{kk: vv for kk, vv in u.items() if vv is not None} for u in images[k]['uses']]
    reg = {'about': 'Image usage database of Wartabiye TV (tools/image_system.py registry). sha256 -> picture fingerprint, '
                    'files, source links and every article that used the photo (current=false: an earlier use).',
           'updatedAt': now_iso(), 'images': dict(sorted(images.items()))}
    if save:
        with open(REGISTRY, 'w', encoding='utf-8') as f:
            json.dump(reg, f, ensure_ascii=False, indent=1)
            f.write('\n')
    return reg


def commons_file_key(u):
    """One name for a Commons file however its link is written: the original on upload.wikimedia.org, any of its
    thumbnails (".../thumb/d/d8/X.jpg/1280px-X.jpg") or its File: page. 29 Dec 2026: the Mogadishu skyline photos were
    stored with their original link but searched with their 1280 px link, so the search did not see that other stories
    already used them; each was downloaded, refused as "same file" and the story waited, while unused photos of the
    same place were never reached."""
    u = urllib.parse.unquote(str(u or '')).strip().lower().replace(' ', '_')
    m = re.search(r'upload\.wikimedia\.org/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/?#]+)', u) or \
        re.search(r'commons\.wikimedia\.org/wiki/file:([^/?#]+)', u)
    return 'commons-file:' + m.group(1) if m else None


def reuse_conflicts(nid, path=None, urls=(), continuing=(), reg=None, gap=False):
    """Other articles that used this photo (same file content, near-identical picture or same source link)."""
    reg = reg or build_registry(save=False)
    sh = sha256(path) if path and os.path.isfile(path) else None
    dh = dhash(path) if path and os.path.isfile(path) else None
    nurls = {norm_url(u) for u in urls if u} | {commons_file_key(u) for u in urls if u}
    nurls.discard(None)
    out = []
    for key, e in reg.get('images', {}).items():
        why = None
        if sh and (key == sh or e.get('originalSha256') == sh):
            why = 'same file'
        elif dh and any(e.get(k) and hamming(dh, e[k]) <= NEAR for k in ('dhash', 'originalDhash')):
            why = 'near-identical picture'
        elif nurls & (set(e.get('sources', [])) | {commons_file_key(x) for x in e.get('sources', [])}):
            why = 'same source image'
        if not why:
            continue
        for u in e.get('uses', []):
            if u.get('article') != nid and u.get('article') not in continuing:
                out.append({'article': u.get('article'), 'why': why, 'current': u.get('current', False), 'title': u.get('title')})
    if gap:
        # 30 Dec 2026 (owner: "sawiro dambe masugayan", no story may wait for a photo again): 631 drafts waited, most of
        # them because every free photo of their person (the Prime Minister, Fartaag, Pochettino...) was already used by
        # another story. A file photo of the right person may be used again once REUSE_GAP_DAYS have passed since every
        # other story that shows it, so the same picture is never on the site twice in the same days.
        if any(_days_apart(nid, c['article']) < REUSE_GAP_DAYS for c in out):
            return out
        return []
    return out


REUSE_GAP_DAYS = 7


def _days_apart(a, b):
    """Days between two stories, read from their ids (YYYY-MM-DD-...); 0 when a date cannot be read (= too close)."""
    try:
        return abs((datetime.fromisoformat(str(a)[:10]) - datetime.fromisoformat(str(b)[:10])).days)
    except ValueError:
        return 0


# ------------------------------------------------------------------------------------------------ matching
STOP = set('the a an of in on at to for and or with by from as is are was were be new after over into near says said '
           'sawir hore oo iyo ee ka ku la u waa wax ay uu soo si in ah aan kale cusub kadib kaddib ayaa sida inta '
           'file jpg jpeg png cropped photo image picture portrait official'.split())
# Somali spelling -> the spelling image archives use (names, places, institutions)
ALIASES = {
    'xasan sheekh maxamuud': 'hassan sheikh mohamud', 'xasan sheekh': 'hassan sheikh mohamud', 'xamse cabdi barre': 'hamza abdi barre',
    'xamse': 'hamza abdi barre', 'xamsa cabdi barre': 'hamza abdi barre', 'muqdisho': 'mogadishu', 'xamar': 'mogadishu', 'soomaaliya': 'somalia', 'itoobiya': 'ethiopia',
    'kenya': 'kenya', 'jabuuti': 'djibouti', 'ereteriya': 'eritrea', 'suudaan': 'sudan', 'koonfur suudaan': 'south sudan',
    'yugaandha': 'uganda', 'tansaaniya': 'tanzania', 'masar': 'egypt', 'turkiga': 'turkey', 'imaaraadka': 'united arab emirates',
    'sacuudiga': 'saudi arabia', 'qadar': 'qatar', 'mareykanka': 'united states', 'ameerika': 'united states', 'ruushka': 'russia',
    'shiinaha': 'china', 'ingiriiska': 'united kingdom', 'faransiiska': 'france', 'jarmalka': 'germany', 'talyaaniga': 'italy',
    'isbaanish': 'spain', 'israa\'iil': 'israel', 'falastiin': 'palestine', 'iiraan': 'iran', 'yaman': 'yemen', 'hindiya': 'india',
    'hargeysa': 'hargeisa', 'kismaayo': 'kismayo', 'baydhabo': 'baidoa', 'garoowe': 'garowe', 'boosaaso': 'bosaso',
    'beledweyne': 'beledweyne', 'gaalkacyo': 'galkayo', 'dhuusamareeb': 'dhusamareb', 'jowhar': 'jowhar', 'berbera': 'berbera',
    'laascaanood': 'las anod', 'puntland': 'puntland', 'jubbaland': 'jubaland', 'koonfur galbeed': 'south west state',
    'hirshabeelle': 'hirshabelle', 'galmudug': 'galmudug', 'somaliland': 'somaliland', 'al-shabaab': 'al-shabaab', 'shabaab': 'al-shabaab',
    'qaramada midoobay': 'united nations', 'midowga afrika': 'african union', 'midowga yurub': 'european union', 'aussom': 'aussom',
    'atmis': 'atmis', 'amisom': 'amisom', 'villa somalia': 'villa somalia', 'golaha shacabka': 'parliament of somalia',
    'baarlamaanka': 'parliament', 'ciidamada xoogga dalka': 'somali national army', 'snta': 'somali national army',
    'trump': 'donald trump', 'donald trump': 'donald trump', 'abiy': 'abiy ahmed', 'abiy axmed': 'abiy ahmed', 'ruto': 'william ruto',
    'cabdiraxmaan cirro': 'abdirahman irro', 'deni': 'said abdullahi deni', 'axmed madoobe': 'ahmed madobe',
}
PLACES = set('somalia mogadishu ethiopia kenya djibouti eritrea sudan uganda tanzania rwanda burundi egypt turkey qatar '
             'united arab emirates saudi arabia united states russia china ukraine israel palestine gaza iran yemen india '
             'united kingdom france germany italy spain netherlands hargeisa kismayo baidoa garowe bosaso beledweyne galkayo '
             'dhusamareb jowhar berbera las anod puntland jubaland hirshabelle galmudug somaliland addis ababa nairobi '
             'washington moscow beijing london paris berlin rome madrid istanbul ankara doha dubai cairo khartoum '
             'brussels geneva new york turin mexico city kyiv tehran riyadh'.split(' '))
MULTI_PLACES = ['united arab emirates', 'saudi arabia', 'united states', 'united kingdom', 'south sudan', 'addis ababa',
                'las anod', 'new york', 'mexico city', 'south west state']
TOPIC_WORDS = {
    'Ciyaaraha': 'football soccer match stadium team player league cup goal tennis basketball athletics race',
    'Amniga': 'army military soldiers troops police security forces operation attack base',
    'Siyaasadda': 'president parliament minister government election meeting summit talks',
    'Dhaqaalaha': 'economy market bank trade port business company money',
    'Teknolojiyadda': 'technology phone computer internet software satellite ai',
}


def fold(s):
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9\' -]+', ' ', s.replace('_', ' ')).strip()


ORG_WORDS = set('nou firm park stadium stadio estadio arena ground derby party news league council union court ministry government bank university club united city fc association federation '
                'committee agency airlines airways company group house department office forces army police nations state states '
                'republic kingdom cup finals final open prix championship world olympic olympics games times post daily today tv '
                'radio online press institute foundation organisation organization commission parliament senate congress assembly '
                'national international summit conference festival award awards series tour grand stadium arena airport port '
                'hospital school market stock exchange fund program programme project network media channel sport sports bureau '
                'service services authority board front movement alliance coalition corporation inc ltd plc group '
                # competitions and leagues (29 Nov 2026: "Copa Libertadores" was read as a PERSON, so a Neymar photo was
                # attached to a Palmeiras story because its file name said "Copa Libertadores")
                'copa libertadores sudamericana liga laliga coupe coppa pokal serie ligue bundesliga eredivisie premier '
                'premiership champions europa conference uefa fifa caf afcon concacaf conmebol nba nfl nhl mlb ufc atp wta '
                'mls trophy supercopa supercup super masters motogp formula intercontinental qualifiers qualifier playoff '
                'playoffs knockout semi quarter round season matchday tournament'.split())
OUTLETS = ('al jazeera', 'bbc', 'cnn', 'reuters', 'associated press', 'afp', 'abc news', 'cbs news', 'nbc news', 'fox news', 'sky news',
           'the guardian', 'new york times', 'washington post', 'voa', 'euronews', 'daily sabah', 'turkiye today', 'hiiraan online',
           'garowe online', 'kicker', 'marca', 'espn', 'goal', 'the athletic', 'france 24', 'dw', 'le monde', 'bloomberg')


DEMONYMS = set('african american european asian arab somali kenyan ethiopian turkish british french german italian spanish dutch '
               'russian chinese israeli palestinian iranian sudanese egyptian saudi emirati qatari affairs relations humanitarian '
               'constitutional foreign interior defence defense finance health education justice president prime minister king '
               'queen general minister secretary chairman chief former new south north east west central'.split()) | \
           set('coach head manager golfer striker midfielder defender goalkeeper winger forward captain boss '
               'player footballer boxer driver rider referee star veteran legend coaches'.split())   # "Coach Antonio Conte", "Golfer Rory McIlroy" (16 Dec 2026)


def is_person_name(f):
    t = f.split()
    if t and (t[0] in DEMONYMS and t[-1] in DEMONYMS):
        return False
    t = [w for w in t if w not in DEMONYMS]
    f = ' '.join(t)
    if not 2 <= len(t) <= 4 or any(w in ORG_WORDS for w in t) or f in PLACES or f in MULTI_PLACES:
        return False
    if any(f == o or f.startswith(o + ' ') or f.endswith(' ' + o) for o in OUTLETS):
        return False
    return not any(w in PLACES for w in t)


def _names(text):
    """Capitalised word groups (people, places, organisations) in a Latin-script text."""
    out = []
    for m in re.finditer(r"\b([A-Z][\w'’.-]+(?:\s+(?:[A-Z][\w'’.-]+|bin|al|el|de|van|von|da|di|ibn)){0,4})", str(text or '')):
        w = re.sub(r"['’]s\b", '', m.group(1)).strip(" .'’-")
        w = re.sub(r'\s+(bin|al|el|de|van|von|da|di|ibn)$', '', w)
        if re.search(r'\d', w):
            continue
        if len(w) > 2 and fold(w) not in STOP:
            out.append(w)
    return out


def subjects(n, people=(), places=(), orgs=(), keywords=()):
    """Who, where and what the story is about. Hints given by the news task win; the rest is read from the article
    (the Somali text with known spellings, and the English translation's names)."""
    so = ' '.join(str(n.get(k) or '') for k in ('title', 'summary', 'imageAlt'))
    en = n.get('en') if isinstance(n.get('en'), dict) else {}
    en_txt = ' '.join(str(en.get(k) or '') for k in ('title', 'summary'))
    body = str(n.get('body') or '')[:800]
    text = fold(so + ' ' + en_txt + ' ' + body)
    # the names the news run gave to `find` are kept with the draft (imageHints), so the photo rescue on GitHub's
    # runners searches the same person / club / place when the news run's own search was refused (HTTP 429)
    H = n.get('imageHints') if isinstance(n.get('imageHints'), dict) else {}
    people, places, orgs = list(people) or H.get('people') or [], list(places) or H.get('places') or [], list(orgs) or H.get('orgs') or []
    keywords = list(keywords) or H.get('keywords') or []
    P, L, O = [fold(x) for x in people], [fold(x) for x in places], [fold(x) for x in orgs]
    for k, v in ALIASES.items():
        if re.search(r'\b' + re.escape(k) + r'\b', text):
            (L if v in PLACES or v in MULTI_PLACES else O if v in ('al-shabaab', 'united nations', 'african union', 'european union',
             'aussom', 'atmis', 'amisom', 'villa somalia', 'parliament of somalia', 'parliament', 'somali national army') else P).append(v)
    for mp in MULTI_PLACES:
        if mp in text:
            L.append(mp)
    for w in set(text.split()):
        if w in PLACES:
            L.append(w)
    for nm in _names(en.get('title', '')) + _names(en.get('summary', '')):
        f = fold(nm)
        if f in PLACES or f in MULTI_PLACES or f in [fold(x) for x in places]:
            L.append(f)
        elif is_person_name(f) and not any(f in x or x in f for x in L + O):
            P.append(' '.join(w for w in f.split() if w not in DEMONYMS))
    dedup = lambda xs: [x for i, x in enumerate(xs) if x and x not in xs[:i] and not any(x != y and x in y for y in xs)]
    kw = [fold(k) for k in keywords] + [w for w in fold(TOPIC_WORDS.get(n.get('category'), '')).split()]
    # the people the HEADLINE names come first, in headline order: queries_for() searches only the first two people, and
    # the Atalanta-Genoa draft of 14 Dec 2026 ("... Kessié limps off injured") searched two players named only in the
    # body and never Kessié, so it waited for a photo
    head = fold(' '.join(str(x or '') for x in (n.get('title'), en.get('title'))))
    P = dedup(P)
    P = sorted(P, key=lambda x: (_head_pos(head, x), P.index(x)))
    # the person's name as the news run wrote it (capitals, accents): Commons category titles are case- and accent-exact
    # ("Category:Kenan Yıldız"), so the category listing of queries_for() needs the original spelling
    # (dotless ı has no ASCII form: "Yıldız" folds to "yldz" but the English text gives "yildiz", so both keys are kept)
    names = {}
    for x in people:
        if str(x).strip():
            for k in (fold(x), fold(str(x).replace('ı', 'i').replace('İ', 'I'))):
                names.setdefault(k, str(x).strip())
    return {'people': P, 'places': dedup(L), 'orgs': dedup(O), 'keywords': dedup(kw), 'head': head, 'names': names,
            'date': str(n.get('publishedAt') or '')[:10], 'category': n.get('category'), 'section': n.get('section'),
            'words': ' '.join(sorted(set(text.split())))}


def _head_pos(head, name):
    """Where a person's name (or family name) first appears in a headline; a large number when it does not."""
    toks = name.split()
    m = re.search(r'\b' + re.escape(name) + r'\b', head)
    if not m and len(toks) > 1 and len(toks[-1]) >= 4:
        m = re.search(r'\b' + re.escape(toks[-1]) + r'\b', head)
    return m.start() if m else 10 ** 6


def _has(text, phrase):
    toks = phrase.split()
    if len(toks) == 1:
        return re.search(r'\b' + re.escape(phrase) + r'\b', text) is not None
    # a person matches on the full name or on the family name with one other part (e.g. "Hassan Sheikh" / "Mohamud")
    if re.search(r'\b' + re.escape(phrase) + r'\b', text):
        return True
    # the parts must come in the name's own order (15 Dec 2026: "Thomas Frank" took "Frank Thomas, assistant Georgia
    # Bulldogs coach, 1924", another man)
    pos, hits = -1, 0
    for t in toks:
        if len(t) <= 2:
            continue
        m = re.search(r'\b' + re.escape(t) + r'\b', text[pos + 1:])
        if m:
            hits += 1
            pos = pos + 1 + m.start()
    return hits >= min(2, len(toks))


def score(S, c, nid=None, reg=None, continuing=(), kind='illustrative', min_width=800):
    """Score a candidate for a story. Returns (total 0..1 or None when rejected, parts, reasons)."""
    text = fold(' '.join(str(c.get(k) or '') for k in ('title', 'description', 'categories', 'tags', 'alt')))
    parts, why = {}, []
    # licence
    lic = licence_info(c.get('license'), c.get('licenseUrl'))
    rec = {'sourceType': c.get('sourceType'), 'pageUrl': c.get('pageUrl'), 'directUrl': c.get('directUrl'),
           'photographer': c.get('author'), 'owner': c.get('owner'), 'source': c.get('source'), 'license': c.get('license'), 'licenseUrl': c.get('licenseUrl')}
    st = status_of(rec, lic)
    if is_agency(c.get('pageUrl'), c.get('directUrl'), c.get('author'), c.get('credit')):
        why.append('news-agency photo (all rights reserved): not used')
    elif not lic:
        why.append('licence unknown')
    elif not lic['free']:
        why.append('licence does not allow this use: ' + (lic.get('restriction') or lic['name']))
    elif st == 'LICENSE_UNCLEAR':
        why.append('licence needs a credit but no author or owner is named' if lic['attribution'] else 'no source page to check the licence')
    parts['license'] = {'VERIFIED': 1.0, 'ATTRIBUTION_REQUIRED': 0.9}.get(st, 0.0)
    # identity of people
    cand_people = [fold(x) for x in _names(' '.join(str(c.get(k) or '') for k in ('title', 'description')))]
    if S['people']:
        # the person must be named in the photo's own title or caption; tags and keywords alone are not proof (Openverse
        # tags a whole Flickr album with the same names, e.g. attack-scene photos tagged with the president's name)
        own = fold(' '.join(str(c.get(k) or '') for k in (('title', 'alt') if c.get('sourceType') == 'openverse' else ('title', 'description', 'alt'))))
        hit = [p for p in S['people'] if _has(own, p)]
        # a photo of ONE of the story's named people is the right photo (a story often names 2-3 people; no photo
        # shows all of them), so any confirmed person counts in full
        parts['identity'] = 1.0 if hit else 0.0
        if not hit:
            others = [p for p in cand_people if is_person_name(p) and not any(_has(p, o) for o in S['orgs'] + S['places'])]
            # a photo of someone else is wrong; a photo of the place, venue or organisation (no person named in it) is not
            # "wrong", it just scores lower than a photo of the person (the automatic choice still needs minScore)
            if others:
                why.append('wrong person: shows ' + others[0])
            elif not any(_has(text, x) for x in S['places'] + S['orgs']):
                why.append('does not show ' + S['people'][0])
    else:
        others = [p for p in cand_people if is_person_name(p) and not any(_has(p, o) or _has(o, p) for o in S['orgs'] + S['places'] + S['keywords'])]
        # a "name" made only of words the story itself uses (e.g. "Arsenal v Chelsea") is the story's own teams, not a person
        own_words = set(str(S.get('words') or '').split())
        others = [p for p in others if not (own_words and all(w in own_words for w in p.split()))]
        # the story names nobody: a photo whose own title names a person is a photo of someone the story is not about
        # (owner's rule, 29 Nov 2026: never a photo of another player, coach or politician), portrait or not
        parts['identity'] = 0.0 if others else 1.0
        if others:
            why.append('shows a person the story is not about: ' + others[0])
    # location
    cand_places = [p for p in PLACES | set(MULTI_PLACES) if _has(text, p)]
    if S['places']:
        hit = [p for p in S['places'] if _has(text, p)]
        parts['location'] = 1.0 if hit else 0.3
        wrong = [p for p in cand_places if p not in S['places'] and not any(p in x or x in p for x in S['places'])]
        if not hit and wrong and not S['people']:
            why.append('wrong location: ' + wrong[0])
            parts['location'] = 0.0
    else:
        parts['location'] = 0.7
    # relevance: the exact subject (people > organisations > places > topic words)
    keys = [(p, 3) for p in S['people']] + [(o, 2) for o in S['orgs']] + [(p, 1.5) for p in S['places']] + [(k, 0.5) for k in S['keywords'][:6]]
    tot = sum(w for _, w in keys) or 1
    # measured against one person + one organisation (5): a photo cannot show every name of the story
    parts['relevance'] = round(min(1.0, sum(w for k, w in keys if _has(text, k)) / min(tot, 5)), 3)
    if parts['relevance'] < 0.2:
        why.append('weak relevance to this story')
    # freshness
    y = re.search(r'(19|20)\d\d', str(c.get('date') or ''))
    ay = int(S['date'][:4]) if S['date'][:4].isdigit() else datetime.now(EAT).year
    if y:
        age = ay - int(y.group(0))
        parts['freshness'] = 1.0 if age <= 0 else 0.85 if age <= 1 else 0.7 if age <= 3 else 0.5 if age <= 6 else 0.3
        # owner, 31 Dec 2026 ("sawirkiisa saxda ... new version ah"): with a full date, count in days, so a photo from
        # last month beats one from last year (the year alone could not tell January from December)
        days = _age_days(c.get('date'), S.get('date'))
        if days is not None:
            parts['freshness'] = 1.0 if days <= 31 else 0.95 if days <= 183 else 0.85 if days <= 365 else 0.75 if days <= 730 \
                else 0.65 if days <= 1095 else 0.5 if days <= 2190 else 0.3
        if kind == 'actual':
            d = str(c.get('date') or '')[:10]
            if not (len(d) == 10 and S['date'] and abs((datetime.fromisoformat(d) - datetime.fromisoformat(S['date'])).days) <= 3):
                why.append('not taken at this event (date differs): use it as an illustrative photo only')
    else:
        parts['freshness'] = 0.5
        if kind == 'actual':
            why.append('date unknown: cannot be shown as a photo of the event')
    # credibility
    parts['credibility'] = {'official': 1.0, 'commons': 0.85, 'openverse': 0.75, 'stock': 0.55}.get(c.get('sourceType'), 0.4)
    if c.get('official'):
        parts['credibility'] = 1.0
    if c.get('sourceType') == 'stock' and S['people']:
        why.append('stock photo cannot show the real people of a news story')
    # quality
    w = int(c.get('width') or 0)
    if w and w < min_width:
        why.append(f'too small ({w} px wide, at least {min_width} px)')
    parts['quality'] = 1.0 if w >= 1600 else 0.9 if w >= 1200 else 0.7 if w >= min_width else 0.5 if not w else 0.0
    # earlier use on Wartabiye TV
    conf = reuse_conflicts(nid, None, (c.get('pageUrl'), c.get('directUrl')), continuing, reg, gap=True) if reg is not None else []
    parts['reuse'] = 0.0 if conf else 1.0
    if conf:
        why.append('already used by ' + conf[0]['article'] + (' (earlier story)' if not conf[0]['current'] else ''))
    W = {'relevance': .30, 'identity': .20, 'location': .10, 'freshness': .12, 'credibility': .10, 'license': .08, 'quality': .05, 'reuse': .05}
    total = round(sum(parts[k] * W[k] for k in W), 3)
    return (None if why else total), parts, why


# ------------------------------------------------------------------------------------------------ providers
# Rate limits (23 Nov and 13 Dec 2026: sports drafts waited in "Sugaya sawir" because Commons answered HTTP 429 and
# Openverse gave nothing). Rules now: (1) honour the host's Retry-After header (Commons sends e.g. "retry-after: 40")
# instead of guessing; (2) exponential back-off with jitter, capped at 60 s; (3) after a call still ends on 429, every
# process skips that host for its cool-down (the other providers keep answering); (4) one Commons API call returns the
# licence text of a whole page of results (search_commons), instead of one call per file, so far fewer 429s happen.
COMMONS_COOL = 180
LONG_WAIT = 6 * 3600   # longest Retry-After honoured as a cool-down
COOL_HOSTS = ('commons.wikimedia.org', 'api.openverse.org', 'en.wikipedia.org', 'www.wikidata.org')
COMMONS_COOL_FILE = os.path.join(tempfile.gettempdir(), 'wartabiye-commons-429-until')


def _cool_file(host, url=''):
    # Commons' API (api.php) and its ordinary pages (index.php: search results, action=raw) have separate limits: on
    # 14 Dec 2026 api.php answered HTTP 429 to the news machine while the pages answered 200, so they cool separately
    if host == 'commons.wikimedia.org' and '/w/api.php' not in str(url or '/w/api.php'):
        return os.path.join(tempfile.gettempdir(), 'wartabiye-commons-pages-429-until')
    return COMMONS_COOL_FILE if host == 'commons.wikimedia.org' else os.path.join(tempfile.gettempdir(), 'wartabiye-429-' + host)


def _cooling(url):
    host = urllib.parse.urlsplit(url).hostname
    if host not in COOL_HOSTS:
        return False
    try:
        return time.time() < float(open(_cool_file(host, url)).read().strip() or 0)
    except (OSError, ValueError):
        return False


def _commons_cooling(url):   # kept for older callers
    return _cooling(url)


def _cool(url, seconds):
    host = urllib.parse.urlsplit(url).hostname
    if host in COOL_HOSTS:
        try:
            open(_cool_file(host, url), 'w').write(str(time.time() + seconds))
        except OSError:
            pass


# Owner's free Wikimedia personal API token (secret WIKIMEDIA_API_TOKEN, made at https://api.wikimedia.org/ ->
# "Create key" -> "Personal API token"). Signed-in requests get their own, much higher limit instead of the shared one
# that answers HTTP 429 to cloud machines (8 Dec 2026: 95 drafts waited in "Sugaya sawir", nearly all for that reason).
WIKIMEDIA_HOSTS = ('commons.wikimedia.org', 'upload.wikimedia.org', 'api.wikimedia.org', 'en.wikipedia.org', 'www.wikidata.org')
# wikis whose ordinary pages refuse a Bearer token with HTTP 400 (Commons 14 Dec 2026; Wikidata's Special:EntityData,
# photo probe of 30 Dec 2026): there only api.php gets the token. Wikidata's api.php was asked WITHOUT the token until
# 30 Dec 2026, so it shared the anonymous limit with every other cloud machine.
WIKI_PAGE_HOSTS = ('commons.wikimedia.org', 'en.wikipedia.org', 'www.wikidata.org')


def _wikimedia_auth(url):
    tok = (os.environ.get('WIKIMEDIA_API_TOKEN') or '').strip()
    u = urllib.parse.urlsplit(url)
    if u.hostname in WIKI_PAGE_HOSTS and not u.path.endswith('/api.php'):
        return {}
    return {'Authorization': 'Bearer ' + tok} if tok and u.hostname in WIKIMEDIA_HOSTS else {}


def retry_wait(code, retry_after, i, wait, cap=60):
    """Seconds to wait before try i+1: the server's Retry-After (seconds or an HTTP date), otherwise wait * 2^i, with
    up to 20 % jitter so parallel processes do not hit the host again at the same second."""
    s = None
    if retry_after:
        try:
            s = float(retry_after)
        except ValueError:
            try:
                from email.utils import parsedate_to_datetime
                s = (parsedate_to_datetime(retry_after) - datetime.now(timezone.utc)).total_seconds()
            except Exception:
                s = None
    if s is None or s < 0:
        s = wait * (2 ** i)
    import random
    return min(cap, s) * (1 + random.random() * 0.2)


# Hosts that refused during this attempt (HTTP 429 / 5xx, cooling, or Commons' "Search is currently too busy" page). A
# draft whose search failed only because a host refused is NOT the same as a draft with no photo: rescue() retries it
# after RETRY_TRANSIENT_MIN instead of the usual retry_hours (24 Dec 2026: 19 stories waited for hours in "Sugaya sawir"
# while Wikimedia answered 429 and the search page said "too busy", which was read as "no results").
TRANSIENT = []
RETRY_TRANSIENT_MIN = 15
_BUSY = ('Search is currently too busy', 'An error has occurred while searching')


def fetch(url, out=None, tries=6, headers=None, wait=8, _anon=False):
    if _cooling(url):
        TRANSIENT.append(url)
        return None
    given = headers
    headers = dict({} if _anon else _wikimedia_auth(url), **(headers or {}))
    code, ra = '', None
    hfile = tempfile.NamedTemporaryFile(prefix='wtv-h-', delete=False).name
    try:
        for i in range(tries):
            args = ['curl', '-s', '--compressed', '-L', '-m', '40', '-A', UA, '-D', hfile, '-w', '%{http_code}', url]
            for k, v in (headers or {}).items():
                args[1:1] = ['-H', f'{k}: {v}']
            if out:
                args[1:1] = ['-o', out]
            r = subprocess.run(args, capture_output=True)
            code = r.stdout[-3:].decode(errors='ignore')
            if code == '200':
                time.sleep(1.0)
                return True if out else r.stdout[:-3].decode('utf-8', 'replace')
            if code in ('400', '401', '403') and not _anon and _wikimedia_auth(url) and not (given or {}).get('Authorization'):
                # the owner's Wikimedia token was refused (expired or revoked): ask once more without it, so a bad token
                # never makes the photo search find less than an anonymous one would
                print(f'  wikimedia: token refused (HTTP {code}), asking without it', file=sys.stderr)
                return fetch(url, out, tries=max(2, tries), headers=given, wait=wait, _anon=True)
            if code in ('400', '401', '403', '404'):
                return None
            try:
                m = re.findall(r'(?im)^retry-after:\s*(.+?)\s*$', open(hfile, errors='ignore').read())
                ra = m[-1] if m else None
            except OSError:
                ra = None
            if code == '429' and retry_wait(code, ra, 0, 0, cap=LONG_WAIT) / 1.2 > 60:
                break   # the host asks for more than a minute: no retry now, the host cools for that long (below)
            if i + 1 < tries:
                time.sleep(retry_wait(code, ra, i, wait))  # 429 / 5xx: wait and try again
    finally:
        try:
            os.remove(hfile)
        except OSError:
            pass
    if code in ('429',) or code.startswith('5'):
        TRANSIENT.append(url)   # a refusal, not "nothing found": rescue tries this draft again soon (RETRY_TRANSIENT_MIN)
    if code == '429':
        # the host's own Retry-After, up to 6 hours (22 Dec 2026: Openverse asked anonymous clients to wait ~5 hours,
        # but every search still slept 2 x 60 s and retried, so a whole rescue pass of 15 minutes reached only 3 drafts)
        _cool(url, max(COMMONS_COOL, retry_wait(code, ra, 0, 0, cap=LONG_WAIT) / 1.2 if ra else 0))
    return None


def commons_urls(title, width=1280):
    n = title.split(':', 1)[1].replace(' ', '_')
    h = hashlib.md5(n.encode()).hexdigest()
    q = urllib.parse.quote(n)
    return (f'https://upload.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/{width}px-{q}' + ('.jpg' if n.lower().endswith(('.tif', '.tiff')) else ''),
            'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'), safe=":(),'"))


COMMONS_LIC = [(r'cc-zero|\{\{\s*CC0', 'CC0'), (r'cc-by-sa-4\.0', 'CC BY-SA 4.0'), (r'cc-by-sa-3\.0', 'CC BY-SA 3.0'),
               (r'cc-by-sa-2\.5', 'CC BY-SA 2.5'), (r'cc-by-sa-2\.0', 'CC BY-SA 2.0'), (r'cc-by-4\.0', 'CC BY 4.0'),
               (r'cc-by-3\.0', 'CC BY 3.0'), (r'cc-by-2\.5', 'CC BY 2.5'), (r'cc-by-2\.0', 'CC BY 2.0'), (r'\{\{\s*PD-USGov', 'Public domain'),
               (r'\{\{\s*PD-(self|author|old|US|Highsmith|LOC|ineligible)', 'Public domain'), (r'\{\{\s*AMISOM', 'CC0'),
               (r'\{\{\s*VOA', 'Public domain'),
               # news-agency and source licence tags that Commons uses instead of a plain cc-by-* tag. Without them the
               # photo plan refused correct, free photos as "no free licence on the file page" (21 Dec 2026: the Sadio
               # Mane photos from Mehr and Tasnim, so the Al-Nassr story kept waiting). Each template states its licence.
               (r'\{\{\s*(Mehr|Tasnim|Fars|Kremlin\.ru)\s*[|}]', 'CC BY 4.0'), (r'\{\{\s*YouTube CC-BY', 'CC BY 3.0'),
               # Polish government sites (gov.pl) publish under CC BY 3.0 PL (21 Dec 2026: the Catherine Pollard photo)
               (r'\{\{\s*Gov\.pl\s*[|}]', 'CC BY 3.0')]


def commons_licence(wt):
    lic = None
    for pat, name in COMMONS_LIC:
        if re.search(pat, wt or '', re.I):
            lic = name
            break
    # a page that also carries a non-commercial / no-derivatives / fair-use tag is not free for us
    if re.search(r'\{\{\s*(non-free|fair use|cc-by-nc|cc-by-nd|copyvio|delete|speedy)', wt or '', re.I):
        return None
    return lic


def wt_field(wt, name):
    # [ \t]* after "=": an EMPTY field must stay empty, not swallow the next line (14 Dec 2026: a photo was credited to
    # "|permission=" because its Author field was empty)
    m = re.search(r'\|\s*' + name + r'\s*=[ \t]*(.*?)\n\s*(?:\||\}\})', wt or '', re.S | re.I)
    v = m.group(1) if m else ''
    v = re.sub(r'\{\{\s*(en|so)\s*\|\s*(1=)?', '', v)
    v = re.sub(r'\{\{\s*Creator:([^}|]+)\}\}', r'\1', v)
    v = re.sub(r'\{\{\s*(?:U|User|Uw)\s*\|\s*([^}|]+)[^}]*\}\}', r'\1', v, flags=re.I)   # {{U|Arne Müseler}} (14 Dec 2026)
    v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r'\[https?://\S+\s+([^\]]*)\]', r'\1', v)
    v = re.sub(r'\{\{[^}]*\}\}|\}\}|\{\{|<[^>]+>|\'\'+', '', v)
    return re.sub(r'\s+', ' ', v).strip()


def commons_candidate(title, wt=None):
    wt = wt if wt is not None else fetch('https://commons.wikimedia.org/w/index.php?' + urllib.parse.urlencode({'title': title, 'action': 'raw'}), tries=4, wait=5)
    if not wt:
        return None
    direct, page = commons_urls(title)
    cats = ' '.join(re.findall(r'\[\[\s*Category:([^\]|]+)', wt))
    author = wt_field(wt, 'Author') or wt_field(wt, 'Photographer') or None
    if author and re.fullmatch(r'(unknown|unknown author|anonymous)', author, re.I):
        author = None
    m = re.search(r'\|\s*width\s*=\s*(\d+)', wt)
    return {'provider': 'commons', 'sourceType': 'commons', 'source': 'Wikimedia Commons', 'ref': title, 'title': title[5:].rsplit('.', 1)[0],
            'description': wt_field(wt, 'Description')[:400], 'categories': cats[:600], 'date': wt_field(wt, 'Date')[:20],
            'author': author[:120] if author else None, 'license': commons_licence(wt), 'pageUrl': page, 'directUrl': direct,
            'width': int(m.group(1)) if m else None, 'credit': wt_field(wt, 'Source')[:200]}


API_FAILED = [False]   # set when the last Commons API call was refused or answered "too busy"


def commons_batch(params, limit=12):
    """ONE Commons API call that returns the files AND their description pages (licence, author), instead of one
    action=raw call per file (13 Dec 2026: 13 calls per search were what made Commons answer HTTP 429)."""
    # imageinfo too: Commons' own licence field (extmetadata) and the real size, for files whose licence template the
    # list in COMMONS_LIC does not know (21 Dec 2026: {{YouTube|...}} on the Devin Haney photo is CC BY 3.0, but the
    # story waited because the template was not recognised)
    p = dict(params, action='query', format='json', formatversion=2, prop='revisions|imageinfo', rvprop='content', rvslots='main',
             iiprop='extmetadata|size', iiextmetadatafilter='LicenseShortName|License|LicenseUrl|Artist', maxlag=5)
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)
    d = None
    for i in range(3):
        d = fetch(url, tries=3, wait=5)
        try:
            err = ((json.loads(d) if d else {}).get('error') or {}).get('code') or ''
        except ValueError:
            err = 'bad json'
        if not err:
            break
        # 29 Dec 2026: Commons answers HTTP 200 with {"error": "cirrussearch-too-busy-error"} (or maxlag / ratelimited)
        # when it is overloaded; that was read as "no file of this person", so drafts waited for hours instead of minutes
        d = None
        if i < 2:
            time.sleep(retry_wait('503', None, i, 6, cap=30))
    if d is None:
        API_FAILED[0] = True
        if url not in TRANSIENT:
            TRANSIENT.append(url)
    try:
        pages = (json.loads(d) if d else {}).get('query', {}).get('pages', [])
    except ValueError:
        pages = []
    if not d and params.get('titles'):
        # 29 Dec 2026: Commons' API answered HTTP 429 to GitHub's runner all day while its ordinary pages answered 200, so
        # the Wikipedia / Wikidata photo of the story's person (Hamza Abdi Barre, Fartaag) was never even looked at. Named
        # files are read from their own pages instead (same licence, size and identity checks, one call per file).
        out = []
        for t in str(params['titles']).split('|')[:limit]:
            if t.lower().endswith(('.jpg', '.jpeg', '.png')):
                c = commons_candidate(t)
                if c:
                    out.append(c)
        return out
    pages.sort(key=lambda x: x.get('index', 0))
    out = []
    for pg in pages:
        t = pg.get('title') or ''
        if not t.lower().endswith(('.jpg', '.jpeg', '.png')) or pg.get('missing'):
            continue
        try:
            wt = pg['revisions'][0]['slots']['main']['content']
        except (KeyError, IndexError, TypeError):
            wt = None
        c = commons_candidate(t, wt) if wt else None
        if c:
            _apply_extmetadata(c, (pg.get('imageinfo') or [{}])[0], wt)
            out.append(c)
    return out[:limit]


def _apply_extmetadata(c, ii, wt):
    """Fill the licence and width from Commons' structured file metadata when the wikitext did not give them. The
    licence must still be one licence_info() knows as free (CC0, PD, CC BY, CC BY-SA); NC / ND / fair use stay refused."""
    if not c.get('width') and ii.get('width'):
        c['width'] = int(ii['width'])
    if c.get('license'):
        return
    if re.search(r'\{\{\s*(non-free|fair use|cc-by-nc|cc-by-nd|copyvio|delete|speedy)', wt or '', re.I):
        return
    m = ii.get('extmetadata') or {}
    short = re.sub(r'<[^>]+>', '', str((m.get('LicenseShortName') or {}).get('value') or '')).strip()
    li = licence_info(short, (m.get('LicenseUrl') or {}).get('value'))
    if not li or not li.get('free') or li.get('code') in ('NC', 'ND', 'PERMISSION'):
        return
    c['license'] = li['name']
    if not c.get('author'):
        a = re.sub(r'<[^>]+>', '', str((m.get('Artist') or {}).get('value') or '')).strip()
        if a and not re.fullmatch(r'(unknown|unknown author|anonymous)', a, re.I):
            c['author'] = a[:120]


def search_commons(q, limit=12):
    API_FAILED[0] = False
    if q.startswith('cat:'):
        # newest uploads first: a current photo of the person or place, and photos that no other story has used yet
        out = commons_batch({'generator': 'categorymembers', 'gcmtitle': 'Category:' + q[4:], 'gcmtype': 'file', 'gcmlimit': max(limit, 30),
                             'gcmsort': 'timestamp', 'gcmdir': 'desc'}, max(limit, 30))
    else:
        out = commons_batch({'generator': 'search', 'gsrsearch': q + ' filetype:bitmap', 'gsrnamespace': 6, 'gsrlimit': limit}, limit)
    if not out and (API_FAILED[0] or _cooling('https://commons.wikimedia.org/w/api.php')):
        out = search_commons_pages(q, min(limit, COMMONS_PAGES_MAX))
    return out


COMMONS_PAGES_MAX = 6


def search_commons_pages(q, limit=COMMONS_PAGES_MAX):
    """Commons without its API (owner, 14 Dec 2026: "nio war dambe haka tagin", no story may be left waiting): when
    api.php answers HTTP 429, the same search is made on Commons' ordinary search page and each file's description is
    read with action=raw. Same candidates, same licence, identity and reuse checks; only slower (one call per file),
    so it is used only while the API is cooling and for at most COMMONS_PAGES_MAX files per query."""
    if q.startswith('cat:'):
        url = 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote('Category:' + q[4:].replace(' ', '_'))
    else:
        url = 'https://commons.wikimedia.org/w/index.php?' + urllib.parse.urlencode({'search': q + ' filetype:bitmap', 'ns6': 1, 'fulltext': 1, 'limit': 20})
    html = None
    for i in range(3):
        html = fetch(url, tries=2, wait=5)
        # Commons' search page answers HTTP 200 with "Search is currently too busy" when CirrusSearch is overloaded (24
        # Dec 2026); that used to be read as "no file found". Wait and ask again, then fall back to the category page.
        if not html or not any(b in html for b in _BUSY):
            break
        html = None
        time.sleep(retry_wait('503', None, i, 10, cap=40))
    if html is None and not q.startswith('cat:') and q.strip():
        TRANSIENT.append(url)
        cat = q.strip().title() if q.strip().islower() else q.strip()
        html = fetch('https://commons.wikimedia.org/wiki/' + urllib.parse.quote('Category:' + cat.replace(' ', '_'), safe=':'), tries=2, wait=5)
    if not html:
        return []
    titles = []
    for t in re.findall(r'href="/wiki/(File:[^"#?]+)"', html):
        t = urllib.parse.unquote(t).replace('_', ' ')
        if t.lower().endswith(('.jpg', '.jpeg', '.png')) and t not in titles:
            titles.append(t)
    out = []
    for t in titles[:limit]:
        c = commons_candidate(t)
        if c:
            out.append(c)
    return out


def search_wikipedia(q, limit=1):
    """No-key fallback for a named person, club or stadium: the lead photo of the English Wikipedia article with that
    exact title (e.g. "Erling Haaland"). Only a file that lives on Wikimedia Commons with a free licence is returned
    (a Wikipedia "fair use" file is not on Commons and is skipped); the photo still has to pass the same identity and
    licence checks as every other candidate."""
    title = q.strip() if any(ch.isupper() for ch in q) else q.strip().title()   # subjects() lower-cases names
    d = fetch('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'formatversion': 2, 'prop': 'pageimages|description',
              'piprop': 'name', 'redirects': 1, 'titles': title[:200]}), tries=2, wait=5)
    try:
        pages = (json.loads(d) if d else {}).get('query', {}).get('pages', [])
    except ValueError:
        pages = []
    names = [pg['pageimage'] for pg in pages if pg.get('pageimage')]
    if not names:
        return []
    out = commons_batch({'titles': '|'.join('File:' + n.replace('_', ' ') for n in names[:limit])}, limit)
    # the article's short description ("Italian football manager") says WHICH person this is: a plain file title such as
    # "Maurizio Sarri.jpg" carries no sport word, so _sure() refused the right photo of a sports story (16 Dec 2026)
    desc = ' '.join(str(pg.get('description') or '') for pg in pages if pg.get('pageimage'))
    for c in out:
        c['description'] = (str(c.get('description') or '') + ' ' + desc).strip()
        c['wikiLead'] = title
    return out


# Wikidata (owner's request of 29 Dec 2026: more free photo sources, so stories stop waiting in "Sugaya sawir"). The
# person's own Wikidata item names their photo (property P18, chosen by Wikimedia editors as the picture of THAT person),
# and its description ("Somali politician", "French football referee") says which person of that name it is. Only an item
# that is a human (P31 = Q5), whose English label or alias is exactly the story's person, and that is the ONLY such human
# with a photo, is used: two people of the same name give nothing (a wrong photo is worse than a wait).
WD_HUMAN = 'Q5'


def _wd_json(params):
    d = fetch('https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(dict(params, format='json')), tries=3, wait=5)
    try:
        return json.loads(d) if d else {}
    except ValueError:
        return {}


def search_wikidata(q, limit=1):
    name = q.strip()
    if len(name.split()) < 2:
        return []   # one word ("Fartaag") is never proof of who a photo shows
    hits = _wd_json({'action': 'wbsearchentities', 'search': name[:200], 'language': 'en', 'type': 'item', 'limit': 7}).get('search') or []
    ids = [h['id'] for h in hits if h.get('id')]
    if not ids:
        return []
    ents = (_wd_json({'action': 'wbgetentities', 'ids': '|'.join(ids), 'props': 'labels|aliases|descriptions|claims', 'languages': 'en'}).get('entities') or {})
    want, found = fold(name), []
    for e in ents.values():
        claims = e.get('claims') or {}
        kinds = {((c.get('mainsnak') or {}).get('datavalue') or {}).get('value', {}).get('id') for c in claims.get('P31') or []}
        if WD_HUMAN not in kinds:
            continue
        en = [((e.get('labels') or {}).get('en') or {}).get('value')] + [a.get('value') for a in (e.get('aliases') or {}).get('en') or []]
        if want not in {fold(x) for x in en if x}:
            continue
        found.append(e)
    if len(found) != 1:
        return []   # nobody of that name, or two people of that name
    e = found[0]
    files = []
    for c in (e.get('claims') or {}).get('P18') or []:
        v = ((c.get('mainsnak') or {}).get('datavalue') or {}).get('value')
        if isinstance(v, str) and c.get('rank') != 'deprecated':
            files.append((c.get('rank') == 'preferred', v))
    files.sort(key=lambda x: not x[0])
    if not files:
        return []
    label = ((e.get('labels') or {}).get('en') or {}).get('value') or name
    desc = ((e.get('descriptions') or {}).get('en') or {}).get('value') or ''
    out = commons_batch({'titles': '|'.join('File:' + f.replace('_', ' ') for _, f in files[:2])}, 2)
    for c in out[:limit]:
        c['description'] = (str(c.get('description') or '') + ' ' + label + ', ' + desc).strip()
        c['wdPerson'] = want
        c['wikidata'] = e.get('id')
        c['wikiLead'] = label
    return out[:limit]


def openverse_candidate(x):
    lic = (x.get('license') or '').lower()
    name = {'cc0': 'CC0', 'pdm': 'Public domain'}.get(lic) or ('CC ' + lic.upper().replace('BY-SA', 'BY-SA') + (' ' + x['license_version'] if x.get('license_version') else ''))
    official = any(fold(x.get('creator')) == fold(o.get('name')) or fold(x.get('creator')) in [fold(a) for a in o.get('accounts', [])] for o in load_sources().get('official', []))
    return {'provider': 'openverse', 'sourceType': 'official' if official else 'openverse', 'official': official,
            'source': (x.get('source') or x.get('provider') or 'Openverse').replace('flickr', 'Flickr').replace('wikimedia', 'Wikimedia Commons'),
            'ref': 'openverse:' + x['id'], 'title': x.get('title'), 'description': '', 'tags': ' '.join(t.get('name', '') for t in x.get('tags') or []),
            'author': x.get('creator'), 'license': name, 'licenseUrl': x.get('license_url'), 'pageUrl': x.get('foreign_landing_url'),
            'directUrl': x.get('url'), 'width': x.get('width'), 'height': x.get('height'), 'date': None, 'thumb': x.get('thumbnail')}


_OV_TOKEN = {}


def openverse_headers():
    """Openverse throttles anonymous clients hard (22 Dec 2026: "register with our API", wait ~5 hours). With the free
    registered app (secrets OPENVERSE_CLIENT_ID / OPENVERSE_CLIENT_SECRET, made once at
    https://api.openverse.org/v1/#tag/auth) every call carries an access token and gets the registered limits."""
    cid, sec = (os.environ.get('OPENVERSE_CLIENT_ID') or '').strip(), (os.environ.get('OPENVERSE_CLIENT_SECRET') or '').strip()
    if not (cid and sec):
        # an access token made by hand (older secret OPENVERSE_TOKEN) still works until it expires
        tok = (os.environ.get('OPENVERSE_TOKEN') or '').strip()
        return {'Authorization': 'Bearer ' + tok} if tok else {}
    if _OV_TOKEN.get('until', 0) < time.time() + 60:
        r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, '-X', 'POST', 'https://api.openverse.org/v1/auth_tokens/token/',
                            '--data-urlencode', 'grant_type=client_credentials', '--data-urlencode', 'client_id=' + cid,
                            '--data-urlencode', 'client_secret=' + sec], capture_output=True)
        try:
            d = json.loads(r.stdout or b'{}')
            _OV_TOKEN.update(token=d['access_token'], until=time.time() + float(d.get('expires_in') or 3600))
        except (ValueError, KeyError):
            print('  openverse: token not issued, searching anonymously', file=sys.stderr)
            _OV_TOKEN.update(token=None, until=time.time() + 600)
    tok = _OV_TOKEN.get('token') or (os.environ.get('OPENVERSE_TOKEN') or '').strip()
    return {'Authorization': 'Bearer ' + tok} if tok else {}


def search_openverse(q, limit=20):
    d = fetch('https://api.openverse.org/v1/images/?' + urllib.parse.urlencode({'q': q, 'page_size': limit, 'license_type': 'commercial,modification', 'mature': 'false'}),
              tries=3, headers=openverse_headers())
    try:
        res = json.loads(d).get('results', []) if d else []
    except Exception:
        res = []
    return [openverse_candidate(x) for x in res if x.get('id') and x.get('url')]


def search_unsplash(q, limit=10):
    key = os.environ.get('UNSPLASH_ACCESS_KEY')
    if not key:
        return []
    d = fetch('https://api.unsplash.com/search/photos?' + urllib.parse.urlencode({'query': q, 'per_page': limit}), headers={'Authorization': 'Client-ID ' + key}, tries=2)
    res = json.loads(d).get('results', []) if d else []
    return [{'provider': 'unsplash', 'sourceType': 'stock', 'source': 'Unsplash', 'ref': 'unsplash:' + x['id'], 'title': x.get('alt_description') or '',
             'description': x.get('description') or '', 'tags': ' '.join(t.get('title', '') for t in x.get('tags') or []),
             'author': (x.get('user') or {}).get('name'), 'license': 'Unsplash License', 'pageUrl': (x.get('links') or {}).get('html'),
             'directUrl': (x.get('urls') or {}).get('regular'), 'width': x.get('width'), 'height': x.get('height'), 'date': x.get('created_at'),
             'download': (x.get('links') or {}).get('download_location')} for x in res]


def search_pexels(q, limit=10):
    key = os.environ.get('PEXELS_API_KEY')
    if not key:
        return []
    d = fetch('https://api.pexels.com/v1/search?' + urllib.parse.urlencode({'query': q, 'per_page': limit}), headers={'Authorization': key}, tries=2)
    res = json.loads(d).get('photos', []) if d else []
    return [{'provider': 'pexels', 'sourceType': 'stock', 'source': 'Pexels', 'ref': 'pexels:' + str(x['id']), 'title': x.get('alt') or '',
             'author': x.get('photographer'), 'license': 'Pexels License', 'pageUrl': x.get('url'), 'directUrl': (x.get('src') or {}).get('large2x'),
             'width': x.get('width'), 'height': x.get('height'), 'date': None} for x in res]


_PIXABAY_CACHE = os.path.join(tempfile.gettempdir(), 'wtv-pixabay-cache.json')


def search_pixabay(q, limit=10):
    key = os.environ.get('PIXABAY_API_KEY')
    if not key:
        return []
    # Pixabay's API terms: cache each search for 24 hours, and download the photo to our own server (attach() does)
    cache = _json(_PIXABAY_CACHE, {})
    ck = f'{q[:100]}|{limit}'
    hit = cache.get(ck)
    if hit and time.time() - hit.get('at', 0) < 86400:
        d = hit.get('body')
    else:
        d = fetch('https://pixabay.com/api/?' + urllib.parse.urlencode({'key': key, 'q': q[:100], 'per_page': max(3, limit), 'image_type': 'photo', 'safesearch': 'true'}), tries=2)
        if d:
            cache = {k: v for k, v in cache.items() if time.time() - v.get('at', 0) < 86400}
            cache[ck] = {'at': time.time(), 'body': d}
            try:
                with open(_PIXABAY_CACHE, 'w', encoding='utf-8') as f:
                    json.dump(cache, f)
            except OSError:
                pass
    res = json.loads(d).get('hits', []) if d else []
    return [{'provider': 'pixabay', 'sourceType': 'stock', 'source': 'Pixabay', 'ref': 'pixabay:' + str(x['id']), 'title': x.get('tags') or '',
             'tags': x.get('tags'), 'author': x.get('user'), 'license': 'Pixabay Content License', 'pageUrl': x.get('pageURL'),
             'directUrl': x.get('largeImageURL'), 'width': x.get('imageWidth'), 'height': x.get('imageHeight'), 'date': None} for x in res]


# ------------------------------------------------------------------------------------------------ Flickr (owner, 30 Dec 2026)
# "hada kuwee dooranaa sawir kasta aan kaheleeno": a second big source of free news photos besides Wikimedia and Openverse,
# on its own host and limits (api.flickr.com, 3,600 calls an hour per key). Only with the secret FLICKR_API_KEY; without it
# this source is skipped and the others work as before. Rules from the Flickr API terms (flickr.com/services/api/tos):
#  - Wartabiye TV carries adverts, so it uses a COMMERCIAL key, and only photos whose licence allows commercial use;
#  - every photo keeps its owner's licence and credit (photographer / Flickr, licence and a link to the photo page);
#  - the site shows "This product uses the Flickr API but is not endorsed or certified by SmugMug, Inc." (terms page).
# Licence ids of flickr.photos.licenses.getInfo that allow commercial use AND changes (cropping). NC and ND are never asked.
FLICKR_LICENSES = {'4': ('CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'),
                   '5': ('CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/'),
                   '7': ('No known copyright restrictions', 'https://www.flickr.com/commons/usage/'),
                   '8': ('U.S. Government Work', 'https://www.usa.gov/government-copyright'),
                   '9': ('CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'),
                   '10': ('Public Domain Mark 1.0', 'https://creativecommons.org/publicdomain/mark/1.0/'),
                   '11': ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
                   '12': ('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/')}
# official accounts searched FIRST for Somalia / Horn of Africa stories (their own photos of the people and events):
# AU mission in Somalia (AMISOM, ATMIS, AUSSOM), US AFRICOM, US State Department, the White House
FLICKR_OFFICIAL = {'61765479@N08': 'AMISOM / ATMIS / AUSSOM Public Information', '44606090@N06': 'United States Africa Command',
                   '9364837@N06': 'U.S. Department of State', '202101414@N05': 'The White House'}
SOMALIA_WORDS = ('somalia', 'somali', 'mogadishu', 'muqdisho', 'soomaali', 'puntland', 'jubaland', 'kismayo', 'baidoa', 'galmudug',
                 'hirshabelle', 'somaliland', 'hargeisa', 'beledweyne', 'garowe', 'al-shabaab', 'shabaab', 'amisom', 'atmis', 'aussom')


def flickr_candidate(x):
    lic = FLICKR_LICENSES.get(str(x.get('license')))
    if not lic:
        return None
    # the largest copy the account shares: k (2048), h (1600), l (1024), c (800); the original only if nothing else
    size = next((z for z in ('k', 'h', 'l', 'c', 'o') if x.get('url_' + z)), None)
    if not size:
        return None
    owner = str(x.get('owner') or '')
    official = owner in FLICKR_OFFICIAL or any(fold(x.get('ownername')) == fold(a) for o in load_sources().get('official', [])
                                               for a in [o.get('name')] + list(o.get('accounts', [])))
    taken = str(x.get('datetaken') or '')[:10]
    if not re.match(r'(19|20)\d\d-\d\d-\d\d$', taken) or str(x.get('datetakenunknown') or '0') == '1':
        up = str(x.get('dateupload') or '')
        taken = datetime.fromtimestamp(int(up), timezone.utc).strftime('%Y-%m-%d') if up.isdigit() else None
    desc = x.get('description')
    desc = desc.get('_content') if isinstance(desc, dict) else desc
    return {'provider': 'flickr', 'sourceType': 'official' if official else 'openverse', 'official': official, 'source': 'Flickr',
            'ref': 'flickr:' + str(x['id']), 'title': x.get('title') or '', 'description': re.sub(r'<[^>]+>', ' ', str(desc or ''))[:600],
            'tags': x.get('tags') or '', 'author': x.get('ownername') or FLICKR_OFFICIAL.get(owner) or owner, 'owner': x.get('ownername') or None,
            'license': lic[0], 'licenseUrl': lic[1], 'pageUrl': f"https://www.flickr.com/photos/{x.get('pathalias') or owner}/{x['id']}",
            'directUrl': x['url_' + size], 'width': int(x.get('width_' + size) or 0) or None, 'height': int(x.get('height_' + size) or 0) or None,
            'date': taken, 'thumb': x.get('url_q') or x.get('url_c')}


def search_flickr(q, limit=20, somalia=None):
    key = (os.environ.get('FLICKR_API_KEY') or '').strip()
    if not key or str(q).startswith('cat:'):
        return []
    if somalia is None:
        somalia = any(w in fold(q) for w in SOMALIA_WORDS)
    base = {'method': 'flickr.photos.search', 'api_key': key, 'text': q, 'license': ','.join(FLICKR_LICENSES), 'sort': 'relevance',
            'content_types': '0', 'media': 'photos', 'safe_search': '1', 'per_page': str(min(limit, 30)), 'format': 'json',
            'nojsoncallback': '1', 'extras': 'description,license,date_taken,date_upload,owner_name,path_alias,tags,url_q,url_c,url_l,url_h,url_k,url_o'}
    out, seen = [], set()
    for user in (list(FLICKR_OFFICIAL) if somalia else []) + [None]:
        args = dict(base, **({'user_id': user, 'per_page': '10'} if user else {}))
        d = fetch('https://api.flickr.com/services/rest/?' + urllib.parse.urlencode(args), tries=2, wait=3)
        try:
            d = json.loads(d) if d else {}
        except ValueError:
            d = {}
        if d.get('stat') == 'fail':
            print(f"  flickr: {d.get('message')} (code {d.get('code')})", file=sys.stderr)
            break   # a wrong or blocked key: the other sources keep working
        for x in (d.get('photos') or {}).get('photo') or []:
            c = flickr_candidate(x) if x.get('id') not in seen else None
            if c:
                seen.add(x['id'])
                out.append(c)
    return out


# ------------------------------------------------------------------------------------------------ DVIDS (owner, 31 Dec 2026)
# US military public affairs photos (incl. US Africa Command: Somalia, AUSSOM, Horn of Africa), US Government work = public
# domain. Free key (secret DVIDS_API_KEY, account at dvidshub.net); without it this source is skipped. DVIDS asks to credit
# the photographer and unit, and that no endorsement is implied: the credit under the photo names both.
def search_dvids(q, limit=5):
    key = (os.environ.get('DVIDS_API_KEY') or '').strip()
    if not key or str(q).startswith('cat:'):
        return []
    d = fetch('https://api.dvidshub.net/search?' + urllib.parse.urlencode({'api_key': key, 'q': q, 'type[]': 'image', 'max_results': '12', 'sortdir': 'desc'}),
              tries=2, wait=3)
    try:
        rows = (json.loads(d).get('results') or [])[:limit] if d else []
    except ValueError:
        rows = []
    out = []
    for r in rows:
        if not r.get('id'):
            continue
        a = fetch('https://api.dvidshub.net/asset?' + urllib.parse.urlencode({'api_key': key, 'id': r['id']}), tries=2, wait=3)
        try:
            a = (json.loads(a).get('results') or {}) if a else {}
        except ValueError:
            a = {}
        # the API gives thumbnail and credit sometimes as text, sometimes as an object / a list (checked 31 Dec 2026)
        th = r.get('thumbnail') or a.get('thumbnail')
        th = th.get('url') if isinstance(th, dict) else th
        img = a.get('image')
        page = r.get('url') or a.get('url')
        if not img or not page:
            continue
        cr = a.get('credit') or r.get('credit')
        if isinstance(cr, list):
            cr = cr[0] if cr else None
        author = cr.get('name') if isinstance(cr, dict) else cr
        # a photo DVIDS marks as someone else's (copyright, courtesy) is not a US Government work
        if re.search(r'copyright|©|courtesy', ' '.join(str(x) for x in (r.get('credit'), author, a.get('description'))), re.I):
            continue
        dim = a.get('dimensions') if isinstance(a.get('dimensions'), dict) else {'width': r.get('width'), 'height': r.get('height')}
        unit = r.get('unit_name') or a.get('unit_name')
        out.append({'provider': 'dvids', 'sourceType': 'official', 'official': True, 'source': 'DVIDS' + (f' ({unit})' if unit else ''),
                    'ref': f"dvids:{r['id']}", 'title': r.get('title') or '', 'description': re.sub(r'\s+', ' ', str(a.get('description') or r.get('short_description') or ''))[:600],
                    'tags': str(a.get('keywords') or ''), 'author': author or unit, 'owner': unit,
                    'license': 'Public domain (United States Government work)', 'licenseUrl': 'https://www.dvidshub.net/about/copyright',
                    'pageUrl': page, 'directUrl': img, 'width': int(dim.get('width') or 0) or None, 'height': int(dim.get('height') or 0) or None,
                    'date': str(a.get('date') or r.get('date_published') or '')[:10] or None, 'thumb': th})
    return out


PROVIDERS = {'wikipedia': search_wikipedia, 'wikidata': search_wikidata, 'commons': search_commons, 'openverse': search_openverse, 'flickr': search_flickr, 'dvids': search_dvids, 'unsplash': search_unsplash, 'pexels': search_pexels, 'pixabay': search_pixabay}
KEYS = {'unsplash': 'UNSPLASH_ACCESS_KEY', 'pexels': 'PEXELS_API_KEY', 'pixabay': 'PIXABAY_API_KEY'}


def providers_status():
    st = {p: ('ready' if p not in KEYS or os.environ.get(KEYS[p]) else 'needs ' + KEYS[p]) for p in PROVIDERS}
    # 30 Dec 2026: Openverse works without a key but throttles anonymous clients (HTTP 429); say which one is in use
    registered = (os.environ.get('OPENVERSE_CLIENT_ID') and os.environ.get('OPENVERSE_CLIENT_SECRET')) or os.environ.get('OPENVERSE_TOKEN')
    st['openverse'] = 'ready (registered)' if registered else 'ready (anonymous: add OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET)'
    st['dvids'] = 'ready' if (os.environ.get('DVIDS_API_KEY') or '').strip() else 'skipped (add the secret DVIDS_API_KEY)'
    st['flickr'] = 'ready' if (os.environ.get('FLICKR_API_KEY') or '').strip() else 'skipped (add the secret FLICKR_API_KEY)'
    # Unsplash's API terms ask that its photos be shown from Unsplash's own servers (hotlinking); the site keeps its own copy
    # of every photo, so Unsplash is not searched automatically (30 Dec 2026)
    st['unsplash'] = 'off (Unsplash requires hotlinking; the site keeps its own copy of each photo)'
    return st


def queries_for(S, extra=()):
    q = list(extra)
    for i, p in enumerate(S['people'][:2]):
        q.append(p)
        # the headline person's own Commons category, newest uploads first (owner, 28 Dec 2026: "wixii war oo sugaaya sawir
        # uraadi"; 619 drafts waited, e.g. Alejandro Balde, Kenan Yildiz, Diego Simeone, while Commons' full-text search
        # answered "too busy" or gave only photos already used by other stories; the category lists every photo of them)
        if i == 0:
            nm = (S.get('names') or {}).get(p) or ' '.join(w.capitalize() for w in p.split())
            q.append('cat:' + nm)
        if S['places']:
            q.append(p + ' ' + S['places'][0])
    for o in S['orgs'][:2]:
        q.append(o + (' ' + S['places'][0] if S['places'] else ''))
    if not q and S['places']:
        q.append(S['places'][0] + ' ' + ' '.join(S['keywords'][:2]))
    return [x.strip() for i, x in enumerate(q) if x.strip() and x.strip() not in q[:i]][:5]


def gather(S, queries, providers=None):
    settings = load_settings()
    providers = list(providers or settings['providers'])
    # the Wikipedia lead photo (no key) goes before Commons search whenever Commons is asked (13 Dec 2026)
    if 'commons' in providers and 'wikipedia' not in providers:
        providers.insert(providers.index('commons'), 'wikipedia')
    # the person's Wikidata photo right after Wikipedia's (29 Dec 2026): another host with its own limits
    if 'wikipedia' in providers and 'wikidata' not in providers:
        providers.insert(providers.index('wikipedia') + 1, 'wikidata')
    exact = {x.strip().lower() for x in list(S.get('people') or []) + list(S.get('orgs') or [])}
    # a Somalia story asks the official Flickr accounts (AU mission, AFRICOM, State Department) first
    somalia = any(w in fold(' '.join(str(x) for x in list(S.get('places') or []) + list(S.get('orgs') or []))) for w in SOMALIA_WORDS)
    seen, out = set(), []
    for q in queries:
        for p in providers:
            if p not in PROVIDERS:
                continue
            if p == 'wikipedia' and q.strip().lower() not in exact:
                continue  # only an exact person / club / organisation name is a Wikipedia article title
            if p == 'wikidata' and q.strip().lower() not in {x.strip().lower() for x in S.get('people') or []}:
                continue  # Wikidata is asked only for the story's own people
            if p in KEYS and S['people'] and not settings.get('stockForPeople'):
                continue  # stock photos never show the real people of a news story
            try:
                res = search_flickr(q, somalia=somalia) if p == 'flickr' else PROVIDERS[p](q)
            except Exception as e:
                print(f'  {p}: search failed ({e})', file=sys.stderr)
                res = []
            for c in res:
                k = norm_url(c.get('pageUrl')) or c.get('ref')
                if k not in seen:
                    seen.add(k)
                    c['query'] = q
                    out.append(c)
    return out


def _date_ord(d):
    m = re.match(r'((19|20)\d\d)-(\d\d)-(\d\d)', str(d or ''))
    if not m:
        return None
    try:
        return datetime(int(m.group(1)), int(m.group(3)), int(m.group(4))).toordinal()
    except ValueError:
        return None


def _age_days(d, ref):
    a = _date_ord(d)
    if a is None:
        return None
    b = _date_ord(ref) or datetime.now(EAT).toordinal()
    return max(0, b - a)


def rank(n, cands, continuing=(), kind='illustrative', reg=None, **hints):
    S = subjects(n, **hints)
    reg = reg if reg is not None else build_registry(save=False)
    settings = load_settings()
    ranked = []
    for c in cands:
        total, parts, why = score(S, c, n.get('id'), reg, continuing, kind, settings['minWidth'])
        if total is not None and total < settings['minScore']:
            why = ['score %.2f below %.2f' % (total, settings['minScore'])]
            total = None
        ranked.append(dict(c, score=total, parts=parts, rejected=why))
    ranked.sort(key=lambda x: (x['score'] is None, -(x['score'] or 0)))
    # the newest of the right photos (owner, 31 Dec 2026): among accepted photos whose scores are within 0.05 of the best
    # (all of them correct: right person / place, free licence), the most recent one goes first
    ok = [x for x in ranked if x['score'] is not None]
    if len(ok) > 1:
        top = [x for x in ok if x['score'] >= ok[0]['score'] - 0.05]
        top.sort(key=lambda x: (-(_date_ord(x.get('date')) or 0), -(x['score'] or 0)))
        ranked = top + [x for x in ranked if not any(x is t for t in top)]
    return S, ranked


# ------------------------------------------------------------------------------------------------ saving an image
def load(nid):
    p = os.path.join(NEWS, nid + '.json')
    return p, json.load(open(p, encoding='utf-8'))


def save(p, n):
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(n, f, ensure_ascii=False, indent=2)
        f.write('\n')


def _history(n, action, extra=None):
    old = n.get('imageRights') or {}
    h = list(old.get('history') or [])
    if n.get('image'):
        h.append({'at': now_iso(), 'action': action, 'image': n.get('image'), 'pageUrl': (old.get('pageUrl') or n.get('imageSourceUrl')),
                  'status': (record(n) or {}).get('status'), **(extra or {})})
    return h[-20:]


def _put(n, fields, rights):
    """Write the image fields right after publishedAt (keeps the files easy to read) and drop the waiting flags."""
    out = {}
    for k, v in n.items():
        if k in fields or k in ('imageNote', 'imagePending', 'imageRights'):
            continue
        out[k] = v
        if k == 'publishedAt':
            out.update(fields)
            out['imageRights'] = rights
    if 'imageRights' not in out:
        out.update(fields)
        out['imageRights'] = rights
    return {k: v for k, v in out.items() if k not in fields or k == 'image' or v not in (None, '')}


def _remove_old(n, keep):
    """Delete the article's previous photo file (and its card thumbnail) when no other article uses it."""
    old = str(n.get('image') or '').lstrip('/')
    if not old or old == keep or not old.startswith('img/news/'):
        return
    for a in articles():
        if a.get('id') != n.get('id') and str(a.get('image') or '').lstrip('/') == old:
            return
    for f in (old, os.path.join('img/news/w480', os.path.splitext(os.path.basename(old))[0] + '.webp')):
        try:
            os.remove(os.path.join(root, f))
        except FileNotFoundError:
            pass


def download(url, nid, mirror=None):
    tmp = os.path.join(root, 'img', 'news', f'.{nid}.part')
    # mirror: the same file through Openverse's image proxy (full size), for hosts this environment cannot reach
    # (live.staticflickr.com is blocked here, so Flickr photos found through Openverse could never be saved)
    urls = [url]
    m = re.match(r'https://upload\.wikimedia\.org/wikipedia/commons/([0-9a-f])/([0-9a-f]{2})/([^/?]+)$', url or '')
    if m:   # a Commons original is often 5-20 MB: ask for the 1280 px copy on the same host first (thumb.wikimedia.org,
            # where Special:FilePath now redirects, is blocked in the news task's environment)
        urls.insert(0, f'https://upload.wikimedia.org/wikipedia/commons/thumb/{m.group(1)}/{m.group(2)}/{m.group(3)}/1280px-{m.group(3)}')
    if mirror:
        urls.append(mirror)
    # Wikimedia answers HTTP 429 to quick repeats: give it time (8, 16, 24 s); other hosts get two quick tries
    if not any(fetch(u, tmp, tries=4 if 'wikimedia.org' in u else 2, wait=8 if 'wikimedia.org' in u else 3) for u in urls):
        raise ValueError('download failed')
    try:
        from PIL import Image
        im = Image.open(tmp)
        im.verify()
        im = Image.open(tmp)
        fmt, w, h = im.format, im.width, im.height
    except Exception:
        os.remove(tmp)
        raise ValueError('not a photo the site can show')
    if fmt not in ('JPEG', 'PNG', 'WEBP'):
        os.remove(tmp)
        raise ValueError(f'unsupported format {fmt}')
    return tmp, fmt, w, h

# ------------------------------------------------------------------------------------------------ Wartabiye TV logo on photos
# Owner's request of 14 Dec 2026 ("sawirada adiga edit ... adoo logada saarato wartabiye tv"): every photo the site takes
# from a free source gets the Wartabiye TV logo in its lower corner. Only on photos whose licence ALLOWS changes (public
# domain, CC0, CC BY, CC BY-SA, own photos); an ND licence is never touched (and is never attached anyway). The credit
# and licence stay under the photo as before, and the caption says the logo was added (CC BY / BY-SA: "indicate if changes
# were made"). The logo is ours; it never hides the photographer's credit, which is always shown in the caption.
LOGO = os.path.join(root, 'img', 'logo.png')
STAMP_LOGO = False   # 28 Dec 2026: off, the logo is shown over the photo instead (see attach())
BRAND_FONT = os.path.join(root, 'mobile', 'assets', 'fonts', 'ArchivoCond-800.ttf')


def may_brand(lic):
    """True when the licence lets us change the picture (adding the logo is a change)."""
    return bool(lic) and lic.get('modify') is not False and lic.get('code') not in ('ND', 'NC', 'PERMISSION')


def brand(path, fmt=None):
    """Stamp the Wartabiye TV logo badge (logo + name on a dark rounded tag) into the lower right corner of the photo,
    in place. Returns the picture format written. The badge is about 22 % of the photo's width (never under 150 px)."""
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    im = Image.open(path)
    fmt = fmt or im.format
    im = im.convert('RGBA')
    W, H = im.size
    bw = max(150, min(int(W * 0.22), 520))
    lh = int(bw * 0.30)                           # logo height
    logo = Image.open(LOGO).convert('RGBA').resize((lh, lh), Image.LANCZOS)
    fs = int(lh * 0.42)
    font = ImageFont.truetype(BRAND_FONT, fs)
    text = 'WARTABIYE TV'
    tmp = ImageDraw.Draw(im)
    tw = int(tmp.textlength(text, font=font))
    pad = max(4, lh // 8)
    tag_w, tag_h = lh + pad * 3 + tw + pad, lh + pad * 2
    m = max(8, int(min(W, H) * 0.03))
    x0, y0 = W - tag_w - m, H - tag_h - m
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((x0 + 2, y0 + 3, x0 + tag_w + 2, y0 + tag_h + 3), radius=tag_h // 2, fill=(0, 0, 0, 90))
    sh = sh.filter(ImageFilter.GaussianBlur(max(2, pad // 2)))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle((x0, y0, x0 + tag_w, y0 + tag_h), radius=tag_h // 2, fill=(10, 32, 66, 200))
    layer.alpha_composite(logo, (x0 + pad, y0 + pad))
    tb = d.textbbox((0, 0), text, font=font)
    d.text((x0 + pad * 2 + lh, y0 + (tag_h - (tb[3] - tb[1])) // 2 - tb[1]), text, font=font, fill=(255, 255, 255, 245))
    im = Image.alpha_composite(Image.alpha_composite(im, sh), layer)
    if fmt == 'PNG':
        im.save(path, 'PNG', optimize=True)
    elif fmt == 'WEBP':
        im.save(path, 'WEBP', quality=88)
    else:
        im.convert('RGB').save(path, 'JPEG', quality=88, optimize=True, progressive=True)
        fmt = 'JPEG'
    return fmt


# ------------------------------------------------------------------------------------------- small logo IN the photo
# Owner's choice of 28 Dec 2026 ("logadaan saar warkasta ayadoo yar geeska midig", then "Logada sawirka gudihiisa"):
# the small Wartabiye TV logo (img/logo-stamp.webp, from the owner's own logo file) goes INTO the photo file, top right,
# so it also shows when a story is shared (Facebook, WhatsApp, X: og:image). `stamp-new` (run by publish.yml before the
# card copies are made) stamps every photo of a recent published story that does not have it yet: the newsroom's
# photos (licence allows changes), the owner's own uploads and every later replacement. Photos already stamped are
# listed in data/logo-in-photo.json; the site and the app put the same logo OVER every other photo (site.css .ph.wm),
# so every news photo shows it and none shows it twice. The caption says "Wartabiye TV logo added".
STAMP = os.path.join(root, 'img', 'logo-stamp.webp')
STAMPED_LIST = os.path.join(root, 'data', 'logo-in-photo.json')
STAMP_DAYS = 30
OWN_KINDS = ('category', 'story-card', 'ai-illustration')


def stamped_list():
    try:
        return json.load(open(STAMPED_LIST, encoding='utf-8'))
    except (OSError, ValueError):
        return {'images': []}


def _stamp_box(W, H, focus=None):
    """Where the logo goes: the top right corner of the part of the photo that cards AND share previews show (cards cut
    the photo to 16:10 or 16:9, Facebook and X to about 1.91:1, around the centre or the article's imageFocus), so
    the logo is seen everywhere; about 12 % of that width."""
    cw, ch = min(W, H * 16 / 10), min(H, W / 1.91)
    fy = {'top': .15, 'bottom': .85}.get(focus, .5)
    fx = {'left': .2, 'right': .8}.get(focus, .5)
    x1, y0 = (W - cw) * fx + cw, (H - ch) * fy
    lw = int(max(44, min(cw * 0.12, 220)))
    lh = round(lw * 197 / 240)
    m = max(6, int(cw * 0.022))
    return int(x1 - m - lw), int(y0 + m), lw, lh


def has_stamp(path, focus=None):
    """True when the photo already carries the small logo at its place (a second run never stamps twice)."""
    from PIL import Image, ImageChops, ImageStat
    im = Image.open(path).convert('RGB')
    x, y, lw, lh = _stamp_box(*im.size, focus)
    ref = Image.open(STAMP).convert('RGBA').resize((lw, lh), Image.LANCZOS)
    a = ref.getchannel('A').point(lambda v: 255 if v > 200 else 0)
    d = ImageChops.difference(im.crop((x, y, x + lw, y + lh)), ref.convert('RGB'))
    return sum(ImageStat.Stat(d, mask=a).mean) / 3 < 18


def stamp(path, focus=None):
    """Put the small logo into the photo file, in place (same name, same format, same size)."""
    from PIL import Image, ImageDraw, ImageFilter
    im = Image.open(path)
    fmt = im.format
    icc = im.info.get('icc_profile')
    im = im.convert('RGBA')
    W, H = im.size
    x, y, lw, lh = _stamp_box(W, H, focus)
    logo = Image.open(STAMP).convert('RGBA').resize((lw, lh), Image.LANCZOS)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    r = max(3, lw // 16)
    ImageDraw.Draw(sh).rounded_rectangle((x, y + 2, x + lw, y + lh + 2), radius=r, fill=(0, 0, 0, 70))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(max(2, lw // 40))))
    im.alpha_composite(logo, (x, y))
    kw = {'icc_profile': icc} if icc else {}
    if fmt == 'PNG':
        im.save(path, 'PNG', **kw)
    elif fmt == 'WEBP':
        im.save(path, 'WEBP', quality=90, **kw)
    else:
        im.convert('RGB').save(path, 'JPEG', quality=90, optimize=True, progressive=True, **kw)


def stamp_ok(n):
    """May this story's photo get the logo in its file? Our own graphics no; a photo whose licence forbids changes
    (ND, NC, unknown) no: those get the logo over the photo only. The owner's own uploads yes."""
    img = str(n.get('image') or '').lstrip('/')
    if not img.startswith('img/news/') or n.get('imageKind') in OWN_KINDS or n.get('imageAnimated'):
        return False
    R = n.get('imageRights') or {}
    if R.get('modified') and R.get('logo') != 'overlay':   # still has the older stamped badge: never a second logo
        return False
    if os.path.splitext(img)[1].lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        return False
    r = record(n) or {}
    if n.get('by') == 'admin' and not (n.get('imageRights') or {}).get('license'):
        return True
    return may_brand(licence_info(r.get('license') or n.get('imageLicense'), r.get('licenseUrl')))


def stamp_new(days=STAMP_DAYS, limit=None):
    """Stamp the small logo into every photo of a published story of the last `days` days that does not have it yet."""
    lst = stamped_list()
    done = set(lst.get('images') or [])
    cut = datetime.now(timezone.utc) - timedelta(days=days)

    def recent(a):
        try:
            t = datetime.fromisoformat(str(a.get('publishedAt')).replace('Z', '+00:00'))
            return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)) >= cut
        except ValueError:
            return False
    made = 0
    for n in sorted(articles(include_trash=False), key=lambda a: str(a.get('publishedAt') or ''), reverse=True):
        if limit and made >= limit:
            break
        img = str(n.get('image') or '').lstrip('/')
        if not img or img in done or n.get('published') is False or not recent(n) or not stamp_ok(n):
            continue
        p = os.path.join(root, img)
        if not os.path.isfile(p):
            continue
        try:
            if not has_stamp(p, n.get('imageFocus')):
                stamp(p, n.get('imageFocus'))
        except Exception as e:  # noqa: BLE001  a broken file is reported by the checks, never blocks the publication
            print(f"{n.get('id')}: logo not added: {e}")
            continue
        b = os.path.splitext(os.path.basename(img))[0]
        for d in ('w480', 'w720', 'w960'):   # the card copies are made again from the stamped photo
            t = os.path.join(root, 'img', 'news', d, b + '.webp')
            if os.path.exists(t):
                os.remove(t)
        done.add(img)
        made += 1
    keep = {str(a.get('image') or '').lstrip('/') for a in articles(include_trash=False)}
    lst['images'] = sorted(i for i in done if i in keep)
    lst['_note'] = ('Photos whose file carries a Wartabiye TV logo (the small one, tools/image_system.py stamp-new, or a '
                    'few with the older badge). The site and the app put no second logo over these. tools/build_news.py reads it.')
    with open(STAMPED_LIST, 'w', encoding='utf-8') as f:
        json.dump(lst, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'small logo added to {made} photo(s); {len(lst["images"])} photos carry the logo')
    return made


def attach(nid, cand, alt, alts=None, kind='illustrative', continuing=(), by='image_system'):
    """Download the chosen candidate, check it once more (licence, size, earlier use of the same picture) and save it
    as the article's photo under a NEW file name, with the full image record."""
    p, n = load(nid)
    settings = load_settings()
    lic = licence_info(cand.get('license'), cand.get('licenseUrl'))
    rights = {'source': cand.get('source'), 'sourceType': cand.get('sourceType'), 'provider': cand.get('provider'),
              'directUrl': cand.get('directUrl'), 'pageUrl': cand.get('pageUrl'), 'photographer': cand.get('author'),
              'owner': cand.get('owner'), 'license': lic['name'] if lic else cand.get('license'),
              'licenseUrl': cand.get('licenseUrl') or (lic or {}).get('url') or None, 'retrievedAt': now_iso(),
              'imageDate': (cand.get('date') or '')[:20] or None, 'searchQuery': cand.get('query'), 'matchScore': cand.get('score'),
              'matchParts': cand.get('parts'), 'selectedBy': by}
    # a picture that was rejected or removed from THIS story is never put back (29 Nov 2026: the owner removed a wrong
    # photo at 15:58 and image-rescue attached the same picture again)
    old = {str(e.get(k) or '') for e in ((n.get('imageRights') or {}).get('history') or [])
           if e.get('action') in ('rejected', 'removed') for k in ('pageUrl',)} - {''}
    if old & {str(cand.get('pageUrl') or ''), str(cand.get('directUrl') or '')}:
        raise ValueError('not attached: this picture was rejected for this story before (wrong person or subject)')
    st = status_of(rights, lic)
    if st not in ('VERIFIED', 'ATTRIBUTION_REQUIRED'):
        raise ValueError(f'not attached: status would be {st} (usage rights not confirmed)')
    ov = str(cand.get('ref') or '')
    tmp, fmt, w, h = download(cand['directUrl'], nid, f'https://api.openverse.org/v1/images/{ov[10:]}/thumb/?full_size=true&compressed=false' if ov.startswith('openverse:') else None)
    try:
        if w < settings['minWidth']:
            raise ValueError(f'too small ({w} px wide)')
        conf = [c for c in reuse_conflicts(nid, tmp, (cand.get('pageUrl'), cand.get('directUrl')), continuing, gap=True) if c['article'] != nid]
        if conf:
            raise ValueError(f"this picture is already used by {conf[0]['article']} ({conf[0]['why']}); every story needs its own photo "
                             '(use --continuing <id> only for the same continuing story)')
        osh, odh = sha256(tmp), dhash(tmp)
        # (28 Dec 2026, owner) the photo file is no longer changed: the small Wartabiye TV logo is now shown in the top right
        # corner of every news photo by the site and the app (site.css .ph.wm), so the large badge is not stamped in.
        branded = STAMP_LOGO and may_brand(lic)
        if branded:
            fmt = brand(tmp, fmt)
        sh = sha256(tmp)
        ext = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}[fmt]
        rel = f'img/news/{nid}-{sh[:8]}.{ext}'
        rights.update({'sha256': sh, 'dhash': dhash(tmp), 'width': w, 'height': h, 'history': _history(n, 'replaced'),
                       'continuing': list(continuing) or None})
        if branded:   # the file as the source serves it, so the same photo found again is still known as "already used"
            rights.update({'modified': 'Wartabiye TV logo added', 'originalSha256': osh, 'originalDhash': odh})
        _remove_old(n, rel)
        os.replace(tmp, os.path.join(root, rel))
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    rights['status'] = st
    rights['attribution'] = attribution_text(rights)
    rights['approval'] = 'approved'
    credit = f"{rights['photographer']} / {rights['source']}" if rights.get('photographer') else rights.get('source')
    fields = {'image': rel, 'imageAlt': alt, 'imageCredit': credit, 'imageLicense': rights['license'],
              'imageSourceUrl': rights['pageUrl'], 'imageKind': 'actual' if kind == 'actual' else 'illustrative'}
    out = _put(n, fields, {k: v for k, v in rights.items() if v not in (None, '', [])})
    for lang, t in (alts or {}).items():
        if t and isinstance(out.get(lang), dict):
            out[lang]['imageAlt'] = t
    if _may_autopublish(n):
        out['published'] = True
        _went_live(out, n)
    save(p, out)
    print(f"{nid}: {rel} ({rights['license']}, {credit}) status {st}")
    return out


AUTO_PUBLISH_HOURS = 24


def _went_live(out, before):
    """A fresh draft that goes live only once its photo is found is dated when it goes live, so it is not hidden under
    the stories published while it waited (owner, 21 Dec 2026: stories rescued after 2 hours were listed below the newer
    ones and looked missing). The time the news run wrote it is kept in writtenAt. Older backlog drafts keep their date."""
    if before.get('published') is not False or not _may_autopublish(dict(before, heldBy=None, imagePending=True, published=False)):
        return out
    out.setdefault('writtenAt', before.get('publishedAt'))
    out['publishedAt'] = datetime.now(EAT).isoformat(timespec='seconds')
    return out


def _may_autopublish(n, now=None):
    """Only a story the news task has just written (waiting for its photo, under a day old) is published by the image
    step. Older drafts (e.g. the ones already waiting in "Sugaya sawir") and anything held by a check stay drafts: the
    owner publishes them in /admin/."""
    if not (n.get('imagePending') and n.get('published') is False) or n.get('heldBy'):
        return False
    try:
        t = datetime.fromisoformat(str(n.get('publishedAt')).replace('Z', '+00:00'))
        if t.tzinfo is None:
            t = t.replace(tzinfo=EAT)
    except ValueError:
        return False
    return (now or datetime.now(EAT)) - t <= timedelta(hours=AUTO_PUBLISH_HOURS)


IMAGE_FIELDS = ('image', 'imageAlt', 'imageCredit', 'imageLicense', 'imageSourceUrl', 'imageKind', 'thumb')
HOLD_NOTE = 'Sawir sax ah oo sharci ah oo warkan khuseeya lama helin. Fadlan gacanta ku geli sawir, kadibna daabac.'


def _hold(n, reason, held_by=None):
    """No image, no publication: drop a category graphic / broken image, keep the story as a draft in "Sugaya sawir"."""
    out = {k: v for k, v in n.items() if k not in IMAGE_FIELDS and k != '_deleted'}
    for lang in ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru'):
        if isinstance(out.get(lang), dict):
            out[lang] = {k: v for k, v in out[lang].items() if k != 'imageAlt'}
    r = dict(n.get('imageRights') or {})
    if n.get('image'):
        r = {'history': _history(n, 'removed', {'reason': reason}), 'enforceTriedAt': r.get('enforceTriedAt')}
    r = {k: v for k, v in r.items() if v not in (None, '', [])}
    out['imageRights'] = r or None
    if not out['imageRights']:
        out.pop('imageRights')
    out.update({'image': None, 'published': False, 'imagePending': True, 'imageNote': (reason or HOLD_NOTE)[:400]})
    if held_by:
        out['heldBy'] = held_by
        out['heldAt'] = now_iso()
    return out


def fallback(nid, reason=None):
    """No accurate, legal photo: the article is NOT published. It waits in /admin/ -> "Sugaya sawir" for the owner to
    upload a photo (owner's rule of 21 Nov 2026; the category graphic is no longer used as a fallback)."""
    p, n = load(nid)
    if n.get('image') and str(n['image']).startswith('img/news/'):
        _remove_old(n, None)
    n = _hold(n, reason or HOLD_NOTE)
    save(p, n)
    print(f'{nid}: no photo, kept as a draft (Sugaya sawir), the owner is asked to add one')
    return n


ALTERNATES = {}


def attach_pick(nid, pick, by='image-rescue'):
    """Attach a certain pick; when that photo is refused (already used by another story, too small after download, failed
    download), try the other certain photos _pick_certain() found for the same story."""
    last = None
    for c, name in [pick] + list(ALTERNATES.get(nid) or [])[:5]:
        try:
            so = f'Garoonka {name}, sawir hore' if name in VENUES else f'{name}, sawir hore'
            return attach(nid, c, so, file_alts(name), 'illustrative', by=by)
        except Exception as e:  # noqa: BLE001  the next photo is tried
            last = e
            print(f'{nid}: {c.get("ref")}: {e}')
            for f in glob.glob(os.path.join(root, 'img', 'news', '.*.part')):
                try:
                    os.remove(f)
                except OSError:
                    pass
    raise last or ValueError('no photo could be attached')


GROUP_WORDS = ('with', 'meets', 'meeting', 'met', 'representatives', 'delegation', 'delegates', 'receives', 'received', 'visits', 'talks')
OFFICE_BEFORE = (r"\b(?:prime minister|president|vice president|deputy prime minister|minister|speaker|governor|mayor|general|"
                 r"chairman|commander|ambassador|ra'iisul wasaare|ra'iisul wasaaraha|ra iisul wasaare|madaxweyne|madaxweynaha|"
                 r"ku xigeenka|wasiir|wasiirka|guddoomiye|guddoomiyaha|gudoomiye|gudoomiyaha|taliye|taliyaha|danjire|danjiraha|"
                 r"duqa|jeneraal|sheekh) ")


def _pick_certain(n):
    """A photo for an article that is already written: only a candidate that scores well AND whose own title names the
    story's person (or two of its subjects) is taken automatically (same certainty rule as `candidates`)."""
    S = subjects(n)
    cands = gather(S, queries_for(S))
    S, ranked = rank(n, cands)
    head = S.get('head') or fold(' '.join(str(x or '') for x in (n.get('title'), (n.get('en') or {}).get('title') if isinstance(n.get('en'), dict) else '')))
    best, goods = None, []
    ALTERNATES.pop(n.get('id'), None)
    for c in ranked:
        if c['score'] is None or c['score'] < AUTO_MIN:
            continue
        if not S['people']:
            break   # no named person: only the organisation + place rule below
        who = _sure(S, c, n.get('category'))
        if not who:
            continue
        # the photo must show the story's MAIN person: the name has to be in the story's own headline, not only somewhere
        # in the text (29 Nov 2026: a photo of another player named in passing is a wrong photo)
        # headlines usually give only the family name ("McTominay answers Pulisic's goal", 14 Dec 2026: 9 drafts with a
        # correct photo of their main person waited because the headline did not repeat the first name)
        last = who.split()[-1] if len(who.split()) > 1 else ''
        # a person known by a middle name ("Lula" of Luiz Inacio Lula da Silva, 29 Dec 2026) is named by that part in the
        # headline: any later part of four letters or more counts like the family name (never the first name alone)
        known = [t for t in who.split()[1:] if len(t) >= 4 and t not in COMMON_NAME_PARTS
                 and not any(t in p.split() for p in S['people'] if p != who)] if len(who.split()) >= 3 else []
        # Somali headlines name officials by their FIRST name after their office ("Ra'iisul Wasaare Xamsa", "Prime Minister
        # Hamza", "Madaxweyne Xasan", 29 Dec 2026: the Prime Minister's photo was found but the story waited all day). The
        # first name counts only right after an office word and only when no other person of the story shares it.
        first = who.split()[0] if len(who.split()) >= 2 else ''
        titled = len(first) >= 4 and re.search(OFFICE_BEFORE + re.escape(first) + r'\b', head) and \
            not any(p != who and first in p.split() for p in S['people'])
        if not (_has(head, who) or (len(last) >= 4 and re.search(r'\b' + re.escape(last) + r'\b', head))
                or any(re.search(r'\b' + re.escape(t) + r'\b', head) for t in known) or titled):
            continue
        # a "person" whose photo title shows an animal, a ship, a building... is a nickname or another subject
        # (8 Dec 2026: 'White Tiger' gave a tiger, 'Sam Male' a sailing ship)
        t = fold(' '.join(str(c.get(k) or '') for k in ('title', 'alt'))).split()
        if any(w in t for w in NOT_PERSON) or any(w in t for w in NOT_PHOTO):
            continue
        # a person named only as someone else's ("Lambiase, Verstappen's engineer, joins McLaren", 15 Dec 2026: a Verstappen
        # photo was published) is not the story's subject when another person comes before them in the headline
        if len(last) >= 3 or len(who.split()) == 1:
            nm = last or who
            if re.search(r'\b' + re.escape(nm) + r"['’]s\b", head) and \
                    any(_head_pos(head, p) < _head_pos(head, who) for p in S['people'] if p != who):
                continue
        # the person the headline names FIRST wins over a better-scoring photo of a second person in the headline
        # a photo of the person at ANOTHER meeting ("SSC representatives with Prime Minister Hamza", 29 Dec 2026, published
        # on a story about Chinese visas, with that caption printed on the picture) comes after the person's own portrait
        group = any(w in t for w in GROUP_WORDS)
        key = (_head_pos(head, who), group, -c['score'])
        goods.append((key, c, who))
        if best is None or key < best[0]:
            best = (key, c, who)
    if best:
        goods.sort(key=lambda g: g[0])
        # the next certain photos are kept: when the first one turns out to be a copy of a photo another story already
        # uses (found only after the download), the rescue tries these instead (16 Dec 2026: Mourinho waited)
        ALTERNATES[n.get('id')] = [(g[1], ' '.join(w.capitalize() for w in g[2].split())) for g in goods[1:6]]
        return best[1], ' '.join(w.capitalize() for w in best[2].split())
    return _pick_org_place(n, S, ranked)


FILE_PHOTO = {'en': 'file photo', 'ar': 'صورة أرشيفية', 'fr': "photo d'archives", 'nl': 'archieffoto', 'it': "foto d'archivio",
              'de': 'Archivbild', 'tr': 'arşiv fotoğrafı', 'es': 'foto de archivo', 'zh': '资料图片', 'ru': 'архивное фото'}


def file_alts(name):
    """The photo's caption in all eight other languages of the site ("<name>, file photo"), so no language shows the
    Somali caption (owner's rule of 13 Dec 2026: every article works in all 9 languages)."""
    return {lang: f'{name}, {t}' for lang, t in FILE_PHOTO.items()}


ORG_PLACE_MIN = 0.6
JUNK_PLACES = ('city', 'new', 'state', 'states', 'north', 'south', 'east', 'west', 'central', 'united', 'republic', 'town')


def _pick_org_place(n, S, ranked):
    """No certain photo of a person in the headline (15 Dec 2026: 21 drafts waited, e.g. "AUSSOM orders its troops in
    Baidoa ...", "ICC urges the EU ...", "Puntland council welcomes the Sanaag agreement"): a photo whose OWN title names
    the story's organisation AND one of its places ("AMISOM Baidoa ...", "International Criminal Court ... The Hague",
    "Garowe, Puntland Presidential House"). The organisation must be in the headline or among the names the news run gave
    (imageHints); never for sports (a club or a city says nothing about a match); never a map, logo, flag or poster
    (NOT_PHOTO), never a photo that names another person (score() refuses those). 21 Nov 2026's wrong photos (a UAE
    wreath-laying in Virginia, a USGS map, an empty beach) matched a place or an organisation alone, never both."""
    if n.get('section') == 'sports' or n.get('category') == 'Ciyaaraha':
        return None
    head = S.get('head') or ''
    H = n.get('imageHints') if isinstance(n.get('imageHints'), dict) else {}
    named = {fold(x): x for x in list(H.get('orgs') or []) + list(H.get('places') or [])}
    generic = ('parliament', 'government', 'ministry', 'police', 'army', 'cabinet', 'senate', 'court', 'united', 'national',
               'al-shabaab', 'al shabaab')
    orgs = [o for o in S['orgs'] if len(o) >= 3 and o not in generic and (o in named or _has(head, o))]
    places = [p for p in S['places'] if len(p) >= 4 and p not in JUNK_PLACES]
    if not orgs or not places:
        return None
    nice = lambda x: named.get(x) or ' '.join(w.capitalize() for w in x.split())  # noqa: E731
    goods = []
    for c in ranked:
        if c['score'] is None or c['score'] < ORG_PLACE_MIN:
            continue
        title = fold(' '.join(str(c.get(k) or '') for k in ('title', 'alt')))
        if any(w in title.split() for w in NOT_PHOTO):
            continue
        o = next((x for x in orgs if re.search(r'\b' + re.escape(x) + r'\b', title)), None)
        p = next((x for x in places if x != o and re.search(r'\b' + re.escape(x) + r'\b', title)), None)
        if not o or not p:
            continue
        goods.append((c, f'{nice(o)}, {nice(p)}'))
    if goods:
        # the next ones are tried when the first is a copy of another story's photo (22 Dec 2026)
        ALTERNATES[n.get('id')] = goods[1:6]
        return goods[0]
    return None


def enforce(search=True, limit=40, budget=900, retry_hours=6):
    """Every published article must have a valid, relevant photo. For each article that is published (or that this
    rule held before) and has no photo, only the category graphic, or a broken / empty photo file:
      1. search (unless --no-search): attach a certain match (see _pick_certain); an article this rule held earlier is
         published again once it has its photo;
      2. otherwise hold it: "published": false, "imagePending": true, "heldBy": "image-rule", the reason in "imageNote",
         so the owner sees it in /admin/ -> "Sugaya sawir" / "Waiting for photo" and can upload a photo.
    Match-result cards (their picture is the result card) are not touched. Returns {"fixed": [...], "held": [...]}."""
    t0, tried, fixed, held = time.time(), 0, [], []
    now = datetime.now(EAT)
    for n in sorted(articles(include_trash=False), key=lambda a: str(a.get('publishedAt') or ''), reverse=True):
        if n.get('by') == 'auto-results':
            continue
        was_held = n.get('heldBy') == 'image-rule' and n.get('published') is False
        if n.get('published', True) is False and not was_held:
            continue
        why = image_problem(n)
        if not why:
            continue
        nid = n['id']
        p, cur = load(nid)
        r = cur.get('imageRights') or {}
        recent = False
        try:
            recent = bool(r.get('enforceTriedAt')) and now - datetime.fromisoformat(r['enforceTriedAt']) < timedelta(hours=retry_hours)
        except ValueError:
            pass
        got = None
        if search and not recent and tried < limit and time.time() - t0 < budget:
            tried += 1
            try:
                pick = _pick_certain(dict(cur, id=nid))
                if pick:
                    c, name = pick
                    attach(nid, c, f'{name}, sawir hore', file_alts(name), 'illustrative', by='image-rule')
                    p, got = load(nid)
            except Exception as e:  # noqa: BLE001  a failed download or a refused photo: hold it, try again later
                print(f'{nid}: {e}')
                try:
                    os.remove(os.path.join(root, 'img', 'news', f'.{nid}.part'))
                except OSError:
                    pass
                p, cur = load(nid)
            if got and not image_problem(got):
                if was_held:
                    got['published'] = True
                    for k in ('heldBy', 'heldAt', 'imagePending', 'imageNote'):
                        got.pop(k, None)
                save(p, got)
                fixed.append(nid)
                print(f'{nid}: photo found ({got["image"]})' + (', published again' if was_held else ''))
                continue
            p, cur = load(nid)
            cur['imageRights'] = dict(cur.get('imageRights') or {}, enforceTriedAt=now_iso())
        if was_held:
            if cur.get('imageRights') != n.get('imageRights'):
                save(p, cur)
            continue
        if cur.get('image') and str(cur['image']).startswith('img/news/') and why.endswith(('is empty or too small', 'is not a valid picture')):
            _remove_old(cur, None)
        save(p, _hold(cur, f'Sugaya sawir (xeerka sawirka): {why}. ' + HOLD_NOTE, 'image-rule'))
        held.append(nid)
        print(f'{nid}: held for manual review: {why}')
    print(f'enforce: {len(fixed)} got a photo, {len(held)} held for manual review (Sugaya sawir)')
    return {'fixed': fixed, 'held': held}


def rescue(limit=10, budget=300, state=None, retry_hours=2, cards=False):
    """Photos for the news task's fresh drafts (23 Nov 2026: the 00:08 run kept 7 of its 14 stories, 5 of them sports, in
    "Sugaya sawir" because Commons and Openverse answered HTTP 429 to the run's machine). Run by the 5-minute monitor on
    GitHub's runners: for every draft the news task wrote in the last AUTO_PUBLISH_HOURS that waits only for its photo
    (_may_autopublish: not held by a check, not touched by the owner), attach a CERTAIN match (_pick_certain, the same
    rule as enforce); attach() then publishes it. Nothing else is changed; a draft with no certain match stays a draft.
    The time of each try is kept in the state file (not in the article), so a draft is retried every retry_hours."""
    t0, tried, done = time.time(), 0, []
    st = _json(state, {}) if state else {}
    now = time.time()
    # Somalia drafts first, then sports, then the rest, newest first within each group. Owner's complaint of 5 Dec 2026
    # ("wararka Soomaaliya ayaa ugu yar website-ka"): with sports first and 10 tries per cycle, the ~35 sports drafts a day
    # used every try and Somalia drafts (about 10 a day, SOMALIA EDITORIAL PRIORITY) were almost never retried, so about
    # 3 of every 4 written Somalia stories stayed in Sugaya sawir. Sports (24 Nov 2026 priority) still come before the rest.
    def _group(a):
        if a.get('country') == 'so':
            return 0
        return 1 if (a.get('section') == 'sports' or a.get('category') == 'Ciyaaraha') else 2
    pool = sorted(articles(include_trash=False), key=lambda a: str(a.get('publishedAt') or ''), reverse=True)
    pool.sort(key=_group)
    for n in pool:
        if tried >= limit or time.time() - t0 > budget:
            break
        if n.get('by') == 'auto-results' or not _may_autopublish(n):
            continue
        nid = n['id']
        if now - float(st.get(nid) or 0) < retry_hours * 3600:
            continue
        tried += 1
        old = _age_minutes(n) >= CARD_AFTER_MIN
        if old:
            st[nid] = now   # a younger draft is tried again at the next pass (10 minutes), then gets its card
        del TRANSIENT[:]
        try:
            out = _attach_real(n)
            if out and out.get('published') is True and not image_problem(out):
                done.append(nid)
                print(f'rescued {nid}: {out.get("image")}')
                continue
        except Exception as e:  # noqa: BLE001  a failed download or a refused photo: the card below is used instead
            print(f'{nid}: {e}')
            try:
                os.remove(os.path.join(root, 'img', 'news', f'.{nid}.part'))
            except OSError:
                pass
        if old and TRANSIENT:
            # no photo only because a host refused (429 / busy / cooling): try again in RETRY_TRANSIENT_MIN, not retry_hours
            st[nid] = now - max(0, retry_hours * 3600 - RETRY_TRANSIENT_MIN * 60)
            hosts = sorted({urllib.parse.urlsplit(u).hostname + ('/api' if '/api.php' in u or '/v1/' in u else '') for u in TRANSIENT})
            print(f'{nid}: a photo source refused ({len(TRANSIENT)} calls: {", ".join(hosts)}); tried again in {RETRY_TRANSIENT_MIN} minutes')
        if old and cards:
            try:
                out = card_publish(nid)
                done.append(nid)
                print(f'rescued {nid}: {out.get("image")} (Wartabiye TV card)')
            except Exception as e:  # noqa: BLE001
                print(f'{nid}: card not made: {e}')
    # a story published with its Wartabiye TV card keeps looking for a real photo for CARD_SWAP_DAYS; the card is
    # replaced as soon as a certain photo of its person or subject is found
    for n in pool:
        if tried >= limit or time.time() - t0 > budget:
            break
        if n.get('imageKind') != 'story-card' or n.get('published') is False or _age_minutes(n) > CARD_SWAP_DAYS * 1440:
            continue
        nid, key = n['id'], 'swap:' + n['id']
        if now - float(st.get(key) or 0) < retry_hours * 3600:
            continue
        tried += 1
        st[key] = now
        try:
            pick = _pick_real(n)
            if pick:
                c, name = pick
                out = attach(nid, c, f'{name}, sawir hore', file_alts(name), 'illustrative', by='image-rescue')
                if not image_problem(out):
                    done.append(nid)
                    print(f'rescued {nid}: {out.get("image")} (card replaced by a real photo)')
        except Exception as e:  # noqa: BLE001
            print(f'{nid}: {e}')
    if state:
        cut = now - 2 * AUTO_PUBLISH_HOURS * 3600
        json.dump({k: v for k, v in st.items() if float(v or 0) > cut}, open(state, 'w', encoding='utf-8'))
    print(f'rescue: {tried} drafts tried, {len(done)} got a photo and were published')
    return done


# ------------------------------------------------------------------------------------------------ Wartabiye TV story card
CARD_AFTER_MIN = 30
CARD_SWAP_DAYS = 7   # minutes a fresh draft gets to find a verified photo before its card is used
CARD_FONT = os.path.join(root, 'mobile', 'assets', 'fonts', 'ArchivoCond-800.ttf')


def _age_minutes(n, now=None):
    try:
        t = datetime.fromisoformat(str(n.get('publishedAt')).replace('Z', '+00:00'))
        if t.tzinfo is None:
            t = t.replace(tzinfo=EAT)
    except ValueError:
        return 10 ** 6
    return ((now or datetime.now(EAT)) - t).total_seconds() / 60


def _card_backlog_ok(n):
    """A draft that waits ONLY for its photo: not held by another check (quarantine, attribution, review), not the
    owner's own story, not a match-result report."""
    if not (n.get('imagePending') and n.get('published') is False):
        return False
    if n.get('by') in ('admin', 'auto-results') or n.get('attributionNote') or n.get('reviewReason') not in (None, '', 'Sugaya sawir'):
        return False
    return n.get('heldBy') in (None, '', 'image-rule')


def story_card(n, out_path):
    """Draw the story's own card: the category background (brand + icon) with the Somali headline on the left."""
    from PIL import Image, ImageDraw, ImageFont
    bg = os.path.join(root, category_graphic(n))
    im = Image.open(bg).convert('RGB').resize((1200, 675))
    d = ImageDraw.Draw(im)
    title = re.sub(r'\s+', ' ', str(n.get('title') or '')).strip()
    box_w, top, bottom = 600, 225, 560
    for size in (62, 56, 50, 44, 40, 36):
        f = ImageFont.truetype(CARD_FONT, size)
        lines, cur = [], ''
        for w in title.split(' '):
            t = (cur + ' ' + w).strip()
            if d.textlength(t, font=f) <= box_w:
                cur = t
            else:
                if cur:
                    lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        lh = int(size * 1.12)
        if len(lines) * lh <= bottom - top:
            break
    maxl = (bottom - top) // lh
    if len(lines) > maxl:
        lines = lines[:maxl]
        while lines[-1] and d.textlength(lines[-1] + '…', font=f) > box_w:
            lines[-1] = lines[-1].rsplit(' ', 1)[0] if ' ' in lines[-1] else lines[-1][:-1]
        lines[-1] += '…'
    y = top + ((bottom - top) - len(lines) * lh) // 2
    for ln in lines:
        d.text((72, y), ln, font=f, fill=(255, 255, 255))
        y += lh
    small = ImageFont.truetype(CARD_FONT, 26)
    d.text((72, 610), 'wartabiyetv.com', font=small, fill=(170, 196, 230))
    im.save(out_path, 'JPEG', quality=86, optimize=True, progressive=True)


def card_publish(nid, publish=True):
    """No verified photo: give the story its own WARTABIYE TV card and publish it (never a photo of a wrong person)."""
    p, n = load(nid)
    tmp = os.path.join(root, 'img', 'news', f'.{nid}.card.part')
    story_card(n, tmp)
    sh = sha256(tmp)
    rel = f'img/news/{nid}-card-{sh[:8]}.jpg'
    _remove_old(n, rel)
    os.replace(tmp, os.path.join(root, rel))
    f = os.path.join(root, rel)
    rights = {'source': 'Wartabiye TV', 'sourceType': 'card', 'provider': 'wartabiye-card', 'license': 'Wartabiye TV',
              'retrievedAt': now_iso(), 'selectedBy': 'story-card', 'sha256': sh, 'dhash': dhash(f), 'width': 1200, 'height': 675,
              'status': 'STORY_CARD', 'approval': 'approved', 'history': _history(n, 'replaced')}
    title = str(n.get('title') or '')
    fields = {'image': rel, 'imageAlt': f'Kaarka Wartabiye TV: {title}'[:300], 'imageCredit': 'Wartabiye TV',
              'imageLicense': 'Wartabiye TV', 'imageSourceUrl': None, 'imageKind': 'story-card'}
    out = _put(n, fields, {k: v for k, v in rights.items() if v not in (None, '', [])})
    words = {'en': 'Wartabiye TV news card', 'ar': 'بطاقة أخبار Wartabiye TV', 'fr': 'Carte d\'actualité Wartabiye TV',
             'nl': 'Wartabiye TV-nieuwskaart', 'it': 'Scheda notizie Wartabiye TV', 'de': 'Wartabiye TV-Nachrichtenkarte',
             'tr': 'Wartabiye TV haber kartı', 'es': 'Tarjeta de noticias de Wartabiye TV',
             'zh': 'Wartabiye TV 新闻卡片', 'ru': 'Новостная карточка Wartabiye TV'}
    for lang, w in words.items():
        t = out.get(lang)
        if isinstance(t, dict) and t.get('title'):
            t['imageAlt'] = f'{w}: {t["title"]}'[:300]
    if publish:
        out['published'] = True
        for k in ('heldBy', 'heldAt', 'imagePending', 'imageNote'):
            out.pop(k, None)
    save(p, out)
    return out

# ------------------------------------------------------------------------------------------------ photo plan
# Owner, 14 Dec 2026: "nio war dambe haka tagin" (leave no story behind). When an editor (or the news task) has CHOSEN the
# right free photo for a waiting story but its own machine cannot download it (Wikimedia answers HTTP 429 to cloud
# machines), the choice is written to data/photo-plan.json: article id -> Commons file titles in order of preference,
# the caption label and the alt texts. `plan` (run on GitHub's runner by photos-plan.yml, photos-now.yml and
# photos-backlog.yml) downloads the first title that passes every check of attach() (free licence, size, not used by
# another story), adds the Wartabiye TV logo, publishes the story and removes the entry. An entry whose story was
# published, deleted or given a photo another way is removed too; nothing else is changed.
PLAN = os.path.join(root, 'data', 'photo-plan.json')


def run_plan(budget=900):
    t0 = time.time()
    plan = _json(PLAN, {})
    items = plan.get('items') or {}
    # choices the news task kept in the article itself (attach: download failed on its machine)
    for a in articles(include_trash=False):
        if isinstance(a.get('imagePlan'), dict) and a.get('published') is False and a['id'] not in items:
            items[a['id']] = dict(a['imagePlan'], fromArticle=True)
    done = []
    for nid in list(items):
        if time.time() - t0 > budget:
            break
        it = items[nid]
        try:
            p, n = load(nid)
        except (OSError, ValueError):
            items.pop(nid)
            print(f'{nid}: article not found, removed from the plan')
            continue
        # "replace": true = an editor swaps a WRONG photo on a story that is already live (21 Dec 2026: an automatic
        # search gave the Catherine Pollard story a photo of the Secretary-General instead of her); the story stays live
        swap = it.get('replace') is True and n.get('published') is not False and n.get('image')
        if not swap and (n.get('published') is not False or not image_problem(n) or not _card_backlog_ok(dict(n, imagePending=True))):
            items.pop(nid)
            if n.get('imagePlan'):
                n.pop('imagePlan')
                save(p, n)
            print(f'{nid}: no longer waiting for a photo, removed from the plan')
            continue
        for t in it.get('titles') or []:
            try:
                # the API first (on GitHub's runner it carries the owner's token), the ordinary page second (first run,
                # 14 Dec 2026: action=raw gave nothing on the runner, so all 17 planned photos were skipped)
                # a plan may also name an Openverse photo ("openverse:<id>", e.g. a Flickr photo with a free licence):
                # when Commons blocks the runner too, the story is not stranded (14 Dec 2026)
                if t.startswith('openverse:'):
                    c = resolve(t, {})
                else:
                    c = (commons_batch({'titles': t}, 1) or [None])[0] or commons_candidate(t)
                if not c:
                    print(f'{nid}: {t}: file page could not be read (try again next hour)')
                    continue
                if not c.get('license'):
                    print(f'{nid}: {t}: no free licence on the file page')
                    continue
                label = it.get('label') or ''
                attach(nid, c, it.get('alt') or f'{label}, sawir hore', it.get('alts') or {}, it.get('kind') or 'illustrative',
                       by=it.get('by') or 'photo-plan')
                p2, out = load(nid)
                _went_live(out, n)
                out['published'] = True
                for k in ('heldBy', 'heldAt', 'imagePending', 'imageNote', 'imagePlan'):
                    out.pop(k, None)
                save(p2, out)
                items.pop(nid)
                done.append(nid)
                print(f'rescued {nid}: {out["image"]} (photo plan: {t})')
                break
            except Exception as e:  # noqa: BLE001  the next title is tried
                print(f'{nid}: {t}: {e}')
                for f in glob.glob(os.path.join(root, 'img', 'news', '.*.part')):
                    try:
                        os.remove(f)
                    except OSError:
                        pass
    plan['items'] = {k: v for k, v in items.items() if not v.get('fromArticle')}
    with open(PLAN, 'w', encoding='utf-8') as f:
        json.dump(plan, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'photo plan: {len(done)} published, {len(items)} still waiting')
    return done


def resolve(ref, args):
    if ref.startswith('File:'):
        # the API first: it also carries Commons' structured licence for templates COMMONS_LIC does not know
        c = (commons_batch({'titles': ref}, 1) or [None])[0] or commons_candidate(ref)
        if not c:
            raise ValueError(f'{ref}: Commons page not found')
        if not c['license']:
            raise ValueError(f'{ref}: no free licence on its Commons page, not used')
        return c
    if ref.startswith('openverse:'):
        d = fetch(f'https://api.openverse.org/v1/images/{ref[10:]}/', tries=3, headers=openverse_headers())
        if not d:
            raise ValueError(f'{ref}: not found on Openverse')
        return openverse_candidate(json.loads(d))
    if ref.startswith('https://'):
        page = args.get('--page')
        if not page or not args.get('--license'):
            raise ValueError('an image URL needs --page <source page> and --license <licence stated on that page>')
        src, typ = source_of(page)
        off = typ == 'official'
        return {'provider': 'url', 'sourceType': 'official' if off else 'web', 'official': off, 'source': args.get('--source') or src,
                'ref': ref, 'title': '', 'author': args.get('--author'), 'owner': args.get('--owner'), 'license': args['--license'],
                'pageUrl': page, 'directUrl': ref}
    raise ValueError('unknown image reference: ' + ref)


# ------------------------------------------------------------------------------------------------ audit for /admin/
def audit(save_file=True):
    reg = build_registry(save=save_file)
    rows, counts, problems = [], {}, []
    users = {}
    for key, e in reg['images'].items():
        cur = [u['article'] for u in e.get('uses', []) if u.get('current')]
        for a in cur:
            users.setdefault(a, set()).update(x for x in cur if x != a)
    near = {}
    items = [(k, e) for k, e in reg['images'].items() if e.get('dhash')]
    for i, (k, e) in enumerate(items):
        for k2, e2 in items[i + 1:]:
            if hamming(e['dhash'], e2['dhash']) <= NEAR:
                a = [u['article'] for u in e['uses'] if u.get('current')]
                b = [u['article'] for u in e2['uses'] if u.get('current')]
                for x in a:
                    near.setdefault(x, set()).update(b)
                for x in b:
                    near.setdefault(x, set()).update(a)
    for n in articles(include_trash=False):
        rec = record(n)
        if not rec:
            if n.get('by') != 'auto-results':
                counts['NO_IMAGE'] = counts.get('NO_IMAGE', 0) + 1
            continue
        counts[rec['status']] = counts.get(rec['status'], 0) + 1
        S = subjects(n)
        weak = None
        if rec['status'] not in ('CATEGORY_GRAPHIC', 'AI_ILLUSTRATION') and (S['people'] or S['places']):
            c = {'title': urllib.parse.unquote(str(rec.get('pageUrl') or '').rsplit('/', 1)[-1]), 'description': n.get('imageAlt'),
                 'alt': ((n.get('en') or {}).get('imageAlt') if isinstance(n.get('en'), dict) else '')}
            txt = fold(' '.join(str(v or '') for v in c.values()))
            if S['people'] and not any(_has(txt, p) for p in S['people'] + S['orgs'] + S['places']):
                weak = 'photo does not show ' + S['people'][0] + ' or any place or organisation of the story (generic photo?)'
        flags = []
        if rec['status'] == 'LICENSE_UNCLEAR':
            flags.append('licence not confirmed')
        if not rec.get('pageUrl') and rec['status'] not in ('CATEGORY_GRAPHIC', 'EDITOR_UPLOAD', 'AI_ILLUSTRATION'):
            flags.append('no source link')
        if rec.get('attributionRequired') and not (rec.get('photographer') or rec.get('owner')):
            flags.append('credit needed but no author recorded')
        if users.get(n['id']):
            flags.append('same file as ' + ', '.join(sorted(users[n['id']])[:3]))
        if near.get(n['id']):
            flags.append('near-identical picture to ' + ', '.join(sorted(near[n['id']])[:3]))
        if weak:
            flags.append('check match: ' + weak)
        rows.append({'id': n['id'], 'title': (n.get('title') or '')[:140], 'publishedAt': n.get('publishedAt'), 'published': n.get('published', True) is not False,
                     'category': n.get('category'), 'image': n.get('image'), 'kind': n.get('imageKind'), 'record': rec, 'flags': flags})
        if flags:
            problems.append(n['id'])
    rep = {'about': 'Image sources report (tools/image_system.py audit). Shown in /admin/ -> Image sources. Older articles are '
                    'listed as they are; nothing here changes the website.',
           'updatedAt': now_iso(), 'counts': dict(sorted(counts.items())), 'flagged': len(problems), 'providers': providers_status(),
           'settings': load_settings(), 'articles': sorted(rows, key=lambda r: str(r['publishedAt'] or ''), reverse=True),
           # no image, no publication: the stories waiting for the owner to upload a photo (manual review)
           'waitingForPhoto': sorted(({'id': n['id'], 'title': (n.get('title') or '')[:140], 'publishedAt': n.get('publishedAt'),
                                       'heldBy': n.get('heldBy'), 'reason': n.get('imageNote')}
                                      for n in articles(include_trash=False) if n.get('published') is False and n.get('imagePending')),
                                     key=lambda r: str(r['publishedAt'] or ''), reverse=True)}
    if save_file:
        with open(REPORT, 'w', encoding='utf-8') as f:
            json.dump(rep, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
    return rep


# ------------------------------------------------------------------------------------------------ candidates to look at
# The news task (a Claude run) chose the category graphic for 12 of 21 stories on 20 Nov: looking at each candidate
# took too long. "candidates" lists, for every recent story that only has the category graphic, the best photos whose
# own TITLE names the story's person (or two of its subjects), and saves a small preview of each, so the task can
# LOOK at them in one go and attach the right one. It never attaches by itself: on 20 Nov three photos that "matched"
# by title showed something else (a Liverpool shirt rack for Xabi Alonso, a conference hall for a Uganda loan).
SPORT_WORDS = ('calcio', 'allenatore', 'calciatore', 'entrenador', 'futbolista', 'futbol', 'fútbol', 'entraineur', 'entraîneur',
               'footballeur', 'fussball', 'fußball', 'voetbal', 'trainer', 'coach', 'manager', 'golf', 'golfer', 'boxing', 'boxer',
               'boxeuse', 'boxe', 'darts', 'cyclist', 'cycling', 'basketball', 'rugby', 'cricket', 'athlete', 'sport',
               'football', 'soccer', 'fc', 'cf', 'club', 'match', 'cup', 'league', 'liga', 'serie', 'premier', 'player',
               'stadium', 'training', 'goal', 'world cup', 'champions', 'olympic', 'tennis', 'open', 'grand prix', 'motogp',
               'formula', 'race', 'nba', 'nfl', 'athletics', 'marathon', 'national team', 'v ', ' vs ', 'friendly', 'final')
SPORTS = {'football': ('football', 'soccer', 'premier league', 'serie a', 'la liga', 'bundesliga', 'ligue 1', 'uefa', 'fifa', 'kubadda cagta'),
          'baseball': ('baseball', 'mlb', 'pitcher'), 'basketball': ('basketball', 'nba', 'wnba', 'euroleague'),
          'american football': ('american football', 'nfl', 'quarterback'), 'darts': ('darts', 'pdc'),
          'cricket': ('cricket', 'batsman', 'bowler', 'wicket'), 'rugby': ('rugby',), 'tennis': ('tennis', 'atp', 'wta'),
          'boxing': ('boxing', 'boxer', 'wbc', 'ibf'), 'golf': ('golf', 'pga'), 'cycling': ('cycling', 'cyclist', 'tour de france'),
          'ice hockey': ('ice hockey', 'nhl'), 'motorsport': ('formula one', 'formula 1', 'grand prix', 'motogp', 'f1')}


def _sports_in(text):
    t = ' ' + str(text) + ' '
    return {k for k, ws in SPORTS.items() if any(re.search(r'\b' + re.escape(w) + r'\b', t) for w in ws)}


AUTO_MIN = 0.7
# name parts shared by too many people to prove on their own who a headline is about
COMMON_NAME_PARTS = set('mohamed mohammed muhammad mohamud mahamud ahmed axmed abdullahi cabdullaahi hassan xasan hussein xuseen '
                        'ibrahim omar cumar yusuf yuusuf ismail ismaaciil sheikh sheekh abdi cabdi abdirahman abdulkadir osman '
                        'cismaan farah faarax aden aadan jama jaamac nur nuur haji xaaji ali cali hasan maria jose juan john '
                        'david luis carlos santos silva'.split())
PREVIEWS = os.environ.get('WTV_PREVIEWS', '/tmp/wtv-previews')


def _sure(S, c, category):
    title = fold(' '.join(str(c.get(k) or '') for k in ('title', 'alt')))
    whole = fold(' '.join(str(c.get(k) or '') for k in ('title', 'description', 'alt', 'categories', 'tags')))
    if S['people']:
        who = [p for p in S['people'] if _has(title, p)]
        # the photo Wikidata gives for exactly this person (P18 of the only human of that name, search_wikidata) is proof
        # too, even when its file name is a camera number (29 Dec 2026)
        if not who and c.get('wdPerson') in S['people']:
            who = [c['wdPerson']]
        # a file in the person's Commons category whose title does NOT name them is NOT proof (28 Dec 2026: that rule
        # gave Sarkozy a Lebanon photo, Pochettino a Southampton crowd, Malen a Dutch team line-up): the title must name them
        if not who:
            return None
        # "C.F." / "F.C." fold to "c f" / "f c": read them as "cf" / "fc" too (29 Dec 2026: "Arda Guler with Real Madrid C.F"
        # was refused as "no sport word", so the Arda Güler story waited in Sugaya sawir)
        whole2 = ' ' + whole + ' ' + re.sub(r'\b([a-z]) ([a-z])\b', r'\1\2', whole) + ' '
        # a full name of three or more parts written out in the photo's own title ("Luiz Inacio Lula da Silva") is not a
        # namesake: a politician speaking in a sports story keeps his official portrait (29 Dec 2026, President Lula on Neymar)
        full = any(len(p.split()) >= 3 and re.search(r'\b' + re.escape(p) + r'\b', title) for p in who)
        if category == 'Ciyaaraha' and not full and not any(w in whole2 for w in SPORT_WORDS) and not any(_has(whole, o) for o in S['orgs']):
            return None   # same name, other person (e.g. a footballer and a politician called Joao Pedro)
        if category == 'Ciyaaraha':
            # same name, another sport (15 Dec 2026: the darts player Ryan Searle got a baseball pitcher called Ryan Searle)
            mine, theirs = _sports_in(S.get('words') or ''), _sports_in(whole)
            if mine and theirs and not (mine & theirs):
                return None
        return who[0]
    # no person: the photo must name two of the story's subjects (e.g. club + city), or one specific multi-word
    # name; one generic word ("Parliament", "Italy") is not proof that it shows this story
    generic = ('parliament', 'government', 'ministry', 'police', 'army', 'cabinet', 'senate', 'court', 'united', 'national')
    hit = [x for x in S['orgs'] + S['places'] if _has(title, x) and x not in generic]
    if len(hit) >= 2 or any(len(x.split()) >= 2 and x not in ('united states', 'united kingdom', 'european union') for x in hit):
        return hit[0]
    return None


# ------------------------------------------------------------------------------------------------ subject photo
# Owner's rule of 8 Dec 2026 ("sawir sax ah lama waayi karo"): when no photo of the story's PERSON is found, the story still
# gets a real photo of its SUBJECT: the club / national team (stadium, team), then the city or country (a view of the
# place). Never a photo that names a person the story is not about (score() refuses those), never a map, logo or AI.
SCENE_WORDS = ('skyline', 'view', 'city', 'street', 'downtown', 'panorama', 'aerial', 'market', 'port', 'harbour', 'harbor',
               'building', 'headquarters', 'centre', 'center', 'bridge', 'square', 'avenue', 'road', 'town', 'village',
               'landscape', 'cityscape', 'skyscraper', 'district', 'night', 'parliament', 'palace', 'airport', 'river', 'mosque', 'capitol')
# 'club', 'park', 'ground' are not enough (8 Dec 2026: "Brazil" + a word like these gave a classroom photo to a Botafogo story)
CLUB_WORDS = ('stadium', 'arena', 'stadion', 'estadio', 'stadio', 'team', 'squad', 'fans', 'supporters')
SOFT_WHY = ('weak relevance', 'score ', 'does not show ')
NOT_PERSON = ('tiger', 'lion', 'dog', 'cat', 'horse', 'bird', 'animal', 'zoo', 'ship', 'boat', 'yacht', 'sailing', 'vessel',
              'car', 'truck', 'train', 'aircraft', 'airplane', 'building', 'church', 'house', 'street', 'skyline', 'tree',
              'flower', 'plant', 'insect', 'fish', 'statue', 'grave', 'tomb')
COUNTRY_WORDS = set('israel palestine arab saudi emirates united somaliland jubaland puntland hirshabelle galmudug'.split())
CITIES = set('sydney melbourne manchester liverpool barcelona milan turin naples munich dortmund hamburg marseille lyon seville '
             'valencia bilbao porto istanbul dubai jeddah mombasa kisumu eldoret garowe bosaso baidoa beledweyne kismayo galkayo '
             'hargeisa berbera dhusamareb jowhar mogadishu kampala arusha zanzibar goma kinshasa lagos johannesburg cape town '
             'durban casablanca chicago boston miami dallas houston atlanta denver seattle phoenix toronto vancouver montreal '
             'shanghai hong kong mumbai karachi lahore dhaka singapore gaza jerusalem tel aviv kharkiv odesa lviv'.split()) | \
         {'cape town', 'hong kong', 'tel aviv', 'new york', 'los angeles', 'san francisco', 'abu dhabi', 'dar es salaam', 'addis ababa'}
# 29 Dec 2026: "The (rapidly disappearing) streets of Anfield" was published as "Garoonka Anfield": Anfield is also the
# district around the stadium, so a view of its streets or houses is not the ground
NOT_VENUE = ('seat', 'seats', 'toilet', 'urinal', 'ticket', 'tickets', 'turnstile', 'turnstiles', 'construction', 'demolition', 'plan',
             'street', 'streets', 'houses', 'housing', 'terrace houses', 'disappearing', 'church', 'cemetery', 'pub')
NOT_PHOTO = ('map', 'svg', 'vector', 'art', 'painting', 'drawing', 'illustration', 'logo', 'flag', 'poster', 'coat', 'emblem',
             'diagram', 'chart', 'stamp', 'banknote', 'sketch', 'cartoon', 'render', 'rendering', 'model', 'icon', 'seal',
             'funeral', 'memorial', 'state', 'protest', 'crash', 'fire', 'concert', 'festival', 'wedding', 'interior', 'rotunda')
# a story about a whole country is shown with its capital (a skyline of another city of that country would mislead)
CAPITALS = {'united states': 'United States Capitol', 'united kingdom': 'London', 'germany': 'Berlin', 'france': 'Paris', 'china': 'Beijing',
            'russia': 'Moscow', 'ukraine': 'Kyiv', 'turkey': 'Ankara', 'qatar': 'Doha', 'egypt': 'Cairo', 'kenya': 'Nairobi',
            'ethiopia': 'Addis Ababa', 'uganda': 'Kampala', 'tanzania': 'Dodoma', 'rwanda': 'Kigali', 'somalia': 'Mogadishu',
            'sudan': 'Khartoum', 'south sudan': 'Juba', 'djibouti': 'Djibouti', 'eritrea': 'Asmara', 'burundi': 'Bujumbura',
            'saudi arabia': 'Riyadh', 'united arab emirates': 'Abu Dhabi', 'italy': 'Rome', 'spain': 'Madrid', 'india': 'New Delhi',
            'japan': 'Tokyo', 'mexico': 'Mexico City', 'australia': 'Canberra', 'belgium': 'Brussels', 'netherlands': 'Amsterdam',
            'iran': 'Tehran', 'iraq': 'Baghdad', 'syria': 'Damascus', 'jordan': 'Amman', 'yemen': 'Sanaa', 'pakistan': 'Islamabad',
            'afghanistan': 'Kabul', 'nigeria': 'Abuja', 'south africa': 'Pretoria', 'malaysia': 'Kuala Lumpur', 'brazil': 'Brasilia',
            'canada': 'Ottawa', 'sweden': 'Stockholm', 'norway': 'Oslo', 'switzerland': 'Bern', 'austria': 'Vienna', 'poland': 'Warsaw',
            'greece': 'Athens', 'portugal': 'Lisbon', 'lebanon': 'Beirut', 'libya': 'Tripoli', 'tunisia': 'Tunis', 'morocco': 'Rabat',
            'algeria': 'Algiers', 'ghana': 'Accra', 'senegal': 'Dakar', 'zambia': 'Lusaka', 'zimbabwe': 'Harare', 'mozambique': 'Maputo',
            'south korea': 'Seoul', 'north korea': 'Pyongyang', 'indonesia': 'Jakarta', 'philippines': 'Manila', 'thailand': 'Bangkok',
            'argentina': 'Buenos Aires', 'colombia': 'Bogota', 'venezuela': 'Caracas', 'chile': 'Santiago', 'peru': 'Lima'}


def _subject_targets(n, S):
    """(name, kind, queries) to try, most specific first: clubs/teams of a sports story, then places."""
    en = n.get('en') if isinstance(n.get('en'), dict) else {}
    head = ' '.join(str(x or '') for x in (en.get('title'), n.get('title')))
    out, seen = [], set()
    # the club / team tier is OFF (8 Dec 2026 16:05 review: "Rangers" gave a baseball stadium, "April" a cyclists' photo,
    # "Fiorentina" a photo of another player, "FIFA" a logo): sports stories get their person or nothing
    sport = False
    if sport:
        for nm in _names(en.get('title', '')):
            f = fold(nm)
            if f in seen or f in S['people'] or any(_has(p, f) or _has(f, p) for p in S['people']) or f in PLACES or len(f) < 3 \
                    or f in CAPITALS or f in MULTI_PLACES or f in CITIES or f in DEMONYMS or f in ('brazil', 'argentina', 'portugal'):
                continue
            seen.add(f)
            out.append((f, 'club', [nm + ' stadium', nm + ' team', nm]))
    # only places the HEADLINE names, in headline order (8 Dec 2026 test: a Sydney story got Beijing from its body text)
    hf = fold(head)
    # a country is shown only through its capital (CAPITALS); a country name alone (e.g. "Israel") is never searched
    known = set(MULTI_PLACES) | set(CAPITALS) | {fold(c) for c in CAPITALS.values()} | CITIES | {p for p in PLACES if p not in COUNTRY_WORDS}
    generic = ('united', 'arab', 'ababa', 'emirates', 'saudi', 'city', 'town', 'state', 'states', 'republic', 'island', 'north',
               'south', 'east', 'west', 'new', 'central')   # 8 Dec 2026: "the city" gave a Circuit City store in Cleveland
    found = [p for p in known if p not in generic and _has(hf, p)]
    wide = set(CAPITALS) | {'puntland', 'jubaland', 'somaliland', 'hirshabelle', 'galmudug', 'africa', 'europe', 'asia'}
    places = sorted(found, key=lambda p: (p in wide, hf.find(p)))   # a city named in the headline before a country
    if n.get('section') == 'sports' or n.get('category') == 'Ciyaaraha':
        # a city photo says nothing about a match or a player; the home ground of the story's club does (21 Dec 2026:
        # 24 sports drafts waited all night because their players had no free photo that no other story used)
        return _venue_targets(n)
    for p in places:
        p = fold(CAPITALS[p]) if p in CAPITALS else p
        if p in seen:
            continue
        seen.add(p)
        nm = ' '.join(w.capitalize() for w in p.split())
        out.append((p, 'place', [nm + ' city view', nm + ' skyline', nm + ' street', nm]))
    # the places the news run named (imageHints), also when the built-in lists do not know them (21 Dec 2026: Burao,
    # Lampedusa and Mwanza stories waited because only listed cities were searched): the place's own Commons category
    # (Wikidata, P373) first, then its name
    H = n.get('imageHints') if isinstance(n.get('imageHints'), dict) else {}
    for p in H.get('places') or []:
        f = fold(p)
        if f in CAPITALS:   # a country is shown only through its capital
            p = CAPITALS[f]
            f = fold(p)
        if not f or f in seen or f in generic or f in COUNTRY_WORDS or len(f) < 4:
            continue
        seen.add(f)
        cat = commons_category(p)
        out.append((f, 'place', (['cat:' + cat] if cat else []) + [p + ' city view', p]))
    return out[:5]


# ------------------------------------------------------------------------------------------------ stadium of the story
# Sports stories whose player has no free photo (or only photos other stories already use) waited in "Sugaya sawir" for
# hours (owner, 21 Dec 2026: "war dambe i nuu hakado ma rabo"). Their subject is still certain: the club's own ground,
# named by the news run (imageHints: a stadium in "places", the club in "orgs"). The ground of a club comes from Wikidata
# (home venue, P115) and its photos from the stadium's own Commons category, so the photo is of that stadium and no other.
VENUE_WORDS = ('stadium', 'stadion', 'stade', 'estadio', 'estadi', 'stadio', 'arena', 'park', 'ground', 'field')
VENUES = set()
_VENUE_CACHE = {}


def _wd_entity(params):
    d = fetch('https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(dict(params, action='wbgetentities', format='json')),
              tries=3, wait=5)
    try:
        ents = (json.loads(d) if d else {}).get('entities') or {}
    except ValueError:
        return None
    for e in ents.values():
        if 'missing' not in e:
            return e
    return None


def _claim_id(e, prop):
    for c in ((e or {}).get('claims') or {}).get(prop) or []:
        v = ((c.get('mainsnak') or {}).get('datavalue') or {}).get('value')
        if isinstance(v, dict) and v.get('id'):
            return v['id']
        if isinstance(v, str):
            return v
    return None


def club_venue(club):
    """(stadium name, its Commons category) of a club named as its English Wikipedia article, e.g. "Celtic F.C."."""
    if club in _VENUE_CACHE:
        return _VENUE_CACHE[club]
    out = None
    try:
        e = _wd_entity({'sites': 'enwiki', 'titles': club, 'props': 'claims'})
        q = _claim_id(e, 'P115')
        v = _wd_entity({'ids': q, 'props': 'labels|claims', 'languages': 'en'}) if q else None
        name = (((v or {}).get('labels') or {}).get('en') or {}).get('value')
        if name:
            out = (name, _claim_id(v, 'P373') or name)
    except Exception as ex:  # noqa: BLE001  no venue: the story keeps waiting for its person
        print(f'  wikidata: {club}: {ex}', file=sys.stderr)
    _VENUE_CACHE[club] = out
    return out


def commons_category(title):
    """The Commons category (Wikidata P373) of an English Wikipedia article title, e.g. "Burao" -> "Burao"."""
    key = 'cat:' + title
    if key not in _VENUE_CACHE:
        try:
            _VENUE_CACHE[key] = _claim_id(_wd_entity({'sites': 'enwiki', 'titles': title, 'props': 'claims'}), 'P373')
        except Exception:  # noqa: BLE001
            _VENUE_CACHE[key] = None
    return _VENUE_CACHE[key]


def _venue_targets(n):
    H = n.get('imageHints') if isinstance(n.get('imageHints'), dict) else {}
    out, seen = [], set()

    def add(name, cat):
        f = fold(name)
        if f and f not in seen and len(f) >= 5:
            seen.add(f)
            VENUES.add(name)
            out.append((name, 'venue', ['cat:' + cat, name]))
    for p in H.get('places') or []:   # a stadium the news run named
        if any(w in fold(p).split() or w in fold(p) for w in VENUE_WORDS):
            add(p, p)
    for o in (H.get('orgs') or [])[:2]:   # the home ground of the story's club
        v = club_venue(o)
        if v:
            add(*v)
    return out[:3]


def _pick_subject(n, budget_s=90):
    """A real photo of the story's subject (club, then place) when no photo of its person is certain. Returns (cand, label)."""
    S = subjects(n)
    t0 = time.time()
    for name, kind, qs in _subject_targets(n, S):
        if time.time() - t0 > budget_s:
            break
        words = CLUB_WORDS if kind == 'club' else SCENE_WORDS
        cands = gather(S, qs, ['commons', 'openverse', 'flickr', 'dvids'])
        _, ranked = rank(n, cands)
        if kind == 'venue':
            goods = []
            for c in ranked:
                hard = [w for w in c.get('rejected') or [] if not w.startswith(SOFT_WHY)]
                title = fold(' '.join(str(c.get(k) or '') for k in ('title', 'alt')))
                if hard or any(w in title.split() for w in NOT_PHOTO + NOT_VENUE):
                    continue
                # a file of the stadium's own category, or one whose title names the whole stadium
                if str(c.get('query') or '').startswith('cat:') or re.search(r'\b' + re.escape(fold(name)) + r'\b', title):
                    goods.append(c)
            if goods:
                label = name if name in VENUES else ' '.join(w.capitalize() for w in name.split())
                ALTERNATES[n.get('id')] = [(c, label) for c in goods[1:6]]
                return goods[0], label
            continue
        goods = []
        for c in ranked:
            hard = [w for w in c.get('rejected') or [] if not w.startswith(SOFT_WHY)]
            if hard:
                continue
            title = fold(' '.join(str(c.get(k) or '') for k in ('title', 'alt')))
            # a file of the place's own Commons category needs only to be a scene (the category names the place)
            in_cat = kind == 'place' and str(c.get('query') or '').startswith('cat:')
            if (not in_cat and not _has(title, name)) or not any(w in title.split() for w in words) or any(w in title.split() for w in NOT_PHOTO):
                continue
            # a PLACE must be named in full: _has() lets two words of a name match (right for people), but "South West
            # State" then matched "A South West View of the City of New York" (14 Dec 2026, a published Somalia story)
            if kind == 'place' and ' ' in name and not re.search(r'\b' + re.escape(name) + r'\b', title):
                continue
            if name == 'washington' and not re.search(r'\bd\s*c\b|capitol|white house|district of columbia', title):
                continue   # never Washington state
            if kind == 'place' and not _recent(c):
                continue
            goods.append(c)
        if goods:
            # the next good photos of the same subject are kept too: the first one is often a copy of a photo another
            # story already uses, found only after the download (22 Dec 2026: the SODMA / UNICEF and the Nairobi traders
            # stories waited all day because only that one photo was ever tried)
            label = ' '.join(w.capitalize() for w in name.split())
            ALTERNATES[n.get('id')] = [(g, label) for g in goods[1:6]]
            return goods[0], label
    return None


PLACE_MAX_YEARS = 6


def _recent(c, now=None):
    """A photo of a PLACE must be a current view (owner's rule of 13 Dec 2026: "a correct, current photo"). A city
    changes: 29 Dec 2026 the rescue, once it skipped the Mogadishu photos other stories had used, reached a Mogadishu
    photo of 2011 for a story of 2026. Only a photo with a known date in the last PLACE_MAX_YEARS years is taken."""
    m = re.search(r'\b(19|20)\d\d\b', str(c.get('date') or ''))
    return bool(m) and int(m.group(0)) >= (now or datetime.now(EAT)).year - PLACE_MAX_YEARS


def _pick_real(n):
    """The story's person if certain, otherwise its subject (club / place). None when neither exists."""
    pick = _pick_certain(n)
    return pick or _pick_subject(n)


def _attach_real(n, by='image-rescue'):
    """Attach the story's person photo (or its organisation + place photo); when every one of those is refused after the
    download (a copy of another story's photo, too small), try the photos of its subject (club / place) as well.
    22 Dec 2026: the SODMA / UNICEF story waited all day: its only certain photo was a copy of another story's photo,
    and the subject photos were never tried because a first pick had been found."""
    nid, first = n['id'], _pick_certain(n)
    tried = set()
    if first:
        tried = {first[0].get('ref')} | {c.get('ref') for c, _ in ALTERNATES.get(nid) or []}
        try:
            return attach_pick(nid, first, by=by)
        except Exception as e:  # noqa: BLE001  the subject photos below are tried next
            last = e
    sub = _pick_subject(n)
    if sub and sub[0].get('ref') not in tried:
        ALTERNATES[nid] = [(c, lb) for c, lb in ALTERNATES.get(nid) or [] if c.get('ref') not in tried]
        return attach_pick(nid, sub, by=by)
    if first:
        raise last
    return None


def upgrade(days=2, limit=8, budget=420, dry=True):
    """Recent automatic stories that only have the category graphic: list certain-looking candidates with previews."""
    t0, done, tried = time.time(), [], 0
    os.makedirs(PREVIEWS, exist_ok=True)
    now = datetime.now(EAT)
    for n in sorted(articles(), key=lambda a: str(a.get('publishedAt') or ''), reverse=True):
        if time.time() - t0 > budget or tried >= limit:
            break
        if n.get('imageKind') != 'category' or n.get('by') not in ('claude', 'auto-sports', 'sports-writer', None):
            continue
        try:
            age = now - datetime.fromisoformat(str(n.get('publishedAt')))
        except ValueError:
            continue
        r = n.get('imageRights') or {}
        if age > timedelta(days=days) or (r.get('upgradeTriedAt') and now - datetime.fromisoformat(r['upgradeTriedAt']) < timedelta(hours=6)):
            continue
        tried += 1
        S = subjects(n)
        cands = gather(S, queries_for(S))
        S, ranked = rank(n, cands)
        pick = None
        for c in ranked:
            if c['score'] is None or c['score'] < AUTO_MIN:
                continue
            who = _sure(S, c, n.get('category'))
            if who:
                pick = (c, who)
                break
        p, cur = load(n['id'])
        if not pick:
            if not dry:
                cur['imageRights'] = dict(cur.get('imageRights') or {}, upgradeTriedAt=now_iso())
                save(p, cur)
            print(f"{n['id']}: no certain match, keeps the category graphic")
            continue
        c, who = pick
        name = ' '.join(w.capitalize() for w in who.split())
        print(f"{n['id']}: {c['ref']} ({c['score']:.2f}, {name})")
        for j, c2 in enumerate([x for x in ranked if x['score'] is not None and _sure(S, x, n.get('category'))][:3]):
            pv = os.path.join(PREVIEWS, f"{n['id'][:60]}-{j + 1}.jpg")
            ov = str(c2.get('ref') or '')
            m = re.match(r'https://upload\.wikimedia\.org/wikipedia/commons/(?:thumb/)?([0-9a-f])/([0-9a-f]{2})/([^/?]+)', str(c2.get('directUrl') or ''))
            src = (f'https://api.openverse.org/v1/images/{ov[10:]}/thumb/' if ov.startswith('openverse:') else
                   f'https://upload.wikimedia.org/wikipedia/commons/thumb/{m.group(1)}/{m.group(2)}/{m.group(3)}/400px-{m.group(3)}' if m else c2.get('directUrl'))
            ok = fetch(src, pv, tries=2, wait=3) if src else None
            print(f"    {j + 1}. {c2['ref']} | {c2.get('license')} | {(c2.get('author') or '')[:30]} | {(c2.get('title') or '')[:80]}" + (f"\n       preview: {pv}" if ok else ''))
        if dry:
            continue
        try:
            attach(n['id'], c, f'{name}, sawir hore', file_alts(name), 'illustrative', by='auto-upgrade')
            done.append(n['id'])
        except ValueError as e:
            cur['imageRights'] = dict(cur.get('imageRights') or {}, upgradeTriedAt=now_iso())
            save(p, cur)
            print(f"{n['id']}: {e}")
    print(f'upgrade: {len(done)} of {tried} stories got a real photo')
    return done


# ------------------------------------------------------------------------------------------------ command line
def _args(a):
    out, multi = {}, {}
    i = 0
    pos = []
    while i < len(a):
        if a[i].startswith('--'):
            k = a[i]
            if k in ('--attach', '--json', '--dry', '--no-search'):
                out[k] = True
                i += 1
                continue
            v = a[i + 1] if i + 1 < len(a) else ''
            multi.setdefault(k, []).append(v)
            out[k] = v
            i += 2
        else:
            pos.append(a[i])
            i += 1
    return pos, out, multi


def _alts(o):
    return {l: o.get('--alt-' + l) for l in ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru') if o.get('--alt-' + l)}


def main(a):
    pos, o, m = _args(a)
    if not pos:
        sys.exit(__doc__)
    cmd = pos[0]
    try:
        if cmd == 'search':
            prov = o.get('--provider', 'all')
            S = {'people': [], 'places': [], 'orgs': [], 'keywords': [], 'date': '', 'category': None, 'section': None}
            for q in pos[1:]:
                for c in gather(S, [q], None if prov == 'all' else [prov]):
                    st = status_of({'sourceType': c['sourceType'], 'pageUrl': c['pageUrl'], 'photographer': c.get('author'), 'license': c.get('license'), 'licenseUrl': c.get('licenseUrl')})
                    print(f"{c['ref']}\n    {c['provider']} | {st} | {c.get('license')} | {(c.get('author') or '')[:50]} | {c.get('width') or '?'} px | {c.get('date') or ''}\n    {(c.get('title') or '')[:90]} {(c.get('description') or '')[:120]}")
            print('providers:', json.dumps(providers_status()))
        elif cmd == 'find':
            nid = pos[1]
            _, n = load(nid)
            hints = {'people': m.get('--person', []), 'places': m.get('--place', []), 'orgs': m.get('--org', []), 'keywords': m.get('--keyword', [])}
            keep = {k: v for k, v in hints.items() if v}
            if keep and n.get('published') is not True and n.get('imageHints') != keep:
                n['imageHints'] = keep   # for the photo rescue (see subjects); never shown to readers (build_news drops it)
                save(os.path.join(NEWS, nid + '.json'), n)
            S = subjects(n, **hints)
            qs = queries_for(S, m.get('--query', []))
            print(f'{nid}: people={S["people"]} places={S["places"]} orgs={S["orgs"]}\n  queries={qs}')
            cands = gather(S, qs)
            S, ranked = rank(n, cands, tuple(m.get('--continuing', [])), o.get('--kind', 'illustrative'), **hints)
            for c in ranked[:15]:
                print(f"  {'OK %.2f' % c['score'] if c['score'] is not None else 'NO  '} {c['ref'][:70]} | {c.get('license')} | {(c.get('author') or '')[:30]}"
                      + (f"\n       rejected: {'; '.join(c['rejected'])}" if c['rejected'] else ''))
            best = next((c for c in ranked if c['score'] is not None), None)
            if o.get('--json'):
                print(json.dumps({'subjects': S, 'best': best and best['ref'], 'candidates': ranked[:15]}, ensure_ascii=False))
            if o.get('--attach'):
                if not o.get('--alt'):
                    sys.exit('--alt is required with --attach')
                if best:
                    attach(nid, best, o['--alt'], _alts(o), o.get('--kind', 'illustrative'), tuple(m.get('--continuing', [])))
                else:
                    print(f'{nid}: no accurate photo with usable rights was found')
                    fallback(nid, o.get('--reason'))
        elif cmd == 'attach':
            nid, ref = pos[1], pos[2]
            if not o.get('--alt'):
                sys.exit('--alt is required')
            c = resolve(ref, o)
            _, n = load(nid)
            hints = {'people': m.get('--person', []), 'places': m.get('--place', []), 'orgs': m.get('--org', [])}
            _, ranked = rank(n, [c], tuple(m.get('--continuing', [])), o.get('--kind', 'illustrative'), **hints)
            c = ranked[0]
            hard = [w for w in c['rejected'] if not w.startswith(('weak relevance', 'score'))]
            if hard:
                sys.exit(f'{ref}: not used: ' + '; '.join(hard))
            if c['rejected']:
                print(f"{ref}: note: {'; '.join(c['rejected'])} (attached because it was chosen by name)")
            try:
                attach(nid, c, o['--alt'], _alts(o), o.get('--kind', 'illustrative'), tuple(m.get('--continuing', [])), by=o.get('--by', 'news-task'))
            except ValueError as e:
                # the right photo was chosen but this machine could not download it (Wikimedia HTTP 429): keep the choice
                # IN the article ("imagePlan"), so GitHub's runner (tools/image_system.py plan) downloads, brands and
                # publishes it; the story stays a draft until then (14 Dec 2026: 9 stories of the 03:08 run waited)
                if 'download failed' not in str(e) or not str(ref).startswith('File:'):
                    raise
                p2, n2 = load(nid)
                if n2.get('published') is not False:
                    raise
                pl = n2.get('imagePlan') or {}
                titles = [t for t in (pl.get('titles') or []) if t != ref] + [ref]
                n2['imagePlan'] = {'titles': titles, 'alt': o['--alt'], 'alts': _alts(o) or {}, 'kind': o.get('--kind', 'illustrative'),
                                   'by': o.get('--by', 'news-task')}
                n2['imagePending'] = True
                save(p2, n2)
                print(f'{nid}: {ref}: download failed here; kept in the article for the photo plan (GitHub downloads and publishes it)')
        elif cmd == 'fallback':
            fallback(pos[1], o.get('--reason'))
        elif cmd == 'rescue':
            rescue(int(o.get('--limit', 10)), int(o.get('--budget', 300)), o.get('--state'), retry_hours=float(o.get('--retry-hours', 2)), cards=bool(o.get('--cards')))
        elif cmd == 'card':
            for nid in pos[1:]:
                out = card_publish(nid, publish=not o.get('--draft'))
                print(f'{nid}: {out["image"]}' + (' (published)' if out.get('published') else ''))
        elif cmd == 'photos-backlog':
            # drafts already waiting (any age): a real photo of the person or subject first; the card only with --cards
            t0, lim, budget = time.time(), int(o.get('--limit', 100)), int(o.get('--budget', 1500))
            st = _json(o.get('--state'), {}) if o.get('--state') else {}
            ids = [n['id'] for n in sorted(articles(include_trash=False), key=lambda a: str(a.get('publishedAt') or ''), reverse=True)
                   if _card_backlog_ok(n) and time.time() - float(st.get(n['id']) or 0) > 48 * 3600]   # each draft retried every 2 days
            print(f'{len(ids)} drafts wait only for a photo')
            got = card = none = 0
            for nid in ids[:lim]:
                if time.time() - t0 > budget:
                    break
                _, n = load(nid)
                st[nid] = time.time()
                if o.get('--dry'):
                    try:
                        pick = _pick_real(n)
                    except Exception as e:  # noqa: BLE001
                        pick = None
                        print(f'{nid}: search failed: {e}')
                    print(('FOUND ' + pick[1] + ' | ' + str(pick[0].get('title'))[:80] + ' | ' + str(pick[0].get('pageUrl'))) if pick else 'NONE ', '|', n.get('title', '')[:90])
                    continue
                try:
                    # the person photo and its alternates, then the subject photos (22 Dec 2026: one refused copy no
                    # longer leaves the story waiting)
                    if _attach_real(n, by='image-backlog'):
                        p2, out = load(nid)
                        _went_live(out, n)
                        out['published'] = True
                        for k in ('heldBy', 'heldAt', 'imagePending', 'imageNote'):
                            out.pop(k, None)
                        save(p2, out)
                        got += 1
                        print(f'rescued {nid}: {out["image"]} (real photo)')
                        continue
                except Exception as e:  # noqa: BLE001
                    print(f'{nid}: {e}')
                if o.get('--cards'):
                    card_publish(nid)
                    card += 1
                    print(f'rescued {nid}: Wartabiye TV card')
                else:
                    none += 1
            if o.get('--state'):
                json.dump(st, open(o['--state'], 'w'))
            print(f'photos-backlog: {got} real photos, {card} cards, {none} still waiting')
        elif cmd == 'plan':
            run_plan(int(o.get('--budget', 900)))
        elif cmd == 'cards-backlog':
            ids = [n['id'] for n in articles(include_trash=False) if _card_backlog_ok(n)]
            print(f'{len(ids)} drafts wait only for a photo')
            for nid in ids[:int(o.get('--limit', 500))]:
                if o.get('--dry'):
                    print('would card', nid)
                    continue
                try:
                    out = card_publish(nid)
                    print(f'rescued {nid}: {out["image"]} (Wartabiye TV card)')
                except Exception as e:  # noqa: BLE001
                    print(f'{nid}: card not made: {e}')
        elif cmd == 'enforce':
            enforce(not o.get('--no-search'), int(o.get('--limit', 40)), int(o.get('--budget', 900)))
        elif cmd in ('approve', 'reject'):
            p, n = load(pos[1])
            r = dict(record(n) or {})
            if cmd == 'approve':
                r.update({'approval': 'approved', 'approvedAt': now_iso()})
                n['imageRights'] = {k: v for k, v in r.items() if k != 'attribution'}
                save(p, n)
            else:
                n['imageRights'] = dict(n.get('imageRights') or {}, history=_history(n, 'rejected', {'reason': o.get('--reason')}))
                save(p, n)
                fallback(pos[1], o.get('--reason') or 'sawirkii hore waa la diiday')
            print(pos[1], cmd + 'd')
        elif cmd == 'record':
            _, n = load(pos[1])
            print(json.dumps(record(n), ensure_ascii=False, indent=2))
        elif cmd == 'registry':
            r = build_registry()
            print(f"image registry: {len(r['images'])} photos")
        elif cmd == 'audit':
            r = audit()
            print(f"image report: {r['counts']} flagged={r['flagged']}")
        elif cmd in ('candidates', 'upgrade'):
            upgrade(int(o.get('--days', 2)), int(o.get('--limit', 12)), int(o.get('--budget', 600)), True)
        elif cmd == 'stamp-new':
            stamp_new(int(o.get('--days', STAMP_DAYS)), int(o['--limit']) if o.get('--limit') else None)
        elif cmd == 'providers':
            print(json.dumps(providers_status(), indent=2))
        else:
            sys.exit(__doc__)
    except IndexError:
        sys.exit('missing argument for "' + cmd + '": see the usage at the top of tools/image_system.py')
    except ValueError as e:
        sys.exit(str(e))


if __name__ == '__main__':
    main(sys.argv[1:])
