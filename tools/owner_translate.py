"""Translate the owner's own articles into the 8 other languages on the server, when they are published.

Why: articles Mahad posts in /admin/ (the Full editor) were saved in Somali only. The dashboard translated them only
while its page stayed open in a browser, so on the website they were missing (hidden) in English, Arabic, French,
Dutch, Italian, German, Turkish and Spanish until the next news task added the translations by hand.

This runs in .github/workflows/publish.yml right after every save, before the pages are built, so a new owner article
appears in all 9 languages in the same publication. It asks the admin Worker (workers/admin, address in
data/admin.json) at /ci/translate, which translates with Cloudflare Workers AI exactly like the dashboard
(src/translate.js). The workflow proves who it is with a GitHub OIDC token (permissions: id-token: write), so there is
no password or key to keep: the Worker accepts only tokens GitHub issued to this repository.

Rules (same as tools/translations.py add):
  * only the owner's articles ("by": "admin") of the last 7 days that are published or scheduled, unless the owner
    switched "Turjun si toos ah" off ("autoTranslate": false);
  * only a MISSING language is added; a translation that exists (machine or the owner's own) is never changed;
  * the translation must keep every number of the Somali text and must have a body when the Somali has one;
  * the result is stored as {"title", "summary", "body", "imageAlt", "status": "auto", "hash"}; nothing else changes.

  python3 tools/owner_translate.py run [--max N]      translate what is missing (writes data/news/*.json)
  python3 tools/owner_translate.py dry <id> [langs]   translate one article and print the result, write nothing
  python3 tools/owner_translate.py test               offline tests of the parsing and the rules
Outside GitHub Actions it prints a notice and exits 0: the news task still translates later, as before.
"""
import datetime, glob, json, os, sys, time, urllib.request, urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import translations as T  # noqa: E402

FIELDS = ('title', 'summary', 'body', 'imageAlt')
AUDIENCE = 'wartabiye-admin'


def clean(s):
    return str(s or '').replace('\r\n', '\n').strip()


# ------------------------------------------------------------------ the admin Worker (Workers AI)
class Worker:
    """POST <admin worker>/ci/translate with a GitHub OIDC token (workers/admin/src/ci.js)."""
    def __init__(self, base):
        self.base, self.tok, self.tok_at = base.rstrip('/') + '/', '', 0

    def token(self):
        if self.tok and time.time() - self.tok_at < 180:
            return self.tok
        url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=' + AUDIENCE
        req = urllib.request.Request(url, headers={'Authorization': 'bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
        with urllib.request.urlopen(req, timeout=30) as r:
            self.tok, self.tok_at = json.load(r)['value'], time.time()
        return self.tok

    def translate(self, lang, src):
        body = json.dumps({'lang': lang, **src}).encode()
        req = urllib.request.Request(self.base + 'ci/translate', data=body, method='POST', headers={
            'Authorization': 'Bearer ' + self.token(), 'Content-Type': 'application/json', 'User-Agent': 'wartabiye-publish'})
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f'worker {e.code}: {e.read()[:900].decode("utf-8", "replace")}')


def connect():
    if not (os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL') and os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')):
        return None  # not in GitHub Actions with "id-token: write"
    try:
        url = json.load(open(os.path.join(T.root, 'data', 'admin.json'), encoding='utf-8')).get('url') or ''
    except Exception:
        url = ''
    if not url.startswith('https://'):
        print('::warning::data/admin.json has no admin dashboard address; translation skipped')
        return None
    return Worker(url)


# ------------------------------------------------------------------ translation
def nums(s):
    # Arabic-Indic and Persian digits count as the same numbers
    s = str(s or '').translate(str.maketrans('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'))
    return T.numbers(s)


def problem(src, t, lang=''):
    """Why a translation cannot be used, or '' when it is fine (the rules of tools/translations.py add)."""
    if not clean(t.get('title')):
        return 'no title'
    if src.get('body') and not clean(t.get('body')):
        return 'no body'
    if src.get('summary') and not clean(t.get('summary')):
        return 'no summary'
    so = ' '.join(src.get(k) or '' for k in ('title', 'summary', 'body'))
    tr = ' '.join(t.get(k) or '' for k in ('title', 'summary', 'body'))
    a, b = set(nums(so)), set(nums(tr))
    if b - a:
        return f'numbers not in the Somali text: {sorted(b - a)[:8]}'
    # every number of the Somali must be there; a long article may lose at most 1 in 20 distinct numbers (a model
    # writes "the eighties" for 1980), a short one none
    if len(a - b) > len(a) // 20:
        return f'numbers missing: {sorted(a - b)[:8]}'
    # far too short: the model stopped early or left most of the article out
    if src.get('body') and len(clean(t.get('body'))) < (0.15 if lang == 'zh' else 0.45) * len(src['body']):
        return 'body much shorter than the Somali'
    return ''


