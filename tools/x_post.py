#!/usr/bin/env python3
"""Post the main story of the last two hours to Wartabiye TV's X (Twitter) account.

Two ways to reach X, the first one whose secret is set is used:
  1. Buffer (free plan, buffer.com): repository secret BUFFER_API_KEY (Buffer -> Settings -> API). Buffer's free plan
     publishes to one connected X account and allows 1,000 API requests a month; a run uses 2 (photo + post).
     The X channel is found once and remembered in data/x-posted.json.
  2. X API directly (pay-per-use, about $0.20 a post with a link): the four X_* secrets below.

Run by .github/workflows/x-post.yml every 2 hours. Each run posts at most ONE article:
  - only published articles that have a photo and a live page (war/<id>.html);
  - only articles from the last `maxAgeHours` hours (data/x-settings.json) that were never posted before;
  - the biggest story wins: breaking first, then important, then the newest.
The article's own photo is attached, so every post has a picture. The post is the Somali title plus the article link
(X shows the link as a card too). The language is "language" in data/x-settings.json (owner, 23 Dec 2026: English); a story without an up-to-date translation in it is skipped. With "includeLink": false in data/x-settings.json the link is left out (X charges
much less for a post without a link, but readers cannot click through).

Already posted ids are kept in data/x-posted.json so nothing is posted twice.
Needs four repository secrets from the X Developer Console (console.x.com), app with "Read and write" permission:
  X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET
Standard library only.

  python3 tools/x_post.py          post (or say why nothing was posted)
  python3 tools/x_post.py --dry    pick and print the post, send nothing
  python3 tools/x_post.py owner    post the owner's own new articles (by "admin") as soon as they are live
  python3 tools/x_post.py now      the main story at once, without waiting for its 2-hour slot (owner's ask)
  python3 tools/x_post.py auto     both: run by publish.yml after every publish (GitHub's schedule rarely fires here)
  python3 tools/x_post.py test     self-test (no network)
  python3 tools/x_post.py status   what Buffer did with the posts sent (Actions: run the workflow with "status")
"""
import base64, hashlib, hmac, json, os, secrets, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://www.wartabiyetv.com/'
SETTINGS = 'data/x-settings.json'
POSTED = 'data/x-posted.json'
DEFAULTS = {'enabled': True, 'language': 'en', 'includeLink': True, 'maxAgeHours': 3, 'hashtags': ['WartabiyeTV']}
TWEET_URL = 'https://api.x.com/2/tweets'
MEDIA_URL = 'https://api.x.com/2/media/upload'
LINK_LEN = 23  # X counts every link as 23 characters
MAX_LEN = 280


def load_json(path, default):
    try:
        with open(os.path.join(ROOT, path), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def settings():
    s = dict(DEFAULTS)
    s.update(load_json(SETTINGS, {}))
    return s


def parse_time(t):
    try:
        return datetime.fromisoformat(t.replace('Z', '+00:00'))
    except (AttributeError, ValueError):
        return None


def lang_title(n, lang):
    """The story's title in this language, or None when there is no up-to-date translation."""
    if lang == 'so':
        return n.get('title')
    x = n.get(lang)
    if not isinstance(x, dict) or not str(x.get('title') or '').strip() or lang in (n.get('translationsBehind') or []):
        return None
    return x['title']


def article_link(n, lang, root=ROOT):
    """The story's page in this language: its own translated page when the site has one, else the page with ?lang=."""
    if lang == 'so':
        return SITE + 'war/' + n['id'] + '.html'
    if os.path.exists(os.path.join(root, lang, 'war', n['id'] + '.html')):
        return SITE + lang + '/war/' + n['id'] + '.html'
    return SITE + 'war/' + n['id'] + '.html?lang=' + lang


def candidates(news, posted, now, max_age_hours, root=ROOT, lang='so'):
    """Articles that may be posted, biggest story first."""
    done = set(posted)
    since = now - timedelta(hours=max_age_hours)
    out = []
    for n in news:
        t = parse_time(n.get('publishedAt'))
        if not (n.get('published') and n.get('id') and n.get('title') and n.get('image') and t):
            continue
        if n['image'].startswith('img/category/') or n.get('imageKind') == 'category':
            continue  # a section graphic is not the story's own photo
        if not lang_title(n, lang):
            continue  # no translation in the posting language yet
        if n['id'] in done or t < since or t > now + timedelta(minutes=5):
            continue
        if not os.path.exists(os.path.join(root, n['image'])) or not os.path.exists(os.path.join(root, 'war', n['id'] + '.html')):
            continue
        out.append((t, n))
    out.sort(key=lambda x: (bool(x[1].get('breaking')), bool(x[1].get('important')), x[0]), reverse=True)
    return [n for _, n in out]


def is_live(url):
    """True when the public site answers 200 for this address (page or photo)."""
    try:
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'wartabiye-x-post'})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status == 200
    except Exception:
        return False


