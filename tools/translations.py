"""Article translations (English, Arabic, French, Dutch, Italian, German, Turkish, Spanish, Chinese (Simplified), Russian) for the daily task and for checks.

Each article file data/news/<id>.json keeps the original Somali text in title/summary/body/imageAlt.
A translation is stored in the same file under "en", "ar", "fr", "nl", "it", "de", "tr", "es", "zh" or "ru":
  "en": {"title": ..., "summary": ..., "body": ..., "imageAlt": ..., "status": "auto", "hash": ...}
"status" is "auto" for a machine translation and "manual" for one the owner wrote or corrected in /admin/.
"hash" fingerprints the text as it was machine-translated; if someone edits it later, build_news.py
reports it as "manual". A translation that already exists is NEVER overwritten by this tool; the one thing it may add to an existing
translation is a missing imageAlt (photo description), when the Somali article has one.

  python3 tools/translations.py missing            list articles that lack a translation, or whose translation lacks the photo
                                                   description (imageAlt) the Somali has (JSON, Somali text included)
  python3 tools/translations.py owner              the same list, ONLY for the owner's own published articles ("by": "admin", posted in
                                                   /admin/ or published for Mahad) of the last 7 days that lack a whole language;
                                                   these are hidden in that language until translated (PR 261), so every news run
                                                   translates ALL of them first (tools/news_task_prompt.md STEP 7b)
  python3 tools/translations.py add <file.json>    add translations: {"<id>": {"en": {...}, "ar": {...}, "fr": {...}, "nl": {...}, "it": {...}, "de": {...}, "tr": {...}, "es": {...}}}
  python3 tools/translations.py verify [<ref>]     check that existing article files only GAINED translations since <ref> (default HEAD),
                                                   or were completed by tools/article_quality.py expand (unprotected articles only)
"""
import json, os, sys, glob, re, hashlib, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NEWS = os.path.join(root, 'data', 'news')
LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru')
FIELDS = ('title', 'summary', 'body', 'imageAlt')


def text_hash(t):
    s = '\n'.join(str(t.get(k) or '').strip() for k in ('title', 'summary', 'body'))
    return hashlib.sha1(s.encode('utf-8')).hexdigest()[:12]


def needs_alt(n, lang):
    """An existing translation without the photo description the Somali article has."""
    t = n.get(lang)
    return has(n, lang) and bool(str(n.get('imageAlt') or '').strip()) and not str(t.get('imageAlt') or '').strip()


def has(n, lang):
    t = n.get(lang)
    return isinstance(t, dict) and isinstance(t.get('title'), str) and t['title'].strip() != ''


def numbers(s):
    # digits only, so 47.45 (English) and 47,45 (French) both give ['47', '45']
    return sorted(re.findall(r'\d+', s or ''))


def load(path):
    return json.load(open(path, encoding='utf-8'))


def save(path, n):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(n, f, ensure_ascii=False, indent=2)


def is_owner(n):
    return n.get('by') == 'admin'


def missing(owner_only=False):
    out = []
    files = sorted(glob.glob(os.path.join(NEWS, '*.json')))
    if owner_only:
        import datetime
        since = (datetime.date.today() - datetime.timedelta(days=7)).isoformat()
        files = [f for f in files if os.path.basename(f)[:10] >= since]
    for f in files:
        n = load(f)
        if owner_only and not (is_owner(n) and n.get('published') is not False and [l for l in LANGS if not has(n, l)]):
            continue
        need = [l for l in LANGS if not has(n, l)]
        alt = [l for l in LANGS if needs_alt(n, l)]
        if need:
            out.append({'id': os.path.basename(f)[:-5], 'missing': need, **{k: n[k] for k in FIELDS if n.get(k)}})
        elif alt:
            out.append({'id': os.path.basename(f)[:-5], 'missingImageAlt': alt, 'imageAlt': n['imageAlt']})
    # the owner's own articles first (newest first): untranslated, they are hidden in the other 8 languages
    out.sort(key=lambda x: 0 if is_owner(load(os.path.join(NEWS, x['id'] + '.json'))) and x.get('missing') else 1)
    print(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"{len(out)} {'owner ' if owner_only else ''}article(s) need translations or photo descriptions", file=sys.stderr)


