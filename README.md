# Wartabiye TV

Website wararka Soomaaliga ah. Bogga public-ka ah waxaa lagu martigeliyaa GitHub Pages (bilaash).

| Qayb | Waxa ay tahay |
|---|---|
| `index.html`, `assets/` | Bogga (naqshadda Wartabiye TV): `app.js` (bogagga, raadinta, kaydsan, wadaagista), `site.css`, `i18n.js` (9 luqadood) |
| `data/news/<id>.json` | War kasta fayl gaar ah (maamulka iyo hawsha wararka (saacad kasta) ayaa qora) → `tools/build_news.py` → `data/news.json` |
| `data/ads/`, `data/pages.json` | Xayeysiisyada iyo boggaga macluumaadka (maamulka ayaa qora) |
| `tools/build_pages.py` | `war/<id>.html`, boggaga qaybaha (`ciyaaraha/`, `caalamka/` …), `sitemap.xml`, `rss.xml` |
| `tools/seo_audit.py`, `data/seo.json`, `news-sitemap.xml` | Google SEO: boggaga waxay HTML-ka ku sitaan wararka dhabta ah (bogga hore, qaybaha `qayb/<qayb>/`, kaydka `kaydka/`, war kasta), `news-sitemap.xml` (48-kii saac ee u dambeysay), hubin daabacaad kasta (`data/seo-report.json`, /admin/ → SEO & health). Turjumaadaha bog gaar ah: `data/seo.json` `translatedPages` (`reviewed` = kuwa maamulku saxay oo kaliya) |
| `tools/make_thumbs.py` | Sawirro yaryar 480px webp (`img/news/w480/`) |
| `admin/`, `admin/codsiyada/` | Maamulka (Sveltia CMS, login GitHub) iyo maamulka gaarka ah ee codsiyada xayeysiiska (repo private) |
| `img/news/` | Sawirrada wararka (Wikimedia Commons / Openverse / VOA, liisan sharci ah). Sawir kasta magac cusub ayuu leeyahay: `<id>-<hash>.<ext>` |
| `tools/image_system.py` | Nidaamka sawirrada: raadin, liisan, dhibco (qofka, goobta, ururka), diiwaanka isticmaalka (`data/image-registry.json`), `imageRights`, sawirka qaybta. Tijaabo: `tools/image_system_test.py` |
| `img/category/` | Sawirrada qaybaha (14). Tan iyo 21 Nov 2026 looma isticmaalo sawirka warka (sawir la'aan = Sugaya sawir). Waxaa sameeya `tools/make_category_graphics.js` |
| `data/image-settings.json`, `data/image-sources.json` | Dejinta sawirrada (sawir la'aan: had iyo jeer `hold` = Sugaya sawir) iyo ilaha rasmiga ah |
| `tools/translations.py` | Turjumaadda wararka (en/ar/fr/nl/it/de/tr): liiska kuwa maqan, ku darid aan waxba dib u qorin, hubin |
| `tools/lang_test.js` | Tijaabada badhanka luqadda (9 luqadood, desktop + mobile, RTL) |
| `tools/article_quality.py` | Heerka war dhammaystiran (hordhac, qoraal buuxa, cinwaan-hoosaad `## `, gabagabo, jumlad aan goyan): `check --new` hawsha wararka, `report` wararka gaagaaban, `expand` dhammaystirka ammaan ah ee war hore (kuwa maamulku taabtay waa la ilaaliyaa) |
| `tools/attribution.py` | Xeerka astaanta (23 Nov 2026): war kasta waa war Wartabiye TV oo kaliya. Bogga, app-ka iyo metadata-da bogga midna ma magacaabaan, link uma sameeyaan, mana xayeysiiyaan warbaahin kale (wargeys, website, TV, raadiyo, wakaalad). Hoosta cinwaanka: "Warkaan waxaa daabacay Wartabiye TV"; hoosta maqaalka: WARBIXINTA / TAARIIKHDA / QAYBTA oo kaliya. Qoraalka 9-ka luqadood: "Sida ay werisay …", "according to …", "told …" waa la saaraa ama si dhexdhexaad ah ayaa loo qoraa ("Waxaa la sheegay in …", "warbaahinta", "the press"), link-yadana waa la saaraa (`data/news.json`, faylka warka lama taabto). War KU SAABSAN warbaahin (magaceeda cinwaanka ku jira) si toos ah looma beddelo: wuxuu ku jiraa /admin/ warbixinta `data/attribution-report.json` (namesInText). Ilaha (`source`, `sources`, `alsoReportedBy`) waa diiwaan gudaha ah. Hubinta ka hor daabacaadda: `python3 tools/attribution.py check --new` (hawsha wararka) iyo `gate()` (qorayaasha otomaatigga ah): magac haray = `published: false`, `heldBy: attribution-review`. Tijaabo: `python3 tools/attribution.py test` |
| `tools/check_site.py` | Hubinta: JSON sax ah, taariikh sax ah, URL aan labanlaabmin, sawir kasta wuu jiraa, qaybaha iyo xayeysiisyada |
| `tools/live_test.js` | Tijaabada browser-ka: bogga hore, war kasta, qaybaha, Ciyaaraha, Caalamka, Xayeysiimaha, boggaga |
| `assets/media.js`, `assets/media-i18n.js` | Muuqaal Wararka (`#muuqaal`, `muuqaal/<id>.html`), LIVE TV (`#toos`), Ciyaaraha Toos (`#ciyaaraha-toos`), 9 luqadood |
| `data/videos/`, `data/live.json`, `data/sports.json` | Muuqaallada, baahinta tooska ah iyo jadwalka, adeegga xogta ciyaaraha iyo baahinta xuquuqda la haysto (maamulka ayaa qora) |
| `tools/live_status.py`, `.github/workflows/live-status.yml` | Xaqiijinta LIVE: YouTube Data API (secret `YOUTUBE_API_KEY`) → `data/live-status.json` |
| `assets/sports-src.js`, `data/sports-feed/` | Ilaha xogta Ciyaaraha Toos: OpenLigaDB (xog furan, key la'aan) iyo football-data.org oo GitHub Actions (`sports-feed.yml`, secret `FOOTBALL_DATA_TOKEN`) ku keydiyo |
| `tools/live_feeds.py`, `data/media-sources.json`, `.github/workflows/live-feeds.yml` | 5 daqiiqo kasta: muuqaallada kanaalada YouTube ee rasmiga ah (embed la oggol yahay kaliya), cinwaannada RSS-ka wakaaladaha (BBC, BBC Somali, Al Jazeera, DW, France 24, UN News) iyo xaaladda ilaha → laanta `live-data` (saacad kasta nuqul `data/live-feeds/`). Xaaladda: `#ilaha-xaaladda` |
| `tools/live_updates.py` | Wararka Tooska (`#wararka-tooska`) gudaha bogga: 5 daqiiqo kasta, war cusub oo ka yimid RSS-ka wakaaladaha rasmiga ah wuxuu noqdaa warbixin gaaban oo Soomaali ah (iyo 8 turjumaad) oo Wartabiye TV ay ereyadeeda ku qortay, waqtiga isha asalka ah. Isla dhacdo ilo kale ka yimid waxay ku darsamaan warbixinta (lama labanlaabo). Ilaha, link-yada iyo waqtiyada asalka ah: `live-updates.json` (laanta `live-data`) iyo `#ilaha-xaaladda`. Kharashka: secret `ANTHROPIC_API_KEY`, xadka maalinlaha `LIVE_UPDATES_DAILY_USD` (default $1), `LIVE_UPDATES_MODE=off` wuu joojiyaa |
| Natiijooyinka ciyaaraha | Qaybta natiijooyinka dadweynaha waa la xiray (9 Nov 2026): /admin/ → Bogga → "Ciyaaraha Toos" = off. Warbixinnada natiijada (`*-natiijo-*`) iyo xogta kulamada waa la hayaa gudaha (`data/news/`), laakiin bogga kama muuqdaan. Kaararka iyo boggaga wararka ciyaaraha ma muujiyaan magaca isha; isha iyo link-ga waxay ku jiraan maamulka (`attributionRequired: true` = isha waa la muujinayaa) |
| `workers/sports-api/` | Proxy Cloudflare oo furaha xogta ciyaaraha qariya (football-data.org / API-Football) |
| `tools/media_test.py`, `tools/media_test.js` | Tijaabooyinka muuqaalka, LIVE iyo ciyaaraha (desktop + mobile) |
| `.github/workflows/check-news.yml` | GitHub Actions: hubinta mar kasta oo wax la shubo iyo 3-dii saacadoodba mar |
| `assets/notify.js`, `sw.js`, `manifest.webmanifest` | Gambaleelka ogeysiisyada, banner-ka wararka cusub iyo push (browser) |
| `tools/build_notifications.py`, `tools/push_send.py`, `data/alerts/`, `data/notify-settings.json` | Feed-ka gambaleelka (`data/notifications.json`), ogeysiisyada gacanta iyo xeerarka push (kadib marka bogga la daabaco) |
| `workers/push/` | Adeegga push (Cloudflare Worker): furaha VAPID iyo is-diiwaangelinta, sirta kuma jirto repo-ga |
| `mobile/`, `app/` | **App-ka Wartabiye TV** (Android, iPhone iyo web app `/app/`), React Native + Expo. Wuxuu akhriyaa wararka isku midka ah ee bogga, ma laha database u gaar ah. Faahfaahin: `mobile/README.md` |
| `tools/build_app_api.py`, `api/v1/` | Feed-ka app-ka (`meta.json`, `feed/<luqad>.json`, `a/<id>.json`, `ids.json`), waxaa laga dhisaa `data/news.json` mar kasta oo bogga la daabaco (publish.yml). Wax lagu beddelo /admin/ (war cusub, sixid, sawir cusub, qabyo ka dhigis) isla daabacaadda ayuu app-ka ku gaaraa. Ma jiro kharash AI |
| `.github/workflows/mobile-app.yml` | Tijaabooyinka app-ka (isku xirka, 9 luqadood, bogga tooska ah) iyo dhismaha Android (APK + AAB) |
| `data/adsense.json`, `tools/build_adsense.py`, `assets/ads.js` | Google AdSense Auto ads (bogga kaliya, app-ka ma aha). Inta aan publisher ID dhab ah lagu kaydin /admin/ → Advertising, waxba Google lagama daro bogga, `ads.txt`-na ma jiro. Kadib: koodka rasmiga ah ee `<head>`, `google-adsense-account` meta iyo `ads.txt` si toos ah ayaa loo daabacaa. Tijaabo: `python3 tools/adsense_test.py` |
| `tools/notify_test.js` | Tijaabada gambaleelka (desktop + mobile, RTL, link kasta war dhab ah) |
| `assets/listen.js`, `workers/tts/` | **Dhageyso Warbixinta**: badhanka dhageysiga ee hoosta cinwaanka war kasta (9 luqadood, luqadda bogga). Codka waxaa sameeya Azure AI Speech (Soomaali: `so-SO-UbaxNeural`) marka Play la riixo oo kaliya, waana la kaydiyaa. Furaha waxaa lagu hayaa Cloudflare oo kaliya (secrets `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`). Faahfaahin: `workers/tts/README.md`. Tijaabooyin: `cd workers/tts && npm test`, `tools/listen_test.js`, Actions → Codka Soomaaliga - tijaabo |

## Nidaamka sawirrada

War kasta wuxuu helaa sawir u gaar ah oo la xiriira dadka, goobta, ururka iyo taariikhda warka. `tools/image_system.py find <id> --person ... --place ... --org ...` wuxuu ka raadiyaa Wikimedia Commons iyo Openverse (fure looma baahna), wuxuu hubiyaa liisanka, wuxuu diidaa sawirrada wakaaladaha (Reuters, AP, AFP, Getty...), qof khaldan, goob khaldan iyo sawir hore loo isticmaalay (SHA-256 iyo faraha sawirka). Sawir kasta wuxuu leeyahay diiwaan buuxa (`imageRights`): isha, bogga, sawirqaadaha, liisanka, taariikhda la soo qaaday. Bogga wuxuu muujiyaa: "Sawir: <isha> | Sawirqaade: <magac> | Liisanka: <liisan>". **Sawir la'aan, daabacaad la'aan (21 Nov 2026):** war aan lahayn sawir sax ah oo sharci ah lama daabaco. Wuxuu ku sugaa /admin/ → **Waiting for photo / Sugaya sawir** (sababta: `imageNote`) ilaa maamulku sawir geliyo. Sawirka qaybta (`img/category/`) mar dambe looma isticmaalo sawirka warka. `python3 tools/image_system.py enforce` wuxuu baaraa war kasta oo baxay: sawir la'aan, sawirka qaybta ama fayl jaban/madhan → wuxuu raadiyaa sawir hubaal ah, haddii kale wuu celiyaa (`heldBy: "image-rule"`). `build_news.py` iyo `check_site.py` midna ma daabacaan war aan sawir sax ah lahayn. /admin/ → **Image sources**: eeg, raadi, beddel, ansixi ama diid.

**Find News Image (5 Dec 2026):** /admin/ → tifaftirka warka iyo Image sources: mashiinka raadinta sawirrada (12 ilood, xaqiijinta liisanka iyo qofka saxda ah, 3–5 sawir, NO VERIFIED IMAGE). Faahfaahin: `workers/admin/IMAGE-ENGINE.md`; 100 ilood: `workers/admin/IMAGE-SOURCES.md` / `data/image-source-registry.json`.

Furayaasha ikhtiyaariga ah (bilaash): `UNSPLASH_ACCESS_KEY`, `PEXELS_API_KEY`, `PIXABAY_API_KEY`. Ku dar environment variables-ka deegaanka Claude ee hawsha wararka iyo `wrangler secret put` (admin Worker). Sawirrada stock lagama isticmaalo qof magac leh. Sawirrada AI waa dansan yihiin.

## Cusbooneysiinta saacad kasta
Hawl jadwal ah oo Claude ah ayaa socota **saacad kasta, 24 saac, 7 maalmood (Africa/Nairobi, qiyaastii daqiiqadda :08)**, cloud-ka Anthropic dhexdiisa (laptop looma baahna). Jadwalku ma ballanqaado daqiiqad sax ah.
Waxay ururisaa wararka la hubiyey, waxay soo dejisaa sawirro sharci ah, kadibna `data/news/` iyo `img/news/` ayay ku shubtaa repo-gan.
GitHub Pages ayaa si toos ah u cusbooneysiiya bogga, kadibna gambaleelka iyo push-ka (`tools/push_send.py`). /admin/ → Ogeysiisyada → Jadwalka ayaa saacadlaha dami kara (kaliya 08:00 iyo 18:00).

Orod kasta wuxuu qaadaa oo keliya wararka la daabacay tan iyo cusbooneysiintii u dambeysay ee guulaysatay (`lastRunAt` ee `data/status.json`). Nuqul lama daabaco: `tools/known_sources.py` wuxuu liis gareeyaa war kasta oo bogga weligiis ku jiray, kuwa aad tirtirtay ama qabyo ka dhigtay ku jiraan, si aan dib loogu soo celin. War aan sawir sharci ah lahayn wuxuu ku sugaa /admin/ → **Sugaya sawir**.

Jadwalka keliya ee wararka ururiya waa hawsha Claude. GitHub Actions ma laha jadwal wararka ururiya (kaliya daabacaad marka wax la shubo iyo hubin), sidaa darteed orod labanlaab ah ma dhaco.

## Wararka Caalamka: siddeed ilood
`data/world/sources.json` (lagu beddeli karo /admin/ → **Wararka Caalamka: xaaladda iyo ilaha**) waa siddeedda ilood ee Wararka Caalamka: Türkiye Today, Daily Sabah, CNN, Euronews, IGAD iyo saddex ilood oo la sugayo cinwaankooda.
1. `.github/workflows/world-feeds.yml` (saacad kasta qiyaastii :35, 24/7) wuxuu akhriyaa RSS / news sitemap / bogga isha kasta (robots.txt waa la ixtiraamaa), wuxuu furaa maqaal kasta (canonical URL, waqtiga asalka ah, sawirka Open Graph iyo cidda sawirka leh), wuxuu saaraa nuqullada, kadibna liiska wuxuu dhigaa branch-ka `world-feed`. Waxba ma daabaco.
2. `tools/world_news.py dedup` wuxuu isbarbardhigaa URL-ka, canonical URL-ka, cinwaanka, qoraalka, magacyada (higaad kasta), meelaha iyo taariikhda, isagoo la barbardhigaya warar kasta oo bogga weligiis ku jiray (kuwa la tirtiray iyo qabyada ku jiraan). Hal war oo keliya ayaa dhacdo kasta laga daabacaa; ilaha kale waxay galaan `alsoReportedBy`. Tijaabo: `python3 tools/world_news_test.py`.
3. Hawsha Claude (saacad kasta) waxay qortaa warka Soomaali iyo 7 turjumaad, waxay raadisaa sawir sharci ah (sawirrada daabacayaasha iyo wakaaladaha AP/AFP/Reuters/Getty lama isticmaalo), haddii aan la helinna warku wuxuu galaa **Sugaya sawir**. Kadib `tools/world_news.py status` wuxuu qoraa `data/world/status.json` (ilaha shaqeeya, tirooyinka, nuqullada, khaladaadka) oo ka muuqda /admin/.
