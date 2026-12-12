// Somali news dictionary for the image engine: people, places, institutions and topics, with Somali and English
// spellings. Used to read an article (who / where / what) and to check that a photo shows the SAME person: a photo
// whose caption names a different person in this list is refused, never "close enough".
// Add a person: { id, en: 'Full English name', aka: [other spellings, Somali spellings], role, must: [words that must
// all appear in a caption for it to count as this person] }. Keep `must` strict (family names, not first names).

export const PEOPLE = [
  { id: 'hsm', en: 'Hassan Sheikh Mohamud', aka: ['Xasan Sheekh Maxamuud', 'Xasan Sheekh', 'Hassan Sheikh', 'Hasan Sheikh Mohamud', 'Hassan Sheik Mohamud', 'Hassan Sh. Mohamud'], role: 'President of Somalia (2012–2017, from 2022)', must: [['hassan', 'hasan', 'xasan'], ['sheikh', 'sheekh', 'sheik', 'sh']] },
  { id: 'farmaajo', en: 'Mohamed Abdullahi Farmaajo', aka: ['Mohamed Abdullahi Mohamed', 'Maxamed Cabdullaahi Farmaajo', 'Farmaajo', 'Farmajo', 'Maxamed Farmaajo', 'Mohamed Farmajo'], role: 'President of Somalia (2017–2022)', must: [['farmaajo', 'farmajo', 'abdullahi mohamed']] },
  { id: 'madobe', en: 'Ahmed Mohamed Islam (Ahmed Madobe)', aka: ['Ahmed Madobe', 'Axmed Madoobe', 'Axmed Maxamed Islaan', 'Ahmed Mohamed Islam', 'Ahmed Madoobe'], role: 'President of Jubaland', must: [['madobe', 'madoobe', 'mohamed islam', 'maxamed islaan']] },
  { id: 'deni', en: 'Said Abdullahi Deni', aka: ['Saciid Cabdullaahi Deni', 'Saciid Deni', 'Said Deni', 'Siciid Deni', 'Said Abdullahi Dani'], role: 'President of Puntland', must: [['deni', 'dani']] },
  { id: 'hamza', en: 'Hamza Abdi Barre', aka: ['Xamza Cabdi Barre', 'Hamse Abdi Barre', 'Xamse Cabdi Barre', 'Hamza Barre'], role: 'Prime Minister of Somalia (from 2022)', must: [['barre'], ['hamza', 'hamse', 'xamza', 'xamse']] },
  { id: 'roble', en: 'Mohamed Hussein Roble', aka: ['Maxamed Xuseen Rooble', 'Mohamed Roble', 'Rooble'], role: 'Prime Minister of Somalia (2020–2022)', must: [['roble', 'rooble']] },
  { id: 'khaire', en: 'Hassan Ali Khaire', aka: ['Xasan Cali Kheyre', 'Hassan Khaire', 'Kheyre'], role: 'Prime Minister of Somalia (2017–2020)', must: [['khaire', 'kheyre']] },
  { id: 'sharif', en: 'Sharif Sheikh Ahmed', aka: ['Shariif Sheekh Axmed', 'Sheikh Sharif', 'Shariif Sheekh', 'Sharif Ahmed'], role: 'President of Somalia (2009–2012)', must: [['sharif', 'shariif']] },
  { id: 'irro', en: 'Abdirahman Mohamed Abdullahi (Irro)', aka: ['Abdirahman Irro', 'Cabdiraxmaan Cirro', 'Cabdiraxmaan Maxamed Cabdullaahi', 'Abdirahman Abdullahi Irro', 'Irro'], role: 'President of Somaliland (from 2024)', must: [['irro', 'cirro']] },
  { id: 'bihi', en: 'Muse Bihi Abdi', aka: ['Muuse Biixi Cabdi', 'Muse Bihi', 'Muuse Biixi'], role: 'President of Somaliland (2017–2024)', must: [['bihi', 'biixi']] },
  { id: 'laftagareen', en: 'Abdiaziz Hassan Mohamed (Laftagareen)', aka: ['Abdiaziz Laftagareen', 'Cabdicasiis Lafta-gareen', 'Laftagareen', 'Lafta-gareen', 'Abdiaziz Laftagaren'], role: 'President of South West State', must: [['laftagareen', 'lafta-gareen', 'laftagaren']] },
  { id: 'qoorqoor', en: 'Ahmed Abdi Karie (Qoorqoor)', aka: ['Axmed Cabdi Kaariye Qoorqoor', 'Ahmed Qoorqoor', 'Qoorqoor', 'Ahmed Abdi Kariye'], role: 'President of Galmudug', must: [['qoorqoor']] },
  { id: 'gudlawe', en: 'Ali Abdullahi Hussein (Gudlawe)', aka: ['Cali Guudlaawe', 'Ali Gudlawe', 'Guudlaawe', 'Gudlawe'], role: 'President of Hirshabelle', must: [['gudlawe', 'guudlaawe']] },
  { id: 'aden-madobe', en: 'Aden Mohamed Nur (Aden Madobe)', aka: ['Aadan Madoobe', 'Aden Madobe', 'Aadan Maxamed Nuur'], role: 'Speaker of the House of the People', must: [['aden', 'aadan'], ['madobe', 'madoobe', 'nur', 'nuur']] },
  { id: 'abdishakur', en: 'Abdirahman Abdishakur Warsame', aka: ['Cabdiraxmaan Cabdishakuur', 'Abdirahman Abdishakur', 'Cabdiraxmaan Cabdishakuur Warsame'], role: 'Opposition politician', must: [['abdishakur', 'cabdishakuur']] },
];

