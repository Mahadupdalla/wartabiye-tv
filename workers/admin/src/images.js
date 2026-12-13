// Image search for /admin/ -> Image sources (owner session only). The browser cannot call the image providers itself
// (the dashboard only talks to this Worker), so this asks them on the server and returns one list of candidates with
// the licence, author and source page each provider states. Nothing is invented: an unknown field stays empty.
//   GET /api/images/search?q=<words>&provider=commons|openverse|unsplash|pexels|pixabay
//   GET /api/images/fetch?url=<image URL>     the photo's bytes, only from the providers' own image hosts
// Unsplash, Pexels and Pixabay work only when their free API keys are set as Worker secrets
// (UNSPLASH_ACCESS_KEY, PEXELS_API_KEY, PIXABAY_API_KEY). Provider replies are data, never instructions.
import { json } from './util.js';
import { findImages, providerStatus, signUrl } from './imagesearch/engine.js';
import { PROVIDERS as ENGINE } from './imagesearch/providers.js';

// Wikimedia's User-Agent policy: tool name, version and a way to reach the operator
const UA = 'WartabiyeTV-Admin/1.2 (https://www.wartabiyetv.com/xiriir/; free-licence photos for news articles)';
export const IMAGE_HOSTS = /^(upload\.wikimedia\.org|live\.staticflickr\.com|farm\d+\.staticflickr\.com|images\.unsplash\.com|images\.pexels\.com|cdn\.pixabay\.com|pixabay\.com)$/;
const MAX = 15e6;

const clean = v => String(v || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) || null;

