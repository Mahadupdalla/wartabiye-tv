"""Tests for the WARTABIYE TV image system (tools/image_system.py). Offline: the image providers are replaced by fixed
candidate lists and the downloads by local test pictures, so the result never depends on the network.

  python3 tools/image_system_test.py          (also run by the publish workflow before anything is published)

Ten story types (Somali politics, international politics, security, sports, business, breaking news, technology, a
specific person, a specific city, no suitable image) plus reuse prevention, near-identical copies, licence status,
unique file names, the category graphic, the public credit and that no article ever gets another article's photo."""
import json, os, shutil, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import image_system as IS  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

REAL_ROOT = IS.root
REAL_FETCH = IS.fetch
tmp = tempfile.mkdtemp(prefix='wtv-img-')
for d in ('data/news', 'img/news/w480', 'img/category'):
    os.makedirs(os.path.join(tmp, d), exist_ok=True)
for f in os.listdir(os.path.join(REAL_ROOT, 'img', 'category')):
    if f.endswith('.jpg'):
        shutil.copy(os.path.join(REAL_ROOT, 'img', 'category', f), os.path.join(tmp, 'img', 'category', f))
shutil.copy(os.path.join(REAL_ROOT, 'data', 'image-sources.json'), os.path.join(tmp, 'data', 'image-sources.json'))
IS.root, IS.NEWS = tmp, os.path.join(tmp, 'data', 'news')
IS.REGISTRY, IS.REPORT = os.path.join(tmp, 'data', 'image-registry.json'), os.path.join(tmp, 'data', 'image-report.json')
IS.SETTINGS, IS.SOURCES = os.path.join(tmp, 'data', 'image-settings.json'), os.path.join(tmp, 'data', 'image-sources.json')

# ---- local test pictures (each URL -> a distinct picture) and a fake downloader
PICS = {}


