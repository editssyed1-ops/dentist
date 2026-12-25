import { jsonResponse, requireAdmin } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const { results } = await env.DB.prepare(`SELECT * FROM services ORDER BY sort_order, id`).all();
  return jsonResponse({ services: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const b = await request.json();
  if (b.action === 'toggle' && b.id) {
    await env.DB.prepare(`UPDATE services SET active = CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  if (b.action === 'update_image' && b.id && b.image_url) {
    const imgUrl = String(b.image_url).trim();
    if (!imgUrl) return jsonResponse({ error: 'Image URL is required.' }, 400);
    await env.DB.prepare(`UPDATE services SET image_url = ?1 WHERE id = ?2`).bind(imgUrl, Number(b.id)).run();
    return jsonResponse({ ok: true, image_url: imgUrl });
  }
  if (b.action === 'delete' && b.id) {
    await env.DB.prepare(`DELETE FROM services WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  const name = String(b.name || '').trim();
  await env.DB.prepare(
    `INSERT INTO services (name, category, watermark_text, description, duration_min, price_pkr, image_url, active)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)`
  ).bind(name, b.category || 'Dental Care', name.toUpperCase().slice(0, 12), b.description || '', Number(b.duration_min) || 30, Number(b.price_pkr) || 0, b.image_url || '/images/step-care.jpg').run();
  return jsonResponse({ ok: true }, 201);
}
