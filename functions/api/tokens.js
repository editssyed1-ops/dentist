import { jsonResponse, hashPassword, issueNextToken, makeSessionCookie, randomTokenHex, sha256Hex, normalizePkPhone } from '../_lib/security.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  const name = String(body.name || '').trim();
  const phone = normalizePkPhone(body.phone);
  if (!name || phone.length < 10) {
    return jsonResponse({ error: 'Valid name and Pakistani phone number are required.' }, 400);
  }

  let passwordHash = null;
  let isRegistered = false;
  if (body.create_account && body.password && String(body.password).length >= 6) {
    passwordHash = await hashPassword(String(body.password));
    isRegistered = true;
  }

  const created = await issueNextToken(env, context, {
    name,
    phone,
    email: body.email ? String(body.email).trim().toLowerCase() : null,
    passwordHash,
    isRegistered,
    doctorId: body.doctor_id || null,
    serviceId: body.service_id || null,
    branch: body.branch || 'DHA Phase 5',
    source: 'online',
    dateStr: body.token_date || undefined,
    notes: body.notes || '',
  });

  const headers = {};
  if (isRegistered) {
    const p = await env.DB.prepare(`SELECT id FROM patients WHERE phone = ?1`).bind(phone).first();
    if (p) {
      const rawTok = randomTokenHex(32);
      const hashTok = await sha256Hex(rawTok);
      await env.DB.prepare(
        `INSERT INTO patient_sessions (token_hash, patient_id, expires_at) VALUES (?1, ?2, datetime('now', '+14 days'))`
      ).bind(hashTok, p.id).run();
      headers['Set-Cookie'] = makeSessionCookie('dwa_patient', rawTok, 14 * 86400);
    }
  }

  return jsonResponse({ ok: true, token: created, account_created: isRegistered }, 201, headers);
}
