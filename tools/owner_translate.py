"""Translate the owner's own articles into the 8 other languages on the server, when they are published.

Why: articles Mahad posts in /admin/ (the Full editor) were saved in Somali only. The dashboard translated them only
while its page stayed open in a browser, so on the website they were missing (hidden) in English, Arabic, French,
Dutch, Italian, German, Turkish and Spanish until the next news task added the translations by hand.

This runs in .github/workflows/publish.yml right after every save, before the pages are built, so a new owner article
appears in all 9 languages in the same publication. It uses Cloudflare Workers AI (the same model as the dashboard,
src/translate.js) through the Cloudflare API with the repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID,
which the admin deploy already uses. No other service, no new key.

Rules (same as tools/translations.py add):
  * only the owner's articles ("by": "admin") of the last 7 days that are published or scheduled, unless the owner
    switched "Turjun si toos ah" off ("autoTranslate": false);
  * only a MISSING language is added; a translation that exists (machine or the owner's own) is never changed;
  * the translation must keep every number of the Somali text and must have a body when the Somali has one;
  * the result is stored as {"title", "summary", "body", "imageAlt", "status": "auto", "hash"}; nothing else changes.

  python3 tools/owner_translate.py run [--max N]      translate what is missing (writes data/news/*.json)
  python3 tools/owner_translate.py dry <id> [langs]   translate one article and print the result, write nothing
  python3 tools/owner_translate.py test               offline tests of the parsing and the rules
Without the Cloudflare secrets it prints a notice and exits 0: the news task still translates later, as before.
"""
import datetime, glob, json, os, re, sys, time, urllib.request, urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import translations as T  # noqa: E402

LANG_NAMES = {'en': 'English', 'ar': 'Arabic', 'fr': 'French', 'nl': 'Dutch', 'it': 'Italian', 'de': 'German', 'tr': 'Turkish', 'es': 'Spanish'}
MODEL = '@cf/google/gemma-3-12b-it'
FALLBACK = '@cf/meta/m2m100-1.2b'
API = 'https://api.cloudflare.com/client/v4'
MARK = {'title': 'TITLE', 'summary': 'SUMMARY', 'body': 'BODY', 'imageAlt': 'IMAGE_ALT'}


def clean(s):
    return str(s or '').replace('\r\n', '\n').strip()


