import {
  jsonResponse,
  getPktDateString,
  getPktCurrentMins,
  formatTokenCode,
  timeToMins,
  sanitizePublicSettings,
  computeRealAvgWait,
} from '../_lib/security.js';

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  }
  const today = getPktDateString();
  const nowMins = getPktCurrentMins();

  const [doctorsRes, servicesRes, settingsRes, queueStatsRes, inChairRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, name, role_title, qualifications, bio, branch, image_url
       FROM doctors WHERE active = 1 ORDER BY sort_order, id`
    ).all(),
    env.DB.prepare(
      `SELECT id, name, category, watermark_text, accent_bg, description, duration_min, price_pkr, image_url
       FROM services WHERE active = 1 ORDER BY sort_order, id`
    ).all(),
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
    env.DB.prepare(
      `SELECT
         COALESCE(MAX(seq_number), 0) AS max_seq,
         SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END) AS waiting_count,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_today
       FROM tokens WHERE token_date = ?1`
    ).bind(today).first(),
    env.DB.prepare(
      `SELECT token_code FROM tokens WHERE token_date = ?1 AND status = 'in_chair' ORDER BY seq_number ASC LIMIT 1`
    ).bind(today).first(),
  ]);

  // STRICT ALLOWLIST: never expose staff, session, auth, password, secret, otp, key, hash, webhook, audit, or raw settings!
  const rawRows = settingsRes.results || [];
  const rawMap = {};
  for (const r of rawRows) rawMap[r.key] = r.value;
  const settings = sanitizePublicSettings(rawRows);

  // Public closures only (active, non-expired)
  let closures = [];
  try {
    const parsed = JSON.parse(rawMap.clinic_closures_json || '[]');
    if (Array.isArray(parsed)) {
      closures = parsed
        .filter((c) => {
          if (!c || !c.active) return false;
          if (c.end_date > today) return true;
          if (c.end_date === today) {
            const endM = c.end_time ? timeToMins(c.end_time) : 23 * 60 + 59;
            return endM === null || endM > nowMins;
          }
          return false;
        })
        .map((c) => ({
          id: c.id,
          branch: c.branch,
          start_date: c.start_date,
          end_date: c.end_date,
          full_day: Boolean(c.full_day),
          start_time: c.start_time || '',
          end_time: c.end_time || '',
          reason: c.reason || 'Clinic Closed',
        }));
    }
  } catch {
    closures = [];
  }

  const maxSeq = Number(queueStatsRes?.max_seq || 0);
  const nextToken = formatTokenCode(today, maxSeq + 1);
  const fallbackAvg = Math.max(5, Math.min(120, Number(settings.avg_consult_mins || 15) || 15));
  const avgWaitMin = await computeRealAvgWait(env, today, null, fallbackAvg);
  const validityDays = Math.max(1, Math.min(30, Number(settings.token_validity_days || 3) || 3));

  return jsonResponse(
    {
      today,
      next_token: nextToken,
      closures,
      token_validity_days: validityDays,
      queue: {
        now_serving: inChairRes?.token_code || null,
        waiting_count: Number(queueStatsRes?.waiting_count || 0),
        completed_today: Number(queueStatsRes?.completed_today || 0),
        avg_wait_min: avgWaitMin,
      },
      doctors: doctorsRes.results || [],
      services: servicesRes.results || [],
      settings,
    },
    200,
    { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
  );
}
