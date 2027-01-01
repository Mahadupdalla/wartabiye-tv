"""The daily short video (1 Jan 2027, owner's pick "short videos"): 9:16, about 30-60 seconds, for TikTok, YouTube Shorts,
Facebook Reels, Instagram Reels and WhatsApp Status.

Every evening (.github/workflows/daily-short.yml) it takes the three main stories of the last 24 hours that have their own
photo (Somalia first, then the biggest other story), and makes one vertical video: an opening card, one scene per story
(its photo, a number, the title and the first sentence of the summary, the photo credit) and a closing card with
wartabiyetv.com. A Somali voice reads each scene (tools/ad_voice.py speak(): Azure AI Speech when its secrets are set,
otherwise the same Microsoft neural voice through edge-tts). Each scene lasts as long as its voice.

The video and a ready caption (title lines and hashtags) are attached to a GitHub release "short-YYYY-MM-DD"
(Releases on the repository page); the 14 newest are kept. Nothing is written to the website or the repository.

Every language of the website (1 Jan 2027, owner: "luuqad kasta ka dhig"): one video per language, with that language's
translation of the same kind of stories, its own voice (LANG_VOICE), words (UI) and fonts (Arabic right to left, Chinese
and Russian in Noto fonts). A language whose translations are missing that day is skipped, the others still come out.

Usage: python3 tools/daily_short.py [out dir] [lang ...]      python3 tools/daily_short.py test
"""
import json, os, re, subprocess, sys, tempfile
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import x_post  # noqa: E402

W, H, FPS = 1080, 1920, 30
FONTS = os.path.join(ROOT, 'mobile', 'assets', 'fonts')
VOICE = os.environ.get('VOICE_SO') or 'so-SO-UbaxNeural'
LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']
LANG_VOICE = {'so': VOICE, 'en': 'en-GB-SoniaNeural', 'ar': 'ar-SA-ZariyahNeural', 'fr': 'fr-FR-DeniseNeural',
              'nl': 'nl-NL-FennaNeural', 'it': 'it-IT-ElsaNeural', 'de': 'de-DE-KatjaNeural', 'tr': 'tr-TR-EmelNeural',
              'es': 'es-ES-ElviraNeural', 'zh': 'zh-CN-XiaoxiaoNeural', 'ru': 'ru-RU-SvetlanaNeural'}
