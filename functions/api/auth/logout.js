import { jsonResponse, parseCookies, sha256Hex, clearSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  if (cookies.dwa_patient) {
    await env.DB.prepare(`DELETE FROM patient_sessions WHERE token_hash = ?1`).bind(await sha256Hex(cookies.dwa_patient)).run();
  }
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie('dwa_patient') });
}
