import { jsonResponse, requireAdmin, requireOwner, isSafeWebhookUrl, isSafeImageUrl, setSetting } from '../../_lib/security.js';

const BLOCKED_KEYS = new Set([
  'queue_version',
  'clinic_closures_json',
  'doctor_daily_breaks_json',
  'doctor_extra_breaks_json',
]);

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
  if (!(await requireOwner(request, env))) return jsonResponse({ error: 'Owner access required.' }, 403);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  if (b.settings && typeof b.settings === 'object') {
    for (const [rawKey, rawVal] of Object.entries(b.settings)) {
      const k = String(rawKey).trim();
      const v = String(rawVal ?? '').trim();
      if (!k || BLOCKED_KEYS.has(k)) continue;
      if (k === 'webhook_url' && !isSafeWebhookUrl(v)) {
        return jsonResponse({ error: 'Webhook URL must be a public https:// endpoint.' }, 400);
      }
      if (k === 'avg_consult_mins') {
        const n = Number(v);
        if (Number.isNaN(n) || n < 5 || n > 120) {
          return jsonResponse({ error: 'Average consult minutes must be between 5 and 120.' }, 400);
        }
      }
      if (k.endsWith('_image') || k.endsWith('_img')) {
        if (v && !isSafeImageUrl(v)) {
          return jsonResponse({ error: `Invalid image URL for ${k}.` }, 400);
        }
      }
      await setSetting(env, k, v);
    }
  }
  return jsonResponse({ ok: true });
}
