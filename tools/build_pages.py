"""Build search-engine friendly pages from index.html. Run after tools/build_news.py (publish.yml does, after every save).

Everything Google needs is in the HTML itself, so search engines do not depend on JavaScript to see the news:
- index.html (homepage): the top headlines, the newest Somalia & East Africa stories, World and Sports blocks and the
  footer links are written into the page as real <a href="war/<id>.html"> links (between <!--pre:…--> markers).
  assets/app.js draws the same page again when it starts, so visitors see no difference.
- war/<id>.html: one page per published article: unique <title>, description, canonical link, Open Graph / X tags,
  NewsArticle + BreadcrumbList structured data and the whole article in the HTML: breadcrumbs, headline, visible
  publication (and update) date, photo with alt text and credit, full text and related-article links.
  Pages of deleted or unpublished articles are removed.
- <lang>/war/<id>.html: a translated article page, only for translations allowed by data/seo.json "translatedPages"
  ("reviewed" = only translations the owner wrote or corrected in /admin/ (status "manual"), "all" = every complete
  translation, "off" = none). With "translatedPagesAllSince" (an ISO date), every complete translation of an article
  published on or after that date gets its own page too, while older articles keep the "reviewed" rule (so Google News
  can show new stories in all 9 languages without a flood of thousands of old pages at once).
  Each one has its own language, canonical and hreflang links to the other versions.
  Untranslated or out-of-date translations are never published as their own page.
- <section>/index.html (Soomaaliya, Bariga Afrika, Caalamka, Ciyaaraha, LIVE …, About, Contact, policies) and
  qayb/<category>/index.html, with the newest stories of that section as real links.
- kaydka/index.html: the archive, every published article by day (an HTML sitemap for readers and crawlers).
- sitemap.xml (every public page, real modification times, photos, language alternates), news-sitemap.xml (Google
  News: only articles published in the last 48 hours; Somali, plus news-sitemap-<lang>.xml for each translation) and rss.xml (newest 30 articles).
Dates are never invented: every date comes from the article's own publishedAt / updatedAt."""
import json, os, glob, html, datetime, re, sys, subprocess
from email.utils import format_datetime
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_URL = 'https://www.wartabiyetv.com/'
esc = lambda s: html.escape(str(s or ''), quote=True)
EAT = datetime.timezone(datetime.timedelta(hours=3))
LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru')

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import live_blog  # noqa: E402  War toos ah: live updates pages (data/news/<id>.json "live")
import topics as TOP  # noqa: E402  topic and city pages (wararka/<slug>/) for Somali searches
import build_min  # noqa: E402  minified JS/CSS for visitors (assets/min/, made by tools/build_min.py at every publish)
# the template always starts from the readable assets; write() points each page at the up-to-date minified copies
tpl = build_min.unrewrite(open(os.path.join(root, 'index.html'), encoding='utf-8').read())
# the publication "ver" (data/lite/ver.json, made by tools/build_news.py) goes into the homepage and the section pages only
# (WT_V0 in the small script in <head>), so their lists load at once; article pages keep asking data/lite/ver.json first, so
# they do not all change at every publication
tpl = re.sub(r'window\.WT_V0=(\'[^\']*\'|"[^"]*")', "window.WT_V0=''", tpl, count=1)
try:
    VER = str(json.load(open(os.path.join(root, 'data', 'lite', 'ver.json'), encoding='utf-8')).get('ver') or '')
except Exception:
    VER = ''


def with_ver(page):
    return page.replace("window.WT_V0=''", 'window.WT_V0=' + json.dumps(VER), 1) if re.fullmatch(r'[A-Za-z0-9_-]{4,64}', VER) else page
a, b = tpl.index('<!--seo-->'), tpl.index('<!--/seo-->') + len('<!--/seo-->')
assert '<!--story-->' in tpl, 'story marker missing in index.html'
REGIONS = ('mosaic', 'list', 'blocks', 'ftrend', 'fcats', 'tick')


def region(page, name, content=''):
    s, e = f'<!--pre:{name}-->', f'<!--/pre:{name}-->'
    i, j = page.find(s), page.find(e)
    assert i >= 0 and j > i, f'{s} marker missing in index.html'
    return page[:i + len(s)] + content + page[j:]


for _r in REGIONS:  # the template itself never carries the previous build's homepage content
    tpl = region(tpl, _r)
tpl = tpl.replace('id="mosaicHead">', 'id="mosaicHead" hidden>', 1)
tpl = re.sub(r'<h2 id="listTitle"[^>]*>.*?</h2>', '<h2 id="listTitle" data-i18n="latest">Wararka cusub</h2>', tpl, count=1)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_adsense  # noqa: E402  Google AdSense Auto ads per kind of page (data/adsense.json; off without a publisher ID)
ADSENSE = build_adsense.load()
import news_store
news = news_store.load(root)['news']
pages = json.load(open(os.path.join(root, 'data', 'pages.json'), encoding='utf-8'))
try:
    SEO = json.load(open(os.path.join(root, 'data', 'seo.json'), encoding='utf-8'))
except Exception:
    SEO = {}
TR_MODE = SEO.get('translatedPages', 'reviewed')
TR_ALL_SINCE = str(SEO.get('translatedPagesAllSince') or '')
NEWS_HOURS = int(SEO.get('newsSitemapHours') or 48)
try:
    SITE = json.load(open(os.path.join(root, 'data', 'site.json'), encoding='utf-8'))
except Exception:
    SITE = {}
LOGO = SITE_URL + 'img/logo.png'
# (23 Dec 2026) wide 1200x630 picture for link previews: Facebook and WhatsApp show a big card for it, while the square logo only gets a small thumbnail
SHARE = SITE_URL + 'img/share/wartabiye-share.jpg'
ORG_ID = SITE_URL + '#organization'
# the official social profiles (data/site.json "social", editable in /admin/), so search engines and AI assistants
# connect the website, YouTube, Facebook and TikTok to one organisation
SAME_AS = [u for u in ((SITE.get('social') or {}).get(k) for k in ('facebook', 'youtube', 'tiktok', 'x', 'twitter', 'instagram', 'whatsapp', 'telegram'))
           if isinstance(u, str) and u.startswith('https://')] or [
           'https://www.facebook.com/share/18bkUUeoJx/?mibextid=wwXIfr', 'https://www.youtube.com/@WarTabiye-channel',
           'https://www.tiktok.com/@wartabiyetv']
CONTACT_EMAIL = (SITE.get('contact') or {}).get('email') or ''
CONTACT_EMAIL = CONTACT_EMAIL if re.fullmatch(r'[^@\s]+@[^@\s]+\.[A-Za-z]{2,}', CONTACT_EMAIL) else ''
PUBLISHER = {'@type': 'NewsMediaOrganization', '@id': ORG_ID, 'name': 'Wartabiye TV', 'url': SITE_URL,
             'logo': {'@type': 'ImageObject', 'url': LOGO, 'width': 512, 'height': 512}, 'sameAs': SAME_AS,
             'publishingPrinciples': SITE_URL + 'anshaxa/', 'correctionsPolicy': SITE_URL + 'saxitaannada/'}
