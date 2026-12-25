import {
  jsonResponse,
  requireAdmin,
  getPktDateString,
  issueNextToken,
  fireWebhook,
  bumpQueueVersion,
  timeToMins,
  minsToTime,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = new URL(request.url);
  const date = url.searchParams.get('date') || getPktDateString();
  const branch = url.searchParams.get('branch') || 'All';
  const showAll = url.searchParams.get('all') === '1';

  let tokensStmt;
  if (showAll) {
    tokensStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `SELECT * FROM tokens WHERE branch = ?1 ORDER BY token_date DESC, seq_number ASC LIMIT 300`
          ).bind(branch)
        : env.DB.prepare(`SELECT * FROM tokens ORDER BY token_date DESC, seq_number ASC LIMIT 300`);
  } else {
    tokensStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `SELECT * FROM tokens WHERE token_date = ?1 AND branch = ?2 ORDER BY seq_number ASC`
          ).bind(date, branch)
        : env.DB.prepare(`SELECT * FROM tokens WHERE token_date = ?1 ORDER BY seq_number ASC`).bind(date);
  }

  const [{ results }, summary, versionRow] = await Promise.all([
    tokensStmt.all(),
    env.DB.prepare(
      `SELECT token_date, branch, COUNT(*) AS total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN source='online' THEN 1 ELSE 0 END) AS online_count,
         SUM(CASE WHEN source='walk_in' THEN 1 ELSE 0 END) AS walk_in_count
       FROM tokens GROUP BY token_date, branch ORDER BY token_date DESC LIMIT 40`
    ).all(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  return jsonResponse({
    today: getPktDateString(),
    date,
    branch,
    queue_version: versionRow?.value || '0',
    tokens: results || [],
    date_summary: summary.results || [],
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  let b;
  try {
    b = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  // 1. Add live Walk-In Token (separate section in Admin Panel)
  if (b.action === 'walk_in') {
    const name = String(b.name || '').trim();
    if (!name || !b.phone) return jsonResponse({ error: 'Name and phone are required.' }, 400);
    const created = await issueNextToken(env, context, {
      name,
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

  // 2. ACCEPT token & assign exact arrival time + duration (with overlap protection!)
  if (b.action === 'accept' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);

    const assignedTime = String(b.assigned_time || '').trim();
    const durationMin = Math.max(15, Math.min(240, Number(b.duration_min) || 30));
    const startMin = timeToMins(assignedTime);
    if (startMin === null) {
      return jsonResponse({ error: 'Please select a valid arrival time (HH:MM).' }, 400);
    }
    const endMin = startMin + durationMin;
    const estimatedEndTime = minsToTime(endMin);

    // Check overlap against already accepted tokens on the same date, branch, and doctor
    try {
      const existingRes = await env.DB.prepare(
        `SELECT id, token_code, patient_name, assigned_time, estimated_end_time, duration_min
         FROM tokens
         WHERE token_date = ?1 AND branch = ?2 AND id != ?3
           AND status IN ('waiting', 'in_chair')
           AND assigned_time IS NOT NULL AND assigned_time != ''
           AND (doctor_id = ?4 OR ?4 IS NULL)`
      ).bind(tok.token_date, tok.branch, tok.id, tok.doctor_id || null).all();

      for (const other of existingRes.results || []) {
        const oStart = timeToMins(other.assigned_time);
        const oDur = Number(other.duration_min || 30) || 30;
        const oEnd = other.estimated_end_time ? timeToMins(other.estimated_end_time) : oStart !== null ? oStart + oDur : null;
        if (oStart !== null && oEnd !== null && startMin < oEnd && endMin > oStart) {
          return jsonResponse(
            {
              error: `Time conflict with ${other.token_code} (${other.patient_name}: ${minsToTime(oStart)} - ${minsToTime(oEnd)}). Pick a free window instead.`,
            },
            409
          );
        }
      }

      await env.DB.prepare(
        `UPDATE tokens
         SET assigned_time = ?1, duration_min = ?2, estimated_end_time = ?3,
             accepted_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?4`
      ).bind(assignedTime, durationMin, estimatedEndTime, tok.id).run();
    } catch {
      return jsonResponse(
        {
          error:
            'Please run the 4-line ALTER TABLE migration SQL in Cloudflare D1 Console first to enable time slot assignment.',
        },
        500
      );
    }

    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(
        fireWebhook(env, 'token.accepted', tok.token_code, {
          branch: tok.branch,
          assigned_time: assignedTime,
          estimated_end_time: estimatedEndTime,
          duration_min: durationMin,
        })
      );
    }
    return jsonResponse({
      ok: true,
      token_code: tok.token_code,
      assigned_time: assignedTime,
      estimated_end_time: estimatedEndTime,
      duration_min: durationMin,
    });
  }

  // 3. Update status (tracks no_show_count accurately)
  if (b.action === 'status' && b.id && b.status) {
    const allowed = ['waiting', 'in_chair', 'completed', 'no_show', 'cancelled'];
    if (!allowed.includes(b.status)) return jsonResponse({ error: 'Invalid status' }, 400);
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);

    if (b.status === 'in_chair') {
      await env.DB.prepare(
        `UPDATE tokens SET status='completed', updated_at=datetime('now')
         WHERE token_date=?1 AND branch=?2 AND status='in_chair' AND id!=?3`
      ).bind(tok.token_date, tok.branch, tok.id).run();
    }
    if (b.status === 'no_show' && tok.status !== 'no_show') {
      await env.DB.prepare(
        `UPDATE patients SET no_show_count = no_show_count + 1, updated_at=datetime('now') WHERE id = ?1`
      ).bind(tok.patient_id).run();
    }
    await env.DB.prepare(`UPDATE tokens SET status=?1, updated_at=datetime('now') WHERE id=?2`).bind(b.status, tok.id).run();
    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(fireWebhook(env, 'token.status_changed', tok.token_code, { branch: tok.branch, status: b.status }));
    }
    return jsonResponse({ ok: true });
  }

  // 4. Call next waiting token (strictly per branch when selected!)
  if (b.action === 'call_next') {
    const d = b.date || getPktDateString();
    const hasBranch = b.branch && b.branch !== 'All';
    const next = hasBranch
      ? await env.DB.prepare(
          `SELECT * FROM tokens WHERE token_date=?1 AND branch=?2 AND status='waiting' ORDER BY seq_number ASC LIMIT 1`
        ).bind(d, b.branch).first()
      : await env.DB.prepare(
          `SELECT * FROM tokens WHERE token_date=?1 AND status='waiting' ORDER BY seq_number ASC LIMIT 1`
        ).bind(d).first();
    if (!next) return jsonResponse({ ok: false, message: 'No waiting tokens.' });

    await env.DB.prepare(
      `UPDATE tokens SET status='completed', updated_at=datetime('now') WHERE token_date=?1 AND branch=?2 AND status='in_chair'`
    ).bind(d, next.branch).run();
    await env.DB.prepare(`UPDATE tokens SET status='in_chair', updated_at=datetime('now') WHERE id=?1`).bind(next.id).run();
    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(fireWebhook(env, 'token.called', next.token_code, { branch: next.branch, status: 'in_chair' }));
    }
    return jsonResponse({ ok: true, token_code: next.token_code });
  }

  // 5. Delete token (keeps patients.visit_count accurate)
  if (b.action === 'delete' && b.id) {
    const tok = await env.DB.prepare(`SELECT id, patient_id, token_code, branch FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (tok) {
      await env.DB.prepare(`DELETE FROM tokens WHERE id = ?1`).bind(tok.id).run();
      await env.DB.prepare(
        `UPDATE patients SET visit_count = CASE WHEN visit_count > 0 THEN visit_count - 1 ELSE 0 END, updated_at=datetime('now') WHERE id = ?1`
      ).bind(tok.patient_id).run();
      await bumpQueueVersion(env);
      if (context.waitUntil) {
        context.waitUntil(fireWebhook(env, 'token.deleted', tok.token_code, { branch: tok.branch }));
      }
    }
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
