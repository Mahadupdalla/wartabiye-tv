// One-tick translation for the owner's articles: Somali -> en, ar, fr, nl, it, de, tr, es.
// Runs on Cloudflare Workers AI through the Worker's own "AI" binding (free plan: 10 000 neurons a day, about 15
// articles in all eight languages). No API key, no paid service. Without the binding the dashboard says so and the
// automatic news task translates the article later, as before.
import { json } from './util.js';

export const LANGS = { en: 'English', ar: 'Arabic', fr: 'French', nl: 'Dutch', it: 'Italian', de: 'German', tr: 'Turkish', es: 'Spanish' };
const FIELDS = ['title', 'summary', 'body', 'imageAlt'];
export const MODEL = '@cf/google/gemma-3-12b-it';
const FALLBACK = '@cf/meta/m2m100-1.2b';

const clean = s => String(s == null ? '' : s).replace(/\r\n/g, '\n').trim();
const digits = s => (String(s).match(/\d+/g) || []).sort().join(',');

function prompt(lang, src) {
  return [
    { role: 'system', content: `You are the professional translator of Wartabiye TV, a Somali news website. Translate the Somali news article you receive into ${LANGS[lang]}. Rules: translate faithfully and completely, in clear news style; keep every name, number, date and quotation exactly; keep the paragraph breaks (empty lines) and any line starting with "## " as a subheading starting with "## "; keep "Wartabiye TV" unchanged; do not add notes, comments, explanations, sources or any text that is not in the article. Answer with JSON only: {"title": "...", "summary": "...", "body": "...", "imageAlt": "..."} (an empty field stays empty).` },
    { role: 'user', content: JSON.stringify(src) },
  ];
}

function parse(out) {
  let t = typeof out === 'string' ? out : out && (out.response ?? out.result?.response);
  if (t && typeof t === 'object') return t;
  t = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
}

async function viaLLM(env, lang, src) {
  const out = await env.AI.run(MODEL, { messages: prompt(lang, src), max_tokens: 4096, temperature: 0.2 });
  const j = parse(out);
  if (!j || !clean(j.title) || (src.body && !clean(j.body))) throw new Error('bad model answer');
  return j;
}

// plain machine translation, paragraph by paragraph (used when the language model gives no usable answer)
async function viaM2M(env, lang, src) {
  const one = async s => {
    if (!clean(s)) return '';
    const head = /^##\s+/.test(s);
    const r = await env.AI.run(FALLBACK, { text: s.replace(/^##\s+/, ''), source_lang: 'so', target_lang: lang });
    return (head ? '## ' : '') + clean(r && r.translated_text);
  };
  const o = {};
  for (const k of FIELDS) {
    if (k === 'body') o.body = (await Promise.all(clean(src.body).split(/\n{2,}/).map(one))).filter(Boolean).join('\n\n');
    else o[k] = await one(src[k]);
  }
  if (!clean(o.title)) throw new Error('no translation');
  return o;
}

export async function translateOne(env, lang, input) {
  const src = {}; for (const k of FIELDS) src[k] = clean(input[k]);
  let t, engine = 'llm';
  try { t = await viaLLM(env, lang, src); }
  catch (e) {
    engine = 'm2m';
    try { t = await viaM2M(env, lang, src); }
    catch (e2) { e2.llm = (e && e.message) || String(e); throw e2; }
  }
  const res = {};
  for (const k of FIELDS) { const v = clean(t[k]); if (src[k] && v) res[k] = v; }
  // never add a different outlet's name or a note: the result has the same fields as the Somali text, nothing more
  const warn = digits(src.title + src.summary + src.body) !== digits((res.title || '') + (res.summary || '') + (res.body || '')) ? 'numbers differ: check' : '';
  return { ...res, engine, warn };
}

// POST /api/translate {lang, title, summary, body, imageAlt}  ->  {title, summary, body, imageAlt}
// GET  /api/translate                                         ->  {enabled, langs}
export async function translate(req, env) {
  if (req.method === 'GET') return json({ enabled: !!(env.AI && env.AI.run), langs: Object.keys(LANGS), model: MODEL });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!env.AI || !env.AI.run) return json({ error: 'not_enabled', message: 'Automatic translation is not switched on for this dashboard yet.' }, 503);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  if (!LANGS[b.lang]) return json({ error: 'bad_lang' }, 400);
  if (!clean(b.title)) return json({ error: 'empty' }, 400);
  if (FIELDS.reduce((n, k) => n + clean(b[k]).length, 0) > 40000) return json({ error: 'too_long' }, 413);
  try { return json(await translateOne(env, b.lang, b)); }
  catch (e) { console.error('translate', b.lang, e && e.message); return json({ error: 'failed', message: 'The translator did not answer. Try again in a minute.' }, 502); }
}
