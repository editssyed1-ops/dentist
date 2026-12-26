import { jsonResponse, getControlSession, getSettingJson, setSetting, clearSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  try {
    const sess = await getControlSession(request, env);
    if (sess && sess.role === 'owner') {
      await env.DB.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?1`).bind(sess.tokenHash).run();
    } else if (sess && sess.role === 'reception') {
      const sessions = await getSettingJson(env, 'staff_sessions_json', []);
      const filtered = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.token_hash !== sess.tokenHash);
      await setSetting(env, 'staff_sessions_json', JSON.stringify(filtered));
    }
  } catch {}
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie('dwa_admin') });
}
