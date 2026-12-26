import {
  jsonResponse,
  getPktDateString,
  BRANCH_HOURS,
  timeToMins,
  minsToTime,
  bumpQueueVersion,
} from '../../_lib/security.js';

function daysBetween(dateA, dateB) {
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.floor((b - a) / 86400000);
}

async function getSettingJson(env, key, fallback) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?1`).bind(key).first();
    if (!row || !row.value) return fallback;
    return JSON.parse(row.value);
  } catch {
    return fallback;
  }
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
  if (tok.status === 'completed') {
    return jsonResponse({ error: 'This token is already completed.' }, 400);
  }

  const today = getPktDateString();
  const [valRow, dailyBreaks, extraBreaks] = await Promise.all([
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'token_validity_days'`).first(),
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
  ]);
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

  // Compute blocked intervals for today (bookings + daily breaks + extra breaks)
  const branch = tok.branch === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
  const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
  const dur = Math.max(15, Number(tok.duration_min || 30) || 30);

  const existing = await env.DB.prepare(
    `SELECT assigned_time, estimated_end_time, duration_min
     FROM tokens
     WHERE token_date = ?1 AND branch = ?2 AND id != ?3
       AND status IN ('waiting', 'in_chair')
       AND assigned_time IS NOT NULL AND assigned_time != ''`
  ).bind(today, branch, tok.id).all();

  const blocked = [];
  for (const r of existing.results || []) {
    const s = timeToMins(r.assigned_time);
    const d = Number(r.duration_min || 30) || 30;
    const e = r.estimated_end_time ? timeToMins(r.estimated_end_time) : s !== null ? s + d : null;
    if (s !== null && e !== null) blocked.push({ start: s, end: e });
  }
  for (const br of Array.isArray(dailyBreaks) ? dailyBreaks : []) {
    if (br.enabled && br.branch === branch && (br.doctor_id === 'all' || String(br.doctor_id) === String(tok.doctor_id))) {
      const s = timeToMins(br.start);
      const e = timeToMins(br.end);
      if (s !== null && e !== null) blocked.push({ start: s, end: e });
    }
  }
  for (const br of Array.isArray(extraBreaks) ? extraBreaks : []) {
    if (br.date === today && br.branch === branch && (br.doctor_id === 'all' || String(br.doctor_id) === String(tok.doctor_id))) {
      const s = timeToMins(br.start);
      const e = timeToMins(br.end);
      if (s !== null && e !== null) blocked.push({ start: s, end: e });
    }
  }

  blocked.sort((a, c) => a.start - c.start);

  let cursor = hours.openMin;
  let assignedStart = null;
  for (const iv of blocked) {
    if (iv.start - cursor >= dur) {
      assignedStart = cursor;
      break;
    }
    if (iv.end > cursor) cursor = iv.end;
  }
  if (assignedStart === null && hours.closeMin - cursor >= dur) {
    assignedStart = cursor;
  }

  if (assignedStart === null) {
    return jsonResponse(
      {
        ok: false,
        full: true,
        message: 'No free slot is available today. Please book a new token for the next day.',
      },
      409
    );
  }

  const assignedTime = minsToTime(assignedStart);
  const estimatedEndTime = minsToTime(assignedStart + dur);

  await env.DB.prepare(
    `UPDATE tokens
     SET token_date = ?1, status = 'waiting', assigned_time = ?2, estimated_end_time = ?3,
         accepted_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?4`
  ).bind(today, assignedTime, estimatedEndTime, tok.id).run();

  await bumpQueueVersion(env);
  return jsonResponse({
    ok: true,
    token_code: tok.token_code,
    token_date: today,
    assigned_time: assignedTime,
    estimated_end_time: estimatedEndTime,
    message: `Your token has been slotted for today at ${assignedTime}!`,
  });
}