# the full organisation record: on the homepage and, as the main subject, on the About page (nagu-saabsan)
ORG = {'@context': 'https://schema.org', '@type': 'NewsMediaOrganization', '@id': ORG_ID, 'name': 'Wartabiye TV',
       'alternateName': ['Wartabiye', 'WarTabiye TV', 'Wartabiye TV News'], 'url': SITE_URL,
       'description': ('Wartabiye TV is a Somali news media outlet: a Somali-language news website (www.wartabiyetv.com) '
                       'and YouTube channel covering Somalia, East Africa, world news and sport, updated every hour, '
                       'readable in Somali, English, Arabic, French, Dutch, Italian, German, Turkish and Spanish.'),
       'logo': {'@type': 'ImageObject', 'url': LOGO, 'width': 512, 'height': 512}, 'image': LOGO, 'sameAs': SAME_AS,
       'publishingPrinciples': SITE_URL + 'anshaxa/', 'ethicsPolicy': SITE_URL + 'anshaxa/', 'correctionsPolicy': SITE_URL + 'saxitaannada/',
       'verificationFactCheckingPolicy': SITE_URL + 'anshaxa/', 'actionableFeedbackPolicy': SITE_URL + 'xiriir/',
       # the About page holds the mission, the coverage, who prepares the stories (the newsroom) and how to reach it
       'masthead': SITE_URL + 'nagu-saabsan/', 'missionCoveragePrioritiesPolicy': SITE_URL + 'nagu-saabsan/',
       'address': {'@type': 'PostalAddress', 'addressLocality': 'Mogadishu', 'addressCountry': 'SO'},
       'contactPoint': dict({'@type': 'ContactPoint', 'contactType': 'Newsroom', 'url': SITE_URL + 'xiriir/', 'availableLanguage': ['so', 'en', 'ar']},
                            **({'email': CONTACT_EMAIL} if CONTACT_EMAIL else {})),
       'areaServed': [{'@type': 'Country', 'name': 'Somalia'}, {'@type': 'Place', 'name': 'East Africa'}],
       'knowsAbout': ['Somalia', 'Somali politics', 'East Africa', 'Somali diaspora', 'World news', 'Sport'],
       'knowsLanguage': ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']}
if CONTACT_EMAIL:
    ORG['email'] = CONTACT_EMAIL
ROBOTS = '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">\n'


# interface words (assets/i18n.js) for the prerendered pages; Somali fallback when node is not available
def load_i18n():
    try:
        out = subprocess.run(['node', '-e', 'global.window=global;require(process.argv[1]);require(process.argv[2]);process.stdout.write(JSON.stringify(window.WT_I18N))',
                              os.path.join(root, 'assets', 'i18n.js'), os.path.join(root, 'assets', 'media-i18n.js')], capture_output=True, text=True, timeout=60, check=True).stdout
        return json.loads(out)
    except Exception:
        return {}


I18N = load_i18n()
SO_WORDS = {'home': 'Hoyga', 'somaliaNav': 'Soomaaliya', 'eastAfrica': 'Bariga Afrika', 'world': 'Caalamka', 'sports': 'Ciyaaraha',
            'related': 'Wararka la xiriira', 'photo': 'Sawirka', 'back': '← Ku noqo bogga hore', 'seeAll': 'Dhammaan',
            'pubBy': 'Waxaa daabacay Wartabiye TV', 'wroteBy': 'Warkaan waxaa daabacay Wartabiye TV', 'srcLabel': 'Isha',
            'illus': 'Sawir muujin ah', 'latestWorld': 'Wararka Caalamka', 'latestSports': 'Wararka Ciyaaraha', 'categories': 'Qaybaha',
            'latestShort': 'Ugu dambeeyay', 'updatedWord': 'La cusbooneysiiyay',
            'edBrand': 'WARTABIYE TV NEWS', 'edReport': 'WARBIXINTA', 'edDate': 'TAARIIKHDA', 'edSection': 'QAYBTA', 'edSource': 'ISHA',
            'noteBased': 'Iyadoo lagu salaynayo warbixin ay baahisay {src}.', 'noteMulti': 'Iyadoo lagu salaynayo warbixinno ay baahiyeen {src}.',
            'noteOfficial': 'Iyadoo lagu salaynayo war rasmi ah oo ay soo saartay {src}.', 'noteVerified': 'Xogtan waxaa xaqiijiyay tifaftirka Wartabiye TV.',
            'noteFirst': 'Warbixinta ugu horreysay waxaa baahisay {src}.', 'andWord': 'iyo', 'secWorld': 'Wararka Caalamka', 'secSomalia': 'Wararka Soomaaliya'}


def T(key, lang='so'):
    d = I18N.get(lang) or {}
    v = d.get(key)
    if isinstance(v, str) and v.strip():
        return v
    v = (I18N.get('so') or {}).get(key)
    return v if isinstance(v, str) and v.strip() else SO_WORDS.get(key, key)


CATN = {'en': {'Siyaasadda': 'Politics', 'Amniga': 'Security', 'Bulshada': 'Society', 'Dhaqaalaha': 'Economy', 'Adduunka': 'World', 'Ciyaaraha': 'Sports', 'Teknolojiyadda': 'Technology'},
        'ar': {'Siyaasadda': 'سياسة', 'Amniga': 'أمن', 'Bulshada': 'مجتمع', 'Dhaqaalaha': 'اقتصاد', 'Adduunka': 'العالم', 'Ciyaaraha': 'رياضة', 'Teknolojiyadda': 'تكنولوجيا'},
        'fr': {'Siyaasadda': 'Politique', 'Amniga': 'Sécurité', 'Bulshada': 'Société', 'Dhaqaalaha': 'Économie', 'Adduunka': 'Monde', 'Ciyaaraha': 'Sport', 'Teknolojiyadda': 'Technologie'},
        'nl': {'Siyaasadda': 'Politiek', 'Amniga': 'Veiligheid', 'Bulshada': 'Samenleving', 'Dhaqaalaha': 'Economie', 'Adduunka': 'Wereld', 'Ciyaaraha': 'Sport', 'Teknolojiyadda': 'Technologie'},
        'it': {'Siyaasadda': 'Politica', 'Amniga': 'Sicurezza', 'Bulshada': 'Società', 'Dhaqaalaha': 'Economia', 'Adduunka': 'Mondo', 'Ciyaaraha': 'Sport', 'Teknolojiyadda': 'Tecnologia'},
        'de': {'Siyaasadda': 'Politik', 'Amniga': 'Sicherheit', 'Bulshada': 'Gesellschaft', 'Dhaqaalaha': 'Wirtschaft', 'Adduunka': 'Welt', 'Ciyaaraha': 'Sport', 'Teknolojiyadda': 'Technologie'},
        'tr': {'Siyaasadda': 'Siyaset', 'Amniga': 'Güvenlik', 'Bulshada': 'Toplum', 'Dhaqaalaha': 'Ekonomi', 'Adduunka': 'Dünya', 'Ciyaaraha': 'Spor', 'Teknolojiyadda': 'Teknoloji'},
        'es': {'Siyaasadda': 'Política', 'Amniga': 'Seguridad', 'Bulshada': 'Sociedad', 'Dhaqaalaha': 'Economía', 'Adduunka': 'Mundo', 'Ciyaaraha': 'Deportes', 'Teknolojiyadda': 'Tecnología'}}
CATS = [c for c in (SITE.get('categories') or []) if isinstance(c, str)] or ['Siyaasadda', 'Amniga', 'Bulshada', 'Dhaqaalaha', 'Adduunka', 'Ciyaaraha']
cat_name = lambda k, lang='so': (CATN.get(lang) or {}).get(k, k) if lang != 'so' else k
slug = lambda c: str(c or '').lower()
DAYS = ['Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimce', 'Sabti', 'Axad']  # Python weekday(): Monday = 0
MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar']


def parse(s):
    try:
        d = datetime.datetime.fromisoformat(str(s).replace('Z', '+00:00'))
        return d if d.tzinfo else d.replace(tzinfo=EAT)
    except Exception:
        return None


def show_date(s, lang='so', with_time=True):
    d = parse(s)
    if not d:
        return ''
    d = d.astimezone(EAT)
    if lang == 'so':
        t = f'{DAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]} {d.year}'
    else:
        t = d.strftime('%d.%m.%Y')
    return t + (d.strftime(' · %H:%M') + ' (EAT)' if with_time else '')


def section(n):
    s = n.get('section')
    if s in ('sports', 'world', 'somalia'):
        return s
    return 'sports' if n.get('category') == 'Ciyaaraha' else 'world' if n.get('category') == 'Adduunka' else 'somalia'


def section_link(n):
    s = section(n)
    if s == 'sports':
        return 'ciyaaraha/', 'sports'
    if s == 'world':
        return 'caalamka/', 'world'
    return ('soomaaliya/', 'somaliaNav') if n.get('country') == 'so' else ('bariga-afrika/', 'eastAfrica')


def describe(text, limit=200):
    """A meta description: the article's own summary, cut at a word boundary (never mid-word)."""
    t = re.sub(r'\s+', ' ', str(text or '')).strip()
    if len(t) <= limit:
        return t
    cut = t[:limit].rsplit(' ', 1)[0].rstrip(',;:–-')
    return cut + '…'


# real photo sizes (width/height attributes stop the layout from jumping, and Google wants them for large previews)
try:
    from PIL import Image
except Exception:  # pragma: no cover
    Image = None
_sizes = {}


def img_size(rel):
    if not rel or Image is None:
        return None
    if rel not in _sizes:
        try:
            with Image.open(os.path.join(root, rel)) as im:
                _sizes[rel] = im.size
        except Exception:
            _sizes[rel] = None
    return _sizes[rel]


def img_url(rel):
    if not rel:
        return ''
    return rel if rel.startswith('https://') else SITE_URL + rel.lstrip('/')


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'


def head(title, desc, url, img, kind='website', extra='', img_alt='', size=None, robots=True):
    if img == LOGO:
        img, size, img_alt = SHARE, (1200, 630), img_alt or 'Wartabiye TV'
    big = True
    s = (f'<title>{esc(title)}</title>\n<meta name="description" content="{esc(desc)}">\n'
         f'<link rel="canonical" href="{url}">\n' + (ROBOTS if robots else '') +
         f'<meta property="og:site_name" content="Wartabiye TV">\n<meta property="og:type" content="{kind}">\n'
         f'<meta property="og:url" content="{url}">\n<meta property="og:title" content="{esc(title)}">\n'
         f'<meta property="og:description" content="{esc(desc)}">\n<meta property="og:image" content="{esc(img)}">\n')
    if size:
        s += f'<meta property="og:image:width" content="{size[0]}">\n<meta property="og:image:height" content="{size[1]}">\n'
    if img_alt:
        s += f'<meta property="og:image:alt" content="{esc(img_alt)}">\n'
    s += (f'<meta name="twitter:card" content="{"summary_large_image" if big else "summary"}">\n'
          f'<meta name="twitter:title" content="{esc(title)}">\n<meta name="twitter:description" content="{esc(desc)}">\n'
          f'<meta name="twitter:image" content="{esc(img)}">\n')
    if img_alt:
        s += f'<meta name="twitter:image:alt" content="{esc(img_alt)}">\n'
    return s + extra


def write(path, page, wanted, ver=False):
    wanted.add(path)
    page = build_min.rewrite(with_ver(page) if ver else page)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path) or open(path, encoding='utf-8').read() != page:
        open(path, 'w', encoding='utf-8').write(page)


def subpage(seo, pre=None, show='storyView', kind='articles', base='../', lang='so', home_pre=None):
    page = build_adsense.apply(tpl[:a] + seo + tpl[b:], ADSENSE, kind)
    if lang != 'so':
        page = page.replace('<html lang="so">', f'<html lang="{lang}"{" dir=\"rtl\"" if lang == "ar" else ""}>', 1)
    # all relative links (img/, data/, assets/, war/ …) resolve from the site root
    page = page.replace('<meta charset="utf-8">', f'<meta charset="utf-8">\n<base href="{base}">', 1)
    if show != 'homeView':
        page = page.replace('<div id="homeView">', '<div id="homeView" hidden>', 1)
    if show == 'storyView':
        page = page.replace('<div id="storyView" hidden>', '<div id="storyView">', 1)
        page = page.replace('<!--story-->', pre or '', 1)
    elif show == 'pageView':
        page = page.replace('<div id="pageView" hidden></div>', f'<div id="pageView">{pre or ""}</div>', 1)
    else:  # a category page: the home layout with only the list
        page = page.replace('<div class="mosaic" id="mosaic">', '<div class="mosaic" id="mosaic" hidden>', 1)
        for k, v in (home_pre or {}).items():
            page = region(page, k, v)
    if lang != 'so':
        r = SHELL.get(lang) or SHELL.setdefault(lang, shell_regions(lang))
        page = shell_lang(page, lang)
        for k in ('ftrend', 'fcats', 'tick'):
            page = region(page, k, r[k])
        return page
    page = region(page, 'ftrend', FOOT_TREND)
    page = region(page, 'fcats', FOOT_CATS)
    page = region(page, 'tick', TICK)
    return page


SHELL = {}


# ---------- prerendered pieces (same classes as assets/app.js, so the page does not jump when the app takes over) ----------
art_href = lambda n: f'war/{n["id"]}.html'


def wmark(n):
    """(28 Dec 2026, owner) the small Wartabiye TV logo in the top right corner of every news photo (site.css .ph.wm),
    as assets/app.js wmark(): not on our own graphics, not on a photo that already has the older badge stamped in."""
    return n.get('imageKind') not in ('category', 'story-card', 'ai-illustration') and not n.get('logoIn')


def ph(n, big=False, hero=False, lang='so', eager=False):
    full, small = n.get('image') or '', n.get('thumb') or ''
    large = '' if n.get('imageAnimated') else (n.get('large') or '')   # the 960px copy of a heavy photo (tools/make_thumbs.py)
    full = large or full
    mid = '' if n.get('imageAnimated') else (n.get('mid') or '')   # the 720px copy of a recent photo (phones' cards)
    li = (n.get(lang) or {}).get('image') if lang != 'so' and isinstance(n.get(lang), dict) else None
    if li:
        full, small, large, mid = li, '', '', ''
    elif big and n.get('imageAnimated'):
        small = ''   # a moving graphic: the full file on every screen size (the 480px card copy is a still)
    src = full if big else (small or full)
    x = n.get(lang) if lang != 'so' and isinstance(n.get(lang), dict) else None
    # a translated page never falls back to the Somali photo text: the translated headline describes the photo instead
    alt = ((x.get('imageAlt') or x.get('title')) if x else None) or n.get('imageAlt') or n.get('title') or ''
    if not src:
        return f'<span class="ph s-{section(n)} none"></span>'
    size = img_size(src)
    wh = f' width="{size[0]}" height="{size[1]}"' if size else ''
    # the top picture of a page (the home top story, an article photo, a section's lead card) loads first (24 Dec 2026)
    extra = ' loading="eager" fetchpriority="high"' if hero or eager else ' loading="lazy"'
    srcset = ''
    if small and full and small != full:
        sizes = '(max-width:1000px) 100vw, 860px' if big else '(max-width:640px) 92vw, (max-width:1000px) 46vw, 320px'
        srcset = f' srcset="{esc(small)} 480w, {esc(mid) + " 720w, " if mid and mid != full else ""}{esc(full)} {"960w" if large else "1200w"}" sizes="{sizes}"'
    return (f'<span class="ph s-{section(n)}{" hero" if hero else ""}{" wm" if wmark(n) else ""}"><img src="{esc(src)}"{srcset} alt="{esc(alt)}"{wh}'
            f' decoding="async"{extra}>' + ({'illustrative': f'<span class="illus">{esc(T("illus", lang))}</span>',
                                            'category': f'<span class="illus">{esc(T("catGraphic", lang))} · {esc(cat_name(n.get("category"), lang) or "")}</span>',
                                            'ai-illustration': f'<span class="illus">{esc(T("aiIllus", lang))}</span>'}.get('category' if n.get('imageKind') == 'story-card' else n.get('imageKind'), '')) + '</span>')


