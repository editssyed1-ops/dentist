import { jsonResponse, requireAdmin } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  const ok = await requireAdmin(request, env);
  return ok ? jsonResponse({ authenticated: true }) : jsonResponse({ authenticated: false }, 401);
}
