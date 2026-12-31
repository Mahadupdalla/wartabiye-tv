"""Build data/news.json (what the public page reads) from the editable sources:
data/news/<id>.json (one file per article; the admin dashboard and the daily task write these)
and data/status.json (last automatic run). Articles with "published": false are drafts and are left out.
Translations ("en", "ar", "fr", "nl", "it", "de", "tr", "es", "zh", "ru") are kept; a machine translation ("status": "auto") whose text was edited
afterwards in /admin/ is published as "manual", so the page no longer labels it as machine-translated."""
import json, os, glob, datetime, sys
from translations import LANGS, text_hash, has
import attribution
import image_system
import live_blog

try:
    LOGO_IN_PHOTO = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'logo-in-photo.json'), encoding='utf-8')).get('images') or [])
except (OSError, ValueError):
    LOGO_IN_PHOTO = set()


def is_animated(path):
    try:
        from PIL import Image
        with Image.open(path) as im:
            return getattr(im, 'n_frames', 1) > 1
    except Exception:
        return False


PHOTO_RULE_FROM = '2026-11-02'  # articles before this date were published under the old rule (placeholder allowed)

# The old article disclaimer box (removed by the owner on 13 November 2026; articles now show only a small
# "Waxaa daabacay Wartabiye TV" byline). If a writer ever pastes that notice into an article's text or a translation,
# the paragraph is dropped here so it can never come back on the public site. The article file itself is not changed.
OLD_DISCLAIMERS = (
    'Warkan wuxuu ku salaysan yahay warbixino ay hore u baahiyeen warbaahin kale',
    'This story is based on reports first published by other media',
    'يستند هذا الخبر إلى تقارير نشرتها وسائل إعلام أخرى',
    'Cette information s’appuie sur des reportages publiés d’abord par d’autres médias',
    'Dit bericht is gebaseerd op berichtgeving die eerst door andere media werd gepubliceerd',
    'Questa notizia si basa su servizi pubblicati per primi da altri media',
    'Diese Meldung beruht auf Berichten, die zuerst von anderen Medien veröffentlicht wurden',
    'Bu haber, ilk olarak başka medya kuruluşlarının yayımladığı haberlere dayanmaktadır',
    'Esta noticia se basa en informaciones publicadas primero por otros medios',
)


def drop_disclaimer(text):
    if not isinstance(text, str) or not any(d in text for d in OLD_DISCLAIMERS):
        return text
    paras = [p for p in text.split('\n') if not any(d in p for d in OLD_DISCLAIMERS)]
    return '\n'.join(paras).strip()


def result_card(n):
    # automatic match-result report (tools/sports_results.py): its picture is the result card (crests + score) drawn by
    # the page from the "result" block, so it needs no photo file and no photo licence
    r = n.get('result')
    return n.get('by') == 'auto-results' and isinstance(r, dict) and isinstance(r.get('score'), dict) and isinstance(r.get('home'), dict) and isinstance(r.get('away'), dict)


def needs_photo(n):
    # NO IMAGE, NO PUBLICATION (owner's rule of 21 Nov 2026): every article, old or new, automatic or written in /admin/,
    # needs a valid featured photo; only the automatic match-result cards draw their own picture (crests + score)
    return not result_card(n)