export const PLACES = [
  { en: 'Somalia', aka: ['Soomaaliya', 'Somali', 'Somalis', 'Somali Republic', 'Federal Republic of Somalia'], country: 'Somalia' },
  { en: 'Mogadishu', aka: ['Muqdisho', 'Xamar', 'Mogadiscio', 'Banadir', 'Benadir'], country: 'Somalia' },
  { en: 'Somaliland', aka: ['Soomaaliland'], country: 'Somalia' },
  { en: 'Hargeisa', aka: ['Hargeysa'], country: 'Somalia' },
  { en: 'Puntland', aka: ['Buntlaand'], country: 'Somalia' },
  { en: 'Garowe', aka: ['Garoowe'], country: 'Somalia' },
  { en: 'Bosaso', aka: ['Boosaaso', 'Bossaso'], country: 'Somalia' },
  { en: 'Jubaland', aka: ['Jubbaland', 'Jubba'], country: 'Somalia' },
  { en: 'Kismayo', aka: ['Kismaayo', 'Kismaio', 'Chisimaio'], country: 'Somalia' },
  { en: 'South West State', aka: ['Koonfur Galbeed', 'Southwest State'], country: 'Somalia' },
  { en: 'Baidoa', aka: ['Baydhabo'], country: 'Somalia' },
  { en: 'Galmudug', aka: [], country: 'Somalia' },
  { en: 'Dhusamareb', aka: ['Dhuusamareeb', 'Dhusa Mareb'], country: 'Somalia' },
  { en: 'Galkayo', aka: ['Gaalkacyo'], country: 'Somalia' },
  { en: 'Hirshabelle', aka: ['Hiirshabeelle'], country: 'Somalia' },
  { en: 'Jowhar', aka: ['Jawhar'], country: 'Somalia' },
  { en: 'Beledweyne', aka: ['Baladweyne', 'Belet Weyne', 'Beledweyn'], country: 'Somalia' },
  { en: 'Berbera', aka: [], country: 'Somalia' },
  { en: 'Burao', aka: ['Burco'], country: 'Somalia' },
  { en: 'Las Anod', aka: ['Laascaanood', 'Lasanod'], country: 'Somalia' },
  { en: 'Afgooye', aka: ['Afgoye'], country: 'Somalia' },
  { en: 'Marka', aka: ['Merca', 'Merka'], country: 'Somalia' },
  { en: 'Barawe', aka: ['Baraawe', 'Brava'], country: 'Somalia' },
  { en: 'Kenya', aka: ['Kiiniya'], country: 'Kenya' }, { en: 'Nairobi', aka: [], country: 'Kenya' },
  { en: 'Ethiopia', aka: ['Itoobiya'], country: 'Ethiopia' }, { en: 'Addis Ababa', aka: ['Addis Abeba'], country: 'Ethiopia' },
  { en: 'Djibouti', aka: ['Jabuuti'], country: 'Djibouti' }, { en: 'Eritrea', aka: ['Eritiriya'], country: 'Eritrea' },
  { en: 'Sudan', aka: ['Suudaan'], country: 'Sudan' }, { en: 'Turkey', aka: ['Turkiga', 'Türkiye', 'Turkiye', 'Ankara', 'Istanbul', 'Turkish'], country: 'Turkey' },
  { en: 'Egypt', aka: ['Masar'], country: 'Egypt' }, { en: 'Qatar', aka: ['Qadar'], country: 'Qatar' },
  { en: 'United Arab Emirates', aka: ['Imaaraadka', 'UAE'], country: 'UAE' }, { en: 'Saudi Arabia', aka: ['Sacuudiga'], country: 'Saudi Arabia' },
  { en: 'United States', aka: ['Mareykanka', 'USA', 'Washington'], country: 'USA' }, { en: 'United Kingdom', aka: ['Ingiriiska', 'Britain', 'London'], country: 'UK' },,
  // other countries (to notice a photo from the wrong country)
  { en: 'Uganda', aka: [], country: 'Uganda' }, { en: 'Burundi', aka: [], country: 'Burundi' }, { en: 'Rwanda', aka: [], country: 'Rwanda' }, { en: 'Tanzania', aka: [], country: 'Tanzania' }, { en: 'South Sudan', aka: [], country: 'South Sudan' }, { en: 'Yemen', aka: [], country: 'Yemen' }, { en: 'Oman', aka: [], country: 'Oman' }, { en: 'Iran', aka: [], country: 'Iran' }, { en: 'Iraq', aka: [], country: 'Iraq' }, { en: 'Syria', aka: [], country: 'Syria' }, { en: 'Lebanon', aka: [], country: 'Lebanon' }, { en: 'Israel', aka: [], country: 'Israel' }, { en: 'Jordan', aka: [], country: 'Jordan' }, { en: 'Palestine', aka: [], country: 'Palestine' }, { en: 'Gaza', aka: [], country: 'Gaza' }, { en: 'Libya', aka: [], country: 'Libya' }, { en: 'Tunisia', aka: [], country: 'Tunisia' }, { en: 'Algeria', aka: [], country: 'Algeria' }, { en: 'Morocco', aka: [], country: 'Morocco' }, { en: 'Nigeria', aka: [], country: 'Nigeria' }, { en: 'Ghana', aka: [], country: 'Ghana' }, { en: 'Senegal', aka: [], country: 'Senegal' }, { en: 'Mali', aka: [], country: 'Mali' }, { en: 'Niger', aka: [], country: 'Niger' }, { en: 'Chad', aka: [], country: 'Chad' }, { en: 'Cameroon', aka: [], country: 'Cameroon' }, { en: 'Congo', aka: [], country: 'Congo' }, { en: 'South Africa', aka: [], country: 'South Africa' }, { en: 'Mozambique', aka: [], country: 'Mozambique' }, { en: 'Zimbabwe', aka: [], country: 'Zimbabwe' }, { en: 'Zambia', aka: [], country: 'Zambia' }, { en: 'Malawi', aka: [], country: 'Malawi' }, { en: 'Madagascar', aka: [], country: 'Madagascar' }, { en: 'Haiti', aka: [], country: 'Haiti' }, { en: 'Afghanistan', aka: [], country: 'Afghanistan' }, { en: 'Pakistan', aka: [], country: 'Pakistan' }, { en: 'India', aka: [], country: 'India' }, { en: 'Bangladesh', aka: [], country: 'Bangladesh' }, { en: 'China', aka: [], country: 'China' }, { en: 'Japan', aka: [], country: 'Japan' }, { en: 'Indonesia', aka: [], country: 'Indonesia' }, { en: 'Malaysia', aka: [], country: 'Malaysia' }, { en: 'Philippines', aka: [], country: 'Philippines' }, { en: 'Russia', aka: [], country: 'Russia' }, { en: 'Ukraine', aka: [], country: 'Ukraine' }, { en: 'Germany', aka: [], country: 'Germany' }, { en: 'France', aka: [], country: 'France' }, { en: 'Italy', aka: [], country: 'Italy' }, { en: 'Spain', aka: [], country: 'Spain' }, { en: 'Netherlands', aka: [], country: 'Netherlands' }, { en: 'Sweden', aka: [], country: 'Sweden' }, { en: 'Norway', aka: [], country: 'Norway' }, { en: 'Denmark', aka: [], country: 'Denmark' }, { en: 'Finland', aka: [], country: 'Finland' }, { en: 'Belgium', aka: [], country: 'Belgium' }, { en: 'Switzerland', aka: [], country: 'Switzerland' }, { en: 'Austria', aka: [], country: 'Austria' }, { en: 'Poland', aka: [], country: 'Poland' }, { en: 'Greece', aka: [], country: 'Greece' }, { en: 'Canada', aka: [], country: 'Canada' }, { en: 'Mexico', aka: [], country: 'Mexico' }, { en: 'Brazil', aka: [], country: 'Brazil' }, { en: 'Argentina', aka: [], country: 'Argentina' }, { en: 'Australia', aka: [], country: 'Australia' }, { en: 'Azerbaijan', aka: [], country: 'Azerbaijan' }, { en: 'Kuwait', aka: [], country: 'Kuwait' }, { en: 'Bahrain', aka: [], country: 'Bahrain' },
];

