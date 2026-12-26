import {
  jsonResponse,
  getPktDateString,
  getPktCurrentMins,
  isSundayDate,
  normalizeBranch,
  getBlockedIntervals,
  findNextFreeSlot,
  bumpQueueVersion,
  format12h,
} from '../../_lib/security.js';

function daysBetween(dateA, dateB) {
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.floor((b - a) / 86400000);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);

  let b;
  try {
    b = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  const tokenCode = String(b.token_code || '').trim();
  if (!tokenCode) return jsonResponse({ error: 'Token code is required.' }, 400);

  const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE UPPER(token_code) = UPPER(?1)`).bind(tokenCode).first();
  if (!tok) return jsonResponse({ error: 'Token not found.' }, 404);
  if (['completed', 'cancelled', 'in_chair'].includes(tok.status)) {
    return jsonResponse({ error: `Cannot re-slot a token that is already ${tok.status}.` }, 400);
  }

  const today = getPktDateString();
  const branch = normalizeBranch(tok.branch);

  if (isSundayDate(today)) {
    return jsonResponse(
      { ok: false, full: true, message: `Today is Sunday (${branch} clinic is closed). Please book for the next open day.` },
      409
    );
  }

  const valRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'token_validity_days'`).first();
  const validityDays = Math.max(1, Math.min(30, Number(valRow?.value || 3) || 3));
  const ageDays = daysBetween(tok.token_date, today);

  if (ageDays > validityDays) {
    return jsonResponse(
      {
        ok: false,
        expired: true,
        validity_days: validityDays,
        message: `This token expired after ${validityDays} day(s). Please book a new token.`,
      },
      410
    );
  }

  const dur = Math.max(15, Number(tok.duration_min || 30) || 30);
  const { hours, intervals, closureIntervals } = await getBlockedIntervals(env, {
    date: today,
    branch,
    doctorId: tok.doctor_id,
    excludeTokenId: tok.id,
  });

  const fullClosure = closureIntervals.find((c) => c.full_day);
  if (fullClosure) {
    return jsonResponse(
      { ok: false, full: true, message: `${branch} clinic is closed today (${fullClosure.token_code}). Please book for the next day.` },
      409
    );
  }

  // Round current PKT time UP to the next 5-minute mark so late-comers NEVER get slotted into the past!
  const nowMins = Math.ceil(getPktCurrentMins() / 5) * 5;
  const minStart = Math.max(hours.openMin, nowMins);

  const next = findNextFreeSlot(intervals, hours.openMin, hours.closeMin, dur, minStart);
  if (!next) {
    return jsonResponse(
      {
        ok: false,
        full: true,
        message: 'No free slot is available for the rest of today. Please book a new token for the next day.',
      },
      409
    );
  }

  await env.DB.prepare(
    `UPDATE tokens
     SET token_date = ?1, status = 'waiting', assigned_time = ?2, estimated_end_time = ?3,
         accepted_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?4`
  ).bind(today, next.assigned_time, next.estimated_end_time, tok.id).run();

  await bumpQueueVersion(env);
  return jsonResponse({
    ok: true,
    token_code: tok.token_code,
    token_date: today,
    assigned_time: next.assigned_time,
    estimated_end_time: next.estimated_end_time,
    message: `Your token has been slotted for today at ${format12h(next.assigned_time)} – ${format12h(next.estimated_end_time)}!`,
  });
}
