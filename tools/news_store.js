// The full data/news.json for Node scripts and tests (same as tools/news_store.py load()): since 22 Dec 2026
// data/news.json is a small index and the full articles are in data/news-parts/<10 days>.json, listed under "parts".
const fs = require('fs'), path = require('path');
function loadNews(root = path.join(__dirname, '..')) {
  const index = JSON.parse(fs.readFileSync(path.join(root, 'data', 'news.json'), 'utf8'));
  if (!index || !Array.isArray(index.parts)) return index;
  const by = {};
  for (const p of index.parts) {
    let part = null;
    try { part = JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')); } catch (e) { continue; }
    for (const n of (part && part.news) || []) if (n && n.id) by[n.id] = n;
  }
  const { parts, format, ...meta } = index;
  return { ...meta, news: (index.news || []).map(o => by[o.id]).filter(Boolean) };
}
module.exports = { loadNews };
