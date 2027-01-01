"""Wartabiye TV news to the Telegram channel (1 Jan 2027, owner's pick "WhatsApp Channel and Telegram").

After every publish (publish.yml starts .github/workflows/telegram-post.yml; a schedule is the back-up) the newest
stories that have their own photo and are live on the website go to the channel as a photo post: title, summary and a
link to the story on wartabiyetv.com. Breaking and important stories first; owner articles always. Each story once
(data/telegram-posted.json).

Official Telegram Bot API, free. Needs two repository secrets:
  TELEGRAM_BOT_TOKEN  the bot's token from @BotFather (the bot is an administrator of the channel, "Post messages")
  TELEGRAM_CHANNEL    the channel, e.g. @wartabiyetv (or its numeric id, -100...)
Without them the run only says so and posts nothing. Switch off or change: data/telegram-settings.json.

WhatsApp Channels have no official posting API (Meta), so the WhatsApp Channel is posted by hand from the phone; the
website shows its "follow" button once its link is saved in /admin/ -> Website settings -> Social links.

Usage: python3 tools/telegram_post.py [--dry]     python3 tools/telegram_post.py test
"""
import html, json, os, sys, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import x_post  # noqa: E402  same story choice and live checks as the X posts

SETTINGS = 'data/telegram-settings.json'
POSTED = 'data/telegram-posted.json'
DEFAULTS = {'enabled': True, 'language': 'so', 'maxAgeHours': 3, 'perRun': 2, 'minGapMinutes': 30, 'dailyLimit': 20,
            'hashtags': ['WartabiyeTV']}
READ = {'so': 'Akhri warka oo dhan', 'en': 'Read the full story', 'ar': 'اقرأ الخبر كاملاً', 'fr': 'Lire l’article',
        'nl': 'Lees het hele verhaal', 'it': 'Leggi tutto', 'de': 'Ganzen Artikel lesen', 'tr': 'Haberin tamamını oku',
        'es': 'Leer la noticia completa'}
CAPTION_MAX = 1024  # Telegram's limit for a photo caption


def settings():
    s = dict(DEFAULTS)
    s.update(x_post.load_json(SETTINGS, {}))
    return s


def lang_field(n, lang, f):
    if lang == 'so':
        return n.get(f) or ''
    x = n.get(lang)
    return (x.get(f) or '') if isinstance(x, dict) else ''


def caption(n, lang='so', hashtags=(), root=ROOT):
    """HTML caption: bold title, summary, link, hashtags; cut to Telegram's 1,024 characters (the summary is cut)."""
    title = ' '.join((x_post.lang_title(n, lang) or n['title']).split())
    if n.get('breaking'):
        title = x_post.BREAKING.get(lang, 'BREAKING') + ': ' + title
    link = x_post.article_link(n, lang, root)
    tags = ' '.join('#' + h.lstrip('#') for h in hashtags if h)
    summary = ' '.join(lang_field(n, lang, 'summary').split())
    tail = f'\n\n👉 <a href="{html.escape(link)}">{html.escape(READ.get(lang, READ["en"]))}</a>' + (f'\n\n{html.escape(tags)}' if tags else '')
    head = f'<b>{html.escape(title)}</b>'
    # Telegram counts the text after the HTML tags are removed: keep a margin for the tags
    room = CAPTION_MAX - len(title) - len(READ.get(lang, '')) - len(tags) - 12
    if summary and room > 40:
        if len(summary) > room:
            summary = summary[:room - 1].rsplit(' ', 1)[0] + '…'
        head += '\n\n' + html.escape(summary)
    return head + tail


def send_photo(token, chat, photo_url, text):
    data = urllib.parse.urlencode({'chat_id': chat, 'photo': photo_url, 'caption': text, 'parse_mode': 'HTML'}).encode()
    req = urllib.request.Request(f'https://api.telegram.org/bot{token}/sendPhoto', data=data,
                                 headers={'User-Agent': 'wartabiye-telegram'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            res = json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f'Telegram refused the post: HTTP {e.code} {e.read().decode("utf-8", "replace")[:300]}')
    if not res.get('ok'):
        raise SystemExit(f'Telegram refused the post: {res}')
    return str(res['result']['message_id'])


def main(dry=False):
    s = settings()
    if not s.get('enabled'):
        print('Telegram posting is switched off in data/telegram-settings.json.')
        return
    import news_store
    news = news_store.load(ROOT, default={'news': []}).get('news', [])
    log = x_post.load_json(POSTED, {'posted': []})
    now = datetime.now(timezone.utc)
    lang = s.get('language') or 'so'
    if not dry:
        if len(x_post.recent_posts(log, now, 24 * 60)) >= int(s['dailyLimit']):
            print('Daily limit reached: nothing posted.')
            return
    picks = x_post.candidates(news, [p['id'] for p in log.get('posted', [])], now, float(s['maxAgeHours']), lang=lang)
    # between two runs a breaking story or an owner article always goes; other stories wait for the gap
    gap = x_post.recent_posts(log, now, int(s['minGapMinutes']))
    if gap and not dry:
        picks = [p for p in picks if p.get('breaking') or p.get('by') in x_post.OWNER_BY]
    if not picks:
        print('No new story with its own photo: nothing posted.')
        return
    token, chat = os.environ.get('TELEGRAM_BOT_TOKEN', ''), os.environ.get('TELEGRAM_CHANNEL', '')
    if not dry:
        picks = [p for p in picks if x_post.is_live(x_post.article_link(p, lang).split('?')[0]) and x_post.is_live(x_post.SITE + p['image'])]
    for n in picks[:int(s['perRun'])]:
        text = caption(n, lang, s.get('hashtags') or [])
        print('Article:', n['id'])
        print(text)
        if dry:
            continue
        if not (token and chat):
            print('::notice::Telegram not connected yet: add the repository secrets TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL.')
            return
        mid = send_photo(token, chat, x_post.SITE + n['image'], text)
        log.setdefault('posted', []).insert(0, {'id': n['id'], 'message': mid, 'at': now.strftime('%Y-%m-%dT%H:%M:%SZ')})
        log['posted'] = log['posted'][:500]
        with open(os.path.join(ROOT, POSTED), 'w', encoding='utf-8') as f:
            json.dump(log, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print('Posted: message', mid)


def _test():
    n = {'id': '2027-01-01-tusaale', 'title': 'Cinwaan <tijaabo> & warka', 'summary': 'Soo koobid ' * 200, 'breaking': True,
         'image': 'img/news/x.jpg', 'en': {'title': 'Test title', 'summary': 'Short summary'}}
    c = caption(n, 'so', ['WartabiyeTV'])
    assert c.startswith('<b>DEGDEG: Cinwaan &lt;tijaabo&gt; &amp; warka</b>'), c[:80]
    assert 'https://www.wartabiyetv.com/war/2027-01-01-tusaale.html' in c and '#WartabiyeTV' in c
    import re
    assert len(re.sub(r'<[^>]+>', '', html.unescape(c))) <= CAPTION_MAX, len(c)
    e = caption(dict(n, breaking=False), 'en', [])
    assert e.startswith('<b>Test title</b>\n\nShort summary') and 'Read the full story' in e, e
    for p in (SETTINGS, POSTED):
        json.load(open(os.path.join(ROOT, p), encoding='utf-8'))
    print('telegram_post test ok')


if __name__ == '__main__':
    if sys.argv[1:] == ['test']:
        _test()
    else:
        main(dry='--dry' in sys.argv)
