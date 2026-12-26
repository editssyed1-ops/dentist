import { jsonResponse, timingSafeEqual, randomTokenHex, sha256Hex, makeSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 database binding missing' }, 500);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) {
    return jsonResponse({ error: 'ADMIN_PASSWORD is not configured in Cloudflare Environment Variables.' }, 500);
  }
  const entered = String(b.password || '');
  if (!entered || !timingSafeEqual(entered, expected)) {
    return jsonResponse({ error: 'Incorrect admin password.' }, 401);
  }
  const rawTok = randomTokenHex(32);
  await env.DB.prepare(
    `INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?1, datetime('now', '+24 hours'))`
  ).bind(await sha256Hex(rawTok)).run();
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': makeSessionCookie('dwa_admin', rawTok, 86400) });
}
