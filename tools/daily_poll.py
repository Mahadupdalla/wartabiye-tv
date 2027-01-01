"""Daily poll (1 Jan 2027, owner's pick "daily poll"): one short question about one of the day's main Somalia stories,
with 2-4 answers, shown under that story and on the homepage; readers vote with one tap and see the result at once.

  data/polls/<id>.json   one poll (Somali "question" + "options", the story id, "hidden"), editable in /admin/ →
                         "Codbixinta maalinlaha"; "tr" holds the other ten languages, made here (Claude) and made again
                         whenever the Somali text changes ("trHash").
  data/polls-settings.json  {"endpoint": the vote counter's address}, written by .github/workflows/poll-deploy.yml
  data/polls.json        what the website and the vote counter (workers/poll) read: the newest 30 polls that are not
                         hidden and have all eleven languages.

  python3 tools/daily_poll.py new      today's poll, if there is none yet (Claude, secret ANTHROPIC_API_KEY)
  python3 tools/daily_poll.py build    translations of edited polls + data/polls.json
  python3 tools/daily_poll.py test     offline checks

Claude is asked for a fair question (no clan, religion, ethnic or personal attack, no question about victims) and may
answer "skip" when the day's stories do not suit a poll; then there is simply no poll that day.
"""
import glob, hashlib, json, os, re, sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']
OTHER = LANGS[1:]
DIR = os.path.join(ROOT, 'data', 'polls')
OUT = os.path.join(ROOT, 'data', 'polls.json')
MODEL = os.environ.get('POLL_MODEL') or 'claude-opus-5-5'
OPEN_DAYS = 7
EAT = timezone(timedelta(hours=3))

SYSTEM = """You write the daily reader poll of Wartabiye TV, a Somali news website. Given a few of today's main stories
(Somali), pick the ONE story that suits a short, fair reader poll and write:
- question: one short neutral question in Somali (at most 120 characters), about the issue or its effect on people,
  answerable by any reader. Never about a clan, tribe, religion or ethnic group, never about a named private person,
  never about victims of violence, never leading, never mocking. No outlet or source names.
- options: 2 to 4 short Somali answers (at most 40 characters each), e.g. "Haa", "Maya", "Ma hubo".
Then translate the question and the options, same order and meaning, into: en, ar, fr, nl, it, de, tr, es, zh (Simplified
Chinese), ru. If none of the stories suits a fair poll, answer {"skip": true}.
Answer only JSON: {"story": "<id>", "so": {"question": "...", "options": [...]}, "en": {...}, ... "ru": {...}}"""

TR_SYSTEM = """Translate this Somali reader poll of Wartabiye TV (a question and its answers) into en, ar, fr, nl, it, de, tr,
es, zh (Simplified Chinese), ru. Same meaning, same order, short and neutral. Answer only JSON:
{"en": {"question": "...", "options": [...]}, ..., "ru": {...}}"""


def _hash(q, opts):
    return hashlib.sha256(json.dumps([q, opts], ensure_ascii=False).encode()).hexdigest()[:16]


def claude(system, prompt):
    import anthropic
    client = anthropic.Anthropic(max_retries=2, timeout=120)
    msg = client.messages.create(model=MODEL, max_tokens=4000, system=system, messages=[{'role': 'user', 'content': prompt}])
    if msg.stop_reason == 'refusal':
        return None
    text = ''.join(b.text for b in msg.content if getattr(b, 'type', '') == 'text')
    m = re.search(r'\{.*\}', text, re.S)
    return json.loads(m.group(0)) if m else None


def valid_lang(x, n=None):
    if not isinstance(x, dict):
        return False
    q, o = x.get('question'), x.get('options')
    if not (isinstance(q, str) and 3 <= len(q.strip()) <= 220 and isinstance(o, list) and 2 <= len(o) <= 4):
        return False
    if n is not None and len(o) != n:
        return False
    return all(isinstance(s, str) and 1 <= len(s.strip()) <= 60 for s in o)


def clean(text):
    import attribution
    return attribution.clean(text, 'so')[0]