def add(src):
    data = load(src)
    added = skipped = refused = 0
    for nid, langs in data.items():
        path = os.path.join(NEWS, nid + '.json')
        if not re.fullmatch(r'[a-z0-9-]+', nid) or not os.path.isfile(path):
            print(f'{nid}: no such article, skipped'); refused += 1; continue
        n = load(path)
        so = ' '.join(str(n.get(k) or '') for k in ('title', 'summary', 'body'))
        changed = False
        for lang, t in langs.items():
            if lang not in LANGS or not isinstance(t, dict) or not str(t.get('title') or '').strip():
                print(f'{nid}/{lang}: empty or unknown language, skipped'); refused += 1; continue
            if has(n, lang):
                a = str(t.get('imageAlt') or '').strip()
                if a and needs_alt(n, lang):
                    n[lang]['imageAlt'] = a; changed = True; added += 1
                    print(f'{nid}/{lang}: already translated; added the missing photo description only'); continue
                print(f'{nid}/{lang}: already translated, kept as it is'); skipped += 1; continue
            if n.get('body') and not str(t.get('body') or '').strip():
                print(f'{nid}/{lang}: the Somali article has a body but the translation has none, refused'); refused += 1; continue
            tr = ' '.join(str(t.get(k) or '') for k in ('title', 'summary', 'body'))
            if numbers(so) != numbers(tr):
                print(f'{nid}/{lang}: numbers differ from the Somali text {numbers(so)} != {numbers(tr)}, refused'); refused += 1; continue
            block = {k: t[k].strip() for k in FIELDS if isinstance(t.get(k), str) and t[k].strip()}
            block['status'] = 'auto'
            block['hash'] = text_hash(block)
            n[lang] = block; changed = True; added += 1
        if changed:
            save(path, n)
    print(f'{added} translation(s) added, {skipped} kept (already there), {refused} refused')
    return 1 if refused and not added else 0


IMAGE_RULE_KEYS = {'image', 'imageAlt', 'imageCredit', 'imageLicense', 'imageSourceUrl', 'imageKind', 'imageRights', 'imageNote',
                   'imagePending', 'heldBy', 'heldAt', 'published', 'thumb', 'imageFocus'}


def image_rule_change(a, b):
    """Only the photo changed, by the photo rule: the article was taken off the site because it had no valid photo, or it
    got a photo chosen by tools/image_system.py enforce (selectedBy "image-rule"). Text and dates never change here."""
    changed = {k for k in set(a) | set(b) if a.get(k) != b.get(k)}
    for k in [k for k in changed if k in LANGS]:
        if isinstance(a.get(k), dict) and isinstance(b.get(k), dict) and \
                {x: y for x, y in a[k].items() if x != 'imageAlt'} == {x: y for x, y in b[k].items() if x != 'imageAlt'}:
            changed.discard(k)
    if not changed or not changed <= IMAGE_RULE_KEYS:
        return False
    if b.get('published') is False and b.get('imagePending') is True:
        return True
    return (b.get('imageRights') or {}).get('selectedBy') == 'image-rule' and bool(b.get('image'))


def verify(ref='HEAD'):
    """Existing files may only gain en/ar/fr/nl/it/de/tr blocks that were missing; nothing else may change."""
    bad = []
    files = subprocess.run(['git', 'diff', '--name-only', ref, '--', 'data/news/'], cwd=root, capture_output=True, text=True).stdout.split()
    for rel in files:
        old = subprocess.run(['git', 'show', f'{ref}:{rel}'], cwd=root, capture_output=True, text=True)
        if old.returncode != 0:
            continue  # a new file
        if not os.path.exists(os.path.join(root, rel)):
            bad.append(f'{rel}: deleted'); continue
        a, b = json.loads(old.stdout), load(os.path.join(root, rel))
        if b.get('expandedAt') != a.get('expandedAt'):
            # completed by tools/article_quality.py expand: allowed only for an unprotected article, within the standard
            import article_quality
            if not article_quality.allowed_change(a, b):
                bad.append(f'{rel}: changed, but not a valid completion by tools/article_quality.py expand')
            continue
        if image_rule_change(a, b):
            continue  # tools/image_system.py enforce / fallback / reject: no image, no publication (21 Nov 2026)
        for k in set(a) | set(b):
            if a.get(k) == b.get(k):
                continue
            if k in LANGS and not has(a, k) and has(b, k):
                continue
            if k in LANGS and has(a, k) and needs_alt(a, k) and {x: y for x, y in b[k].items() if x != 'imageAlt'} == {x: y for x, y in a[k].items() if x != 'imageAlt'}:
                continue  # only the missing photo description was added
            bad.append(f'{rel}: field "{k}" changed')
    print('\n'.join(bad) if bad else 'OK: existing articles only gained missing translations')
    return 1 if bad else 0


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'missing':
        missing()
    elif cmd == 'owner':
        missing(owner_only=True)
    elif cmd == 'add' and len(sys.argv) > 2:
        sys.exit(add(sys.argv[2]))
    elif cmd == 'verify':
        sys.exit(verify(sys.argv[2] if len(sys.argv) > 2 else 'HEAD'))
    else:
        print(__doc__); sys.exit(2)
