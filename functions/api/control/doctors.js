import { jsonResponse, requireAdmin } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const { results } = await env.DB.prepare(`SELECT * FROM doctors ORDER BY sort_order, id`).all();
  return jsonResponse({ doctors: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const b = await request.json();
  if (b.action === 'toggle' && b.id) {
    await env.DB.prepare(`UPDATE doctors SET active = CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  if (b.action === 'update_image' && b.id && b.image_url) {
    const imgUrl = String(b.image_url).trim();
    if (!imgUrl) return jsonResponse({ error: 'Image URL is required.' }, 400);
    await env.DB.prepare(`UPDATE doctors SET image_url = ?1 WHERE id = ?2`).bind(imgUrl, Number(b.id)).run();
    return jsonResponse({ ok: true, image_url: imgUrl });
  }
  if (b.action === 'delete' && b.id) {
    await env.DB.prepare(`DELETE FROM doctors WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  await env.DB.prepare(
    `INSERT INTO doctors (name, role_title, qualifications, bio, branch, image_url, active)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)`
  ).bind(b.name, b.role_title || 'Dentist', b.qualifications || '', b.bio || '', b.branch || 'Both', b.image_url || '/images/dr-saad.jpg').run();
  return jsonResponse({ ok: true }, 201);
}
