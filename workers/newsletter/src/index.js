/* Wartabiye TV daily news email (Cloudflare Worker + D1, free plan is enough).
 *
 * Readers type their email in the box at the bottom of every page (assets/newsletter.js). They get ONE email to confirm
 * (double opt-in); only after they press "confirm" do they receive, every morning at 07:00 Nairobi time, the 5 most
 * important stories of the last 24 hours in their own language, with photos and links to www.wartabiyetv.com.
 * Every email has a one-click unsubscribe (a link in the email and the List-Unsubscribe header Gmail/Outlook show);
 * unsubscribing DELETES the address. Addresses are kept only here, never in the public repository, never shown anywhere.
 *
 * The stories come from data/newsletter.json on the site (tools/build_newsletter.py): only published stories with their
 * own photo, translated into the reader's language, always credited to Wartabiye TV.
 *
 * Email is sent through Brevo (free plan: 300 emails a day), the only thing the owner sets up by hand:
 *   BREVO_API_KEY           (secret)  Brevo -> SMTP & API -> API keys
 *   MAIL_FROM               (var)     optional sender address; empty = the first ACTIVE sender of the Brevo account
 *   NEWSLETTER_ADMIN_TOKEN  (secret)  made by .github/workflows/newsletter-deploy.yml; needed for /v1/stats, /v1/run, /v1/test
 *   DB                      (D1)      tables subs, meta, hits (created by the Worker itself)
 *
 * Endpoints
 *   GET  /v1/health                         {"ok":true,"configured":bool}  (no numbers, no addresses)
 *   POST /v1/subscribe     (browser)        {email, lang, website(honeypot)} -> always {"ok":true} (never says who is subscribed)
 *   GET  /v1/confirm?t=…                    confirms, shows a short page in the reader's language
 *   GET  /v1/unsubscribe?t=…                page with one button; POST to the same address (or the email program's
 *   POST /v1/unsubscribe?t=…                one-click) deletes the address
 *   GET  /v1/stats         (Bearer token)   subscriber counts per language and the last morning run
 *   GET  /v1/check         (Bearer token)   is the Brevo key accepted, which sender is used
 *   POST /v1/run           (Bearer token)   send the morning email now to whoever has not had today's yet
 *   POST /v1/test          (Bearer token)   {email, lang} sends today's email to one address (a test for the owner)
 * Cron (wrangler.toml): every 10 minutes from 07:00 to 08:50 Nairobi time; each run sends up to BATCH emails
 * (the free plan allows 50 outgoing requests per run) until every subscriber has today's email.
 */
const LANGS = ['so', 'en', 'ar', 'fr', 'nl', 'it', 'de', 'tr', 'es'];
const BATCH = 30;
const PENDING_DAYS = 7;
const RESEND_MS = 10 * 60 * 1000;
const IP_PER_HOUR = 6;
const BREVO = 'https://api.brevo.com/v3';
const EAT_MS = 3 * 3600 * 1000;
const enc = new TextEncoder();

