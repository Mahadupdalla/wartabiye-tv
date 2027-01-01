"""Minified copies of the site's own JS and CSS for visitors (assets/min/), made at every publish (publish.yml).

The readable files in assets/ stay the source: edit those, never assets/min/. This script writes
assets/min/<name>.min.js / site.min.css with esbuild (whitespace, comments and local names removed, no syntax lowering; the /*! © … */
copyright line is kept; NO source maps are made) and assets/min/manifest.json, which records the source hash of each
minified file. tools/build_pages.py points the pages at a minified file only while its source hash still matches the
readable file, so a failed or skipped minify never serves stale code: the page simply keeps the readable file.

Interface words (1 Jan 2027): assets/i18n.js + assets/media-i18n.js hold eleven languages (about 335 KB). The
visitors' pages load instead assets/min/i18n-<language>.min.js, the words of the reader's language only (and Somali,
the fallback), made by tools/build_i18n_split.js. The small loader script that rewrite() puts in the page picks the
file with the same rule as assets/app.js; if that file does not arrive the page loads the two readable files.

Usage: python3 tools/build_min.py [path to esbuild]   (default: npx --yes esbuild@0.24.0)
       python3 tools/build_min.py test                 checks assets/min against the sources, no network needed
"""
import hashlib, json, os, re, shutil, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(root, 'assets')
OUT = os.path.join(ASSETS, 'min')
MANIFEST = os.path.join(OUT, 'manifest.json')
FILES = ['i18n.js', 'media-i18n.js', 'sports-src.js', 'media.js', 'listen.js', 'app.js', 'notify.js', 'newsletter.js', 'protect.js', 'stats.js', 'ads.js', 'site.css']
COPYRIGHT = '/*! © 2026 Wartabiye TV. All Rights Reserved.'
SPLIT_KEY = 'i18n-split'                       # manifest entry of the per-language interface files
SPLIT_SOURCES = ['i18n.js', 'media-i18n.js']
SPLIT_LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def min_name(name):
    base, ext = os.path.splitext(name)
    return base + '.min' + ext


def load_manifest():
    try:
        return json.load(open(MANIFEST, encoding='utf-8'))
    except Exception:
        return {}


def current():
    """{source name: (minified name, short content hash)} for every minified file that is up to date with its source."""
    man, ok = load_manifest(), {}
    for name, rec in man.items():
        if name == SPLIT_KEY:
            continue
        src, out = os.path.join(ASSETS, name), os.path.join(OUT, rec.get('min', ''))
        if os.path.isfile(src) and os.path.isfile(out) and rec.get('source') == sha(src) and rec.get('output') == sha(out):
            ok[name] = (rec['min'], rec['output'][:10])
    return ok


def split_source():
    h = hashlib.sha256()
    for n in SPLIT_SOURCES:
        p = os.path.join(ASSETS, n)
        if not os.path.isfile(p):
            return None
        h.update(open(p, 'rb').read())
    return h.hexdigest()


def split_current():
    """The short version hash of the per-language interface files, or None when they are missing or out of date."""
    rec = load_manifest().get(SPLIT_KEY) or {}
    if not rec or rec.get('source') != split_source():
        return None
    outs = rec.get('outputs') or {}
    for l in SPLIT_LANGS:
        f = os.path.join(OUT, f'i18n-{l}.min.js')
        if not os.path.isfile(f) or outs.get(l) != sha(f):
            return None
    return rec['source'][:10]


_SPLIT_RE = re.compile(r'<script src="assets/i18n\.js(?:\?v=[^"]*)?"></script>\s*<script src="assets/media-i18n\.js(?:\?v=[^"]*)?"></script>')
_LOADER_RE = re.compile(r'<script data-wt-i18n>.*?</script>\s*<script data-wt-i18n-fb>.*?</script>', re.S)


def loader(v):
    """The small script that loads the interface words of the reader's language (same rule as assets/app.js: ?lang=,
    the reader's saved choice, the page's own language, otherwise English for people and Somali for search engines)."""
    rv = {n: (sha(os.path.join(ASSETS, n))[:10] if os.path.isfile(os.path.join(ASSETS, n)) else '0') for n in SPLIT_SOURCES}
    return ('<script data-wt-i18n>(function(){var K=/^(so|en|ar|fr|nl|it|de|tr|es|zh|ru)$/,l,q=null,s=null;'
            'try{q=new URLSearchParams(location.search).get(\'lang\')}catch(e){}try{s=localStorage.getItem(\'wartabiye-lang\')}catch(e){}'
            'l=K.test(q||\'\')?q:K.test(s||\'\')?s:K.test(window.WARTABIYE_LANG||\'\')?window.WARTABIYE_LANG:'
            '/bot|crawl|spider|slurp|google|facebookexternalhit|preview|lighthouse/i.test(navigator.userAgent||\'\')?\'so\':\'en\';'
            f'window.WT_I18N_SRC=\'assets/min/i18n-{{l}}.min.js?v={v}\';'
            'document.write(\'<script src="\'+window.WT_I18N_SRC.replace(\'{l}\',l)+\'"><\\/script>\')})()</script>\n'
            '<script data-wt-i18n-fb>if(!window.WT_I18N||!window.WT_I18N.so){window.WT_I18N_SRC=\'\';'
            f'document.write(\'<script src="assets/i18n.js?v={rv["i18n.js"]}"><\\/script><script src="assets/media-i18n.js?v={rv["media-i18n.js"]}"><\\/script>\')}}</script>')


