import test from 'node:test';
import assert from 'node:assert/strict';
import { translate, translateOne } from '../src/translate.js';

const art = { title: 'Muqdisho: 3 xarumood oo cusub', summary: 'Dowladda ayaa furtay 3 xarumood 2026.', body: 'Qoraal.\n\n## Waxa xiga\n\nDhammaad.', imageAlt: 'Sawir' };
const post = b => new Request('https://x/api/translate', { method: 'POST', body: JSON.stringify(b) });

test('translation uses the language model answer and keeps only the article fields', async () => {
  const env = { AI: { run: async (m, i) => /translation only/.test(i.messages[0].content) ? { response: 'Text.\n\n## What next\n\nEnd.' } : ({ response: '```json\n' + JSON.stringify({ title: 'Mogadishu: 3 new centres', summary: 'The government opened 3 centres in 2026.', body: 'Text.\n\n## What next\n\nEnd.', imageAlt: 'Photo', note: 'source: other outlet' }) + '\n```' }) } };
  const r = await (await translate(post({ lang: 'en', ...art }), env)).json();
  assert.equal(r.title, 'Mogadishu: 3 new centres');
  assert.equal(r.note, undefined);
  assert.equal(r.engine, 'llm');
  assert.equal(r.warn, '');
});

test('falls back to paragraph-by-paragraph machine translation and keeps subheadings', async () => {
  const env = { AI: { run: async (m, i) => { if (i.messages) return { response: 'sorry' }; return { translated_text: 'T(' + i.text + ')' }; } } };
  const r = await translateOne(env, 'fr', art);
  assert.equal(r.engine, 'm2m');
  assert.match(r.body, /\n\n## T\(Waxa xiga\)\n\n/);
});

test('without the AI binding the dashboard is told it is off', async () => {
  assert.equal((await (await translate(new Request('https://x/api/translate'), {})).json()).enabled, false);
  assert.equal((await translate(post({ lang: 'en', ...art }), {})).status, 503);
  assert.equal((await translate(post({ lang: 'xx', ...art }), { AI: { run() {} } })).status, 400);
});

test('a long article is translated in parts, and a failing model hands over to the next one', async () => {
  const body = Array.from({ length: 30 }, (_, i) => 'Baaragaraaf ' + i + ' ' + 'x'.repeat(300)).join('\n\n');
  const seen = [];
  const env = { AI: { run: async (m, i) => {
    seen.push(m);
    if (m.includes('gemma')) throw new Error('5018: busy');
    if (/translation only/.test(i.messages[0].content)) return { response: i.messages[1].content.replace(/Baaragaraaf/g, 'Paragraph') };
    return { response: JSON.stringify({ title: 'T', summary: 'S' }) };
  } } };
  const r = await translateOne(env, 'en', { title: 'Cinwaan', summary: 'Soo koobid', body });
  assert.equal(r.engine, 'llm');
  assert.equal(r.body.split('\n\n').length, 30);
  assert.match(r.body, /Paragraph 29/);
  assert.ok(seen.filter(m => m.includes('llama')).length >= 4, 'body sent in several parts');
});

test('an article written in English (or another site language) is translated into Somali and the rest', async () => {
  const seen = [];
  const env = { AI: { run: async (m, i) => { seen.push(i.messages[0].content); return /translation only/.test(i.messages[0].content) ? { response: 'Qoraal.' } : { response: JSON.stringify({ title: 'Muqdisho: 3 xarumood', summary: 'Dowladda 3 xarumood 2026.', body: 'Qoraal.' }) }; } } };
  const en = { from: 'en', title: 'Mogadishu: 3 centres', summary: 'The government opened 3 centres in 2026.', body: 'Text.' };
  const r = await translate(post({ lang: 'so', ...en }), env);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).title, 'Muqdisho: 3 xarumood');
  assert.match(seen[0], /Translate the English text you receive into Somali/);
  assert.equal((await translate(post({ lang: 'fr', ...en, from: 'ar' }), env)).status, 200);
  assert.match(seen[seen.length - 2], /Translate the Arabic text you receive into French/);
  // never into the language it is written in; Somali needs a source in another language
  assert.equal((await translate(post({ lang: 'en', ...en }), env)).status, 400);
  assert.equal((await translate(post({ lang: 'so', ...art }), env)).status, 400);
});