export const T = {
  so: { dir: 'ltr', subject: 'Wararka ugu muhiimsan maanta · {d}', heading: 'Wararka maanta', intro: 'Subax wanaagsan! Kuwan waa 5-ta war ee ugu muhiimsan 24-kii saacadood ee la soo dhaafay.', read: 'Akhri warka →', photo: 'Sawir', visit: 'Booqo Wartabiye TV',
    why: 'Waxaad email-kan u heshay sababtoo ah waxaad iska diiwaangelisay wararka maalinlaha ah ee Wartabiye TV.', unsub: 'Ka bax liiska',
    cSubject: 'Xaqiiji email-kaaga · Wartabiye TV', cTitle: 'Hal tallaabo ayaa kaa hartay', cBody: 'Riix badhanka hoose si aad u xaqiijiso inaad rabto wararka maanta ee Wartabiye TV, subax kasta.', cBtn: 'Haa, xaqiiji',
    cIgnore: 'Haddii aadan adigu codsan, iska dhaaf email-kan. Wax email ah laguu soo diri maayo.', okTitle: 'Waad ku guuleysatay!', okBody: 'Subax kasta saacadda 7:00 (waqtiga Nairobi) ayaad email-kaaga ku heli doontaa wararka ugu muhiimsan.',
    uTitle: 'Ma joojinaysaa email-ka maalinlaha ah?', uBtn: 'Haa, iga saar liiska', uDone: 'Waa lagaa saaray liiska, email-kaagana waa la tirtiray. Email kale kaama iman doono.', bad: 'Link-gan ma shaqeynayo ama horay ayaa loo isticmaalay.', back: 'Tag website-ka' },
  en: { dir: 'ltr', subject: 'Today’s top stories · {d}', heading: 'Today’s news', intro: 'Good morning! Here are the 5 most important stories of the last 24 hours.', read: 'Read the story →', photo: 'Photo', visit: 'Visit Wartabiye TV',
    why: 'You are receiving this email because you signed up for the Wartabiye TV daily news.', unsub: 'Unsubscribe',
    cSubject: 'Confirm your email · Wartabiye TV', cTitle: 'One more step', cBody: 'Press the button below to confirm that you want the Wartabiye TV daily news, every morning.', cBtn: 'Yes, confirm',
    cIgnore: 'If you did not ask for this, just ignore this email. You will not receive anything.', okTitle: 'You’re subscribed!', okBody: 'Every morning at 7:00 (Nairobi time) you will receive the most important stories by email.',
    uTitle: 'Stop the daily email?', uBtn: 'Yes, unsubscribe me', uDone: 'You have been unsubscribed and your email address has been deleted. You will not receive any more emails.', bad: 'This link does not work or has already been used.', back: 'Go to the website' },
  ar: { dir: 'rtl', subject: 'أهم أخبار اليوم · {d}', heading: 'أخبار اليوم', intro: 'صباح الخير! إليك أهم 5 أخبار خلال الساعات الـ24 الماضية.', read: 'اقرأ الخبر ←', photo: 'صورة', visit: 'زُر Wartabiye TV',
    why: 'تصلك هذه الرسالة لأنك اشتركت في النشرة الإخبارية اليومية من Wartabiye TV.', unsub: 'إلغاء الاشتراك',
    cSubject: 'أكِّد بريدك الإلكتروني · Wartabiye TV', cTitle: 'بقيت خطوة واحدة', cBody: 'اضغط على الزر أدناه لتأكيد رغبتك في تلقي النشرة الإخبارية اليومية من Wartabiye TV كل صباح.', cBtn: 'نعم، أؤكد',
    cIgnore: 'إذا لم تطلب ذلك، فتجاهل هذه الرسالة. لن يصلك أي شيء.', okTitle: 'تم اشتراكك!', okBody: 'كل صباح في الساعة 7:00 (بتوقيت نيروبي) ستصلك أهم الأخبار عبر البريد الإلكتروني.',
    uTitle: 'هل تريد إيقاف الرسالة اليومية؟', uBtn: 'نعم، ألغِ اشتراكي', uDone: 'تم إلغاء اشتراكك وحذف بريدك الإلكتروني. لن تصلك رسائل أخرى.', bad: 'هذا الرابط لا يعمل أو سبق استخدامه.', back: 'اذهب إلى الموقع' },
  fr: { dir: 'ltr', subject: 'Les infos clés du jour · {d}', heading: 'L’actualité du jour', intro: 'Bonjour ! Voici les 5 informations les plus importantes des dernières 24 heures.', read: 'Lire l’article →', photo: 'Photo', visit: 'Visiter Wartabiye TV',
    why: 'Vous recevez cet e-mail parce que vous êtes inscrit(e) à l’actualité quotidienne de Wartabiye TV.', unsub: 'Se désabonner',
    cSubject: 'Confirmez votre e-mail · Wartabiye TV', cTitle: 'Plus qu’une étape', cBody: 'Appuyez sur le bouton ci-dessous pour confirmer que vous souhaitez recevoir chaque matin l’actualité de Wartabiye TV.', cBtn: 'Oui, je confirme',
    cIgnore: 'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail. Vous ne recevrez rien.', okTitle: 'Inscription confirmée !', okBody: 'Chaque matin à 7 h (heure de Nairobi), vous recevrez par e-mail les informations les plus importantes.',
    uTitle: 'Arrêter l’e-mail quotidien ?', uBtn: 'Oui, me désabonner', uDone: 'Vous êtes désabonné(e) et votre adresse e-mail a été supprimée. Vous ne recevrez plus d’e-mails.', bad: 'Ce lien ne fonctionne pas ou a déjà été utilisé.', back: 'Aller sur le site' },
  nl: { dir: 'ltr', subject: 'Het belangrijkste nieuws van vandaag · {d}', heading: 'Het nieuws van vandaag', intro: 'Goedemorgen! Dit zijn de 5 belangrijkste berichten van de afgelopen 24 uur.', read: 'Lees het bericht →', photo: 'Foto', visit: 'Bezoek Wartabiye TV',
    why: 'Je ontvangt deze e-mail omdat je je hebt aangemeld voor het dagelijkse nieuws van Wartabiye TV.', unsub: 'Afmelden',
    cSubject: 'Bevestig je e-mailadres · Wartabiye TV', cTitle: 'Nog één stap', cBody: 'Druk op de knop hieronder om te bevestigen dat je elke ochtend het nieuws van Wartabiye TV wilt ontvangen.', cBtn: 'Ja, bevestigen',
    cIgnore: 'Heb je dit niet aangevraagd? Negeer dan deze e-mail. Je ontvangt niets.', okTitle: 'Je bent aangemeld!', okBody: 'Elke ochtend om 7.00 uur (Nairobi-tijd) ontvang je het belangrijkste nieuws per e-mail.',
    uTitle: 'Stoppen met de dagelijkse e-mail?', uBtn: 'Ja, meld me af', uDone: 'Je bent afgemeld en je e-mailadres is verwijderd. Je ontvangt geen e-mails meer.', bad: 'Deze link werkt niet of is al gebruikt.', back: 'Naar de website' },
  it: { dir: 'ltr', subject: 'Le notizie principali di oggi · {d}', heading: 'Le notizie di oggi', intro: 'Buongiorno! Ecco le 5 notizie più importanti delle ultime 24 ore.', read: 'Leggi la notizia →', photo: 'Foto', visit: 'Visita Wartabiye TV',
    why: 'Ricevi questa e-mail perché ti sei iscritto alle notizie quotidiane di Wartabiye TV.', unsub: 'Annulla l’iscrizione',
    cSubject: 'Conferma la tua e-mail · Wartabiye TV', cTitle: 'Manca solo un passo', cBody: 'Premi il pulsante qui sotto per confermare che vuoi ricevere ogni mattina le notizie di Wartabiye TV.', cBtn: 'Sì, confermo',
    cIgnore: 'Se non hai fatto tu questa richiesta, ignora questa e-mail. Non riceverai nulla.', okTitle: 'Iscrizione completata!', okBody: 'Ogni mattina alle 7:00 (ora di Nairobi) riceverai via e-mail le notizie più importanti.',
    uTitle: 'Interrompere l’e-mail quotidiana?', uBtn: 'Sì, cancellami', uDone: 'Sei stato cancellato e il tuo indirizzo e-mail è stato eliminato. Non riceverai altre e-mail.', bad: 'Questo link non funziona o è già stato usato.', back: 'Vai al sito' },
  de: { dir: 'ltr', subject: 'Die wichtigsten Nachrichten des Tages · {d}', heading: 'Die Nachrichten des Tages', intro: 'Guten Morgen! Hier sind die 5 wichtigsten Meldungen der letzten 24 Stunden.', read: 'Zum Artikel →', photo: 'Foto', visit: 'Wartabiye TV besuchen',
    why: 'Sie erhalten diese E-Mail, weil Sie die täglichen Nachrichten von Wartabiye TV abonniert haben.', unsub: 'Abmelden',
    cSubject: 'Bestätigen Sie Ihre E-Mail-Adresse · Wartabiye TV', cTitle: 'Nur noch ein Schritt', cBody: 'Drücken Sie auf die Schaltfläche unten, um zu bestätigen, dass Sie jeden Morgen die Nachrichten von Wartabiye TV erhalten möchten.', cBtn: 'Ja, bestätigen',
    cIgnore: 'Wenn Sie dies nicht angefordert haben, ignorieren Sie diese E-Mail. Sie erhalten nichts.', okTitle: 'Sie sind angemeldet!', okBody: 'Jeden Morgen um 7:00 Uhr (Zeit in Nairobi) erhalten Sie die wichtigsten Nachrichten per E-Mail.',
    uTitle: 'Die tägliche E-Mail abbestellen?', uBtn: 'Ja, abmelden', uDone: 'Sie wurden abgemeldet und Ihre E-Mail-Adresse wurde gelöscht. Sie erhalten keine E-Mails mehr.', bad: 'Dieser Link funktioniert nicht oder wurde bereits verwendet.', back: 'Zur Website' },
  tr: { dir: 'ltr', subject: 'Günün en önemli haberleri · {d}', heading: 'Bugünün haberleri', intro: 'Günaydın! Son 24 saatin en önemli 5 haberi burada.', read: 'Haberi oku →', photo: 'Fotoğraf', visit: 'Wartabiye TV’yi ziyaret et',
    why: 'Bu e-postayı Wartabiye TV günlük haber bültenine kaydolduğunuz için alıyorsunuz.', unsub: 'Abonelikten çık',
    cSubject: 'E-postanızı onaylayın · Wartabiye TV', cTitle: 'Son bir adım kaldı', cBody: 'Wartabiye TV haberlerini her sabah almak istediğinizi onaylamak için aşağıdaki düğmeye basın.', cBtn: 'Evet, onayla',
    cIgnore: 'Bunu siz istemediyseniz bu e-postayı dikkate almayın. Size hiçbir şey gönderilmeyecek.', okTitle: 'Abone oldunuz!', okBody: 'Her sabah saat 07.00’de (Nairobi saati) en önemli haberleri e-posta ile alacaksınız.',
    uTitle: 'Günlük e-posta durdurulsun mu?', uBtn: 'Evet, aboneliğimi iptal et', uDone: 'Aboneliğiniz iptal edildi ve e-posta adresiniz silindi. Artık e-posta almayacaksınız.', bad: 'Bu bağlantı çalışmıyor veya daha önce kullanılmış.', back: 'Web sitesine git' },
  es: { dir: 'ltr', subject: 'Las noticias más importantes de hoy · {d}', heading: 'Las noticias de hoy', intro: '¡Buenos días! Estas son las 5 noticias más importantes de las últimas 24 horas.', read: 'Leer la noticia →', photo: 'Foto', visit: 'Visitar Wartabiye TV',
    why: 'Recibes este correo porque te suscribiste a las noticias diarias de Wartabiye TV.', unsub: 'Darse de baja',
    cSubject: 'Confirma tu correo · Wartabiye TV', cTitle: 'Solo falta un paso', cBody: 'Pulsa el botón de abajo para confirmar que quieres recibir cada mañana las noticias de Wartabiye TV.', cBtn: 'Sí, confirmar',
    cIgnore: 'Si no lo has pedido tú, ignora este correo. No recibirás nada.', okTitle: '¡Ya estás suscrito!', okBody: 'Cada mañana a las 7:00 (hora de Nairobi) recibirás por correo las noticias más importantes.',
    uTitle: '¿Dejar de recibir el correo diario?', uBtn: 'Sí, darme de baja', uDone: 'Te has dado de baja y tu dirección de correo ha sido eliminada. No recibirás más correos.', bad: 'Este enlace no funciona o ya se ha usado.', back: 'Ir al sitio web' },
};

