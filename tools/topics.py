"""Topic and city pages for Somali Google searches (owner's request, 22 Dec 2026: "rank higher on Somali Google searches").

People search Google in Somali with a place or a subject: "wararka Muqdisho", "wararka Puntland", "Al-Shabaab maanta".
tools/build_pages.py makes one page per topic, wararka/<slug>/ ("Wararka Muqdisho" ...), with the newest stories that
are about it, plus wararka/ (every topic) and wararka-maanta/ (today's news). Every article page links to its topics
("Mowduucyada"), so Google finds the topic pages and understands what each story is about.

A story belongs to a topic when its Somali headline or introduction names it (never the body only: a place named once
in the background does not make the story about that place). Names are matched at the start of a word, so the Somali
endings ("Muqdisho", "Puntland-ta", "Itoobiya") all count.

Each topic: slug (the address), so (the Somali name, also the page heading "Wararka <so>"), the name in the 8 other
site languages (place names as they are written in that language), desc (Somali page description) and pat (regex).
"sports": True = only sports stories; "title_only": True = matched in the headline only (club names).
Test: python3 tools/topics.py test"""
import re
import sys

LANGS = ('en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es')
MIN_STORIES = 3   # a topic page is made only when it has at least this many stories (no thin pages)


def T(slug, so, names, desc, pat, kind='place', **kw):
    d = dict(zip(LANGS, names))
    d.update({'slug': slug, 'so': so, 'desc': desc, 'pat': re.compile(pat, re.I), 'kind': kind})
    d.update(kw)
    return d


