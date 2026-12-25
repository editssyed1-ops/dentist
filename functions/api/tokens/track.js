import { jsonResponse, normalizePkPhone } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return jsonResponse({ error: 'D1 database binding (DB) is not configured.' }, 500);
  }
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim();
  if (!q) return jsonResponse({ error: 'Enter a token number or phone number.' }, 400);

  const normPhone = normalizePkPhone(q);
  const row = await env.DB.prepare(
    `SELECT * FROM tokens
     WHERE UPPER(token_code) = UPPER(?1) OR (patient_phone = ?2 AND length(?2) >= 10)
     ORDER BY token_date DESC, id DESC LIMIT 1`
  ).bind(q, normPhone).first();

  if (!row) return jsonResponse({ found: false, message: 'No matching token found.' }, 404);

  const [aheadRow, inChairRow, avgRow, versionRow] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM tokens
       WHERE token_date = ?1 AND branch = ?2 AND seq_number < ?3 AND status IN ('waiting', 'in_chair')`
    ).bind(row.token_date, row.branch, row.seq_number).first(),
    env.DB.prepare(
      `SELECT token_code FROM tokens WHERE token_date = ?1 AND branch = ?2 AND status = 'in_chair' ORDER BY seq_number ASC LIMIT 1`
    ).bind(row.token_date, row.branch).first(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'avg_consult_mins'`).first(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  const aheadCount = Number(aheadRow?.cnt || 0);
  const avgMins = Number(avgRow?.value || 15) || 15;

  return jsonResponse({
    found: true,
    queue_version: versionRow?.value || '0',
    token: {
      token_code: row.token_code,
      token_date: row.token_date,
      patient_name: row.patient_name,
      doctor_name: row.doctor_name,
      service_name: row.service_name,
      branch: row.branch,
      source: row.source,
      status: row.status,
      ahead_count: aheadCount,
      now_serving: inChairRow?.token_code || null,
      estimated_wait_min: row.status === 'waiting' ? aheadCount * avgMins : 0,
      assigned_time: row.assigned_time || '',
      estimated_end_time: row.estimated_end_time || '',
      duration_min: Number(row.duration_min || 30),
      accepted_at: row.accepted_at || '',
    },
  });
}
