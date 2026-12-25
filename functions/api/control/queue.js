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
  const today = getPktDateString();
  const date = url.searchParams.get('date') || today;
  const branch = url.searchParams.get('branch') || 'All';
  const showAll = url.searchParams.get('all') === '1';

  const baseSelect = `
    SELECT t.*, COALESCE(s.price_pkr, 0) AS service_price_pkr
    FROM tokens t
    LEFT JOIN services s ON s.id = t.service_id
  `;

  let tokensStmt;
  if (showAll) {
    tokensStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `${baseSelect} WHERE t.branch = ?1 ORDER BY t.token_date DESC, t.seq_number ASC LIMIT 500`
          ).bind(branch)
        : env.DB.prepare(
            `${baseSelect} ORDER BY t.token_date DESC, t.seq_number ASC LIMIT 500`
          );
  } else {
    tokensStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `${baseSelect} WHERE t.token_date = ?1 AND t.branch = ?2 ORDER BY t.seq_number ASC`
          ).bind(date, branch)
        : env.DB.prepare(
            `${baseSelect} WHERE t.token_date = ?1 ORDER BY t.seq_number ASC`
          ).bind(date);
  }

  let summaryResults = [];
  const [{ results }, versionRow] = await Promise.all([
    tokensStmt.all(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  try {
    const sRes = await env.DB.prepare(
      `SELECT token_date, branch, COUNT(*) AS total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN source='online' THEN 1 ELSE 0 END) AS online_count,
         SUM(CASE WHEN source='walk_in' THEN 1 ELSE 0 END) AS walk_in_count,
         SUM(COALESCE(paid_amount_pkr, 0)) AS collected_pkr,
         SUM(CASE WHEN COALESCE(fee_pkr, 0) > COALESCE(paid_amount_pkr, 0) THEN COALESCE(fee_pkr, 0) - COALESCE(paid_amount_pkr, 0) ELSE 0 END) AS pending_pkr
       FROM tokens GROUP BY token_date, branch ORDER BY token_date DESC LIMIT 60`
    ).all();
    summaryResults = sRes.results || [];
  } catch {
    const sRes = await env.DB.prepare(
      `SELECT token_date, branch, COUNT(*) AS total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN source='online' THEN 1 ELSE 0 END) AS online_count,
         SUM(CASE WHEN source='walk_in' THEN 1 ELSE 0 END) AS walk_in_count
       FROM tokens GROUP BY token_date, branch ORDER BY token_date DESC LIMIT 60`
    ).all();
    summaryResults = sRes.results || [];
  }

  return jsonResponse({
    today,
    date,
    branch,
    queue_version: versionRow?.value || '0',
    tokens: results || [],
    date_summary: summaryResults,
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
            'Please run the ALTER TABLE migration SQL in Cloudflare D1 Console first to enable time slot assignment.',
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

  // 3. Record / update manual billing & payment for any token (per doctor / service)
  if (b.action === 'update_billing' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);

    const feePkr = Math.max(0, Math.round(Number(b.fee_pkr) || 0));
    const paidPkr = Math.max(0, Math.round(Number(b.paid_amount_pkr) || 0));
    const allowedMethods = ['Cash', 'Card', 'Online Transfer', 'JazzCash / EasyPaisa'];
    const method = allowedMethods.includes(String(b.payment_method || ''))
      ? String(b.payment_method)
      : 'Cash';

    let paymentStatus = 'unpaid';
    if (feePkr > 0 && paidPkr >= feePkr) paymentStatus = 'paid';
    else if (paidPkr > 0 && paidPkr < feePkr) paymentStatus = 'partial';
    else if (b.payment_status === 'paid' && feePkr === 0) paymentStatus = 'paid';

    try {
      await env.DB.prepare(
        `UPDATE tokens
         SET fee_pkr = ?1,
             paid_amount_pkr = ?2,
             payment_status = ?3,
             payment_method = ?4,
             paid_at = CASE WHEN ?3 IN ('paid','partial') THEN datetime('now') ELSE '' END,
             updated_at = datetime('now')
         WHERE id = ?5`
      ).bind(feePkr, paidPkr, paymentStatus, method, tok.id).run();
    } catch {
      return jsonResponse(
        {
          error:
            'Run the 5-line Billing ALTER TABLE SQL in Cloudflare D1 Console first to enable payment tracking.',
        },
        500
      );
    }

    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(
        fireWebhook(env, 'token.payment_updated', tok.token_code, {
          branch: tok.branch,
          doctor_name: tok.doctor_name,
          service_name: tok.service_name,
          fee_pkr: feePkr,
          paid_amount_pkr: paidPkr,
          payment_status: paymentStatus,
          payment_method: method,
        })
      );
    }
    return jsonResponse({
      ok: true,
      fee_pkr: feePkr,
      paid_amount_pkr: paidPkr,
      payment_status: paymentStatus,
      payment_method: method,
    });
  }

  // 4. Update status (tracks no_show_count accurately)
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

  // 5. Call next waiting token (strictly per branch when selected!)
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

  // 6. Delete token (keeps patients.visit_count accurate)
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