TOPICS = [
    # cities
    T('muqdisho', 'Muqdisho', ('Mogadishu', 'مقديشو', 'Mogadiscio', 'Mogadishu', 'Mogadiscio', 'Mogadischu', 'Mogadişu', 'Mogadiscio'),
      'Wararka Muqdisho maanta: dowladda federaalka, amniga caasimadda, Gobolka Banaadir, ganacsiga iyo nolosha dadka Xamar.',
      r'\b(muqdisho|muqdishu|xamar|mogadishu|banaadir)'),
    T('hargeysa', 'Hargeysa', ('Hargeisa', 'هرجيسا', 'Hargeisa', 'Hargeisa', 'Hargeisa', 'Hargeisa', 'Hargeisa', 'Hargeisa'),
      'Wararka Hargeysa: siyaasadda Somaliland, dowladda, ganacsiga iyo bulshada magaalada Hargeysa.', r'\b(hargeysa|hargeisa)'),
    T('garoowe', 'Garoowe', ('Garowe', 'جاروي', 'Garowe', 'Garowe', 'Garowe', 'Garowe', 'Garowe', 'Garowe'),
      'Wararka Garoowe: dowladda Puntland, golaha wakiilada iyo dhacdooyinka caasimadda Puntland.', r'\b(garoowe|garowe)'),
    T('kismaayo', 'Kismaayo', ('Kismayo', 'كيسمايو', 'Kismayo', 'Kismayo', 'Chisimaio', 'Kismayo', 'Kismayo', 'Kismayo'),
      'Wararka Kismaayo: Jubbaland, dekedda Kismaayo, amniga iyo siyaasadda Jubbada Hoose.', r'\b(kismaayo|kismayo|kismaanyo)'),
    T('baydhabo', 'Baydhabo', ('Baidoa', 'بيدوا', 'Baidoa', 'Baidoa', 'Baidoa', 'Baidoa', 'Baidoa', 'Baidoa'),
      'Wararka Baydhabo: Koonfur Galbeed, Gobolka Baay, amniga iyo xaaladda bini\'aadannimo.', r'\b(baydhabo|baidoa)'),
    T('boosaaso', 'Boosaaso', ('Bosaso', 'بوصاصو', 'Bosaso', 'Bosaso', 'Bosaso', 'Bosaso', 'Bosaso', 'Bosaso'),
      'Wararka Boosaaso: dekedda, ganacsiga, amniga iyo Gobolka Bari.', r'\b(boosaaso|bosaso|bossaso)'),
    T('gaalkacyo', 'Gaalkacyo', ('Galkayo', 'جالكعيو', 'Galkayo', 'Galkayo', 'Galcaio', 'Galkayo', 'Galkayo', 'Galkayo'),
      'Wararka Gaalkacyo: Mudug, Galmudug iyo Puntland, amniga iyo nolosha magaalada.', r'\b(gaalkacyo|galkayo|galkacyo)'),
    T('beledweyne', 'Beledweyne', ('Beledweyne', 'بلدوين', 'Beledweyne', 'Beledweyne', 'Belet Uen', 'Beledweyne', 'Beledweyne', 'Beledweyne'),
      'Wararka Beledweyne: Hiiraan, Hirshabeelle, fatahaadaha Webiga Shabeelle iyo amniga.', r'\b(beledweyne|baladweyne|beletweyne)'),
    T('laascaanood', 'Laascaanood', ('Las Anod', 'لاسعانود', 'Las Anod', 'Las Anod', 'Las Anod', 'Las Anod', 'Las Anod', 'Las Anod'),
      'Wararka Laascaanood: SSC-Khaatumo, Gobolka Sool iyo siyaasadda waqooyi bari.', r'\b(laascaanood|las ?anod)'),
    T('berbera', 'Berbera', ('Berbera', 'بربرة', 'Berbera', 'Berbera', 'Berbera', 'Berbera', 'Berbera', 'Berbera'),
      'Wararka Berbera: dekedda iyo madaarka Berbera, ganacsiga iyo siyaasadda Somaliland.', r'\bberbera'),
    # federal member states and regions
    T('puntland', 'Puntland', ('Puntland', 'بونتلاند', 'Puntland', 'Puntland', 'Puntland', 'Puntland', 'Puntland', 'Puntland'),
      'Wararka Puntland maanta: dowladda Puntland, Madaxweyne Deni, amniga, dagaalka ka dhanka ah kooxaha hubeysan iyo ganacsiga.',
      r'\bpuntland'),
    T('somaliland', 'Somaliland', ('Somaliland', 'صوماليلاند', 'Somaliland', 'Somaliland', 'Somaliland', 'Somaliland', 'Somaliland', 'Somaliland'),
      'Wararka Somaliland maanta: dowladda Hargeysa, siyaasadda, aqoonsiga, dekedda Berbera iyo xiriirka dowladda federaalka.',
      r'\bsomaliland'),
    T('jubbaland', 'Jubbaland', ('Jubaland', 'جوبالاند', 'Jubaland', 'Jubaland', 'Jubaland', 'Jubaland', 'Jubaland', 'Jubaland'),
      'Wararka Jubbaland: Kismaayo, Gedo, Madaxweyne Axmed Madoobe iyo xiriirka dowladda federaalka.', r'\b(jubbaland|jubaland)'),
    T('koonfur-galbeed', 'Koonfur Galbeed', ('South West State', 'ولاية جنوب الغرب', 'État du Sud-Ouest', 'Zuidwest-Somalië', 'Stato del Sud-Ovest', 'Südwest-Somalia', 'Güneybatı Eyaleti', 'Estado del Suroeste'),
      'Wararka Koonfur Galbeed: Baydhabo, Baay, Bakool iyo Shabeellaha Hoose, siyaasadda iyo amniga.', r'\b(koonfur[ -]galbeed|koofur[ -]galbeed|south ?west state)'),
    T('hirshabeelle', 'Hirshabeelle', ('Hirshabelle', 'هيرشبيلي', 'Hirshabelle', 'Hirshabelle', 'Hirshabelle', 'Hirshabelle', 'Hirshabelle', 'Hirshabelle'),
      'Wararka Hirshabeelle: Jowhar, Beledweyne, Hiiraan iyo Shabeellaha Dhexe.', r'\b(hirshabeelle|hirshabelle)'),
    T('galmudug', 'Galmudug', ('Galmudug', 'غلمدغ', 'Galmudug', 'Galmudug', 'Galmudug', 'Galmudug', 'Galmudug', 'Galmudug'),
      'Wararka Galmudug: Dhuusamareeb, Gaalkacyo, Mudug iyo Galgaduud.', r'\b(galmudug|dhuusamareeb)'),
    T('ssc-khaatumo', 'SSC-Khaatumo', ('SSC-Khatumo', 'إس إس سي - خاتمو', 'SSC-Khatumo', 'SSC-Khatumo', 'SSC-Khatumo', 'SSC-Khatumo', 'SSC-Khatumo', 'SSC-Khatumo'),
      'Wararka SSC-Khaatumo: Laascaanood, Sool, Sanaag iyo Cayn.', r'\b(khaatumo|khatumo|ssc\b)'),
    # subjects
    T('al-shabaab', 'Al-Shabaab', ('Al-Shabaab', 'حركة الشباب', 'Al-Shabaab', 'Al-Shabaab', 'Al-Shabaab', 'Al-Shabaab', 'Eş-Şebab', 'Al Shabab'),
      'Wararka Al-Shabaab: hawlgallada ciidamada, weerarrada, dagaallada iyo amniga Soomaaliya.', r'\b(al[ -]?shabaab|shabaab|khawaarij)',
      kind='subject'),
    T('doorashada', 'Doorashada', ('Elections', 'الانتخابات', 'Élections', 'Verkiezingen', 'Elezioni', 'Wahlen', 'Seçimler', 'Elecciones'),
      'Wararka doorashada Soomaaliya: doorashooyinka qof iyo cod, guddiga doorashooyinka, xisbiyada iyo musharrixiinta.',
      r'\b(doorasho|doorashad|doorashooyin|codbixin|musharrax)', kind='subject', country='so'),
    T('baarlamaanka', 'Baarlamaanka', ('Parliament', 'البرلمان', 'Parlement', 'Parlement', 'Parlamento', 'Parlament', 'Parlamento', 'Parlamento'),
      'Wararka Baarlamaanka Soomaaliya: Golaha Shacabka, Aqalka Sare, xildhibaannada, sharciyada iyo mooshinnada.',
      r'\b(baarlamaan|golaha shacabka|aqalka sare|xildhibaan|mooshin)', kind='subject', country='so'),
    T('xasan-sheekh', 'Xasan Sheekh', ('Hassan Sheikh Mohamud', 'حسن شيخ محمود', 'Hassan Cheikh Mohamoud', 'Hassan Sheikh Mohamud', 'Hassan Sheikh Mohamud', 'Hassan Sheikh Mohamud', 'Hasan Şeyh Mahmud', 'Hassan Sheikh Mohamud'),
      'Wararka Madaxweyne Xasan Sheekh Maxamuud: safarrada, go\'aannada, khudbadaha iyo siyaasadda madaxtooyada.',
      r'\b(xasan sheekh|hassan sheikh|madaxweyne xasan)', kind='person'),
    T('abaaraha-gargaarka', 'Abaaraha iyo Gargaarka', ('Drought and Aid', 'الجفاف والمساعدات', 'Sécheresse et aide', 'Droogte en hulp', 'Siccità e aiuti', 'Dürre und Hilfe', 'Kuraklık ve Yardım', 'Sequía y ayuda'),
      'Wararka abaaraha, fatahaadaha iyo gargaarka bini\'aadannimo ee Soomaaliya: barakacayaasha, cuntada iyo biyaha.',
      r"\b(abaar|fatahaad|daadad|gargaar|barakac|macaluul|bini'aadannimo)", kind='subject', country='so'),
    T('dhaqaalaha-soomaaliya', 'Dhaqaalaha Soomaaliya', ('Somalia Economy', 'الاقتصاد الصومالي', 'Économie somalienne', 'Economie van Somalië', 'Economia somala', 'Wirtschaft Somalias', 'Somali Ekonomisi', 'Economía de Somalia'),
      'Wararka dhaqaalaha Soomaaliya: miisaaniyadda, Bangiga Dhexe, canshuuraha, ganacsiga, dekedaha iyo maalgashiga.',
      r'\b(miisaaniyad|bangiga dhexe|canshuur|maalgashi|dhoofin|sicir)', kind='subject', country='so'),
    T('aussom', 'AUSSOM', ('AUSSOM', 'أوسوم', 'AUSSOM', 'AUSSOM', 'AUSSOM', 'AUSSOM', 'AUSSOM', 'AUSSOM'),
      'Wararka AUSSOM iyo ciidamada Midowga Afrika ee Soomaaliya: maalgelinta, wareejinta amniga iyo hawlgallada.',
      r'\b(aussom|atmis|amisom|ciidamada midowga afrika)', kind='subject'),
    # neighbours
    T('itoobiya', 'Itoobiya', ('Ethiopia', 'إثيوبيا', 'Éthiopie', 'Ethiopië', 'Etiopia', 'Äthiopien', 'Etiyopya', 'Etiopía'),
      'Wararka Itoobiya: Addis Ababa, Ra\'iisul Wasaare Abiy Axmed, xiriirka Soomaaliya iyo Itoobiya iyo gobolka.',
      r'\b(itoobiya|ethiopia|addis ababa|abiy)'),
    T('kenya', 'Kenya', ('Kenya', 'كينيا', 'Kenya', 'Kenia', 'Kenya', 'Kenia', 'Kenya', 'Kenia'),
      'Wararka Kenya: Nairobi, dowladda Kenya, Soomaalida Kenya iyo xiriirka Soomaaliya iyo Kenya.', r'\b(kenya|nairobi|ruto)'),
    T('jabuuti', 'Jabuuti', ('Djibouti', 'جيبوتي', 'Djibouti', 'Djibouti', 'Gibuti', 'Dschibuti', 'Cibuti', 'Yibuti'),
      'Wararka Jabuuti: dowladda Jabuuti, dekedda iyo xiriirka Soomaaliya iyo Jabuuti.', r'\b(jabuuti|djibouti|geelle)'),
    # football (sports stories only)
    T('kubadda-cagta', 'Kubadda Cagta', ('Football', 'كرة القدم', 'Football', 'Voetbal', 'Calcio', 'Fußball', 'Futbol', 'Fútbol'),
      'Wararka kubadda cagta maanta: Premier League, La Liga, Champions League, Serie A, iibka ciyaartoyda iyo natiijooyinka.',
      r'.', kind='sport', sport='football'),
    T('premier-league', 'Premier League', ('Premier League', 'الدوري الإنجليزي الممتاز', 'Premier League', 'Premier League', 'Premier League', 'Premier League', 'Premier Lig', 'Premier League'),
      'Wararka Premier League maanta: Arsenal, Manchester United, Liverpool, Manchester City, Chelsea iyo kooxaha kale.',
      r'\b(premier league|arsenal|manchester united|man united|man utd|liverpool|manchester city|man city|chelsea|tottenham|newcastle|aston villa)',
      kind='sport', sport='football'),
    T('arsenal', 'Arsenal', ('Arsenal',) * 3 + ('Arsenal',) * 5, 'Wararka Arsenal maanta: kulamada, ciyaartoyda, iibka iyo Mikel Arteta.',
      r'\barsenal', kind='sport', title_only=True),
    T('manchester-united', 'Manchester United', ('Manchester United', 'مانشستر يونايتد') + ('Manchester United',) * 6,
      'Wararka Manchester United maanta: kulamada, ciyaartoyda, iibka iyo tababaraha.', r'\b(manchester united|man united|man utd)',
      kind='sport', title_only=True),
    T('liverpool', 'Liverpool', ('Liverpool', 'ليفربول') + ('Liverpool',) * 6, 'Wararka Liverpool maanta: kulamada, ciyaartoyda iyo iibka.',
      r'\bliverpool', kind='sport', title_only=True),
    T('real-madrid', 'Real Madrid', ('Real Madrid', 'ريال مدريد') + ('Real Madrid',) * 6, 'Wararka Real Madrid maanta: kulamada, ciyaartoyda iyo iibka.',
      r'\breal madrid', kind='sport', title_only=True),
    T('barcelona', 'Barcelona', ('Barcelona', 'برشلونة', 'Barcelone', 'Barcelona', 'Barcellona', 'Barcelona', 'Barcelona', 'Barcelona'),
      'Wararka Barcelona maanta: kulamada, ciyaartoyda iyo iibka.', r'\bbarcelona', kind='sport', title_only=True),
]