export const ORGS = [
  { en: 'Villa Somalia', aka: ['Madaxtooyada', 'Villa Soomaaliya', 'presidential palace'], q: 'Villa Somalia Mogadishu' },
  { en: 'Federal Parliament of Somalia', aka: ['Golaha Shacabka', 'Aqalka Sare', 'Baarlamaanka', 'Somali Parliament', 'House of the People', 'Upper House'], q: 'Somali Federal Parliament' },
  { en: 'Federal Government of Somalia', aka: ['Dowladda Federaalka', 'Somali Federal Government', 'Xukuumadda'], q: 'Federal Government of Somalia' },
  { en: 'Somali National Army', aka: ['Ciidanka Xoogga Dalka', 'SNA', 'Somali security forces', 'Ciidamada amniga', 'Somali army'], q: 'Somali National Army soldiers' },
  { en: 'NISA', aka: ['Hay\'adda Sirdoonka', 'National Intelligence and Security Agency'], q: 'Somalia NISA' },
  { en: 'Somali Police Force', aka: ['Booliska', 'Ciidanka Booliska', 'Somali police'], q: 'Somali Police Force' },
  { en: 'AUSSOM', aka: ['ATMIS', 'AMISOM', 'African Union Mission in Somalia'], q: 'African Union mission Somalia' },
  { en: 'Al-Shabaab', aka: ['Al Shabaab', 'Shabaab', 'Alshabaab'], q: 'Somalia security operation' },
  { en: 'United Nations', aka: ['Qaramada Midoobay', 'UN', 'UNSOM', 'UNTMIS'], q: 'United Nations Somalia' },
  { en: 'African Union', aka: ['Midowga Afrika', 'AU'], q: 'African Union' },
  { en: 'IGAD', aka: [], q: 'IGAD summit' },
  { en: 'World Food Programme', aka: ['WFP', 'Barnaamijka Cuntada Adduunka'], q: 'WFP Somalia food aid' },
  { en: 'UNHCR', aka: [], q: 'UNHCR Somalia' },
];