const SO_DAYS = ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimce', 'Sabti'];
const SO_MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luuliyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar'];

export function langOf(l) { l = String(l || '').toLowerCase().slice(0, 2); return LANGS.includes(l) ? l : 'en'; }
export function eatDay(ms = Date.now()) { return new Date(ms + EAT_MS).toISOString().slice(0, 10); }
export function dateText(lang, ms = Date.now()) {
  const d = new Date(ms + EAT_MS);
  if (lang === 'so') return `${SO_DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${SO_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  try { return new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d); }
  catch { return d.toISOString().slice(0, 10); }
}
export function validEmail(e) {
  return typeof e === 'string' && e.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(e);
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function token() { const b = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function sha256hex(s) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); return [...h].map(x => x.toString(16).padStart(2, '0')).join(''); }
function site(env) { const s = String(env.SITE_URL || 'https://www.wartabiyetv.com/'); return s.endsWith('/') ? s : s + '/'; }
function self(env, req) { return String(env.PUBLIC_URL || new URL(req.url).origin).replace(/\/$/, ''); }

// ---------- storage ----------
let ready = null;
async function db(env) {
  if (!env.DB) throw new Error('no database');
  if (!ready || ready.env !== env.DB) {
    ready = { env: env.DB, p: (async () => {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS subs (email TEXT PRIMARY KEY, lang TEXT NOT NULL, status TEXT NOT NULL, token TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, confirmed INTEGER, last_sent TEXT, last_mail INTEGER)').run();
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)').run();
    })() };
  }
  await ready.p;
  return env.DB;
}
async function getMeta(env, k) { const r = await (await db(env)).prepare('SELECT v FROM meta WHERE k = ?').bind(k).first(); try { return r ? JSON.parse(r.v) : null; } catch { return null; } }
async function setMeta(env, k, v) { await (await db(env)).prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v)).run(); }
// a counter that expires (rate limits); returns the new count
async function bump(env, k, ttlMs, now = Date.now()) {
  const d = await db(env);
  const r = await d.prepare('SELECT n, exp FROM hits WHERE k = ?').bind(k).first();
  const n = r && r.exp > now ? r.n + 1 : 1;
  await d.prepare('INSERT INTO hits (k, n, exp) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n, exp = excluded.exp').bind(k, n, r && r.exp > now ? r.exp : now + ttlMs).run();
  return n;
}

// ---------- mail (Brevo) ----------
class MailError extends Error { constructor(m, status, quota) { super(m); this.status = status; this.quota = quota; } }
async function brevo(env, path, body) {
  const r = await fetch(BREVO + path, { method: body ? 'POST' : 'GET', headers: { 'api-key': env.BREVO_API_KEY, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  if (!r.ok) throw new MailError(`Brevo ${r.status}: ${(j && (j.message || j.code)) || text.slice(0, 160)}`, r.status, r.status === 402 || r.status === 429);
  return j || {};
}
export async function senderOf(env) {
  if (env.MAIL_FROM) return { name: env.MAIL_FROM_NAME || 'Wartabiye TV', email: env.MAIL_FROM };
  const c = await getMeta(env, 'sender');
  if (c && c.email && c.at > Date.now() - 6 * 3600 * 1000) return { name: 'Wartabiye TV', email: c.email };
  const j = await brevo(env, '/senders');
  const s = (j.senders || []).find(x => x.active);
  if (!s) throw new MailError('no active sender in the Brevo account', 400, false);
  await setMeta(env, 'sender', { email: s.email, at: Date.now() });
  return { name: 'Wartabiye TV', email: s.email };
}
async function sendMail(env, { to, subject, html, text, unsub, tag }) {
  const sender = await senderOf(env);
  const body = { sender, to: [{ email: to }], subject, htmlContent: html, textContent: text, tags: [tag] };
  if (unsub) body.headers = { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  try { return await brevo(env, '/smtp/email', body); }
  catch (e) {
    // a provider that refuses the unsubscribe headers still gets the email: the link is in the text as well
    if (unsub && e.status === 400 && /header/i.test(e.message)) { delete body.headers; return brevo(env, '/smtp/email', body); }
    throw e;
  }
}

// ---------- email and page content ----------
const LOGO = 'img/logo.png';
function frame(env, lang, inner, footer = '') {
  const t = T[lang], s = site(env);
  return `<!DOCTYPE html><html lang="${lang}" dir="${t.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Wartabiye TV</title></head>
<body style="margin:0;padding:0;background:#eef1f5;font-family:Arial,Helvetica,sans-serif;color:#14171c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f5"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;border-top:5px solid #F2060A" dir="${t.dir}">
<tr><td style="padding:18px 22px;background:#0b1626" align="${t.dir === 'rtl' ? 'right' : 'left'}"><a href="${esc(s)}?lang=${lang}" style="text-decoration:none;color:#ffffff;font-size:22px;font-weight:800;letter-spacing:.5px"><img src="${esc(s + LOGO)}" width="40" height="40" alt="" style="vertical-align:middle;border:0;border-radius:6px"> <span style="vertical-align:middle">WARTABIYE <span style="background:#F2060A;color:#fff;padding:1px 6px;border-radius:4px">TV</span></span></a></td></tr>
${inner}
${footer}
</table></td></tr></table></body></html>`;
}
export function confirmEmail(env, lang, link) {
  const t = T[lang];
  const html = frame(env, lang, `<tr><td style="padding:26px 22px 8px"><h1 style="margin:0 0 12px;font-size:22px">${esc(t.cTitle)}</h1><p style="margin:0 0 22px;font-size:16px;line-height:1.5">${esc(t.cBody)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#037BDC;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:13px 26px;border-radius:8px">${esc(t.cBtn)}</a>
<p style="margin:24px 0 6px;font-size:13px;color:#5b6472;line-height:1.5">${esc(t.cIgnore)}</p></td></tr>`, `<tr><td style="padding:14px 22px 20px;font-size:12px;color:#7a8290">© Wartabiye TV</td></tr>`);
  return { subject: t.cSubject, html, text: `${t.cTitle}\n\n${t.cBody}\n\n${t.cBtn}: ${link}\n\n${t.cIgnore}\n\nWartabiye TV` };
}
export function digestEmail(env, lang, stories, unsubLink, now = Date.now()) {
  const t = T[lang], s = site(env), d = dateText(lang, now), al = t.dir === 'rtl' ? 'right' : 'left';
  const items = stories.map((x, i) => `<tr><td style="padding:${i ? 6 : 4}px 22px 18px">
<a href="${esc(x.url)}" style="text-decoration:none;color:#14171c"><img src="${esc(x.image)}" width="556" alt="" style="display:block;width:100%;max-width:556px;height:auto;border:0;border-radius:8px;background:#dde3ea"></a>
${x.credit ? `<div style="font-size:11px;color:#7a8290;margin-top:4px">${esc(t.photo)}: ${esc(x.credit)}</div>` : ''}
<h2 style="margin:10px 0 6px;font-size:19px;line-height:1.3;text-align:${al}"><a href="${esc(x.url)}" style="color:#0b1626;text-decoration:none">${esc(x.title)}</a></h2>
<p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:#39404b;text-align:${al}">${esc(x.summary)}</p>
<a href="${esc(x.url)}" style="font-size:15px;font-weight:700;color:#037BDC;text-decoration:none">${esc(t.read)}</a></td></tr>${i < stories.length - 1 ? '<tr><td style="padding:0 22px"><div style="border-top:1px solid #e3e7ec"></div></td></tr>' : ''}`).join('\n');
  const html = frame(env, lang, `<tr><td style="padding:22px 22px 6px;text-align:${al}"><div style="font-size:13px;color:#F2060A;font-weight:700;text-transform:uppercase">${esc(d)}</div><h1 style="margin:4px 0 8px;font-size:24px">${esc(t.heading)}</h1><p style="margin:0 0 6px;font-size:15px;color:#39404b;line-height:1.5">${esc(t.intro)}</p></td></tr>
${items}
<tr><td align="center" style="padding:8px 22px 24px"><a href="${esc(s)}?lang=${lang}" style="display:inline-block;background:#F2060A;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 24px;border-radius:8px">${esc(t.visit)}</a></td></tr>`,
  `<tr><td style="padding:16px 22px 22px;background:#f6f8fa;font-size:12px;color:#5b6472;line-height:1.5;text-align:${al}">${esc(t.why)}<br><a href="${esc(unsubLink)}" style="color:#5b6472">${esc(t.unsub)}</a> · © Wartabiye TV</td></tr>`);
  const text = `${t.heading} · ${d}\n\n${stories.map(x => `${x.title}\n${x.summary}\n${x.url}`).join('\n\n')}\n\n${t.why}\n${t.unsub}: ${unsubLink}\n\nWartabiye TV · ${s}`;
  return { subject: t.subject.replace('{d}', d), html, text };
}
function page(env, lang, title, body, extra = '') {
  const t = T[lang], s = site(env);
  return new Response(frame(env, lang, `<tr><td style="padding:28px 22px 26px"><h1 style="margin:0 0 12px;font-size:22px">${esc(title)}</h1><p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(body)}</p>${extra}
<a href="${esc(s)}?lang=${lang}" style="color:#037BDC;font-weight:700;text-decoration:none;font-size:15px">${esc(t.back)} →</a></td></tr>`),
  { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}

// ---------- HTTP ----------
function cors(env, req) {
  const o = req.headers.get('Origin') || '';
  const ok = String(env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean).includes(o);
  return ok ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' };
}
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
async function admin(env, req) {
  const want = String(env.NEWSLETTER_ADMIN_TOKEN || '');
  const got = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (want.length < 32 || got.length !== want.length) return false;
  return (await sha256hex(got)) === (await sha256hex(want));
}

async function subscribe(env, req, now = Date.now()) {
  const h = cors(env, req);
  if (!h['Access-Control-Allow-Origin']) return json({ ok: false, error: 'origin' }, 403, h);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'bad' }, 400, h); }
  if (b && b.website) return json({ ok: true }, 200, h); // a robot filled the hidden field
  const email = String((b && b.email) || '').trim().toLowerCase();
  if (!validEmail(email)) return json({ ok: false, error: 'email' }, 400, h);
  const lang = langOf(b.lang);
  if (!env.BREVO_API_KEY) return json({ ok: false, error: 'off' }, 503, h);
  const ip = req.headers.get('CF-Connecting-IP') || 'x';
  if (await bump(env, 'ip:' + (await sha256hex(eatDay(now) + ip)).slice(0, 32), 3600 * 1000, now) > IP_PER_HOUR) return json({ ok: false, error: 'slow' }, 429, h);
  const max = parseInt(env.CONFIRM_PER_DAY || '100', 10);
  const d = await db(env);
  const row = await d.prepare('SELECT * FROM subs WHERE email = ?').bind(email).first();
  if (row && row.status === 'active') return json({ ok: true }, 200, h); // same answer: never tells a stranger who is subscribed
  if (row && row.last_mail && now - row.last_mail < RESEND_MS) return json({ ok: true }, 200, h);
  if (await bump(env, 'confirm:' + eatDay(now), 2 * 86400 * 1000, now) > max) return json({ ok: false, error: 'busy' }, 503, h);
  const tok = row ? row.token : token();
  if (row) await d.prepare('UPDATE subs SET lang = ?, last_mail = ? WHERE email = ?').bind(lang, now, email).run();
  else await d.prepare('INSERT INTO subs (email, lang, status, token, created, last_mail) VALUES (?, ?, ?, ?, ?, ?)').bind(email, lang, 'pending', tok, now, now).run();
  const m = confirmEmail(env, lang, `${self(env, req)}/v1/confirm?t=${tok}`);
  try { await sendMail(env, { to: email, ...m, tag: 'confirm' }); }
  catch (e) {
    if (!row) await d.prepare('DELETE FROM subs WHERE email = ?').bind(email).run();
    else await d.prepare('UPDATE subs SET last_mail = NULL WHERE email = ?').bind(email).run();
    console.log('confirm mail failed', e.message);
    return json({ ok: false, error: 'mail' }, 502, h);
  }
  return json({ ok: true }, 200, h);
}

async function confirm(env, url, now = Date.now()) {
  const t = url.searchParams.get('t') || '';
  const d = await db(env);
  const row = t.length >= 20 ? await d.prepare('SELECT * FROM subs WHERE token = ?').bind(t).first() : null;
  if (!row) return page(env, 'en', 'Wartabiye TV', T.en.bad);
  if (row.status !== 'active') await d.prepare("UPDATE subs SET status = 'active', confirmed = ? WHERE token = ?").bind(now, t).run();
  return page(env, row.lang, T[row.lang].okTitle, T[row.lang].okBody);
}

async function unsubscribe(env, req, url) {
  const t = url.searchParams.get('t') || '';
  const d = await db(env);
  const row = t.length >= 20 ? await d.prepare('SELECT lang FROM subs WHERE token = ?').bind(t).first() : null;
  const lang = row ? row.lang : 'en';
  if (req.method === 'POST') {
    if (row) await d.prepare('DELETE FROM subs WHERE token = ?').bind(t).run();
    return page(env, lang, 'Wartabiye TV', T[lang].uDone);
  }
  if (!row) return page(env, lang, 'Wartabiye TV', T[lang].uDone);
  return page(env, lang, T[lang].uTitle, '', `<form method="post" action="?t=${esc(t)}" style="margin:0 0 22px"><button type="submit" style="background:#F2060A;color:#fff;border:0;border-radius:8px;font-size:16px;font-weight:700;padding:13px 24px;cursor:pointer">${esc(T[lang].uBtn)}</button></form>`);
}

async function feedOf(env, now) {
  const r = await fetch(site(env) + 'data/newsletter.json?d=' + eatDay(now) + '-' + new Date(now).getUTCHours(), { headers: { 'User-Agent': 'WartabiyeTV-newsletter/1.0' }, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('feed ' + r.status);
  const f = await r.json();
  const age = now - Date.parse(f.generatedAt || 0);
  if (!(age < 36 * 3600 * 1000)) throw new Error('feed is older than 36 hours');
  return f;
}
function storiesFor(feed, lang) {
  const all = (feed.langs || {})[lang] || [];
  const s = site({ SITE_URL: feed.site });
  return all.filter(x => x && x.title && x.url && String(x.url).startsWith(s) && x.image && String(x.image).startsWith(s)).slice(0, 5);
}

// the morning run: up to BATCH subscribers who have not had today's email
export async function runDaily(env, { now = Date.now(), base } = {}) {
  const day = eatDay(now);
  const d = await db(env);
  const last = (await getMeta(env, 'lastRun')) || {};
  const out = { day, sent: 0, failed: 0, skipped: 0, left: 0, error: null };
  if (!env.BREVO_API_KEY) { out.error = 'BREVO_API_KEY missing'; return out; }
  base = String(base || env.PUBLIC_URL || '').replace(/\/$/, '');
  if (!base) { out.error = 'PUBLIC_URL missing'; return out; }
  await d.prepare("DELETE FROM subs WHERE status = 'pending' AND created < ?").bind(now - PENDING_DAYS * 86400 * 1000).run();
  await d.prepare('DELETE FROM hits WHERE exp < ?').bind(now).run();
  const rows = (await d.prepare("SELECT email, lang, token FROM subs WHERE status = 'active' AND (last_sent IS NULL OR last_sent < ?) ORDER BY confirmed LIMIT ?").bind(day, BATCH).all()).results || [];
  if (rows.length) {
    let feed;
    try { feed = await feedOf(env, now); } catch (e) { out.error = e.message; }
    if (feed) {
      let fails = 0;
      for (const r of rows) {
        const lang = langOf(r.lang), stories = storiesFor(feed, lang);
        if (!stories.length) { out.skipped++; await d.prepare('UPDATE subs SET last_sent = ? WHERE email = ?').bind(day, r.email).run(); continue; }
        const m = digestEmail(env, lang, stories, `${base}/v1/unsubscribe?t=${r.token}`, now);
        try {
          await sendMail(env, { to: r.email, ...m, unsub: `${base}/v1/unsubscribe?t=${r.token}`, tag: 'daily' });
          await d.prepare('UPDATE subs SET last_sent = ? WHERE email = ?').bind(day, r.email).run();
          out.sent++;
        } catch (e) {
          out.failed++; out.error = e.message;
          if (e.quota || ++fails >= 3) break; // daily limit reached or the service is down: the next run tries again
        }
      }
    }
  }
  out.left = ((await d.prepare("SELECT COUNT(*) AS n FROM subs WHERE status = 'active' AND (last_sent IS NULL OR last_sent < ?)").bind(day).first()) || {}).n || 0;
  const total = last.day === day ? { sent: (last.sent || 0) + out.sent, failed: (last.failed || 0) + out.failed } : { sent: out.sent, failed: out.failed };
  await setMeta(env, 'lastRun', { day, ...total, left: out.left, error: out.error, at: new Date(now).toISOString() });
  return out;
}

async function stats(env) {
  const d = await db(env);
  const rows = (await d.prepare('SELECT lang, status, COUNT(*) AS n FROM subs GROUP BY lang, status').all()).results || [];
  const by = {}; let active = 0, pending = 0;
  for (const r of rows) { (by[r.lang] = by[r.lang] || { active: 0, pending: 0 })[r.status] = r.n; if (r.status === 'active') active += r.n; else pending += r.n; }
  return { active, pending, byLang: by, lastRun: await getMeta(env, 'lastRun') };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '');
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
      if (p === '/v1/health') { let ok = true; try { await db(env); } catch { ok = false; } return json({ ok, configured: ok && !!env.BREVO_API_KEY }); }
      if (p === '/v1/subscribe' && req.method === 'POST') return await subscribe(env, req);
      if (p === '/v1/confirm' && req.method === 'GET') return await confirm(env, url);
      if (p === '/v1/unsubscribe' && (req.method === 'GET' || req.method === 'POST')) return await unsubscribe(env, req, url);
      if (['/v1/stats', '/v1/check', '/v1/run', '/v1/test'].includes(p)) {
        if (!(await admin(env, req))) return json({ ok: false, error: 'unauthorized' }, 401);
        if (p === '/v1/stats') return json(await stats(env));
        if (p === '/v1/check') {
          if (!env.BREVO_API_KEY) return json({ ok: false, error: 'BREVO_API_KEY missing' });
          try { const a = await brevo(env, '/account'); const s = await senderOf(env); return json({ ok: true, sender: s.email, plan: (a.plan || []).map(x => ({ type: x.type, credits: x.credits })) }); }
          catch (e) { return json({ ok: false, error: e.message }); }
        }
        if (p === '/v1/run' && req.method === 'POST') return json(await runDaily(env, { base: self(env, req) }));
        if (p === '/v1/test' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const email = String(b.email || '').trim().toLowerCase(), lang = langOf(b.lang);
          if (!validEmail(email)) return json({ ok: false, error: 'email' }, 400);
          const feed = await feedOf(env, Date.now()), stories = storiesFor(feed, lang);
          const row = await (await db(env)).prepare('SELECT token FROM subs WHERE email = ?').bind(email).first();
          const unsub = row ? `${self(env, req)}/v1/unsubscribe?t=${row.token}` : site(env);
          await sendMail(env, { to: email, ...digestEmail(env, lang, stories, unsub), unsub: row ? unsub : null, tag: 'test' });
          return json({ ok: true, stories: stories.length });
        }
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      console.log('error', e && e.message);
      return json({ ok: false, error: 'server' }, 500, cors(env, req));
    }
  },
  async scheduled(evt, env, ctx) {
    ctx.waitUntil(runDaily(env, { now: evt.scheduledTime || Date.now() }).then(r => console.log('daily', JSON.stringify(r))));
  },
};
