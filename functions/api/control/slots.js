import {
  jsonResponse,
  getControlSession,
  resolveRequestedScope,
  getPktDateString,
  normalizeBranch,
  isValidDateStr,
  isSundayDate,
  minsToTime,
  getBlockedIntervals,
  computeFreeWindows,
  findNextFreeSlot,
  getSlotFloorForDate,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  const sess = await getControlSession(request, env, resolveRequestedScope(request));
  if (!sess) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = new URL(request.url);
  const rawDate = url.searchParams.get('date') || getPktDateString();
  const date = isValidDateStr(rawDate) ? rawDate : getPktDateString();
  const branch = sess.role === 'reception' ? sess.branch : normalizeBranch(url.searchParams.get('branch'));
  const doctorId = url.searchParams.get('doctor_id');
  const excludeTokenId = url.searchParams.get('exclude_id');
  const durationMin = Math.max(15, Number(url.searchParams.get('duration_min') || 30) || 30);

  const { hours, intervals, closureIntervals } = await getBlockedIntervals(env, {
    date,
    branch,
    doctorId: doctorId || null,
    excludeTokenId: excludeTokenId ? Number(excludeTokenId) : null,
  });

  const isSun = isSundayDate(date);
  const fullClosure = closureIntervals.find((c) => c.full_day);
  const floor = getSlotFloorForDate(date, hours);
  const isClosed = isSun || Boolean(fullClosure) || floor.closed;
  const closedReason = isSun
    ? 'Sunday (Weekly Off)'
    : fullClosure
    ? fullClosure.token_code
    : floor.reason;

  const freeWindows = isClosed
    ? []
    : computeFreeWindows(intervals, floor.floorMin, hours.closeMin).map((w) => ({
        start: w.start,
        end: w.end,
        minutes: w.minutes,
      }));

  const nextFree = isClosed
    ? null
    : findNextFreeSlot(intervals, floor.floorMin, hours.closeMin, durationMin, floor.floorMin);

  return jsonResponse({
    date,
    branch,
    is_closed: isClosed,
    is_past_date: floor.isPastDate,
    is_ended_today: floor.isEndedToday,
    closed_reason: closedReason,
    hours: {
      open: minsToTime(hours.openMin),
      close: minsToTime(hours.closeMin),
      effective_open: minsToTime(Math.min(floor.floorMin, hours.closeMin)),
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
    suggested_start: nextFree ? nextFree.assigned_time : null,
    is_full: freeWindows.length === 0,
  });
}
