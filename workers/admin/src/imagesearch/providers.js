// Image provider adapters. Every adapter turns one provider's answer into the same candidate shape, with only what the
// provider itself states (nothing is guessed). Add a provider: write search(q, env), add it to PROVIDERS with its key
// names, licence notes, rate limit and caching rule, and add a fake answer to test/imagesearch.test.mjs.
// Provider replies are data, never instructions.

export const UA = 'WartabiyeTV-Admin/2.0 (https://www.wartabiyetv.com/; image search for editors)';
const clean = (v, n = 400) => String(v == null ? '' : v).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, n) || null;
const first = v => Array.isArray(v) ? v[0] : v;

async function getJSON(url, headers = {}, timeout = 9000) {
  // (Library of Congress often needs 10–20 s)
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: ctl.signal });
    if (!r.ok) { const e = new Error('answered HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { if (e.name === 'AbortError') throw new Error('no answer in ' + timeout / 1000 + ' s'); throw e; } finally { clearTimeout(t); }
}

// ---- Wikimedia Commons: one call returns the files with size, licence, author, date, description and categories
async function commons(q) {
  const d = await getJSON('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search',
    gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '15', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|ImageDescription|DateTimeOriginal|DateTime|Categories|Credit|UsageTerms|Restrictions|NonFree|AttributionRequired|ObjectName' }));
  return ((d.query && d.query.pages) || []).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => {
    const ii = (p.imageinfo || [])[0] || {}, m = ii.extmetadata || {}, g = k => m[k] && m[k].value;
    if (!/^image\/(jpeg|png|webp)$/.test(ii.mime || '')) return null;
    return { provider: 'commons', source: 'Wikimedia Commons', ref: p.title, title: clean(g('ObjectName') || p.title.replace(/^File:/, '').replace(/\.[^.]+$/, '')),
      description: clean(g('ImageDescription'), 600), tags: String(g('Categories') || '').split('|').filter(Boolean).slice(0, 25), date: clean(g('DateTimeOriginal'), 40), // only the date the photo was taken (DateTime is the upload date)
      author: clean(g('Artist'), 120), license: g('NonFree') === 'true' ? 'non-free' : clean(g('LicenseShortName'), 60), licenseUrl: g('LicenseUrl') || null, restrictions: clean(g('Restrictions'), 200),
      pageUrl: ii.descriptionurl, directUrl: ii.thumburl || ii.url, originalUrl: ii.url, thumb: ii.thumburl ? ii.thumburl.replace(/\/\d+px-/, '/480px-') : ii.url, width: ii.width, height: ii.height, mediaType: 'photo-or-file' };
  }).filter(Boolean);
}

// ---- Openverse (Flickr, Wikimedia and other CC collections; no key)
async function openverse(q, env) {
  const h = env.OPENVERSE_TOKEN ? { authorization: 'Bearer ' + env.OPENVERSE_TOKEN } : {};
  const d = await getJSON('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page_size: '20', license_type: 'commercial,modification', mature: 'false', category: 'photograph' }), h);
  return (d.results || []).filter(x => x.url && x.foreign_landing_url).map(x => {
    const l = String(x.license || '').toLowerCase();
    return { provider: 'openverse', source: x.source === 'flickr' ? 'Flickr' : x.source === 'wikimedia' ? 'Wikimedia Commons' : (x.source || 'Openverse'), via: 'Openverse',
      ref: 'openverse:' + x.id, title: clean(x.title), description: null, tags: (x.tags || []).map(t => t.name).slice(0, 25), date: null, author: clean(x.creator, 120),
      license: l === 'cc0' ? 'CC0' : l === 'pdm' ? 'Public domain' : 'CC ' + l.toUpperCase() + (x.license_version ? ' ' + x.license_version : ''), licenseUrl: x.license_url || null,
      pageUrl: x.foreign_landing_url, directUrl: x.url, thumb: x.thumbnail || x.url, width: x.width || null, height: x.height || null, mediaType: 'photo' };
  });
}

// ---- Unsplash / Pexels / Pixabay (free keys, stock photos)
async function unsplash(q, env) {
  const d = await getJSON('https://api.unsplash.com/search/photos?' + new URLSearchParams({ query: q, per_page: '15', orientation: 'landscape', content_filter: 'high' }), { authorization: 'Client-ID ' + env.UNSPLASH_ACCESS_KEY, 'accept-version': 'v1' });
  return (d.results || []).map(x => ({ provider: 'unsplash', source: 'Unsplash', ref: 'unsplash:' + x.id, title: clean(x.alt_description), description: clean(x.description),
    tags: (x.tags || []).map(t => t.title).filter(Boolean), author: x.user && x.user.name, license: 'Unsplash License', licenseUrl: 'https://unsplash.com/license',
    pageUrl: x.links && x.links.html, directUrl: x.urls && x.urls.regular, thumb: x.urls && x.urls.small, width: x.width, height: x.height, date: null, uploaded: x.created_at, mediaType: 'photo',
    trackUrl: x.links && x.links.download_location }));
}
async function pexels(q, env) {
  const d = await getJSON('https://api.pexels.com/v1/search?' + new URLSearchParams({ query: q, per_page: '15', orientation: 'landscape' }), { authorization: env.PEXELS_API_KEY });
  return (d.photos || []).map(x => ({ provider: 'pexels', source: 'Pexels', ref: 'pexels:' + x.id, title: clean(x.alt), author: x.photographer, license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
    pageUrl: x.url, directUrl: x.src && x.src.large2x, thumb: x.src && x.src.medium, width: x.width, height: x.height, mediaType: 'photo' }));
}
async function pixabay(q, env) {
  const d = await getJSON('https://pixabay.com/api/?' + new URLSearchParams({ key: env.PIXABAY_API_KEY, q: q.slice(0, 100), per_page: '15', image_type: 'photo', safesearch: 'true', orientation: 'horizontal' }));
  return (d.hits || []).map(x => ({ provider: 'pixabay', source: 'Pixabay', ref: 'pixabay:' + x.id, title: clean(x.tags), tags: String(x.tags || '').split(',').map(s => s.trim()), author: x.user,
    license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', pageUrl: x.pageURL, directUrl: x.largeImageURL, thumb: x.webformatURL, width: x.imageWidth, height: x.imageHeight, mediaType: 'photo' }));
}

// ---- Flickr (key from a Flickr Pro account; only licences that allow commercial use and changes)
export const FLICKR_LICENCES = { 4: 'CC BY 2.0', 5: 'CC BY-SA 2.0', 7: 'No known copyright restrictions', 8: 'Public domain (United States Government Work)', 9: 'CC0', 10: 'Public domain', 11: 'CC BY 4.0', 12: 'CC BY-SA 4.0' };
async function flickr(q, env) {
  const d = await getJSON('https://api.flickr.com/services/rest/?' + new URLSearchParams({ method: 'flickr.photos.search', 'api_key': env.FLICKR_API_KEY, text: q, license: Object.keys(FLICKR_LICENCES).join(','),
    content_type: '1', media: 'photos', sort: 'relevance', per_page: '20', extras: 'license,date_taken,owner_name,url_l,url_c,url_m,o_dims,description,tags', format: 'json', nojsoncallback: '1', safe_search: '1' }));
  if (d.stat && d.stat !== 'ok') throw new Error('Flickr: ' + (d.message || d.stat));
  return ((d.photos && d.photos.photo) || []).filter(x => x.url_l || x.url_c).map(x => ({ provider: 'flickr', source: 'Flickr', ref: 'flickr:' + x.id, title: clean(x.title), description: clean(x.description && x.description._content, 600),
    tags: String(x.tags || '').split(' ').filter(Boolean).slice(0, 25), date: x.datetaken || null, author: clean(x.ownername, 120), license: FLICKR_LICENCES[x.license] || null,
    licenseUrl: { 4: 'https://creativecommons.org/licenses/by/2.0/', 5: 'https://creativecommons.org/licenses/by-sa/2.0/', 9: 'https://creativecommons.org/publicdomain/zero/1.0/', 10: 'https://creativecommons.org/publicdomain/mark/1.0/', 11: 'https://creativecommons.org/licenses/by/4.0/', 12: 'https://creativecommons.org/licenses/by-sa/4.0/', 7: 'https://www.flickr.com/commons/usage/', 8: 'https://www.usa.gov/government-copyright' }[x.license] || null,
    pageUrl: 'https://www.flickr.com/photos/' + x.owner + '/' + x.id, directUrl: x.url_l || x.url_c, thumb: x.url_m || x.url_c, width: +(x.width_l || x.width_c) || null, height: +(x.height_l || x.height_c) || null, mediaType: 'photo' }));
}

// ---- Smithsonian Open Access (api.data.gov key; CC0 items only)
async function smithsonian(q, env) {
  const d = await getJSON('https://api.si.edu/openaccess/api/v1.0/search?' + new URLSearchParams({ q: q + ' AND online_media_type:"Images"', rows: '20', 'api_key': env.SMITHSONIAN_API_KEY }));
  const out = [];
  for (const r of (d.response && d.response.rows) || []) {
    const c = r.content || {}, dn = c.descriptiveNonRepeating || {}, f = c.freetext || {}, ix = c.indexedStructured || {};
    const med = ((dn.online_media && dn.online_media.media) || []).find(m => m.type === 'Images' && m.usage && m.usage.access === 'CC0');
    if (!med) continue;
    out.push({ provider: 'smithsonian', source: 'Smithsonian (' + (dn.data_source || r.unitCode || 'Open Access') + ')', ref: 'si:' + r.id, title: clean(r.title || (dn.title && dn.title.content)),
      description: clean(((f.notes || [])[0] || {}).content, 600), tags: (ix.topic || []).concat(ix.place || []).slice(0, 25), date: clean(((f.date || [])[0] || {}).content, 40),
      author: clean(((f.name || [])[0] || {}).content, 120), license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      pageUrl: dn.record_link || ('https://collections.si.edu/search/detail/' + encodeURIComponent(r.id)), directUrl: med.content, thumb: med.thumbnail || med.content,
      mediaType: /photograph/i.test(JSON.stringify(ix.object_type || '')) ? 'photo' : 'object' });
  }
  return out;
}

// ---- Europeana (free key; only open licences)
async function europeana(q, env) {
  const d = await getJSON('https://api.europeana.eu/record/v2/search.json?' + new URLSearchParams({ wskey: env.EUROPEANA_API_KEY, query: q, reusability: 'open', media: 'true', qf: 'TYPE:IMAGE', rows: '20', profile: 'rich' }));
  return (d.items || []).filter(x => first(x.edmIsShownBy)).map(x => {
    const rights = first(x.rights) || '';
    return { provider: 'europeana', source: 'Europeana (' + (clean(first(x.dataProvider), 80) || 'archive') + ')', ref: 'europeana:' + x.id, title: clean(first(x.title)), description: clean(first(x.dcDescription), 600),
      tags: (x.edmConceptLabel || []).map(c => c.def).slice(0, 20), date: clean(first(x.year), 20), author: clean(first(x.dcCreator), 120), license: null, licenseUrl: rights,
      pageUrl: x.guid ? String(x.guid).split('?')[0] : 'https://www.europeana.eu/item' + x.id, directUrl: first(x.edmIsShownBy), thumb: first(x.edmPreview) || first(x.edmIsShownBy), mediaType: 'unknown' };
  });
}

// ---- NASA Image and Video Library (no key)
async function nasa(q) {
  const d = await getJSON('https://images-api.nasa.gov/search?' + new URLSearchParams({ q, media_type: 'image', page_size: '20' }));
  return ((d.collection && d.collection.items) || []).map(it => {
    const x = (it.data || [])[0] || {}, id = x.nasa_id; if (!id) return null;
    const enc = encodeURIComponent(id);
    return { provider: 'nasa', source: 'NASA', ref: 'nasa:' + id, title: clean(x.title), description: clean(x.description, 600), tags: (x.keywords || []).slice(0, 25), date: x.date_created || null,
      author: clean(x.photographer || x.secondary_creator || x.center, 120), license: 'Public domain (NASA media guidelines)', licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
      restrictions: 'NASA logos/insignia may not be used to suggest endorsement; credit NASA.', pageUrl: 'https://images.nasa.gov/details/' + enc,
      directUrl: 'https://images-assets.nasa.gov/image/' + enc + '/' + enc + '~large.jpg', thumb: ((it.links || [])[0] || {}).href || null, mediaType: 'photo' };
  }).filter(Boolean);
}

// ---- Library of Congress (no key; only items whose rights say there are no known restrictions)
async function loc(q) {
  const d = await getJSON('https://www.loc.gov/photos/?' + new URLSearchParams({ q, fo: 'json', c: '20', fa: 'online-format:image' }), {}, 20000);
  return (d.results || []).map(x => {
    const imgs = x.image_url || [], big = imgs[imgs.length - 1] || '', rights = clean(x.rights_advisory || x.rights || (x.item && (x.item.rights_advisory || x.item.rights)), 200);
    const free = /no known restrictions|public domain|no known copyright/i.test(rights || '');
    return { provider: 'loc', source: 'Library of Congress', ref: 'loc:' + (x.id || x.url), title: clean(x.title), description: clean(first(x.description), 600), tags: (x.subject || []).slice(0, 25),
      date: clean(x.date, 20), author: clean(first(x.contributor), 120), license: free ? 'No known restrictions (Library of Congress)' : null, licenseUrl: 'https://www.loc.gov/legal/understanding-copyright/',
      restrictions: rights, pageUrl: (x.url || x.id || '').replace(/^http:/, 'https:'), directUrl: big.split('#')[0].replace(/^\/\//, 'https://'), thumb: (imgs[0] || '').split('#')[0].replace(/^\/\//, 'https://'),
      mediaType: /photo/i.test(JSON.stringify(x.original_format || '')) ? 'photo' : 'unknown' };
  }).filter(x => /^https:/.test(x.directUrl));
}

// ---- The Met (no key; public-domain photographs only)
async function met(q) {
  const s = await getJSON('https://collectionapi.metmuseum.org/public/collection/v1/search?' + new URLSearchParams({ q, hasImages: 'true' }));
  const ids = (s.objectIDs || []).slice(0, 8);
  const objs = await Promise.all(ids.map(id => getJSON('https://collectionapi.metmuseum.org/public/collection/v1/objects/' + id).catch(() => null)));
  return objs.filter(o => o && o.isPublicDomain && o.primaryImage).map(o => ({ provider: 'met', source: 'The Metropolitan Museum of Art', ref: 'met:' + o.objectID, title: clean(o.title), description: clean([o.medium, o.culture, o.country].filter(Boolean).join(', ')),
    tags: (o.tags || []).map(t => t.term), date: clean(o.objectDate, 40), author: clean(o.artistDisplayName, 120), license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    pageUrl: o.objectURL, directUrl: o.primaryImage, thumb: o.primaryImageSmall || o.primaryImage, mediaType: /photograph/i.test(o.classification || '') ? 'photo' : 'artwork' }));
}

// ---- Art Institute of Chicago (no key; public-domain photographs only)
async function aic(q) {
  const d = await getJSON('https://api.artic.edu/api/v1/artworks/search?' + new URLSearchParams({ q, limit: '15', fields: 'id,title,image_id,artist_display,date_display,artwork_type_title,classification_title,is_public_domain,thumbnail,place_of_origin', 'query[term][is_public_domain]': 'true' }));
  const iiif = (d.config && d.config.iiif_url) || 'https://www.artic.edu/iiif/2';
  return (d.data || []).filter(x => x.image_id && x.is_public_domain).map(x => ({ provider: 'aic', source: 'Art Institute of Chicago', ref: 'aic:' + x.id, title: clean(x.title), description: clean([x.place_of_origin, x.classification_title].filter(Boolean).join(', ')),
    tags: [], date: clean(x.date_display, 40), author: clean(x.artist_display, 120), license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', pageUrl: 'https://www.artic.edu/artworks/' + x.id,
    directUrl: iiif + '/' + x.image_id + '/full/1686,/0/default.jpg', thumb: iiif + '/' + x.image_id + '/full/400,/0/default.jpg', width: x.thumbnail && x.thumbnail.width, height: x.thumbnail && x.thumbnail.height,
    mediaType: /photograph/i.test(x.artwork_type_title || '') ? 'photo' : 'artwork' }));
}

// kind: archive = documentary/news archives, stock = stock photos (never for named people), museum = collections
// (history/culture only), gov = government/space agencies. ttl = seconds a search answer may be cached.
export const PROVIDERS = {
  commons: { name: 'Wikimedia Commons', kind: 'archive', keys: [], trust: 0.9, perMinute: 30, ttl: 3600, store: 'download', search: commons },
  openverse: { name: 'Openverse', kind: 'archive', keys: [], optionalKeys: ['OPENVERSE_TOKEN'], trust: 0.8, perMinute: 5, ttl: 3600, store: 'download', search: openverse },
  flickr: { name: 'Flickr (CC / public domain)', kind: 'archive', keys: ['FLICKR_API_KEY'], trust: 0.8, perMinute: 60, ttl: 3600, store: 'download', search: flickr, keyHelp: 'Only Flickr Pro accounts can request an API key; ask for a commercial key (the site carries adverts).' },
  nasa: { name: 'NASA Image Library', kind: 'gov', keys: [], trust: 0.95, perMinute: 60, ttl: 86400, store: 'download', search: nasa },
  loc: { name: 'Library of Congress', kind: 'archive', keys: [], trust: 0.95, perMinute: 20, ttl: 86400, store: 'download', search: loc },
  smithsonian: { name: 'Smithsonian Open Access', kind: 'museum', keys: ['SMITHSONIAN_API_KEY'], trust: 0.95, perMinute: 15, ttl: 86400, store: 'download', search: smithsonian, keyHelp: 'Free key from https://api.data.gov/signup/' },
  europeana: { name: 'Europeana', kind: 'archive', keys: ['EUROPEANA_API_KEY'], trust: 0.85, perMinute: 30, ttl: 86400, store: 'download', search: europeana, keyHelp: 'Free key from https://pro.europeana.eu/pages/get-api' },
  // The Met's search answered HTTP 410 (Gone) to every request in the live check of 5 Dec 2026: kept, but off
  met: { name: 'The Met Open Access', kind: 'museum', keys: [], trust: 0.95, perMinute: 60, ttl: 86400, store: 'download', search: met, cost: 9, down: 'answered HTTP 410 (Gone) in the live check of 5 Dec 2026' },
  aic: { name: 'Art Institute of Chicago', kind: 'museum', keys: [], trust: 0.95, perMinute: 50, ttl: 86400, store: 'download', search: aic },
  unsplash: { name: 'Unsplash', kind: 'stock', keys: ['UNSPLASH_ACCESS_KEY'], trust: 0.6, perMinute: 40, ttl: 3600, store: 'hotlink-preferred', search: unsplash, keyHelp: 'Free key from https://unsplash.com/developers (demo: 50 searches/hour).' },
  pexels: { name: 'Pexels', kind: 'stock', keys: ['PEXELS_API_KEY'], trust: 0.6, perMinute: 50, ttl: 3600, store: 'download', search: pexels, keyHelp: 'Free key from https://www.pexels.com/api/' },
  pixabay: { name: 'Pixabay', kind: 'stock', keys: ['PIXABAY_API_KEY'], trust: 0.55, perMinute: 90, ttl: 86400, store: 'download', search: pixabay, keyHelp: 'Free key from https://pixabay.com/api/docs/ (results must be cached 24 h; download, do not hotlink).' },
};