def image_ok(n):
    # its own photo file (tools/image_system.py image_problem: saved under img/, real picture content, not empty, not a
    # remote link); the WARTABIYE TV category graphic (img/category/) no longer counts as an article image
    return image_system.image_problem(n, root) is None
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Banned addresses (tools/east_africa.py EXCLUDED_SITES; empty since the owner lifted the Somalia ban on 8 Nov 2026):
# a NEW automatic article from one is not published. The owner's own articles are never touched.
import east_africa
try: ARCHIVED = set(json.load(open(os.path.join(root, east_africa.ARCHIVE), encoding='utf-8'))['ids'])
except Exception: ARCHIVED = None
# Public match results (owner's decision, 9 Nov 2026): while /admin/ → Bogga → "Ciyaaraha Toos" (sections.liveSports) is
# off, the automatic match-result reports (tools/sports_results.py) stay INTERNAL: their files and verified match data
# are kept in data/news/ (and in /admin/), but they are not published as results-only cards. Sports news is unaffected.
try: RESULTS_PUBLIC = json.load(open(os.path.join(root, 'data', 'site.json'), encoding='utf-8')).get('sections', {}).get('liveSports', True) is not False
except Exception: RESULTS_PUBLIC = True
news, pending, internal = [], [], 0
attribution_cache = attribution.ApplyCache(LANGS)
for f in sorted(glob.glob(os.path.join(root, 'data', 'news', '*.json'))):
    n = json.load(open(f, encoding='utf-8'))
    n['id'] = os.path.basename(f)[:-5]
    if n.get('published', True) is False:
        continue
    if result_card(n) and not RESULTS_PUBLIC:
        internal += 1
        continue
    why = east_africa.blocked_article(n, ARCHIVED) if ARCHIVED is not None else None
    if why:
        print(f"{n['id']}: not published, {why}")
        continue
    # photo rule: an automatic article from the photo-rule date on is only published with its own image file;
    # otherwise it stays a draft in /admin/ under "Sugaya sawir" until the owner adds a photo
    if needs_photo(n) and not image_ok(n):
        print(f"{n['id']}: not published, {image_system.image_problem(n, root)} (Sugaya sawir: add a photo in /admin/)")
        pending.append(n['id'])
        continue
    if n.get('image') and n['image'].startswith('/'):
        n['image'] = n['image'].lstrip('/')
    # a photo saved without a description (13 Dec 2026: two articles from the full editor stopped EVERY publication for
    # a day): the headline describes the story's photo well enough for readers and Google, so it is used instead
    # an owner article posted with only headline, text, photo and category: the summary is the text's opening sentence
    if not str(n.get('summary') or '').strip() and str(n.get('body') or '').strip():
        import re as _re
        _p = next((x.strip() for x in _re.split(r'\n{2,}', n['body']) if x.strip() and not x.strip().startswith('## ')), '')
        _out = ''
        for _s in _re.findall(r'[^.!?]+[.!?]+["”’]?\s*|[^.!?]+$', _p) or [_p]:
            if len(_out) >= 120 and _out: break
            _out += _s
        _out = _out.strip()
        n['summary'] = (_out[:317].rsplit(' ', 1)[0] + '…') if len(_out) > 320 else _out
    if n.get('image') and not str(n.get('imageAlt') or '').strip() and str(n.get('title') or '').strip():
        n['imageAlt'] = n['title'].strip()
    # Rule: no article goes public without its own photo. An article without a photo file (or whose photo is
    # missing) stays pending for review in /admin/ ("Sugaya sawir") until a legal, relevant photo is added.
    if not result_card(n) and (not n.get('image') or not os.path.isfile(os.path.join(root, n['image']))):
        pending.append(n['id']); continue
    # small card image made by tools/make_thumbs.py (publish workflow); cards fall back to the full image without it
    n.pop('thumb', None)
    # animated photo (a moving result graphic, 22 Nov 2026): the article page shows the full moving file on every
    # screen size (the small card image stays a still); a translation may carry its own photo ("image" in n[<lang>])
    n.pop('imageAnimated', None)
    if n.get('image') and is_animated(os.path.join(root, n['image'])):
        n['imageAnimated'] = True
    for lang in LANGS:
        t = n.get(lang)
        if isinstance(t, dict) and t.get('image'):
            li = str(t['image']).lstrip('/')
            if li.startswith('img/') and os.path.isfile(os.path.join(root, li)):
                t['image'] = li
            else:
                t.pop('image', None)
    if n.get('image'):
        t = os.path.join(os.path.dirname(n['image']), 'w480', os.path.splitext(os.path.basename(n['image']))[0] + '.webp')
        if os.path.isfile(os.path.join(root, t)):
            n['thumb'] = t
        # the lighter 960px copy of a heavy photo (tools/make_thumbs.py) for the big pictures (top story, article photo)
        t = os.path.join(os.path.dirname(n['image']), 'w960', os.path.splitext(os.path.basename(n['image']))[0] + '.webp')
        if os.path.isfile(os.path.join(root, t)):
            n['large'] = t
        # the 720px copy of a recent photo (tools/make_thumbs.py): what a phone picks for a card
        t = os.path.join(os.path.dirname(n['image']), 'w720', os.path.splitext(os.path.basename(n['image']))[0] + '.webp')
        if os.path.isfile(os.path.join(root, t)):
            n['mid'] = t
    # image record (tools/image_system.py): readers get only the credit facts (source, photographer, licence, link,
    # status); the internal record (match score, history, approval) and the editors' photo notes stay in /admin/
    rec = image_system.record(n)
    n.pop('imageRights', None)
    n.pop('imageNote', None)
    n.pop('imageHints', None)
    n.pop('imagePlan', None)   # photo chosen but not downloaded yet (tools/image_system.py plan); internal only   # names the photo search uses (tools/image_system.py find); internal only
    if rec:
        n['imageInfo'] = image_system.public(rec)
    # (28 Dec 2026) the site and the app show the small Wartabiye TV logo over every news photo (site.css .ph.wm), except
    # over a photo whose file still carries the older logo badge: "logoIn" tells them (also in the lite index). The badge
    # strip was cut off the stamped photos on 28 Dec 2026 (imageRights.logo = "overlay"); a few could not be cut.
    if n.get('image') and (((rec or {}).get('modified') and (rec or {}).get('logo') != 'overlay') or n['image'] in LOGO_IN_PHOTO):
        n['logoIn'] = True
        if n['image'] in LOGO_IN_PHOTO and isinstance(n.get('imageInfo'), dict):   # the caption says so (CC BY: changes made)
            n['imageInfo']['modified'] = 'Wartabiye TV logo added'
    for lang in LANGS:
        if not has(n, lang):
            n.pop(lang, None); continue
        t = dict(n[lang]); h = t.pop('hash', None)
        if t.get('status') != 'manual':
            t['status'] = 'auto' if h and h == text_hash(t) else 'manual'
        for k in ('title', 'summary', 'body'):
            if k in t:
                t[k] = drop_disclaimer(t[k])
        n[lang] = t
    for k in ('summary', 'body'):
        if k in n:
            n[k] = drop_disclaimer(n[k])
    # editorial attribution (owner's spec, 19 Nov 2026; tools/attribution.py): citation phrases that only name another
    # outlet ("Sida ay werisay Hiiraan Online, …") leave the public text, and the outlets are credited once in the
    # article's editorial footer ("credit"). Only data/news.json changes: the article file keeps its original text.
    attribution_cache.apply(n, LANGS)
    # War toos ah (tools/live_blog.py): updates cleaned and sorted newest first, "lastAt" and "updatedAt" set
    live_blog.normalize(n, root)
    # regional stories written before 8 Nov 2026 have no "country": derive it from the headline (or the outlet's home
    # country) so the Somalia page (#soomaaliya) lists them too; only data/news.json changes, never the article file
    if (n.get('section') or 'somalia') == 'somalia' and not n.get('country') and n.get('region') != 'east-africa-wide':
        c = east_africa.country({'title': n.get('originalTitle') or n.get('title'), 'description': n.get('summary')}, 1)
        if c and c != 'ea': n['country'] = c
    news.append(n)