// topic → search words (English) and the Somali words that point to it
export const TOPICS = [
  { id: 'security', words: ['weerar', 'qarax', 'ammaan', 'amniga', 'dagaal', 'attack', 'explosion', 'bomb', 'security', 'militant', 'ciidan', 'soldiers'], q: ['security forces', 'soldiers patrol'] },
  { id: 'humanitarian', words: ['abaar', 'fatahaad', 'gargaar', 'barakac', 'macluul', 'drought', 'flood', 'famine', 'aid', 'displaced', 'idp', 'humanitarian', 'roob', 'daad'], q: ['humanitarian aid', 'displaced people camp', 'drought'] },
  { id: 'education', words: ['waxbarasho', 'dugsi', 'iskuul', 'jaamacad', 'arday', 'macallin', 'imtixaan', 'school', 'university', 'students', 'education', 'exam'], q: ['school students', 'university'] },
  { id: 'health', words: ['caafimaad', 'isbitaal', 'cusbitaal', 'daacuun', 'cudur', 'tallaal', 'hospital', 'cholera', 'health', 'vaccine', 'measles'], q: ['hospital', 'health workers'] },
  { id: 'economy', words: ['dhaqaale', 'deked', 'suuq', 'xoolo', 'ganacsi', 'miisaaniyad', 'economy', 'port', 'market', 'livestock', 'trade', 'budget', 'bank'], q: ['market', 'port', 'livestock'] },
  { id: 'infrastructure', words: ['waddo', 'garoon', 'buundo', 'koronto', 'biyo', 'road', 'airport', 'bridge', 'electricity', 'construction'], q: ['road construction', 'airport'] },
  { id: 'disaster', words: ['dhulgariir', 'earthquake', 'quake', 'rubble', 'rescue', 'wildfire', 'cyclone', 'hurricane', 'storm', 'landslide', 'dab', 'tsunami'], q: ['earthquake rescue', 'disaster rescue teams'] },
  { id: 'politics', words: ['doorasho', 'xisbi', 'mucaarad', 'baarlamaan', 'golaha', 'wasiir', 'madaxweyne', 'ra\'iisul', 'election', 'party', 'opposition', 'parliament', 'minister', 'president'], q: ['parliament session', 'election'] },
  { id: 'diplomacy', words: ['safiir', 'safaarad', 'wafdi', 'kulan', 'shir', 'heshiis', 'diplomat', 'embassy', 'delegation', 'summit', 'meet', 'agreement', 'visit', 'booqasho', 'talks', 'envoy', 'foreign'], q: ['diplomatic meeting', 'summit'] },
];

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();
export { norm };
const has = (text, phrase) => { const p = norm(phrase); return p.length > 1 && (' ' + text + ' ').includes(' ' + p + ' '); };

