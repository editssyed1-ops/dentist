import { jsonResponse, getPktDateString, getPktCurrentMins, formatTokenCode, timeToMins } from '../_lib/security.js';

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return jsonResponse({ error: 'D1 database binding (DB) is not configured.' }, 500);
  }
  const today = getPktDateString();
  const nowMins = getPktCurrentMins();

  const [doctorsRes, servicesRes, settingsRes, queueStatsRes, inChairRes] = await Promise.all([
    env.DB.prepare(
      `SELECT id, name, role_title, qualifications, bio, branch, image_url FROM doctors WHERE active = 1 ORDER BY sort_order, id`
    ).all(),
    env.DB.prepare(
      `SELECT id, name, category, watermark_text, accent_bg, description, duration_min, price_pkr, image_url FROM services WHERE active = 1 ORDER BY sort_order, id`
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

  const settings = {};
  (settingsRes.results || []).forEach((r) => {
    settings[r.key] = r.value;
  });
  delete settings.webhook_url; // Never expose private webhook URL publicly

  let closures = [];
  try {
    const parsed = JSON.parse(settings.clinic_closures_json || '[]');
    if (Array.isArray(parsed)) {
      closures = parsed.filter((c) => {
        if (!c || !c.active) return false;
        if (c.end_date > today) return true;
        if (c.end_date === today) {
          const endM = c.end_time ? timeToMins(c.end_time) : 23 * 60 + 59;
          return endM === null || endM > nowMins;
        }
        return false;
      });
    }
  } catch {
    closures = [];
  }
  delete settings.clinic_closures_json;
  delete settings.doctor_daily_breaks_json;
  delete settings.doctor_extra_breaks_json;

  const maxSeq = Number(queueStatsRes?.max_seq || 0);
  const nextToken = formatTokenCode(today, maxSeq + 1);
  const avgWaitMin = Number(settings.avg_consult_mins || 15) || 15;
  const validityDays = Math.max(1, Math.min(30, Number(settings.token_validity_days || 3) || 3));

  return jsonResponse({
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
  });
}
