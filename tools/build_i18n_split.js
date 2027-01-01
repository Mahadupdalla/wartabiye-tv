/*! © 2026 Wartabiye TV. All Rights Reserved. */
/* One small interface-text file per language for visitors (1 Jan 2027, faster pages on phones).

   assets/i18n.js and assets/media-i18n.js hold the interface words of all eleven languages (about 335 KB). A visitor
   needs only one language, so every page used to download ten languages it never shows. This script runs both files
   (as the browser would) and writes assets/min/i18n-<language>.min.js: the same window.WT_* objects, but with only
   Somali (the fallback for any missing word) and that one language.
   Objects that are not split by language (WT_TAX: names in every language, by position) are kept whole.
   The pages load the file of the reader's language (tools/build_min.py, rewrite()); a reader who switches language
   gets the new file first (assets/app.js, needUI()). The readable assets/i18n.js stays the one source: edit that.

   Usage: node tools/build_i18n_split.js <out dir>      writes the files, prints their sizes as JSON
          node tools/build_i18n_split.js --test          checks that every language file gives the same words */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.dirname(__dirname);
const LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es', 'zh', 'ru'];
const SOURCES = ['assets/i18n.js', 'assets/media-i18n.js'];
const COPYRIGHT = '/*! © 2026 Wartabiye TV. All Rights Reserved. This code, design, text and branding are the property of Wartabiye TV; copying, reuse or redistribution without written permission is prohibited. */';

function run(files) {
  const window = {};
  const ctx = vm.createContext({ window, Object, Array, JSON });
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  return JSON.parse(JSON.stringify(window));   // plain data only (the files hold words, no functions)
}

function byLang(o) {
  return o && typeof o === 'object' && !Array.isArray(o) && o.so && o.en && typeof o.so === 'object' &&
    Object.keys(o).every(k => LANGS.includes(k));
}

function pick(all, l) {
  const out = {};
  for (const g of Object.keys(all).sort()) {
    const o = all[g];
    if (byLang(o)) { out[g] = {}; for (const k of ['so', l]) if (o[k]) out[g][k] = o[k]; }
    else out[g] = o;
  }
  return out;
}

// merges into the objects already on the page, so a second language file (a reader who switches) simply adds its words
const MERGE = '(function(d){var W=window,g,k;for(g in d){if(!W[g]||typeof W[g]!=="object")W[g]={};for(k in d[g])W[g][k]=d[g][k]}})';

function text(all, l) {
  return COPYRIGHT + '\n' + MERGE + '(' + JSON.stringify(pick(all, l)) + ');\n';
}

function build(outDir) {
  const all = run(SOURCES.map(f => path.join(root, f)));
  const sizes = {};
  for (const l of LANGS) {
    const f = path.join(outDir, 'i18n-' + l + '.min.js');
    fs.writeFileSync(f, text(all, l));
    sizes[l] = fs.statSync(f).size;
  }
  return sizes;
}

function test() {
  const all = run(SOURCES.map(f => path.join(root, f)));
  let n = 0;
  for (const l of LANGS) {
    const w = {};
    vm.runInContext(text(all, l), vm.createContext({ window: w }));
    for (const g of Object.keys(all)) {
      const want = byLang(all[g]) ? { so: all[g].so, [l]: all[g][l] } : all[g];
      for (const k of Object.keys(want)) if (want[k] === undefined) delete want[k];
      if (JSON.stringify(w[g]) !== JSON.stringify(Object.fromEntries(Object.keys(w[g]).map(k => [k, want[k]]))) ||
          Object.keys(w[g]).length !== Object.keys(want).length) throw new Error(`${g} differs in the ${l} file`);
      n++;
    }
    if (!w.WT_I18N || !w.WT_I18N[l] || !w.WT_I18N[l].menu) throw new Error(`no interface words for ${l}`);
  }
  // a second file adds its language and keeps the first
  const w = {};
  vm.runInContext(text(all, 'ar'), vm.createContext({ window: w }));
  vm.runInContext(text(all, 'de'), vm.createContext({ window: w }));
  if (!w.WT_I18N.ar || !w.WT_I18N.de) throw new Error('switching language lost the first language');
  console.log(`i18n split ok: ${LANGS.length} languages, ${n} objects checked`);
}

if (require.main === module) {
  if (process.argv[2] === '--test') test();
  else console.log(JSON.stringify(build(process.argv[2] || path.join(root, 'assets', 'min'))));
}
module.exports = { build, test, LANGS, SOURCES };