def load_all():
    out = []
    for p in sorted(glob.glob(os.path.join(DIR, '*.json'))):
        try:
            d = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        d['_path'] = p
        d.setdefault('id', os.path.basename(p)[:-5])
        out.append(d)
    return out


def save(d):
    p = d.pop('_path', None) or os.path.join(DIR, d['id'] + '.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write('\n')
    d['_path'] = p


def translate_missing(polls, ask=None):
    """Makes the ten other languages of every poll whose Somali text changed (or that has none). -> number done."""
    ask = ask or (lambda q, o: claude(TR_SYSTEM, json.dumps({'question': q, 'options': o}, ensure_ascii=False)))
    done = 0
    for d in polls:
        q, o = (d.get('question') or '').strip(), [str(x).strip() for x in (d.get('options') or []) if str(x).strip()]
        if not valid_lang({'question': q, 'options': o}):
            continue
        h = _hash(q, o)
        tr = d.get('tr') if isinstance(d.get('tr'), dict) else {}
        if d.get('trHash') == h and all(valid_lang(tr.get(l), len(o)) for l in OTHER):
            continue
        try:
            got = ask(q, o) or {}
        except Exception as e:
            print(f'::warning::poll {d["id"]}: translation failed ({str(e)[:120]})')
            continue
        if all(valid_lang(got.get(l), len(o)) for l in OTHER):
            d['tr'] = {l: {'question': got[l]['question'].strip(), 'options': [s.strip() for s in got[l]['options']]} for l in OTHER}
            d['trHash'] = h
            save(d)
            done += 1
        else:
            print(f'::warning::poll {d["id"]}: translation incomplete, not published until it is complete')
    return done


def public(polls, now=None):
    now = now or datetime.now(timezone.utc)
    out = []
    for d in sorted(polls, key=lambda x: x.get('date') or x['id'], reverse=True):
        q, o = (d.get('question') or '').strip(), [str(x).strip() for x in (d.get('options') or []) if str(x).strip()]
        tr = d.get('tr') or {}
        if d.get('hidden') or not valid_lang({'question': q, 'options': o}) or d.get('trHash') != _hash(q, o):
            continue
        if not all(valid_lang(tr.get(l), len(o)) for l in OTHER):
            continue
        p = {'id': d['id'], 'date': d.get('date') or d['id'][:10], 'story': d.get('story') or '', 'closesAt': d.get('closesAt') or '',
             'so': {'question': q, 'options': o}}
        p.update({l: tr[l] for l in OTHER})
        out.append(p)
        if len(out) >= 30:
            break
    try:   # the vote counter's address (workers/poll, written by poll-deploy.yml); without it the site shows no poll
        ep = json.load(open(os.path.join(ROOT, 'data', 'polls-settings.json'), encoding='utf-8')).get('endpoint') or ''
    except Exception:
        ep = ''
    return {'generatedAt': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'endpoint': ep if re.match(r'^https://[a-z0-9.-]+$', ep) else '', 'polls': out}


def build(ask=None):
    polls = load_all()
    n = translate_missing(polls, ask) if (ask or os.environ.get('ANTHROPIC_API_KEY')) else 0
    data = public(load_all())
    old = None
    try:
        old = json.load(open(OUT, encoding='utf-8'))
    except Exception:
        pass
    if not old or old.get('polls') != data['polls'] or old.get('endpoint') != data['endpoint']:
        with open(OUT, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')
    print(f'polls: {len(data["polls"])} published, {n} translated')
    return data


def stories(now):
    import news_store, x_post
    news = news_store.load(ROOT, default={'news': []}).get('news', [])
    c = [x for x in x_post.candidates(news, [], now, 24, lang='so') if x.get('section') == 'somalia' and x.get('category') != 'Ciyaaraha']
    return c[:6]


def new(now=None, ask=None):
    now = now or datetime.now(timezone.utc)
    day = now.astimezone(EAT).strftime('%Y-%m-%d')
    if any((d.get('date') or d['id'][:10]) == day for d in load_all()):
        print('There is already a poll today.')
        return None
    c = stories(now)
    if not c:
        print('No Somalia story with a photo in the last 24 hours: no poll today.')
        return None
    prompt = '\n\n'.join(f'id: {x["id"]}\ntitle: {clean(x["title"])}\nsummary: {clean(x.get("summary") or "")}' for x in c)
    ans = (ask or (lambda: claude(SYSTEM, prompt)))() or {}
    if ans.get('skip'):
        print('Claude: none of today\'s stories suits a fair poll. No poll today.')
        return None
    ids = {x['id'] for x in c}
    so = ans.get('so')
    if ans.get('story') not in ids or not valid_lang(so) or not all(valid_lang(ans.get(l), len(so['options'])) for l in OTHER):
        print('::warning::the poll answer was incomplete: no poll today')
        return None
    q, o = clean(so['question'].strip()), [clean(s.strip()) for s in so['options']]
    slug = re.sub(r'[^a-z0-9]+', '-', ans['story'][11:].lower()).strip('-')[:50]
    d = {'id': f'{day}-{slug}', 'date': day, 'story': ans['story'], 'question': q, 'options': o,
         'closesAt': (now + timedelta(days=OPEN_DAYS)).strftime('%Y-%m-%dT%H:%M:%SZ'), 'hidden': False, 'by': 'auto',
         'tr': {l: {'question': ans[l]['question'].strip(), 'options': [s.strip() for s in ans[l]['options']]} for l in OTHER},
         'trHash': _hash(q, o), 'model': MODEL}
    os.makedirs(DIR, exist_ok=True)
    save(d)
    print('New poll:', d['id'], '·', q, o)
    return d


def _test():
    import tempfile, shutil
    global DIR, OUT
    keep = DIR, OUT
    tmp = tempfile.mkdtemp()
    DIR, OUT = os.path.join(tmp, 'polls'), os.path.join(tmp, 'polls.json')
    os.makedirs(DIR)
    try:
        now = datetime(2027, 1, 1, 9, tzinfo=timezone.utc)
        fake_tr = lambda q, o: {l: {'question': f'{l}: {q}', 'options': [f'{l}-{x}' for x in o]} for l in OTHER}
        def fake_new():
            a = {'story': STORY, 'so': {'question': 'Ma taageersan tahay go’aanka?', 'options': ['Haa', 'Maya', 'Ma hubo']}}
            a.update(fake_tr('Q', ['a', 'b', 'c']))
            return a
        c = stories(now)
        STORY = c[0]['id'] if c else None
        if STORY:
            d = new(now, fake_new)
            assert d and d['date'] == '2027-01-01' and d['story'] == STORY, d
            assert new(now, fake_new) is None, 'one poll a day'
        # an owner edit of the Somali text: translations made again before it is published
        save({'id': '2026-12-31-edit', 'date': '2026-12-31', 'question': 'Su’aal cusub?', 'options': ['Haa', 'Maya'], 'tr': {}, 'hidden': False})
        save({'id': '2026-12-30-hidden', 'date': '2026-12-30', 'question': 'Qarsoon?', 'options': ['Haa', 'Maya'], 'hidden': True})
        data = build(fake_tr)
        ids = [p['id'] for p in data['polls']]
        assert '2026-12-31-edit' in ids and '2026-12-30-hidden' not in ids, ids
        e = [p for p in data['polls'] if p['id'] == '2026-12-31-edit'][0]
        assert all(len(e[l]['options']) == 2 for l in LANGS) and e['ru']['question'].startswith('ru:')
        assert not valid_lang({'question': 'x' * 300, 'options': ['a', 'b']}) and not valid_lang({'question': 'Ok?', 'options': ['a']})
        print('daily_poll test ok')
    finally:
        DIR, OUT = keep
        shutil.rmtree(tmp)


if __name__ == '__main__':
    cmd = (sys.argv[1:] or ['build'])[0]
    if cmd == 'test':
        _test()
    elif cmd == 'new':
        new()
        build()
    else:
        build()