_NOT_FOOTBALL = re.compile(r'\b(rugby|all blacks|xeegada|hockey|nhl|nfl|mlb|baseball|basketball|kubadda koleyga|nba|wnba|euroleague|'
                           r'teniska|tennis|atp|wta|formula 1|f1|grand prix|feer|ufc|mma|cricket|golf|ncaa|nwsl|baaskiil|orod|'
                           r'chargers|chiefs|brewers|yankees|dodgers|lakers|celtics|warriors)', re.I)


def _desk_topics():
    """the sports categories of the Sports Desk (data/sports/desk.json, managed in /admin/ -> Sports Desk -> Categories):
    one page each, wararka/<slug>/, made only once it has MIN_STORIES stories. A story belongs to a category when the
    Sports Desk filed it there ("sportsCategories") or its Somali headline / introduction names it."""
    import json, os
    try:
        cfg = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'sports', 'desk.json'), encoding='utf-8'))
    except Exception:
        return []
    have = {t['slug'] for t in TOPICS}
    out = []
    for c in cfg.get('categories', []):
        # "Live Scores" is the LIVE Sports page itself (assets/media.js), not a page of articles
        if c.get('enabled') is False or c['slug'] in have or c['slug'] == 'natiijooyinka-tooska' or not all(c.get(l) for l in LANGS) or not c.get('desc'):
            continue
        if c['slug'] == 'falanqeynta-ciyaaraha':
            c = dict(c, keywords=r'(?!x)x')   # analysis: only the stories the desk filed there (no headline guess)
        try:
            pat = re.compile(c.get('keywords') or r'(?!x)x', re.I)
        except re.error:
            continue
        out.append(dict(T(c['slug'], c['so'], tuple(c[l] for l in LANGS), c['desc'], pat.pattern, kind='sport',
                          title_only=c['slug'] in ('natiijooyinka-tooska', 'falanqeynta-ciyaaraha', 'iibka-ciyaartoyda')),
                        desk=True, desk_sport=c.get('sport')))
    return out


