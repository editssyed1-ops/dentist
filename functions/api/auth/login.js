import { jsonResponse, normalizePkPhone, verifyPassword, randomTokenHex, sha256Hex, makeSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 database binding missing' }, 500);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
  const idVal = String(b.identifier || b.phone || '').trim();
  const password = String(b.password || '');
  if (!idVal || !password) {
    return jsonResponse({ error: 'Phone/email and password are required.' }, 400);
  }
  const phone = normalizePkPhone(idVal);

  const patient = await env.DB.prepare(
    `SELECT id, phone, full_name, email, password_hash FROM patients
     WHERE phone = ?1 OR (email = LOWER(?2) AND email IS NOT NULL)`
  ).bind(phone, idVal).first();

  if (!patient || !patient.password_hash || !(await verifyPassword(password, patient.password_hash))) {
    return jsonResponse({ error: 'Invalid phone/email or password.' }, 401);
  }

  const rawTok = randomTokenHex(32);
  await env.DB.prepare(
    `INSERT INTO patient_sessions (token_hash, patient_id, expires_at) VALUES (?1, ?2, datetime('now', '+14 days'))`
  ).bind(await sha256Hex(rawTok), patient.id).run();

  return jsonResponse(
    { ok: true, patient: { id: patient.id, phone: patient.phone, full_name: patient.full_name, email: patient.email } },
    200,
    { 'Set-Cookie': makeSessionCookie('dwa_patient', rawTok, 14 * 86400) }
  );
}