def tidy(t, src):
    res = {k: clean(t.get(k)) for k in FIELDS if src.get(k) and clean(t.get(k))}
    if res.get('title'):
        res['title'] = res['title'].lstrip('#').strip().strip('*').strip()
    return res


class Quota(Exception):
    """Cloudflare's free daily allowance is used up: stop, the next publication (or the news task) goes on."""


def translate(w, lang, src, tries=2):
    """Up to three answers from the Worker (language model, else machine translation). Returns (block, engine) or (None, why)."""
    why = []
    for i in range(tries):
        try:
            r = w.translate(lang, src)
            t = tidy(r, src)
            p = problem(src, t, lang)
            if not p:
                return t, r.get('engine') or 'llm'
            why.append(p)
        except Exception as e:
            why.append(str(e))
            if '"quota"' in str(e):
                raise Quota(str(e))
            time.sleep(5 * (i + 1))
    return None, '; '.join(why)


def source(n):
    """The text the translations are made from: the language the owner wrote the article in ("origLang", set by the
    dashboard's "Written in", 30 Dec 2026), else the Somali text."""
    o = n.get('origLang')
    x = n.get(o) if o and o != 'so' else None
    if isinstance(x, dict) and clean(x.get('title')):
        return {**{k: clean(x.get(k)) for k in FIELDS}, 'from': o}
    return {k: clean(n.get(k)) for k in FIELDS}


def wanted(n, since):
    if not T.is_owner(n) or n.get('autoTranslate') is False:
        return False
    if n.get('published') is False and not n.get('publishAt'):
        return False  # a draft: translated when it is published
    return str(n.get('publishedAt') or n.get('publishAt') or '')[:10] >= since


def todo(days=7):
    since = (datetime.date.today() - datetime.timedelta(days=days)).isoformat()
    out = []
    for f in sorted(glob.glob(os.path.join(T.NEWS, '*.json')), reverse=True):
        if os.path.basename(f)[:10] < since:
            continue
        n = T.load(f)
        if wanted(n, since):
            need = [l for l in T.LANGS if not T.has(n, l)]
            if need:
                out.append((f, need))
    return out


def run(max_articles=6):
    jobs = todo()
    if not jobs:
        print('owner articles: all translated into the 8 languages')
        return 0
    cf = connect()
    if not cf:
        print(f'::notice::{len(jobs)} owner article(s) wait for translation; no translator access here, the news task translates them later')
        return 0
    done_any, stop = 0, False
    for f, need in jobs[:max_articles]:
        if stop:
            break
        n = T.load(f)
        src = source(n)
        nid = os.path.basename(f)[:-5]
        added, failed = [], []
        for lang in need:
            try:
                t, info = translate(cf, lang, src)
            except Quota:
                stop = True
                failed.append(f'{lang} (daily translation allowance used up)')
                break
            if t is None:
                failed.append(f'{lang} ({info})'); continue
            # re-read: never overwrite a translation written meanwhile
            if T.has(n, lang):
                continue
            block = {k: t[k] for k in FIELDS if t.get(k)}
            block['status'] = 'auto'
            block['hash'] = T.text_hash(block)
            n[lang] = block
            added.append(lang if info == 'llm' else f'{lang} ({info})')
        if added:
            T.save(f, n); done_any += 1
        print(f'{nid}: added {", ".join(added) or "nothing"}' + (f'; not yet: {"; ".join(failed)}' if failed else ''))
        if failed:
            print(f'::warning::{nid}: not translated yet into {", ".join(x.split(" ")[0] for x in failed)}; the next publication or the news task tries again')
    if len(jobs) > max_articles:
        print(f'{len(jobs) - max_articles} more owner article(s) are translated in the next publication')
    return 0


