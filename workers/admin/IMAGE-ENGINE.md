# Find News Image: the news image engine

The engine lives in the secure admin (this Cloudflare Worker). It adds a **Find News Image** window to the article
editor and to /admin/ → Image sources. Nothing else on the website changed: same design, same routes, same JSON
files, same rule "no image, no publication".

## What happens when an editor presses Find News Image

1. **The article is read** (`src/imagesearch/analyze.js`): headline, full text, English version, category, date.
   It finds the people (Somali and English spellings, e.g. *Xasan Sheekh* = *Hassan Sheikh Mohamud*, *Axmed Madoobe*
   = *Ahmed Madobe*, *Saciid Deni* = *Said Abdullahi Deni*), places (Muqdisho/Mogadishu, Garoowe/Garowe, Baydhabo/Baidoa
   …), institutions (Villa Somalia, Golaha Shacabka, Ciidanka Xoogga Dalka, AUSSOM …) and the topic (security,
   humanitarian, education, health, economy, infrastructure, politics, diplomacy). The dictionary is
   `src/imagesearch/entities.js`; add people there.
2. **Several precise searches** are written (by headline, person, location or event), e.g. for
   *Hassan Sheikh Mohamud meets international diplomats*: `Hassan Sheikh Mohamud meeting`, `Hassan Sheikh Mohamud`,
   `Somalia diplomatic meeting`, `Villa Somalia Mogadishu` …
3. **The chosen sources are searched in parallel** (`src/imagesearch/engine.js`), each within its own rate limit;
   a source that answers 429/403 is paused for 5 minutes. Answers are cached for as long as the provider allows.
   Stock sources are not asked for stories about named people; museum collections only for history/culture stories.
4. **Duplicates are removed** (same provider id, same file, the same Commons file reached through Openverse).
5. **Every candidate is checked** (`src/imagesearch/verify.js`, `licence.js`):
   * licence: only licences that allow commercial use and cropping (public domain, CC0, CC BY, CC BY-SA, and the
     Unsplash/Pexels/Pixabay licences); non-commercial (NC), no-derivatives (ND), all-rights-reserved and unknown
     licences are refused; a news-agency photo (Reuters, AP, AFP, Getty …) is refused;
   * correct person: the photo's own caption must name the person (strict family-name check). A caption that names a
     *different* known politician is refused ("shows a different person"). A photo of a politician who is not in the
     story is refused;
   * place/country, event/topic, date (photo date vs story date: "same event" or "N years before"), real photograph
     (AI-generated, maps, logos, screenshots, posters, artworks are refused), watermark/stock-agency words, size
     (under 800 px refused, 1200 px+ preferred), landscape preferred, source trust.
6. **Ranking**: a relevance score 0–100 and a status: **Verified match** (licence OK and the person/place/event is
   confirmed by the caption), **Check before use** (usable licence, but the caption does not prove the subject), or
   refused (with the reasons, listed under "photos were refused (why)").
7. **The best 3–5 are shown** with a large preview, source, creator, date, licence (linked), credit line, original page,
   score and each check. The editor can Preview, Select, Reject, Search again (by headline/person/location/event,
   source filter, licence filter) or Upload their own photo.
8. If nothing can be confirmed the window says **NO VERIFIED IMAGE**; the story stays in *Waiting for photo / Sugaya
   sawir* until the editor uploads a photo or selects one by hand (a "Check before use" photo needs an explicit
   confirmation).
9. **Select** downloads the file (only a file this search returned: the link is signed by the Worker), refuses a
   picture already used by another story (SHA-256 + picture fingerprint), and saves it with the article in one commit,
   exactly like before. The article is published only when the editor publishes it.

**Honest limit:** the checks read what the source says about the photo (caption, categories, tags, date, licence).
They do not recognise faces. "Verified match" means the photo's own description names the right person/place/event,
so the editor should still open the original page before selecting.

## Data saved with the article (no database change)

