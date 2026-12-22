"""data/news.json in parts (22 Dec 2026).

data/news.json had grown to 50 MB (every article with its full text in nine and more languages). GitHub warns above
50 MB and refuses a file above 100 MB, which would have stopped every news push. Since this change:

  data/news.json                 the INDEX: updatedAt, lastRunAt, lastSuccessAt, lastRunNote, "parts" and, in "news",
                                 one short line per published article (id, publishedAt, title, section, image ...),
                                 newest first, in the same order as before. Small (well under 1 MB per 3,000 articles).
  data/news-parts/<day>.json     the FULL articles (every field, every language), one file per 10 days of articles
                                 (<day> = YYYY-MM-01, YYYY-MM-11 or YYYY-MM-21, from the article id / publishedAt).
                                 About 8-10 MB each; a new period starts a new file, so no file keeps growing.

Nothing is deleted: every published article is in exactly one part, with every language it had before.
Every reader that needs the full articles calls load(); readers that only need ids, dates and titles (the live checks,
the watchdog) can keep reading data/news.json as before.

  python3 tools/news_store.py test     self-test (round trip, order, every field kept)
  python3 tools/news_store.py stats    sizes of the index and the parts
"""
import json, os, re, glob, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARTS_DIR = 'data/news-parts'
FORMAT = 2
# what each index line keeps (only fields that exist on the article)
INDEX_KEYS = ('id', 'publishedAt', 'updatedAt', 'title', 'section', 'category', 'country', 'image', 'thumb', 'published',
              'by', 'breaking', 'important', 'developing', 'sponsored')
META_KEYS = ('updatedAt', 'lastRunAt', 'lastSuccessAt', 'lastRunNote')


def part_of(n):
    """The 10-day period of an article: 'YYYY-MM-01' | 'YYYY-MM-11' | 'YYYY-MM-21' (from its id, else its date)."""
    for s in (n.get('id') or '', n.get('publishedAt') or ''):
        m = re.match(r'(\d{4})-(\d{2})-(\d{2})', str(s))
        if m:
            d = int(m.group(3))
            return f'{m.group(1)}-{m.group(2)}-{"01" if d <= 10 else "11" if d <= 20 else "21"}'
    return 'other'


def index_item(n):
    return {k: n[k] for k in INDEX_KEYS if k in n}


def compact(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))


def split(out):
    """out = {lastRunAt, lastSuccessAt, lastRunNote, news: [full articles]} -> (index dict without updatedAt,
    {part name: file text})."""
    groups, order = {}, []
    for n in out.get('news', []):
        p = part_of(n)
        if p not in groups:
            groups[p] = []
            order.append(p)
        groups[p].append(n)
    names = sorted(groups, reverse=True)
    texts = {p: compact({'part': p, 'news': groups[p]}) + '\n' for p in names}
    index = {k: out[k] for k in out if k != 'news'}
    index.update({'format': FORMAT, 'parts': [f'{PARTS_DIR}/{p}.json' for p in names],
                  'news': [index_item(n) for n in out.get('news', [])]})
    return index, texts


def write(out, root=ROOT, updated_at=None):
    """Write data/news.json (index) and data/news-parts/*.json. Files whose content did not change are not touched,
    parts of periods with no published article any more are removed. Returns True if anything changed."""
    index, texts = split(out)
    dst = os.path.join(root, 'data', 'news.json')
    pdir = os.path.join(root, PARTS_DIR)
    os.makedirs(pdir, exist_ok=True)
    changed = False
    for p, txt in texts.items():
        f = os.path.join(pdir, p + '.json')
        if os.path.exists(f) and open(f, encoding='utf-8').read() == txt:
            continue
        tmp = f + '.tmp'
        open(tmp, 'w', encoding='utf-8').write(txt)
        os.replace(tmp, f)
        changed = True
    for f in glob.glob(os.path.join(pdir, '*.json')):
        if os.path.basename(f)[:-5] not in texts:
            os.remove(f)
            changed = True
    try:
        old = json.load(open(dst, encoding='utf-8'))
    except Exception:
        old = {}
    if not changed and {k: v for k, v in old.items() if k != 'updatedAt'} == index:
        return False
    full = {'updatedAt': updated_at or old.get('updatedAt'), **index}
    tmp = dst + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(full, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, dst)
    return True


def join(index, read_part):
    """Rebuild the full {updatedAt, ..., news: [full articles]} from an index and a function that returns a part's
    parsed JSON from its path (relative to the site root). An older full data/news.json (no "parts") is returned as is.
    Articles are returned in the index order; an index line whose part is missing (a publication still on its way) is
    left out, an article that is only in a part (never) is added at the end."""
    if not isinstance(index, dict) or 'parts' not in index:
        return index
    full = {}
    for path in index.get('parts') or []:
        for n in (read_part(path) or {}).get('news', []):
            if n.get('id'):
                full[n['id']] = n
    news = []
    for o in index.get('news', []):
        n = full.pop(o.get('id'), None)
        if n is not None:
            news.append(n)
    news.extend(full.values())
    return {**{k: v for k, v in index.items() if k not in ('news', 'parts', 'format')}, 'news': news}