# ------------------------------------------------------------------ Cloudflare
class CF:
    def __init__(self, token, account):
        self.token, self.account = token, account

    def call(self, method, path, body=None, timeout=120):
        req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                     headers={'Authorization': 'Bearer ' + self.token, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                j = json.load(e)
            except Exception:
                j = {}
            msg = '; '.join(str(x.get('message')) for x in (j.get('errors') or []) if isinstance(x, dict)) or str(e)
            raise RuntimeError(f'Cloudflare {e.code}: {msg}')

    def run(self, model, body, tries=3):
        last = None
        for i in range(tries):
            try:
                j = self.call('POST', f'/accounts/{self.account}/ai/run/{model}', body)
                if j.get('success') is False:
                    raise RuntimeError('; '.join(str(x.get('message')) for x in j.get('errors') or []))
                return j.get('result')
            except Exception as e:  # network hiccup or a busy model: wait and try again
                last = e
                if 'Cloudflare 40' in str(e) and 'Cloudflare 408' not in str(e) and 'Cloudflare 429' not in str(e):
                    break  # permission or bad request: trying again does not help
                time.sleep(4 * (i + 1))
        raise last


def connect():
    token = clean(os.environ.get('CLOUDFLARE_API_TOKEN'))
    given = re.sub(r'[\s"]', '', os.environ.get('CLOUDFLARE_ACCOUNT_ID') or '')
    if not token:
        return None
    cf = CF(token, given)
    # the account ID secret may be off (the admin deploy found that once): use the token's own account then
    try:
        ids = [a['id'] for a in (cf.call('GET', '/accounts?per_page=50', timeout=30).get('result') or [])]
    except Exception as e:
        print(f'::warning::Cloudflare did not accept the token for translation ({e})')
        return None
    if given in ids:
        return cf
    if len(ids) == 1:
        cf.account = ids[0]
        return cf
    if given:
        return cf
    print('::warning::no Cloudflare account found for translation')
    return None


# ------------------------------------------------------------------ translation
def prompt(lang, src):
    parts = []
    for k in ('title', 'summary', 'body', 'imageAlt'):
        if src.get(k):
            parts.append(f'<<<{MARK[k]}>>>\n{src[k]}')
    system = (f'You are the professional translator of Wartabiye TV, a Somali news website. Translate the Somali news article '
              f'you receive into {LANG_NAMES[lang]}. Rules: translate faithfully and completely, in clear news style; keep every '
              f'name, number, date and quotation exactly, and write every number with the same digits; keep the paragraph '
              f'breaks (empty lines); keep a line starting with "## " as a subheading starting with "## ", a line starting with '
              f'">" as a quotation starting with ">", and **bold** marks; keep "Wartabiye TV" unchanged; do not add notes, '
              f'comments, explanations, sources or any text that is not in the article. Answer with the same sections and the '
              f'same markers (<<<TITLE>>>, <<<SUMMARY>>>, <<<BODY>>>, <<<IMAGE_ALT>>>) in the same order, each followed by '
              f'its translation, and nothing else.')
    return [{'role': 'system', 'content': system}, {'role': 'user', 'content': '\n\n'.join(parts)}]


def parse(text, src):
    """The model's answer -> {field: text}. Accepts the marker format and, as a fallback, JSON."""
    if isinstance(text, dict):
        text = text.get('response', '')
    t = clean(text)
    t = re.sub(r'^```[a-z]*\s*|```\s*$', '', t).strip()
    out = {}
    marks = list(re.finditer(r'<<<\s*(TITLE|SUMMARY|BODY|IMAGE_ALT)\s*>>>', t))
    for i, m in enumerate(marks):
        k = {v: k for k, v in MARK.items()}[m.group(1)]
        end = marks[i + 1].start() if i + 1 < len(marks) else len(t)
        out[k] = clean(t[m.end():end])
    if not out:
        a, b = t.find('{'), t.rfind('}')
        if a >= 0 and b > a:
            try:
                j = json.loads(t[a:b + 1])
                out = {k: clean(j.get(k)) for k in MARK if isinstance(j.get(k), str)}
            except Exception:
                pass
    res = {k: v for k, v in out.items() if src.get(k) and v}
    if res.get('title'):
        res['title'] = res['title'].lstrip('#').strip().strip('*').strip()
    return res


def problem(src, t):
    """Why a translation cannot be used, or '' when it is fine (the rules of tools/translations.py add)."""
    if not clean(t.get('title')):
        return 'no title'
    if src.get('body') and not clean(t.get('body')):
        return 'no body'
    if src.get('summary') and not clean(t.get('summary')):
        return 'no summary'
    so = ' '.join(src.get(k) or '' for k in ('title', 'summary', 'body'))
    tr = ' '.join(t.get(k) or '' for k in ('title', 'summary', 'body'))
    if T.numbers(so) != T.numbers(tr):
        return f'numbers differ {T.numbers(so)} != {T.numbers(tr)}'
    # far too short: the model stopped early or left most of the article out
    if src.get('body') and len(clean(t.get('body'))) < 0.45 * len(src['body']):
        return 'body much shorter than the Somali'
    return ''


def via_llm(cf, lang, src):
    r = cf.run(MODEL, {'messages': prompt(lang, src), 'max_tokens': 8000, 'temperature': 0.2})
    return parse(r, src)


def via_m2m(cf, lang, src):
    def one(s):
        s = clean(s)
        if not s:
            return ''
        pre = re.match(r'^(##\s+|>\s*)', s)
        r = cf.run(FALLBACK, {'text': s[pre.end():] if pre else s, 'source_lang': 'so', 'target_lang': lang})
        return ((pre.group(1) if pre else '') + clean((r or {}).get('translated_text'))).strip()
    out = {}
    for k in MARK:
        if not src.get(k):
            continue
        if k == 'body':
            out['body'] = '\n\n'.join(x for x in (one(p) for p in re.split(r'\n{2,}', src['body'])) if x)
        else:
            out[k] = one(src[k])
    return {k: v for k, v in out.items() if v}


def translate(cf, lang, src):
    """Two tries with the language model, then the plain machine translation. Returns (block, engine) or (None, why)."""
    why = ''
    for attempt in range(2):
        try:
            t = via_llm(cf, lang, src)
            why = problem(src, t)
            if not why:
                return t, 'llm'
        except Exception as e:
            why = str(e)
    try:
        t = via_m2m(cf, lang, src)
        w2 = problem(src, t)
        if not w2:
            return t, 'm2m'
        why += f'; fallback: {w2}'
    except Exception as e:
        why += f'; fallback: {e}'
    return None, why


def source(n):
    return {k: clean(n.get(k)) for k in MARK}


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
        print(f'::notice::{len(jobs)} owner article(s) wait for translation; no Cloudflare access here, the news task translates them later')
        return 0
    done_any = 0
    for f, need in jobs[:max_articles]:
        n = T.load(f)
        src = source(n)
        nid = os.path.basename(f)[:-5]
        added, failed = [], []
        for lang in need:
            t, info = translate(cf, lang, src)
            if t is None:
                failed.append(f'{lang} ({info})'); continue
            # re-read: never overwrite a translation written meanwhile
            if T.has(n, lang):
                continue
            block = {k: t[k] for k in MARK if t.get(k)}
            block['status'] = 'auto'
            block['hash'] = T.text_hash(block)
            n[lang] = block
            added.append(lang if info == 'llm' else lang + '*')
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
        print('no Cloudflare access'); return 1
    src = source(n)
    bad = 0
    for lang in langs:
        t0 = time.time()
        t, info = translate(cf, lang, src)
        if t is None:
            print(f'--- {lang}: FAILED {info}'); bad += 1; continue
        print(f'--- {lang} [{info}, {time.time() - t0:.0f}s] title: {t["title"]}')
        print('    summary:', (t.get('summary') or '')[:200])
        print('    body:', len(t.get('body') or ''), 'chars,', (t.get('body') or '').count('\n\n') + 1, 'paragraphs (Somali:',
              len(src['body']), 'chars,', src['body'].count('\n\n') + 1, 'paragraphs)')
        print('    body start:', (t.get('body') or '')[:240].replace('\n', ' / '))
    return 1 if bad else 0


def test():
    src = {'title': 'Madaxweyne oo 3 wasiir magacaabay', 'summary': 'Madaxweynaha ayaa 2026 magacaabay.', 'body': 'Qoraal kowaad.\n\n## Cinwaan\n\nQoraal labaad oo 15 eray.', 'imageAlt': 'Sawir'}
    ans = '<<<TITLE>>>\n**President appoints 3 ministers**\n\n<<<SUMMARY>>>\nThe president appointed in 2026.\n\n<<<BODY>>>\nFirst text.\n\n## Heading\n\nSecond text of 15 words.\n<<<IMAGE_ALT>>>\nPhoto'
    t = parse(ans, src)
    assert t == {'title': 'President appoints 3 ministers', 'summary': 'The president appointed in 2026.', 'body': 'First text.\n\n## Heading\n\nSecond text of 15 words.', 'imageAlt': 'Photo'}, t
    assert problem(src, t) == '', problem(src, t)
    # JSON answers still work
    t2 = parse('```json\n' + json.dumps(t) + '\n```', src)
    assert t2 == t, t2
    # a field the Somali does not have is never added
    assert 'imageAlt' not in parse(ans, {**src, 'imageAlt': ''})
    # numbers must stay
    assert problem(src, {**t, 'summary': 'The president appointed in 2025.'}).startswith('numbers differ')
    assert problem(src, {**t, 'body': ''}) == 'no body'
    assert problem(src, {**t, 'body': 'Text 15.'}) == 'body much shorter than the Somali'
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
    # without Cloudflare secrets nothing breaks
    os.environ.pop('CLOUDFLARE_API_TOKEN', None)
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
