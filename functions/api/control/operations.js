import {
  jsonResponse,
  requireAdmin,
  getPktDateString,
  BRANCH_HOURS,
  timeToMins,
  isValidDateStr,
  normalizeBranch,
  getSettingJson,
  setSetting,
  autoRescheduleConflicts,
  bumpQueueVersion,
  format12h,
} from '../../_lib/security.js';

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
    const rawBranch = String(b.branch || '').trim();
    const branch = ['DHA Phase 5', 'Model Town'].includes(rawBranch) ? rawBranch : 'All Branches';

    if (!reason || !isValidDateStr(startDate) || !isValidDateStr(endDate)) {
      return jsonResponse({ error: 'Valid reason, start date, and end date (YYYY-MM-DD) are required.' }, 400);
    }
    if (timeToMins(startTime) === null || timeToMins(endTime) === null) {
      return jsonResponse({ error: 'Invalid start or end time format (use HH:MM).' }, 400);
    }
    const startIso = `${startDate}T${startTime}`;
    const endIso = `${endDate}T${endTime}`;
    if (endIso <= startIso) {
      return jsonResponse({ error: 'End date/time must be after start date/time.' }, 400);
    }

    const list = await getSettingJson(env, 'clinic_closures_json', []);
    const arr = Array.isArray(list) ? list : [];
    const dup = arr.find(
      (c) =>
        c.active &&
        c.branch === branch &&
        c.start_date === startDate &&
        c.end_date === endDate &&
        c.start_time === startTime &&
        c.end_time === endTime
    );
    if (dup) {
      return jsonResponse({ error: 'An identical active closure notice already exists.' }, 409);
    }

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
    const next = [item, ...arr].slice(0, 40);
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

  // 2. Fixed Daily Doctor Break — validates clinic hours AND AUTO-RESCHEDULES today's overlapping bookings!
  if (b.action === 'save_daily_break') {
    const branch = normalizeBranch(b.branch);
    const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
    const doctorId = String(b.doctor_id || 'all');
    const start = String(b.start || '').trim();
    const end = String(b.end || '').trim();
    const label = String(b.label || 'Daily Break').trim().slice(0, 60);
    const sMin = timeToMins(start);
    const eMin = timeToMins(end);
    if (sMin === null || eMin === null || eMin <= sMin) {
      return jsonResponse({ error: 'End time must be after start time.' }, 400);
    }
    if (sMin < hours.openMin || eMin > hours.closeMin) {
      return jsonResponse(
        { error: `Break must be within ${branch} clinic hours (${hours.label}).` },
        400
      );
    }

    const list = await getSettingJson(env, 'doctor_daily_breaks_json', []);
    const filtered = (Array.isArray(list) ? list : []).filter(
      (x) => !(x.branch === branch && String(x.doctor_id) === doctorId)
    );
    const entry = {
      id: `db_${branch}_${doctorId}`,
      branch,
      doctor_id: doctorId,
      start,
      end,
      label,
      enabled: true,
    };
    const next = [entry, ...filtered];
    await setSetting(env, 'doctor_daily_breaks_json', JSON.stringify(next));

    // IMMEDIATELY auto-shift any conflicting accepted waiting tokens for today!
    const today = getPktDateString();
    const { shifted, overflow } = await autoRescheduleConflicts(env, {
      date: today,
      branch,
      doctorId,
    });

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      daily_breaks: next,
      shifted,
      overflow,
      message:
        shifted.length > 0
          ? `Daily break saved! ${shifted.length} conflicting booking(s) automatically shifted after ${format12h(end)}.`
          : overflow.length > 0
          ? `Daily break saved, but ${overflow.length} booking(s) could not fit before closing time.`
          : 'Daily break saved! All bookings are conflict-free.',
    });
  }

  if (b.action === 'delete_daily_break' && b.id) {
    const list = await getSettingJson(env, 'doctor_daily_breaks_json', []);
    const next = (Array.isArray(list) ? list : []).filter((x) => x.id !== b.id);
    await setSetting(env, 'doctor_daily_breaks_json', JSON.stringify(next));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, daily_breaks: next });
  }

  // 3. Extra/Custom Break Override + CONFLICT-FREE AUTO-RESCHEDULE!
  if (b.action === 'apply_extra_break') {
    const date = isValidDateStr(b.date) ? b.date : getPktDateString();
    const branch = normalizeBranch(b.branch);
    const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
    const doctorId = String(b.doctor_id || 'all');
    const start = String(b.start || '').trim();
    const end = String(b.end || '').trim();
    const label = String(b.label || 'Extra Break').trim().slice(0, 60);

    const brkStart = timeToMins(start);
    const brkEnd = timeToMins(end);
    if (brkStart === null || brkEnd === null || brkEnd <= brkStart) {
      return jsonResponse({ error: 'Break end time must be after start time.' }, 400);
    }
    if (brkStart < hours.openMin || brkEnd > hours.closeMin) {
      return jsonResponse(
        { error: `Extra break must be within ${branch} clinic hours (${hours.label}).` },
        400
      );
    }

    const extraList = await getSettingJson(env, 'doctor_extra_breaks_json', []);
    const newBreak = { id: `eb_${Date.now()}`, date, branch, doctor_id: doctorId, start, end, label };
    const nextExtra = [newBreak, ...(Array.isArray(extraList) ? extraList : [])].slice(0, 80);
    await setSetting(env, 'doctor_extra_breaks_json', JSON.stringify(nextExtra));

    // Shared conflict-free scheduler respects ALL daily breaks, extra breaks, closures & existing bookings
    const { shifted, overflow } = await autoRescheduleConflicts(env, {
      date,
      branch,
      doctorId,
    });

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      extra_breaks: nextExtra,
      shifted,
      overflow,
      message:
        shifted.length > 0
          ? `Break applied! ${shifted.length} booking(s) auto-shifted to conflict-free slots.`
          : overflow.length > 0
          ? `Break applied, but ${overflow.length} booking(s) overflowed past closing time.`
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
    const raw = Number(b.token_validity_days);
    if (Number.isNaN(raw) || raw < 1 || raw > 30) {
      return jsonResponse({ error: 'Token validity must be between 1 and 30 days.' }, 400);
    }
    const days = Math.round(raw);
    await setSetting(env, 'token_validity_days', String(days));
    await bumpQueueVersion(env);
    return jsonResponse({ ok: true, token_validity_days: days });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