TOPICS += _desk_topics()
BY_SLUG = {t['slug']: t for t in TOPICS}
for _t in TOPICS:   # every topic has its name in the 8 other languages
    assert all(_t.get(l) for l in LANGS), _t['slug']
_t = None

LABEL = {'so': 'Mowduucyada', 'en': 'Topics', 'ar': 'المواضيع', 'fr': 'Sujets', 'nl': 'Onderwerpen', 'it': 'Argomenti',
         'de': 'Themen', 'tr': 'Konular', 'es': 'Temas', 'zh': 'Topics', 'ru': 'Topics'}

# page text of the topic pages in the site's languages (assets/app.js shows the reader's language from data-tn)
UI = {
    'topics': LABEL,
    'today': {'so': 'Wararka Maanta', 'en': "Today's news", 'ar': 'أخبار اليوم', 'fr': "L'actualité du jour", 'nl': 'Nieuws van vandaag',
              'it': 'Le notizie di oggi', 'de': 'Nachrichten von heute', 'tr': 'Bugünün haberleri', 'es': 'Noticias de hoy'},
    'older': {'so': 'Wararka hore', 'en': 'Earlier news', 'ar': 'أخبار سابقة', 'fr': 'Articles précédents', 'nl': 'Eerder nieuws',
              'it': 'Notizie precedenti', 'de': 'Frühere Meldungen', 'tr': 'Önceki haberler', 'es': 'Noticias anteriores'},
    'more': {'so': 'Mowduucyo kale', 'en': 'More topics', 'ar': 'مواضيع أخرى', 'fr': 'Autres sujets', 'nl': 'Meer onderwerpen',
             'it': 'Altri argomenti', 'de': 'Weitere Themen', 'tr': 'Diğer konular', 'es': 'Más temas'},
    'all': {'so': 'Dhammaan →', 'en': 'All →', 'ar': 'الكل ←', 'fr': 'Tout →', 'nl': 'Alles →', 'it': 'Tutti →', 'de': 'Alle →', 'tr': 'Tümü →', 'es': 'Todos →'},
    'place': {'so': 'Magaalooyinka iyo gobollada', 'en': 'Cities and regions', 'ar': 'المدن والأقاليم', 'fr': 'Villes et régions', 'nl': 'Steden en regio’s',
              'it': 'Città e regioni', 'de': 'Städte und Regionen', 'tr': 'Şehirler ve bölgeler', 'es': 'Ciudades y regiones'},
    'subject': {'so': 'Mowduucyada', 'en': 'Subjects', 'ar': 'الموضوعات', 'fr': 'Thèmes', 'nl': 'Thema’s', 'it': 'Temi', 'de': 'Themen', 'tr': 'Konular', 'es': 'Temas'},
    'person': {'so': 'Madaxda', 'en': 'Leaders', 'ar': 'القادة', 'fr': 'Dirigeants', 'nl': 'Leiders', 'it': 'Leader', 'de': 'Politiker', 'tr': 'Liderler', 'es': 'Líderes'},
    'sport': {'so': 'Kubadda cagta', 'en': 'Football', 'ar': 'كرة القدم', 'fr': 'Football', 'nl': 'Voetbal', 'it': 'Calcio', 'de': 'Fußball', 'tr': 'Futbol', 'es': 'Fútbol'},
    'somalia': {'so': 'Soomaaliya iyo Bariga Afrika', 'en': 'Somalia and East Africa', 'ar': 'الصومال وشرق أفريقيا', 'fr': "Somalie et Afrique de l'Est",
                'nl': 'Somalië en Oost-Afrika', 'it': 'Somalia e Africa orientale', 'de': 'Somalia und Ostafrika', 'tr': 'Somali ve Doğu Afrika', 'es': 'Somalia y África Oriental'},
    'world': {'so': 'Caalamka', 'en': 'World', 'ar': 'العالم', 'fr': 'Monde', 'nl': 'Wereld', 'it': 'Mondo', 'de': 'Welt', 'tr': 'Dünya', 'es': 'Mundo'},
    'sports': {'so': 'Ciyaaraha', 'en': 'Sport', 'ar': 'الرياضة', 'fr': 'Sport', 'nl': 'Sport', 'it': 'Sport', 'de': 'Sport', 'tr': 'Spor', 'es': 'Deportes'},
}
NEWS_OF = {'so': 'Wararka {}', 'en': '{} news', 'ar': 'أخبار {}', 'fr': 'Actualités : {}', 'nl': 'Nieuws: {}', 'it': 'Notizie: {}',
           'de': 'Nachrichten: {}', 'tr': '{} haberleri', 'es': 'Noticias: {}'}


