// "Run Auto-Publish Now" (owner's request, 13 Dec 2026): starts the news routine ("Wartabiye TV – wararka 3 saacadood kasta")
// once, right now, through the routine's own API trigger. Needs two Worker secrets copied from the repository secrets by
// admin-deploy.yml: ROUTINE_FIRE_URL (https://api.anthropic.com/v1/claude_code/routines/trig_…/fire) and ROUTINE_FIRE_TOKEN.
// The run uses the owner's Claude plan usage, like a scheduled run, so the button is limited to one start every 30 minutes.
import { json } from './util.js';
import { audit, hit } from './auth.js';

const URL_OK = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9_-]+\/fire$/;

export async function runNow(req, env, s) {
  const url = (env.ROUTINE_FIRE_URL || '').trim(), token = (env.ROUTINE_FIRE_TOKEN || '').trim();
  if (req.method === 'GET') return json({ ready: !!(token && URL_OK.test(url)) });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!token || !URL_OK.test(url)) return json({ ok: false, error: 'not_set_up', text: 'Add the repository secrets ROUTINE_FIRE_URL and ROUTINE_FIRE_TOKEN, then run the admin deploy workflow.' }, 400);
  if (!(await hit(env, 'run-now', 1, 1800)).ok) return json({ ok: false, error: 'too_soon', text: 'A run was started less than 30 minutes ago. Wait for it to finish.' }, 429);
  let r, body = {};
  for (const wait of [0, 2000, 5000]) {
    if (wait) await new Promise(f => setTimeout(f, wait));
    r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'Manual run started from the admin panel by the owner (Run Auto-Publish Now). Follow tools/news_task_prompt.md exactly as for a scheduled run.' }) });
    body = await r.json().catch(() => ({}));
    if (r.status < 500) break; // only server errors are retried: a 4xx retry would start nothing or a duplicate run
  }
  const ok = r.ok && body.type === 'routine_fire';
  await audit(env, req, 'run_now', { login: s.login, ok, detail: ok ? body.claude_code_session_id : 'HTTP ' + r.status + ' ' + (body.error?.type || '') });
  if (ok) return json({ ok: true, sessionUrl: body.claude_code_session_url || null });
  const text = r.status === 429 ? 'Claude refused: the hourly start limit or the plan usage limit is reached. Try again later.'
    : r.status === 401 ? 'Claude refused the token. Make a new token on the routine (API trigger) and update ROUTINE_FIRE_TOKEN.'
    : r.status === 400 ? 'Claude refused: the routine may be paused.' : 'Claude answered HTTP ' + r.status + '.';
  return json({ ok: false, error: 'claude_' + r.status, text }, 502);
}
