import { jsonResponse, requireAdmin, getPktDateString, BRANCH_HOURS, timeToMins, minsToTime } from '../../_lib/security.js';

async function getSettingJson(env, key, fallback) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?1`).bind(key).first();
    if (!row || !row.value) return fallback;
    return JSON.parse(row.value);
  } catch {
    return fallback;
  }
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = new URL(request.url);
  const date = url.searchParams.get('date') || getPktDateString();
  const branch = url.searchParams.get('branch') === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
  const doctorId = url.searchParams.get('doctor_id');
  const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];

  let stmt;
  if (doctorId && Number(doctorId) > 0) {
    stmt = env.DB.prepare(
      `SELECT id, token_code, patient_name, assigned_time, estimated_end_time, duration_min, status, source
       FROM tokens
       WHERE token_date = ?1 AND branch = ?2 AND doctor_id = ?3
         AND status IN ('waiting', 'in_chair')
         AND assigned_time IS NOT NULL AND assigned_time != ''
       ORDER BY assigned_time ASC`
    ).bind(date, branch, Number(doctorId));
  } else {
    stmt = env.DB.prepare(
      `SELECT id, token_code, patient_name, assigned_time, estimated_end_time, duration_min, status, source
       FROM tokens
       WHERE token_date = ?1 AND branch = ?2
         AND status IN ('waiting', 'in_chair')
         AND assigned_time IS NOT NULL AND assigned_time != ''
       ORDER BY assigned_time ASC`
    ).bind(date, branch);
  }

  let booked = [];
  try {
    const res = await stmt.all();
    booked = res.results || [];
  } catch {
    booked = [];
  }

  const [dailyBreaks, extraBreaks] = await Promise.all([
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
  ]);

  const intervals = booked
    .map((b) => {
      const start = timeToMins(b.assigned_time);
      const dur = Number(b.duration_min || 30) || 30;
      const end = b.estimated_end_time ? timeToMins(b.estimated_end_time) : start !== null ? start + dur : null;
      if (start === null || end === null) return null;
      return { start, end, token_code: b.token_code, patient_name: b.patient_name, kind: 'booking' };
    })
    .filter(Boolean);

  // Merge fixed daily breaks & date-specific extra breaks
  for (const br of Array.isArray(dailyBreaks) ? dailyBreaks : []) {
    if (br.enabled && br.branch === branch && (br.doctor_id === 'all' || String(br.doctor_id) === String(doctorId || ''))) {
      const s = timeToMins(br.start);
      const e = timeToMins(br.end);
      if (s !== null && e !== null) {
        intervals.push({ start: s, end: e, token_code: br.label || 'Daily Break', patient_name: 'Break', kind: 'break' });
      }
    }
  }
  for (const br of Array.isArray(extraBreaks) ? extraBreaks : []) {
    if (br.date === date && br.branch === branch && (br.doctor_id === 'all' || String(br.doctor_id) === String(doctorId || ''))) {
      const s = timeToMins(br.start);
      const e = timeToMins(br.end);
      if (s !== null && e !== null) {
        intervals.push({ start: s, end: e, token_code: br.label || 'Extra Break', patient_name: 'Break', kind: 'break' });
      }
    }
  }

  intervals.sort((a, b) => a.start - b.start);

  const freeWindows = [];
  let cursor = hours.openMin;
  for (const iv of intervals) {
    if (iv.start > cursor) {
      freeWindows.push({
        start: minsToTime(cursor),
        end: minsToTime(Math.min(iv.start, hours.closeMin)),
        minutes: Math.min(iv.start, hours.closeMin) - cursor,
      });
    }
    if (iv.end > cursor) cursor = iv.end;
  }
  if (cursor < hours.closeMin) {
    freeWindows.push({
      start: minsToTime(cursor),
      end: minsToTime(hours.closeMin),
      minutes: hours.closeMin - cursor,
    });
  }

  return jsonResponse({
    date,
    branch,
    hours: {
      open: minsToTime(hours.openMin),
      close: minsToTime(hours.closeMin),
      label: hours.label,
    },
    booked: intervals.map((iv) => ({
      token_code: iv.token_code,
      patient_name: iv.patient_name,
      start: minsToTime(iv.start),
      end: minsToTime(iv.end),
      kind: iv.kind,
    })),
    free_windows: freeWindows,
    is_full: freeWindows.length === 0,
  });
}
