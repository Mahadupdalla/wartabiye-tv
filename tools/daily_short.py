"""The daily short video (1 Jan 2027, owner's pick "short videos"): 9:16, about 30-60 seconds, for TikTok, YouTube Shorts,
Facebook Reels, Instagram Reels and WhatsApp Status.

Every evening (.github/workflows/daily-short.yml) it takes the three main stories of the last 24 hours that have their own
photo (Somalia first, then the biggest other story), and makes one vertical video: an opening card, one scene per story
(its photo, a number, the title and the first sentence of the summary, the photo credit) and a closing card with
wartabiyetv.com. A Somali voice reads each scene (tools/ad_voice.py speak(): Azure AI Speech when its secrets are set,
otherwise the same Microsoft neural voice through edge-tts). Each scene lasts as long as its voice.

The video and a ready caption (title lines and hashtags) are attached to a GitHub release "short-YYYY-MM-DD"
(Releases on the repository page); the 14 newest are kept. Nothing is written to the website or the repository.

Usage: python3 tools/daily_short.py <out dir> [--date YYYY-MM-DD]      python3 tools/daily_short.py test
"""
import json, os, re, subprocess, sys, tempfile
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import x_post  # noqa: E402

W, H, FPS = 1080, 1920, 30
FONTS = os.path.join(ROOT, 'mobile', 'assets', 'fonts')
VOICE = os.environ.get('VOICE_SO') or 'so-SO-UbaxNeural'
BLUE, RED, INK = (11, 92, 255), (230, 30, 42), (8, 20, 40)
MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar']
DAYS = ['Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimce', 'Sabti', 'Axad']
EAT = timezone(timedelta(hours=3))


def font(name, size):
    from PIL import ImageFont
    return ImageFont.truetype(os.path.join(FONTS, name), size)


def so_date(d):
    return f'{DAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]} {d.year}'


def first_sentence(t, limit=170):
    t = ' '.join((t or '').split())
    m = re.match(r'(.+?[.!?])(\s|$)', t)
    s = m.group(1) if m else t
    return s if len(s) <= limit else s[:limit].rsplit(' ', 1)[0] + '…'


def pick(news, now, n=3):
    """Up to n stories of the last 24 hours with their own photo: Somalia first (up to n-1), then the biggest other."""
    c = x_post.candidates(news, [], now, 24, lang='so')
    so = [x for x in c if x.get('section') == 'somalia']
    other = [x for x in c if x.get('section') != 'somalia']
    out = so[:n - 1] + other[:1]
    out += [x for x in c if x not in out][:n - len(out)]
    return out[:n]


def wrap(draw, text, f, width):
    lines, line = [], ''
    for w in text.split():
        t = (line + ' ' + w).strip()
        if draw.textlength(t, font=f) <= width or not line:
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
    draw.text((205, 38), 'WARTABIYE', font=font('ArchivoCond-900.ttf', 74), fill='white')
    tw = draw.textlength('WARTABIYE ', font=font('ArchivoCond-900.ttf', 74))
    draw.rounded_rectangle((205 + tw, 44, 205 + tw + 92, 112), 10, fill=RED)
    draw.text((205 + tw + 14, 38), 'TV', font=font('ArchivoCond-900.ttf', 74), fill='white')
    draw.text((207, 124), date_text.upper(), font=font('ArchivoCond-700.ttf', 38), fill=(220, 232, 255))


