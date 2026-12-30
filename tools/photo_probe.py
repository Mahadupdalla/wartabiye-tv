"""Which photo sources answer this machine, and how (HTTP code, Retry-After), with and without the owner's
WIKIMEDIA_API_TOKEN. Prints one line per call and never prints the token. Used by .github/workflows/photo-probe.yml."""
import os, subprocess, sys, tempfile, urllib.parse

UA = 'WartabiyeTV-ImageBot/1.3 (https://www.wartabiyetv.com/xiriir/; free-licence photos for news articles) curl'
TOK = (os.environ.get('WIKIMEDIA_API_TOKEN') or '').strip()
CALLS = [
    ('commons api', 'https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=File:Erling_Haaland_2023_(cropped).jpg&prop=imageinfo&iiprop=size'),
    ('commons search api', 'https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srsearch=Hamza+Abdi+Barre&srnamespace=6'),
    ('commons raw page', 'https://commons.wikimedia.org/w/index.php?title=File:Erling_Haaland_2023_(cropped).jpg&action=raw'),
    ('commons category page', 'https://commons.wikimedia.org/wiki/Category:Hamza_Abdi_Barre'),
    ('upload thumb 1280', 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a6/Erling_Haaland_2023_%28cropped%29.jpg/1280px-Erling_Haaland_2023_%28cropped%29.jpg'),
    ('upload thumb 960', 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a6/Erling_Haaland_2023_%28cropped%29.jpg/960px-Erling_Haaland_2023_%28cropped%29.jpg'),
    ('en.wikipedia api', 'https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=name&titles=Hamza_Abdi_Barre'),
    ('wikidata api', 'https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&search=Hamza+Abdi+Barre&limit=3'),
    ('wikidata entity page', 'https://www.wikidata.org/wiki/Special:EntityData/Q42.json'),
    ('wikimedia rest api', 'https://api.wikimedia.org/core/v1/commons/file/File:Erling_Haaland_2023_(cropped).jpg'),
    ('openverse', 'https://api.openverse.org/v1/images/?q=mogadishu&page_size=3'),
]


def call(url, token):
    h = tempfile.NamedTemporaryFile(delete=False).name
    args = ['curl', '-s', '-m', '30', '-A', UA, '-D', h, '-o', '/tmp/probe-body', '-w', '%{http_code}', url]
    if token and TOK:
        args[1:1] = ['-H', 'Authorization: Bearer ' + TOK]
    code = subprocess.run(args, capture_output=True).stdout.decode()[-3:]
    hdr = open(h, errors='ignore').read().lower()
    ra = [l.split(':', 1)[1].strip() for l in hdr.splitlines() if l.startswith('retry-after:')]
    body = open('/tmp/probe-body', 'rb').read()[:160].decode('utf-8', 'replace').replace('\n', ' ')
    return code, (ra or [''])[-1], body


def main():
    print(f'token set: {bool(TOK)} (length {len(TOK)})')
    # 30 Dec 2026: does the owner's registered Openverse app get an access token? (prints only yes / the error code)
    cid, sec = (os.environ.get('OPENVERSE_CLIENT_ID') or '').strip(), (os.environ.get('OPENVERSE_CLIENT_SECRET') or '').strip()
    if cid and sec:
        import json
        r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, '-X', 'POST', 'https://api.openverse.org/v1/auth_tokens/token/',
                            '--data-urlencode', 'grant_type=client_credentials', '--data-urlencode', 'client_id=' + cid,
                            '--data-urlencode', 'client_secret=' + sec], capture_output=True).stdout
        try:
            d = json.loads(r or b'{}')
        except ValueError:
            d = {}
        tok = d.get('access_token')
        print('openverse registered token: ' + ('ISSUED' if tok else 'NOT issued (' + str(d.get('error') or d.get('detail') or 'no answer')[:80] + ')'))
        if tok:
            code = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, '-o', '/dev/null', '-w', '%{http_code}', '-H', 'Authorization: Bearer ' + tok,
                                   'https://api.openverse.org/v1/rate_limit/'], capture_output=True).stdout.decode()
            print('openverse rate_limit with token: HTTP ' + code)
    else:
        print('openverse registered token: secrets not set')
    for name, url in CALLS:
        for token in ((False, True) if urllib.parse.urlsplit(url).hostname != 'api.openverse.org' else (False,)):
            code, ra, body = call(url, token)
            print(f'{name:22} token={str(token):5} HTTP {code} retry-after={ra or "-":6} {body[:110]}')
    sys.stdout.flush()


def picks(limit=20):
    """Dry run of the rescue's choice for the drafts waiting now: what it WOULD attach, nothing is changed."""
    import time, urllib.parse as up
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import image_system as I
    w = [n for n in I.articles(include_trash=False) if I._may_autopublish(n) and n.get('imagePending')][:limit]
    print(f'\n{len(w)} fresh drafts wait for a photo')
    for n in w:
        del I.TRANSIENT[:]
        t = time.time()
        try:
            p = I._pick_real(n)
        except Exception as e:  # noqa: BLE001
            p, err = None, e
        hosts = sorted({up.urlsplit(u).hostname for u in I.TRANSIENT})
        if '--why' in sys.argv:
            S = I.subjects(n)
            print(f"  people={S['people'][:3]} orgs={S['orgs'][:2]} places={S['places'][:2]} head={str(S.get('head'))[:140]!r}")
            cands = I.gather(S, I.queries_for(S))
            S2, ranked = I.rank(n, cands)
            print(f"  queries={I.queries_for(S)} candidates={len(cands)}")
            for c in ranked[:8]:
                print(f"    {c.get('provider'):9} {str(c.get('ref'))[:70]:70} score={c['score']} sure={I._sure(S2, c, n.get('category'))} why={c.get('rejected')}")
        if p:
            c = p[0]
            print(f"{n['id'][:70]}: PICK {p[1]!r} <- {c.get('provider')} {c.get('ref')} | {c.get('license')} | {str(c.get('description'))[:120]!r} "
                  f"| {c.get('pageUrl')} ({time.time() - t:.0f}s, refused: {hosts or '-'})")
        else:
            print(f"{n['id'][:70]}: none ({time.time() - t:.0f}s, refused: {hosts or '-'})")
        sys.stdout.flush()


if __name__ == '__main__':
    main()
    if '--picks' in sys.argv or '--why' in sys.argv:
        picks()