BREAKING = {'so': 'DEGDEG', 'en': 'BREAKING', 'ar': 'عاجل', 'fr': 'URGENT', 'nl': 'BREAKING', 'it': 'ULTIM\'ORA',
            'de': 'EILMELDUNG', 'tr': 'SON DAKİKA', 'es': 'ÚLTIMA HORA'}


def tweet_text(n, include_link=True, hashtags=(), lang='so', root=ROOT):
    """Title (+ link) (+ hashtags) in the posting language, cut to fit 280 characters as X counts them."""
    tags = ' '.join('#' + h.lstrip('#') for h in hashtags if h)
    link = article_link(n, lang, root) if include_link else ''
    title = ' '.join((lang_title(n, lang) or n['title']).split())
    if n.get('breaking'):
        title = BREAKING.get(lang, 'BREAKING') + ': ' + title
    room = MAX_LEN - (LINK_LEN + 2 if link else 0) - (len(tags) + 2 if tags else 0)
    if len(title) > room:
        title = title[:room - 1].rstrip() + '…'
    parts = [title] + ([link] if link else []) + ([tags] if tags else [])
    return '\n\n'.join(parts)


# ---- OAuth 1.0a (user context) ----

def _q(s):
    return urllib.parse.quote(str(s), safe='~')


def oauth_header(method, url, keys, params=None, nonce=None, ts=None):
    oauth = {
        'oauth_consumer_key': keys['X_API_KEY'],
        'oauth_nonce': nonce or secrets.token_hex(16),
        'oauth_signature_method': 'HMAC-SHA1',
        'oauth_timestamp': str(ts or int(time.time())),
        'oauth_token': keys['X_ACCESS_TOKEN'],
        'oauth_version': '1.0',
    }
    allp = dict(params or {}, **oauth)
    base = '&'.join([method.upper(), _q(url), _q('&'.join(f'{_q(k)}={_q(v)}' for k, v in sorted(allp.items())))])
    key = _q(keys['X_API_SECRET']) + '&' + _q(keys['X_ACCESS_TOKEN_SECRET'])
    oauth['oauth_signature'] = base64.b64encode(hmac.new(key.encode(), base.encode(), hashlib.sha1).digest()).decode()
    return 'OAuth ' + ', '.join(f'{_q(k)}="{_q(v)}"' for k, v in sorted(oauth.items()))


def _send(req):
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors='replace')[:500]
        raise SystemExit(f'X answered {e.code}: {body}')


def upload_image(path, keys):
    with open(path, 'rb') as f:
        data = f.read()
    boundary = 'wtb' + secrets.token_hex(12)
    ext = os.path.splitext(path)[1].lower()
    ctype = {'.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif'}.get(ext, 'image/jpeg')
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="media_category"\r\n\r\ntweet_image\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="media_type"\r\n\r\n{ctype}\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="media"; filename="photo{ext}"\r\n'
            f'Content-Type: {ctype}\r\n\r\n').encode() + data + f'\r\n--{boundary}--\r\n'.encode()
    req = urllib.request.Request(MEDIA_URL, data=body, method='POST', headers={
        'Authorization': oauth_header('POST', MEDIA_URL, keys),  # multipart fields are not signed
        'Content-Type': f'multipart/form-data; boundary={boundary}'})
    r = _send(req)
    mid = (r.get('data') or {}).get('id') or r.get('media_id_string')
    if not mid:
        raise SystemExit(f'X photo upload gave no id: {json.dumps(r)[:300]}')
    return str(mid)


def post_tweet(text, media_id, keys):
    payload = {'text': text}
    if media_id:
        payload['media'] = {'media_ids': [media_id]}
    req = urllib.request.Request(TWEET_URL, data=json.dumps(payload).encode(), method='POST', headers={
        'Authorization': oauth_header('POST', TWEET_URL, keys), 'Content-Type': 'application/json'})
    r = _send(req)
    tid = (r.get('data') or {}).get('id')
    if not tid:
        raise SystemExit(f'X gave no post id: {json.dumps(r)[:300]}')
    return tid