def photo_caption(n, lang='so'):
    """The credit under the photo, as assets/app.js shows it: "Photo: <source> | Photographer: <name> | License: <licence>"
    with the source page and the licence linked; the category graphic and AI illustrations are never called photos."""
    k, I = n.get('imageKind'), n.get('imageInfo') or {}
    link = lambda t, u: f'<a href="{esc(u)}" target="_blank" rel="noopener">{esc(t)}</a>' if str(u or '').startswith('https://') else esc(t)
    if k in ('category', 'story-card'):
        return f'<b>{esc(T("catGraphic", lang))}: {esc(cat_name(n.get("category"), lang) or "")}</b> {esc(T("catGraphicNote", lang))} · Wartabiye TV'
    cap = ''
    if k == 'ai-illustration':
        cap += f'<b>{esc(T("aiIllus", lang))}</b> {esc(T("aiIllusNote", lang))} '
    elif k == 'illustrative':
        cap += f'<b>{esc(T("illus", lang))}</b>{esc(T("illusNote", lang))}'
    src, who, lic = I.get('source'), I.get('photographer') or I.get('owner'), I.get('license') or n.get('imageLicense')
    page = I.get('pageUrl') or n.get('imageSourceUrl')
    if not I:
        cr = n.get('imageCredit') or ('Wartabiye TV' if n.get('by') == 'admin' else '')
        if ' / ' in cr:
            who, src = cr.rsplit(' / ', 1)
        else:
            src = cr
    if not (src or who):
        return cap.strip()
    cap += f'{esc(T("photo", lang))}: ' + link(src or who, page)
    if src and who:
        cap += f' | {esc(T("photographer", lang))}: {esc(who)}'
    if lic:
        cap += f' | {esc(T("licenseWord", lang))}: ' + link(lic, I.get('licenseUrl'))
    if I.get('modified'):   # the Wartabiye TV logo was added to the photo (image_system.brand): CC BY / BY-SA say so
        cap += f' | {esc(T("logoAdded", lang))}'
    return cap


def meta_line(n, lang='so'):
    p = n.get('publishedAt')
    return (f'<div class="meta"><b>Wartabiye TV</b><time class="dot" datetime="{esc(p)}">{esc(show_date(p, lang))}</time></div>'
            if parse(p) else '<div class="meta"><b>Wartabiye TV</b></div>')


def cat_tag(n, lang='so'):
    if live_blog.is_live(n) and not n.get('sponsored'):
        return f'<span class="cat red lvtag">{esc(T("liveBadge", lang))}</span>'
    s = section(n)
    if s in ('sports', 'world'):
        return f'<span class="cat">{esc(T(s, lang))}</span>'
    return f'<span class="cat">{esc(cat_name(n.get("category"), lang))}</span>' if n.get('category') else ''


def row(n):
    return (f'<article class="row"><a href="{art_href(n)}" tabindex="-1" aria-hidden="true">{ph(n)}</a><div class="tx">'
            f'<h3><a href="{art_href(n)}">{esc(n.get("title"))}</a></h3>{meta_line(n)}'
            + (f'<p>{esc(n.get("summary"))}</p>' if n.get('summary') else '') + '</div></article>')


def card(n, lead=False):
    return (f'<a class="card{" lead" if lead else ""}" href="{art_href(n)}">{ph(n, big=lead, eager=lead)}<div class="cb">'
            f'<h3>{esc(n.get("title"))}</h3>' + (f'<p>{esc(n.get("summary"))}</p>' if n.get('summary') else '') + f'{meta_line(n)}</div></a>')


def tile(n, big=False):
    inner = cat_tag(n) + (f'<h2>{esc(n.get("title"))}</h2>' + (f'<p>{esc(n.get("summary"))}</p>' if n.get('summary') else '') + meta_line(n)
                          if big else f'<h3>{esc(n.get("title"))}</h3>')
    return f'<a class="tile{" big" if big else ""}" href="{art_href(n)}">{ph(n, big=big, hero=big)}<span class="in">{inner}</span></a>'


public = [n for n in news if not n.get('_preview')]


def _ts(x):
    try:
        t = datetime.datetime.fromisoformat(str(x.get('publishedAt') or '').replace('Z', '+00:00'))
        return t if t.tzinfo else t.replace(tzinfo=datetime.timezone.utc)
    except ValueError:
        return None


def keep_today(items, least=50):
    """The newest stories of a list page (newest first): at least `least`, and never fewer than every story of the last 24
    hours and of the newest publishing day in Somalia time (UTC+3), so today's news never drops off its page when a busy day
    brings more than 50 (owner's request, 20 Dec 2026; the same rule as assets/app.js capOf)."""
    items = sorted(items, key=lambda x: _ts(x) or datetime.datetime.min.replace(tzinfo=datetime.timezone.utc), reverse=True)
    ts = [t for t in map(_ts, items) if t]
    if not ts:
        return items[:least]
    eat = datetime.timezone(datetime.timedelta(hours=3))
    day = max(ts).astimezone(eat).replace(hour=0, minute=0, second=0, microsecond=0)
    since = min(day, datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=24))
    n = sum(1 for t in map(_ts, items) if t and t >= since)
    return items[:max(least, n)]
by_id = {n['id']: n for n in public}
FOOT_TREND = ''.join(f'<a href="{art_href(n)}"><span>{esc(n.get("title"))}</span><small>{esc(show_date(n.get("publishedAt"), "so", False))}</small></a>' for n in [x for x in public if section(x) != 'sports'][:3])
# the DEGDEG ticker: the newest headlines as real links (never a "loading" placeholder in the HTML)
TICK = ''.join(f'<a href="{art_href(n)}">{esc(n.get("title"))}</a>' for n in [x for x in public if not x.get('sponsored') and section(x) != 'sports'][:8])
FOOT_CATS = ''.join(f'<a href="qayb/{slug(k)}/">{esc(k)}<span>{c}</span></a>' for k in CATS for c in [sum(1 for n in public if n.get("category") == k)] if c)


def tr_title(n, lang):
    x = n.get(lang)
    return str(x.get('title') or '').strip() if isinstance(x, dict) else ''


# the same pieces for a translated page (<lang>/war/<id>.html): translated headlines and section names only, so the HTML
# a search engine (or a slow connection, before assets/app.js runs) sees never mixes Somali into the page's language
def shell_regions(lang):
    trend = [x for x in public if section(x) != 'sports' and tr_title(x, lang)][:3]
    tick = [x for x in public if not x.get('sponsored') and section(x) != 'sports' and tr_title(x, lang)][:8]
    return {'ftrend': ''.join(f'<a href="{art_href(n)}"><span>{esc(tr_title(n, lang))}</span><small>{esc(show_date(n.get("publishedAt"), lang, False))}</small></a>' for n in trend),
            'tick': ''.join(f'<a href="{art_href(n)}">{esc(tr_title(n, lang))}</a>' for n in tick),
            'fcats': ''.join(f'<a href="qayb/{slug(k)}/">{esc(cat_name(k, lang))}<span>{c}</span></a>' for k in CATS for c in [sum(1 for n in public if n.get("category") == k)] if c)}


def shell_lang(page, lang):
    """The interface text of the page shell (data-i18n, data-i18n-aria, data-i18n-ph in index.html) in the page's language."""
    d = I18N.get(lang) or {}
    ok = lambda k: isinstance(d.get(k), str) and d[k].strip() and '{' not in d[k]
    page = re.sub(r'(<(\w+)\b[^>]*\bdata-i18n="(\w+)"[^>]*>)([^<]*)(</\2>)',
                  lambda m: m.group(1) + esc(d[m.group(3)]) + m.group(5) if ok(m.group(3)) else m.group(0), page)

    def attrs(m):
        tag = m.group(0)
        for src, dst in (('data-i18n-aria', 'aria-label'), ('data-i18n-ph', 'placeholder')):
            k = re.search(src + r'="(\w+)"', tag)
            if k and ok(k.group(1)):
                tag = re.sub(dst + r'="[^"]*"', lambda _: f'{dst}="{esc(d[k.group(1)])}"', tag, count=1)
        return tag
    page = re.sub(r'<[^>]*\bdata-i18n-(?:aria|ph)="[^"]*"[^>]*>', attrs, page)
    # the category links of the menu (no data-i18n: assets/app.js names them from data/site.json)
    by_slug = {slug(k): k for k in CATS}
    page = re.sub(r'(<a href="qayb/([\w-]+)/" data-nav="qayb-\2">)([^<]*)(</a>)',
                  lambda m: m.group(1) + esc(cat_name(by_slug[m.group(2)], lang)) + m.group(4) if m.group(2) in by_slug else m.group(0), page)
    # the motto and the programmes block (data/site.json, with the owner's translations) as assets/app.js shows them
    st = SITE.get(lang) if isinstance(SITE.get(lang), dict) else {}
    mt = st.get('motto') if isinstance(st.get('motto'), str) and st['motto'].strip() else d.get('motto')
    if isinstance(mt, str) and mt.strip():
        words = [esc(w.strip()) for w in mt.split('·') if w.strip()]
        page = re.sub(r'(<span class="motto" id="motto">).*?(</span>)', lambda m: m.group(1) + '<i>◆</i>'.join(words) + m.group(2), page, count=1)
    tp = st.get('programmes') if isinstance(st.get('programmes'), list) else []

    def progs(m):
        cells = re.findall(r'<div class="prog">(<div class="ic">.*?</svg></div>)', m.group(2))
        out = [f'<div class="prog">{cells[i] if i < len(cells) else ""}<h3>{esc(g.get("title"))}</h3><p>{esc(g.get("text"))}</p>'
               f'<span class="when">{esc(g.get("when"))}</span></div>' for i, g in enumerate(tp) if isinstance(g, dict) and g.get('title')]
        return m.group(1) + '\n        ' + '\n        '.join(out) + '\n      ' + m.group(3) if out else m.group(0)
    return re.sub(r'(<div class="progs" id="progs">)(.*?)(</div>\s*</div>\s*</section>)', progs, page, count=1, flags=re.S)

# ---------- translations that may have their own page ----------


def tr_ok(n, lang):
    x = n.get(lang)
    if TR_MODE not in ('reviewed', 'all') or not isinstance(x, dict) or n.get('sponsored'):
        return False
    if not (str(x.get('title') or '').strip() and str(x.get('summary') or '').strip()):
        return False
    if str(n.get('body') or '').strip() and not str(x.get('body') or '').strip():
        return False  # only the summary was translated: not a real translated article
    if lang in (n.get('translationsBehind') or []):
        return False  # the Somali text changed after this translation was made
    if TR_MODE == 'all' or x.get('status') == 'manual':
        return True
    pub = parse(n.get('publishedAt'))
    since = parse(TR_ALL_SINCE) if TR_ALL_SINCE else None
    return bool(pub and since and pub >= since)


def page_url(n, lang='so'):
    return f'{SITE_URL}war/{n["id"]}.html' if lang == 'so' else f'{SITE_URL}{lang}/war/{n["id"]}.html'


_rel_pool = {}


