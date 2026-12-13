// Mandatory licence check. A photo is usable only with evidence of a licence that allows commercial news use
// (Wartabiye TV carries adverts) and changes such as cropping. No evidence = not usable. Same rules as the dashboard
// (images-admin.js licence()) and tools/image_system.py.

const CC = { 'by': 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nd': 'CC BY-ND', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND', 'cc0': 'CC0', 'pdm': 'Public domain' };
const DEEDS = { 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'Public domain': 'https://creativecommons.org/publicdomain/mark/1.0/' };

export function checkLicence(name, url, { provider } = {}) {
  let s = String(name || '').trim();
  const u = String(url || '').toLowerCase();
  if (!s && u) {
    const m = u.match(/creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)\/([\d.]+)/);
    if (m) s = m[2] === 'zero' ? 'CC0' : m[2] === 'mark' ? 'Public domain' : (CC[m[2]] || 'CC ' + m[2].toUpperCase()) + ' ' + m[3];
  }
  const l = s.toLowerCase();
  const out = (ok, extra) => ({ name: s || null, url: url || DEEDS[s] || null, ok, ...extra });
  if (!s) return out(false, { reason: 'no licence stated', commercial: null, modify: null, attribution: null });
  if (/(by-nc|by nc|noncommercial|non-commercial|\bnc\b)/.test(l)) return out(false, { reason: 'non-commercial only (the site carries adverts)', commercial: false, modify: null, attribution: true });
  if (/(by-nd|by nd|noderiv|no derivatives|\bnd\b)/.test(l)) return out(false, { reason: 'no changes allowed (cannot be cropped for the site)', commercial: true, modify: false, attribution: true });
  if (/^(cc0|cc-zero|cc zero|public ?domain|pdm|pd\b|pd-|no known copyright|no known restrictions|us gov|u\.s\. government|not copyrighted)/.test(l))
    return out(true, { family: 'public-domain', commercial: true, modify: true, attribution: false });
  if (/(all rights reserved|copyright|©|editorial use only|permission required|rights reserved)/.test(l)) return out(false, { reason: 'all rights reserved', commercial: false, modify: false, attribution: true });
  if (/^(cc[- ]?by|by\b|attribution)/.test(l)) return out(true, { family: /sa/.test(l) ? 'cc-by-sa' : 'cc-by', commercial: true, modify: true, attribution: true, shareAlike: /sa/.test(l) });
  if (/^unsplash license/.test(l)) return out(true, { family: 'stock', commercial: true, modify: true, attribution: false, restrictions: 'Unsplash License: not for compiling a competing photo service; the API rules ask to credit the photographer and Unsplash.' });
  if (/^pexels license/.test(l)) return out(true, { family: 'stock', commercial: true, modify: true, attribution: false, restrictions: 'Pexels License: identifiable people may not be shown in a bad light or as endorsing something.' });
  if (/^pixabay content license/.test(l)) return out(true, { family: 'stock', commercial: true, modify: true, attribution: false, restrictions: 'Pixabay Content License: no use that portrays identifiable people offensively; trademarks/third-party rights may apply.' });
  return out(false, { reason: 'licence not recognised: check by hand', commercial: null, modify: null, attribution: null });
}

// the credit line that goes under the photo (photo source, creator, licence: no news outlet is named)
export function attributionText(c, L) {
  const parts = [];
  if (c.title && L.attribution) parts.push('“' + String(c.title).slice(0, 80) + '”');
  if (c.author) parts.push(c.author);
  parts.push(c.source);
  if (L.name) parts.push(L.name);
  return 'Sawir: ' + parts.join(' / ');
}
