import {
  jsonResponse,
  normalizePkPhone,
  isValidPkPhone,
  getAuthenticatedPatient,
  getControlSession,
  resolveRequestedScope,
  verifyTrackingSecret,
  checkRateLimit,
  getClientIp,
  issueHashedOtp,
  verifyAndConsumeOtp,
  computeRealAvgWait,
} from '../../_lib/security.js';
import { sendEmail, sendSms } from '../../_lib/notify.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);

  const ip = getClientIp(request);
  const rl = await checkRateLimit(env, `track:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) {
    return jsonResponse({ error: 'Too many requests. Please wait a few minutes.' }, 429);
  }

  const url = new URL(request.url);
  const rawQ = String(url.searchParams.get('q') || url.searchParams.get('code') || '').trim().slice(0, 64);
  const secret = String(url.searchParams.get('secret') || '').trim().slice(0, 128);
  if (!rawQ) {
    return jsonResponse({ error: 'Use your private tracking link (token code + secret) or verify your phone with OTP.' }, 400);
  }
  if (/[^\w\s+\-.]/.test(rawQ)) {
    return jsonResponse({ error: 'Invalid tracking request.' }, 400);
  }

  const isTokenLookup = /^(DL|DHA|MT)\s+\d{2}-\d{2}-(ON|W)?\d{3,}$/i.test(rawQ);
  if (!isTokenLookup) {
    // Reject bare phone lookups without OTP or authenticated session!
    return jsonResponse(
      { error: 'For privacy, tracking requires your private booking link (token code + secret) or Phone + OTP verification.' },
      403
    );
  }

  const row = await env.DB.prepare(
    `SELECT * FROM tokens WHERE UPPER(token_code) = UPPER(?1) ORDER BY token_date DESC, id DESC LIMIT 1`
  ).bind(rawQ).first();

  // Check authorization:
  // 1) Valid cryptographic tracking secret for this token
  // 2) Authenticated owning patient session
  // 3) Authenticated owner or same-branch staff session
  const [hasValidSecret, authPatient, staffSess] = await Promise.all([
    row && secret ? verifyTrackingSecret(env, row.token_code, secret) : Promise.resolve(false),
    getAuthenticatedPatient(request, env).catch(() => null),
    getControlSession(request, env, resolveRequestedScope(request)).catch(() => null),
  ]);

  const isPatientOwner = Boolean(row && authPatient && Number(authPatient.id) === Number(row.patient_id));
  const isStaffAuthorized = Boolean(
    row && staffSess && (staffSess.role === 'owner' || staffSess.branch === row.branch)
  );
  const authorized = Boolean(row && (hasValidSecret || isPatientOwner || isStaffAuthorized));

  if (!row || !authorized) {
    // Generic error — prevents enumeration oracle!
    return jsonResponse(
      {
        found: false,
        error: 'Unable to verify this booking. Open your private tracking link from booking confirmation or sign in with your phone.',
      },
      403
    );
  }

  const [aheadRow, inChairRow, versionRow] = await Promise.all([
    env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM tokens
       WHERE token_date = ?1 AND branch = ?2 AND seq_number < ?3 AND status IN ('waiting', 'in_chair')`
    ).bind(row.token_date, row.branch, row.seq_number).first(),
    env.DB.prepare(
      `SELECT token_code FROM tokens WHERE token_date = ?1 AND branch = ?2 AND status = 'in_chair' ORDER BY seq_number ASC LIMIT 1`
    ).bind(row.token_date, row.branch).first(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  const aheadCount = Number(aheadRow?.cnt || 0);
  const avgMins = await computeRealAvgWait(env, row.token_date, row.branch, 15);

  return jsonResponse({
    found: true,
    is_verified_owner: true,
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

// POST /api/tokens/track: Phone + OTP verification flow (feature-flagged delivery)
export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  const ip = getClientIp(request);
  const rl = await checkRateLimit(env, `track_otp:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) return jsonResponse({ error: 'Too many OTP requests. Try again later.' }, 429);

  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }
  const phone = normalizePkPhone(b.phone);
  if (!isValidPkPhone(phone)) {
    return jsonResponse({ error: 'Enter a valid phone number.' }, 400);
  }

  if (b.action === 'request_otp') {
    const code = await issueHashedOtp(env, `track:${phone}`, 10 * 60 * 1000);
    const patient = await env.DB.prepare(`SELECT email FROM patients WHERE phone = ?1`).bind(phone).first();
    // Gracefully dispatch via configured provider (never returns OTP code in API response!)
    await Promise.allSettled([
      sendSms(env, { to: `+${phone}`, body: `Your verification code is ${code}. Valid for 10 minutes.` }),
      patient?.email
        ? sendEmail(env, { to: patient.email, subject: 'Your Tracking Verification Code', text: `Code: ${code} (expires in 10 minutes).`, html: `<p>Your code is <strong>${code}</strong> (expires in 10 minutes).</p>` })
        : Promise.resolve(),
    ]);
    return jsonResponse({ ok: true, message: 'If a booking exists for this number, a verification code has been sent.' });
  }

  if (b.action === 'verify_otp') {
    const check = await verifyAndConsumeOtp(env, `track:${phone}`, b.otp);
    if (!check.ok) return jsonResponse({ error: check.error }, 401);
    const row = await env.DB.prepare(
      `SELECT token_code, token_date, patient_name, doctor_name, service_name, branch, source, status, seq_number, assigned_time, estimated_end_time, duration_min, accepted_at
       FROM tokens WHERE patient_phone = ?1 ORDER BY token_date DESC, id DESC LIMIT 1`
    ).bind(phone).first();
    if (!row) return jsonResponse({ found: false, error: 'No matching booking found.' }, 404);
    return jsonResponse({ found: true, is_verified_owner: true, token: row });
  }

  return jsonResponse({ error: 'Unknown action.' }, 400);
}
