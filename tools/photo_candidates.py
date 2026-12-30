"""Photo candidates for waiting stories, for an editor to LOOK AT before choosing (owner, 14 Dec 2026: "war dambe haka
tagin", never a photo of the wrong person or place). Run on GitHub's runner (photo-candidates.yml), where the owner's
WIKIMEDIA_API_TOKEN reaches the Commons API that answers HTTP 429 to the news machine.

    python3 tools/photo_candidates.py SPEC.json OUT_DIR

SPEC.json: {"<article id>": ["query", "cat:Commons category", ...], ...}
OUT_DIR gets, per article, <id>.jpg (a contact sheet: numbered thumbnails) and candidates.json (ref, licence, author,
size, title of every numbered tile). Nothing is attached or published here: the chosen refs go to data/photo-plan.json.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import image_system as I  # noqa: E402

TILE, COLS, PER_STORY = 300, 4, 12


def thumb_url(c):
    if c.get('provider') == 'commons' or str(c.get('ref', '')).startswith('File:'):
        return I.commons_urls(c['ref'], 330)[0]
    return c.get('thumb') or c.get('directUrl')


def sheet(paths, out):
    from PIL import Image, ImageDraw
    rows = (len(paths) + COLS - 1) // COLS or 1
    im = Image.new('RGB', (COLS * TILE, rows * TILE), (30, 30, 30))
    d = ImageDraw.Draw(im)
    for i, p in enumerate(paths):
        x, y = (i % COLS) * TILE, (i // COLS) * TILE
        if p:
            try:
                t = Image.open(p).convert('RGB')
                t.thumbnail((TILE - 8, TILE - 8))
                im.paste(t, (x + 4, y + 4))
            except Exception:  # noqa: BLE001
                pass
        d.rectangle((x + 4, y + 4, x + 44, y + 34), fill=(200, 0, 0))
        d.text((x + 12, y + 10), str(i + 1), fill=(255, 255, 255))
    im.save(out, 'JPEG', quality=80)


def main(spec_path, out_dir):
    spec = json.load(open(spec_path, encoding='utf-8'))
    os.makedirs(out_dir, exist_ok=True)
    allc = {}
    reg = I._json(I.REGISTRY, {}) or None   # which photos other stories already use (a reused photo is refused later)
    for nid, queries in spec.items():
        S = {'people': [], 'places': [], 'orgs': [], 'keywords': [], 'date': '', 'category': None, 'section': None}
        cands = []
        for q in queries:
            for prov in (['commons'] if q.startswith('cat:') else ['commons', 'openverse']):
                try:
                    got = I.gather(S, [q], [prov])
                except Exception as e:  # noqa: BLE001
                    print(f'{nid}: {q}: {prov}: {e}')
                    got = []
                for c in got[:6]:
                    if c['ref'] not in [x['ref'] for x in cands] and c.get('license'):
                        cands.append(dict(c, query=q))
        cands = cands[:PER_STORY]
        paths = []
        for i, c in enumerate(cands):
            p = os.path.join(out_dir, f'.t{i}.img')
            u = thumb_url(c)
            ok = I.fetch(u, out=p, tries=3, wait=4) if u else None
            if not ok and c.get('directUrl') and c.get('directUrl') != u:
                ok = I.fetch(c['directUrl'], out=p, tries=2, wait=4)   # Openverse thumbnails of Commons files often fail
            paths.append(p if ok else None)
        used = []
        for c, p in zip(cands, paths):
            try:
                conf = I.reuse_conflicts(nid, p, (c.get('pageUrl'), c.get('directUrl')), (), reg) if reg else []
            except Exception:  # noqa: BLE001
                conf = []
            used.append(conf[0]['article'] if conf else None)
        if cands:
            sheet(paths, os.path.join(out_dir, nid + '.jpg'))
        for p in paths:
            if p and os.path.exists(p):
                os.remove(p)
        allc[nid] = [{'n': i + 1, 'ref': c['ref'], 'license': c.get('license'), 'author': c.get('author'), 'width': c.get('width'),
                      'height': c.get('height'), 'title': c.get('title'), 'description': (c.get('description') or '')[:200],
                      'date': c.get('date'), 'pageUrl': c.get('pageUrl'), 'source': c.get('source'), 'query': c.get('query'), 'usedBy': used[i]} for i, c in enumerate(cands)]
        print(f'{nid}: {len(cands)} candidates')
    json.dump(allc, open(os.path.join(out_dir, 'candidates.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)




def diagnose(ids, out_dir):
    """Why the automatic rescue finds no photo for these drafts (30 Dec 2026): every step of _pick_certain / _pick_subject,
    run on GitHub's runner. Spec: {"__diag__": [ids]}. Written to OUT_DIR/diag.txt."""
    import io
    import contextlib
    os.makedirs(out_dir, exist_ok=True)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        for nid in ids:
            try:
                _, n = I.load(nid)
                S = I.subjects(n)
                qs = I.queries_for(S)
                print(f'### {nid}\n people={S["people"]} places={S["places"]} orgs={S["orgs"]}\n queries={qs}')
                del I.TRANSIENT[:]
                cands = I.gather(S, qs)
                print(f' gathered {len(cands)}: ' + ', '.join(sorted({str(c.get("provider")) for c in cands})))
                S2, ranked = I.rank(n, cands)
                for c in ranked[:10]:
                    print(f'  {c.get("score")} sure={I._sure(S2, c, n.get("category"))} {c.get("ref")} | {c.get("rejected")}')
                print(' transient hosts:', sorted({u.split("/")[2] for u in I.TRANSIENT}))
                pc = I._pick_certain(n)
                print(' pick_certain:', pc and (pc[0].get('ref'), pc[1]), 'alternates:', len(I.ALTERNATES.get(nid) or []))
                ps = I._pick_subject(n)
                print(' pick_subject:', ps and (ps[0].get('ref'), ps[1]))
            except Exception as e:  # noqa: BLE001
                print(f' error: {e!r}')
    open(os.path.join(out_dir, 'diag.txt'), 'w', encoding='utf-8').write(buf.getvalue())


if __name__ == '__main__':
    _spec = json.load(open(sys.argv[1], encoding='utf-8'))
    if '__diag__' in _spec:
        diagnose(_spec.pop('__diag__'), sys.argv[2])
        json.dump(_spec, open('/tmp/spec-rest.json', 'w'))
        if _spec:
            main('/tmp/spec-rest.json', sys.argv[2])
    else:
        main(sys.argv[1], sys.argv[2])