def related(n, k=6):
    """the same section's stories, same category first, newest order kept (k of them). One pass over a per-section list made
    once: the old version rebuilt and compared the whole list for every article (about 4 minutes of every publish)."""
    s, c = section(n), n.get('category')
    if not _rel_pool:
        for x in public:
            if not x.get('sponsored'):
                _rel_pool.setdefault(section(x), []).append(x)
    first, rest = [], []
    for x in _rel_pool.get(s, ()):
        if x is n:
            continue
        if x.get('category') == c:
            first.append(x)
            if len(first) >= k:
                break
        elif len(rest) < k:
            rest.append(x)
    return (first + rest)[:k]


def ed_footer(n, lang='so'):
    """The editorial footer of every article (same as assets/app.js edFooter): WARBIXINTA / TAARIIKHDA / QAYBTA. Owner's
    rule of 23 Nov 2026: never another media outlet's name or link. Only "Xogtan waxaa xaqiijiyay tifaftirka Wartabiye TV."
    when the owner marked the story verified, and the issuing institution of an official statement (not a media outlet).
    The credit comes from tools/attribution.py (public_credit)."""
    import attribution as _at
    c = n.get('credit') or {}
    t = c.get('type') or 'original'
    srcs = [x for x in c.get('sources') or [] if t == 'official' and isinstance(x, dict) and x.get('name') and not _at.is_outlet(x['name'])]
    names = [esc(x['name']) for x in srcs]
    joined = (', '.join(names[:-1]) + f' {esc(T("andWord", lang))} ' + names[-1]) if len(names) > 1 else (names[0] if names else '')
    note = ''
    if t == 'verified':
        note = esc(T('noteVerified', lang))
    elif t == 'official' and joined:
        note = esc(T('noteOfficial', lang)).replace('{src}', joined)
    pub = n.get('publishedAt')
    s_ = section(n)
    cat = T('secWorld', lang) if s_ == 'world' and n.get('category') in (None, 'Adduunka') else cat_name(n.get('category'), lang) if n.get('category') else T('secSomalia', lang)
    rows = [(T('edReport', lang), 'WARTABIYE TV')]  # values are HTML
    if parse(pub):
        rows.append((T('edDate', lang), f'<time datetime="{esc(pub)}">{esc(show_date(pub, lang, False))}</time>'))
    rows.append((T('edSection', lang), esc(cat)))
    return ('<aside class="edfoot"><p class="edbrand">' + esc(T('edBrand', lang)) + '</p><dl>'
            + ''.join(f'<div><dt>{esc(k)}</dt><dd>{v}</dd></div>' for k, v in rows)
            + '</dl>' + (f'<p class="srcnote"><b>WARTABIYE TV</b> — {note}</p>' if note else '') + '</aside>')


# ---------- 0. topics: which topic pages exist (at least TOP.MIN_STORIES stories), and their stories ----------
TOPIC_ITEMS = {t['slug']: [x for x in public if not x.get('sponsored') and TOP.matches(x, t)] for t in TOP.TOPICS}
TOPIC_LIVE = {k for k, v in TOPIC_ITEMS.items() if len(v) >= TOP.MIN_STORIES}

# ---------- 1. article pages ----------
out_dir = os.path.join(root, 'war')
wanted, tr_wanted = set(), set()
tr_pages = {}  # id -> [lang, …] (translated pages that exist)
for n in public:
    langs = [l for l in LANGS if tr_ok(n, l)]
    if langs:
        tr_pages[n['id']] = langs

# (29 Dec 2026, AdSense review) a story with almost no text (a headline and a line or two) is "thin content" for Google:
# it stays readable on the site and in the archive, but carries noindex, is left out of the sitemaps and loads no ads.
THIN_WORDS = 80


def is_thin(n):
    if isinstance(n.get('live'), dict) or n.get('sponsored'):
        return False
    return len(re.findall(r'\w+', str(n.get('summary') or '') + ' ' + str(n.get('body') or ''))) < THIN_WORDS


THIN = {n['id'] for n in public if is_thin(n)}
NOINDEX = '<meta name="robots" content="noindex, follow">\n'

for n in public:
    nid = n['id']
    langs = tr_pages.get(nid, [])
    alts = ''
    if langs:
        alts = (f'<link rel="alternate" hreflang="so" href="{page_url(n)}">\n'
                + ''.join(f'<link rel="alternate" hreflang="{l}" href="{page_url(n, l)}">\n' for l in langs)
                + f'<link rel="alternate" hreflang="x-default" href="{page_url(n)}">\n')
    for lang in ['so'] + langs:
        x = n if lang == 'so' else n[lang]
        url = page_url(n, lang)
        title, summary = str(x.get('title') or ''), str(x.get('summary') or '')
        body = str(x.get('body') or '')
        desc = describe(summary or body or title)
        img = img_url(n.get('image')) or LOGO
        size = img_size(n.get('image')) if n.get('image') else None
        alt = str(x.get('imageAlt') or n.get('imageAlt') or title)
        pub, mod = n.get('publishedAt'), n.get('updatedAt') or n.get('publishedAt')
        sec_href, sec_key = section_link(n)
        crumbs = [(T('home', lang), SITE_URL), (T(sec_key, lang), SITE_URL + sec_href)]
        if n.get('category') and section(n) == 'somalia':
            crumbs.append((cat_name(n['category'], lang), f'{SITE_URL}qayb/{slug(n["category"])}/'))
        crumbs.append((title, url))
        art = {'@context': 'https://schema.org', '@type': 'NewsArticle', 'headline': title[:110], 'description': desc,
               'datePublished': pub, 'dateModified': mod, 'inLanguage': lang, 'mainEntityOfPage': {'@type': 'WebPage', '@id': url},
               'url': url, 'articleSection': cat_name(n.get('category'), lang) if n.get('category') else None,
               'isAccessibleForFree': True,
               # author = the visible byline ("Warkaan waxaa daabacay Wartabiye TV"): the newsroom, with the About page as its author page
               'author': {'@type': 'NewsMediaOrganization', 'name': 'Wartabiye TV', 'url': SITE_URL + 'nagu-saabsan/'},
               'publisher': PUBLISHER, 'copyrightHolder': {'@id': ORG_ID}}
        if str(pub or '')[:4].isdigit():
            art['copyrightYear'] = int(str(pub)[:4])  # the article text; photo rights stay with the photo's credit/licence
        if n.get('image'):
            io = {'@type': 'ImageObject', 'url': img, 'caption': alt}
            if size:
                io['width'], io['height'] = size
            if n.get('imageCredit'):
                io['creditText'] = n['imageCredit']
            if n.get('imageLicense') and str(n.get('imageSourceUrl') or '').startswith('https://'):
                io['acquireLicensePage'] = n['imageSourceUrl']
            _ii = n.get('imageInfo') or {}
            if str(_ii.get('licenseUrl') or '').startswith('https://'):
                io['license'] = _ii['licenseUrl']
            if _ii.get('photographer'):
                io['creator'] = {'@type': 'Person', 'name': _ii['photographer']}
            art['image'] = [io]
        else:
            art['image'] = [LOGO]
        if body:
            art['wordCount'] = len(re.findall(r'\w+', summary + ' ' + body))
        # no "isBasedOn" link to another outlet in the page metadata (owner's rule of 23 Nov 2026)
        if lang != 'so':
            art['translationOfWork'] = {'@id': page_url(n)}
        if n.get('sponsored'):
            art['@type'] = 'AdvertiserContentArticle'
        elif isinstance(n.get('live'), dict):
            # War toos ah: Google's live blog markup (LiveBlogPosting with its updates, newest first)
            lv = n['live']
            art['@type'] = 'LiveBlogPosting'
            art['coverageStartTime'] = lv.get('startedAt') or pub
            if not live_blog.is_live(n):
                art['coverageEndTime'] = lv.get('endedAt') or lv.get('lastAt') or mod
            art['liveBlogUpdate'] = live_blog.ld_updates(n, lang, url, img_url)
        art = {k: v for k, v in art.items() if v is not None}
        bc = {'@context': 'https://schema.org', '@type': 'BreadcrumbList',
              'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': c[0], 'item': c[1]} for i, c in enumerate(crumbs)]}
        extra = (alts + f'<meta property="article:published_time" content="{esc(pub)}">\n'
                 f'<meta property="article:modified_time" content="{esc(mod)}">\n'
                 + (f'<meta property="article:section" content="{esc(cat_name(n.get("category"), lang))}">\n' if n.get('category') else '')
                 + ld(art) + ld(bc) + f'<script>window.WARTABIYE_STORY={json.dumps(nid)}'
                 + (f';window.WARTABIYE_LANG={json.dumps(lang)}' if lang != 'so' else '') + '</script>')
        thin = nid in THIN
        seo = head(f'{title} | Wartabiye TV', desc, url, img, 'article', (NOINDEX if thin else '') + extra, alt if n.get('image') else '', size, robots=not thin)
        # the whole article for readers without JavaScript and for search engines
        cr = '<nav class="crumbs" aria-label="breadcrumb">' + '<span>/</span>'.join(
            f'<a href="{c[1].replace(SITE_URL, "") or "./"}">{esc(c[0])}</a>' for c in crumbs[:-1]) + '</nav>'
        paras = [p.strip() for p in re.split(r'\n+', body) if p.strip()]
        def rich(t):  # **bold** -> <strong>, the rest escaped (same rule as assets/app.js)
            return re.sub(r'\*\*(.+?)\*\*', lambda m: f'<strong>{m.group(1)}</strong>', esc(t))
        inner = ''.join(f'<h2 class="sub">{esc(p[3:].strip())}</h2>' if p.startswith('## ')
                        else f'<blockquote class="quote"><p>{rich(p[1:].strip())}</p></blockquote>' if p.startswith('>')
                        else f'<p>{rich(p)}</p>' for p in paras)
        when = (f'<time class="dot" datetime="{esc(pub)}">{esc(show_date(pub, lang))}</time>' if parse(pub) else '')
        if mod and mod != pub and parse(mod):
            when += f'<span class="dot">{esc(T("updatedWord", lang) if lang == "so" else "↻")} <time datetime="{esc(mod)}">{esc(show_date(mod, lang))}</time></span>'
        fig = ''
        if n.get('image'):
            cap = photo_caption(n, lang)
            fig = f'<figure class="figure{" small" if n.get("imageSize") == "small" else ""}">{ph(n, big=True, hero=True, lang=lang)}' + (f'<figcaption>{cap}</figcaption>' if cap else '') + '</figure>'
        # byline on every article (owner's rule of 23 Nov 2026, same as assets/app.js): "Warkaan waxaa daabacay Wartabiye TV",
        # the name linked to the About page (the author page that NewsArticle.author.url points to)
        by_txt = esc(T('wroteBy', lang))
        by_html = '<span class="by">' + (by_txt.replace('Wartabiye TV', '<a href="nagu-saabsan/" rel="author"><b>Wartabiye TV</b></a>', 1) if 'Wartabiye TV' in by_txt else by_txt) + '</span>'
        based = ed_footer(n, lang)
        # a translated page lists only related stories that have a headline in its language (never a Somali headline)
        rel = related(n) if lang == 'so' else [r for r in related(n, 24) if tr_title(r, lang)][:6]
        rel_html = ''
        if rel:
            rel_html = ('<section class="related"><div class="blockhead"><h2>' + esc(T('related', lang)) + '</h2></div><div class="rgrid">'
                        + ''.join(f'<a href="{art_href(r)}">{ph(r, lang=lang)}{cat_tag(r, lang)}<h4>{esc(r.get("title") if lang == "so" else tr_title(r, lang))}</h4>{meta_line(r, lang)}</a>' for r in rel)
                        + '</div></section>')
        doc_html = ''
        dcm = n.get('document')
        if isinstance(dcm, dict):
            tr_ = n.get(lang) if lang != 'so' and isinstance(n.get(lang), dict) else {}
            dt = str(tr_.get('docTitle') or n.get('docTitle') or '')
            parts = [f'<h2 class="sub">{esc(dt)}</h2>'] if dt else []
            for i, pg in enumerate(dcm.get('pages') or []):
                if isinstance(pg, str) and pg.startswith('img/'):
                    parts.append(f'<a class="docpage" href="{esc(pg)}" target="_blank" rel="noopener"><img src="{esc(pg)}" loading="lazy" alt="{esc((dt + " · " if dt else "") + str(i + 1))}"></a>')
            pdf = dcm.get('pdf')
            if isinstance(pdf, str) and pdf.startswith('img/'):
                parts.append(f'<a class="docpdf" href="{esc(pdf)}" target="_blank" rel="noopener" download>PDF ↓</a>')
            if parts:
                doc_html = '<section class="docproof">' + ''.join(parts) + '</section>'
        gal_html = ''
        if isinstance(n.get('gallery'), list) and n['gallery']:
            tr_ = n.get(lang) if lang != 'so' and isinstance(n.get(lang), dict) else {}
            galts = tr_.get('galleryAlts') if isinstance(tr_.get('galleryAlts'), list) else []
            gt = str(tr_.get('galleryTitle') or n.get('galleryTitle') or '')
            cells = []
            for i, g in enumerate(n['gallery']):
                gi = (g or {}).get('image') if isinstance(g, dict) else None
                if not (isinstance(gi, str) and gi.startswith('img/')):
                    continue
                th = g.get('thumb') if isinstance(g.get('thumb'), str) and g['thumb'].startswith('img/') else gi
                alt = galts[i] if i < len(galts) and isinstance(galts[i], str) and galts[i] else str(g.get('alt') or '')
                cells.append(f'<a class="gpic" href="{esc(gi)}" target="_blank" rel="noopener"><img src="{esc(th)}" loading="lazy" decoding="async" alt="{esc(alt)}"></a>')
            if cells:
                gal_html = '<section class="gallery">' + (f'<h2 class="sub">{esc(gt)}</h2>' if gt else '') + '<div class="ggrid">' + ''.join(cells) + '</div></section>'
        doc_html = gal_html + doc_html
        tops = [t for t in TOP.topics_of(n) if t['slug'] in TOPIC_LIVE]
        top_html = ''
        if tops:  # "Mowduucyada": links to the topic pages this story belongs to (Google follows them; readers find more)
            top_html = ('<nav class="topics" aria-label="' + esc(TOP.LABEL.get(lang, 'Topics')) + '"><b>' + esc(TOP.LABEL.get(lang, 'Topics'))
                        + '</b><div class="chips">' + ''.join(
                            f'<a class="chip" href="wararka/{t["slug"]}/" data-tn="{esc(json.dumps({l: TOP.name(t, l) for l in ("so",) + TOP.LANGS}, ensure_ascii=False))}">{esc(TOP.name(t, lang))}</a>'
                            for t in tops) + '</div></nav>')
        lede = f'<p class="lede">{esc(summary)}</p>' if body and summary else ''
        live_html = ''
        if isinstance(n.get('live'), dict):  # War toos ah (same layout as assets/app.js liveBlock)
            on = live_blog.is_live(n)
            ups = live_blog.updates_in(n, lang)
            li = []
            for u in ups:
                ti, tx = live_blog.u_text(u, lang, 'title'), live_blog.u_text(u, lang, 'text')
                im = ''
                if u.get('image'):
                    ia = live_blog.u_text(u, lang, 'imageAlt') or (u.get('imageAlt') if lang == 'so' else '') or ti or ''
                    im = (f'<figure class="lbimg"><img src="{esc(u["image"])}" loading="lazy" decoding="async" alt="{esc(ia)}">'
                          + (f'<figcaption>{esc(T("photo", lang))}: {esc(u["imageCredit"])}</figcaption>' if u.get('imageCredit') else '') + '</figure>')
                li.append(f'<li class="lnitem lbu brk" id="{esc(u["id"])}"><time datetime="{esc(u["at"])}"><b>{esc(live_blog.hhmm(u["at"]))}</b>'
                          f'<span>{esc(show_date(u["at"], lang, False))}</span></time><div class="lntx">' + (f'<h3>{esc(ti)}</h3>' if ti else '')
                          + ''.join(f'<p class="lubody">{rich(p)}</p>' for p in re.split(r'\n+', tx) if p.strip()) + im + '</div></li>')
            live_html = (f'<section class="liveblog{" on" if on else ""}" data-live-id="{esc(nid)}" aria-label="{esc(T("liveTitle", lang))}"><div class="lbhead">'
                         + (f'<span class="cat red lvtag">{esc(T("liveBadge", lang))}</span>' if on else '') + f'<h2>{esc(T("liveTitle", lang))}</h2></div>'
                         + f'<p class="lbnote">{esc(T("liveAuto" if on else "liveEnded", lang))}</p>'
                         + (f'<ol class="lntl lbl">{"".join(li)}</ol>' if li else f'<p class="empty">{esc(T("liveNone", lang))}</p>') + '</section>')
        text = inner if body else f'<p>{esc(summary or title)}</p>'
        pre = (cr + cat_tag(n, lang) + f'<h1>{esc(title)}</h1>{lede}<div class="byline"><img src="img/logo-160.webp" alt="" width="36" height="36">'
               f'<div class="meta">{by_html}{when}</div></div>{fig}{live_html}<div class="body">{text}</div>{doc_html}{top_html}{based}{rel_html}'
               f'<a class="back" href="./">{esc(T("back", lang))}</a>')
        if lang == 'so':
            write(os.path.join(out_dir, nid + '.html'), subpage(seo, pre, kind='info' if thin else 'articles'), wanted)
        else:
            write(os.path.join(root, lang, 'war', nid + '.html'), subpage(seo, pre, kind='info' if thin else 'articles', base='../../', lang=lang), tr_wanted)
