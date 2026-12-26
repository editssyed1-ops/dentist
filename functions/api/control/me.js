import { jsonResponse, getControlSession } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ authenticated: false }, 500);
  const sess = await getControlSession(request, env);
  if (!sess) return jsonResponse({ authenticated: false }, 401);
  return jsonResponse({
    authenticated: true,
    role: sess.role,
    branch: sess.branch,
    scope: sess.scope || 'owner',
    username: sess.username || 'Owner',
  });
}
