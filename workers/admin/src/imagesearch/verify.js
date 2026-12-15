// Checks every candidate against the article and gives it a relevance score (0–100) and a verification status.
// The checks use what the provider states about the photo (caption, description, categories, tags, date, size,
// licence). They cannot look at faces: "correct person" means the photo's own caption names that person and no
// other person from the dictionary is named instead. When this cannot be shown, the photo is not VERIFIED.
//   VERIFIED  : licence OK, subject confirmed by the caption (person / place / event), quality OK
//   CHECK     : licence OK and relevant, but the editor must confirm it shows the right thing (e.g. place-only match)
//   REJECTED  : with the reasons (wrong person, licence, AI, graphic, too small, unrelated …)
import { PEOPLE, captionNames, placesIn, norm } from './entities.js';
import { checkLicence } from './licence.js';
import { PROVIDERS } from './providers.js';
import { FLICKR_ACCOUNTS } from './directory.js';

// the source directory's verdict on a Flickr account (category A = verified free, B = conditional), from its page link
export function directoryEntry(c) {
  const m = /flickr\.com\/photos\/([^/?#]+)/i.exec(String(c.pageUrl || ''));
  return m ? FLICKR_ACCOUNTS[decodeURIComponent(m[1]).toLowerCase()] || null : null;
}

const AI = /\b(ai[- ]generated|ai art|generative ai|midjourney|stable diffusion|dall[- ·]?e|text-to-image|ai image|made with ai|ai[- ]created|neural network art|firefly)\b/i;
const GRAPHIC = /\b(screenshot|screen shot|infographic|logo|coat of arms|flag of|seal of|emblem|map of|locator map|location map|diagram|chart|poster|banner|clip ?art|vector|icon|illustration|render(ing)?|3d model|cartoon|meme|template|mockup|collage)\b/i;
const WATERMARK = /\b(watermark(ed)?|getty images|shutterstock|alamy|istock|dreamstime|123rf|depositphotos)\b/i;
const AGENCY = /\b(reuters|associated press|ap photo|afp|agence france|getty|epa|anadolu|xinhua|tass|dpa|ansa|efe)\b/i;

const yearOf = d => { const m = String(d || '').match(/\b(19|20)\d{2}\b/); return m ? +m[0] : null; };
const daysBetween = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) ? Math.abs(x - y) / 864e5 : null; };

