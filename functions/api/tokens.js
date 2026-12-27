import {
  jsonResponse,
  hashPassword,
  issueNextToken,
  makeSessionCookie,
  randomTokenHex,
  sha256Hex,
  normalizePkPhone,
  isValidPkPhone,
  isValidEmail,
  normalizeBranch,
  getPktDateString,
  isValidDateStr,
  isSundayDate,
  getClosureIntervalsForDate,
  BRANCH_HOURS,
  getSlotFloorForDate,
  addDaysToDateStr,
  findNextOpenDate,
  getClientIp,
  checkRateLimit,
  verifyTurnstile,
  getSettingJson,
  setSetting,
  generateTrackingSecret,
  saveTrackingSecret,
  verifyCsrf,
  parseCookies,
} from '../_lib/security.js';
import { sendBookingConfirmation } from '../_lib/notify.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);

  const ip = getClientIp(request);
  const ipRl = await checkRateLimit(env, `book_ip:${ip}`, 15, 10 * 60 * 1000);
  if (!ipRl.allowed) {
    return jsonResponse({ error: 'Too many booking attempts. Please wait a few minutes.' }, 429);
  }

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON payload.' }, 400); }

  const ts = await verifyTurnstile(request, env, body.turnstile_token);
  if (!ts.ok) return jsonResponse({ error: ts.error }, 403);

  // Idempotency via client_uuid so retries never double-book
  const clientUuid = body.client_uuid ? String(body.client_uuid).trim().slice(0, 80) : '';
  if (clientUuid) {
    const synced = await getSettingJson(env, 'synced_client_uuids_json', []);
    if (Array.isArray(synced) && synced.includes(clientUuid)) {
      return jsonResponse({ ok: true, duplicate_ignored: true, message: 'Booking already received.' }, 200);
    }
  }

  const name = String(body.name || '').trim().slice(0, 80);
  const phone = normalizePkPhone(body.phone);
  const email = body.email ? String(body.email).trim().toLowerCase() : null;
  const branch = normalizeBranch(body.branch);
  const today = getPktDateString();
  let tokenDate = body.token_date ? String(body.token_date).trim() : today;
  let autoAdvancedDate = false;

  if (!name || !isValidPkPhone(phone)) {
    return jsonResponse({ error: 'Valid name and phone number are required.' }, 400);
  }
  const phoneRl = await checkRateLimit(env, `book_ph:${phone}`, 5, 10 * 60 * 1000);
  if (!phoneRl.allowed) {
    return jsonResponse({ error: 'Too many requests for this phone number. Please wait.' }, 429);
  }
  if (email && !isValidEmail(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (!isValidDateStr(tokenDate)) {
    return jsonResponse({ error: 'Invalid booking date format.' }, 400);
  }
  if (tokenDate < today) {
    return jsonResponse({ error: 'Cannot book a token for a past date.' }, 400);
  }
  const maxDate = addDaysToDateStr(today, 30);
  if (tokenDate > maxDate) {
    return jsonResponse({ error: 'Please select a date within the next 30 days.' }, 400);
  }

  const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
  if (tokenDate === today) {
    const todayFloor = getSlotFloorForDate(today, hours);
    if (todayFloor.isEndedToday) {
      if (body.token_date) {
        return jsonResponse(
          { error: `Today's ${branch} clinic hours (${hours.label}) have already ended. Please choose tomorrow or a later open date.` },
          409
        );
      }
      tokenDate = await findNextOpenDate(env, addDaysToDateStr(today, 1), branch);
      autoAdvancedDate = true;
    }
  }
  if (isSundayDate(tokenDate)) {
    return jsonResponse({ error: `Clinic is closed on Sundays (${tokenDate}). Please choose Monday–Saturday.` }, 409);
  }

  const closures = await getClosureIntervalsForDate(env, tokenDate, branch);
  const fullClosure = closures.find((c) => c.full_day);
  if (fullClosure) {
    return jsonResponse(
      { error: `${branch} clinic is closed on ${tokenDate} for "${fullClosure.token_code}".` },
      409
    );
  }

  // Configurable max active tokens per phone per day
  const maxRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'booking_max_active_per_phone_day'`).first();
  const maxPerDay = Math.max(1, Math.min(10, Number(maxRow?.value || 1) || 1));
  const activeCountRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM tokens WHERE token_date = ?1 AND branch = ?2 AND patient_phone = ?3 AND status IN ('waiting', 'in_chair')`
  ).bind(tokenDate, branch, phone).first();
  if (Number(activeCountRow?.cnt || 0) >= maxPerDay) {
    return jsonResponse(
      { error: `You already have the maximum active booking(s) for ${branch} on ${tokenDate}.` },
      409
    );
  }

  let passwordHash = null;
  let isRegistered = false;
  if (body.create_account) {
    if (!body.password || String(body.password).length < 10) {
      return jsonResponse({ error: 'Account password must be at least 10 characters.' }, 400);
    }
    const existingAcct = await env.DB.prepare(
      `SELECT is_registered, password_hash FROM patients WHERE phone = ?1`
    ).bind(phone).first();
    if (existingAcct && (Number(existingAcct.is_registered) === 1 || existingAcct.password_hash)) {
      return jsonResponse({ error: 'An account with this phone number already exists. Sign in instead.' }, 409);
    }
    passwordHash = await hashPassword(String(body.password));
    isRegistered = true;
  }

  try {
    const created = await issueNextToken(env, context, {
      name,
      phone,
      email,
      passwordHash,
      isRegistered,
      doctorId: body.doctor_id || null,
      serviceId: body.service_id || null,
      branch,
      source: 'online',
      dateStr: tokenDate,
      notes: String(body.notes || '').trim().slice(0, 400),
    });

    // Generate cryptographically random tracking secret & store ONLY its SHA-256 hash
    const trackingSecret = generateTrackingSecret();
    await saveTrackingSecret(env, created.token_code, trackingSecret);
    const origin = new URL(request.url).origin;
    const trackingUrl = `${origin}/track?code=${encodeURIComponent(created.token_code)}&secret=${encodeURIComponent(trackingSecret)}`;

    if (clientUuid) {
      const synced = await getSettingJson(env, 'synced_client_uuids_json', []);
      await setSetting(env, 'synced_client_uuids_json', JSON.stringify([clientUuid, ...(Array.isArray(synced) ? synced : [])].slice(0, 500)));
    }

    if (context?.waitUntil) {
      context.waitUntil(
        sendBookingConfirmation(env, {
          email,
          phone,
          tokenCode: created.token_code,
          branch,
          date: tokenDate,
          trackingUrl,
        })
      );
    }

    const headers = new Headers();
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('X-Content-Type-Options', 'nosniff');
    try {
      const prevCookies = parseCookies(request.headers.get('Cookie'));
      const prevMap = prevCookies.dwa_track ? JSON.parse(prevCookies.dwa_track) : {};
      const nextMap = prevMap && typeof prevMap === 'object' ? { ...prevMap } : {};
      const trimmed = Object.fromEntries(Object.entries(nextMap).slice(-4));
      trimmed[String(created.token_code).toUpperCase()] = trackingSecret;
      headers.append('Set-Cookie', makeSessionCookie('dwa_track', JSON.stringify(trimmed), 7 * 86400));
    } catch {}
    if (isRegistered) {
      const p = await env.DB.prepare(`SELECT id FROM patients WHERE phone = ?1`).bind(phone).first();
      if (p) {
        const rawTok = randomTokenHex(32);
        await env.DB.prepare(
          `INSERT INTO patient_sessions (token_hash, patient_id, expires_at) VALUES (?1, ?2, datetime('now', '+14 days'))`
        ).bind(await sha256Hex(rawTok), p.id).run();
        headers.append('Set-Cookie', makeSessionCookie('dwa_patient', rawTok, 14 * 86400));
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        token: created,
        tracking_secret: trackingSecret,
        tracking_url: trackingUrl,
        auto_advanced_date: autoAdvancedDate,
        date_note: autoAdvancedDate ? `Today's ${branch} hours ended, so your reservation is scheduled for ${tokenDate}.` : '',
        account_created: isRegistered,
      }),
      { status: 201, headers }
    );
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('email')) {
      return jsonResponse({ error: 'This email is already linked to another account.' }, 409);
    }
    return jsonResponse({ error: 'Could not issue token right now. Please try again.' }, 500);
  }
}
