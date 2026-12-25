import { jsonResponse, parseCookies, sha256Hex, clearSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  if (cookies.dwa_admin) {
    await env.DB.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?1`).bind(await sha256Hex(cookies.dwa_admin)).run();
  }
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie('dwa_admin') });
}
