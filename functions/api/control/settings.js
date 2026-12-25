import { jsonResponse, requireAdmin } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const [sRes, wRes] = await Promise.all([
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
    env.DB.prepare(`SELECT * FROM webhook_events ORDER BY id DESC LIMIT 40`).all(),
  ]);
  const settings = {};
  (sRes.results || []).forEach((r) => { settings[r.key] = r.value; });
  return jsonResponse({ settings, webhook_events: wRes.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const b = await request.json();
  if (b.settings && typeof b.settings === 'object') {
    for (const [k, v] of Object.entries(b.settings)) {
      await env.DB.prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      ).bind(String(k), String(v)).run();
    }
  }
  return jsonResponse({ ok: true });
}
