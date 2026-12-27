import {
  jsonResponse,
  hashPassword,
  normalizePkPhone,
  isValidPkPhone,
  isValidEmail,
  randomTokenHex,
  sha256Hex,
  makeSessionCookie,
  verifyCsrf,
  checkRateLimit,
  verifyTurnstile,
  getClientIp,
} from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);

  const ip = getClientIp(request);
  const rl = await checkRateLimit(env, `reg:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) return jsonResponse({ error: 'Too many registration attempts. Try again later.' }, 429);

  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }

  const ts = await verifyTurnstile(request, env, b.turnstile_token);
  if (!ts.ok) return jsonResponse({ error: ts.error }, 403);

  const fullName = String(b.full_name || '').trim().slice(0, 80);
  const phone = normalizePkPhone(b.phone);
  const email = b.email ? String(b.email).trim().toLowerCase() : null;
  const password = String(b.password || '');

  if (!fullName || !isValidPkPhone(phone) || password.length < 10) {
    return jsonResponse({ error: 'Name, valid phone number, and password (10+ characters) are required.' }, 400);
  }
  if (email && !isValidEmail(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }

  try {
    // CRITICAL SECURITY FIX: Prevent account takeover of already-registered phone numbers!
    const existing = await env.DB.prepare(
      `SELECT id, is_registered, password_hash FROM patients WHERE phone = ?1`
    ).bind(phone).first();
    if (existing && (Number(existing.is_registered) === 1 || existing.password_hash)) {
      return jsonResponse({ error: 'An account with this phone number already exists. Please sign in instead.' }, 409);
    }

    const pwHash = await hashPassword(password);
    if (existing) {
      await env.DB.prepare(
        `UPDATE patients SET full_name = ?1, email = COALESCE(?2, email), password_hash = ?3, is_registered = 1, updated_at = datetime('now') WHERE id = ?4`
      ).bind(fullName, email, pwHash, existing.id).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO patients (phone, full_name, email, password_hash, is_registered) VALUES (?1, ?2, ?3, ?4, 1)`
      ).bind(phone, fullName, email, pwHash).run();
    }

    const patient = await env.DB.prepare(`SELECT id, phone, full_name, email FROM patients WHERE phone = ?1`).bind(phone).first();
    const rawTok = randomTokenHex(32);
    await env.DB.prepare(
      `INSERT INTO patient_sessions (token_hash, patient_id, expires_at) VALUES (?1, ?2, datetime('now', '+14 days'))`
    ).bind(await sha256Hex(rawTok), patient.id).run();

    return jsonResponse({ ok: true, patient }, 201, { 'Set-Cookie': makeSessionCookie('dwa_patient', rawTok, 14 * 86400) });
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('email')) {
      return jsonResponse({ error: 'This email is already registered.' }, 409);
    }
    return jsonResponse({ error: 'Could not create account. Please try again.' }, 500);
  }
}