def load(root=ROOT, default=None):
    """The full data/news.json as it was before the split: {updatedAt, lastRunAt, ..., news: [every field]}."""
    try:
        index = json.load(open(os.path.join(root, 'data', 'news.json'), encoding='utf-8'))
    except Exception:
        if default is not None:
            return default
        raise
    return join(index, lambda p: json.load(open(os.path.join(root, p), encoding='utf-8')))


def load_git(rev='HEAD', root=ROOT):
    """The full news of a commit (git show), old or new format."""
    import subprocess
    show = lambda p: json.loads(subprocess.run(['git', '-C', root, 'show', f'{rev}:{p}'], capture_output=True, text=True, check=True).stdout)
    return join(show('data/news.json'), show)


def _test():
    import tempfile, copy
    arts = [
        {'id': '2026-12-22-b', 'publishedAt': '2026-12-22T08:00:00+03:00', 'title': 'B', 'body': 'x' * 50, 'en': {'title': 'B', 'body': 'y'}, 'section': 'world'},
        {'id': '2026-12-21-a', 'publishedAt': '2026-12-21T09:00:00+03:00', 'title': 'A', 'ar': {'title': 'أ', 'body': 'ب'}, 'breaking': True},
        {'id': '2026-12-20-c', 'publishedAt': '2026-12-22T07:00:00+03:00', 'title': 'C (id older than its date)'},
        {'id': '2026-11-02-d', 'publishedAt': '2026-11-02T10:00:00+03:00', 'title': 'D', 'es': {'title': 'D', 'body': 'e'}},
        {'id': 'no-date', 'title': 'E'},
    ]
    out = {'lastRunAt': 'r', 'lastSuccessAt': 's', 'lastRunNote': 'n', 'news': arts}
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'data'))
        assert write(copy.deepcopy(out), d, 'T1') is True
        got = load(d)
        assert got['news'] == arts, 'round trip changed the articles or their order'
        assert {k: got[k] for k in ('updatedAt', 'lastRunAt', 'lastSuccessAt', 'lastRunNote')} == {'updatedAt': 'T1', 'lastRunAt': 'r', 'lastSuccessAt': 's', 'lastRunNote': 'n'}
        idx = json.load(open(os.path.join(d, 'data', 'news.json'), encoding='utf-8'))
        assert [o['id'] for o in idx['news']] == [a['id'] for a in arts] and 'body' not in json.dumps(idx)
        assert sorted(os.listdir(os.path.join(d, PARTS_DIR))) == ['2026-11-01.json', '2026-12-11.json', '2026-12-21.json', 'other.json']
        mt = {f: os.path.getmtime(os.path.join(d, PARTS_DIR, f)) for f in os.listdir(os.path.join(d, PARTS_DIR))}
        assert write(copy.deepcopy(out), d, 'T2') is False, 'an unchanged rebuild must not touch the files'
        assert json.load(open(os.path.join(d, 'data', 'news.json')))['updatedAt'] == 'T1'
        out2 = copy.deepcopy(out); out2['news'] = out2['news'][:3]
        assert write(out2, d, 'T3') is True
        assert sorted(os.listdir(os.path.join(d, PARTS_DIR))) == ['2026-12-11.json', '2026-12-21.json'], 'empty periods are removed'
        assert {f: os.path.getmtime(os.path.join(d, PARTS_DIR, f)) for f in os.listdir(os.path.join(d, PARTS_DIR))} == {k: v for k, v in mt.items() if k in ('2026-12-11.json', '2026-12-21.json')}
        assert load(d)['news'] == arts[:3]
        # an older full data/news.json still loads
        json.dump(out, open(os.path.join(d, 'data', 'news.json'), 'w'))
        assert load(d)['news'] == arts
        # a part missing during a publication: its articles are left out, nothing breaks
        write(copy.deepcopy(out), d, 'T4'); os.remove(os.path.join(d, PARTS_DIR, 'other.json'))
        assert [n['id'] for n in join(json.load(open(os.path.join(d, 'data', 'news.json'))), lambda p: json.load(open(os.path.join(d, p))) if os.path.exists(os.path.join(d, p)) else None)['news']] == [a['id'] for a in arts[:4]]
    print('news_store test OK')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'stats'
    if cmd == 'test':
        _test()
    elif cmd == 'stats':
        f = os.path.join(ROOT, 'data', 'news.json')
        print(f'data/news.json {os.path.getsize(f) / 1e6:.2f} MB')
        for p in sorted(glob.glob(os.path.join(ROOT, PARTS_DIR, '*.json'))):
            print(f'{os.path.relpath(p, ROOT)} {os.path.getsize(p) / 1e6:.2f} MB')
    else:
        sys.exit(__doc__)
