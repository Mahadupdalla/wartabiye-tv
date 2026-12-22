# Wartabiye TV push notifications (Cloudflare Worker)

Browser push needs a private signing key (VAPID) and a list of subscribed browsers. GitHub Pages cannot keep a secret,
so both live in this small Cloudflare Worker (free plan) and **never** in this repository or the public website.

* The browser subscribes only after the visitor presses **Enable notifications** in the bell (`assets/notify.js`).
* The publish workflow (`tools/push_send.py`) calls `/v1/send` with the `PUSH_ADMIN_TOKEN` secret, **after** GitHub Pages
  is live with the new story. Each id is sent once (checked here and in `data/push-log.json`). Breaking news goes at once (max 4 a day); other stories at most one per
  publish, 6 a day, 90 min apart, never 23:00–06:00 EAT (settings in /admin/); links must be on the site.
* Stored per browser: the push endpoint and its two public keys, the chosen categories and the language. Nothing else.
* A subscription the browser has dropped (HTTP 404/410) is deleted automatically.

## Deploy (automatic)
`.github/workflows/push-deploy.yml` deploys this Worker on every change, with the **same** Cloudflare secrets the secure
admin uses (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). Nothing has to be done by hand:
* it creates the D1 database `wartabiye-push` once (D1 instead of Workers KV, because the site's token can create D1);
* it makes the VAPID key pair once; the private key is stored only in Cloudflare, and is never replaced while the Worker
  serves a key (that would cut off every subscriber). The public key is worked out from it;
* the send token is the `PUSH_ADMIN_TOKEN` repository secret if set, else derived from `CLOUDFLARE_API_TOKEN`
  (`python3 tools/push_send.py token`), the same way `publish.yml` and `live-status.yml` work it out;
* it writes the Worker address and public key into `data/notify-settings.json` and switches push on the first time
  only (the owner can switch it off in /admin/ → *Ogeysiisyada*; later deploys keep that choice), then republishes.

Visitors are invited politely: a small card (9 languages) after 45 s on a first visit or 12 s on a later page, only
when the browser has not been asked yet; "Not now" waits 14 days. The browser's own permission prompt appears only
after "Yes" (or "Enable notifications" in the bell).

To test delivery: enable notifications in your own browser, then create an alert in /admin/ → *Ogeysiisyada* (link it
to a published article, "U dir push" on) and Save. The result appears in /admin/ → *Xaaladda dirista* 2–4 minutes later.

## Endpoints
`GET /v1/health`, `GET /v1/key`, `POST /v1/subscribe`, `POST /v1/unsubscribe` (browser, CORS: wartabiyetv.com only),
`POST /v1/send` and `GET /v1/stats` (need `Authorization: Bearer <PUSH_ADMIN_TOKEN>`).

Free-plan limits: 50 outgoing requests per call (the workflow sends in pages of 40), 1 000 KV writes per day (one per
new subscriber or delivery log), 100 000 reads per day.

Tests (no network, no keys): `npm test` (runs everything twice: on a KV store and on SQLite as D1) — each test message is decrypted with the browser's
keys (RFC 8291) and the VAPID signature is verified (RFC 8292).

## Mobile app (Android + iPhone)
The Wartabiye TV app (`mobile/`) uses this same Worker. It registers an Expo push token with `POST /v1/app/register`
(`{token, categories, lang, platform}`; an empty category list removes it) and `POST /v1/app/unregister`. `/v1/send`
delivers to browsers first, then to app tokens through the Expo push service (Firebase for Android, Apple for iPhone),
100 per request; a tapped notification opens the article inside the app. The app works with only the `SUBS` store and
`PUSH_ADMIN_TOKEN` (no VAPID key needed). Optional secret `EXPO_ACCESS_TOKEN` if "enhanced push security" is on in Expo.
`/v1/stats` reports app tokens under `app` (total, android, ios, per category).
