import {
  jsonResponse,
  getControlSession,
  resolveRequestedScope,
  clearSessionCookie,
  cookieNameForScope,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ authenticated: false }, 500);
  const scope = resolveRequestedScope(request) || 'owner';
  const sess = await getControlSession(request, env, scope);
  if (!sess) {
    const headers = new Headers();
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.append('Set-Cookie', clearSessionCookie(cookieNameForScope(scope)));
    headers.append('Set-Cookie', clearSessionCookie('dwa_admin'));
    return new Response(JSON.stringify({ authenticated: false, scope }), { status: 401, headers });
  }
  return jsonResponse(
    {
      authenticated: true,
      role: sess.role,
      branch: sess.branch,
      scope: sess.scope || scope,
      username: sess.username || 'Owner',
    },
    200,
    { 'Cache-Control': 'no-store, no-cache, must-revalidate, private' }
  );
}
