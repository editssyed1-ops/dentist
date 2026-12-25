import { jsonResponse, requireAdmin, getPktDateString, issueNextToken, fireWebhook } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const url = new URL(request.url);
  const date = url.searchParams.get('date') || getPktDateString();
  const showAll = url.searchParams.get('all') === '1';

  const stmt = showAll
    ? env.DB.prepare(`SELECT * FROM tokens ORDER BY token_date DESC, seq_number ASC LIMIT 300`)
    : env.DB.prepare(`SELECT * FROM tokens WHERE token_date = ?1 ORDER BY seq_number ASC`).bind(date);
  const { results } = await stmt.all();

  const summary = await env.DB.prepare(
    `SELECT token_date, COUNT(*) AS total,
       SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN source='online' THEN 1 ELSE 0 END) AS online_count,
       SUM(CASE WHEN source='walk_in' THEN 1 ELSE 0 END) AS walk_in_count
     FROM tokens GROUP BY token_date ORDER BY token_date DESC LIMIT 30`
  ).all();

  return jsonResponse({ today: getPktDateString(), date, tokens: results || [], date_summary: summary.results || [] });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);
  const b = await request.json();

  // Add live Walk-In Token (gets live priority)
  if (b.action === 'walk_in') {
    const created = await issueNextToken(env, context, {
      name: String(b.name || '').trim(),
      phone: b.phone,
      email: b.email || null,
      isRegistered: !!b.create_account,
      doctorId: b.doctor_id || null,
      serviceId: b.service_id || null,
      branch: b.branch || 'DHA Phase 5',
      source: 'walk_in',
      dateStr: b.token_date || getPktDateString(),
      notes: b.notes || '',
    });
    return jsonResponse({ ok: true, token: created }, 201);
  }

  // Update status
  if (b.action === 'status' && b.id && b.status) {
    const allowed = ['waiting', 'in_chair', 'completed', 'no_show', 'cancelled'];
    if (!allowed.includes(b.status)) return jsonResponse({ error: 'Invalid status' }, 400);
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);
    if (b.status === 'in_chair') {
      await env.DB.prepare(`UPDATE tokens SET status='completed', updated_at=datetime('now') WHERE token_date=?1 AND status='in_chair' AND id!=?2`)
        .bind(tok.token_date, tok.id).run();
    }
    await env.DB.prepare(`UPDATE tokens SET status=?1, updated_at=datetime('now') WHERE id=?2`).bind(b.status, tok.id).run();
    if (context.waitUntil) context.waitUntil(fireWebhook(env, 'token.status_changed', tok.token_code, { status: b.status }));
    return jsonResponse({ ok: true });
  }

  // Call next waiting token
  if (b.action === 'call_next') {
    const d = b.date || getPktDateString();
    const next = await env.DB.prepare(
      `SELECT * FROM tokens WHERE token_date=?1 AND status='waiting' ORDER BY seq_number ASC LIMIT 1`
    ).bind(d).first();
    if (!next) return jsonResponse({ ok: false, message: 'No waiting tokens.' });
    await env.DB.prepare(`UPDATE tokens SET status='completed', updated_at=datetime('now') WHERE token_date=?1 AND status='in_chair'`).bind(d).run();
    await env.DB.prepare(`UPDATE tokens SET status='in_chair', updated_at=datetime('now') WHERE id=?1`).bind(next.id).run();
    if (context.waitUntil) context.waitUntil(fireWebhook(env, 'token.called', next.token_code, { status: 'in_chair' }));
    return jsonResponse({ ok: true, token_code: next.token_code });
  }

  // Delete token
  if (b.action === 'delete' && b.id) {
    await env.DB.prepare(`DELETE FROM tokens WHERE id = ?1`).bind(Number(b.id)).run();
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
