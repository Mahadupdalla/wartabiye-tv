"""Make small card images: img/news/<name>.(jpg|png|webp) -> img/news/w480/<name>.webp (480px wide).
Cards and lists load these instead of the full photo, so the homepage downloads far less on phones.
A thumbnail is remade whenever the photo's CONTENT changes (SHA-256 kept in img/news/w480/sources.json), not by file
time: a fresh git checkout gives every file the same time, so a replaced photo could keep its old card thumbnail.
Thumbnails of deleted photos are removed. The category graphics (img/category/) have their own w480 versions.
Big pictures (7 Dec 2026): a heavy photo (over 250 KB or wider than 1600 px) also gets a 960px webp copy
(img/news/w960/<name>.webp), used for the top story and the article photo instead of the original, which is often
0.3-3 MB (some uploads are 10 MB PNGs). Light photos keep using the original. Animated pictures are left alone.
Needs Pillow (pip install pillow). Run before tools/build_news.py so news.json can point at them."""
import os, glob, json, hashlib, re, datetime
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src_dir = os.path.join(root, 'img', 'news')
LARGE_MIN_BYTES, LARGE_MIN_WIDTH = 250_000, 1600


def digest(p):
    h = hashlib.sha256()
    with open(p, 'rb') as fh:
        for b in iter(lambda: fh.read(1 << 16), b''): h.update(b)
    return h.hexdigest()


def make(width, quality, wanted_fn, recheck=False):
    """img/news/<name> -> img/news/w<width>/<name>.webp for every photo wanted_fn(path, image) accepts."""
    out_dir = os.path.join(src_dir, f'w{width}')
    os.makedirs(out_dir, exist_ok=True)
    made, wanted = 0, set()
    man_p = os.path.join(out_dir, 'sources.json')
    try: man = json.load(open(man_p))
    except Exception: man = {}
    new_man = {}
    for f in sorted(glob.glob(os.path.join(src_dir, '*'))):
        if not os.path.isfile(f) or os.path.splitext(f)[1].lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
            continue
        dst = os.path.join(out_dir, os.path.splitext(os.path.basename(f))[0] + '.webp')
        name = os.path.basename(dst)
        d = digest(f)
        if os.path.exists(dst) and man.get(name) == d and not recheck:
            wanted.add(dst); new_man[name] = d
            continue
        if os.path.exists(dst) and man.get(name) == d:
            try:
                keep = wanted_fn(f, Image.open(f))
            except Exception:
                keep = False
            if keep:
                wanted.add(dst); new_man[name] = d
            continue
        try:
            im = Image.open(f)
            if not wanted_fn(f, im):
                continue
            wanted.add(dst); new_man[name] = d
            im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
            if im.width > width:
                im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
            im.save(dst, 'WEBP', quality=quality, method=6)
            made += 1
        except Exception as e:  # a broken upload must not stop publishing; the page then uses the full image
            wanted.discard(dst); new_man.pop(name, None)
            print('skip', os.path.basename(f), e)
    removed = 0
    for f in glob.glob(os.path.join(out_dir, '*.webp')):
        if f not in wanted:
            os.remove(f); removed += 1
    with open(man_p, 'w') as fh:
        json.dump(dict(sorted(new_man.items())), fh, indent=0)
        fh.write('\n')
    return made, len(wanted), removed


made, total, removed = make(480, 72, lambda f, im: True)
print(f'thumbnails: {made} made, {total} total, {removed} removed')
heavy = lambda f, im: (os.path.getsize(f) > LARGE_MIN_BYTES or im.width > LARGE_MIN_WIDTH) and getattr(im, 'n_frames', 1) == 1

# Phones (24 Dec 2026): the top story and the article photo fill a phone's width (about 720-1100 real pixels), so without a
# 960px copy a phone downloaded the original photo (a 1280px JPG of about 220 KB) for the first picture it shows. Photos of
# the last MID_DAYS days that are wider than 960px now get the 960px webp copy too (about 70 KB); after MID_DAYS days a
# light photo's copy is removed again (only heavy photos keep theirs), so the site does not grow.
MID_DAYS = 14
mid_from = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=MID_DAYS)).strftime('%Y-%m-%d')


def recent_photo(f, im, wider=480):
    m = re.match(r'(\d{4}-\d{2}-\d{2})', os.path.basename(f))
    return bool(m) and m.group(1) >= mid_from and im.width > wider and getattr(im, 'n_frames', 1) == 1


made, total, removed = make(960, 66, lambda f, im: heavy(f, im) or recent_photo(f, im, 960), recheck=True)
print(f'960px copies of heavy and recent photos: {made} made, {total} total, {removed} removed')

# Phone-sized card photos (22 Dec 2026): a phone shows a card about 380 px wide on a screen with 2-3 pixels per point, so
# it picked the original photo (often 150-250 KB) over the 480px copy. A 720px webp copy (about 50 KB) fits it. Only
# photos of the last MID_DAYS days (by the date at the start of the file name) get one, and older copies are removed,
# so the site does not grow: older stories keep the 480px copy and the original.
made, total, removed = make(720, 66, recent_photo, recheck=True)
print(f'720px copies of recent photos: {made} made, {total} total, {removed} removed')