The selected photo is stored in the article's existing `imageRights` record (`data/news/<id>.json`), with these new
fields next to the old ones: `imageId`, `provider`, `attributionText`, `restrictions`, `verification` (status, score,
checks, notes, who confirmed a "check" photo), `storage`. Existing fields keep their meaning: `directUrl` (original
image), `pageUrl` (original page), `source`, `photographer` (creator), `license`, `licenseUrl`, `retrievedAt`.
`tools/image_system.py` now also understands the licence "No known copyright restrictions" (Flickr Commons, Library
of Congress).

## Sources in the engine

| Source | Works without a key | Key (Worker secret) | Notes |
|---|---|---|---|
| Wikimedia Commons | yes | – | Best for named Somali politicians. Licence/author read from the file page. |
| Openverse | yes | optional `OPENVERSE_TOKEN` | Flickr + Wikimedia + other CC collections; anonymous use has low limits. |
| NASA Image Library | yes | – | Satellite/Earth images (drought, floods), space. |
| Library of Congress | yes (slow) | – | Only items marked "no known restrictions". Mostly historical US material. Often slower than 9 s (timeout 20 s). |
| The Met Open Access | **not answering** | – | Its search API answered HTTP 410 (Gone) to every request in the live check of 5 Dec 2026, so it is switched off (code kept). |
| Wikipedia lead photo (15 Dec 2026) | yes | optional `WIKIMEDIA_API_TOKEN` | Asked only with the exact name of a person in the story. The photo and its licence come from Commons (a non-free local Wikipedia file is never returned). Wikipedia's description of the person ("President of Somalia since 2022", "former …") is shown so the editor can confirm the **current** office. |
| Internet Archive (15 Dec 2026) | yes | – | Items whose licence URL is CC0, public domain, CC BY or CC BY-SA. Uploader-declared, so low trust: the caption check decides. |
| Wellcome Collection (15 Dec 2026) | yes | – | CC0 / public domain / CC BY images; health and medicine (museum: ticked by hand). |
| Cleveland Museum of Art (15 Dec 2026) | yes | – | CC0 photographs (museum: ticked by hand). |
| DVIDS (15 Dec 2026) | no | `DVIDS_API_KEY` | US military public affairs incl. US Africa Command (Somalia); US Government work = public domain. Free key from dvidshub.net. |
| Art Institute of Chicago | yes | – | Public-domain **photographs** only; history/culture stories. |
| Flickr (CC / public domain / Commons) | no | `FLICKR_API_KEY` | Only Flickr **Pro** accounts can request a key; ask for a commercial key. Flickr CC photos are also reachable through Openverse without a key. |
| Smithsonian Open Access | no | `SMITHSONIAN_API_KEY` | Free key: https://api.data.gov/signup/ (CC0 items only). |
| Europeana | no | `EUROPEANA_API_KEY` | Free key: https://pro.europeana.eu/pages/get-api (open licences only). |
| Unsplash | no | `UNSPLASH_ACCESS_KEY` | Stock; never for named people. The download is reported to Unsplash as their API rules require, **but** those rules also ask apps to hotlink Unsplash's image URLs, and this website always keeps its own copy of a photo. So Unsplash API use is not fully within its guidelines: add this key only if you accept that (the Unsplash licence itself allows the use). |
| Pexels | no | `PEXELS_API_KEY` | Stock; never for named people. |
| Pixabay | no | `PIXABAY_API_KEY` | Stock; answers cached 24 h as Pixabay requires; downloaded, not hotlinked. |

The other 88 sources of the directory have no usable API, no licence that allows commercial news use, or are
museum/archive collections unrelated to news: see `IMAGE-SOURCES.md` (all 100, with API, licence, commercial use,
credit, rate limit, status). Good next adapters: DVIDS (US military, AFRICOM/Somalia photos, free key) and Wellcome
Collection (health, no key).

## Source directory (15 Dec 2026)