# intro voice, intro title, outro title, outro voice, "Photo", breaking, caption first line, hashtags
UI = {
 'so': ('Wartabiye TV. Wararka ugu muhiimsan maanta.', 'WARARKA UGU MUHIIMSAN MAANTA', 'WARAR DHEERAAD AH',
        'Warar dheeraad ah ka akhri wartabiyetv.com. Nala soco.', 'Sawir', 'DEGDEG', 'Wararka ugu muhiimsan maanta',
        '#WartabiyeTV #Soomaaliya #WararkaSoomaaliya #Somalia #News'),
 'en': ('Wartabiye TV. Today\'s top stories.', 'TODAY\'S TOP STORIES', 'MORE NEWS',
        'Read more at wartabiyetv.com. Stay with us.', 'Photo', 'BREAKING', 'Today\'s top stories',
        '#WartabiyeTV #Somalia #SomaliaNews #Africa #News'),
 'ar': ('وارتابيي تي في. أبرز أخبار اليوم.', 'أبرز أخبار اليوم', 'المزيد من الأخبار',
        'اقرأ المزيد على wartabiyetv.com. ابقوا معنا.', 'صورة', 'عاجل', 'أبرز أخبار اليوم',
        '#WartabiyeTV #الصومال #أخبار_الصومال #أخبار'),
 'fr': ('Wartabiye TV. Les titres du jour.', 'LES TITRES DU JOUR', 'PLUS D\'INFOS',
        'Plus d\'informations sur wartabiyetv.com. Restez avec nous.', 'Photo', 'URGENT', 'Les titres du jour',
        '#WartabiyeTV #Somalie #Afrique #Actualités'),
 'nl': ('Wartabiye TV. Het belangrijkste nieuws van vandaag.', 'HET NIEUWS VAN VANDAAG', 'MEER NIEUWS',
        'Lees meer op wartabiyetv.com. Blijf bij ons.', 'Foto', 'BREAKING', 'Het belangrijkste nieuws van vandaag',
        '#WartabiyeTV #Somalië #Afrika #Nieuws'),
 'it': ('Wartabiye TV. Le notizie principali di oggi.', 'LE NOTIZIE DI OGGI', 'ALTRE NOTIZIE',
        'Leggi di più su wartabiyetv.com. Restate con noi.', 'Foto', 'ULTIM\'ORA', 'Le notizie principali di oggi',
        '#WartabiyeTV #Somalia #Africa #Notizie'),
 'de': ('Wartabiye TV. Die wichtigsten Nachrichten des Tages.', 'DIE NACHRICHTEN DES TAGES', 'MEHR NACHRICHTEN',
        'Mehr auf wartabiyetv.com. Bleiben Sie dran.', 'Foto', 'EILMELDUNG', 'Die wichtigsten Nachrichten des Tages',
        '#WartabiyeTV #Somalia #Afrika #Nachrichten'),
 'tr': ('Wartabiye TV. Günün öne çıkan haberleri.', 'GÜNÜN HABERLERİ', 'DAHA FAZLA HABER',
        'Daha fazlası wartabiyetv.com adresinde. Bizi takip edin.', 'Fotoğraf', 'SON DAKİKA', 'Günün öne çıkan haberleri',
        '#WartabiyeTV #Somali #Afrika #Haber'),
 'es': ('Wartabiye TV. Las noticias más importantes de hoy.', 'LAS NOTICIAS DE HOY', 'MÁS NOTICIAS',
        'Lea más en wartabiyetv.com. Siga con nosotros.', 'Foto', 'ÚLTIMA HORA', 'Las noticias más importantes de hoy',
        '#WartabiyeTV #Somalia #África #Noticias'),
 'zh': ('Wartabiye TV。今日要闻。', '今日要闻', '更多新闻', '更多新闻请访问 wartabiyetv.com。', '图片', '突发',
        '今日要闻', '#WartabiyeTV #索马里 #非洲 #新闻'),
 'ru': ('Wartabiye TV. Главные новости дня.', 'ГЛАВНЫЕ НОВОСТИ ДНЯ', 'БОЛЬШЕ НОВОСТЕЙ',
        'Читайте больше на wartabiyetv.com. Оставайтесь с нами.', 'Фото', 'СРОЧНО', 'Главные новости дня',
        '#WartabiyeTV #Сомали #Африка #Новости'),
}
MONTHS_L = {
 'en': 'January February March April May June July August September October November December',
 'fr': 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre',
 'nl': 'januari februari maart april mei juni juli augustus september oktober november december',
 'it': 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre',
 'de': 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember',
 'tr': 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık',
 'es': 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
 'ru': 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря',
 'ar': 'يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر',
}
DAYS_L = {
 'en': 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday',
 'fr': 'lundi mardi mercredi jeudi vendredi samedi dimanche',
 'nl': 'maandag dinsdag woensdag donderdag vrijdag zaterdag zondag',
 'it': 'lunedì martedì mercoledì giovedì venerdì sabato domenica',
 'de': 'Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag',
 'tr': 'Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi Pazar',
 'es': 'lunes martes miércoles jueves viernes sábado domingo',
 'ru': 'понедельник вторник среда четверг пятница суббота воскресенье',
 'ar': 'الاثنين الثلاثاء الأربعاء الخميس الجمعة السبت الأحد',
}
NOTO = '/usr/share/fonts/truetype/noto/'
NOTO_FONTS = {  # (bold, regular) for the scripts the website's own fonts do not have
 'ar': (NOTO + 'NotoSansArabic-Bold.ttf', NOTO + 'NotoSansArabic-Regular.ttf'),
 'ru': (NOTO + 'NotoSans-Bold.ttf', NOTO + 'NotoSans-Regular.ttf'),
 'zh': ('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'),
}
LANG = 'so'   # the language being made (set by make)
BLUE, RED, INK = (11, 92, 255), (230, 30, 42), (8, 20, 40)
MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar']
DAYS = ['Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimce', 'Sabti', 'Axad']
EAT = timezone(timedelta(hours=3))


