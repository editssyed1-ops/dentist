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
} from '../_lib/security.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ error: 'D1 database binding (DB) is not configured.' }, 500);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  const name = String(body.name || '').trim();
  const phone = normalizePkPhone(body.phone);
  const email = body.email ? String(body.email).trim().toLowerCase() : null;
  const branch = normalizeBranch(body.branch);
  const today = getPktDateString();
  let tokenDate = body.token_date ? String(body.token_date).trim() : today;
  let autoAdvancedDate = false;

  if (!name || !isValidPkPhone(phone)) {
    return jsonResponse({ error: 'Valid name and Pakistani phone number are required.' }, 400);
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
  // If booking for TODAY after clinic closing hours (e.g. 11:45 PM), auto-advance reservation to the next open clinic day
  // so the patient STILL gets a real sequential token number instead of an impossible expired same-day slot!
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

  // Prevent accidental duplicate active token spam (same phone + branch + date)
  const dup = await env.DB.prepare(
    `SELECT token_code FROM tokens WHERE token_date = ?1 AND branch = ?2 AND patient_phone = ?3 AND status IN ('waiting', 'in_chair') LIMIT 1`
  ).bind(tokenDate, branch, phone).first();
  if (dup) {
    return jsonResponse(
      { error: `You already have an active token (${dup.token_code}) for ${branch} on ${tokenDate}. Track it live instead.` },
      409
    );
  }

  let passwordHash = null;
  let isRegistered = false;
  if (body.create_account) {
    if (!body.password || String(body.password).length < 6) {
      return jsonResponse({ error: 'Account password must be at least 6 characters.' }, 400);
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
      notes: String(body.notes || '').trim(),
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
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('email')) {
      return jsonResponse(
        { error: 'This email is already linked to another phone number. Leave email blank or use your original phone.' },
        409
      );
    }
    return jsonResponse({ error: 'Could not issue token right now. Please try again.' }, 500);
  }
}