_current = None
_split = False


def rewrite(html):
    """Point every <script src="assets/X.js?v=…"> / <link href="assets/site.css?v=…"> at its up-to-date minified copy."""
    global _current, _split
    if _current is None:   # the sources do not change while the pages are built: hash them once, not 13,000 times
        _current = current()
        _split = split_current()
    ok = _current
    if _split:
        html = _SPLIT_RE.sub(lambda m: loader(_split), html, count=1)

    def sub(m):
        name = m.group(2)
        if name not in ok:
            return m.group(0)
        return f'{m.group(1)}assets/min/{ok[name][0]}?v={ok[name][1]}{m.group(4)}'
    return re.sub(r'((?:src|href)=")assets/([a-z0-9-]+\.(?:js|css))(\?v=[^"]*)?(")', sub, html)


def unrewrite(html):
    """The reverse of rewrite(): readable assets again, versioned by their source content (the page template)."""
    def ver(n):
        p = os.path.join(ASSETS, n)
        return sha(p)[:10] if os.path.isfile(p) else '0'
    html = _LOADER_RE.sub(lambda m: f'<script src="assets/i18n.js?v={ver("i18n.js")}"></script>\n'
                          f'<script src="assets/media-i18n.js?v={ver("media-i18n.js")}"></script>', html)
    def sub(m):
        name = m.group(2) + '.' + m.group(3)
        src = os.path.join(ASSETS, name)
        return f'{m.group(1)}assets/{name}?v={sha(src)[:10] if os.path.isfile(src) else "0"}{m.group(4)}'
    return re.sub(r'((?:src|href)=")assets/min/([a-z0-9-]+)\.min\.(js|css)(?:\?v=[^"]*)?(")', sub, html)


def build(esbuild):
    os.makedirs(OUT, exist_ok=True)
    man = {}
    for name in FILES:
        src = os.path.join(ASSETS, name)
        if not os.path.isfile(src):
            continue
        out = os.path.join(OUT, min_name(name))
        subprocess.run(esbuild + [src, '--minify', '--legal-comments=inline', '--charset=utf8',
                                  '--outfile=' + out, '--log-level=warning'], check=True, cwd=root, timeout=300)
        text = open(out, encoding='utf-8').read()
        assert COPYRIGHT in text, f'copyright line missing in {out}'
        assert 'sourceMappingURL' not in text, f'source map reference in {out}'
        man[name] = {'min': min_name(name), 'source': sha(src), 'output': sha(out)}
        print(f'{name}: {os.path.getsize(src)} -> {os.path.getsize(out)} bytes')
    # the interface words of one language per file (tools/build_i18n_split.js)
    subprocess.run(['node', os.path.join(root, 'tools', 'build_i18n_split.js'), OUT], check=True, cwd=root, timeout=120)
    man[SPLIT_KEY] = {'source': split_source(), 'outputs': {l: sha(os.path.join(OUT, f'i18n-{l}.min.js')) for l in SPLIT_LANGS}}
    keep = {r['min'] for k, r in man.items() if k != SPLIT_KEY} | {f'i18n-{l}.min.js' for l in SPLIT_LANGS}
    for f in os.listdir(OUT):  # nothing else (old files, *.map) is published from assets/min
        if f != 'manifest.json' and f not in keep:
            os.remove(os.path.join(OUT, f))
    json.dump(man, open(MANIFEST, 'w', encoding='utf-8'), indent=1, sort_keys=True)


def test():
    ok, man = current(), load_manifest()
    stale = sorted(set(man) - set(ok))
    maps = [f for f in os.listdir(OUT)] if os.path.isdir(OUT) else []
    maps = [f for f in maps if f.endswith('.map')]
    for name in ok:
        js = open(os.path.join(OUT, ok[name][0]), encoding='utf-8').read()
        assert COPYRIGHT in js, f'copyright line missing in assets/min/{ok[name][0]}'
        assert 'sourceMappingURL' not in js, f'source map reference in assets/min/{ok[name][0]}'
        if name.endswith('.js'):
            subprocess.run(['node', '--check', os.path.join(OUT, ok[name][0])], check=True)
    assert not maps, f'source maps found: {maps}'
    stale = [s for s in stale if s != SPLIT_KEY]
    sv = split_current()
    if sv:
        for l in SPLIT_LANGS:
            f = os.path.join(OUT, f'i18n-{l}.min.js')
            assert COPYRIGHT in open(f, encoding='utf-8').read(), f'copyright line missing in {f}'
            subprocess.run(['node', '--check', f], check=True)
        subprocess.run(['node', os.path.join(root, 'tools', 'build_i18n_split.js'), '--test'], check=True, cwd=root)
        # the loader and the fallback go in and come out again unchanged
        pair = '<script src="assets/i18n.js?v=1"></script>\n<script src="assets/media-i18n.js?v=2"></script>'
        page = _SPLIT_RE.sub(lambda m: loader(sv), pair)
        assert 'data-wt-i18n' in page and unrewrite(page).count('<script src="assets/') == 2, 'i18n loader round trip failed'
    print(f'minified up to date: {len(ok)}, stale (readable file served instead): {stale or "none"}, '
          f'interface words per language: {"yes" if sv else "no (all languages served)"}')


if __name__ == '__main__':
    if sys.argv[1:] == ['test']:
        test()
    else:
        build(sys.argv[1:] or (['npx', '--yes', 'esbuild@0.24.0'] if shutil.which('npx') else sys.exit('npx not found')))
        test()