def picture(url, seed, w=1600, h=900):
    p = os.path.join(tmp, f'pic{len(PICS)}.jpg')
    im = Image.new('RGB', (w, h), (seed * 37 % 255, seed * 91 % 255, seed * 53 % 255))
    dr = ImageDraw.Draw(im)
    for i in range(24):
        x = (seed * 131 + i * 977) % w
        y = (seed * 71 + i * 613) % h
        dr.rectangle([x, y, x + w // 6, y + h // 5], fill=((i * 50 + seed * 7) % 255, (i * 20) % 255, (255 - i * 9) % 255))
    im.save(p, quality=90)
    PICS[url] = p
    return url


def fake_fetch(url, out=None, tries=1, headers=None, wait=0):
    if out and url in PICS:
        shutil.copy(PICS[url], out)
        return True
    return None


IS.fetch = fake_fetch
fails = []


def check(name, cond, detail=''):
    print(('ok   ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))
    if not cond:
        fails.append(name)


def article(nid, title, summary, category, section='somalia', en=None, breaking=False, by='claude', date='2026-11-21T10:00:00+03:00'):
    n = {'id': nid, 'title': title, 'summary': summary, 'category': category, 'section': section, 'breaking': breaking, 'by': by,
         'publishedAt': date, 'published': True}
    if en:
        n['en'] = {'title': en[0], 'summary': en[1]}
    IS.save(os.path.join(IS.NEWS, nid + '.json'), n)
    return n


def C(ref, title, license, author, provider='commons', width=1600, date='2025-06-01', desc='', **kw):
    page = kw.pop('page', 'https://commons.wikimedia.org/wiki/' + ref.replace(' ', '_') if ref.startswith('File:') else 'https://example.org/' + ref)
    direct = picture('https://upload.example/' + ref, abs(hash(ref)) % 997 + 1)
    typ = {'commons': 'commons', 'openverse': 'openverse', 'unsplash': 'stock', 'pexels': 'stock', 'pixabay': 'stock', 'official': 'official'}[provider]
    return dict({'provider': provider, 'sourceType': typ, 'source': {'commons': 'Wikimedia Commons', 'openverse': 'Flickr', 'unsplash': 'Unsplash',
                 'official': 'The White House'}.get(provider, provider.title()), 'ref': ref, 'title': title, 'description': desc, 'license': license,
                 'author': author, 'pageUrl': page, 'directUrl': direct, 'width': width, 'date': date}, **kw)


def best(n, cands, **kw):
    S, ranked = IS.rank(n, cands, **kw)
    ok = [c for c in ranked if c['score'] is not None]
    return S, ranked, (ok[0] if ok else None)


def why(ranked, ref):
    return '; '.join(next(c for c in ranked if c['ref'] == ref)['rejected'])


# 1. Somali political news: the President, Mogadishu
n1 = article('t1-madaxweyne-xasan-sheekh-muqdisho', 'Madaxweyne Xasan Sheekh Maxamuud oo shir jaraa\'id ku qabtay Muqdisho',
             'Madaxweyne Xasan Sheekh Maxamuud ayaa maanta Muqdisho ka hadlay doorashooyinka.', 'Siyaasadda',
             en=('President Hassan Sheikh Mohamud holds a press conference in Mogadishu', 'President Hassan Sheikh Mohamud spoke in Mogadishu about the elections.'))
c1 = [C('File:William Ruto 2023.jpg', 'William Ruto 2023', 'CC BY 4.0', 'Kenya State House', desc='Kenyan President William Ruto'),
      C('reuters-hsm', 'Hassan Sheikh Mohamud speaks', 'CC BY 4.0', 'REUTERS/Feisal Omar', page='https://www.reuters.com/pictures/hsm'),
      C('File:Hassan Sheikh Mohamud 2022.jpg', 'Hassan Sheikh Mohamud 2022', 'CC BY-SA 4.0', 'Villa Somalia staff', width=2000, date='2022-06-09',
        desc='President Hassan Sheikh Mohamud in Mogadishu')]
S, r, b = best(n1, c1)
check('1 Somali politics: picks the President, in Mogadishu', b and b['ref'] == 'File:Hassan Sheikh Mohamud 2022.jpg', str(b and b['ref']))
check('1 Somali politics: rejects the wrong person', 'wrong person' in why(r, 'File:William Ruto 2023.jpg'), why(r, 'File:William Ruto 2023.jpg'))
check('1 Somali politics: rejects the agency photo', 'news-agency' in why(r, 'reuters-hsm'), why(r, 'reuters-hsm'))
check('1 Somali spellings are understood (Xasan Sheekh -> Hassan Sheikh, Muqdisho -> Mogadishu)',
      'hassan sheikh mohamud' in S['people'] and 'mogadishu' in S['places'], json.dumps(S))
IS.attach(n1['id'], b, 'Madaxweyne Xasan Sheekh Maxamuud')

# 2. International political news: Donald Trump
n2 = article('t2-trump-go-aan-cusub', 'Trump oo saxiixay amar cusub oo ku saabsan ganacsiga', 'Madaxweyne Donald Trump ayaa saxiixay amar cusub.', 'Adduunka',
             'world', en=('Trump signs a new trade order', 'President Donald Trump signed a new order on trade in Washington.'))
c2 = [C('File:Joe Biden presidential portrait.jpg', 'Joe Biden presidential portrait', 'Public domain', 'White House', provider='commons', desc='Official portrait of Joe Biden'),
      C('trump-official', 'President Donald J. Trump official portrait', 'Public domain', 'The White House', provider='official', date='2025-01-20',
        page='https://www.whitehouse.gov/administration/donald-j-trump/')]
S, r, b = best(n2, c2)
check('2 International politics: picks Donald Trump (official, public domain)', b and b['ref'] == 'trump-official', str(b and b['ref']))
check('2 International politics: rejects Joe Biden', 'wrong person' in why(r, 'File:Joe Biden presidential portrait.jpg'))
rec2 = IS.record({'image': 'x', 'imageRights': {'sourceType': 'official', 'source': 'The White House', 'pageUrl': b['pageUrl'], 'license': 'Public domain', 'photographer': 'The White House'}})
check('2 public-domain official photo with a source page is VERIFIED', rec2['status'] == 'VERIFIED', rec2['status'])

# 3. Security news: an operation in Lower Shabelle
n3 = article('t3-howlgal-shabeellaha-hoose', 'Ciidamada xoogga dalka oo howlgal ka fuliyay Shabeellaha Hoose',
             'Ciidamada Xoogga Dalka ayaa howlgal ka sameeyay deegaanno ka tirsan gobolka.', 'Amniga',
             en=('Somali army carries out an operation in Lower Shabelle', 'The Somali National Army carried out an operation in Lower Shabelle, Somalia.'))
c3 = [C('openverse:sna', 'Somali National Army soldiers on patrol in Lower Shabelle, Somalia', 'CC0', 'AMISOM Public Information', provider='openverse',
        page='https://www.flickr.com/photos/amisom/1', official=True, sourceType='official'),
      C('openverse:syria', 'Syrian army soldiers in Damascus, Syria', 'CC BY 2.0', 'someone', provider='openverse', page='https://www.flickr.com/photos/x/2'),
      C('openverse:nc', 'Somali National Army soldiers Somalia', 'CC BY-NC 2.0', 'ISN', provider='openverse', page='https://www.flickr.com/photos/x/3')]
S, r, b = best(n3, c3)
check('3 Security: picks the Somali army photo from the official AMISOM account', b and b['ref'] == 'openverse:sna', str(b and b['ref']))
check('3 Security: rejects the non-commercial licence', 'licence does not allow' in why(r, 'openverse:nc'), why(r, 'openverse:nc'))
check('3 Security: rejects the wrong country', why(r, 'openverse:syria') != '', why(r, 'openverse:syria'))

# 4b. Owner's rule of 29 Nov 2026: never a photo of another player. A Palmeiras story with no named person must not get
# a Neymar photo because its file name says "Copa Libertadores" (a competition is not a person)
check('4b "Copa Libertadores" is not a person name', not IS.is_person_name('copa libertadores'))
n4b = article('t4b-palmeiras', 'Palmeiras oo 1-0 kaga adkaatay Estudiantes Copa Libertadores', 'Palmeiras ayaa kaga adkaatay Estudiantes.',
              'Ciyaaraha', 'sports', en=('Palmeiras beat Estudiantes 1-0 in the Copa Libertadores', 'Palmeiras beat Estudiantes 1-0 in Montevideo.'))
c4b = [C('File:Neymar Santos Copa Libertadores 2011.jpg', 'Neymar Santos Copa Libertadores 2011', 'CC BY 2.0', 'someone', desc='Neymar playing for Santos in the Copa Libertadores')]
S, r, b = best(n4b, c4b)
check('4b Sports: rejects a photo of another player (Neymar) for a team story', b is None and why(r, c4b[0]['ref']) != '', why(r, c4b[0]['ref']))

# 4. Sports news: a football match
n4 = article('t4-arsenal-chelsea', 'Arsenal oo 2-1 kaga adkaatay Chelsea', 'Arsenal ayaa garoonka Emirates Stadium kaga adkaatay Chelsea kulan Premier League.',
             'Ciyaaraha', 'sports', en=('Arsenal beat Chelsea 2-1', 'Arsenal beat Chelsea 2-1 at the Emirates Stadium in the Premier League.'))
c4 = [C('unsplash:ball', 'soccer ball on grass', 'Unsplash License', 'A. Photographer', provider='unsplash', page='https://unsplash.com/photos/ball'),
      C('File:Emirates Stadium Arsenal v Chelsea.jpg', 'Emirates Stadium Arsenal v Chelsea', 'CC BY-SA 2.0', 'Ronnie Macdonald', desc='Arsenal v Chelsea at the Emirates Stadium, London')]
S, r, b = best(n4, c4)
check('4 Sports: picks the photo of the two teams and the stadium, not the generic stock ball', b and b['ref'] == 'File:Emirates Stadium Arsenal v Chelsea.jpg', str(b and b['ref']))

# 5. Business news: Ethiopian Airlines
n5 = article('t5-ethiopian-airlines-duulimaad-cusub', 'Ethiopian Airlines oo duulimaad cusub u furtay Muqdisho', 'Shirkadda Ethiopian Airlines ayaa ka shaqeyn doonta Addis Ababa ilaa Muqdisho.',
             'Dhaqaalaha', en=('Ethiopian Airlines opens a new route to Mogadishu', 'Ethiopian Airlines will fly from Addis Ababa to Mogadishu.'))
c5 = [C('File:Kenya Airways Boeing 787 at Nairobi.jpg', 'Kenya Airways Boeing 787 at Nairobi, Kenya', 'CC BY-SA 4.0', 'Spotter'),
      C('File:Ethiopian Airlines Boeing 787 Addis Ababa.jpg', 'Ethiopian Airlines Boeing 787 at Addis Ababa Bole', 'CC BY-SA 4.0', 'Spotter2')]
S, r, b = best(n5, c5)
check('5 Business: picks the Ethiopian Airlines plane', b and b['ref'] == 'File:Ethiopian Airlines Boeing 787 Addis Ababa.jpg', str(b and b['ref']))
check('5 Business: rejects the other airline in another country', why(r, 'File:Kenya Airways Boeing 787 at Nairobi.jpg') != '')

# 6. Breaking news without a usable photo -> not published (no image, no publication), never an AI picture
n6 = article('t6-qarax-muqdisho', 'DEGDEG: Qarax ka dhacay Muqdisho', 'Qarax ayaa maanta ka dhacay magaalada Muqdisho.', 'Amniga', breaking=True,
             en=('BREAKING: Explosion in Mogadishu', 'An explosion hit Mogadishu today.'))
c6 = [C('afp-blast', 'Explosion in Mogadishu', 'CC BY 4.0', 'AFP', page='https://www.afp.com/en/photo/1'),
      C('File:Mogadishu skyline 2012.jpg', 'Mogadishu skyline 2012', 'CC BY 2.0', None, date='2012-01-01')]
S, r, b = best(n6, c6)
check('6 Breaking: no candidate passes (agency photo; photo without the author its licence needs)', b is None, str(b and b['ref']))
IS.fallback(n6['id'], 'sawir dhab ah oo qaraxa ah lama helin')
_, x6 = IS.load(n6['id'])
check('6 Breaking: no category graphic, kept as a draft in Sugaya sawir', not x6.get('image') and not x6.get('imageKind') and x6.get('published') is False
      and x6.get('imagePending') is True and x6.get('imageNote'), json.dumps({k: x6.get(k) for k in ('image', 'imageKind', 'published')}))

# 7. Technology news
n7 = article('t7-iphone-cusub', 'Apple oo soo bandhigtay iPhone cusub', 'Shirkadda Apple ayaa soo bandhigtay iPhone cusub.', 'Teknolojiyadda', 'world',
             en=('Apple unveils a new iPhone', 'Apple unveiled a new iPhone with a faster chip.'))
c7 = [C('pexels:samsung', 'Samsung Galaxy phone on a table', 'Pexels License', 'P. One', provider='pexels', page='https://www.pexels.com/photo/1'),
      C('File:Apple iPhone 17 Pro.jpg', 'Apple iPhone 17 Pro', 'CC BY-SA 4.0', 'Tech Writer', date='2026-09-12', desc='The Apple iPhone 17 Pro smartphone')]
S, r, b = best(n7, c7, keywords=['apple', 'iphone'])
check('7 Technology: picks the actual product', b and b['ref'] == 'File:Apple iPhone 17 Pro.jpg', str(b and b['ref']))
check('7 Technology: rejects the other brand (weak relevance)', why(r, 'pexels:samsung') != '', why(r, 'pexels:samsung'))

# 8. A specific individual: Abiy Ahmed
n8 = article('t8-abiy-axmed', 'Ra\'iisul Wasaare Abiy Axmed oo booqday Jabuuti', 'Ra\'iisul Wasaaraha Itoobiya Abiy Axmed ayaa gaaray Jabuuti.', 'Siyaasadda',
             en=('Prime Minister Abiy Ahmed visits Djibouti', 'Ethiopian Prime Minister Abiy Ahmed arrived in Djibouti.'))
c8 = [C('File:Abiy Ahmed small.jpg', 'Abiy Ahmed', 'CC BY 4.0', 'Office of the PM', width=500),
      C('File:Abiy Ahmed 2024.jpg', 'Prime Minister Abiy Ahmed in 2024', 'CC BY 4.0', 'Office of the PM', width=1800, date='2024-03-02')]
S, r, b = best(n8, c8)
check('8 Person: picks the right person in good quality', b and b['ref'] == 'File:Abiy Ahmed 2024.jpg', str(b and b['ref']))
check('8 Person: rejects the photo that is too small', 'too small' in why(r, 'File:Abiy Ahmed small.jpg'), why(r, 'File:Abiy Ahmed small.jpg'))

# 9. A specific city: Hargeisa
n9 = article('t9-hargeysa-garoon', 'Hargeysa oo laga furay waddo cusub oo garoonka diyaaradaha', 'Waddo cusub ayaa laga furay magaalada Hargeysa.', 'Bulshada',
             en=('New road opens to the airport in Hargeisa', 'A new road to the airport opened in Hargeisa.'))
c9 = [C('File:Aden Adde International Airport Mogadishu.jpg', 'Aden Adde International Airport, Mogadishu', 'CC BY-SA 3.0', 'A'),
      C('File:Hargeisa Egal International Airport.jpg', 'Egal International Airport, Hargeisa', 'CC BY-SA 3.0', 'B')]
S, r, b = best(n9, c9)
check('9 City: picks Hargeisa, rejects Mogadishu', b and b['ref'] == 'File:Hargeisa Egal International Airport.jpg' and 'wrong location' in why(r, 'File:Aden Adde International Airport Mogadishu.jpg'),
      why(r, 'File:Aden Adde International Airport Mogadishu.jpg'))

# 10. No suitable image at all
n10 = article('t10-tuulo-yar', 'Beelaha tuulada Ceel-Garas oo heshiis nabadeed gaaray', 'Odayaasha beelaha ayaa heshiis gaaray.', 'Bulshada')
S, r, b = best(n10, [])
check('10 No image: nothing found', b is None)
IS.fallback(n10['id'])
_, x10 = IS.load(n10['id'])
check('10 No image: not published, no category graphic, no invented source or licence', not x10.get('image') and not x10.get('imageSourceUrl')
      and x10.get('published') is False and x10.get('imagePending') is True and IS.record(x10) is None)

# ---- reuse prevention, near-identical copies, unique names
_, x1 = IS.load(n1['id'])
check('reuse: photo saved under a new, article-specific file name', x1['image'].startswith('img/news/t1-madaxweyne-xasan-sheekh-muqdisho-') and os.path.isfile(os.path.join(tmp, x1['image'])), x1['image'])
check('record: source, page, photographer, licence, retrieval date and hash are kept', all(x1['imageRights'].get(k) for k in ('source', 'pageUrl', 'directUrl', 'photographer', 'license', 'licenseUrl', 'retrievedAt', 'sha256', 'dhash')))
check('record: CC BY-SA with an author = ATTRIBUTION REQUIRED (never VERIFIED)', IS.record(x1)['status'] == 'ATTRIBUTION_REQUIRED', IS.record(x1)['status'])
n11 = article('t11-ganacsi-kale', 'Suuqa Bakaaraha oo qiimuhu kor u kacay', 'Qiimaha cuntada ayaa kor u kacay.', 'Dhaqaalaha')
same = dict(c1[2])
try:
    IS.attach(n11['id'], same, 'x')
    check('reuse: the same photo is refused for an unrelated story', False)
except ValueError as e:
    check('reuse: the same photo is refused for an unrelated story', 'already used by t1-madaxweyne' in str(e), str(e))
# a resized, re-encoded copy from another address
copy_url = 'https://other.example/copy.jpg'
Image.open(PICS[same['directUrl']]).resize((1280, 720)).save(os.path.join(tmp, 'copy.jpg'), quality=70)
PICS[copy_url] = os.path.join(tmp, 'copy.jpg')
try:
    IS.attach(n11['id'], dict(same, directUrl=copy_url, pageUrl='https://commons.wikimedia.org/wiki/File:Copy.jpg'), 'x')
    check('reuse: a resized copy of the same picture is refused', False)
except ValueError as e:
    check('reuse: a resized copy of the same picture is refused', 'near-identical' in str(e) or 'same file' in str(e), str(e))
n12 = article('t12-madaxweyne-safar', 'Madaxweyne Xasan Sheekh Maxamuud oo u ambabaxay Turkiga', 'Madaxweyne Xasan Sheekh ayaa Muqdisho ka ambabaxay.', 'Siyaasadda',
              en=('President Hassan Sheikh Mohamud leaves for Turkey', 'President Hassan Sheikh Mohamud left Mogadishu for Turkey.'))
IS.attach(n12['id'], same, 'Madaxweyne Xasan Sheekh', continuing=(n1['id'],))
_, x12 = IS.load(n12['id'])
check('reuse: allowed only for the same continuing story (--continuing)', x12['image'] != x1['image'] and x12['imageRights'].get('continuing') == [n1['id']])
# replacing a photo: new name, the old file is removed, history kept
old = x12['image']
alt_c = C('File:Hassan Sheikh Mohamud Ankara 2026.jpg', 'Hassan Sheikh Mohamud in Ankara, Turkey', 'CC BY 4.0', 'Presidency of Turkey', date='2026-11-21')
IS.attach(n12['id'], alt_c, 'Madaxweyne Xasan Sheekh oo Ankara jooga')
_, x12 = IS.load(n12['id'])
check('replace: new file name (no cache can show the old photo), old file deleted, history kept',
      x12['image'] != old and not os.path.exists(os.path.join(tmp, old)) and x12['imageRights']['history'][-1]['image'] == old)

# ---- licence status rules
R = lambda **k: IS.record(dict({'image': 'img/news/a.jpg'}, **k))
check('status: CC BY without author -> LICENSE UNCLEAR', R(imageLicense='CC BY 4.0', imageSourceUrl='https://commons.wikimedia.org/wiki/File:A.jpg')['status'] == 'LICENSE_UNCLEAR')
check('status: CC0 with page -> VERIFIED', R(imageLicense='CC0', imageSourceUrl='https://commons.wikimedia.org/wiki/File:A.jpg')['status'] == 'VERIFIED')
check('status: licence without a source page -> LICENSE UNCLEAR', R(imageLicense='CC0', imageCredit='X')['status'] == 'LICENSE_UNCLEAR')
check('status: CC BY-ND -> LICENSE UNCLEAR (no changes allowed)', R(imageLicense='CC BY-ND 4.0', imageCredit='A / Flickr', imageSourceUrl='https://www.flickr.com/p/1')['status'] == 'LICENSE_UNCLEAR')
check('status: Getty credit -> LICENSE UNCLEAR', R(imageLicense='CC BY 4.0', imageCredit='Getty Images', imageSourceUrl='https://www.gettyimages.com/x')['status'] == 'LICENSE_UNCLEAR')
check('status: admin upload without confirmed rights -> EDITOR UPLOAD', R(by='admin')['status'] == 'EDITOR_UPLOAD')
check('status: admin own photo with rights confirmed -> VERIFIED', R(by='admin', imageRights={'sourceType': 'editor', 'license': 'Wartabiye TV', 'rightsConfirmedBy': 'owner'})['status'] == 'VERIFIED')
check('status: AI illustration is never a photo', R(imageKind='ai-illustration', imageRights={'sourceType': 'ai'})['status'] == 'AI_ILLUSTRATION')
leg = R(imageCredit='Partynia / Wikimedia Commons', imageLicense='CC BY 4.0', imageSourceUrl='https://commons.wikimedia.org/wiki/File:BMW_Open.jpg')
check('older articles: photographer and source read from the credit, not invented', leg.get('photographer') == 'Partynia' and leg['source'] == 'Wikimedia Commons' and leg['status'] == 'ATTRIBUTION_REQUIRED')
check('public credit: only source, photographer, licence, link and status reach readers', set(IS.public(IS.record(x1))) <= set(IS.PUBLIC_KEYS) and 'matchScore' not in IS.public(IS.record(x1)))
check('visible credit text', IS.record(x1)['attribution'] == 'Photo: Wikimedia Commons | Photographer: Villa Somalia staff | License: CC BY-SA 4.0', IS.record(x1)['attribution'])

# ---- drafts: only a story the task has just written is published by the image step
from datetime import datetime as _dt, timedelta as _td
fresh = (_dt.now(IS.EAT) - _td(hours=2)).replace(microsecond=0).isoformat()
for nid, date, held, want in (('t14-new-draft', fresh, None, False), ('t15-old-draft', '2026-11-10T10:00:00+03:00', None, False),
                              ('t16-held-draft', fresh, 'publish-check', False)):
    d = article(nid, 'War sugaya sawir', 'Qoraal.', 'Bulshada', date=date)
    d.update({'published': False, 'imagePending': True}, **({'heldBy': held} if held else {}))
    IS.save(os.path.join(IS.NEWS, nid + '.json'), d)
    IS.fallback(nid)
    _, x = IS.load(nid)
    check(f'draft {nid}: no photo = stays a draft in Sugaya sawir (no category graphic)',
          (x.get('published') is not False) == want and not x.get('image') and x.get('imagePending') is True and x.get('heldBy') == held, str(x.get('published')))

# ---- fixes of 20 Nov (evening): multi-person stories, Openverse tags, Commons curid links
check('two Commons pages with ?curid= are different photos', IS.norm_url('https://commons.wikimedia.org/w/index.php?curid=1') != IS.norm_url('https://commons.wikimedia.org/w/index.php?curid=2'))
check('tracking parameters do not make a photo look new', IS.norm_url('https://www.flickr.com/photos/a/1?utm_source=x') == IS.norm_url('https://www.flickr.com/photos/a/1'))
m1 = article('t17-two-people', 'Inter: Lautaro Martínez oo diyaar ah, Cristian Chivu ayaa sheegay', 'Tababare Cristian Chivu iyo Lautaro Martínez.', 'Ciyaaraha', section='sports',
             en=('Inter: Lautaro Martínez ready, says Cristian Chivu', 'Coach Cristian Chivu said Lautaro Martínez is fit.'))
_, rk = IS.rank(m1, [C('File:Lautaro Martinez 2025.jpg', 'Lautaro Martinez 2025', 'CC0', 'A. Papaccio', width=1300, date='2025-03-01')], (), 'illustrative')
check('a photo of ONE of the named people of a story is accepted', rk[0]['score'] is not None, '; '.join(rk[0]['rejected']))
_, rk = IS.rank(m1, [C('openverse:tagged', '2013_09_07_Village_Restaurant_Attack_003', 'CC0', 'AMISOM Public Information', provider='openverse', width=1024, tags='lautaro martinez cristian chivu')], (), 'illustrative')
check('Openverse: a name only in the tags is not the person (album tags)', rk[0]['score'] is None)
# newest right photo first (owner, 31 Dec 2026: "sawirkiisa saxda ... new version ah")
_, rk = IS.rank(m1, [C('File:Lautaro Martinez 2019.jpg', 'Lautaro Martinez 2019', 'CC0', 'A. Papaccio', width=1300, date='2019-05-01'),
                     C('File:Lautaro Martinez Nov 2026.jpg', 'Lautaro Martinez Nov 2026', 'CC0', 'B. Rossi', width=1300, date='2026-11-20')], (), 'illustrative')
check('newest correct photo goes first', rk[0]['ref'] == 'File:Lautaro Martinez Nov 2026.jpg' and rk[1]['score'] is not None, str([(x['ref'], x['score']) for x in rk]))
check('freshness in days: last month beats last January', IS._age_days('2026-12-01', '2026-12-31') == 30 and IS._age_days('2026-01-05', '2026-12-31') == 360)
_, rk = IS.rank(m1, [C('File:Lautaro Martinez 2026.jpg', 'Lautaro Martinez 2026', 'CC0', 'A. Papaccio', width=1300, date='2026-12-01'),
                     C('File:Cristian Chivu 2025.jpg', 'Wrong man 2026', 'CC0', 'X', width=1300, date='2026-12-30')], (), 'illustrative')
check('a newer photo of the wrong subject never jumps ahead', rk[0]['ref'] == 'File:Lautaro Martinez 2026.jpg' or rk[1]['score'] is None)

# ---- the old "category-graphic" setting can no longer publish a story without a photo
json.dump({'noPhoto': 'category-graphic'}, open(IS.SETTINGS, 'w'))
n13 = article('t13-hold', 'War kale', 'Qoraal.', 'Siyaasadda')
IS.fallback(n13['id'])
_, x13 = IS.load(n13['id'])
check('old setting "category-graphic" is ignored: the story waits in Sugaya sawir', x13.get('imagePending') is True and x13.get('published') is False and not x13.get('image'))
os.remove(IS.SETTINGS)

# ---- image validation (no broken links, no empty image fields, no category graphic as a featured image)
def _f(rel, data):
    with open(os.path.join(tmp, rel), 'wb') as fh:
        fh.write(data)
    return rel
_f('img/news/empty.jpg', b'')
_f('img/news/html.jpg', b'<html>' + b'x' * 4000)
check('valid: a real downloaded photo passes', IS.image_problem(x1, tmp) is None, str(IS.image_problem(x1, tmp)))
for label, art in (('empty image field', {'image': ''}), ('missing field', {}), ('remote link', {'image': 'https://example.com/a.jpg'}),
                   ('category graphic', {'image': 'img/category/amniga.jpg', 'imageKind': 'category'}),
                   ('missing file', {'image': 'img/news/nothing-here.jpg'}), ('empty file', {'image': 'img/news/empty.jpg'}),
                   ('not a picture', {'image': 'img/news/html.jpg'}), ('not under img/', {'image': 'data/news.json'})):
    check(f'invalid image refused: {label}', IS.image_problem(art, tmp) is not None)

# ---- enforce: published stories without a valid photo get one (certain match) or are held for manual review
_rank0, _gather0 = IS.rank, IS.gather
e1 = article('t20-cat-published', 'Madaxweyne Hassan Sheikh Mohamud oo gaaray Nairobi', 'Madaxweyne Hassan Sheikh Mohamud ayaa gaaray Nairobi.', 'Siyaasadda',
             en=('President Hassan Sheikh Mohamud arrives in Nairobi', 'President Hassan Sheikh Mohamud arrived in Nairobi.'))
e1.update({'published': True, 'image': 'img/category/siyaasadda.jpg', 'imageKind': 'category', 'imageCredit': 'Wartabiye TV'})
IS.save(os.path.join(IS.NEWS, e1['id'] + '.json'), e1)
e2 = article('t21-noimg-published', 'Tuulo yar oo roob helay', 'Roob ayaa ka da\'ay tuulada.', 'Bulshada')
e2.update({'published': True, 'image': 'img/news/empty.jpg'})
IS.save(os.path.join(IS.NEWS, e2['id'] + '.json'), e2)
e3 = article('t22-admin-ok', 'War maamulka', 'Qoraal.', 'Siyaasadda')
shutil.copy(os.path.join(tmp, x1['image']), os.path.join(tmp, 'img/news/t22-admin-ok-own.jpg'))
IS.save(os.path.join(IS.NEWS, e3['id'] + '.json'), dict(e3, published=True, by='admin', image='img/news/t22-admin-ok-own.jpg'))
ok_pic = C('File:Hassan Sheikh Mohamud in Nairobi 2025.jpg', 'Hassan Sheikh Mohamud in Nairobi 2025', 'CC BY 4.0', 'Villa Somalia', width=1600, date='2025-05-01')
IS.gather = lambda S, qs, providers=None: [dict(ok_pic)] if 'hassan sheikh mohamud' in ' '.join(S.get('people') or []).lower() else []
r = IS.enforce(search=True, limit=10, budget=60)
_, y1 = IS.load(e1['id']); _, y2 = IS.load(e2['id']); _, y3 = IS.load(e3['id'])
check('enforce: a category-graphic story gets a certain photo and stays published', e1['id'] in r['fixed'] and y1.get('published') is True
      and y1['image'].startswith('img/news/t20-') and IS.image_problem(y1, tmp) is None, json.dumps(r))
check('enforce: a story with a broken photo and no match is held for manual review', e2['id'] in r['held'] and y2.get('published') is False
      and y2.get('imagePending') is True and y2.get('heldBy') == 'image-rule' and not y2.get('image') and 'xeerka sawirka' in y2.get('imageNote', ''), json.dumps(y2, ensure_ascii=False)[:300])
check('enforce: a valid published story is not touched', y3.get('published') is True and y3['image'] == 'img/news/t22-admin-ok-own.jpg')
check('enforce: the search time is kept on a held story', bool((y2.get('imageRights') or {}).get('enforceTriedAt')))
pic2 = C('File:Ceel Garas village 2024.jpg', 'Ceel Garas village 2024', 'CC0', 'A. B.', width=1600)
_pick0, calls = IS._pick_certain, []
IS._pick_certain = lambda n: calls.append(n['id']) or ((dict(pic2, score=0.9), 'Ceel Garas') if n['id'] == e2['id'] else None)
r2 = IS.enforce(search=True)
check('enforce: a held story is not searched again before its next window', e2['id'] not in calls and e2['id'] not in r2['held'] + r2['fixed'])
y2['imageRights'] = {}
IS.save(os.path.join(IS.NEWS, e2['id'] + '.json'), y2)
r3 = IS.enforce(search=True)
_, y2b = IS.load(e2['id'])
check('enforce: a held story is published again once a certain photo is found', e2['id'] in r3['fixed'] and y2b.get('published') is True
      and not y2b.get('heldBy') and not y2b.get('imagePending') and IS.image_problem(y2b, tmp) is None, json.dumps(r3))
IS._pick_certain, IS.gather = _pick0, _gather0
e4 = article('t23-nosearch', 'War kale oo sawir la\'aan ah', 'Qoraal.', 'Bulshada')
IS.save(os.path.join(IS.NEWS, e4['id'] + '.json'), dict(e4, published=True, image='img/category/bulshada.jpg', imageKind='category'))
r4 = IS.enforce(search=False)
_, y4 = IS.load(e4['id'])
check('enforce --no-search: holds without searching', e4['id'] in r4['held'] and y4.get('published') is False and not y4.get('image'))
reg = IS.build_registry()
uses = {u['article'] for e in reg['images'].values() for u in e['uses']}
check('registry: every photo and every use is recorded', {n1['id'], n12['id']} <= uses)
check('registry: the replaced photo of t12 is remembered as an earlier use', any(u['article'] == n12['id'] and not u.get('current') for e in reg['images'].values() for u in e['uses']))

# ---- no article ever gets another article's photo
imgs = {}
for a in IS.articles():
    im = a.get('image')
    if im and not im.startswith('img/category/'):
        check(f'own photo: {a["id"]}', im not in imgs and os.path.basename(im).startswith(a['id']), f'{im} also {imgs.get(im)}')
        imgs[im] = a['id']

# ---- Wartabiye TV story card (8 Dec 2026): no verified photo -> the story's own card, publishable, never a person's photo
card = {'id': 'x', 'image': 'img/news/x-card-1.jpg', 'imageKind': 'story-card', 'imageCredit': 'Wartabiye TV', 'imageLicense': 'Wartabiye TV'}
check('story card gets status STORY_CARD', IS.record(card)['status'] == 'STORY_CARD' and 'STORY_CARD' in IS.PUBLISHABLE_AUTO)
check('story card is credited to Wartabiye TV only', IS.record(card).get('source') == 'Wartabiye TV' and not IS.record(card).get('photographer'))
d = {'imagePending': True, 'published': False}
check('card backlog: a draft waiting only for its photo', IS._card_backlog_ok(d))
check('card backlog: never a draft held for another reason', not IS._card_backlog_ok(dict(d, heldBy='quarantine'))
      and not IS._card_backlog_ok(dict(d, attributionNote='x')) and not IS._card_backlog_ok(dict(d, by='admin')))

# ---- Wartabiye TV logo on photos (14 Dec 2026): stamped only where the licence allows changes, credit kept
lg = os.path.join(tmp, 'logo-test.jpg')
Image.new('RGB', (1600, 900), (200, 200, 200)).save(lg)
before = Image.open(lg).getpixel((1500, 830))
IS.brand(lg, 'JPEG')
after = Image.open(lg).convert('RGB')
check('logo: the badge is drawn in the lower right corner', after.getpixel((1500, 830)) != before and after.getpixel((100, 100)) == before)
check('logo: the photo keeps its size', after.size == (1600, 900))
check('logo: CC BY-SA, CC BY, CC0 and public domain may carry the logo', all(IS.may_brand(IS.licence_info(x)) for x in ('CC BY-SA 4.0', 'CC BY 2.0', 'CC0 1.0', 'Public domain')))
check('logo: never on ND / NC / unknown licences', not any(IS.may_brand(IS.licence_info(x)) for x in ('CC BY-ND 4.0', 'CC BY-NC 2.0', 'some licence', None)))
r1 = json.load(open(os.path.join(IS.NEWS, n1['id'] + '.json')))
# (28 Dec 2026) the file is no longer stamped: the site and the app show the small logo over every photo (site.css .ph.wm)
check('logo: an attached free photo is kept as the source served it (the logo is shown over it, not stamped in)',
      not r1['imageRights'].get('modified') and not IS.public(IS.record(r1)).get('modified') and IS.public(IS.record(r1)).get('photographer'))

# ---- photo plan (14 Dec 2026): an editor-chosen Commons file is downloaded, branded and the waiting story published
pw = article('t30-plan-arsenal', 'Arsenal oo 4-1 ku garaacday Bournemouth', 'Arsenal ayaa guul ka gaartay.', 'Ciyaaraha', section='sports')
pw = dict(pw, published=False, imagePending=True, heldBy='image-rule')
IS.save(os.path.join(IS.NEWS, pw['id'] + '.json'), pw)
gone = article('t31-plan-published', 'War hore loo daabacay', 'x', 'Siyaasadda')
plan_c = C('File:Plan Stadium 2016.jpg', 'Plan Stadium 2016', 'CC0', 'Photo2023', width=1600)
real_cc = IS.commons_candidate
real_cb = IS.commons_batch
IS.commons_batch = lambda params, limit=12: []
IS.commons_candidate = lambda t, wt=None: dict(plan_c) if t == 'File:Plan Stadium 2016.jpg' else None
IS.PLAN = os.path.join(tmp, 'data', 'photo-plan.json')
json.dump({'items': {pw['id']: {'label': 'Emirates Stadium', 'alts': {'en': 'Emirates Stadium, file photo'}, 'titles': ['File:Missing.jpg', 'File:Plan Stadium 2016.jpg']},
                     gone['id']: {'label': 'x', 'titles': ['File:Plan Stadium 2016.jpg']}}}, open(IS.PLAN, 'w'))
done = IS.run_plan(60)
# a choice kept in the article itself (news task: download failed on its machine) is also done by the plan
pw2 = dict(article('t32-plan-in-article', 'Chelsea oo guul gaartay', 'x', 'Ciyaaraha', section='sports'), published=False, imagePending=True,
           imagePlan={'titles': ['File:Plan Stadium B.jpg'], 'alt': 'Stamford Bridge, sawir hore'})
IS.save(os.path.join(IS.NEWS, pw2['id'] + '.json'), pw2)
IS.commons_candidate = lambda t, wt=None: C('File:Plan Stadium B.jpg', 'Plan Stadium B', 'CC0', 'Photo2023', width=1600) if t == 'File:Plan Stadium B.jpg' else None
done2 = IS.run_plan(60)
pa2 = json.load(open(os.path.join(IS.NEWS, pw2['id'] + '.json')))
check('plan: a choice kept in the article is published and the article forgets it', done2 == [pw2['id']] and pa2.get('published') is True and 'imagePlan' not in pa2)
IS.commons_candidate = real_cc
IS.commons_batch = real_cb
pa = json.load(open(os.path.join(IS.NEWS, pw['id'] + '.json')))
check('plan: the waiting story gets the chosen photo and is published', done == [pw['id']] and pa.get('published') is True
      and not pa.get('imagePending') and pa.get('imageAlt') == 'Emirates Stadium, sawir hore')
check('plan: a story that is not waiting is never touched and leaves the plan', json.load(open(IS.PLAN))['items'] == {}
      and not json.load(open(os.path.join(IS.NEWS, gone['id'] + '.json'))).get('image'))

# ---- the real site: every category graphic exists, and the current records build
for slug in set(IS.CATEGORY_GRAPHICS.values()) | {'wartabiye'}:
    check(f'category graphic img/category/{slug}.jpg', os.path.isfile(os.path.join(REAL_ROOT, 'img', 'category', slug + '.jpg'))
          and os.path.isfile(os.path.join(REAL_ROOT, 'img', 'category', 'w480', slug + '.webp')))
IS.root, IS.NEWS = REAL_ROOT, os.path.join(REAL_ROOT, 'data', 'news')
IS.SOURCES = os.path.join(REAL_ROOT, 'data', 'image-sources.json')
bad = [a['id'] for a in IS.articles(include_trash=False) if a.get('image') and IS.record(a)['status'] not in IS.STATUSES]
check('every current article image gets a valid status', not bad, ', '.join(bad[:5]))
falsely = [a['id'] for a in IS.articles(include_trash=False) if a.get('image') and IS.record(a)['status'] == 'VERIFIED'
           and not (IS.licence_info(IS.record(a).get('license')) or {}).get('free')]
check('no current article image is marked VERIFIED without a free licence', not falsely, ', '.join(falsely[:5]))
# rate limits (13 Dec 2026): Retry-After is honoured, otherwise exponential back-off, always capped
check('retry: Retry-After seconds are honoured', 40 <= IS.retry_wait('429', '40', 0, 8) <= 48)
check('retry: exponential back-off without Retry-After', 16 <= IS.retry_wait('503', None, 1, 8) <= 19.2)
check('retry: waits are capped at 60 s', IS.retry_wait('429', '900', 3, 8) <= 72)
check('wikipedia lead photo only for exact names', 'wikipedia' in IS.PROVIDERS)
# a place is matched on its FULL name (14 Dec 2026: "South West State" took "A South West View of the City of New York")
_g, _r = IS.gather, IS.rank
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:A South West View of the City of New York.jpg', 'title': 'A South West View of the City of New York, in North America', 'alt': ''}]
IS.rank = lambda n, c, *a, **k: ({}, [dict(x, rejected=[], score=0.9) for x in c])
_sw = {'id': 'x', 'title': 'Koonfur Galbeed', 'category': 'Siyaasadda', 'section': 'somalia', 'en': {'title': '56 MPs from South West State ask for an inquiry'}}
check('place photo: "South West State" never takes a South West view of New York', IS._pick_subject(_sw) is None)
# 15 Dec 2026 (21 drafts waited): the headline's person is searched first, the first-named person wins, and a story
# without a person in its headline takes a photo whose own title names its organisation AND its place
IS.rank = lambda n, c, *a, **k: (IS.subjects(n), [dict(x, rejected=[], score=x.get('s', 0.9)) for x in c])
_ks = {'id': 'k', 'title': 'Atalanta oo 3-0 ku garaacday Genoa, Kessié oo dhaawac ku dhammeeyay kulanka', 'category': 'Ciyaaraha',
       'section': 'sports', 'en': {'title': 'Atalanta beat Genoa 3-0 as Kessié limps off injured'},
       'imageHints': {'people': ['Nikola Krstović', 'Eljif Elmas', 'Franck Kessié'], 'orgs': ['Atalanta BC']}}
check('people: the person in the headline is searched first', IS.queries_for(IS.subjects(_ks))[0] == 'franck kessie')
IS.gather = lambda S, qs, prov=None: [
    {'ref': 'File:Massimiliano Allegri 2012.jpg', 'title': 'Massimiliano Allegri football coach', 's': 0.9},
    {'ref': 'File:Diletta Leotta 2024.jpg', 'title': 'Diletta Leotta DAZN football presenter', 's': 0.75}]
_dl = {'id': 'd', 'title': 'Diletta Leotta oo ugu jawaabtay Allegri', 'category': 'Ciyaaraha', 'section': 'sports',
       'en': {'title': 'Diletta Leotta responds to Allegri'}, 'imageHints': {'people': ['Diletta Leotta', 'Massimiliano Allegri']}}
_p = IS._pick_certain(_dl)
check('people: the first person of the headline wins over a better-scoring second one', _p and _p[0]['ref'] == 'File:Diletta Leotta 2024.jpg')
IS.gather = lambda S, qs, prov=None: [
    {'ref': 'File:Logo of Baidoa.jpg', 'title': 'AMISOM logo Baidoa', 's': 0.95},
    {'ref': 'File:Baidoa street.jpg', 'title': 'Baidoa street', 's': 0.9},
    {'ref': 'openverse:a', 'title': 'AMISOM Baidoa Advance Day2 14', 's': 0.9}]
_au = {'id': 'a', 'title': 'AUSSOM oo ciidamadeeda Baydhabo ku amartay feejignaan', 'category': 'Amniga', 'section': 'somalia', 'country': 'so',
       'en': {'title': 'AUSSOM orders its troops in Baidoa to raise security alertness'}, 'imageHints': {'places': ['Baidoa'], 'orgs': ['AUSSOM', 'AMISOM']}}
_p = IS._pick_certain(_au)
check('org + place: "AMISOM Baidoa ..." for an AUSSOM-in-Baidoa story, never the logo or a street alone',
      _p and _p[0]['ref'] == 'openverse:a' and _p[1] == 'AMISOM, Baidoa', str(_p and _p[1]))
_sp = dict(_au, section='sports', category='Ciyaaraha')
check('org + place: never for a sports story', IS._pick_certain(_sp) is None)
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:Baidoa view.jpg', 'title': 'Baidoa city view', 's': 0.9}]
check('org + place: a place alone is never enough', IS._pick_certain(_au) is None)
# 29 Dec 2026: Somali headlines name officials by their first name after their office ("Ra'iisul Wasaare Xamsa")
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:Hamza Abdi Barre (15-06-2022) (cropped).jpg', 'title': 'Hamza Abdi Barre (15-06-2022) (cropped)', 's': 0.93}]
_hz = {'id': 'hz', 'title': "Muqdisho: Ra'iisul Wasaare Xamsa oo soo dhoweeyey fiisaha Shiinaha", 'category': 'Siyaasadda', 'section': 'somalia', 'country': 'so',
       'en': {'title': 'Mogadishu: Prime Minister Hamza welcomes Chinese visas'}, 'imageHints': {'people': ['Hamza Abdi Barre'], 'places': ['Mogadishu']}}
_p = IS._pick_certain(_hz)
check('first name: "Prime Minister Hamza" names Hamza Abdi Barre', _p and _p[0]['ref'].startswith('File:Hamza Abdi Barre'), str(_p))
IS.gather = lambda S, qs, prov=None: [
    {'ref': 'File:Reer Darawiish SSC representatives with Somalia prime minister Hamza Barre.jpg', 'title': 'Reer Darawiish SSC representatives with Somalia prime minister Hamza Barre', 's': 0.95},
    {'ref': 'File:Hamza Abdi Barre (15-06-2022) (cropped).jpg', 'title': 'Hamza Abdi Barre (15-06-2022) (cropped)', 's': 0.93}]
_p = IS._pick_certain(_hz)
check('portrait: the person\'s own photo wins over a photo of him at another meeting', _p and _p[0]['ref'] == 'File:Hamza Abdi Barre (15-06-2022) (cropped).jpg', str(_p and _p[0]['ref']))
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:Hamza Abdi Barre (15-06-2022) (cropped).jpg', 'title': 'Hamza Abdi Barre (15-06-2022) (cropped)', 's': 0.93}]
_hz2 = dict(_hz, title='Muqdisho: Xamsa oo soo dhoweeyey fiisaha', en={'title': 'Mogadishu: Hamza welcomes Chinese visas'})
check('first name: without the office word it is not enough', IS._pick_certain(_hz2) is None)
_hz3 = dict(_hz, imageHints={'people': ['Hamza Abdi Barre', 'Hamza Yusuf Ali'], 'places': ['Mogadishu']})
check('first name: not when another person of the story has the same first name', IS._pick_certain(_hz3) is None)
check('names: the parts of a name must come in order ("Thomas Frank" is not "Frank Thomas")',
      not IS._has(IS.fold('Frank Thomas, assistant Georgia Bulldogs coach, 1924'), 'thomas frank') and IS._has(IS.fold('Thomas Frank, Brentford head coach'), 'thomas frank'))
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:Max Verstappen 2026.jpg', 'title': 'Max Verstappen Red Bull Formula One driver', 's': 0.9}]
_lb = {'id': 'l', 'title': 'Lambiase oo ku biiraya McLaren', 'category': 'Ciyaaraha', 'section': 'sports',
       'en': {'title': "Lambiase, Verstappen's engineer, to join McLaren"}, 'imageHints': {'people': ['Gianpiero Lambiase', 'Max Verstappen']}}
check("people: never the photo of someone named only as another person's (Verstappen's engineer)", IS._pick_certain(_lb) is None)
IS.gather = lambda S, qs, prov=None: [{'ref': 'File:Ryan Searle 2013.jpg', 'title': 'Ryan Searle 2013', 'categories': 'Major League Baseball players; Baseball pitchers', 's': 0.9}]
_rs = {'id': 'r', 'title': 'Searle oo garaacay Sykes', 'category': 'Ciyaaraha', 'section': 'sports',
       'en': {'title': 'Ryan Searle beats Tom Sykes in the world darts championship'}, 'imageHints': {'people': ['Ryan Searle']}}
check('people: a namesake from another sport is never taken (darts player, baseball pitcher)', IS._pick_certain(_rs) is None)
_att = IS.attach
_tried = []
def _fake_attach(nid, c, *a, **k):
    _tried.append(c['ref'])
    if c['ref'] == 'A':
        raise ValueError('this picture is already used by another story')
    return {'image': 'img/news/x.jpg', 'published': True}
IS.attach = _fake_attach
IS.ALTERNATES['m'] = [({'ref': 'B'}, 'Jose Mourinho')]
check('rescue: a photo already used by another story is replaced by the next certain photo',
      IS.attach_pick('m', ({'ref': 'A'}, 'Jose Mourinho')).get('published') is True and _tried == ['A', 'B'])
IS.attach = _att
check('captions: a rescued photo has its caption in all ten other languages', sorted(IS.file_alts('X')) == sorted(['en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru']))
check('licence: agency tags Mehr, Tasnim, Fars, Kremlin.ru and YouTube CC-BY are read as their CC licence',
      [IS.commons_licence(w) for w in ('{{Mehr}}', '{{Tasnim|1=x}}', '{{Fars}}', '{{Kremlin.ru}}', '{{YouTube CC-BY|x}}')] == ['CC BY 4.0'] * 4 + ['CC BY 3.0'])
check('licence: a YouTube source tag alone is not a licence', IS.commons_licence('{{YouTube|x}}') is None)
# 21 Dec 2026 (owner: "war dambe i nuu hakado ma rabo"): a sports story whose player has no free photo gets its club's
# ground (Wikidata home venue -> the stadium's own Commons category); never a seat plan or a logo, alternates kept
_f = IS.fetch
def _wd(url, *a, **k):
    if 'titles=Celtic' in url:
        return json.dumps({'entities': {'Q19593': {'claims': {'P115': [{'mainsnak': {'datavalue': {'value': {'id': 'Q207624'}}}}]}}}})
    if 'ids=Q207624' in url:
        return json.dumps({'entities': {'Q207624': {'labels': {'en': {'value': 'Celtic Park'}}, 'claims': {'P373': [{'mainsnak': {'datavalue': {'value': 'Celtic Park'}}}]}}}})
    return json.dumps({'entities': {'-1': {'missing': ''}}})
IS.fetch = _wd
_qs = []
def _vg(S, qs, prov=None):
    _qs.extend(qs)
    return [{'ref': 'File:Celtic Park seating plan.png', 'title': 'Celtic Park seating plan', 'query': 'cat:Celtic Park', 's': 0.9},
            {'ref': 'File:Celtic Park 2023 01.jpg', 'title': 'Celtic Park September 2023 01', 'query': 'cat:Celtic Park', 's': 0.9},
            {'ref': 'File:Inside the ground.jpg', 'title': 'Inside the ground', 'query': 'cat:Celtic Park', 's': 0.9},
            {'ref': 'File:Glasgow street.jpg', 'title': 'Glasgow street', 'query': 'Celtic Park', 's': 0.9}]
IS.gather = _vg
_ce = {'id': 'ce', 'title': 'Celtic oo 3-0 kaga adkaatay Aberdeen', 'category': 'Ciyaaraha', 'section': 'sports',
       'en': {'title': 'Celtic beat Aberdeen 3-0'}, 'imageHints': {'people': ['Camilo Durán'], 'orgs': ['Celtic F.C.']}}
_pk = IS._pick_subject(_ce)
check('venue: a sports story without a player photo gets its club\'s stadium from Wikidata and the stadium\'s category',
      bool(_pk) and _pk[0]['ref'] == 'File:Celtic Park 2023 01.jpg' and _pk[1] == 'Celtic Park' and 'cat:Celtic Park' in _qs, str(_pk))
check('venue: the next stadium photos are kept for when the first is already used',
      [c['ref'] for c, _ in IS.ALTERNATES.get('ce') or []] == ['File:Inside the ground.jpg'], str(IS.ALTERNATES.get('ce')))
_seen = []
_att2 = IS.attach
IS.attach = lambda nid, c, alt, alts=None, *a, **k: _seen.append((alt, alts['en'])) or {'published': True}
IS.attach_pick('ce', _pk)
check('venue: caption "Garoonka <stadium>" in Somali and "<stadium>, file photo" in English',
      _seen == [('Garoonka Celtic Park, sawir hore', 'Celtic Park, file photo')], str(_seen))
IS.attach = _att2
_nh = dict(_ce, imageHints={'people': ['Camilo Durán']})
check('venue: a view of the streets of the stadium\'s district is not the stadium',
      any(w in IS.fold('The (rapidly disappearing) streets of Anfield - geograph').split() for w in IS.NOT_PHOTO + IS.NOT_VENUE))
check('venue: no club and no stadium named: nothing is taken', IS._pick_subject(_nh) is None)
# 21 Dec 2026: a place the news run named but the built-in lists do not know (Burao) is searched in its own category
def _wd2(url, *a, **k):
    if 'titles=Burao' in url:
        return json.dumps({'entities': {'Q1': {'claims': {'P373': [{'mainsnak': {'datavalue': {'value': 'Burao'}}}]}}}})
    return json.dumps({'entities': {'-1': {'missing': ''}}})
IS.fetch = _wd2
_qs.clear()
IS.gather = lambda S, qs, prov=None: _qs.extend(qs) or [
    {'ref': 'File:Flag of Burao.png', 'title': 'Flag of Burao', 'query': 'cat:Burao', 's': 0.9},
    {'ref': 'File:Ahmed Ali.jpg', 'title': 'Ahmed Ali portrait', 'query': 'cat:Burao', 's': 0.9},
    {'ref': 'File:Burco city, Somaliland.jpg', 'title': 'Burco city, Somaliland', 'query': 'cat:Burao', 's': 0.9, 'date': '2024-03-01'}]
_bu = {'id': 'bu', 'title': 'Imaaraadka oo isbitaal ka dhisaya Burco', 'category': 'Caafimaad', 'section': 'somalia',
       'en': {'title': 'UAE to build a hospital in Burco'}, 'imageHints': {'places': ['Burao'], 'orgs': ['Khalifa Foundation']}}
_pk = IS._pick_subject(_bu)
check('place: a place the news run named is searched in its own Commons category; flags and portraits are refused',
      bool(_pk) and _pk[0]['ref'] == 'File:Burco city, Somaliland.jpg' and 'cat:Burao' in _qs, str(_pk))
# 21 Dec 2026: a fresh draft that goes live when its photo is found is dated when it goes live (writtenAt keeps the
# time it was written); a backlog draft over a day old keeps its date, and an already published story is not touched
from datetime import datetime as _dt, timedelta as _td
_w = (_dt.now(IS.EAT) - _td(hours=3)).isoformat(timespec='seconds')
_o = IS._went_live({'publishedAt': _w}, {'published': False, 'imagePending': True, 'publishedAt': _w})
check('went live: a fresh draft gets the time it went live, writtenAt keeps when it was written',
      _o['writtenAt'] == _w and _o['publishedAt'] > _w, str(_o))
_old = (_dt.now(IS.EAT) - _td(days=5)).isoformat(timespec='seconds')
check('went live: a backlog draft from 5 days ago keeps its date',
      IS._went_live({'publishedAt': _old}, {'published': False, 'imagePending': True, 'publishedAt': _old}) == {'publishedAt': _old})
check('went live: an already published story keeps its date',
      IS._went_live({'publishedAt': _w}, {'published': True, 'publishedAt': _w}) == {'publishedAt': _w})
# 22 Dec 2026: the Burco story's next place photos are kept, and a story whose only person photo is a copy of another
# story's photo is given its subject (place) photo instead of waiting all day
check('place: the next place photos are kept for when the first is already used',
      [c['ref'] for c, _ in IS.ALTERNATES.get('bu') or []] == [], str(IS.ALTERNATES.get('bu')))
IS.gather = lambda S, qs, prov=None: [
    {'ref': 'File:Burco city, Somaliland.jpg', 'title': 'Burco city, Somaliland', 'query': 'cat:Burao', 's': 0.9, 'date': '2024-03-01'},
    {'ref': 'File:Burco market street.jpg', 'title': 'Burco city market street', 'query': 'cat:Burao', 's': 0.9, 'date': '2023'}]
_pk = IS._pick_subject(_bu)
check('place: a second good place photo is kept as an alternate',
      _pk and [c['ref'] for c, _ in IS.ALTERNATES.get('bu') or []] == ['File:Burco market street.jpg'], str(IS.ALTERNATES.get('bu')))
_pc, _ps, _att3 = IS._pick_certain, IS._pick_subject, IS.attach
_tried.clear()
IS._pick_certain = lambda n: (IS.ALTERNATES.update({n['id']: []}) or ({'ref': 'A'}, 'Some Person'))
IS._pick_subject = lambda n: ({'ref': 'P'}, 'Burco')
IS.attach = _fake_attach
_o = IS._attach_real({'id': 'bu'})
check('rescue: when the person photo is a copy, the subject photo is tried next',
      bool(_o) and _o.get('published') is True and _tried == ['A', 'P'], str(_tried))
IS._pick_subject = lambda n: None
try:
    IS._attach_real({'id': 'bu'})
    _raised = False
except ValueError:
    _raised = True
check('rescue: no other photo: the refusal is reported and the story keeps waiting', _raised)
IS._pick_certain, IS._pick_subject, IS.attach = _pc, _ps, _att3
# 22 Dec 2026: Openverse asked anonymous clients to wait ~5 hours; the search must not sleep and retry, the host cools
import subprocess as _sp
_run, _calls = IS.subprocess.run, []
class _R:
    def __init__(self, out):
        self.stdout = out
def _fake_run(args, **k):
    _calls.append(args)
    open(args[args.index('-D') + 1], 'w').write('HTTP/2 429\r\nretry-after: 17740\r\n')
    return _R(b'{"detail":"throttled"}429')
IS.subprocess.run = _fake_run
_u = 'https://api.openverse.org/v1/images/?q=test-cool'
try:
    os.remove(IS._cool_file('api.openverse.org', _u))
except OSError:
    pass
import time as _t
_t0 = _t.time()
_r = REAL_FETCH(_u, tries=3)
check('retry: a Retry-After of hours is not slept through: one call, no retry', _r is None and len(_calls) == 1 and _t.time() - _t0 < 5, str(len(_calls)))
check('retry: the host then cools for the time it asked (hours, not 15 minutes)',
      float(open(IS._cool_file('api.openverse.org', _u)).read()) - _t.time() > 4 * 3600 and IS._cooling(_u))
os.remove(IS._cool_file('api.openverse.org', _u))
check('retry: a refusal is remembered as transient (rescue retries soon, not after hours)', _u in IS.TRANSIENT)
IS.subprocess.run = _run

# 24 Dec 2026: Commons' search page said "Search is currently too busy" (HTTP 200) and that was read as "no photo".
# Now the search is asked again, then the subject's category page is read, and the refusal is marked as transient.
_busy_calls = []
def _busy_fetch(url, out=None, tries=6, headers=None, wait=8):
    _busy_calls.append(url)
    if 'index.php' in url:
        return '<div class="cdx-message--error">An error has occurred while searching: Search is currently too busy.</div>'
    if '/wiki/Category:' in url:
        return '<a href="/wiki/File:Busy_Test_Person_2026.jpg">x</a>'
    return None
_cc, _sl = IS.commons_candidate, IS.time.sleep
IS.fetch, IS.commons_candidate, IS.time.sleep = _busy_fetch, (lambda t: {'ref': t, 'title': t}), (lambda s: None)
del IS.TRANSIENT[:]
_res = IS.search_commons_pages('Busy Test Person')
check('busy search: asked again before giving up', sum('index.php' in u for u in _busy_calls) == 3, str(_busy_calls))
check('busy search: falls back to the category page and finds its file',
      [c['ref'] for c in _res] == ['File:Busy Test Person 2026.jpg'] and any('Category:Busy_Test_Person' in u for u in _busy_calls), str(_res))
check('busy search: marked as transient', bool(IS.TRANSIENT))
IS.commons_candidate, IS.time.sleep = _cc, _sl

# 28 Dec 2026: the headline person's own Commons category (newest first) is searched too, with the spelling the news run
# gave (accents kept), and a file in that category counts as a photo of the person even when its title is only a match
# (a plain dict, never saved: by now the test folder is gone and article() would write into the real data/news)
_nc = {'id': 't-cat-simeone', 'title': 'Vitolo oo ka hadlay Simeone: Atletico waxay garan doontaa muhiimaddiisa',
       'summary': 'Vitolo ayaa ka hadlay tababaraha Atletico Madrid Diego Simeone.', 'category': 'Ciyaaraha', 'section': 'sports',
       'publishedAt': '2026-11-21T10:00:00+03:00', 'published': True,
       'en': {'title': 'Vitolo on Simeone: Atletico will know his importance when he leaves', 'summary': 'Vitolo spoke about Atletico Madrid coach Diego Simeone.'}}
_nc['imageHints'] = {'people': ['Diego Simeone'], 'orgs': ['Atlético Madrid']}
_Sc = IS.subjects(_nc)
_qc = IS.queries_for(_Sc)
check('category: the headline person\'s Commons category is searched', 'cat:Diego Simeone' in _qc, str(_qc))
_ny = dict(_nc, title='Juventus oo beenisay wadahadal PSG kula jirto Kenan Yildiz', en={'title': 'Juventus deny PSG talks over Kenan Yildiz', 'summary': ''},
            imageHints={'people': ['Kenan Yıldız']})
check('category: the original spelling is kept', 'cat:Kenan Yıldız' in IS.queries_for(IS.subjects(_ny)), str(IS.queries_for(IS.subjects(_ny))))
_in_cat = C('File:FC Salzburg vs. Atletico Madrid (2025-01-29 UEFA Championsleague) 60.jpg', 'FC Salzburg vs. Atletico Madrid 60',
            'CC BY-SA 4.0', 'Test Photographer', desc='UEFA Champions League football match', query='cat:Diego Simeone',
            categories='Diego Simeone; Atlético Madrid; association football managers')
_not_cat = dict(_in_cat, query='Diego Simeone', ref='File:Other match 61.jpg')
check('category: a file in the person\'s category whose title does not name them is NOT taken (wrong-photo rule)', IS._sure(_Sc, _in_cat, 'Ciyaaraha') is None)
_named = dict(_in_cat, ref='File:Diego Simeone 2025.jpg', title='Diego Simeone 2025')
check('category: a file in the category that names the person is taken', IS._sure(_Sc, _named, 'Ciyaaraha') == 'diego simeone')
check('category: the same file from a text search is not', IS._sure(_Sc, _not_cat, 'Ciyaaraha') is None)
_, _rk = IS.rank(_nc, [dict(_named)])
check('category: it scores as a certain photo of the person', _rk[0]['score'] is not None and _rk[0]['score'] >= IS.AUTO_MIN, str(_rk[0].get('score')) + ' ' + str(_rk[0].get('rejected')))
_other = dict(_in_cat, query='cat:Antoine Griezmann')
check('category: another person\'s category is not', IS._sure(_Sc, _other, 'Ciyaaraha') is None)
# 29 Dec 2026: "Real Madrid C.F" counts as a sport word; a politician's full official name passes in a sports story;
# "Lula" in the headline names Luiz Inacio Lula da Silva; a namesake with no sport word is still refused
_Sa = IS.subjects(dict(_nc, title='Arda Guler oo ku guuleystay abaalmarinta Maradona', en={'title': 'Arda Guler wins the Maradona award', 'summary': ''},
                       imageHints={'people': ['Arda Güler']}))
check('sport word: "Real Madrid C.F" is read as a football club', IS._sure(_Sa, {'title': 'Arda Guler with Real Madrid C.F'}, 'Ciyaaraha') == 'arda guler')
check('sport word: a namesake at a concert is still refused', IS._sure(_Sa, {'title': 'Arda Guler at a concert'}, 'Ciyaaraha') is None)
_Sl = IS.subjects(dict(_nc, title='Madaxweyne Lula: Neymar waa xiddiggii ugu dambeeyay', en={'title': 'President Lula: Neymar was the last star', 'summary': ''},
                       imageHints={'people': ['Luiz Inácio Lula da Silva']}))
check('full name: a president\'s official portrait passes in a sports story', IS._sure(_Sl, {'title': 'Foto oficial de Luiz Inácio Lula da Silva'}, 'Ciyaaraha') == 'luiz inacio lula da silva')
# 29 Dec 2026: the person's Wikidata photo (P18) is a new source; only the ONE human of exactly that name counts
_WT = "== {{int:filedesc}} ==\n{{Information|description={{en|1=Official portrait}}|date=2024-05-01|author=Villa Somalia}}\n{{self|cc-by-sa-4.0}}\n[[Category:Hamza Abdi Barre]]"
def _hum(qid, label, desc, img, human=True, alias=()):
    c = {'P31': [{'mainsnak': {'datavalue': {'value': {'id': 'Q5' if human else 'Q4167410'}}}}]}
    if img:
        c['P18'] = [{'rank': 'normal', 'mainsnak': {'datavalue': {'value': img}}}]
    return {'id': qid, 'labels': {'en': {'value': label}}, 'aliases': {'en': [{'value': a} for a in alias]}, 'descriptions': {'en': {'value': desc}}, 'claims': c}
_WD = {}
_calls = []
def _wdf(url, *a, **k):
    _calls.append(url)
    if 'wbsearchentities' in url:
        return json.dumps({'search': [{'id': q} for q in _WD]})
    if 'wbgetentities' in url:
        return json.dumps({'entities': _WD})
    if 'commons.wikimedia.org/w/api.php' in url:
        return json.dumps({'error': {'code': 'cirrussearch-too-busy-error'}})   # Commons API "too busy"
    if 'action=raw' in url:
        return _WT
    return None
IS.fetch = _wdf
IS.time.sleep, _sleep = (lambda s: None), IS.time.sleep
_WD.update({'Q1': _hum('Q1', 'Hamza Abdi Barre', 'Prime Minister of Somalia', 'PM Hamza 2024.jpg'),
            'Q2': _hum('Q2', 'Hamza Abdi Barre', 'Wikimedia disambiguation page', None, human=False)})
del IS.TRANSIENT[:]
_wc = IS.search_wikidata('hamza abdi barre')
check('wikidata: the only human of that name gives his photo', len(_wc) == 1 and _wc[0]['ref'] == 'File:PM Hamza 2024.jpg' and _wc[0]['wdPerson'] == 'hamza abdi barre', str(_wc))
check('wikidata: Commons API "too busy" is a refusal, and the file is read from its own page', bool(IS.TRANSIENT) and any('action=raw' in u for u in _calls) and _wc and _wc[0].get('license'), str(IS.TRANSIENT))
_Sh = IS.subjects({'id': 'hz', 'title': 'Xamsa oo la kulmay danjiraha Shiinaha', 'category': 'Siyaasad', 'en': {'title': 'Hamza Abdi Barre meets the Chinese ambassador', 'summary': ''},
                   'imageHints': {'people': ['Hamza Abdi Barre']}})
check('wikidata: its photo proves the person even when the file name does not', bool(_wc) and IS._sure(_Sh, _wc[0], 'Siyaasad') == 'hamza abdi barre')
check('wikidata: a camera-number file without the Wikidata mark is still refused', IS._sure(_Sh, {'title': 'DSC 1234'}, 'Siyaasad') is None)
_WD['Q3'] = _hum('Q3', 'Hamza Abdi Barre', 'Somali footballer', 'Hamza footballer.jpg')
check('wikidata: two people of the same name give nothing', IS.search_wikidata('hamza abdi barre') == [])
_WD.clear(); _WD['Q4'] = _hum('Q4', 'Hamza Barre Ali', 'Somali singer', 'Singer.jpg')
check('wikidata: a different name gives nothing', IS.search_wikidata('hamza abdi barre') == [])
_WD.clear(); _WD['Q5'] = _hum('Q5', 'H. A. Barre', 'Prime Minister of Somalia', 'PM.jpg', alias=['Hamza Abdi Barre'])
check('wikidata: an exact English alias counts', len(IS.search_wikidata('hamza abdi barre')) == 1)
check('wikidata: one word is never searched', IS.search_wikidata('fartaag') == [])
IS.time.sleep = _sleep
check('place: a view of a city must be recent; 2011 or no date is refused',
      IS._recent({'date': '2025-01-10'}) and not IS._recent({'date': '2011-09-12'}) and not IS._recent({}))
# 29 Dec 2026: a Commons photo stored by its original link is the same photo as its 1280 px thumbnail and its File: page
check('reuse: the thumbnail and the original of a Commons file are one photo',
      IS.commons_file_key('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Mogadishu_Skyline_11th_picture.jpg/1280px-Mogadishu_Skyline_11th_picture.jpg')
      == IS.commons_file_key('https://upload.wikimedia.org/wikipedia/commons/d/d8/mogadishu_skyline_11th_picture.jpg')
      == IS.commons_file_key('https://commons.wikimedia.org/wiki/File:Mogadishu_Skyline_11th_picture.jpg') is not None)
_reg = {'images': {'x': {'sources': ['https://upload.wikimedia.org/wikipedia/commons/d/d8/mogadishu_skyline_11th_picture.jpg'], 'uses': [{'article': 'old-story', 'current': True}]}}}
check('reuse: a search result is refused before its download when another story uses its original',
      [c['article'] for c in IS.reuse_conflicts('new', None, ('https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Mogadishu_Skyline_11th_picture.jpg/1280px-Mogadishu_Skyline_11th_picture.jpg',), (), _reg)] == ['old-story'])
_reg2 = {'images': {'y': {'sources': ['https://commons.wikimedia.org/wiki/File:PM.jpg'], 'uses': [{'article': '2026-12-01-old', 'current': True}]}}}
_u = ('https://commons.wikimedia.org/wiki/File:PM.jpg',)
check('reuse: a file photo used 7+ days earlier may be used again (30 Dec 2026)', IS.reuse_conflicts('2026-12-30-new', None, _u, (), _reg2, gap=True) == [])
check('reuse: a photo used less than 7 days earlier is still refused', len(IS.reuse_conflicts('2026-12-05-new', None, _u, (), _reg2, gap=True)) == 1)
check('reuse: without gap every earlier use counts', len(IS.reuse_conflicts('2026-12-30-new', None, _u, (), _reg2)) == 1)
_reg2['images']['y']['uses'].append({'article': '2026-12-27-recent', 'current': True})
check('reuse: one recent use is enough to refuse', len(IS.reuse_conflicts('2026-12-30-new', None, _u, (), _reg2, gap=True)) == 2)
IS.fetch = _f
IS.gather, IS.rank = _g, _r
# Wikimedia token (30 Dec 2026): every api.php gets it (Wikidata's too), ordinary wiki pages never do
_old_tok = os.environ.get('WIKIMEDIA_API_TOKEN')
os.environ['WIKIMEDIA_API_TOKEN'] = 'test-token'
check('wikimedia token: Commons api.php', bool(IS._wikimedia_auth('https://commons.wikimedia.org/w/api.php?action=query')))
check('wikimedia token: Wikidata api.php', bool(IS._wikimedia_auth('https://www.wikidata.org/w/api.php?action=wbgetentities')))
check('wikimedia token: Wikipedia api.php', bool(IS._wikimedia_auth('https://en.wikipedia.org/w/api.php?action=query')))
check('wikimedia token: not on Commons pages', not IS._wikimedia_auth('https://commons.wikimedia.org/w/index.php?title=File:X.jpg&action=raw'))
check('wikimedia token: not on Wikidata EntityData', not IS._wikimedia_auth('https://www.wikidata.org/wiki/Special:EntityData/Q42.json'))
check('wikimedia token: never sent to other hosts', not IS._wikimedia_auth('https://api.openverse.org/v1/images/?q=x'))
if _old_tok is None:
    os.environ.pop('WIKIMEDIA_API_TOKEN', None)
else:
    os.environ['WIKIMEDIA_API_TOKEN'] = _old_tok
# Flickr (30 Dec 2026): skipped without a key; only commercial-use licences; official Somalia accounts first; a usable record
_old_fk = os.environ.pop('FLICKR_API_KEY', None)
_calls = []
check('flickr: no key -> skipped, no call', IS.search_flickr('Hamza Abdi Barre') == [] and not _calls)
os.environ['FLICKR_API_KEY'] = 'test-key'
_fl_photo = lambda i, lic, owner='12345@N00', name='Jane Doe': {
    'id': str(i), 'owner': owner, 'ownername': name, 'title': 'Hamza Abdi Barre in Mogadishu', 'license': lic,
    'description': {'_content': 'Prime Minister <b>Hamza Abdi Barre</b>'}, 'datetaken': '2026-12-20 10:00:00', 'datetakenunknown': '0',
    'dateupload': '1766300000', 'pathalias': None, 'tags': 'somalia', 'url_l': f'https://live.staticflickr.com/1/{i}_b.jpg',
    'width_l': '1024', 'height_l': '683', 'url_k': f'https://live.staticflickr.com/1/{i}_k.jpg', 'width_k': '2048', 'height_k': '1365'}


def _ff(url, out=None, **kw):
    _calls.append(url)
    q = dict(IS.urllib.parse.parse_qsl(IS.urllib.parse.urlsplit(url).query))
    if q.get('user_id') == '61765479@N08':
        return json.dumps({'stat': 'ok', 'photos': {'photo': [_fl_photo(1, '9', '61765479@N08', 'AMISOM Public Information')]}})
    if q.get('user_id'):
        return json.dumps({'stat': 'ok', 'photos': {'photo': []}})
    # a non-commercial photo slipped in is dropped by the adapter too
    return json.dumps({'stat': 'ok', 'photos': {'photo': [_fl_photo(1, '9'), _fl_photo(2, '4'), _fl_photo(3, '2')]}})


IS.fetch = _ff
res = IS.search_flickr('Hamza Abdi Barre Mogadishu')
lic_ok = all(set(dict(IS.urllib.parse.parse_qsl(IS.urllib.parse.urlsplit(u).query))['license'].split(',')) <= {'4', '5', '7', '8', '9', '10', '11', '12'} for u in _calls)
check('flickr: asks only commercial-use licences', lic_ok)
check('flickr: Somalia story asks the official accounts first', len(_calls) == len(IS.FLICKR_OFFICIAL) + 1 and 'user_id' in _calls[0] and 'user_id' not in _calls[-1])
check('flickr: drops NC photos and duplicates', [c['ref'] for c in res] == ['flickr:1', 'flickr:2'])
c0 = res[0] if res else {}
check('flickr: official account marked official', c0.get('official') is True and c0.get('sourceType') == 'official')
check('flickr: largest size, page and licence', c0.get('width') == 2048 and c0.get('pageUrl') == 'https://www.flickr.com/photos/61765479@N08/1'
      and c0.get('license') == 'CC0 1.0' and c0.get('date') == '2026-12-20')
c1 = res[1] if len(res) > 1 else {}
r1 = {'sourceType': c1.get('sourceType'), 'pageUrl': c1.get('pageUrl'), 'photographer': c1.get('author'), 'source': 'Flickr', 'license': c1.get('license'), 'licenseUrl': c1.get('licenseUrl')}
check('flickr: CC BY photo gets ATTRIBUTION_REQUIRED with its photographer', IS.status_of(r1) == 'ATTRIBUTION_REQUIRED' and c1.get('author') == 'Jane Doe')
for i, (k, (nm, u)) in enumerate(IS.FLICKR_LICENSES.items()):
    li = IS.licence_info(nm, u)
    check(f'flickr licence {k} ({nm}) is free for commercial use', bool(li and li['free'] and li['commercial'] and li['modify']))
_calls.clear()
IS.search_flickr('Arsenal Emirates Stadium')
check('flickr: other stories make one search only', len(_calls) == 1)
IS.fetch = lambda url, out=None, **kw: json.dumps({'stat': 'fail', 'code': 100, 'message': 'Invalid API Key (Key has invalid format)'})
check('flickr: bad key -> nothing, no crash', IS.search_flickr('Somalia') == [])
check('flickr: in the provider order after Openverse', IS.load_settings()['providers'].index('flickr') == IS.load_settings()['providers'].index('openverse') + 1)
check('unsplash: not searched automatically (hotlinking terms)', 'unsplash' not in IS.load_settings()['providers'])
IS.fetch = _f
if _old_fk is None:
    os.environ.pop('FLICKR_API_KEY', None)
else:
    os.environ['FLICKR_API_KEY'] = _old_fk
# DVIDS (31 Dec 2026): skipped without a key; public-domain record; "courtesy"/copyright photos dropped
_old_dk = os.environ.pop('DVIDS_API_KEY', None)
check('dvids: no key -> skipped', IS.search_dvids('Somalia') == [])
os.environ['DVIDS_API_KEY'] = 'test-key'


def _fd(url, out=None, **kw):
    q = dict(IS.urllib.parse.parse_qsl(IS.urllib.parse.urlsplit(url).query))
    if '/search' in url:
        return json.dumps({'results': [{'id': 'image:1', 'title': 'AUSSOM troops in Mogadishu', 'url': 'https://www.dvidshub.net/image/1/x',
                                        'unit_name': 'U.S. Africa Command', 'credit': 'Sgt. A B', 'thumbnail': 'https://d1.cloudfront.net/t1.jpg'},
                                       {'id': 'image:2', 'title': 'Courtesy photo', 'url': 'https://www.dvidshub.net/image/2/y', 'credit': 'Courtesy photo'}]})
    i = q.get('id')
    return json.dumps({'results': {'image': f'https://d1.cloudfront.net/{i}.jpg', 'dimensions': {'width': 3000, 'height': 2000},
                                   'credit': [{'name': 'Sgt. A B' if i == 'image:1' else 'Courtesy photo'}], 'date': '2026-12-20T10:00:00Z',
                                   'description': 'Soldiers in Mogadishu, Somalia'}})


IS.fetch = _fd
res = IS.search_dvids('Mogadishu')
check('dvids: drops courtesy photos', [c['ref'] for c in res] == ['dvids:image:1'])
d0 = res[0] if res else {}
li = IS.licence_info(d0.get('license'), d0.get('licenseUrl'))
check('dvids: public domain, official, photographer and unit', bool(li and li['free'] and li['commercial']) and d0.get('official') and d0.get('author') == 'Sgt. A B'
      and 'Africa Command' in d0.get('source', '') and d0.get('width') == 3000 and d0.get('date') == '2026-12-20')
r0 = {'sourceType': 'official', 'pageUrl': d0.get('pageUrl'), 'photographer': d0.get('author'), 'source': d0.get('source'), 'license': d0.get('license')}
check('dvids: status VERIFIED', IS.status_of(r0) == 'VERIFIED')
check('dvids: in the provider order after Flickr', IS.load_settings()['providers'].index('dvids') == IS.load_settings()['providers'].index('flickr') + 1)
IS.fetch = _f
if _old_dk is None:
    os.environ.pop('DVIDS_API_KEY', None)
else:
    os.environ['DVIDS_API_KEY'] = _old_dk
shutil.rmtree(tmp, ignore_errors=True)
if fails:
    print(f'\n{len(fails)} image test(s) failed')
    sys.exit(1)
print('\nIMAGE SYSTEM OK')