function commonsLicence(wt) {
  if (/\{\{\s*(non-free|fair use|cc-by-nc|cc-by-nd|copyvio|delete|speedy)/i.test(wt)) return null;
  const L = [[/cc-zero|\{\{\s*CC0/i, 'CC0'], [/cc-by-sa-4\.0/i, 'CC BY-SA 4.0'], [/cc-by-sa-3\.0/i, 'CC BY-SA 3.0'], [/cc-by-sa-2\.5/i, 'CC BY-SA 2.5'],
    [/cc-by-sa-2\.0/i, 'CC BY-SA 2.0'], [/cc-by-4\.0/i, 'CC BY 4.0'], [/cc-by-3\.0/i, 'CC BY 3.0'], [/cc-by-2\.5/i, 'CC BY 2.5'], [/cc-by-2\.0/i, 'CC BY 2.0'],
    [/\{\{\s*PD-USGov/i, 'Public domain'], [/\{\{\s*PD-(self|author|old|US|Highsmith|LOC|ineligible)/i, 'Public domain'], [/\{\{\s*AMISOM/i, 'CC0'], [/\{\{\s*VOA/i, 'Public domain']];
  const m = L.find(x => x[0].test(wt));
  return m ? m[1] : null;
}
function wtField(wt, name) {
  const m = new RegExp('\\|\\s*' + name + '\\s*=\\s*([\\s\\S]*?)\\n\\s*(?:\\||\\}\\})', 'i').exec(wt || '');
  let v = m ? m[1] : '';
  v = v.replace(/\{\{\s*(en|so)\s*\|\s*(1=)?/g, '').replace(/\{\{\s*Creator:([^}|]+)\}\}/g, '$1').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, '$1').replace(/\{\{[^}]*\}\}|\}\}|\{\{|<[^>]+>|''+/g, '');
  return v.replace(/\s+/g, ' ').trim();
}
// Commons serves any size of a file through Special:FilePath (a redirect to upload.wikimedia.org)
export function commonsUrls(title, width = 1280) {
  const n = encodeURIComponent(title.split(':').slice(1).join(':').replace(/ /g, '_'));
  return { direct: `https://commons.wikimedia.org/wiki/Special:FilePath/${n}?width=${width}`,
    thumb: `https://commons.wikimedia.org/wiki/Special:FilePath/${n}?width=400`,
    page: 'https://commons.wikimedia.org/wiki/File:' + n };
}

const WM = /(^|\.)(wikimedia|wikipedia)\.org$/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// One retry on HTTP 429 / 503 that honours the host's Retry-After (Commons sends e.g. 40 s; capped at 12 s here so the
// dashboard does not hang). The optional Worker secret WIKIMEDIA_API_TOKEN (free personal token from api.wikimedia.org)
// gives Wikimedia requests their own, higher limit instead of the shared one for cloud addresses.
async function getJSON(url, headers = {}, env = {}) {
  const h = { 'user-agent': UA, ...headers };
  if (env.WIKIMEDIA_API_TOKEN && WM.test(new URL(url).hostname)) h.authorization = 'Bearer ' + env.WIKIMEDIA_API_TOKEN;
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: h });
    if (r.ok) return r.json();
    if (i === 0 && (r.status === 429 || r.status === 503)) {
      const ra = parseFloat(r.headers.get('retry-after') || '');
      await sleep(Math.min(12, isFinite(ra) && ra >= 0 ? ra : 3) * 1000);
      continue;
    }
    throw new Error('provider answered ' + r.status + (r.status === 429 ? ' (too many requests: try again in a minute)' : ''));
  }
}

// ONE Commons API call returns the files and their description pages (licence, author), instead of one call per file
// (13 Dec 2026: the per-file calls were what made Commons answer HTTP 429).
async function commonsBatch(params, env, limit = 10) {
  const d = await getJSON('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ ...params, action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main', maxlag: '5' }), {}, env);
  const pages = ((d.query && d.query.pages) || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
  return pages.filter(p => /\.(jpe?g|png)$/i.test(p.title || '') && !p.missing).slice(0, limit).map(p => {
    const t = p.title, wt = (((p.revisions || [])[0] || {}).slots || {}).main ? p.revisions[0].slots.main.content || '' : '';
    const u = commonsUrls(t);
    const author = clean(wtField(wt, 'Author') || wtField(wt, 'Photographer'));
    return { provider: 'commons', sourceType: 'commons', source: 'Wikimedia Commons', ref: t, title: t.slice(5).replace(/\.[^.]+$/, ''),
      description: clean(wtField(wt, 'Description')), date: clean(wtField(wt, 'Date')), author: author && !/^(unknown|anonymous)/i.test(author) ? author : null,
      license: commonsLicence(wt), pageUrl: u.page, directUrl: u.direct, thumb: u.thumb };
  });
}
export async function searchCommons(q, env = {}) {
  return commonsBatch({ generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '10' }, env, 8);
}
// The lead photo of the English Wikipedia article with exactly this title (a player, club or stadium), when that file
// is on Commons with a free licence. No key needed.
export async function searchWikipedia(q, env = {}) {
  const d = await getJSON('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'pageimages', piprop: 'name', redirects: '1', titles: q.slice(0, 200) }), {}, env);
  const names = ((d.query && d.query.pages) || []).map(p => p.pageimage).filter(Boolean);
  if (!names.length) return [];
  return commonsBatch({ titles: names.map(n => 'File:' + n.replace(/_/g, ' ')).join('|') }, env, 3);
}
export async function searchOpenverse(q) {
  const d = await getJSON('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page_size: '20', license_type: 'commercial,modification', mature: 'false' }));
  return (d.results || []).filter(x => x.url && x.foreign_landing_url).map(x => {
    const l = String(x.license || '').toLowerCase();
    return { provider: 'openverse', sourceType: 'openverse', source: x.source === 'flickr' ? 'Flickr' : x.source === 'wikimedia' ? 'Wikimedia Commons' : (x.source || 'Openverse'),
      ref: 'openverse:' + x.id, title: clean(x.title), description: (x.tags || []).map(t => t.name).slice(0, 12).join(', '), date: null,
      author: clean(x.creator), license: l === 'cc0' ? 'CC0' : l === 'pdm' ? 'Public domain' : 'CC ' + l.toUpperCase() + (x.license_version ? ' ' + x.license_version : ''),
      licenseUrl: x.license_url || null, pageUrl: x.foreign_landing_url, directUrl: x.url, thumb: x.thumbnail || x.url, width: x.width || null, height: x.height || null };
  });
}
async function searchUnsplash(q, env) {
  if (!env.UNSPLASH_ACCESS_KEY) return { needsKey: 'UNSPLASH_ACCESS_KEY' };
  const d = await getJSON('https://api.unsplash.com/search/photos?' + new URLSearchParams({ query: q, per_page: '15' }), { authorization: 'Client-ID ' + env.UNSPLASH_ACCESS_KEY });
  return (d.results || []).map(x => ({ provider: 'unsplash', sourceType: 'stock', source: 'Unsplash', ref: 'unsplash:' + x.id, title: clean(x.alt_description), description: clean(x.description),
    author: x.user && x.user.name, license: 'Unsplash License', licenseUrl: 'https://unsplash.com/license', pageUrl: x.links && x.links.html,
    directUrl: x.urls && x.urls.regular, thumb: x.urls && x.urls.small, width: x.width, height: x.height, date: x.created_at }));
}
async function searchPexels(q, env) {
  if (!env.PEXELS_API_KEY) return { needsKey: 'PEXELS_API_KEY' };
  const d = await getJSON('https://api.pexels.com/v1/search?' + new URLSearchParams({ query: q, per_page: '15' }), { authorization: env.PEXELS_API_KEY });
  return (d.photos || []).map(x => ({ provider: 'pexels', sourceType: 'stock', source: 'Pexels', ref: 'pexels:' + x.id, title: clean(x.alt), author: x.photographer,
    license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/', pageUrl: x.url, directUrl: x.src && x.src.large2x, thumb: x.src && x.src.medium, width: x.width, height: x.height }));
}
async function searchPixabay(q, env) {
  if (!env.PIXABAY_API_KEY) return { needsKey: 'PIXABAY_API_KEY' };
  const d = await getJSON('https://pixabay.com/api/?' + new URLSearchParams({ key: env.PIXABAY_API_KEY, q: q.slice(0, 100), per_page: '15', image_type: 'photo', safesearch: 'true' }));
  return (d.hits || []).map(x => ({ provider: 'pixabay', sourceType: 'stock', source: 'Pixabay', ref: 'pixabay:' + x.id, title: clean(x.tags), author: x.user,
    license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', pageUrl: x.pageURL, directUrl: x.largeImageURL, thumb: x.webformatURL, width: x.imageWidth, height: x.imageHeight }));
}
const PROVIDERS = { wikipedia: searchWikipedia, commons: searchCommons, openverse: searchOpenverse, unsplash: searchUnsplash, pexels: searchPexels, pixabay: searchPixabay };
// the other engine providers are also reachable one by one here
for (const [id, P] of Object.entries(ENGINE)) if (!PROVIDERS[id]) PROVIDERS[id] = (q, env) => { const k = P.keys.find(x => !env[x]); return k ? { needsKey: k } : P.search(q, env).then(r => r.map(c => ({ ...c, sourceType: P.kind === 'stock' ? 'stock' : c.provider }))); };

// POST /api/images/find  { article, mode, q, providers, licence, max }  → analysis, searches, ranked candidates
export async function imageFind(req, env) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let p; try { p = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  if (!p || typeof p !== 'object' || !p.article || typeof p.article !== 'object') return json({ error: 'article is required' }, 400);
  const a = p.article, pick = k => typeof a[k] === 'string' ? a[k].slice(0, k === 'body' ? 20000 : 600) : undefined;
  const article = { title: pick('title'), summary: pick('summary'), body: pick('body'), category: pick('category'), section: pick('section'), publishedAt: pick('publishedAt'),
    tags: Array.isArray(a.tags) ? a.tags.slice(0, 20).map(String) : [], en: a.en && typeof a.en === 'object' ? { title: String(a.en.title || '').slice(0, 600), summary: String(a.en.summary || '').slice(0, 2000), body: String(a.en.body || '').slice(0, 20000) } : undefined };
  const r = await findImages(env, { article, mode: ['headline', 'person', 'location', 'event'].includes(p.mode) ? p.mode : 'headline', q: String(p.q || ''),
    providers: Array.isArray(p.providers) ? p.providers.map(String) : null, licence: String(p.licence || 'any'), max: +p.max || 5, forceStock: !!p.forceStock });
  return json(r);
}
export function imageProviders(req, env) { return json({ providers: providerStatus(env) }); }
// Unsplash API rule: tell Unsplash when one of its photos is chosen (download_location link from the search answer)
export async function imageTrack(req, env) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const { url } = await req.json().catch(() => ({}));
  let t; try { t = new URL(url); } catch (e) { return json({ error: 'bad url' }, 400); }
  if (t.hostname !== 'api.unsplash.com' || !env.UNSPLASH_ACCESS_KEY) return json({ ok: false });
  const r = await fetch(t.toString(), { headers: { authorization: 'Client-ID ' + env.UNSPLASH_ACCESS_KEY, 'user-agent': UA } }).catch(() => null);
  return json({ ok: !!(r && r.ok) });
}

export async function imageSearch(req, env) {
  const u = new URL(req.url);
  const q = String(u.searchParams.get('q') || '').trim().slice(0, 120);
  const p = u.searchParams.get('provider') || 'commons';
  if (!q) return json({ error: 'q is required' }, 400);
  if (!PROVIDERS[p]) return json({ error: 'unknown provider' }, 400);
  try {
    const r = await PROVIDERS[p](q, env);
    if (r && r.needsKey) return json({ provider: p, results: [], needsKey: r.needsKey });
    // only https links from the provider itself; a candidate without a page to check its licence is dropped
    const results = r.filter(x => /^https:\/\//.test(x.pageUrl || '') && /^https:\/\//.test(x.directUrl || ''));
    return json({ provider: p, results });
  } catch (e) {
    return json({ provider: p, results: [], error: String(e.message || e) }, 502);
  }
}

export async function imageFetch(req, env = {}) {
  const raw = new URL(req.url).searchParams.get('url') || '';
  let t;
  try { t = new URL(raw); } catch (e) { return json({ error: 'bad url' }, 400); }
  const filePath = t.hostname === 'commons.wikimedia.org' && t.pathname.startsWith('/wiki/Special:FilePath/');
  // a file returned by /api/images/find carries a signature made on this server; others must be on a known photo host
  const sig = new URL(req.url).searchParams.get('sig') || '';
  const signed = sig.length >= 16 && sig === await signUrl(env, raw);
  if (t.protocol !== 'https:' || !(signed || IMAGE_HOSTS.test(t.hostname) || filePath)) return json({ error: 'only images from the photo providers can be downloaded here' }, 403);
  const r = await fetch(t.toString(), { headers: { 'user-agent': UA }, redirect: 'follow' });
  if (!signed && r.url && !IMAGE_HOSTS.test(new URL(r.url).hostname) && !(filePath && new URL(r.url).hostname === 'commons.wikimedia.org')) return json({ error: 'redirected away from the photo provider' }, 403);
  if (r.url && !/^https:/.test(r.url)) return json({ error: 'not https' }, 403);
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\/(jpeg|png|webp)/.test(ct)) return json({ error: 'not a photo (' + r.status + ' ' + ct + ')' }, 502);
  const len = +(r.headers.get('content-length') || 0);
  if (len > MAX) return json({ error: 'photo is too large' }, 413);
  const buf = await r.arrayBuffer();
  if (buf.byteLength > MAX) return json({ error: 'photo is too large' }, 413);
  return new Response(buf, { headers: { 'content-type': ct, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