def names(t):
    return {l: name(t, l) for l in ('so',) + LANGS}


def heading(t):
    return {l: NEWS_OF[l].format(name(t, l)) for l in ('so',) + LANGS}


def name(t, lang='so'):
    return t.get(lang) or t.get('en') if lang != 'so' else t['so']


def _sec(n):
    return n.get('section') or ('sports' if n.get('category') == 'Ciyaaraha' else 'somalia')


def matches(n, t):
    is_sport = _sec(n) == 'sports'
    if (t['kind'] == 'sport') != is_sport:
        return False
    if t.get('desk'):
        # a Sports Desk category: filed there by the desk, or named in the Somali headline / introduction
        if t['slug'] in (n.get('sportsCategories') or []):
            return True
        sp = str(n.get('sport') or '').lower().replace(' ', '')
        if t.get('desk_sport') == 'football' and (sp not in ('', 'football', 'soccer') or
                                                  _NOT_FOOTBALL.search(str(n.get('title') or '') + ' ' + str(n.get('summary') or ''))):
            return False
        if t.get('desk_sport') and t['desk_sport'] != 'football' and sp and sp != t['desk_sport'] and not (t['desk_sport'] == 'boxing' and sp in ('mma', 'ufc')):
            return False
    elif t.get('sport') and n.get('sport') != t['sport']:
        return False
    if t.get('country') and n.get('country') != t['country']:
        return False
    text = str(n.get('title') or '') if t.get('title_only') else str(n.get('title') or '') + ' \n ' + str(n.get('summary') or '')
    return bool(t['pat'].search(text))