export function verify(c, A, opts = {}) {
  const P = PROVIDERS[c.provider] || {};
  const caption = [c.title, c.description, (c.tags || []).join(' '), c.ref].join(' \n ');
  const capN = norm(caption);
  const reasons = [], notes = [], checks = {};
  let score = 0;

  // licence (mandatory)
  const L = checkLicence(c.license, c.licenseUrl, { provider: c.provider });
  checks.licence = L.ok;
  if (!L.ok) reasons.push('licence: ' + L.reason);
  if (!/^https:\/\//.test(c.pageUrl || '')) reasons.push('no original page to check the licence');
  if (AGENCY.test([c.author, c.description, c.restrictions].join(' '))) reasons.push('news-agency photo (all rights reserved)');
  if (L.ok && L.attribution && !c.author) reasons.push('licence needs a credit but the creator is unknown');

  // real photograph?
  if (AI.test(caption)) reasons.push('AI-generated image');
  if (GRAPHIC.test(c.title || '') || GRAPHIC.test((c.tags || []).slice(0, 8).join(' '))) reasons.push('graphic, map, logo or screenshot, not a photograph');
  if (WATERMARK.test(caption)) reasons.push('watermarked / stock-agency image');
  if (c.mediaType === 'artwork' || c.mediaType === 'object') reasons.push('museum artwork/object, not a news photograph');
  if (/\.png($|\?)/i.test(c.originalUrl || c.directUrl || '') && !/photo/i.test(caption)) { notes.push('PNG file: often a graphic'); score -= 5; }
  checks.photograph = !reasons.some(r => /AI|graphic|artwork|watermark/.test(r));

  // quality
  const w = +c.width || 0, h = +c.height || 0;
  if (w && w < (opts.minWidth || 800)) reasons.push('too small (' + w + ' px wide)');
  else if (w >= 1200) score += 10; else if (w) score += 4; else notes.push('size not stated');
  if (w && h) { if (w / h >= 1.25) score += 6; else if (w / h < 0.9) { score -= 6; notes.push('portrait format (will be cropped)'); } }
  checks.quality = !(w && w < (opts.minWidth || 800));

  // the right person
  const wanted = A.mainPeople;
  const named = PEOPLE.filter(p => captionNames(caption, p));
  checks.person = wanted.length ? 'none' : 'n/a';
  if (wanted.length) {
    const hit = wanted.filter(p => named.includes(p));
    const others = named.filter(p => !wanted.includes(p) && !A.people.includes(p));
    if (hit.length) {
      score += 45; checks.person = 'confirmed';
      if (hit.some(p => captionNames(c.title || '', p))) score += 6; // named in the photo's own title
      if (others.length) { notes.push('also names ' + others.map(p => p.en).join(', ')); score -= 6; }
    }
    else if (others.length) reasons.push('shows a different person (' + others.map(p => p.en).join(', ') + '), not ' + wanted.map(p => p.en).join(' / '));
    else reasons.push('caption does not name ' + wanted.map(p => p.en).join(' / '));
    if (P.kind === 'stock') reasons.push('stock photo for a story about a named person');
  } else {
    // a person who is not in the dictionary: the caption must carry at least two parts of the name, in order
    const ext = (A.otherPersons || []).filter(n => { const parts = norm(n).split(' '); return parts.some((w, i) => i < parts.length - 1 && capN.includes(w + ' ' + parts[i + 1])); });
    if ((A.otherPersons || []).length) {
      if (ext.length) { score += 40; checks.person = 'confirmed'; } else checks.person = 'none';
    }
    // a photo of a known politician who is not in this story is never used for it
    const stranger = named.filter(p => !A.people.includes(p));
    if (stranger.length) reasons.push('shows ' + stranger.map(p => p.en).join(', ') + ', who is not in this story');
    if (A.namedPersonStory && P.kind === 'stock') reasons.push('stock photo for a story about a named person');
  }

  // place / country
  const cp = placesIn(caption);
  const storyC = [...new Set(A.places.map(p => p.country))], capC = [...new Set(cp.map(p => p.country))];
  checks.place = 'n/a';
  if (A.mainPlace) {
    if (cp.some(p => p.en === A.mainPlace.en)) { score += 20; checks.place = 'confirmed'; }
    else if (cp.some(p => storyC.includes(p.country))) { score += 12; checks.place = 'same country'; }
    else if (cp.length && !cp.some(p => storyC.includes(p.country)) && !wanted.length) { reasons.push('different country (' + cp.map(p => p.en).slice(0, 2).join(', ') + ')'); checks.place = 'wrong'; }
    else { checks.place = 'not stated'; if (!wanted.length) score -= 5; }
  }

  // a story about two or more countries (e.g. Somalia and Turkey) needs a photo that names at least two of them;
  // a photo that names only other countries is not this story
  const both = storyC.length >= 2 ? storyC.filter(x => capC.includes(x)).length >= 2 : true;
  const foreign = capC.filter(x => !storyC.includes(x));
  if (storyC.length >= 2 && !wanted.length && !both) notes.push('does not show both ' + storyC.slice(0, 2).join(' and '));
  if (foreign.length && storyC.length) { notes.push('also names ' + foreign.slice(0, 2).join(', ')); score -= 8; }

  // event / topic words and institutions
  const ev = A.topics[0];
  if (ev && ev.words.concat(ev.q.join(' ').split(' ')).some(x => x.length > 3 && capN.includes(norm(x)))) { score += 10; checks.event = 'topic matches'; } else checks.event = ev ? 'not confirmed' : 'n/a';
  if (A.orgs.some(o => [o.en, ...o.aka].some(n => n.length > 3 && capN.includes(norm(n))))) score += 6;
  // headline words other than the place names (a street photo of the right city is not the event)
  const placeWords = new Set(A.places.flatMap(p => [p.en, ...p.aka]).flatMap(n => norm(n).split(' ')));
  const kw = norm(A.enTitle).split(' ').filter(x => x.length > 4 && !placeWords.has(x));
  const kwHits = kw.filter(x => capN.includes(x)).length;
  score += Math.min(10, kwHits * 3);
  if (!wanted.length && !checks.place.startsWith('confirmed') && checks.place !== 'same country' && !kwHits && checks.event !== 'topic matches') reasons.push('nothing in the caption links it to this story');

  // date
  const y = yearOf(c.date), ay = yearOf(A.date);
  const dd = daysBetween(c.date, A.date);
  checks.date = !c.date ? 'unknown' : dd != null && dd <= 3 ? 'same event dates' : y && ay ? (ay - y) + (ay - y === 1 ? ' year' : ' years') + ' before the story' : 'stated';
  if (dd != null && dd <= 3) score += 8;
  // current news: photos from this year (2026) first (Mahad's rule, 15 Dec 2026)
  if (y && ay) score += ay - y <= 0 ? 10 : ay - y === 1 ? 6 : ay - y <= 3 ? 2 : ay - y >= 8 ? -4 : 0;
  // the Wikipedia lead photo is the person's current reference portrait
  if (c.provider === 'wikipedia' && checks.person === 'confirmed') score += 6;
  // Wikipedia's own description of the person, so the editor can confirm the CURRENT office (e.g. "former …")
  if (c.personDescription) { notes.push('Wikipedia: ' + c.personDescription); if (/\bformer\b/i.test(c.personDescription)) notes.push('Wikipedia calls this person a FORMER office-holder: check the story is about the same person'); }
  if (y && ay && y > ay + 0) reasons.push('dated after the story');
  if (y && ay && ay - y > 12 && wanted.length) { notes.push('old photo (' + y + ')'); score -= 6; }
  if (y && y < 1990 && !/history|taariikh/i.test(A.category || '')) { notes.push('historical photo'); score -= 10; }

  // source trust (+ the directory: a checked free Flickr account, Somalia-first sources ranked higher)
  score += Math.round((P.trust || 0.5) * 8);
  const D = directoryEntry(c);
  if (D) { notes.push('source directory: ' + D[1] + ' (category ' + D[0] + (D[2] === 1 ? ', Somalia source' : D[2] === 2 ? ', East Africa source' : '') + ')'); score += (D[0] === 'A' ? 3 : 1) + (D[2] === 1 ? 4 : D[2] === 2 ? 2 : 0); checks.directory = D[0]; }
  // the highest possible sum is about 123: scale to 0–100
  score = Math.max(0, Math.min(100, Math.round(score * 100 / 129)));
  const usable = !reasons.length;
  const confirmed = wanted.length || (A.otherPersons || []).length ? checks.person === 'confirmed'
    : both && !foreign.length && (checks.place === 'confirmed' ? (checks.event === 'topic matches' || kwHits >= 2) : checks.place === 'same country' && checks.event === 'topic matches' && kwHits >= 1);
  const status = !usable ? 'REJECTED' : confirmed && score >= 35 ? 'VERIFIED' : 'CHECK';
  // a photo from another date is never presented as the event itself
  // stock photos and photos without the date they were taken are always shown as earlier/illustrative photos
  const eventPhoto = P.kind !== 'stock' && checks.date === 'same event dates' && (wanted.length ? checks.person === 'confirmed' : checks.place === 'confirmed') && checks.place !== 'not stated';
  if (!c.date) notes.push('date taken not stated: treat as an earlier photo');
  else if (!eventPhoto && y) notes.push('earlier photo (' + y + '): will be labelled on the site, never shown as this event');
  return { score, status, reasons, notes, checks, licence: L, imageKind: eventPhoto ? 'actual' : 'illustrative' };
}
