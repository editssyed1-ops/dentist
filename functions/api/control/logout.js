import {
  getControlSession,
  resolveRequestedScope,
  getSettingJson,
  setSetting,
  clearSessionCookie,
  cookieNameForScope,
} from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  let bodyScope = null;
  try {
    const b = await request.clone().json();
    if (b?.scope === 'control1' || b?.scope === 'control2' || b?.scope === 'owner') {
      bodyScope = b.scope;
    }
  } catch {}
  const scope = bodyScope || resolveRequestedScope(request) || 'owner';
  try {
    const sess = await getControlSession(request, env, scope);
    if (sess && sess.role === 'owner') {
      await env.DB.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?1`).bind(sess.tokenHash).run();
    } else if (sess && sess.role === 'reception') {
      const sessions = await getSettingJson(env, 'staff_sessions_json', []);
      const filtered = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.token_hash !== sess.tokenHash);
      await setSetting(env, 'staff_sessions_json', JSON.stringify(filtered));
    }
  } catch {}

  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.append('Set-Cookie', clearSessionCookie(cookieNameForScope(scope)));
  headers.append('Set-Cookie', clearSessionCookie('dwa_admin'));
  return new Response(JSON.stringify({ ok: true, scope }), { status: 200, headers });
}
