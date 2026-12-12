// Fake photo library for the image engine tests (test/imagesearch.test.mjs) and the local dashboard look
// (test/imagesearch-local.mjs). Contains traps: AI image, other politician, NC licence, map, small file, agency photo.
// ---------------------------------------------------------------- fake photo library
const LIB = [
  // [file title, description, categories, licence, author, width, height, date]
  ['Hassan Sheikh Mohamud meets diplomats at Villa Somalia 2024.jpg', 'President Hassan Sheikh Mohamud meets international diplomats in Mogadishu', 'Hassan Sheikh Mohamud|Villa Somalia|Diplomacy of Somalia', 'CC BY 2.0', 'U.S. Embassy Mogadishu', 2048, 1365, '2024-03-02'],
  ['Mohamed Abdullahi Farmaajo in Mogadishu 2019.jpg', 'President Mohamed Abdullahi Farmaajo speaks in Mogadishu, Somalia', 'Mohamed Abdullahi Mohamed|Mogadishu', 'Public domain', 'U.S. Department of State', 1800, 1200, '2019-05-01'],
  ['Hassan Sheikh portrait AI generated.jpg', 'AI generated portrait of Hassan Sheikh Mohamud, made with Midjourney', 'AI-generated images', 'CC0', 'Some user', 1600, 1000, '2025-01-01'],
  ['Ahmed Madobe Kismayo 2023.jpg', 'Jubaland president Ahmed Madobe at a meeting in Kismayo', 'Ahmed Mohamed Islam|Kismayo|Jubaland', 'CC BY-SA 4.0', 'Jubaland Media', 1600, 1067, '2023-08-10'],
  ['Said Abdullahi Deni Garowe 2024.jpg', 'Puntland president Said Abdullahi Deni addresses parliament in Garowe', 'Said Abdullahi Deni|Garowe|Puntland', 'CC BY 4.0', 'Puntland Presidency', 2000, 1333, '2024-01-08'],
  ['Deni speech NC.jpg', 'Said Deni speech in Garowe', 'Said Abdullahi Deni', 'CC BY-NC 2.0', 'A photographer', 2000, 1333, '2022-01-01'],
  ['Somali Federal Parliament session Mogadishu.jpg', 'Members of the Federal Parliament of Somalia (House of the People) in session, Mogadishu', 'Federal Parliament of Somalia|Mogadishu', 'CC0', 'AMISOM Public Information', 3000, 2000, '2022-04-14'],
  ['Map of Somalia parliament seats.png', 'Locator map of Somalia parliament seats', 'Maps of Somalia', 'CC BY-SA 3.0', 'Mapper', 1200, 1200, '2021-01-01'],
  ['Somali National Army soldiers patrol Mogadishu.jpg', 'Somali National Army soldiers on security patrol in Mogadishu', 'Military of Somalia|Mogadishu|Security', 'CC0', 'AMISOM Public Information', 4000, 2667, '2021-10-01'],
  ['Mogadishu security checkpoint small.jpg', 'Security checkpoint in Mogadishu, Somalia', 'Mogadishu', 'CC0', 'AMISOM Public Information', 640, 427, '2018-01-01'],
  ['Displaced people camp Baidoa drought.jpg', 'Displaced people at a camp in Baidoa during the drought, Somalia humanitarian aid distribution', 'Droughts in Somalia|Baidoa|Humanitarian aid', 'CC0', 'AMISOM Public Information', 3000, 2000, '2022-09-20'],
  ['Kenya drought camp.jpg', 'Drought in Turkana, Kenya; humanitarian aid', 'Droughts in Kenya', 'CC BY 2.0', 'Someone', 2000, 1333, '2022-09-20'],
  ['Students at school in Mogadishu.jpg', 'Students in a classroom at a school in Mogadishu, Somalia education', 'Education in Somalia|Schools in Mogadishu', 'CC BY 2.0', 'UK Department for International Development', 2400, 1600, '2017-04-01'],
  ['Somalia president meets US Secretary of State.jpg', 'Somali President Hassan Sheikh Mohamud meets the U.S. Secretary of State, diplomatic meeting, international relations', 'Hassan Sheikh Mohamud|Foreign relations of Somalia', 'Public domain', 'U.S. Department of State', 3000, 2000, '2023-09-20'],
  ['Farmaajo with Hassan Sheikh 2022 handover.jpg', 'Outgoing president Mohamed Abdullahi Farmaajo hands over to Hassan Sheikh Mohamud', 'Mohamed Abdullahi Mohamed|Hassan Sheikh Mohamud', 'CC BY 2.0', 'Villa Somalia', 2000, 1333, '2022-06-09'],
  ['Reuters photo Mogadishu blast.jpg', 'Scene of a blast in Mogadishu. REUTERS/Feisal Omar', 'Mogadishu', 'CC BY 2.0', 'Reuters', 2000, 1333, '2024-02-01'],
  ['Earthquake rescue Turkey 2023.jpg', 'Rescue teams search rubble after the earthquake in Turkey, international breaking news', 'Earthquakes in Turkey|Rescue', 'Public domain', 'U.S. Agency for International Development', 3000, 2000, '2023-02-08'],
];
const fakeCommons = q => {
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const hits = LIB.map((x, i) => ({ x, i, n: words.filter(w => (x[0] + ' ' + x[1] + ' ' + x[2]).toLowerCase().includes(w)).length })).filter(y => y.n).sort((a, b) => b.n - a.n);
  return { query: { pages: hits.map(({ x, i }, k) => ({ index: k + 1, title: 'File:' + x[0], imageinfo: [{ mime: /\.png$/.test(x[0]) ? 'image/png' : 'image/jpeg', width: x[5], height: x[6],
    url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/' + encodeURIComponent(x[0].replace(/ /g, '_')), thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/' + encodeURIComponent(x[0].replace(/ /g, '_')) + '/1280px-x.jpg',
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(x[0].replace(/ /g, '_')),
    extmetadata: { LicenseShortName: { value: x[3] }, Artist: { value: '<a href="#">' + x[4] + '</a>' }, ImageDescription: { value: x[1] }, Categories: { value: x[2] }, DateTimeOriginal: { value: x[7] } } }] })) } };
};
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
export const fake = { openverseStatus: 200 };
export function installFakeFetch() { globalThis.fetch = async input => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.host === 'commons.wikimedia.org') return J(fakeCommons(u.searchParams.get('gsrsearch').replace(' filetype:bitmap', '')));
  if (u.host === 'api.openverse.org') {
    if (fake.openverseStatus !== 200) return J({ detail: 'rate limited' }, fake.openverseStatus);
    // the same Commons file as LIB[0], reached through Openverse (must be removed as a duplicate)
    return J({ results: [{ id: 'ov1', title: 'Hassan Sheikh Mohamud meets diplomats at Villa Somalia 2024', url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/' + encodeURIComponent(LIB[0][0].replace(/ /g, '_')),
      foreign_landing_url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(LIB[0][0].replace(/ /g, '_')), creator: 'U.S. Embassy Mogadishu', license: 'by', license_version: '2.0', source: 'wikimedia', tags: [], width: 2048, height: 1365 }] });
  }
  if (u.host === 'images-api.nasa.gov') return J({ collection: { items: [{ data: [{ nasa_id: 'iss-somalia', title: 'Somalia coast seen from the ISS', description: 'Horn of Africa, Somalia', date_created: '2020-01-01T00:00:00Z', center: 'JSC' }], links: [{ href: 'https://images-assets.nasa.gov/image/iss-somalia/iss-somalia~thumb.jpg' }] }] } });
  if (u.host === 'www.loc.gov') return J({ results: [] });
  if (u.host === 'upload.wikimedia.org') return new Response(new Uint8Array([0xff, 0xd8, 0xff, 9]), { headers: { 'content-type': 'image/jpeg' } });
  if (u.host === 'evil.example') return new Response(new Uint8Array([0xff, 0xd8]), { headers: { 'content-type': 'image/jpeg' } });
  throw new Error('unexpected request ' + u);
}; }
