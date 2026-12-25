import { jsonResponse, timingSafeEqual, randomTokenHex, sha256Hex, makeSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) {
    return jsonResponse({ error: 'ADMIN_PASSWORD is not configured in Cloudflare Environment Variables.' }, 500);
  }
  if (!timingSafeEqual(String(b.password || ''), expected)) {
    return jsonResponse({ error: 'Incorrect admin password.' }, 401);
  }
  const rawTok = randomTokenHex(32);
  await env.DB.prepare(
    `INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?1, datetime('now', '+24 hours'))`
  ).bind(await sha256Hex(rawTok)).run();
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': makeSessionCookie('dwa_admin', rawTok, 86400) });
}
