import { jsonResponse, hashPassword, normalizePkPhone, isValidPkPhone, isValidEmail, randomTokenHex, sha256Hex, makeSessionCookie } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 database binding (DB) is not configured.' }, 500);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
  const fullName = String(b.full_name || '').trim();
  const phone = normalizePkPhone(b.phone);
  const email = b.email ? String(b.email).trim().toLowerCase() : null;
  const password = String(b.password || '');

  if (!fullName || !isValidPkPhone(phone) || password.length < 6) {
    return jsonResponse({ error: 'Name, valid Pakistani phone, and password (6+ chars) are required.' }, 400);
  }
  if (email && !isValidEmail(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }

  try {
    const pwHash = await hashPassword(password);
    await env.DB.prepare(
      `INSERT INTO patients (phone, full_name, email, password_hash, is_registered)
       VALUES (?1, ?2, ?3, ?4, 1)
       ON CONFLICT(phone) DO UPDATE SET
         full_name = excluded.full_name,
         email = COALESCE(excluded.email, patients.email),
         password_hash = excluded.password_hash,
         is_registered = 1,
         updated_at = datetime('now')`
    ).bind(phone, fullName, email, pwHash).run();

    const patient = await env.DB.prepare(`SELECT id, phone, full_name, email FROM patients WHERE phone = ?1`).bind(phone).first();
    const rawTok = randomTokenHex(32);
    await env.DB.prepare(
      `INSERT INTO patient_sessions (token_hash, patient_id, expires_at) VALUES (?1, ?2, datetime('now', '+14 days'))`
    ).bind(await sha256Hex(rawTok), patient.id).run();

    return jsonResponse({ ok: true, patient }, 201, { 'Set-Cookie': makeSessionCookie('dwa_patient', rawTok, 14 * 86400) });
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('email')) {
      return jsonResponse({ error: 'This email is already registered with another phone number.' }, 409);
    }
    return jsonResponse({ error: 'Could not create account. Please try again.' }, 500);
  }
}