def dry(nid, langs):
    f = os.path.join(T.NEWS, nid + '.json')
    n = T.load(f)
    cf = connect()
    if not cf:
        print('no translator access (needs GitHub Actions with id-token: write)'); return 1
    src = source(n)
    bad = 0
    for lang in langs:
        t0 = time.time()
        try:
            t, info = translate(cf, lang, src)
        except Quota as e:
            print(f'--- {lang}: STOPPED, daily allowance used up ({str(e)[:200]})'); return 1
        if t is None:
            print(f'--- {lang}: FAILED {info}'); bad += 1; continue
        print(f'--- {lang} [{info}, {time.time() - t0:.0f}s] title: {t["title"]}')
        print('    summary:', (t.get('summary') or '')[:200])
        print('    body:', len(t.get('body') or ''), 'chars,', (t.get('body') or '').count('\n\n') + 1, 'paragraphs (Somali:',
              len(src['body']), 'chars,', src['body'].count('\n\n') + 1, 'paragraphs)')
        print('    body start:', (t.get('body') or '')[:240].replace('\n', ' / '))
    return 1 if bad else 0


def test():
    src = {'title': 'Madaxweyne oo 3 wasiir magacaabay', 'summary': 'Madaxweynaha ayaa 2026 magacaabay.', 'body': 'Qoraal kowaad.\n\n## Cinwaan\n\nQoraal labaad oo 15 eray.', 'imageAlt': ''}
    t = tidy({'title': '## **President appoints 3 ministers**', 'summary': 'The president appointed in 2026.', 'body': 'First text.\n\n## Heading\n\nSecond text of 15 words.', 'imageAlt': 'Photo', 'engine': 'llm', 'note': 'x'}, src)
    assert t == {'title': 'President appoints 3 ministers', 'summary': 'The president appointed in 2026.', 'body': 'First text.\n\n## Heading\n\nSecond text of 15 words.'}, t
    assert problem(src, t) == '', problem(src, t)
    assert problem(src, {**t, 'summary': 'The president appointed in 2025.'}).startswith('numbers not in')
    assert problem(src, {**t, 'summary': 'The president appointed.'}).startswith('numbers missing')
    assert problem(src, {**t, 'summary': 'الرئيس عين في ٢٠٢٦.'}) == ''
    assert problem(src, {**t, 'body': ''}) == 'no body'
    assert problem(src, {**t, 'body': 'Text 15.'}) == 'body much shorter than the Somali'

    class Fake:
        def __init__(self, answers): self.answers = list(answers)
        def translate(self, lang, s):
            a = self.answers.pop(0)
            if isinstance(a, Exception): raise a
            return a
    real_sleep, time.sleep = time.sleep, (lambda s: None)
    try:
        good = {**t, 'engine': 'llm'}
        assert translate(Fake([good]), 'en', src) == (t, 'llm')
        assert translate(Fake([{**t, 'summary': 'In 2025.'}, RuntimeError('worker 502'), {**good, 'engine': 'm2m'}]), 'en', src, tries=3) == (t, 'm2m')
        try:
            translate(Fake([RuntimeError('worker 502: {"error":"quota"}')]), 'en', src)
            assert False, 'quota must stop'
        except Quota:
            pass
        r, why = translate(Fake([{'title': ''}] * 3), 'en', src, tries=3)
        assert r is None and 'no title' in why
    finally:
        time.sleep = real_sleep
    # which articles: the owner's, published or scheduled, recent, not switched off
    since = '2026-12-01'
    base = {'by': 'admin', 'publishedAt': '2026-12-18T10:00:00+03:00'}
    assert wanted(base, since)
    assert wanted({**base, 'autoTranslate': True}, since)
    assert not wanted({**base, 'autoTranslate': False}, since)
    assert not wanted({**base, 'by': 'claude'}, since)
    assert not wanted({**base, 'published': False}, since)
    assert wanted({**base, 'published': False, 'publishAt': '2026-12-19T08:00:00+03:00'}, since)
    assert not wanted({**base, 'publishedAt': '2026-11-01T10:00:00+03:00'}, since)
    # "en": null (the Full editor saves empty languages like that) counts as missing
    assert not T.has({'en': None}, 'en')
    # outside GitHub Actions nothing breaks
    for k in ('ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'):
        os.environ.pop(k, None)
    assert connect() is None
    print('owner_translate: all tests passed')
    return 0


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'run':
        m = sys.argv.index('--max') if '--max' in sys.argv else -1
        sys.exit(run(int(sys.argv[m + 1]) if m > 0 else 6))
    elif cmd == 'dry' and len(sys.argv) > 2:
        sys.exit(dry(sys.argv[2], sys.argv[3].split(',') if len(sys.argv) > 3 else list(T.LANGS)))
    elif cmd == 'test':
        sys.exit(test())
    else:
        print(__doc__); sys.exit(2)
