import test from 'node:test';
import assert from 'node:assert/strict';
import { translate, translateOne } from '../src/translate.js';

const art = { title: 'Muqdisho: 3 xarumood oo cusub', summary: 'Dowladda ayaa furtay 3 xarumood 2026.', body: 'Qoraal.\n\n## Waxa xiga\n\nDhammaad.', imageAlt: 'Sawir' };
const post = b => new Request('https://x/api/translate', { method: 'POST', body: JSON.stringify(b) });

test('translation uses the language model answer and keeps only the article fields', async () => {
  const env = { AI: { run: async (m, i) => ({ response: '```json\n' + JSON.stringify({ title: 'Mogadishu: 3 new centres', summary: 'The government opened 3 centres in 2026.', body: 'Text.\n\n## What next\n\nEnd.', imageAlt: 'Photo', note: 'source: other outlet' }) + '\n```' }) } };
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