# ---------- 1b. share pages for the other translations ----------
# (owner's request, 30 Dec 2026) a story shared on WhatsApp/Facebook in Arabic, English... must show its preview (title,
# description, photo) in that language, also for older stories that have no full translated page (the "reviewed" /
# "translatedPagesAllSince" rule above). Those get a small share page at the same address, <lang>/war/<id>.html: only
# the link-preview tags in that language, noindex with the canonical on the Somali page (so search engines index
# nothing new), and an immediate redirect to the article in that language (war/<id>.html?lang=<lang>).
SHARE_LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es')


def share_page(n, lang):
    x = n[lang]
    title = str(x.get('title') or '').strip()
    desc = describe(str(x.get('summary') or '') or str(x.get('body') or '') or title)
    img = img_url(n.get('image')) or LOGO
    size = img_size(n.get('image')) if n.get('image') else None
    alt = str(x.get('imageAlt') or title)
    to = f'../../war/{n["id"]}.html?lang={lang}'
    tags = head(f'{title} | Wartabiye TV', desc, page_url(n, lang), img, 'article', '', alt if n.get('image') else '', size, robots=False)
    # the canonical is the Somali article page (this page is only for the preview)
    tags = tags.replace(f'<link rel="canonical" href="{page_url(n, lang)}">', f'<link rel="canonical" href="{page_url(n)}">')
    d = 'rtl' if lang == 'ar' else 'ltr'
    return (f'<!doctype html>\n<html lang="{lang}" dir="{d}">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex, follow">\n'
            + tags + f'<meta http-equiv="refresh" content="0; url={esc(to)}">\n'
            f'<script>location.replace({json.dumps(to)}+location.hash)</script>\n</head>\n'
            f'<body><p><a href="{esc(to)}">{esc(title)}</a></p></body>\n</html>\n')


n_share = 0
for n in public:
    if n.get('sponsored'):
        continue
    for lang in SHARE_LANGS:
        x = n.get(lang)
        if lang in tr_pages.get(n['id'], []) or not isinstance(x, dict):
            continue
        if not str(x.get('title') or '').strip() or lang in (n.get('translationsBehind') or []):
            continue
        path = os.path.join(root, lang, 'war', n['id'] + '.html')
        tr_wanted.add(path)
        page = share_page(n, lang)
        if not os.path.exists(path) or open(path, encoding='utf-8').read() != page:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, 'w', encoding='utf-8').write(page)
        n_share += 1

removed = 0
for f in glob.glob(os.path.join(out_dir, '*.html')):
    if f not in wanted:
        os.remove(f); removed += 1
for lang in LANGS:
    for f in glob.glob(os.path.join(root, lang, 'war', '*.html')):
        if f not in tr_wanted:
            os.remove(f); removed += 1

# information page texts (data/pages.json, same rules as assets/app.js renderStatic): a line starting "- " is a list item,
# [words](#route) links to that page and [address](mailto:...) to an e-mail address; everything else is escaped text
PAGE_LINK = re.compile(r'\[([^\]\n]+)\]\((#[a-z0-9-]+|mailto:[^)\s]+)\)')


def page_inline(t):
    out, pos = [], 0
    for m in PAGE_LINK.finditer(t):
        href = m.group(2)
        out.append(esc(t[pos:m.start()]) + f'<a href="{esc(href[1:] + "/" if href.startswith("#") else href)}">{esc(m.group(1))}</a>')
        pos = m.end()
    return ''.join(out) + esc(t[pos:])


def page_block(txt):
    out, items = [], []
    for line in str(txt or '').split('\n'):
        line = line.strip()
        if re.match(r'[-•] ', line):
            items.append(f'<li>{page_inline(line[2:])}</li>')
            continue
        if items:
            out.append('<ul>' + ''.join(items) + '</ul>')
            items = []
        if line:
            out.append(f'<p>{page_inline(line)}</p>')
    if items:
        out.append('<ul>' + ''.join(items) + '</ul>')
    return ''.join(out)


