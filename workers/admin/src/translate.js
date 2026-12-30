// One-tick translation for the owner's articles: Somali -> en, ar, fr, nl, it, de, tr, es, zh, ru.
// Runs on Cloudflare Workers AI through the Worker's own "AI" binding (free plan: 10 000 neurons a day, about 15
// articles in all eight languages). No API key, no paid service. Without the binding the dashboard says so and the
// automatic news task translates the article later, as before.
import { json } from './util.js';

export const LANGS = { en: 'English', ar: 'Arabic', fr: 'French', nl: 'Dutch', it: 'Italian', de: 'German', tr: 'Turkish', es: 'Spanish', zh: 'Simplified Chinese', ru: 'Russian' };
const FIELDS = ['title', 'summary', 'body', 'imageAlt'];
// source languages: Somali (most of the owner's articles), or any of the site's other languages: an article the owner
// writes in English, Arabic, French... (the editor's "Written in", 30 Dec 2026) is published in that language and
// translated into Somali and the rest; job adverts of the Jobs page (shaqooyin/, tools/jobs_feed.py) are in English
export const FROM = { so: 'Somali', en: 'English', ar: 'Arabic', fr: 'French', nl: 'Dutch', it: 'Italian', de: 'German', tr: 'Turkish', es: 'Spanish' };
const TARGETS = { so: 'Somali', ...LANGS };
const fromOf = f => (FROM[f] ? f : 'so');
export const okLang = (lang, from) => !!(lang !== fromOf(from) && (fromOf(from) === 'so' ? LANGS[lang] : TARGETS[lang]));
// Gemma 3 is not open to this Cloudflare account (error 5018, found 18 Dec 2026). Llama 4 Scout translates Somali well
// and costs about a third of Llama 3.3 70B in the free daily allowance (10 000 neurons).
export const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const FALLBACK = '@cf/meta/m2m100-1.2b';

// Somali government words that models confuse (found in a real test, 20 Dec 2026: "Gaashaandhigga" became "Interior")
const GLOSSARY = 'Somali terms (use exactly these meanings): Wasaaradda Gaashaandhigga / Wasiirka Gaashaandhigga = Ministry / Minister of Defence; '
  + 'Wasaaradda Arrimaha Gudaha = Ministry of Interior; Wasaaradda Amniga Gudaha = Ministry of Internal Security; Wasaaradda Arrimaha Dibadda = Ministry of Foreign Affairs; '
  + 'Wasaaradda Maaliyadda = Ministry of Finance; Ra\'iisul Wasaare = Prime Minister; Madaxweyne = President; Guddoomiye = Chairman/Speaker; Golaha Shacabka = House of the People (lower house of parliament); '
  + 'Golaha Aqalka Sare = Upper House (Senate); Ciidanka Xoogga Dalka (XDS) = Somali National Army (SNA); Taliska Ciidanka Xoogga Dalka = Somali National Army Command; '
  + 'Hay\'adda Sirdoonka iyo Nabad Sugidda Qaranka (NISA) = National Intelligence and Security Agency (NISA); Booliska = Police; Dowladda Federaalka = Federal Government; '
  + 'Dowlad Goboleed / Maamul Goboleed = Federal Member State; Mucaaradka = the opposition; Shabeellaha Hoose = Lower Shabelle; Shabeellaha Dhexe = Middle Shabelle; '
  + 'Jubbada Hoose = Lower Juba; Banaadir = Banadir. Never replace one ministry or office with another.';

const clean = s => String(s == null ? '' : s).replace(/\r\n/g, '\n').trim();
const digits = s => (String(s).match(/\d+/g) || []).sort().join(',');