def scene(story, i, total, date_text, out):
    from PIL import Image, ImageDraw
    photo = Image.open(os.path.join(ROOT, story['image'])).convert('RGB')
    img = backdrop(photo)
    draw = ImageDraw.Draw(img)
    header(img, draw, date_text)
    img.paste(cover(photo, W, 800), (0, 200))
    draw.rectangle((0, 1000, W, H), fill=INK)
    badge = f'{i}/{total}'
    draw.rounded_rectangle((60, 1040, 60 + 40 + draw.textlength(badge, font=font('ArchivoCond-900.ttf', 56)), 1120), 14, fill=RED)
    draw.text((80, 1046), badge, font=font('ArchivoCond-900.ttf', 56), fill='white')
    if story.get('breaking'):
        draw.text((200, 1050), 'DEGDEG', font=font('ArchivoCond-900.ttf', 52), fill=RED)
    y = 1150
    for size in (80, 72, 64, 58):   # the whole title, always: a smaller size before cutting anything
        ft = font('ArchivoCond-900.ttf', size)
        lines = wrap(draw, story['title'], ft, W - 120)
        if len(lines) <= 5:
            break
    for ln in lines[:6]:
        draw.text((60, y), ln, font=ft, fill='white')
        y += int(size * 1.12)
    y += 20
    fs = font('SourceSerif4-400.ttf', 42)
    sl = wrap(draw, first_sentence(story.get('summary')), fs, W - 120)
    room = max(0, (1770 - y) // 54)
    if len(sl) > room:   # never stop in the middle of a sentence without saying so
        sl = sl[:room]
        if sl:
            sl[-1] = sl[-1].rsplit(' ', 1)[0] + '…'
    for ln in sl:
        draw.text((60, y), ln, font=fs, fill=(205, 215, 230))
        y += 54
    credit = (story.get('imageCredit') or '').strip()
    lic = (story.get('imageLicense') or '').strip()
    if credit:
        c = 'Sawir: ' + credit + (' · ' + lic if lic else '')
        fc = font('SourceSerif4-400.ttf', 26)
        while draw.textlength(c, font=fc) > W - 120 and len(c) > 20:
            c = c[:-2]
        draw.text((60, 1868), c, font=fc, fill=(150, 165, 185))
    draw.text((W - 60, 1840), 'wartabiyetv.com', font=font('ArchivoCond-800.ttf', 40), fill='white', anchor='rs')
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
        draw.text((W // 2, y), ln, font=ft, fill='white', anchor='ma')
        y += 108
    fs = font('ArchivoCond-700.ttf', 52)
    for ln in wrap(draw, sub, fs, W - 140):
        draw.text((W // 2, y + 30), ln, font=fs, fill=(220, 232, 255), anchor='ma')
        y += 64
    draw.rectangle((0, H - 160, W, H), fill=BLUE)
    draw.text((W // 2, H - 80), date_text.upper(), font=font('ArchivoCond-800.ttf', 46), fill='white', anchor='mm')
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


def make(out_dir, now=None):
    import ad_voice
    import news_store
    now = now or datetime.now(timezone.utc)
    day = now.astimezone(EAT)
    date_text = so_date(day)
    news = news_store.load(ROOT, default={'news': []}).get('news', [])
    import attribution  # the same rule as the website: Wartabiye TV's own words, no other outlet named
    stories = [dict(s, title=attribution.clean(s['title'], 'so')[0], summary=attribution.clean(s.get('summary') or '', 'so')[0])
               for s in pick(news, now)]
    if not stories:
        print('No story of the last 24 hours with its own photo: no video today.')
        return None
    os.makedirs(out_dir, exist_ok=True)
    tmp = tempfile.mkdtemp()
    parts = []
    intro = ('Wartabiye TV. Wararka ugu muhiimsan maanta.', 'WARARKA UGU MUHIIMSAN MAANTA', 'Wartabiye TV')
    card(intro[1], intro[2], date_text, f'{tmp}/0.png', stories[0]['image'])
    ad_voice.speak(intro[0], VOICE, f'{tmp}/0.mp3')
    clip(f'{tmp}/0.png', f'{tmp}/0.mp3', f'{tmp}/0.mp4')
    parts.append(f'{tmp}/0.mp4')
    for i, s in enumerate(stories, 1):
        scene(s, i, len(stories), date_text, f'{tmp}/{i}.png')
        ad_voice.speak(s['title'].rstrip('.') + '. ' + first_sentence(s.get('summary'), 400), VOICE, f'{tmp}/{i}.mp3')
        clip(f'{tmp}/{i}.png', f'{tmp}/{i}.mp3', f'{tmp}/{i}.mp4')
        parts.append(f'{tmp}/{i}.mp4')
    k = len(stories) + 1
    card('WARAR DHEERAAD AH', 'wartabiyetv.com', date_text, f'{tmp}/{k}.png')
    ad_voice.speak('Warar dheeraad ah ka akhri wartabiyetv.com. Nala soco.', VOICE, f'{tmp}/{k}.mp3')
    clip(f'{tmp}/{k}.png', f'{tmp}/{k}.mp3', f'{tmp}/{k}.mp4', zoom=False)
    parts.append(f'{tmp}/{k}.mp4')
    with open(f'{tmp}/list.txt', 'w') as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    name = f'wartabiye-wararka-{day:%Y-%m-%d}'
    video = os.path.join(out_dir, name + '.mp4')
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/list.txt', '-c', 'copy',
                           '-movflags', '+faststart', video])
    cap = ['Wararka ugu muhiimsan maanta · ' + date_text, '']
    cap += [f'{i}. {s["title"]}' for i, s in enumerate(stories, 1)]
    cap += ['', 'Warar dheeraad ah: https://www.wartabiyetv.com', '', '#WartabiyeTV #Soomaaliya #WararkaSoomaaliya #Somalia #News']
    open(os.path.join(out_dir, name + '.txt'), 'w', encoding='utf-8').write('\n'.join(cap) + '\n')
    credits = [f'{s["title"]} — Sawir: {s.get("imageCredit") or "?"} · {s.get("imageLicense") or ""} · {s.get("imageSourceUrl") or ""}' for s in stories]
    meta = {'date': f'{day:%Y-%m-%d}', 'seconds': round(seconds(video), 1), 'stories': [s['id'] for s in stories], 'credits': credits,
            'video': os.path.basename(video), 'caption': name + '.txt'}
    json.dump(meta, open(os.path.join(out_dir, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False, indent=1))
    return meta


def _test():
    assert first_sentence('Waa jumlad. Tan labaad.') == 'Waa jumlad.'
    assert so_date(datetime(2027, 1, 1)) == 'Jimce, 1 Janaayo 2027'
    os.environ['AD_VOICE_FAKE'] = '1'
    out = tempfile.mkdtemp()
    meta = make(out)
    assert meta and 20 < meta['seconds'] < 180, meta
    w, h = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height',
                                    '-of', 'csv=p=0', os.path.join(out, meta['video'])]).decode().strip().split(',')
    assert (int(w), int(h)) == (W, H), (w, h)
    print('daily_short test ok:', out)


if __name__ == '__main__':
    if sys.argv[1:2] == ['test']:
        _test()
    else:
        make(sys.argv[1] if len(sys.argv) > 1 else 'short')