# ---------- 2. section and information pages: route -> (title, description, key in pages.json or None) ----------
# which AdSense setting each route follows ("sections" = news lists, "info" = advertising, contact, about, policies)
INFO_ROUTES = {'xayeysiimaha', 'nala-shaqee', 'xiriir', 'nagu-saabsan', 'anshaxa', 'saxitaannada', 'asturnaanta', 'siyaasadda-xayeysiiska', 'shuruudaha'}
SECTIONS = {
    'ciyaaraha': ('Wararka Ciyaaraha', 'Wararka ciyaaraha ugu muhiimsan ee maalinta, hal meel: kubadda cagta, kubadda koleyga, teniska, Formula 1, feerka, orodka, esports iyo kuwo kale.', None),
    'soomaaliya': ('Wararka Soomaaliya', 'Wararka Soomaaliya ee la hubiyay: dowladda iyo baarlamaanka, dowlad goboleedyada, siyaasadda, dhaqaalaha, waxbarashada, gargaarka, horumarinta iyo wararka degdegga ah.', None),
    'bariga-afrika': ('Soomaaliya & Bariga Afrika', 'Wararka gobolka: Soomaaliya, Kenya, Itoobiya, Jabuuti, Uganda, Tansaaniya, Ruwanda, Burundi, Koonfur Suudaan iyo Eritreya. Kuwa ugu cusub ayaa ugu horreeya.', None),
    'caalamka': ('Wararka Caalamka', 'Wararka caalamka oo dhan oo hal meel isugu jira, af-Soomaali. Kuwa ugu cusub ayaa ugu horreeya.', None),
    'wararka-tooska': ('Wararka Tooska ah', 'Wararka degdegga ah ee Wartabiye TV ay hubisay, kuwa ugu cusub ayaa ugu horreeya, waqtiga Nairobi (EAT). Bogga si toos ah ayuu isu cusbooneysiiyaa.', None),
    'muuqaal': ('Muuqaal Wararka', 'Wararka muuqaalka ah ee Wartabiye TV: Soomaaliya, adduunka, ciyaaraha, wareysiyada iyo barnaamijyada.', None),
    'toos': ('LIVE TV', 'Baahinta tooska ah ee rasmiga ah ee Wartabiye TV iyo jadwalka baahinta soo socota.', None),
    'ciyaaraha-toos': ('Ciyaaraha Toos', 'Natiijooyinka tooska ah ee kubadda cagta, ciyaaraha soo socda, natiijooyinka iyo kala sarreynta.', None),
    'xayeysiimaha': ('Ku Xayeysiiso Ganacsigaaga Wartabiye TV', 'Gaadhsii ganacsigaaga akhristayaasha iyo daawadayaasha Wartabiye TV. Codso xayeysiis.', None),
    'nala-shaqee': ('Nala Shaqee Wartabiye TV', 'Safaaradaha, hay\'adaha, xafiisyada dowladda iyo ganacsiyada: ogeysiisyo, daboolidda munaasabadaha, wareysiyo, war-saxaafadeedyo 9 luqadood iyo xayeysiis. Codso iskaashi.', None),
    'xiriir': ('Nala Soo Xiriir', 'La xiriir tifaftirka Wartabiye TV: talo, sixitaan ama war.', None),
    'nagu-saabsan': (None, None, 'about'),
    'anshaxa': (None, None, 'editorial'),
    'saxitaannada': (None, None, 'corrections'),
    'asturnaanta': (None, None, 'privacy'),
    'siyaasadda-xayeysiiska': (None, None, 'adpolicy'),
    'shuruudaha': (None, None, 'terms'),
}
# which stories each news route lists (the same rules as assets/app.js inHub)
HUBS = {'ciyaaraha': lambda x: section(x) == 'sports', 'caalamka': lambda x: section(x) == 'world',
        'bariga-afrika': lambda x: section(x) == 'somalia', 'soomaaliya': lambda x: section(x) == 'somalia' and x.get('country') == 'so',
        'wararka-tooska': lambda x: True}
HUB_CLASS = {'ciyaaraha': 'sports', 'caalamka': 'world', 'bariga-afrika': 'somalia', 'soomaaliya': 'soomaaliya'}
sec_wanted = set()
# public match results switched off in /admin/ (data/site.json sections.liveSports = false, owner's decision 9 Nov 2026):
# the old Ciyaaraha Toos address sends visitors to the Ciyaaraha (sports news) page and leaves the sitemap
LIVE_SPORTS = (SITE.get('sections') or {}).get('liveSports', True) is not False
if not LIVE_SPORTS:
    SECTIONS.pop('ciyaaraha-toos', None)
    write(os.path.join(root, 'ciyaaraha-toos', 'index.html'),
          '<!doctype html><html lang="so"><head><meta charset="utf-8"><title>Ciyaaraha | Wartabiye TV</title>'
          f'<link rel="canonical" href="{SITE_URL}ciyaaraha/"><meta name="robots" content="noindex">'
          f'<meta http-equiv="refresh" content="0; url={SITE_URL}ciyaaraha/"></head>'
          f'<body><p><a href="{SITE_URL}ciyaaraha/">Ciyaaraha · Wartabiye TV</a></p></body></html>\n', sec_wanted)
newest_of = {}
for route, (title, desc, key) in SECTIONS.items():
    url = f'{SITE_URL}{route}/'
    if key:
        p = pages[key]['so']
        title, desc = p['title'], describe(p.get('intro', ''), 300)
        pre = (f'<article class="article"><h1>{esc(title)}</h1><p>{esc(p.get("intro"))}</p>'
               + ''.join(f'<h2>{esc(s.get("h"))}</h2>{page_block(s.get("p"))}' for s in p.get('sections', [])) + '</article>')
    elif route in HUBS:
        items = keep_today([x for x in public if HUBS[route](x)])
        if items:
            newest_of[route] = max(x.get('updatedAt') or x.get('publishedAt') or '' for x in items)
        cls = HUB_CLASS.get(route, 'somalia')
        pre = (f'<section class="hubhead {cls}"><div class="wrap"><h1>{esc(title)}</h1></div></section>'
               '<div class="wrap layout"><div>'
               + (f'<div class="cards one">{card(items[0], True)}</div><section class="secblock"><div class="cards">'
                  + ''.join(card(x) for x in items[1:]) + '</div></section>' if items else '')
               + '</div><aside class="sidebar"></aside></div>')
    elif route == 'xiriir':   # the contact details, also for readers and crawlers without JavaScript (29 Dec 2026)
        pre = (f'<div class="wrap"><h1>{esc(title)}</h1><p>{esc(desc)}</p><ul>'
               + (f'<li>Email: <a href="mailto:{esc(CONTACT_EMAIL)}">{esc(CONTACT_EMAIL)}</a></li>' if CONTACT_EMAIL else '')
               + '<li>Xarunta: Muqdisho, Soomaaliya</li><li>Waqtiga jawaabta: badanaa 1 ilaa 2 maalmood oo shaqo gudahood.</li></ul></div>')
    else:
        pre = f'<div class="wrap"><h1>{esc(title)}</h1><p>{esc(desc)}</p></div>'
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Hoyga', 'item': SITE_URL}, {'@type': 'ListItem', 'position': 2, 'name': title, 'item': url}]}
    page_type = 'AboutPage' if route == 'nagu-saabsan' else 'ContactPage' if route == 'xiriir' else 'CollectionPage' if route in HUBS else 'WebPage'
    page_ld = {'@context': 'https://schema.org', '@type': page_type, 'name': title, 'url': url, 'inLanguage': 'so', 'publisher': PUBLISHER}
    if route == 'nagu-saabsan':  # the About page is about the organisation itself
        page_ld.update({'description': desc, 'about': {'@id': ORG_ID}, 'mainEntity': {k: v for k, v in ORG.items() if k != '@context'}})
    extra = (ld(page_ld)
             + ld(crumbs) + f'<script>window.WARTABIYE_ROUTE={json.dumps(route)}</script>')
    seo_title = f'{title} | Wartabiye TV'
    write(os.path.join(root, route, 'index.html'), subpage(head(seo_title, desc, url, LOGO, 'website', extra), pre, 'pageView',
                                                          'info' if route in INFO_ROUTES or route == 'muuqaal' else 'sections'), sec_wanted, ver=route not in INFO_ROUTES)

# category pages: qayb/<category>/ (Siyaasadda, Amniga, Bulshada, Dhaqaalaha …), the home layout with that category's list
cat_wanted = set()
CAT_DESC = {'Siyaasadda': 'Wararka siyaasadda Soomaaliya iyo gobolka: dowladda federaalka, baarlamaanka, doorashooyinka iyo dowlad goboleedyada.',
            'Amniga': 'Wararka amniga Soomaaliya iyo Bariga Afrika: hawlgallada ciidamada, dagaallada iyo xaaladda nabadgelyada.',
            'Bulshada': 'Wararka bulshada: waxbarashada, caafimaadka, gargaarka, abaaraha iyo nolosha dadka Soomaaliyeed.',
            'Dhaqaalaha': 'Wararka dhaqaalaha Soomaaliya iyo caalamka: ganacsiga, maalgashiga, qiimaha iyo horumarinta.',
            'Adduunka': 'Wararka adduunka oo af-Soomaali ah.', 'Ciyaaraha': 'Wararka ciyaaraha oo af-Soomaali ah.'}
for k in CATS:
    items = keep_today([x for x in public if x.get('category') == k])
    if not items:
        continue
    route, url = f'qayb/{slug(k)}', f'{SITE_URL}qayb/{slug(k)}/'
    title, desc = f'Wararka {k}' if k not in ('Adduunka', 'Ciyaaraha') else k, CAT_DESC.get(k, f'Wararka {k} ee Wartabiye TV.')
    newest_of[route] = max(x.get('updatedAt') or x.get('publishedAt') or '' for x in items)
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Hoyga', 'item': SITE_URL}, {'@type': 'ListItem', 'position': 2, 'name': k, 'item': url}]}
    extra = (ld({'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': title, 'url': url, 'inLanguage': 'so', 'publisher': PUBLISHER})
             + ld(crumbs) + f'<script>window.WARTABIYE_ROUTE={json.dumps("qayb-" + slug(k))}</script>')
    page = subpage(head(f'{title} | Wartabiye TV', desc, url, LOGO, 'website', extra), None, 'homeView', 'sections', base='../../',
                   home_pre={'list': ''.join(row(x) for x in items)})
    page = page.replace('<h2 id="listTitle" data-i18n="latest">Wararka cusub</h2>', f'<h1 id="listTitle">{esc(k)}</h1>', 1)
    write(os.path.join(root, 'qayb', slug(k), 'index.html'), page, cat_wanted, ver=True)
for f in glob.glob(os.path.join(root, 'qayb', '*', 'index.html')):
    if f not in cat_wanted:
        os.remove(f)

def w3c(s):
    d = parse(s)
    return d.isoformat(timespec='seconds') if d else ''


def lm(s):
    t = w3c(s)
    return f'<lastmod>{t}</lastmod>' if t else ''


newest = max((n.get('updatedAt') or n.get('publishedAt') or '' for n in public), default='')

# ---------- 2b. topic pages for Somali Google searches (owner's request, 22 Dec 2026; tools/topics.py) ----------
# wararka/<slug>/ ("Wararka Muqdisho"), wararka/ (every topic) and wararka-maanta/ (today's news). Written in Somali for
# search engines; assets/app.js (topicLang) shows a reader in another language the translated headlines.
topic_wanted, topic_urls = set(), []
TOPIC_GROUPS = ('place', 'subject', 'person', 'sport')
tn = lambda d: ' data-tn="' + esc(json.dumps(d, ensure_ascii=False)) + '"'   # the text in every language (assets/app.js topicLang)


def topic_chip(t):
    return f'<a class="chip" href="wararka/{t["slug"]}/"{tn(TOP.names(t))}>{esc(t["so"])}<small>{len(TOPIC_ITEMS[t["slug"]])}</small></a>'


def block_head(key_or_dict, more=False):
    d = TOP.UI[key_or_dict] if isinstance(key_or_dict, str) else key_or_dict
    return (f'<div class="blockhead"><h2{tn(d)}>{esc(d["so"])}</h2>'
            + (f'<a class="all" href="wararka/"{tn(TOP.UI["all"])}>{esc(TOP.UI["all"]["so"])}</a>' if more else '') + '</div>')


def news_list_page(items, n_cards=12, older=None):
    cards = ''.join(card(x, i == 0) for i, x in enumerate(items[:n_cards]))
    rest = items[n_cards:]
    return (f'<div class="cards tcards">{cards}</div>'
            + (f'<section class="secblock">{block_head(older or "older")}<ul class="archive">'
               + ''.join(f'<li><a href="{art_href(x)}">{esc(x.get("title"))}</a></li>' for x in rest)
               + '</ul></section>' if rest else ''))