// which known people does this text name? (any spelling)
export function peopleIn(text) {
  const t = norm(text);
  return PEOPLE.filter(p => [p.en, ...p.aka].some(n => has(t, n.replace(/[()]/g, ' ')) || has(t, n.replace(/\s*\(.*\)/, ''))));
}
// strict caption check: every group of `must` words has at least one word in the caption
export function captionNames(caption, person) {
  const t = ' ' + norm(caption) + ' ';
  return person.must.every(group => group.some(w => t.includes(' ' + norm(w) + ' ')));
}
export function placesIn(text) { const t = norm(text); return PLACES.filter(p => [p.en, ...p.aka].some(n => has(t, n))); }
export function orgsIn(text) { const t = norm(text); return ORGS.filter(o => [o.en, ...o.aka].some(n => n.length > 2 ? has(t, n) : new RegExp('\\b' + n + '\\b').test(String(text)))); }
export function topicsIn(text) {
  const t = norm(text);
  // topic words also match their longer forms (diplomat → diplomats, meet → meets/meeting)
  const pre = w => w.length >= 4 ? (' ' + t).includes(' ' + norm(w)) : has(t, w);
  return TOPICS.map(x => ({ x, n: x.words.filter(pre).length })).filter(y => y.n).sort((a, b) => b.n - a.n).map(y => y.x);
}