function prompt(lang, src, from = 'so') {
  return [
    { role: 'system', content: `You are the professional translator of Wartabiye TV, a Somali news website. Translate the ${FROM[from]} ${from === 'so' ? 'news article' : 'text'} you receive into ${TARGETS[lang]}. Rules: translate faithfully and completely, in clear news style; keep every name, number, date and quotation exactly; keep the paragraph breaks (empty lines) and any line starting with "## " as a subheading starting with "## "; keep "Wartabiye TV" unchanged; ${GLOSSARY} Do not add notes, comments, explanations, sources or any text that is not in the article. Answer with JSON only: {"title": "...", "summary": "...", "body": "...", "imageAlt": "..."} (an empty field stays empty).` },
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

// language models tried in order (a model that is busy, removed or refuses goes to the next one)
export const MODELS = [MODEL, '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/mistralai/mistral-small-3.1-24b-instruct'];
const QUOTA = /\b4006\b|daily free allocation/i;
const CHUNK = 3500; // characters of body per request: long articles are translated in parts, so no answer is cut off

function chunks(body) {
  const out = []; let cur = '';
  for (const p of clean(body).split(/\n{2,}/)) {
    if (cur && cur.length + p.length > CHUNK) { out.push(cur); cur = ''; }
    cur = cur ? cur + '\n\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
}

async function ask(env, model, messages) {
  const out = await env.AI.run(model, { messages, max_tokens: 4096, temperature: 0.2 });
  const t = typeof out === 'string' ? out : out && (out.response ?? out.result?.response);
  return t;
}

function bodyPrompt(lang, text, from = 'so') {
  return [
    { role: 'system', content: `You are the professional translator of Wartabiye TV, a Somali news website. Translate the ${FROM[from]} text you receive into ${TARGETS[lang]}. Rules: translate faithfully and completely, in clear news style; keep every name, number, date and quotation exactly, with the same digits; keep the paragraph breaks (empty lines); keep a line starting with "## " as a subheading starting with "## ", a line starting with ">" as a quotation starting with ">", and **bold** marks; keep "Wartabiye TV" unchanged. ${GLOSSARY} Answer with the translation only: no title, no notes, no comments, no explanations.` },
    { role: 'user', content: text },
  ];
}

async function viaModel(env, model, lang, src, from = 'so') {
  const head = { title: src.title, summary: src.summary, imageAlt: src.imageAlt };
  const j = parse(await ask(env, model, prompt(lang, { ...head, body: '' }, from)));
  if (!j || !clean(j.title)) throw new Error(model + ': bad answer for the headline');
  let body = '';
  if (src.body) {
    const parts = [];
    for (const c of chunks(src.body)) {
      const t = clean(await ask(env, model, bodyPrompt(lang, c, from))).replace(/^```\w*\s*|```$/g, '').trim();
      if (!t || t.length < 0.4 * c.length) throw new Error(model + ': short or empty body answer');
      parts.push(t);
    }
    body = parts.join('\n\n');
  }
  return { title: j.title, summary: j.summary, imageAlt: j.imageAlt, body };
}

async function viaLLM(env, lang, src, from = 'so') {
  const errs = [];
  for (const m of MODELS) {
    try { return await viaModel(env, m, lang, src, from); }
    catch (e) {
      const msg = String((e && e.message) || e);
      if (QUOTA.test(msg)) { const q = new Error('quota: ' + msg.slice(0, 200)); q.quota = true; throw q; } // the day's allowance is used up
      errs.push(msg.slice(0, 200));
    }
  }
  throw new Error(errs.join(' | '));
}

// plain machine translation, paragraph by paragraph (used when the language model gives no usable answer)
async function viaM2M(env, lang, src, from = 'so') {
  if (clean(src.body).split(/\n{2,}/).length > 40) throw new Error('too many paragraphs for the plain machine translation');
  const one = async s => {
    if (!clean(s)) return '';
    const head = /^##\s+/.test(s);
    const r = await env.AI.run(FALLBACK, { text: s.replace(/^##\s+/, ''), source_lang: from, target_lang: lang });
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
  const from = fromOf(input.from);
  let t, engine = 'llm';
  try { t = await viaLLM(env, lang, src, from); }
  catch (e) {
    if (e && e.quota) throw e;
    engine = 'm2m';
    try { t = await viaM2M(env, lang, src, from); }
    catch (e2) { e2.llm = (e && e.message) || String(e); throw e2; }
  }
  const res = {};
  for (const k of FIELDS) { const v = clean(t[k]); if (src[k] && v) res[k] = v; }
  // never add a different outlet's name or a note: the result has the same fields as the Somali text, nothing more
  const warn = digits(src.title + src.summary + src.body) !== digits((res.title || '') + (res.summary || '') + (res.body || '')) ? 'numbers differ: check' : '';
  return { ...res, engine, warn };
}

// POST /api/translate {lang, title, summary, body, imageAlt, from?}  ->  {title, summary, body, imageAlt}
// GET  /api/translate                                         ->  {enabled, langs}
export async function translate(req, env) {
  if (req.method === 'GET') return json({ enabled: !!(env.AI && env.AI.run), langs: Object.keys(LANGS), model: MODEL });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!env.AI || !env.AI.run) return json({ error: 'not_enabled', message: 'Automatic translation is not switched on for this dashboard yet.' }, 503);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  if (!okLang(b.lang, b.from)) return json({ error: 'bad_lang' }, 400);
  if (!clean(b.title)) return json({ error: 'empty' }, 400);
  if (FIELDS.reduce((n, k) => n + clean(b[k]).length, 0) > 40000) return json({ error: 'too_long' }, 413);
  try { return json(await translateOne(env, b.lang, b)); }
  catch (e) { console.error('translate', b.lang, e && e.message); return json({ error: 'failed', message: 'The translator did not answer. Try again in a minute.' }, 502); }
}