def topic_page(route, title, h1, desc, intro, body, crumb, newest_at, depth='../'):
    url = f'{SITE_URL}{route}/'
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': c[0], 'item': c[1]} for i, c in enumerate([('Hoyga', SITE_URL)] + crumb + [(h1['so'], url)])]}
    extra = (ld({'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': h1['so'], 'description': desc, 'url': url, 'inLanguage': 'so', 'publisher': PUBLISHER})
             + ld(crumbs) + '<script>window.WARTABIYE_ROUTE="mowduuc"</script>')
    pre = (f'<div class="topicpage"><section class="hubhead somalia"><div class="wrap"><h1{tn(h1)}>{esc(h1["so"])}</h1><p>{esc(intro)}</p></div></section>'
           f'<div class="wrap">{body}</div></div>')
    write(os.path.join(root, route, 'index.html'), subpage(head(title, describe(desc, 200), url, LOGO, 'website', extra), pre, 'pageView', 'sections', base=depth),
          topic_wanted)
    topic_urls.append(f'<url><loc>{url}</loc>{lm(newest_at)}</url>')


def _newest(items):
    return max((x.get('updatedAt') or x.get('publishedAt') or '' for x in items), default='')


def other_topics(skip=None, key='more'):
    return (f'<section class="secblock">{block_head(key, True)}<div class="chips wrapchips">'
            + ''.join(topic_chip(t) for t in TOP.TOPICS if t['slug'] in TOPIC_LIVE and t['slug'] != skip) + '</div></section>')


for t in TOP.TOPICS:
    if t['slug'] not in TOPIC_LIVE:
        continue
    items = TOPIC_ITEMS[t['slug']][:60]
    older = {l: f'{TOP.UI["older"][l]}: {TOP.name(t, l)}' for l in TOP.UI['older']}
    body = news_list_page(items, older=older) + other_topics(t['slug'])
    topic_page(f'wararka/{t["slug"]}', f'Wararka {t["so"]} Maanta | Wartabiye TV', TOP.heading(t), t['desc'] + ' Wartabiye TV, af-Soomaali.',
               t['desc'], body, [('Mowduucyada', SITE_URL + 'wararka/')], _newest(items), '../../')

# wararka/: every topic, by group
hub = ''.join(f'<section class="secblock">{block_head(k)}<div class="chips wrapchips">'
              + ''.join(topic_chip(t) for t in TOP.TOPICS if t['slug'] in TOPIC_LIVE and t['kind'] == k) + '</div></section>'
              for k in TOPIC_GROUPS if any(t['slug'] in TOPIC_LIVE and t['kind'] == k for t in TOP.TOPICS))
hub_desc = ('Wararka Soomaaliya mowduuc mowduuc: Muqdisho, Puntland, Somaliland, Jubbaland, Baydhabo, Al-Shabaab, doorashada, '
            'baarlamaanka, Kenya, Itoobiya iyo kubadda cagta. Wartabiye TV.')
topic_page('wararka', 'Mowduucyada Wararka: Magaalooyinka iyo Gobollada | Wartabiye TV', TOP.UI['topics'], hub_desc, hub_desc, hub, [], newest)

# wararka-maanta/: today's news (the newest publishing day in Somalia time and the last 24 hours), by section
today_all = keep_today([x for x in public if not x.get('sponsored')], 0)
today_day = show_date(today_all[0].get('publishedAt'), 'so', False) if today_all else ''
blocks_t = ''
for key, f in (('somalia', lambda x: section(x) == 'somalia'), ('world', lambda x: section(x) == 'world'), ('sports', lambda x: section(x) == 'sports')):
    its = [x for x in today_all if f(x)]
    if its:
        blocks_t += f'<section class="secblock">{block_head(key)}' + news_list_page(its, 6 if key != 'sports' else 3, TOP.UI[key]) + '</section>'
blocks_t += other_topics(None, 'topics')
today_desc = (f'Wararka maanta {today_day}: wararka Soomaaliya, Muqdisho, dowlad goboleedyada, Bariga Afrika, caalamka iyo ciyaaraha, '
              f'af-Soomaali ({len(today_all)} war). Wartabiye TV.')
topic_page('wararka-maanta', f'Wararka Maanta {today_day} | Wartabiye TV', TOP.UI['today'],
           today_desc, f'{today_day}: wararkii ugu dambeeyay ee Soomaaliya iyo adduunka, af-Soomaali. Kuwa ugu cusub ayaa ugu horreeya.',
           blocks_t, [], _newest(today_all[:1]) or newest)
for f in glob.glob(os.path.join(root, 'wararka', '*', 'index.html')):
    if f not in topic_wanted:
        os.remove(f)

# ---------- 3. the homepage itself: real headlines and links in the HTML ----------
feat_ids = [f if isinstance(f, str) else (f or {}).get('article') for f in (SITE.get('featured') or [])]
# an editor's pick stays on top for 6 hours after publication, then returns to the normal order (as assets/app.js PICK_MS)
_pick_now = datetime.datetime.now(datetime.timezone.utc)
featured = [by_id[i] for i in feat_ids if i in by_id and parse(by_id[i].get('publishedAt'))
            and (_pick_now - parse(by_id[i].get('publishedAt'))).total_seconds() < 6 * 3600]
# owner's rule (29 Nov 2026): sports stories never appear on the homepage, only on the Sports page (as assets/app.js noSport)
home_public = [x for x in public if section(x) != 'sports']
featured = [x for x in featured if section(x) != 'sports']
# a story the owner pinned ("pinned": true, 15 Dec 2026) is the top tile until the pin is removed (as assets/app.js isPinned)
pinned = sorted([x for x in home_public if x.get('pinned') is True and not x.get('sponsored')], key=lambda x: x.get('publishedAt') or '', reverse=True)
featured = pinned + [x for x in featured if x not in pinned]


# The five headline tiles in the same order as assets/app.js renderHome (mixFeed, rankScore, the 72-hour pool and the
# lead with a photo), so on a phone the app keeps the photo that is already on screen instead of drawing another top
# story over it (faster first view, no jump and no second top photo to download; 24 Dec 2026).
def _ms(x):
    t = _ts(x)
    return t.timestamp() * 1000 if t else None


def _is_breaking(x, now):
    t = _ms(x)
    return bool(x.get('breaking')) and t is not None and now - t < 12 * 3600e3


def _rank_score(x, now):
    t = _ms(x)
    h = 1e4 if t is None else max(0, (now - t) / 36e5)
    fade = max(0, 1 - h / 12)
    if _is_breaking(x, now):
        h -= 6 * fade
    if x.get('important'):
        h -= 3 * fade
    if x.get('timeVerified') is False:
        h += 2
    return h


def _live_at(x):
    v = x.get('live') if isinstance(x.get('live'), dict) else {}
    t = _ts({'publishedAt': v.get('lastAt') or v.get('startedAt') or x.get('publishedAt')})
    return t.timestamp() * 1000 if t else 0


def _is_live(x, now):
    v = x.get('live')
    if not isinstance(v, dict) or v.get('active') is False or x.get('sponsored'):
        return False
    t = _live_at(x)
    return bool(t) and now - t < 24 * 3600e3


def _newest(xs):
    return sorted(xs, key=lambda x: _ms(x) or 0, reverse=True)


def _mix0(lst, now):
    q = [o[2] for o in sorted(((_rank_score(x, now), i, x) for i, x in enumerate(lst)), key=lambda o: (o[0], o[1]))]
    out = []
    while q:
        k, n = 0, len(out)
        if n >= 2 and section(out[n - 1]) == section(out[n - 2]):
            s0 = section(out[n - 1])
            for i in range(1, min(len(q), 4)):
                if section(q[i]) != s0:
                    k = i if section(q[0]) == s0 else 0
                    break
        out.append(q.pop(k))
    return out


def mix_feed(lst, now):
    live = sorted([x for x in lst if _is_live(x, now)], key=_live_at, reverse=True)
    rest = [x for x in lst if x not in live]
    pins = _newest([x for x in rest if x.get('pinned') is True and not x.get('sponsored')])
    rest = [x for x in rest if x not in pins]
    brk = _newest([x for x in rest if _is_breaking(x, now) and now - (_ms(x) or 0) < 3 * 3600e3])
    rest = [x for x in rest if x not in brk]
    return live + pins + brk + _mix0(rest, now)


_now_ms = _pick_now.timestamp() * 1000
_ranked = mix_feed([x for x in home_public if not x.get('sponsored')], _now_ms)
_fresh = [x for x in _ranked if _ms(x) is not None and _now_ms - _ms(x) < 72 * 3600e3]
pool = _fresh if len(_fresh) >= 5 else _fresh + [x for x in _ranked if x not in _fresh]
_has_img = lambda x: str(x.get('image') or '').lstrip('/').startswith(('img/', 'https://'))
lead = featured[0] if featured else next((x for x in pool if _has_img(x) and not x.get('sponsored')), pool[0] if pool else None)
mosaic = ([lead] if lead else []) + (featured[1:] + [x for x in pool if x not in featured and x is not lead])[:4]
rest = [x for x in public if x not in mosaic and section(x) == 'somalia'][:20]
blocks = ''
for route, key, sec in (('caalamka', 'latestWorld', 'world'),):
    its = [x for x in public if x not in mosaic and section(x) == sec][:6]
    if its:
        blocks += (f'<section class="secblock"><div class="blockhead"><h2>{esc(T(key))}</h2><a class="all" href="{route}/">{esc(T("seeAll"))} →</a></div>'
                   f'<div class="cards">' + ''.join(card(x) for x in its) + '</div></section>')
HOME_TITLE = 'Wartabiye TV | Wararka Soomaaliya, Muqdisho, Caalamka iyo Ciyaaraha'
HOME_DESC = ('Wartabiye TV: wararkii ugu dambeeyay ee Soomaaliya iyo Muqdisho, Bariga Afrika, caalamka iyo ciyaaraha, '
             'af-Soomaali. Warar la hubiyay oo maalin kasta la cusbooneysiiyo.')
website = {'@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE_URL + '#website', 'name': 'Wartabiye TV', 'alternateName': 'Wartabiye TV News',
           'url': SITE_URL, 'inLanguage': 'so', 'publisher': {'@id': ORG_ID}, 'copyrightHolder': {'@id': ORG_ID}}
verif = ''.join(f'<meta name="google-site-verification" content="{esc(t)}">\n' for t in ((SEO.get('verification') or {}).get('google') or [])
                if re.fullmatch(r'[A-Za-z0-9_-]{20,100}', str(t)))
bing = (SEO.get('verification') or {}).get('bing')
if bing and re.fullmatch(r'[A-Fa-f0-9]{20,64}', str(bing)):
    verif += f'<meta name="msvalidate.01" content="{esc(bing)}">\n'
home_seo = ('<!--seo-->\n' + head(HOME_TITLE, HOME_DESC, SITE_URL, LOGO, 'website', verif + ld(ORG) + ld(website)) + '<!--/seo-->')
home = tpl[:a] + home_seo + tpl[b:]
home = region(home, 'mosaic', ''.join(tile(x, i == 0) for i, x in enumerate(mosaic)) if mosaic else
              '<a class="tile big" href="./"><span class="ph none"></span><span class="in"><span class="cat" data-i18n="news">Wararka</span><h2 data-i18n="mosaicLoading">Wararkii ugu danbeeyay ayaa soo dhacaya</h2></span></a>')