# ---- Buffer (free plan) ----
BUFFER_API = 'https://api.buffer.com'
BUFFER_UPLOAD = 'https://uploads.buffer.com/uploads/url'


def _buffer(url, key, payload):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), method='POST', headers={
        'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'wartabiye-x-post'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors='replace')[:500]
        raise SystemExit(f'Buffer answered {e.code}: {body}')


def buffer_gql(key, query, variables=None):
    _, r = _buffer(BUFFER_API, key, {'query': query, 'variables': variables or {}})
    if r.get('errors'):
        raise SystemExit('Buffer error: ' + '; '.join(e.get('message', '') for e in r['errors'])[:500])
    return r.get('data') or {}


def pick_x_channel(orgs):
    """[(org_id, [channels])] -> (org_id, channel_id) of the first X/Twitter channel."""
    for org_id, chans in orgs:
        for c in chans or []:
            if str(c.get('service', '')).lower() in ('twitter', 'x'):
                return org_id, c['id']
    return None


def buffer_channel(key, log):
    b = log.get('buffer') or {}
    if b.get('channelId') and b.get('organizationId'):
        return b['organizationId'], b['channelId']
    orgs = buffer_gql(key, 'query { account { organizations { id name } } }').get('account', {}).get('organizations', [])
    found = []
    for o in orgs:
        oid = json.dumps(str(o['id']))  # a quoted GraphQL string, so the id's type name does not matter
        chans = buffer_gql(key, 'query { channels(input: { organizationId: %s }) { id name service } }' % oid).get('channels', [])
        found.append((o['id'], chans))
        got = pick_x_channel(found)
        if got:
            log['buffer'] = {'organizationId': got[0], 'channelId': got[1]}
            return got
    raise SystemExit('No X (Twitter) account is connected in Buffer yet: connect it at publish.buffer.com, then run again.')


def buffer_post(n, text, key, log):
    org_id, channel_id = buffer_channel(key, log)
    status, up = _buffer(BUFFER_UPLOAD, key, {'url': SITE + n['image'],
                                              'metadata': {'filename': os.path.basename(n['image']), 'organizationId': org_id}})
    asset = up.get('id') or (up.get('asset') or {}).get('id') or (up.get('data') or {}).get('id')
    if not asset:
        raise SystemExit(f'Buffer photo upload gave no id: {json.dumps(up)[:300]}')
    if status == 202:
        time.sleep(20)  # Buffer is still fetching the photo; it is attached by id once ready
    q = ('mutation P($input: CreatePostInput!) { createPost(input: $input) { '
         '... on PostActionSuccess { post { id } } ... on MutationError { message } } }')
    inp = {'text': text, 'channelId': channel_id, 'schedulingType': 'automatic', 'mode': 'shareNow',
           'assets': [{'image': {'id': asset}}]}
    try:
        r = buffer_gql(key, q, {'input': inp}).get('createPost') or {}
    except SystemExit as e:
        if 'shareNow' not in str(e):
            raise
        inp['mode'] = 'addToQueue'  # if this account cannot share at once, the next queue slot (minutes away)
        r = buffer_gql(key, q, {'input': inp}).get('createPost') or {}
    if not (r.get('post') or {}).get('id'):
        raise SystemExit('Buffer did not take the post: ' + (r.get('message') or json.dumps(r))[:300])
    return 'buffer:' + r['post']['id']


def buffer_status():
    """Print what Buffer did with the posts this tool sent (sent / still waiting / failed), with X links if given."""
    key = os.environ.get('BUFFER_API_KEY', '')
    log = load_json(POSTED, {'posted': []})
    if not key or not log.get('buffer'):
        print('Buffer is not connected yet.')
        return
    org, chan = log['buffer']['organizationId'], log['buffer']['channelId']
    try:
        f = [x['name'] for x in buffer_gql(key, '{ __type(name: "Post") { fields { name } } }')['__type']['fields']]
    except (SystemExit, KeyError, TypeError):
        f = []
    want = [x for x in ('status', 'dueAt', 'sentAt', 'externalLink', 'error') if x in f]
    print('Post fields Buffer offers:', ', '.join(f) or '(unknown)')
    mine = {p['tweet'].split(':', 1)[1]: p['id'] for p in log.get('posted', []) if str(p.get('tweet', '')).startswith('buffer:')}
    for st in ('sent', 'scheduled', 'error', 'sending', 'draft'):
        q = ('{ posts(first: 20, input: { organizationId: %s, filter: { status: %s, channelIds: [%s] } }) '
             '{ edges { node { id text %s } } } }') % (json.dumps(org), st, json.dumps(chan), ' '.join(
                 x if x != 'error' else 'error { message }' for x in want))
        try:
            edges = (buffer_gql(key, q).get('posts') or {}).get('edges') or []
        except SystemExit as e:
            print(f'[{st}] could not read: {e}')
            continue
        for e in edges:
            n = e.get('node') or {}
            tag = 'OURS ' + mine[n['id']] if n.get('id') in mine else ''
            print(f'[{st}] {n.get("id")} {tag} {json.dumps({k: v for k, v in n.items() if k not in ("id", "text")})} '
                  f'{(n.get("text") or "")[:80]!r}')


OWNER_BY = ('admin', 'owner')  # articles the owner sent to publish (by "admin"), not the automatic news runs


def recent_posts(log, now, minutes):
    out = []
    for p in log.get('posted', []):
        t = parse_time(p.get('at'))
        if t and now - t < timedelta(minutes=minutes):
            out.append(p)
    return out


def main(dry=False, mode='top', force=False):
    """mode "top": the main story of the last hours (every 2 hours; skipped when an owner article went out in the last
    ~2 hours, so that slot is used once). mode "owner": every new owner article, as soon as it is live (every 20 minutes).
    Both stop at "monthlyLimit" posts in 30 days, which keeps Buffer's free plan (1,000 requests, 2 a post) safe."""
    s = settings()
    if not s.get('enabled'):
        print('X posting is switched off in data/x-settings.json.')
        return
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    import news_store
    news = news_store.load(ROOT, default={'news': []}).get('news', [])
    log = load_json(POSTED, {'posted': []})
    posted_ids = [p['id'] for p in log.get('posted', [])]
    now = datetime.now(timezone.utc)
    lang = s.get('language') or 'so'
    month = len(recent_posts(log, now, 30 * 24 * 60))
    if month >= int(s.get('monthlyLimit', 450)):
        print(f'{month} posts in the last 30 days: monthly limit reached, nothing posted (Buffer free plan).')
        return
    if mode == 'owner':
        pool = [n for n in news if n.get('by') in OWNER_BY]
        since = parse_time(s.get('ownerSince') or '')  # owner articles from before this feature are not posted
        pool = [n for n in pool if not since or (parse_time(n.get('publishedAt')) or since) >= since]
        picks = candidates(pool, posted_ids, now, float(s.get('ownerMaxAgeHours', 24)), lang=lang)
        limit = 3
    else:
        if not dry and not force and recent_posts(log, now, 115):
            print('A post went out in the last 2 hours: the next main story waits for its slot.')
            return
        picks = candidates(news, posted_ids, now, float(s.get('maxAgeHours', 3)), lang=lang)
        limit = 1
    if not picks:
        print('No new article with a photo: nothing posted.')
        return
    if not dry:  # only a story whose page and photo are both live on the website
        picks = [p for p in picks if is_live(article_link(p, lang).split('?')[0]) and is_live(SITE + p['image'])][:limit]
        if not picks:
            print('The new stories are not live on the website yet (page or photo): nothing posted.')
            return
    buffer_key = os.environ.get('BUFFER_API_KEY', '')
    keys = {k: os.environ.get(k, '') for k in ('X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_TOKEN_SECRET')}
    for n in picks[:limit]:
        text = tweet_text(n, bool(s.get('includeLink', True)), s.get('hashtags') or [], lang)
        print('Article:', n['id'])
        print(text)
        if dry:
            continue
        if buffer_key:
            tid = buffer_post(n, text, buffer_key, log)
        elif all(keys.values()):
            tid = post_tweet(text, upload_image(os.path.join(ROOT, n['image']), keys), keys)
        else:
            print('::notice::X not connected yet: add the repository secret BUFFER_API_KEY (free, buffer.com) '
                  'or the four X_API_* secrets.')
            return
        entry = {'id': n['id'], 'tweet': tid, 'at': now.strftime('%Y-%m-%dT%H:%M:%SZ')}
        if n.get('by') in OWNER_BY:
            entry['owner'] = True
        log.setdefault('posted', []).insert(0, entry)
        log['posted'] = log['posted'][:500]
        with open(os.path.join(ROOT, POSTED), 'w', encoding='utf-8') as f:
            json.dump(log, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print('Posted:', tid if tid.startswith('buffer:') else f'https://x.com/i/status/{tid}')


def _test():
    import tempfile
    # OAuth signature: the worked example from X's "Creating a signature" documentation
    keys = {'X_API_KEY': 'xvz1evFS4wEEPTGEFPHBog', 'X_API_SECRET': 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw',
            'X_ACCESS_TOKEN': '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb',
            'X_ACCESS_TOKEN_SECRET': 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE'}
    h = oauth_header('POST', 'https://api.twitter.com/1.1/statuses/update.json', keys,
                     {'status': 'Hello Ladies + Gentlemen, a signed OAuth request!', 'include_entities': 'true'},
                     nonce='kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg', ts=1318622958)
    assert 'oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"' in h, h
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'war')); os.makedirs(os.path.join(d, 'img'))
        def art(i, mins, **kw):
            open(os.path.join(d, 'img', i + '.jpg'), 'w').close()
            open(os.path.join(d, 'war', i + '.html'), 'w').close()
            t = (datetime(2026, 12, 23, 12, tzinfo=timezone.utc) - timedelta(minutes=mins)).isoformat()
            return dict(id=i, title='T ' + i, en={'title': 'E ' + i}, image='img/' + i + '.jpg', published=True, publishedAt=t, **kw)
        now = datetime(2026, 12, 23, 12, tzinfo=timezone.utc)
        news = [art('cat', 1, imageKind='category'), art('a', 10), art('b', 30, important=True), art('c', 60), art('old', 600, breaking=True),
                art('done', 5, breaking=True), dict(art('nophoto', 5), image=''), dict(art('draft', 5), published=False)]
        os.remove(os.path.join(d, 'war', 'c.html'))
        got = [n['id'] for n in candidates(news, ['done'], now, 3, root=d)]
        assert got == ['b', 'a'], got
        assert [n['id'] for n in candidates(news + [dict(art('noen', 5), en={})], ['done'], now, 3, root=d, lang='en')] == ['b', 'a']
        assert article_link(news[1], 'en', d) == SITE + 'war/a.html?lang=en'
        os.makedirs(os.path.join(d, 'en', 'war')); open(os.path.join(d, 'en', 'war', 'a.html'), 'w').close()
        assert article_link(news[1], 'en', d) == SITE + 'en/war/a.html'
        assert tweet_text(news[1], True, [], 'en', d) == 'E a\n\n' + SITE + 'en/war/a.html'
        news.append(art('brk', 50, breaking=True))
        assert candidates(news, ['done'], now, 3, root=d)[0]['id'] == 'brk'
    t = tweet_text({'id': 'x', 'title': 'W ' * 300}, True, ['WartabiyeTV'])
    counted = len(t) - len(SITE + 'war/x.html') + LINK_LEN
    assert counted <= MAX_LEN and t.endswith('#WartabiyeTV') and SITE + 'war/x.html' in t, (counted, t)
    t = tweet_text({'id': 'x', 'title': 'Hal war', 'breaking': True}, False, [])
    assert t == 'DEGDEG: Hal war', t
    t = tweet_text({'id': 'x', 'title': 'Hal war', 'en': {'title': 'One story'}, 'breaking': True}, False, [], 'en')
    assert t == 'BREAKING: One story', t
    assert pick_x_channel([('o1', [{'id': 'f', 'service': 'facebook'}]), ('o2', [{'id': 't', 'service': 'twitter'}])]) == ('o2', 't')
    assert pick_x_channel([('o1', [{'id': 'f', 'service': 'facebook'}])]) is None
    log = {'posted': [{'id': 'a', 'at': '2026-12-23T11:00:00Z', 'owner': True}, {'id': 'b', 'at': '2026-11-01T00:00:00Z'}]}
    assert [p['id'] for p in recent_posts(log, datetime(2026, 12, 23, 12, tzinfo=timezone.utc), 110)] == ['a']
    assert len(recent_posts(log, datetime(2026, 12, 23, 12, tzinfo=timezone.utc), 30 * 24 * 60)) == 1
    print('x_post tests: OK')


if __name__ == '__main__':
    if sys.argv[1:] == ['test']:
        _test()
    elif sys.argv[1:] == ['status']:
        buffer_status()
    else:
        if 'auto' in sys.argv[1:]:  # after every publish: the owner's new articles at once, else the 2-hourly main story
            main(dry='--dry' in sys.argv, mode='owner')
            main(dry='--dry' in sys.argv, mode='top')
        else:
            main(dry='--dry' in sys.argv, mode='owner' if 'owner' in sys.argv[1:] else 'top', force='now' in sys.argv[1:])