`data/image-source-registry.json` (shown in /admin/ → Image sources, with filters) is the directory of image sources,
built by `tools/image_source_directory.py` from real lists only: the 100 hand-checked sources, every organisation or
person that Wikidata links to a Flickr account, the Flickr Commons institutions, the collections Openverse indexes and
Wikimedia Commons' "Free media resources/Photography". Each Flickr account is checked on Flickr: the licence of its
latest photos decides the category:

* **A, verified free**: 90 %+ of the latest photos are CC0, public domain, US Government work, "No known copyright
  restrictions", CC BY or CC BY-SA;
* **B, conditional**: free only under the licence/credit stated on each photo (mixed accounts, Openverse collections,
  websites listed by Commons);
* **C, restricted**: no free photos: never published without written permission;
* **?**: the check failed or has not run yet (retried by the next check).

`src/imagesearch/directory.js` (generated) gives the engine the A/B Flickr accounts: a photo found through Flickr or
Openverse shows its source's category, and Somalia / East Africa sources rank higher. Every photo is still checked on
its own (licence, person, place, date): the directory never makes a photo "verified".
The workflow **Sawirrada - ilaha** (`image-sources-check.yml`) re-checks everything weekly (failed sources again), on
pull requests, and runs `test/imagesearch-real.mjs`, which searches every provider and downloads a real photo file.
Reports: `reports/IMAGE-SOURCES-DIRECTORY.md`, `reports/IMAGE-RETRIEVAL-TEST.md`.

## Keys (environment variables)

Add each key you want as a **GitHub repository secret** with the name above (GitHub → Settings → Secrets and variables
→ Actions → New repository secret). The next run of **Maamulka ammaan ah** (admin-deploy.yml, also runs on every
change to `workers/admin/`) copies the ones that exist into Cloudflare as Worker secrets. Keys never go into the
repository or the browser: the dashboard only calls `/api/images/*` on this Worker.

## API (owner session only)

* `POST /api/images/find` `{ article, mode: headline|person|location|event, q, providers: [ids], licence: any|pd|cc|stock, max }`
  → `analysis`, `queries`, `providers` (state per source), `candidates` (3–5), `rejected` (with reasons), `verdict`
  (`VERIFIED_IMAGE_FOUND` / `NEEDS_EDITOR_CHECK` / `NO_VERIFIED_IMAGE`).
* `GET /api/images/providers` → which sources are ready and which key is missing.
* `GET /api/images/fetch?url=…&sig=…` → the photo bytes (signed links from `find`, or the known photo hosts).
* `POST /api/images/track` → Unsplash download report.
* `GET /api/images/search?q=…&provider=…` (unchanged, now accepts every provider id).

Every search writes one log line (`at: image-search`, provider states, counts, verdict, time) to the Worker logs.

## Tests

* `npm test` (in `workers/admin`): `test/imagesearch.test.mjs` covers licences, Somali/English names, the article
  reading, duplicates, rate-limit pauses, signed downloads and the **10 required news examples** (Hassan Sheikh
  Mohamud, Farmaajo, Ahmed Madobe, Said Deni, Parliament, Mogadishu security, humanitarian emergency, education,
  international relations, international breaking news) against a fake photo library full of traps (AI portrait,
  the wrong politician, CC BY-NC photo, seat map, 640 px file, Reuters photo, a Kenya drought photo, the same file
  through Openverse).
* GitHub Actions **Sawirrada - mashiinka raadinta** (`image-engine.yml`) runs the tests and a **live check** of the
  real sources with the same 10 examples; the report is in the run summary and as an artifact.
* `FIND_FIXTURE=<json> node test/imagesearch-local.mjs <dir>`: screenshots of the window on desktop and phone.

## Deployment

Merge the pull request. `admin-deploy.yml` deploys the Worker (it runs on every change to `workers/admin/`) and copies
any photo keys from the repository secrets. Nothing on the public website is redeployed by this change.
