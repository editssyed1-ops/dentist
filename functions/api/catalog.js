import { jsonResponse, getPktDateString, formatTokenCode } from '../_lib/security.js';

export async function onRequestGet({ env }) {
  const [doctorsRes, servicesRes, settingsRes] = await Promise.all([
    env.DB.prepare(`SELECT id, name, role_title, qualifications, bio, branch, image_url FROM doctors WHERE active = 1 ORDER BY sort_order, id`).all(),
    env.DB.prepare(`SELECT id, name, category, watermark_text, accent_bg, description, duration_min, price_pkr, image_url FROM services WHERE active = 1 ORDER BY sort_order, id`).all(),
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
  ]);

  const settings = {};
  (settingsRes.results || []).forEach((r) => { settings[r.key] = r.value; });
  delete settings.webhook_url; // Never expose private webhook URL publicly

  const today = getPktDateString();
  const maxRow = await env.DB.prepare(`SELECT COALESCE(MAX(seq_number), 0) AS max_seq FROM tokens WHERE token_date = ?1`).bind(today).first();
  const nextToken = formatTokenCode(today, Number(maxRow?.max_seq || 0) + 1);

  return jsonResponse({
    today,
    next_token: nextToken,
    doctors: doctorsRes.results || [],
    services: servicesRes.results || [],
    settings,
  });
}