news.sort(key=lambda x: x.get('publishedAt') or '', reverse=True)
attribution_cache.finish()
# adverts: data/ads/<id>.json (edited in /admin/) -> data/ads.json; paused and expired ones are left out
ads = []
for f in sorted(glob.glob(os.path.join(root, 'data', 'ads', '*.json'))):
    a = json.load(open(f, encoding='utf-8'))
    a['id'] = os.path.basename(f)[:-5]
    if a.get('active') is False:
        continue
    if a.get('end') and str(a['end'])[:10] < datetime.date.today().isoformat():
        continue
    if a.get('image') and str(a['image']).startswith('/'):
        a['image'] = a['image'].lstrip('/')
    ads.append({k: v for k, v in a.items() if k in ('id', 'title', 'advertiser', 'text', 'positions', 'image', 'imageAlt', 'link', 'video', 'videoFile', 'poster', 'share', 'voice', 'start', 'end', 'active', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru')})
ads_path = os.path.join(root, 'data', 'ads.json')
ads_out = {'ads': ads}
old_ads = json.load(open(ads_path, encoding='utf-8')) if os.path.exists(ads_path) else None
if old_ads != ads_out:
    json.dump(ads_out, open(ads_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(ads)} active adverts -> data/ads.json')

# videos: data/videos/<id>.json (edited in /admin/ "Muuqaalada") -> data/videos.json; drafts are left out.
# Only a player from an authorised provider (YouTube, Vimeo, Dailymotion, Facebook, Cloudflare Stream, HLS) or a
# .mp4/.webm file that Wartabiye TV may publish is accepted (tools/media_rules.py).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from media_rules import provider as _provider, parse_time as _ptime  # noqa: E402
videos = []
for f in sorted(glob.glob(os.path.join(root, 'data', 'videos', '*.json'))):
    v = json.load(open(f, encoding='utf-8'))
    v['id'] = os.path.basename(f)[:-5]
    if v.get('published') is False:
        continue
    # "publishAt" (scheduled): the site shows the video from that moment on (assets/media.js); its page is built then
    if _ptime(v.get('publishAt')) and _ptime(v['publishAt']) > datetime.datetime.now(datetime.timezone.utc):
        print(f"{v['id']}: video scheduled for {v['publishAt']}")
    links = [v.get('youtube'), v.get('embed'), v.get('file')]
    if not any(_provider(u)[0] for u in links):
        print(f"{v['id']}: video skipped (needs a YouTube/Vimeo/Dailymotion/Facebook/Cloudflare link or an .mp4/.webm file)")
        continue
    if v.get('tags') and isinstance(v['tags'], str):
        v['tags'] = [t.strip() for t in v['tags'].split(',') if t.strip()]
    videos.append({k: v[k] for k in ('id', 'title', 'summary', 'body', 'kind', 'language', 'featured', 'tags', 'youtube', 'embed', 'file',
                                       'thumbnail', 'thumbnailAlt', 'duration', 'publishedAt', 'publishAt', 'updatedAt', 'source', 'sourceUrl', 'credit',
                                       'license', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru') if v.get(k) not in (None, '', [], False)})
videos.sort(key=lambda x: x.get('publishedAt') or '', reverse=True)
vpath = os.path.join(root, 'data', 'videos.json')
vout = {'videos': videos}
if not os.path.exists(vpath) or json.load(open(vpath, encoding='utf-8')) != vout:
    json.dump(vout, open(vpath, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(videos)} videos -> data/videos.json')

if internal:
    print(f'{internal} match-result report(s) kept internal (public results are off: site.json sections.liveSports)')
if pending:
    print(f'{len(pending)} article(s) waiting for a photo, not published: ' + ', '.join(pending))

status = {}
p = os.path.join(root, 'data', 'status.json')
if os.path.exists(p):
    status = json.load(open(p, encoding='utf-8'))
out = {'lastRunAt': status.get('lastRunAt'), 'lastSuccessAt': status.get('lastSuccessAt') or status.get('lastRunAt'), 'lastRunNote': status.get('lastRunNote'), 'news': news}
dst = os.path.join(root, 'data', 'news.json')


# only the article page uses these (it loads the full data/news.json)
LITE_DROP = ('body', 'alsoReportedBy', 'originalTitle', 'verification', 'imageSourceUrl', 'imageInfo')


def lite_item(o):
    """The same article without its full text (in every language): enough for every list, card and the ticker."""
    o = {k: v for k, v in o.items() if k not in LITE_DROP}
    if isinstance(o.get('live'), dict):  # the lists carry only the live summary; the updates come with the article
        o['live'] = live_blog.lite(o['live'])
    for lang in LANGS:
        if isinstance(o.get(lang), dict):
            o[lang] = {k: v for k, v in o[lang].items() if k != 'body'}
    return o


# data/news-lite.json: what the pages load first (a small fraction of news.json), so the lists show at once even on a
# slow phone connection; the full texts come from data/news.json only when an article is opened in the page
lite_path = os.path.join(root, 'data', 'news-lite.json')
# only a fallback since data/lite/ (17 Nov 2026): the newest LITE_MAX articles, so this file can never grow past GitHub's limit
LITE_MAX = 1500
lite_txt = json.dumps({**out, 'news': [lite_item(o) for o in news[:LITE_MAX]]}, ensure_ascii=False, separators=(',', ':'))
if not os.path.exists(lite_path) or open(lite_path, encoding='utf-8').read() != lite_txt:
    open(lite_path, 'w', encoding='utf-8').write(lite_txt)
    print(f'{len(news)} published articles -> data/news-lite.json')

# Language switching on phones (17 Nov 2026): the page no longer downloads every language at once.
#   data/lite/so.json      the lists in Somali (no translations), loaded first on every page, with "ver"
#   data/lite/<lang>.json  {"ver", "t": {id: translated title/summary}}: one language, loaded only when a visitor
#                          reads in that language (and cached by the browser until the next publication changes "ver")
#   data/story/<id>.json   one article with its full text in every language: an article page loads only this file
#                          (instead of the whole data/news.json) when the reader switches language or opens a story
# data/news-lite.json and data/news.json stay as they are (older pages, the app, the checks).
import hashlib


def put(path, txt):
    if os.path.exists(path) and open(path, encoding='utf-8').read() == txt:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write(txt)
    return True


def compact(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))


lite_news = [lite_item(o) for o in news]
ver = hashlib.sha1(compact(lite_news).encode('utf-8')).hexdigest()[:10]
# Lighter pages on phones (7 Dec 2026): the list file data/lite/so.json leaves out what only an opened article shows
# (the source credit, photo licence and credit, and the editors' bookkeeping); the article loads those from
# data/story/<id>.json. That made the file loaded on every page about 40% smaller.
LIST_DROP = ('credit', 'sources', 'sourceUrl', 'sourceRights', 'lengthNote', 'discoveredAt', 'verifiedAt', 'imageLicense',
             'imageCredit', 'worldSource', 'attribution', 'attributionRequired')
put(os.path.join(root, 'data', 'lite', 'so.json'), compact({**{k: out[k] for k in out if k != 'news'}, 'ver': ver, 'news': [{k: v for k, v in o.items() if k not in LANGS and k not in LIST_DROP} for o in lite_news]}))
# data/lite/ver.json: the publication's "ver" only (a few bytes). The page asks for it fresh every time, then loads
# data/lite/so.json?v=<ver>, which the browser keeps until the next publication instead of downloading it again on
# every page a reader opens.
put(os.path.join(root, 'data', 'lite', 'ver.json'), compact({'ver': ver}))
for lang in LANGS:
    put(os.path.join(root, 'data', 'lite', lang + '.json'), compact({'ver': ver, 't': {o['id']: o[lang] for o in lite_news if o.get('id') and isinstance(o.get(lang), dict)}}))

# Faster first page on phones (22 Dec 2026): data/lite/so.json holds every story ever published (3,000+, about 550 KB
# compressed) and a phone had to download and read all of it, plus the reader's language file, before the news showed.
# data/lite/top/so.json and data/lite/top/<lang>.json hold only what the home, section and article pages show: every
# story of the last TOP_DAYS days (the 24-hour, 72-hour and 7-day "most read" windows) plus the TOP_PER newest of each
# section, in Somali and in every language, plus the editor's picks. They also carry the counts the full list would give
# (categories, sections, total), so the menus and "N not translated yet" notes stay right. The full files above are
# loaded only when a reader opens search, a category, the archive, a topic or their saved stories (assets/app.js).
TOP_DAYS, TOP_PER = 8, 60


def sec_of(o):
    s = o.get('section')
    if s in ('sports', 'world', 'somalia'):
        return s
    return {'Ciyaaraha': 'sports', 'Adduunka': 'world'}.get(o.get('category'), 'somalia')


def hubs_of(o):
    s = sec_of(o)
    return [s, 'soomaaliya'] if s == 'somalia' and o.get('country') == 'so' else [s]


def has_tr(o, lang):
    t = o.get(lang)
    return isinstance(t, dict) and isinstance(t.get('title'), str) and bool(t['title'].strip())


def counts(lst):
    cnt, hub = {}, {}
    for o in lst:
        if o.get('category'):
            cnt[o['category']] = cnt.get(o['category'], 0) + 1
        for h in hubs_of(o):
            hub[h] = hub.get(h, 0) + 1
    return {'n': len(lst), 'cnt': cnt, 'hub': hub}


def top_ids():
    from datetime import datetime, timedelta
    keep = set()
    try:
        newest = max(datetime.fromisoformat(o['publishedAt']) for o in lite_news if o.get('publishedAt'))
        since = (newest - timedelta(days=TOP_DAYS)).isoformat()
    except Exception:
        newest, since = None, ''
    for o in lite_news:
        if o.get('pinned') is True or (since and str(o.get('publishedAt') or '') >= since):
            keep.add(o['id'])
    try:
        site = json.load(open(os.path.join(root, 'data', 'site.json'), encoding='utf-8'))
    except Exception:
        site = {}
    for k in ('featured', 'trending'):
        for f in site.get(k) or []:
            i = f if isinstance(f, str) else (f or {}).get('article')
            if i:
                keep.add(i)
    for lang in ['so'] + list(LANGS):
        seen = {}
        for o in lite_news:  # newest first
            if lang != 'so' and not has_tr(o, lang):
                continue
            for h in hubs_of(o):
                if seen.get(h, 0) < TOP_PER:
                    seen[h] = seen.get(h, 0) + 1
                    keep.add(o['id'])
    return keep, since


top_keep, top_since = top_ids()
top_news = [o for o in lite_news if o.get('id') in top_keep]
put(os.path.join(root, 'data', 'lite', 'top', 'so.json'), compact({**{k: out[k] for k in out if k != 'news'}, 'ver': ver, 'top': True, 'since': top_since, **counts(lite_news), 'news': [{k: v for k, v in o.items() if k not in LANGS and k not in LIST_DROP} for o in top_news]}))
for lang in LANGS:
    put(os.path.join(root, 'data', 'lite', 'top', lang + '.json'), compact({'ver': ver, **counts([o for o in lite_news if has_tr(o, lang)]), 't': {o['id']: o[lang] for o in top_news if o.get('id') and isinstance(o.get(lang), dict)}}))
story_dir = os.path.join(root, 'data', 'story')
ids = set()
for o in news:
    if o.get('id'):
        ids.add(o['id'] + '.json')
        put(os.path.join(story_dir, o['id'] + '.json'), compact(o))
for f in os.listdir(story_dir) if os.path.isdir(story_dir) else []:
    if f.endswith('.json') and f not in ids:
        os.remove(os.path.join(story_dir, f))
print(f'data/lite (ver {ver}) and data/story ({len(ids)} articles) up to date')

try:
    r = attribution.report(news)
    print(f"attribution: {r['counts']} ({r['needsReview']} to review in /admin/)")
except Exception as e:  # the report is for /admin/ only: never block a publication
    print('attribution report skipped:', e)

# data/news.json is the small index and the full articles are in data/news-parts/<10 days>.json (tools/news_store.py,
# 22 Dec 2026: the single file had reached 50 MB, GitHub's limit is 100 MB). Files are kept untouched when nothing
# changed, so rebuilding never makes an empty commit.
import news_store
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).isoformat(timespec='seconds')
if not news_store.write(out, root, now):
    print(f'{len(news)} published articles, data/news.json unchanged')
    raise SystemExit(0)
print(f'{len(news)} published articles -> data/news.json (index) + {news_store.PARTS_DIR}/')