def font(name, size):
    from PIL import ImageFont
    if LANG in NOTO_FONTS and name != 'logo':
        path = NOTO_FONTS[LANG][1 if name.startswith('SourceSerif') else 0]
        return ImageFont.truetype(path, max(12, int(size * (0.78 if LANG != 'zh' else 0.8))))
    return ImageFont.truetype(os.path.join(FONTS, 'ArchivoCond-900.ttf' if name == 'logo' else name), size)


RTL = lambda: LANG == 'ar'


def text(draw, xy, t, f, fill, anchor=None):
    """draw.text, right-aligned and right to left for Arabic (x is then the left margin of the same column)"""
    x, y = xy
    if RTL() and not re.search('[\u0600-\u06ff]', t):   # Latin only (a name, the site): the Arabic font has no Latin letters
        from PIL import ImageFont
        f = ImageFont.truetype(NOTO + ('NotoSans-Bold.ttf' if 'Bold' in f.path else 'NotoSans-Regular.ttf'), f.size)
        draw.text((x, y) if anchor else (W - x, y), t, font=f, fill=fill, anchor=anchor or 'ra')
        return
    if RTL() and anchor is None:
        draw.text((W - x, y), t, font=f, fill=fill, anchor='ra', direction='rtl')
    elif RTL():
        draw.text((x, y), t, font=f, fill=fill, anchor=anchor, direction='rtl')
    else:
        draw.text((x, y), t, font=f, fill=fill, anchor=anchor)


def tlen(draw, t, f):
    return draw.textlength(t, font=f, direction='rtl') if RTL() else draw.textlength(t, font=f)


def date_for(d, lang):
    if lang == 'so':
        return so_date(d)
    if lang == 'zh':
        return f'{d.year}年{d.month}月{d.day}日'
    m, wd = MONTHS_L[lang].split()[d.month - 1], DAYS_L[lang].split()[d.weekday()]
    if lang == 'en':
        return f'{wd}, {d.day} {m} {d.year}'
    if lang == 'de':
        return f'{wd}, {d.day}. {m} {d.year}'
    if lang == 'es':
        return f'{wd}, {d.day} de {m} de {d.year}'
    return f'{wd} {d.day} {m} {d.year}' if lang != 'ar' else f'{wd}، {d.day} {m} {d.year}'


def so_date(d):
    return f'{DAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]} {d.year}'


def first_sentence(t, limit=170):
    t = ' '.join((t or '').split())
    if LANG == 'zh':
        limit = limit // 2
        m = re.match(r'(.+?[。！？])', t)
        s = m.group(1) if m else t
        return s if len(s) <= limit else s[:limit] + '…'
    m = re.match(r'(.+?[.!?؟])(\s|$)', t)
    s = m.group(1) if m else t
    return s if len(s) <= limit else s[:limit].rsplit(' ', 1)[0] + '…'


def pick(news, now, n=3, lang='so'):
    """Up to n stories of the last 24 hours with their own photo: Somalia first (up to n-1), then the biggest other."""
    c = x_post.candidates(news, [], now, 24, lang=lang)
    so = [x for x in c if x.get('section') == 'somalia']
    other = [x for x in c if x.get('section') != 'somalia']
    out = so[:n - 1] + other[:1]
    out += [x for x in c if x not in out][:n - len(out)]
    return out[:n]


