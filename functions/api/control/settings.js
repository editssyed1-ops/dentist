import {
  jsonResponse,
  requireOwner,
  verifyCsrf,
  isSafeWebhookUrl,
  isSafeImageUrl,
  setSetting,
  sanitizeAdminSettings,
  writeAuditLog,
  getClientIp,
} from '../../_lib/security.js';

const BLOCKED_WRITE_RE = /^(queue_version|clinic_closures_json|doctor_daily_breaks_json|doctor_extra_breaks_json|staff_control|staff_sessions|owner_auth_fp|ephemeral_kv|tracking_secrets|synced_client|audit_log)/i;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const [sRes, wRes] = await Promise.all([
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
    env.DB.prepare(`SELECT id, event_type, token_code, target_url, http_status, created_at FROM webhook_events ORDER BY id DESC LIMIT 40`).all(),
  ]);
  const settings = sanitizeAdminSettings(sRes.results || []);
  return jsonResponse({ settings, webhook_events: wRes.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);
  const sess = await requireOwner(request, env);
  if (!sess) return jsonResponse({ error: 'Owner access required.' }, 403);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }

  if (b.settings && typeof b.settings === 'object') {
    const changed = {};
    for (const [rawKey, rawVal] of Object.entries(b.settings)) {
      const k = String(rawKey).trim();
      const v = String(rawVal ?? '').trim();
      if (!k || BLOCKED_WRITE_RE.test(k)) continue;
      if (k === 'webhook_url' && !isSafeWebhookUrl(v)) {
        return jsonResponse({ error: 'Webhook URL must be a public https:// endpoint.' }, 400);
      }
      if (k === 'avg_consult_mins') {
        const n = Number(v);
        if (Number.isNaN(n) || n < 5 || n > 120) {
          return jsonResponse({ error: 'Average consult minutes must be between 5 and 120.' }, 400);
        }
      }
      if (k.endsWith('_image') || k.endsWith('_img') || k === 'logo_url') {
        if (v && !isSafeImageUrl(v)) {
          return jsonResponse({ error: `Invalid image URL for ${k}.` }, 400);
        }
      }
      await setSetting(env, k, v);
      changed[k] = v;
    }
    await writeAuditLog(env, {
      actor: sess.username || 'Owner',
      role: 'owner',
      action: 'settings.update',
      target: Object.keys(changed).join(','),
      after: changed,
      ip: getClientIp(request),
    });
  }
  return jsonResponse({ ok: true });
}
