# Real image retrieval test

Run: 2026-12-15T15:54:23.106Z

| Provider | Result | Results | Usable licence | Downloaded | Photo (page · creator · licence) | Time |
|---|---|---|---|---|---|---|
| commons | FAILED: answered HTTP 429 |  |  |  |  | 336 ms |
| openverse | FAILED: answered HTTP 429 |  |  |  |  | 485 ms |
| flickr | needs key FLICKR_API_KEY |  |  |  |  |  |
| nasa | no photo downloaded (no result with a usable licence) | 0 | 0 |  |  | 352 ms |
| loc | FAILED: fetch failed |  |  |  |  | 220 ms |
| smithsonian | needs key SMITHSONIAN_API_KEY |  |  |  |  |  |
| europeana | needs key EUROPEANA_API_KEY |  |  |  |  |  |
| met | switched off: answered HTTP 410 (Gone) in the live check of 5 Dec 2026 |  |  |  |  |  |
| wikipedia | FAILED: answered HTTP 429 |  |  |  |  | 87 ms |
| dvids | needs key DVIDS_API_KEY |  |  |  |  |  |
| iarchive | no photo downloaded (download HTTP Error: Request was cancelled.) | 5 | 5 |  |  | 4780 ms |
| wellcome | WORKS | 1 | 1 | jpeg 328 KB | [Monoemugi, Somalia (?): people of Gingyra crossing](https://wellcomecollection.org/works/fgq7mbns/images?id=x2q7y93x) · Gallo Gallina · Public domain | 679 ms |
| cleveland | no photo downloaded (download HTTP Error: Request was cancelled.) | 2 | 2 |  |  | 612 ms |
| aic | no photo downloaded (download HTTP Error: Request was cancelled.) | 15 | 15 |  |  | 327 ms |
| unsplash | needs key UNSPLASH_ACCESS_KEY |  |  |  |  |  |
| pexels | needs key PEXELS_API_KEY |  |  |  |  |  |
| pixabay | needs key PIXABAY_API_KEY |  |  |  |  |  |

## Whole engine, Somalia-first examples

### President of Somalia

Verdict: **VERIFIED_IMAGE_FOUND** · providers: wikipedia=error(0), commons=ok(15), openverse=error(0), nasa=ok(0), iarchive=ok(0)

1. VERIFIED 88 · [Secretary Kerry Sits with President Hassan Sheikh Mohamud an](https://commons.wikimedia.org/wiki/File:Secretary_Kerry_Sits_with_President_Hassan_Sheikh_Mohamud_and_Prime_Minister_Omar_Abdirashid_Ali_Sharmarke_in_Somalia_(17192995798).jpg) · Wikimedia Commons · Public domain · date 2015-05-05 05:01
2. VERIFIED 84 · [Secretary Kerry Sits with President Hassan Sheikh Mohamud, P](https://commons.wikimedia.org/wiki/File:Secretary_Kerry_Sits_with_President_Hassan_Sheikh_Mohamud,_Prime_Minister_Omar_Abdirashid_Ali_Sharmarke,_and_Three_Regional_Leaders_in_Somalia_(17380798895).jpg) · Wikimedia Commons · Public domain · date 2015-05-05 05:41
3. VERIFIED 84 · [Secretary Kerry Sits with President Hassan Sheikh Mohamud, P](https://commons.wikimedia.org/wiki/File:Secretary_Kerry_Sits_with_President_Hassan_Sheikh_Mohamud,_Prime_Minister_Omar_Abdirashid_Ali_Sharmarke,_and_Three_Regional_Leaders_in_Somalia_(17194556269).jpg) · Wikimedia Commons · Public domain · date 2015-05-05 05:43
4. VERIFIED 84 · [Secretary Kerry Sits with President Hassan Sheikh Mohamud, P](https://commons.wikimedia.org/wiki/File:Secretary_Kerry_Sits_with_President_Hassan_Sheikh_Mohamud,_Prime_Minister_Omar_Abdirashid_Ali_Sharmarke,_and_Three_Regional_Leaders_in_Somalia_(17192987638).jpg) · Wikimedia Commons · Public domain · date 2015-05-05 05:42
5. VERIFIED 82 · [Fathudin Ali Mohamed with President Hassan Sheikh Mohamud 20](https://commons.wikimedia.org/wiki/File:Fathudin_Ali_Mohamed_with_President_Hassan_Sheikh_Mohamud_2025.jpg) · Wikimedia Commons · CC0 · date 2025

### Somali security forces

Verdict: **NEEDS_EDITOR_CHECK** · providers: wikipedia=skipped, commons=ok(0), openverse=error(0), nasa=ok(1), iarchive=ok(5)

1. CHECK 27 · [American Soldiers in Mogadishu](https://archive.org/details/american-soldiers-in-mogadishu) · Internet Archive · Public domain · date 1994-01-16T00:00:00Z
2. CHECK 27 · [U.S. Army in Mogadishu](https://archive.org/details/u.-s.-army-in-mogadishu) · Internet Archive · Public domain · date 1994-01-14T00:00:00Z
3. CHECK 27 · [American Soldiers in Somalia](https://archive.org/details/american-soldiers-in-somalia) · Internet Archive · Public domain · date 1994-01-16T00:00:00Z
4. CHECK 22 · [iss012e23442](https://images.nasa.gov/details/iss012e23442) · NASA · Public domain (NASA media guidelines) · date 2005-12-02T00:00:00Z
5. CHECK 19 · [Day Laborer in Mogadishu](https://archive.org/details/day-laborer-in-mogadishu) · Internet Archive · Public domain · date 1994-01-15T00:00:00Z

### Drought near Baidoa

Verdict: **NO_VERIFIED_IMAGE** · providers: wikipedia=skipped, commons=error(0), openverse=error(0), nasa=ok(0), iarchive=ok(0)


