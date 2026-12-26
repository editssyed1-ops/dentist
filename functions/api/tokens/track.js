import {
  jsonResponse,
  normalizePkPhone,
  getAuthenticatedPatient,
  requireAdmin,
} from '../../_lib/security.js';

function maskName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Patient';
  return parts
    .map((p) => (p.length <= 1 ? p : `${p[0]}${'*'.repeat(Math.min(3, p.length - 1))}`))
    .join(' ');
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return jsonResponse({ error: 'D1 database binding (DB) is not configured.' }, 500);
  }
  const url = new URL(request.url);
  const rawQ = String(url.searchParams.get('q') || '').trim().slice(0, 64);
  if (!rawQ) return jsonResponse({ error: 'Enter a token number or phone number.' }, 400);

  // Reject suspicious control characters
  if (/[^\w\s+\-.]/.test(rawQ)) {
    return jsonResponse({ error: 'Invalid token format.' }, 400);
  }

  const normPhone = normalizePkPhone(rawQ);
  const isPhoneLookup = /^\d{10,12}$/.test(normPhone);
  const isTokenLookup = /^(DL|DHA|MT)\s+\d{2}-\d{2}-(ON|W)?\d{3,}$/i.test(rawQ);

  if (!isPhoneLookup && !isTokenLookup) {
    return jsonResponse(
      { error: 'Use token format DHA DD-MM-ON001, MT DD-MM-W001, DL DD-MM-001, or your registered phone number.' },
      400
    );
  }

  const row = await env.DB.prepare(
    `SELECT * FROM tokens
     WHERE UPPER(token_code) = UPPER(?1) OR (?3 = 1 AND patient_phone = ?2)
     ORDER BY token_date DESC, id DESC LIMIT 1`
  )
    .bind(rawQ, normPhone, isPhoneLookup ? 1 : 0)
    .first();

  if (!row) return jsonResponse({ found: false, message: 'No matching token found.' }, 404);

  // Authorization check: only owner patient session or admin sees unmasked name
  const [authPatient, isAdmin] = await Promise.all([
    getAuthenticatedPatient(request, env).catch(() => null),
    requireAdmin(request, env).catch(() => false),
  ]);
  const isOwner = Boolean(authPatient && Number(authPatient.id) === Number(row.patient_id));
  const canSeeFullDetails = isAdmin || isOwner;

  const [aheadRow, inChairRow, avgRow, versionRow] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM tokens
       WHERE token_date = ?1 AND branch = ?2 AND seq_number < ?3 AND status IN ('waiting', 'in_chair')`
    )
      .bind(row.token_date, row.branch, row.seq_number)
      .first(),
    env.DB.prepare(
      `SELECT token_code FROM tokens WHERE token_date = ?1 AND branch = ?2 AND status = 'in_chair' ORDER BY seq_number ASC LIMIT 1`
    )
      .bind(row.token_date, row.branch)
      .first(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'avg_consult_mins'`).first(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  const aheadCount = Number(aheadRow?.cnt || 0);
  const avgMins = Number(avgRow?.value || 15) || 15;

  return jsonResponse({
    found: true,
    is_verified_owner: canSeeFullDetails,
    queue_version: versionRow?.value || '0',
    token: {
      token_code: row.token_code,
      token_date: row.token_date,
      patient_name: canSeeFullDetails ? row.patient_name : maskName(row.patient_name),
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
