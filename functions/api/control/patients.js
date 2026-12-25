import { jsonResponse, requireAdmin } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const { results } = await env.DB.prepare(
    `SELECT id, phone, full_name, email, is_registered, visit_count, no_show_count, created_at
     FROM patients ORDER BY updated_at DESC LIMIT 200`
  ).all();
  return jsonResponse({ patients: results || [] });
}
