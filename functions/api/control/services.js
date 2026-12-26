import { jsonResponse, requireAdmin, requireOwner, isSafeImageUrl } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const { results } = await env.DB.prepare(`SELECT * FROM services ORDER BY sort_order, id`).all();
  return jsonResponse({ services: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireOwner(request, env))) return jsonResponse({ error: 'Owner access required.' }, 403);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  if (b.action === 'toggle' && b.id) {
    await env.DB.prepare(`UPDATE services SET active = CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  if (b.action === 'update_image' && b.id && b.image_url) {
    const imgUrl = String(b.image_url).trim();
    if (!isSafeImageUrl(imgUrl)) {
      return jsonResponse({ error: 'Image URL must be a valid https:// or local /images/ path.' }, 400);
    }
    await env.DB.prepare(`UPDATE services SET image_url = ?1 WHERE id = ?2`).bind(imgUrl, Number(b.id)).run();
    return jsonResponse({ ok: true, image_url: imgUrl });
  }
  if (b.action === 'delete' && b.id) {
    await env.DB.prepare(`DELETE FROM services WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }

  const name = String(b.name || '').trim();
  if (!name) return jsonResponse({ error: 'Service name is required.' }, 400);
  const durationMin = Number(b.duration_min || 30);
  const pricePkr = Number(b.price_pkr || 0);
  if (Number.isNaN(durationMin) || durationMin < 15 || durationMin > 240) {
    return jsonResponse({ error: 'Duration must be between 15 and 240 minutes.' }, 400);
  }
  if (Number.isNaN(pricePkr) || pricePkr < 0) {
    return jsonResponse({ error: 'Service price cannot be negative.' }, 400);
  }
  const imgUrl = b.image_url ? String(b.image_url).trim() : '/images/step-care.jpg';
  if (!isSafeImageUrl(imgUrl)) {
    return jsonResponse({ error: 'Service image URL must be a valid https:// or /images/ path.' }, 400);
  }
  await env.DB.prepare(
    `INSERT INTO services (name, category, watermark_text, description, duration_min, price_pkr, image_url, active)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)`
  ).bind(
    name,
    String(b.category || 'Dental Care').trim(),
    name.toUpperCase().slice(0, 12),
    String(b.description || '').trim(),
    Math.round(durationMin),
    Math.round(pricePkr),
    imgUrl
  ).run();
  return jsonResponse({ ok: true }, 201);
}