home = region(home, 'list', ''.join(row(x) for x in rest))
if mosaic:  # the same headings the app shows, so nothing moves when it starts
    home = home.replace('id="mosaicHead" hidden', 'id="mosaicHead"', 1)
    home = home.replace('<h2 id="listTitle" data-i18n="latest">Wararka cusub</h2>', f'<h2 id="listTitle">{esc(T("eaBlock"))}</h2>', 1)
home = region(home, 'blocks', blocks)
home = region(home, 'ftrend', FOOT_TREND)
home = region(home, 'fcats', FOOT_CATS)
home = region(home, 'tick', TICK)
home = build_min.rewrite(with_ver(home))
if home != open(os.path.join(root, 'index.html'), encoding='utf-8').read():
    open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(home)

# ---------- 4. archive: every published article by day ----------
days = {}
for n in public:
    d = parse(n.get('publishedAt'))
    days.setdefault(d.astimezone(EAT).date().isoformat() if d else '', []).append(n)
arch = ''.join(f'<section class="secblock"><div class="blockhead"><h2>{esc(show_date(k + "T12:00:00+03:00", "so", False) if k else "—")}</h2></div><ul class="archive">'
               + ''.join(f'<li><a href="{art_href(x)}">{esc(x.get("title"))}</a></li>' for x in v) + '</ul></section>'
               for k, v in sorted(days.items(), reverse=True))
arch_url = SITE_URL + 'kaydka/'
arch_desc = f'Dhammaan wararka Wartabiye TV ({len(public)} war), maalin maalin: Soomaaliya, Bariga Afrika, caalamka iyo ciyaaraha.'
arch_pre = (f'<section class="hubhead somalia"><div class="wrap"><h1>Kaydka Wararka</h1><p>{esc(arch_desc)}</p></div></section>'
            f'<div class="wrap">{arch}</div>')
extra = (ld({'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': 'Kaydka Wararka', 'url': arch_url, 'inLanguage': 'so', 'publisher': PUBLISHER})
         + '<script>window.WARTABIYE_ROUTE="kaydka"</script>')
write(os.path.join(root, 'kaydka', 'index.html'), subpage(head('Kaydka Wararka | Wartabiye TV', arch_desc, arch_url, LOGO, 'website', extra),
                                                         arch_pre, 'pageView', 'sections'), set())

# ---------- 5. video pages: muuqaal/<id>.html with VideoObject structured data, only for public videos ----------
from media_rules import provider, parse_time  # noqa: E402
vids = []
vp = os.path.join(root, 'data', 'videos.json')
if os.path.exists(vp):
    vids = json.load(open(vp, encoding='utf-8')).get('videos', [])
now = datetime.datetime.now(datetime.timezone.utc)
vids = [v for v in vids if not (parse_time(v.get('publishAt')) and parse_time(v['publishAt']) > now)]
EMBED = {'youtube': 'https://www.youtube-nocookie.com/embed/{}', 'vimeo': 'https://player.vimeo.com/video/{}',
         'dailymotion': 'https://geo.dailymotion.com/player.html?video={}'}


def iso_duration(d):
    try:
        parts = [int(x) for x in str(d).split(':')]
    except ValueError:
        return None
    sec = 0
    for x in parts:
        sec = sec * 60 + x
    return f'PT{sec // 60}M{sec % 60}S' if sec else None


vwanted = set()
vdir = os.path.join(root, 'muuqaal')
for v in vids:
    url = f'{SITE_URL}muuqaal/{v["id"]}.html'
    title, desc = v.get('title', ''), describe(v.get('summary') or v.get('title') or '', 300)
    pv = next((provider(u) for u in (v.get('youtube'), v.get('embed'), v.get('file')) if provider(u)[0]), (None, None))
    thumb = v.get('thumbnail') or (f'https://i.ytimg.com/vi/{pv[1]}/hqdefault.jpg' if pv[0] == 'youtube' else '')
    thumb = (SITE_URL + thumb.lstrip('/')) if thumb and not thumb.startswith('https://') else (thumb or LOGO)
    obj = {'@context': 'https://schema.org', '@type': 'VideoObject', 'name': title[:100], 'description': desc,
           'thumbnailUrl': [thumb], 'uploadDate': v.get('publishedAt'), 'url': url, 'inLanguage': v.get('language') or 'so',
           'publisher': PUBLISHER}
    if pv[0] == 'file':
        obj['contentUrl'] = pv[1] if pv[1].startswith('https://') else SITE_URL + pv[1]
    elif pv[0] in EMBED:
        obj['embedUrl'] = EMBED[pv[0]].format(pv[1])
    if iso_duration(v.get('duration')):
        obj['duration'] = iso_duration(v['duration'])
    extra = (f'<meta property="og:video:url" content="{esc(obj.get("embedUrl") or obj.get("contentUrl") or url)}">\n' + ld(obj)
             + f'<script>window.WARTABIYE_ROUTE={json.dumps("muuqaal?v=" + v["id"])}</script>')
    pre = f'<div class="wrap"><h1>{esc(title)}</h1><p>{esc(desc)}</p></div>'
    write(os.path.join(vdir, v['id'] + '.html'), subpage(head(f'{title} | Wartabiye TV', desc, url, thumb, 'video.other', extra), pre, 'pageView', 'info'), vwanted)
for f in glob.glob(os.path.join(vdir, '*.html')):
    if f not in vwanted and os.path.basename(f) != 'index.html':
        os.remove(f)

# ---------- 6. sitemap.xml, news-sitemap.xml and RSS ----------


xesc = lambda s: html.escape(str(s or ''), quote=False)
urls = [f'<url><loc>{SITE_URL}</loc>{lm(newest)}</url>']
pages_updated = pages.get('updated') if isinstance(pages.get('updated'), str) else ''
for r in SECTIONS:
    urls.append(f'<url><loc>{SITE_URL}{r}/</loc>{lm(newest_of.get(r) or (pages_updated if r in INFO_ROUTES else ""))}</url>')
for r in sorted(k for k in newest_of if k.startswith('qayb/')):
    urls.append(f'<url><loc>{SITE_URL}{r}/</loc>{lm(newest_of[r])}</url>')
urls.append(f'<url><loc>{arch_url}</loc>{lm(newest)}</url>')
urls += topic_urls
if os.path.exists(os.path.join(root, 'games', 'index.html')):   # the Games Center (games/), a static page of its own
    urls.append(f'<url><loc>{SITE_URL}games/</loc></url>')
if os.path.exists(os.path.join(root, 'shaqooyin', 'index.html')):   # the Jobs page (shaqooyin/, tools/jobs_feed.py), a static page of its own
    urls.append(f'<url><loc>{SITE_URL}shaqooyin/</loc></url>')
for n in public:
    if n['id'] in THIN:   # noindex pages stay out of the sitemap
        continue
    langs = tr_pages.get(n['id'], [])
    alt = ''
    if langs:
        alt = (f'<xhtml:link rel="alternate" hreflang="so" href="{page_url(n)}"/>'
               + ''.join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{page_url(n, l)}"/>' for l in langs)
               + f'<xhtml:link rel="alternate" hreflang="x-default" href="{page_url(n)}"/>')
    im = f'<image:image><image:loc>{xesc(img_url(n["image"]))}</image:loc></image:image>' if n.get('image') else ''
    for lang in ['so'] + langs:
        urls.append(f'<url><loc>{page_url(n, lang)}</loc>{lm(n.get("updatedAt") or n.get("publishedAt"))}{alt}{im}</url>')
urls += [f'<url><loc>{SITE_URL}muuqaal/{xesc(v["id"])}.html</loc>{lm(v.get("publishedAt"))}</url>' for v in vids]
sm = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
      'xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + '\n'.join(urls) + '\n</urlset>\n')
open(os.path.join(root, 'sitemap.xml'), 'w', encoding='utf-8').write(sm)

# Google News: only articles published in the last 48 hours (Google's rule), never sponsored content, at most 1000
cutoff = now - datetime.timedelta(hours=NEWS_HOURS)
fresh = [n for n in public if parse(n.get('publishedAt')) and cutoff <= parse(n['publishedAt']) <= now + datetime.timedelta(minutes=10)
         and not n.get('sponsored')]
# Google News wants zh-cn / zh-tw for Chinese (not plain zh); hreflang links keep zh
NEWS_LANG = {'zh': 'zh-cn'}
# (29 Dec 2026) one Google News sitemap per language: news-sitemap.xml = Somali, news-sitemap-<lang>.xml = each translation
# (all listed in robots.txt). Google reads at most 1000 URLs per news sitemap, and 48 hours of stories in 11 languages is
# more than that, so one shared file would silently drop most translated stories. Every file is always written (an empty
# list when a language has no fresh story), so robots.txt never points at a missing file.
NEWS_FILES = ['so'] + list(LANGS)
nmap = {l: [] for l in NEWS_FILES}
for n in fresh:
    if n['id'] in THIN:
        continue
    for lang in ['so'] + tr_pages.get(n['id'], []):
        x = n if lang == 'so' else n[lang]
        nmap.setdefault(lang, []).append(
            f'<url><loc>{page_url(n, lang)}</loc><news:news><news:publication><news:name>Wartabiye TV</news:name>'
            f'<news:language>{NEWS_LANG.get(lang, lang)}</news:language></news:publication><news:publication_date>{w3c(n["publishedAt"])}</news:publication_date>'
            f'<news:title>{xesc(x.get("title"))}</news:title></news:news></url>')
nurls = []
for lang, rows in nmap.items():
    rows = rows[:1000]
    nurls += rows
    nsm = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
           'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n' + '\n'.join(rows) + ('\n' if rows else '') + '</urlset>\n')
    fn = 'news-sitemap.xml' if lang == 'so' else f'news-sitemap-{lang}.xml'
    open(os.path.join(root, fn), 'w', encoding='utf-8').write(nsm)


def rfc822(s):
    try:
        return format_datetime(datetime.datetime.fromisoformat(s.replace('Z', '+00:00')))
    except Exception:
        return ''


items = []
for n in public[:30]:
    link = f'{SITE_URL}war/{n["id"]}.html'
    items.append(f'<item><title>{esc(n.get("title"))}</title><link>{link}</link><guid isPermaLink="true">{link}</guid>'
                 f'<pubDate>{rfc822(n.get("publishedAt") or "")}</pubDate><category>{esc(n.get("category"))}</category>'
                 f'<description>{esc(n.get("summary"))}</description></item>')
rss = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Wartabiye TV</title>'
       f'<link>{SITE_URL}</link><description>Wararka Soomaaliya, Afrika, adduunka iyo ciyaaraha.</description><language>so</language>\n'
       + '\n'.join(items) + '\n</channel></rss>\n')
open(os.path.join(root, 'rss.xml'), 'w', encoding='utf-8').write(rss)
ntr = sum(len(v) for v in tr_pages.values())
print(f'{len(public)} article pages in war/ + {ntr} translated pages ({TR_MODE}; {removed} old removed) + {n_share} share pages, {len(SECTIONS)} section pages, '
      f'{len(cat_wanted)} category pages, {len(vids)} video pages, sitemap.xml ({len(urls)} URLs), news sitemaps ({len(nurls)} URLs in {len(nmap)} languages), rss.xml')
