import { jsonResponse, requireOwner, getSettingJson } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const logs = await getSettingJson(env, 'audit_log_json', []);
  return jsonResponse({ audit_logs: Array.isArray(logs) ? logs : [] });
}
