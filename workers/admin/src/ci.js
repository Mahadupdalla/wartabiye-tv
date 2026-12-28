// Translation for the website's own publishing workflow (GitHub Actions), without any shared secret.
// The workflow sends a GitHub OIDC token (permissions: id-token: write, audience "wartabiye-admin"). GitHub signs it;
// this Worker checks the signature with GitHub's public keys and accepts only a token issued to a workflow of this
// very repository (env.REPO). Then it translates with the same Workers AI binding as the dashboard (src/translate.js).
// Why: the Cloudflare API token in the repository may not call Workers AI directly, but this Worker can.
import { json } from './util.js';
import { translateOne, okLang } from './translate.js';

const ISSUER = 'https://token.actions.githubusercontent.com';
export const AUDIENCE = 'wartabiye-admin';
let JWKS = null; // { at, keys }

const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const part = s => JSON.parse(new TextDecoder().decode(b64u(s)));

async function keys(fetcher, force) {
  if (!force && JWKS && Date.now() - JWKS.at < 3600e3) return JWKS.keys;
  const r = await fetcher(ISSUER + '/.well-known/jwks');
  if (!r.ok) throw new Error('jwks ' + r.status);
  JWKS = { at: Date.now(), keys: (await r.json()).keys || [] };
  return JWKS.keys;
}

// returns the token's claims, or throws
export async function verifyGithubOidc(token, env, fetcher = fetch, nowSec = Math.floor(Date.now() / 1000)) {
  const bits = String(token || '').split('.');
  if (bits.length !== 3) throw new Error('not a token');
  const head = part(bits[0]), claims = part(bits[1]);
  if (head.alg !== 'RS256') throw new Error('alg');
  let jwk = (await keys(fetcher)).find(k => k.kid === head.kid);
  if (!jwk) jwk = (await keys(fetcher, true)).find(k => k.kid === head.kid);
  if (!jwk) throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(bits[2]), new TextEncoder().encode(bits[0] + '.' + bits[1]));
  if (!ok) throw new Error('signature');
  if (claims.iss !== ISSUER) throw new Error('issuer');
  if ((Array.isArray(claims.aud) ? claims.aud : [claims.aud]).indexOf(AUDIENCE) < 0) throw new Error('audience');
  if (!(claims.exp > nowSec) || (claims.nbf && claims.nbf > nowSec + 60)) throw new Error('expired');
  const repo = String(env.REPO || '').toLowerCase();
  if (!repo || String(claims.repository || '').toLowerCase() !== repo) throw new Error('repository');
  return claims;
}

// POST /ci/translate  (Authorization: Bearer <GitHub OIDC token>)  {lang, title, summary, body, imageAlt, from?}
// from: 'so' (default, the owner's articles) or 'en' (job adverts of shaqooyin/; then lang may also be 'so')
export async function ciTranslate(req, env, fetcher = fetch) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const auth = req.headers.get('authorization') || '';
  try { await verifyGithubOidc(auth.replace(/^Bearer\s+/i, ''), env, fetcher); }
  catch (e) { return json({ error: 'forbidden' }, 403); }
  if (!env.AI || !env.AI.run) return json({ error: 'not_enabled' }, 503);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  if (!okLang(b.lang, b.from)) return json({ error: 'bad_lang' }, 400);
  if (!String(b.title || '').trim()) return json({ error: 'empty' }, 400);
  if (['title', 'summary', 'body', 'imageAlt'].reduce((n, k) => n + String(b[k] || '').length, 0) > 40000) return json({ error: 'too_long' }, 413);
  try { return json(await translateOne(env, b.lang, b)); }
  catch (e) {
    // the caller is our own workflow: give it the reason, and what the language model said before the fallback
    console.error('ci translate', b.lang, e && e.message);
    return json({ error: e && e.quota ? 'quota' : 'failed', message: String((e && e.message) || e).slice(0, 600), llm: String(e && e.llm || "").slice(0, 600) }, 502);
  }
}
