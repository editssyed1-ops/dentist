import {
  jsonResponse,
  requireAdmin,
  getPktDateString,
  BRANCH_HOURS,
  timeToMins,
  minsToTime,
  bumpQueueVersion,
} from '../../_lib/security.js';

async function getSettingJson(env, key, fallback) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?1`).bind(key).first();
    if (!row || !row.value) return fallback;
    return JSON.parse(row.value);
  } catch {
    return fallback;
  }
}

async function setSetting(env, key, valueStr) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).bind(key, String(valueStr)).run();
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  const [closures, dailyBreaks, extraBreaks, valRow] = await Promise.all([
    getSettingJson(env, 'clinic_closures_json', []),
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'token_validity_days'`).first(),
  ]);

  return jsonResponse({
    today: getPktDateString(),
    closures: Array.isArray(closures) ? closures : [],
    daily_breaks: Array.isArray(dailyBreaks) ? dailyBreaks : [],
    extra_breaks: Array.isArray(extraBreaks) ? extraBreaks : [],
    token_validity_days: Math.max(1, Math.min(30, Number(valRow?.value || 3) || 3)),
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  let b;
  try {
    b = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  // 1. Add Clinic Closure / Holiday Banner
  if (b.action === 'add_closure') {
    const reason = String(b.reason || '').trim().slice(0, 160);
    const startDate = String(b.start_date || '').trim();
    const startTime = String(b.start_time || '00:00').trim();
    const endDate = String(b.end_date || startDate).trim();
    const endTime = String(b.end_time || '23:59').trim();
    const branch = ['DHA Phase 5', 'Model Town'].includes(b.branch) ? b.branch : 'All Branches';

    if (!reason || !startDate || !endDate) {
      return jsonResponse({ error: 'Reason, start date, and end date are required.' }, 400);
    }
    const startIso = `${startDate}T${startTime}`;
    const endIso = `${endDate}T${endTime}`;
    if (endIso <= startIso) {
      return jsonResponse({ error: 'End date/time must be after start date/time.' }, 400);
    }

    const list = await getSettingJson(env, 'clinic_closures_json', []);
    const item = {
      id: `cl_${Date.now()}`,
      branch,
      reason,
      start_date: startDate,
      start_time: startTime,
      end_date: endDate,
      end_time: endTime,
      active: true,
    };
    const next = [item, ...(Array.isArray(list) ? list : [])].slice(0, 40);
    await setSetting(env, 'clinic_closures_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, closure: item, closures: next }, 201);
  }

  if (b.action === 'toggle_closure' && b.id) {
    const list = await getSettingJson(env, 'clinic_closures_json', []);
    const next = (Array.isArray(list) ? list : []).map((c) =>
      c.id === b.id ? { ...c, active: !c.active } : c
    );
    await setSetting(env, 'clinic_closures_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, closures: next });
  }

  if (b.action === 'delete_closure' && b.id) {
    const list = await getSettingJson(env, 'clinic_closures_json', []);
    const next = (Array.isArray(list) ? list : []).filter((c) => c.id !== b.id);
    await setSetting(env, 'clinic_closures_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, closures: next });
  }

  // 2. Fixed Daily Doctor Break (blocks slot every day)
  if (b.action === 'save_daily_break') {
    const branch = b.branch === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
    const doctorId = String(b.doctor_id || 'all');
    const start = String(b.start || '').trim();
    const end = String(b.end || '').trim();
    const label = String(b.label || 'Daily Break').trim().slice(0, 60);
    const sMin = timeToMins(start);
    const eMin = timeToMins(end);
    if (sMin === null || eMin === null || eMin <= sMin) {
      return jsonResponse({ error: 'End time must be after start time.' }, 400);
    }

    const list = await getSettingJson(env, 'doctor_daily_breaks_json', []);
    const filtered = (Array.isArray(list) ? list : []).filter(
      (x) => !(x.branch === branch && String(x.doctor_id) === doctorId)
    );
    const entry = { id: `db_${branch}_${doctorId}`, branch, doctor_id: doctorId, start, end, label, enabled: true };
    const next = [entry, ...filtered];
    await setSetting(env, 'doctor_daily_breaks_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, daily_breaks: next });
  }

  if (b.action === 'delete_daily_break' && b.id) {
    const list = await getSettingJson(env, 'doctor_daily_breaks_json', []);
    const next = (Array.isArray(list) ? list : []).filter((x) => x.id !== b.id);
    await setSetting(env, 'doctor_daily_breaks_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, daily_breaks: next });
  }

  // 3. Extra/Custom Break Override + AUTO-RESCHEDULE Overlapping Tokens!
  if (b.action === 'apply_extra_break') {
    const date = String(b.date || getPktDateString()).trim();
    const branch = b.branch === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
    const doctorId = String(b.doctor_id || 'all');
    const start = String(b.start || '').trim();
    const end = String(b.end || '').trim();
    const label = String(b.label || 'Extra Break').trim().slice(0, 60);

    const brkStart = timeToMins(start);
    const brkEnd = timeToMins(end);
    if (brkStart === null || brkEnd === null || brkEnd <= brkStart) {
      return jsonResponse({ error: 'Break end time must be after start time.' }, 400);
    }

    const extraList = await getSettingJson(env, 'doctor_extra_breaks_json', []);
    const newBreak = { id: `eb_${Date.now()}`, date, branch, doctor_id: doctorId, start, end, label };
    const nextExtra = [newBreak, ...(Array.isArray(extraList) ? extraList : [])].slice(0, 80);
    await setSetting(env, 'doctor_extra_breaks_json', JSON.stringify(nextExtra));

    // Fetch accepted waiting tokens on that date/branch/doctor to auto-shift collisions
    const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
    let tokensRes = { results: [] };
    try {
      tokensRes = doctorId !== 'all' && Number(doctorId) > 0
        ? await env.DB.prepare(
            `SELECT id, token_code, assigned_time, estimated_end_time, duration_min
             FROM tokens
             WHERE token_date = ?1 AND branch = ?2 AND doctor_id = ?3
               AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
             ORDER BY assigned_time ASC`
          ).bind(date, branch, Number(doctorId)).all()
        : await env.DB.prepare(
            `SELECT id, token_code, assigned_time, estimated_end_time, duration_min
             FROM tokens
             WHERE token_date = ?1 AND branch = ?2
               AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
             ORDER BY assigned_time ASC`
          ).bind(date, branch).all();
    } catch {
      tokensRes = { results: [] };
    }

    const shifted = [];
    const overflow = [];
    let cursor = brkEnd;
    for (const tok of tokensRes.results || []) {
      const tStart = timeToMins(tok.assigned_time);
      const tDur = Number(tok.duration_min || 30) || 30;
      const tEnd = tok.estimated_end_time ? timeToMins(tok.estimated_end_time) : tStart !== null ? tStart + tDur : null;
      if (tStart === null || tEnd === null) continue;

      const overlapsBreak = tStart < brkEnd && tEnd > brkStart;
      const overlapsPrevShift = shifted.length > 0 && tStart < cursor;

      if (overlapsBreak || overlapsPrevShift) {
        const newStart = Math.max(cursor, brkEnd);
        const newEnd = newStart + tDur;
        if (newEnd > hours.closeMin) {
          overflow.push({ token_code: tok.token_code, old_time: tok.assigned_time });
        } else {
          await env.DB.prepare(
            `UPDATE tokens SET assigned_time = ?1, estimated_end_time = ?2, updated_at = datetime('now') WHERE id = ?3`
          ).bind(minsToTime(newStart), minsToTime(newEnd), tok.id).run();
          shifted.push({
            token_code: tok.token_code,
            from: tok.assigned_time,
            to: minsToTime(newStart),
          });
          cursor = newEnd;
        }
      }
    }

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      extra_breaks: nextExtra,
      shifted,
      overflow,
      message:
        shifted.length > 0
          ? `Break applied! ${shifted.length} booking(s) auto-shifted forward.`
          : 'Break applied! No bookings overlapped.',
    });
  }

  if (b.action === 'delete_extra_break' && b.id) {
    const list = await getSettingJson(env, 'doctor_extra_breaks_json', []);
    const next = (Array.isArray(list) ? list : []).filter((x) => x.id !== b.id);
    await setSetting(env, 'doctor_extra_breaks_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, extra_breaks: next });
  }

  // 4. Token Validity Days (Late-Comer Policy)
  if (b.action === 'save_policy') {
    const days = Math.max(1, Math.min(30, Math.round(Number(b.token_validity_days) || 3)));
    await setSetting(env, 'token_validity_days', String(days));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, token_validity_days: days });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
