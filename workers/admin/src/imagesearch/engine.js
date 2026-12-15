// Unified news image search: article → searches → all chosen providers in parallel (each within its own rate limit,
// answers cached where the provider allows it) → duplicates removed → licence and subject checked → ranked → the best
// 3–5 for the editor. If none can be verified the answer says NO VERIFIED IMAGE: the story stays in Sugaya sawir
// until the editor uploads a photo or approves one by hand. Nothing is ever published from here.
import { PROVIDERS } from './providers.js';
import { analyze, buildQueries } from './analyze.js';
import { verify } from './verify.js';
import { attributionText } from './licence.js';
import { hmac } from '../util.js';

// ---- rate limits: a sliding one-minute window per provider (per Worker instance) + a pause after 429/403
const calls = new Map(), pausedUntil = new Map();
function allow(id, perMinute, t = Date.now()) {
  if ((pausedUntil.get(id) || 0) > t) return false;
  const a = (calls.get(id) || []).filter(x => t - x < 60000);
  if (a.length >= perMinute) { calls.set(id, a); return false; }
  a.push(t); calls.set(id, a); return true;
}
export function _resetLimits() { calls.clear(); pausedUntil.clear(); }

const cacheKey = (id, q) => 'https://image-search.cache/' + id + '?q=' + encodeURIComponent(q.toLowerCase());
async function cached(id, q, ttl, fn) {
  const store = typeof caches !== 'undefined' && caches.default;
  if (store) { const hit = await store.match(cacheKey(id, q)).catch(() => null); if (hit) return { results: await hit.json(), cached: true }; }
  const results = await fn();
  if (store && ttl) await store.put(cacheKey(id, q), new Response(JSON.stringify(results), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=' + ttl } })).catch(() => {});
  return { results, cached: false };
}

export function providerStatus(env) {
  return Object.entries(PROVIDERS).map(([id, p]) => {
    const missing = p.keys.filter(k => !env[k]);
    return { id, name: p.name, kind: p.kind, ready: !missing.length && !p.down, down: p.down || null, needs: missing, keyHelp: missing.length ? p.keyHelp || null : null, perMinute: p.perMinute, store: p.store,
      paused: (pausedUntil.get(id) || 0) > Date.now() };
  });
}

// ---- duplicates: same provider id, same file, same Commons file reached through Openverse, or same picture title+author
function dupKey(c) {
  const u = String(c.originalUrl || c.directUrl || '').split('?')[0].replace(/\/\d+px-[^/]+$/, '').replace('/thumb/', '/').toLowerCase();
  const page = String(c.pageUrl || '').split('?')[0].replace(/\/$/, '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
  const commonsFile = /commons\.wikimedia\.org\/wiki\/file:(.+)$/.exec(page);
  return [commonsFile ? 'commons:' + decodeURIComponent(commonsFile[1]).replace(/_/g, ' ') : page, u];
}
export function dedupe(list) {
  const seen = new Set(), out = [];
  for (const c of list) {
    const keys = dupKey(c).concat(c.title && c.author ? [(c.title + '|' + c.author).toLowerCase()] : []);
    if (keys.some(k => k && seen.has(k))) continue;
    keys.forEach(k => k && seen.add(k)); out.push(c);
  }
  return out;
}

// signed link so /api/images/fetch only downloads files this search returned
export async function signUrl(env, url) { return (await hmac('img:' + (env.SESSION_SECRET || 'test'), url)).slice(0, 32); }

/**
 * @param {object} p  { article, mode: headline|person|location|event, q: custom words, providers: [ids], licence: any|pd|cc|stock, max }
 */
export async function findImages(env, p = {}, log = console) {
  const t0 = Date.now();
  const A = analyze(p.article || {});
  const queries = buildQueries(A, p.mode || 'headline', String(p.q || '').trim().slice(0, 120));
  const ORDER = ['wikipedia', 'commons', 'openverse', 'flickr', 'dvids', 'nasa', 'europeana', 'iarchive', 'smithsonian', 'loc', 'wellcome', 'pexels', 'pixabay', 'unsplash', 'aic', 'cleveland', 'met'];
  const want = (p.providers && p.providers.length ? p.providers : Object.keys(PROVIDERS)).filter(id => PROVIDERS[id]).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const stat = {};
  const jobs = [];
  // Cloudflare free plan: at most 50 subrequests (fetch + Cache API) per request. Each search costs its provider calls
  // plus 2 cache operations; searches that do not fit are not sent and the provider says so.
  let budget = +(env.SUBREQUEST_BUDGET || 44);
  const active = [];
  for (const id of want) {
    const P = PROVIDERS[id];
    const missing = P.keys.filter(k => !env[k]);
    if (missing.length) { stat[id] = { state: 'needs-key', needs: missing }; continue; }
    if (P.down && !(p.providers && p.providers.includes(id) && p.tryDown)) { stat[id] = { state: 'down', why: P.down }; continue; }
    // stock providers are not asked for stories about named people (their photos cannot show them)
    if (P.kind === 'stock' && A.namedPersonStory && !p.forceStock) { stat[id] = { state: 'skipped', why: 'stock photos are not used for named people' }; continue; }
    // museum collections only for history/culture stories unless chosen by hand
    if (P.kind === 'museum' && !(p.providers && p.providers.includes(id)) && !/taariikh|dhaqan|history|culture/i.test(String(A.category || '') + A.title)) { stat[id] = { state: 'skipped', why: 'art/museum collection: only for history or culture stories' }; continue; }
    stat[id] = { state: 'ok', queries: 0, results: 0, cached: 0, ms: 0 };
    active.push(id);
  }
  // share the budget: with many sources each one gets fewer searches (best searches first), never fewer than one
  const per = Math.max(1, Math.floor(budget / 3 / Math.max(1, active.length)));
  for (const id of active) {
    const P = PROVIDERS[id];
    // the Wikipedia lead photo is looked up only by the exact name of a person in the story (a page title)
    const names = [...new Set(A.mainPeople.map(x => x.en).concat(A.otherPersons || []))].filter(Boolean);
    const qs = P.personOnly ? names.slice(0, 2) : queries.slice(0, Math.min(per, P.perMinute <= 5 ? 2 : 4));
    if (P.personOnly && !qs.length) { stat[id] = { state: 'skipped', why: 'no named person in the story' }; continue; }
    for (const q of qs) {
      const cost = (P.cost || 1) + 2;
      if (budget < cost) { stat[id].overBudget = (stat[id].overBudget || 0) + 1; continue; }
      budget -= cost;
      jobs.push((async () => {
      const s = stat[id], t = Date.now();
      if (!allow(id, P.perMinute)) { s.limited = (s.limited || 0) + 1; return []; }
      try {
        const r = await cached(id, q, P.ttl, () => P.search(q, env));
        s.queries++; s.results += r.results.length; if (r.cached) s.cached++; s.ms = Math.max(s.ms, Date.now() - t);
        return r.results.map(c => ({ ...c, query: q }));
      } catch (e) {
        s.errors = (s.errors || []).concat(String(e.message || e)).slice(-3);
        if (/HTTP (429|403)/.test(e.message)) pausedUntil.set(id, Date.now() + 5 * 60000);
        return [];
      }
    })());
    }
    if (stat[id].overBudget === qs.length) { stat[id].state = 'skipped'; stat[id].why = 'request limit reached (Cloudflare free plan): untick some sources'; }
  }
  const raw = (await Promise.all(jobs)).flat();
  for (const s of Object.values(stat)) if (s.state === 'ok' && !s.queries && s.errors) s.state = 'error';
  const unique = dedupe(raw.filter(c => /^https:\/\//.test(c.directUrl || '')));
  const checked = unique.map(c => ({ c, v: verify(c, A, { minWidth: p.minWidth || 800 }) }));
  const lic = p.licence || 'any';
  const licOk = v => lic === 'any' || (lic === 'pd' && v.licence.family === 'public-domain') || (lic === 'cc' && /public-domain|cc-by/.test(v.licence.family || '')) || (lic === 'stock' && v.licence.family === 'stock');
  const order = { VERIFIED: 0, CHECK: 1, REJECTED: 2 };
  checked.sort((a, b) => order[a.v.status] - order[b.v.status] || b.v.score - a.v.score);
  const max = Math.min(Math.max(+p.max || 5, 3), 8);
  const good = checked.filter(x => x.v.status !== 'REJECTED' && licOk(x.v)).slice(0, max);
  const out = await Promise.all(good.map(async ({ c, v }) => ({ ...c, sig: await signUrl(env, c.directUrl), score: v.score, status: v.status, checks: v.checks, notes: v.notes,
    licence: { name: v.licence.name, url: v.licence.url, family: v.licence.family, attribution: v.licence.attribution, commercial: v.licence.commercial, modify: v.licence.modify, restrictions: v.licence.restrictions || c.restrictions || null },
    attributionText: attributionText(c, v.licence), imageKind: v.imageKind, store: (PROVIDERS[c.provider] || {}).store })));
  const rejected = checked.filter(x => x.v.status === 'REJECTED').slice(0, 30).map(({ c, v }) => ({ provider: c.provider, source: c.source, title: c.title, thumb: c.thumb, pageUrl: c.pageUrl, reasons: v.reasons, score: v.score }));
  const verified = out.filter(x => x.status === 'VERIFIED').length;
  const result = {
    analysis: { people: A.mainPeople.map(x => ({ name: x.en, role: x.role })), otherPeople: A.extraNames, place: A.mainPlace && A.mainPlace.en, organisations: A.orgs.map(o => o.en), topics: A.topics.map(t => t.id), date: A.date, somali: A.somali, namedPersonStory: A.namedPersonStory },
    queries, providers: stat, candidates: out, rejected, counts: { found: raw.length, unique: unique.length, verified, check: out.length - verified, rejected: checked.length - good.length },
    verdict: verified ? 'VERIFIED_IMAGE_FOUND' : out.length ? 'NEEDS_EDITOR_CHECK' : 'NO_VERIFIED_IMAGE', ms: Date.now() - t0,
  };
  log.log(JSON.stringify({ at: 'image-search', mode: p.mode || 'headline', queries: queries.length, providers: Object.fromEntries(Object.entries(stat).map(([k, s]) => [k, s.state + (s.errors ? ':' + s.errors[0] : '')])), found: raw.length, shown: out.length, verdict: result.verdict, ms: result.ms }));
  return result;
}
