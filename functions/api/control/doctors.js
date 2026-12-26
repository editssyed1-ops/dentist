import { jsonResponse, requireAdmin, requireOwner, isSafeImageUrl } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const { results } = await env.DB.prepare(`SELECT * FROM doctors ORDER BY sort_order, id`).all();
  return jsonResponse({ doctors: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireOwner(request, env))) return jsonResponse({ error: 'Owner access required.' }, 403);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  if (b.action === 'toggle' && b.id) {
    await env.DB.prepare(`UPDATE doctors SET active = CASE WHEN active=1 THEN 0 ELSE 1 END WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }
  if (b.action === 'update_image' && b.id && b.image_url) {
    const imgUrl = String(b.image_url).trim();
    if (!isSafeImageUrl(imgUrl)) {
      return jsonResponse({ error: 'Image URL must be a valid https:// or local /images/ path.' }, 400);
    }
    await env.DB.prepare(`UPDATE doctors SET image_url = ?1 WHERE id = ?2`).bind(imgUrl, Number(b.id)).run();
    return jsonResponse({ ok: true, image_url: imgUrl });
  }
  if (b.action === 'delete' && b.id) {
    await env.DB.prepare(`DELETE FROM doctors WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }

  const name = String(b.name || '').trim();
  if (!name) return jsonResponse({ error: 'Doctor name is required.' }, 400);
  const imgUrl = b.image_url ? String(b.image_url).trim() : '/images/dr-saad.jpg';
  if (!isSafeImageUrl(imgUrl)) {
    return jsonResponse({ error: 'Doctor image URL must be a valid https:// or /images/ path.' }, 400);
  }
  const branch = ['DHA Phase 5', 'Model Town', 'Both'].includes(String(b.branch || '')) ? String(b.branch) : 'Both';
  await env.DB.prepare(
    `INSERT INTO doctors (name, role_title, qualifications, bio, branch, image_url, active)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)`
  ).bind(name, String(b.role_title || 'Dentist').trim(), String(b.qualifications || '').trim(), String(b.bio || '').trim(), branch, imgUrl).run();
  return jsonResponse({ ok: true }, 201);
}