def topics_of(n, k=6):
    """The topics of one story, most specific first (cities, then states, subjects, neighbours, football), at most k."""
    return [t for t in TOPICS if matches(n, t)][:k]


def test():
    def s(title, summary='', **kw):
        return dict({'title': title, 'summary': summary, 'section': 'somalia', 'country': 'so'}, **kw)
    got = lambda n: [t['slug'] for t in topics_of(n, 20)]
    assert got(s('Qarax ka dhacay Muqdisho')) == ['muqdisho'], got(s('Qarax ka dhacay Muqdisho'))
    assert 'puntland' in got(s('Dowladda Puntland-ta oo go\'aan ka soo saartay')), 'suffix'
    assert 'al-shabaab' in got(s('Ciidamada oo weeraray Al-Shabaab', 'Hawlgal ka dhacay Jubbaland')), 'shabaab'
    assert 'jubbaland' in got(s('Ciidamada oo weeraray Al-Shabaab', 'Hawlgal ka dhacay Jubbaland')), 'summary match'
    assert got(s('Kulan', 'Wax kale', body='Muqdisho')) == [], 'body never counts'
    sp = s('Arsenal oo garaacay Chelsea', section='sports', sport='football', country=None)
    assert got(sp) == ['kubadda-cagta', 'premier-league', 'arsenal'], got(sp)
    assert 'arsenal' not in got(s('Arsenal hub', section='somalia')), 'club pages are sports only'
    assert 'muqdisho' not in got(dict(sp, title='Muqdisho FC')), 'places are not sports'
    assert 'dhaqaalaha-soomaaliya' not in got(s('Miisaaniyadda Kenya', country='ke')), 'Somalia economy is Somalia only'
    assert [x for x in got(s('Liverpool Lakers', section='sports', sport='basketball')) if not BY_SLUG[x].get('desk')] == ['liverpool'], 'club page by headline'
    if any(t.get('desk') for t in TOPICS):
        cr = s('Kulanka cricket-ka: India oo guul ka gaartay Australia', section='sports', sport='cricket', country=None)
        assert 'cricket' in got(cr) and 'kubadda-cagta' not in got(cr), got(cr)
        assert 'la-liga' in got(s('Real Madrid oo garaacday Sevilla', section='sports', sport='football', country=None))
        assert 'cricket' not in got(s('Real Madrid oo garaacday Sevilla', section='sports', sport='football', country=None))
        assert 'teniska' in got(s('Wax kale', section='sports', sport=None, country=None, sportsCategories=['teniska']))
    print('topics test OK:', len(TOPICS), 'topics')


if __name__ == '__main__':
    if sys.argv[1:] == ['test']:
        test()
    else:
        import json, os, collections
        import news_store
        news = news_store.load()['news']
        c = collections.Counter(t['slug'] for n in news if n.get('published', True) is not False for t in topics_of(n, 20))
        for t in TOPICS:
            print(f'{c[t["slug"]]:5}  {t["slug"]}')
