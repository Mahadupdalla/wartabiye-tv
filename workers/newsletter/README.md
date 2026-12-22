# Email-ka wararka maalinlaha · Wartabiye TV daily news email

Subax kasta 07:00 (waqtiga Nairobi) akhristayaasha isdiiwaangeliyay waxay email ku helaan 5-ta war ee ugu muhiimsan
24-kii saacadood ee la soo dhaafay, luqaddooda (so, en, ar, fr, nl, it, de, tr, es), sawir iyo link leh.

- Sanduuqa isdiiwaangelinta: bog kasta, footer-ka korkiisa (`assets/newsletter.js`).
- Xaqiijin (double opt-in): email kaliya marka qofku riixo "Haa, xaqiiji".
- Ka bixid hal riix: link email kasta hoostiisa + `List-Unsubscribe` (Gmail/Outlook). Ka bixiddu email-ka way tirtirtaa.
- Email-yada waxay ku jiraan Cloudflare D1 oo kaliya, marna repo-ga ama website-ka.
- Wararka: `data/newsletter.json` (`tools/build_newsletter.py`): kaliya warar la daabacay, sawir u gaar ah leh, la turjumay.

## Hal mar oo kaliya: furaha Brevo (bilaash, 300 email maalintii)

1. Fur **brevo.com** → "Sign up free" → ku samee akoon email-ka Wartabiye TV.
2. Fur email-kaaga, riix link-ga Brevo si aad u xaqiijiso akoonka.
3. Brevo gudihiisa: magacaaga (kor, midig) → **SMTP & API** → **API Keys** → **Generate a new API key** → magac: `wartabiye` → koobi furaha.
4. GitHub: repo-ga → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**
   → Name: `BREVO_API_KEY` → Secret: ku dheji furaha → **Add secret**.

Intaas kadib wax kale ma jiraan: `.github/workflows/newsletter-deploy.yml` (maalin kasta, ama "Run workflow") ayaa
furaha geliya adeegga, hubiya, kadibna sanduuqa website-ka shida. Sanduuqu wuu qarsoon yahay ilaa email-ku shaqeeyo.

## Technical

Cloudflare Worker + D1 (free plan), deployed by `newsletter-deploy.yml` with the existing `CLOUDFLARE_API_TOKEN`.
Endpoints and limits: see the header of `src/index.js`. Tests: `npm test` (real SQLite as D1, fake Brevo).
Sender: the first active sender of the Brevo account (or `MAIL_FROM` in `wrangler.toml`).
