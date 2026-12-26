import { jsonResponse, getControlSession, resolveRequestedScope } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  const sess = await getControlSession(request, env, resolveRequestedScope(request));
  if (!sess) return jsonResponse({ error: 'Unauthorized' }, 401);

  let results;
  if (sess.role === 'reception') {
    const res = await env.DB.prepare(
      `SELECT DISTINCT p.id, p.phone, p.full_name, p.email, p.is_registered, p.visit_count, p.no_show_count, p.created_at
       FROM patients p
       JOIN tokens t ON t.patient_id = p.id
       WHERE t.branch = ?1
       ORDER BY p.updated_at DESC LIMIT 200`
    ).bind(sess.branch).all();
    results = res.results || [];
  } else {
    const res = await env.DB.prepare(
      `SELECT id, phone, full_name, email, is_registered, visit_count, no_show_count, created_at
       FROM patients ORDER BY updated_at DESC LIMIT 200`
    ).all();
    results = res.results || [];
  }
  return jsonResponse({ patients: results });
}