def wrap(draw, text, f, width):
    lines, line = [], ''
    if LANG == 'zh':   # no spaces between words: break between characters
        for ch in text:
            if draw.textlength(line + ch, font=f) <= width or not line:
                line += ch
            else:
                lines.append(line)
                line = ch
        return lines + ([line] if line else [])
    for w in text.split():
        t = (line + ' ' + w).strip()
        if tlen(draw, t, f) <= width or not line:
            line = t
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def cover(im, w, h):
    from PIL import Image
    r = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * r)), max(h, round(im.height * r))), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def backdrop(photo):
    from PIL import Image, ImageFilter, ImageEnhance
    bg = cover(photo, W, H).filter(ImageFilter.GaussianBlur(40))
    bg = ImageEnhance.Brightness(bg).enhance(0.35)
    return bg.convert('RGB')


def header(img, draw, date_text):
    from PIL import Image
    draw.rectangle((0, 0, W, 190), fill=BLUE)
    draw.rectangle((0, 190, W, 200), fill=RED)
    logo = Image.open(os.path.join(ROOT, 'img', 'logo.png')).convert('RGBA').resize((130, 130), Image.LANCZOS)
    img.paste(logo, (50, 30), logo)
    draw.text((205, 38), 'WARTABIYE', font=font('logo', 74), fill='white')
    tw = draw.textlength('WARTABIYE ', font=font('logo', 74))
    draw.rounded_rectangle((205 + tw, 44, 205 + tw + 92, 112), 10, fill=RED)
    draw.text((205 + tw + 14, 38), 'TV', font=font('logo', 74), fill='white')
    fd = font('ArchivoCond-700.ttf', 38)
    if RTL():
        draw.text((207, 124), date_text, font=fd, fill=(220, 232, 255), direction='rtl')
    else:
        draw.text((207, 124), date_text.upper(), font=fd, fill=(220, 232, 255))


