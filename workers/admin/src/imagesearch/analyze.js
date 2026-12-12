// Reads an article (headline, full text, category, date, English version if there is one) and works out who, where
// and what it is about, then writes several precise image searches. Photo archives are indexed in English, so the
// English names are used in the searches; Somali spellings are understood when reading the article.
import { peopleIn, placesIn, orgsIn, topicsIn, norm } from './entities.js';

const STOP = new Set('the a an of and or in on at to for with by from is are was were be been has have had will would this that these those it its as after before over into about than more most new says said say his her their our your they he she we you not no but also amid during under against between'.split(' '));

// capitalised name-like phrases in the English text that are not in the dictionary (other people, cities, groups)
function namesIn(en) {
  const out = new Set();
  const re = /\b([A-Z][a-z'’-]+(?:\s+(?:al-|bin\s|ibn\s)?[A-Z][a-z'’-]+){1,3})\b/g;
  let m;
  while ((m = re.exec(en))) {
    const n = m[1].trim();
    if (!/^(The|A|An|In|On|At|This|That|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(n)) out.add(n);
  }
  return [...out].slice(0, 6);
}

export function analyze(article = {}) {
  const en = article.en && typeof article.en === 'object' ? article.en : {};
  const title = String(article.title || ''), enTitle = String(en.title || article.titleEn || '');
  const body = [article.summary, article.body, en.summary, en.body].filter(Boolean).join('\n').slice(0, 20000);
  const all = [title, enTitle, body, (article.tags || []).join(' ')].join('\n');
  const head = [title, enTitle].join('\n');
  const people = peopleIn(all), places = placesIn(all), orgs = orgsIn(all), topics = topicsIn(all);
  // the main subject: people named in the headline come first
  const headPeople = peopleIn(head);
  const mainPeople = (headPeople.length ? headPeople : people).slice(0, 2);
  // the most precise place: a city/region in the headline, then in the text, then the headline's country
  const specific = p => p.en !== p.country;
  const hp = placesIn(head);
  const mainPlace = hp.find(specific) || places.find(specific) || hp[0] || places[0] || null;
  const extraNames = namesIn(enTitle + '\n' + (en.summary || '')).filter(n => !peopleIn(n).length && !placesIn(n).length && !orgsIn(n).length && !people.some(p => norm(p.en).includes(norm(n))));
  const date = String(article.publishedAt || article.date || '').slice(0, 10) || null;
  const somali = article.section === 'somalia' || places.some(p => p.country === 'Somalia') || people.length > 0 || /soomaali|somali/i.test(all);
  // other people named in the English headline/summary who are not in the dictionary (e.g. a new minister)
  const otherPersons = extraNames.filter(n => n.split(' ').length >= 2 && !/(Somali|Union|Nations|Army|Government|Parliament|State|Council|Ministry|Bank|Programme|Agency|Forces|Department|Secretary|President|Minister|Republic|Court|Commission|Police|League|Cup|Club|United|Africa|Arab|Gulf|Sea|Ocean|Airport|Port|University|Hospital)/.test(n) && !placesIn(n).length);
  return { title, enTitle, date, category: article.category || null, section: article.section || null, people, mainPeople, places, mainPlace, orgs, topics, extraNames, otherPersons, somali,
    namedPersonStory: mainPeople.length > 0 || otherPersons.length > 0 };
}

const uniq = a => [...new Set(a.map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 2))];
function keywords(s, n = 6) { return norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)).slice(0, n).join(' '); }

// searches for each mode: headline | person | location | event   (custom text is used as given)
export function buildQueries(a, mode = 'headline', custom = '') {
  const P = a.mainPeople, place = a.mainPlace, t = a.topics[0];
  const placeQ = place ? place.en : a.somali ? 'Somalia' : '';
  const q = [];
  if (custom) q.push(custom);
  if (mode === 'person' || mode === 'headline') {
    for (const p of P) {
      const name = p.en.replace(/\s*\(.*\)/, '');
      if (t) q.push(name + ' ' + (t.id === 'diplomacy' ? 'meeting' : t.q[0].split(' ')[0]));
      q.push(name);
      const short = (p.en.match(/\(([^)]+)\)/) || [])[1];
      if (short) q.push(short + (a.somali ? ' Somalia' : ''));
    }
    for (const n of a.extraNames.slice(0, 2)) if (mode === 'person' || !P.length) q.push(n);
  }
  if (mode === 'location' || mode === 'headline') {
    if (placeQ) q.push(placeQ + (t ? ' ' + t.q[0] : ''));
    if (place && place.en !== 'Somalia' && place.country === 'Somalia') q.push(place.en + ' Somalia');
    for (const o of a.orgs.slice(0, 2)) q.push(o.q);
  }
  if (mode === 'event' || mode === 'headline') {
    if (t) for (const w of t.q.slice(0, 2)) q.push((placeQ ? placeQ + ' ' : '') + w);
    if (a.enTitle) q.push(keywords(a.enTitle));
    if (a.somali && t) q.push('Somalia ' + t.id.replace('diplomacy', 'international relations'));
  }
  if (!q.length) q.push(keywords(a.enTitle || a.title) || 'Somalia');
  return uniq(q).slice(0, 6);
}