def scene(story, i, total, date_text, out):
    from PIL import Image, ImageDraw
    photo = Image.open(os.path.join(ROOT, story['image'])).convert('RGB')
    img = backdrop(photo)
    draw = ImageDraw.Draw(img)
    header(img, draw, date_text)
    img.paste(cover(photo, W, 800), (0, 200))
    draw.rectangle((0, 1000, W, H), fill=INK)
    badge = f'{i}/{total}'
    bw = 40 + draw.textlength(badge, font=font('logo', 56))
    bx = W - 60 - bw if RTL() else 60
    draw.rounded_rectangle((bx, 1040, bx + bw, 1120), 14, fill=RED)
    draw.text((bx + 20, 1046), badge, font=font('logo', 56), fill='white')
    if story.get('breaking'):
        text(draw, (200, 1050), UI[LANG][5], font('ArchivoCond-900.ttf', 52), RED)
    y = 1150
    for size in (80, 72, 64, 58):   # the whole title, always: a smaller size before cutting anything
        ft = font('ArchivoCond-900.ttf', size)
        lines = wrap(draw, story['title'], ft, W - 120)
        if len(lines) <= 5:
            break
    for ln in lines[:6]:
        text(draw, (60, y), ln, ft, 'white')
        y += int(size * (1.12 if LANG not in NOTO_FONTS else 1.3))
    y += 20
    fs = font('SourceSerif4-400.ttf', 42)
    sl = wrap(draw, first_sentence(story.get('summary')), fs, W - 120)
    room = max(0, (1770 - y) // 54)
    if len(sl) > room:   # never stop in the middle of a sentence without saying so
        sl = sl[:room]
        if sl:
            sl[-1] = sl[-1].rsplit(' ', 1)[0] + '…'
    for ln in sl:
        text(draw, (60, y), ln, fs, (205, 215, 230))
        y += 54
    credit = (story.get('imageCredit') or '').strip()
    lic = (story.get('imageLicense') or '').strip()
    if credit:
        c = ('© ' if RTL() else UI[LANG][4] + ': ') + credit + (' · ' + lic if lic else '')
        fc = font('SourceSerif4-400.ttf', 26)
        while tlen(draw, c, fc) > W - 120 and len(c) > 20:
            c = c[:-2]
        text(draw, (60, 1868), c, fc, (150, 165, 185))
    if RTL():
        draw.text((60, 1840), 'wartabiyetv.com', font=font('logo', 40), fill='white', anchor='ls')
    else:
        draw.text((W - 60, 1840), 'wartabiyetv.com', font=font('logo', 40), fill='white', anchor='rs')
    img.save(out)


def card(title, sub, date_text, out, photo=None):
    from PIL import Image, ImageDraw
    img = backdrop(Image.open(os.path.join(ROOT, photo)).convert('RGB')) if photo else Image.new('RGB', (W, H), INK)
    draw = ImageDraw.Draw(img)
    logo = Image.open(os.path.join(ROOT, 'img', 'logo.png')).convert('RGBA').resize((420, 420), Image.LANCZOS)
    img.paste(logo, ((W - 420) // 2, 420), logo)
    ft = font('ArchivoCond-900.ttf', 96)
    y = 940
    for ln in wrap(draw, title, ft, W - 140):
        text(draw, (W // 2, y), ln, ft, 'white', anchor='ma')
        y += 108 if LANG not in NOTO_FONTS else 118
    fs = font('ArchivoCond-700.ttf', 52)
    for ln in wrap(draw, sub, fs, W - 140):
        text(draw, (W // 2, y + 30), ln, fs, (220, 232, 255), anchor='ma')
        y += 64
    draw.rectangle((0, H - 160, W, H), fill=BLUE)
    text(draw, (W // 2, H - 80), date_text if RTL() else date_text.upper(), font('ArchivoCond-800.ttf', 46), 'white', anchor='mm')
    img.save(out)


def seconds(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode().strip())


def clip(png, mp3, out, zoom=True):
    d = seconds(mp3) + 0.5
    vf = (f"zoompan=z='min(zoom+0.0004,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}" if zoom
          else f'fps={FPS},scale={W}:{H}')
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', str(FPS), '-i', png, '-i', mp3,
                           '-filter_complex', f'[0:v]{vf},format=yuv420p[v];[1:a]apad=pad_dur=0.5,aresample=44100[a]',
                           '-map', '[v]', '-map', '[a]', '-t', f'{d:.2f}', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21',
                           '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-r', str(FPS), out])


def words(s, lang):
    """the story's title and summary in this language"""
    x = s if lang == 'so' else (s.get(lang) or {})
    return x.get('title') or '', x.get('summary') or ''


def make(out_dir, now=None, lang='so', news=None):
    global LANG
    import ad_voice
    import news_store
    LANG = lang
    now = now or datetime.now(timezone.utc)
    day = now.astimezone(EAT)
    date_text = date_for(day, lang)
    if news is None:
        news = news_store.load(ROOT, default={'news': []}).get('news', [])
    import attribution  # the same rule as the website: Wartabiye TV's own words, no other outlet named
    stories = []
    for s in pick(news, now, lang=lang):
        t, sm = words(s, lang)
        stories.append(dict(s, title=attribution.clean(t, lang)[0], summary=attribution.clean(sm, lang)[0]))
    if not stories:
        print(f'{lang}: no story of the last 24 hours with its own photo and translation: no video.')
        return None
    ui, VOICE = UI[lang], LANG_VOICE[lang]
    os.makedirs(out_dir, exist_ok=True)
    tmp = tempfile.mkdtemp()
    parts = []
    intro = (ui[0], ui[1], 'Wartabiye TV')
    card(intro[1], intro[2], date_text, f'{tmp}/0.png', stories[0]['image'])
    ad_voice.speak(intro[0], VOICE, f'{tmp}/0.mp3')
    clip(f'{tmp}/0.png', f'{tmp}/0.mp3', f'{tmp}/0.mp4')
    parts.append(f'{tmp}/0.mp4')
    for i, s in enumerate(stories, 1):
        scene(s, i, len(stories), date_text, f'{tmp}/{i}.png')
        sep = '。' if lang == 'zh' else '. '
        ad_voice.speak(s['title'].rstrip('.。') + sep + first_sentence(s.get('summary'), 400), VOICE, f'{tmp}/{i}.mp3')
        clip(f'{tmp}/{i}.png', f'{tmp}/{i}.mp3', f'{tmp}/{i}.mp4')
        parts.append(f'{tmp}/{i}.mp4')
    k = len(stories) + 1
    card(ui[2], 'wartabiyetv.com', date_text, f'{tmp}/{k}.png')
    ad_voice.speak(ui[3], VOICE, f'{tmp}/{k}.mp3')
    clip(f'{tmp}/{k}.png', f'{tmp}/{k}.mp3', f'{tmp}/{k}.mp4', zoom=False)
    parts.append(f'{tmp}/{k}.mp4')
    with open(f'{tmp}/list.txt', 'w') as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    name = f'wartabiye-wararka-{day:%Y-%m-%d}-{lang}'
    video = os.path.join(out_dir, name + '.mp4')
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/list.txt', '-c', 'copy',
                           '-movflags', '+faststart', video])
    cap = [ui[6] + ' · ' + date_text, '']
    cap += [f'{i}. {s["title"]}' for i, s in enumerate(stories, 1)]
    cap += ['', ui[2].capitalize() + ': ' + ('https://www.wartabiyetv.com/?lang=' + lang if lang != 'so' else 'https://www.wartabiyetv.com'), '', ui[7]]
    open(os.path.join(out_dir, name + '.txt'), 'w', encoding='utf-8').write('\n'.join(cap) + '\n')
    credits = [f'{s["title"]} — {ui[4]}: {s.get("imageCredit") or "?"} · {s.get("imageLicense") or ""} · {s.get("imageSourceUrl") or ""}' for s in stories]
    meta = {'date': f'{day:%Y-%m-%d}', 'lang': lang, 'seconds': round(seconds(video), 1), 'stories': [s['id'] for s in stories], 'credits': credits,
            'video': os.path.basename(video), 'caption': name + '.txt'}
    json.dump(meta, open(os.path.join(out_dir, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False, indent=1))
    return meta


def make_all(out_dir, langs=None, now=None):
    """one video per language; a language that fails or has no translated stories is skipped, not the others"""
    import news_store
    news = news_store.load(ROOT, default={'news': []}).get('news', [])
    made = []
    for lang in langs or LANGS:
        try:
            if make(out_dir, now, lang, news):
                made.append(lang)
        except Exception as e:
            print(f'::warning::{lang}: no video ({type(e).__name__}: {e})')
    print('videos made:', ', '.join(made) or 'none')
    return made


def _test():
    global LANG
    assert first_sentence('Waa jumlad. Tan labaad.') == 'Waa jumlad.'
    assert so_date(datetime(2027, 1, 1)) == 'Jimce, 1 Janaayo 2027'
    assert date_for(datetime(2027, 1, 1), 'de') == 'Freitag, 1. Januar 2027'
    assert date_for(datetime(2027, 1, 1), 'zh') == '2027年1月1日'
    for l in LANGS:
        assert len(UI[l]) == 8 and l in LANG_VOICE and (l in ('so', 'zh') or l in MONTHS_L), l
    LANG = 'zh'
    assert first_sentence('第一句。第二句。') == '第一句。'
    LANG = 'so'
    os.environ['AD_VOICE_FAKE'] = '1'
    out = tempfile.mkdtemp()
    langs = (os.environ.get('SHORT_TEST_LANGS') or 'so,ar,zh,ru').split(',')
    for lang in langs:
        meta = make(out, lang=lang)
        assert meta and 10 < meta['seconds'] < 180, meta
        w, h = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height',
                                        '-of', 'csv=p=0', os.path.join(out, meta['video'])]).decode().strip().split(',')
        assert (int(w), int(h)) == (W, H), (w, h)
    print('daily_short test ok:', out)


if __name__ == '__main__':
    if sys.argv[1:2] == ['test']:
        _test()
    else:
        make_all(sys.argv[1] if len(sys.argv) > 1 else 'short', sys.argv[2:] or None)
