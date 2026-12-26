import {
  jsonResponse,
  requireAdmin,
  getPktDateString,
  issueNextToken,
  fireWebhook,
  bumpQueueVersion,
  timeToMins,
  minsToTime,
  format12h,
  normalizeBranch,
  isValidDateStr,
  isValidPkPhone,
  isSundayDate,
  getBlockedIntervals,
  findNextFreeSlot,
  getClosureIntervalsForDate,
  BRANCH_HOURS,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireAdmin(request, env))) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = new URL(request.url);
  const today = getPktDateString();
  const rawDate = url.searchParams.get('date') || today;
  const date = isValidDateStr(rawDate) ? rawDate : today;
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
          ).bind(normalizeBranch(branch))
        : env.DB.prepare(
            `${baseSelect} ORDER BY t.token_date DESC, t.seq_number ASC LIMIT 500`
          );
  } else {
    tokensStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `${baseSelect} WHERE t.token_date = ?1 AND t.branch = ?2 ORDER BY t.seq_number ASC`
          ).bind(date, normalizeBranch(branch))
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

  // 1. Add live Walk-In Token
  if (b.action === 'walk_in') {
    const name = String(b.name || '').trim();
    if (!name || !isValidPkPhone(b.phone)) {
      return jsonResponse({ error: 'Valid patient name and Pakistani phone number are required.' }, 400);
    }
    const branch = normalizeBranch(b.branch);
    const tokenDate = isValidDateStr(b.token_date) ? b.token_date : getPktDateString();
    if (isSundayDate(tokenDate) && !b.force_closed) {
      return jsonResponse({ error: `${tokenDate} is Sunday (clinic closed).` }, 409);
    }
    const closures = await getClosureIntervalsForDate(env, tokenDate, branch);
    const fullClosed = closures.find((c) => c.full_day);
    if (fullClosed && !b.force_closed) {
      return jsonResponse(
        { error: `${branch} clinic is closed on ${tokenDate} (${fullClosed.token_code}).` },
        409
      );
    }
    const created = await issueNextToken(env, context, {
      name,
      phone: b.phone,
      email: b.email || null,
      isRegistered: !!b.create_account,
      doctorId: b.doctor_id || null,
      serviceId: b.service_id || null,
      branch,
      source: 'walk_in',
      dateStr: tokenDate,
      notes: b.notes || '',
    });
    return jsonResponse({ ok: true, token: created }, 201);
  }

  // 2. ACCEPT token & assign exact arrival time + duration
  //    Validates: clinic hours, Sunday, closures, FIXED DAILY BREAKS, EXTRA BREAKS, AND existing bookings!
  //    Supports auto_shift: true to automatically bump to the exact next free slot after a break/conflict.
  if (b.action === 'accept' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);
    if (tok.status === 'completed' || tok.status === 'cancelled') {
      return jsonResponse({ error: `Cannot schedule a ${tok.status} token.` }, 400);
    }

    let assignedTime = String(b.assigned_time || '').trim();
    const durationMin = Math.max(15, Math.min(240, Math.round(Number(b.duration_min) || 30)));
    const startMin = timeToMins(assignedTime);
    if (startMin === null) {
      return jsonResponse({ error: 'Please select a valid arrival time (HH:MM).' }, 400);
    }

    const branch = normalizeBranch(tok.branch);
    const { hours, intervals, closureIntervals } = await getBlockedIntervals(env, {
      date: tok.token_date,
      branch,
      doctorId: tok.doctor_id,
      excludeTokenId: tok.id,
    });

    // Full-day closure / Sunday check
    if (isSundayDate(tok.token_date)) {
      return jsonResponse({ error: `${tok.token_date} is Sunday — ${branch} clinic is closed.` }, 409);
    }
    const fullClosure = closureIntervals.find((c) => c.full_day);
    if (fullClosure) {
      return jsonResponse(
        { error: `${branch} clinic is closed on ${tok.token_date} for "${fullClosure.token_code}".` },
        409
      );
    }

    let finalStart = startMin;
    let finalEnd = finalStart + durationMin;
    let autoShifted = false;
    let shiftReason = '';

    // Helper: detect exact conflict reason
    const detectConflict = (s, e) => {
      if (s < hours.openMin || e > hours.closeMin) {
        return {
          kind: 'hours',
          message: `${branch} hours are ${hours.label}. Selected ${format12h(minsToTime(s))} – ${format12h(minsToTime(e))} is outside clinic hours.`,
        };
      }
      for (const iv of intervals) {
        if (s < iv.end && e > iv.start) {
          if (iv.kind === 'break') {
            return {
              kind: 'break',
              message: `Break conflict: "${iv.token_code}" (${format12h(minsToTime(iv.start))} – ${format12h(minsToTime(iv.end))}).`,
            };
          }
          if (iv.kind === 'closure') {
            return {
              kind: 'closure',
              message: `Clinic closure conflict: "${iv.token_code}" (${format12h(minsToTime(iv.start))} – ${format12h(minsToTime(iv.end))}).`,
            };
          }
          return {
            kind: 'booking',
            message: `Booking conflict with ${iv.token_code} (${iv.patient_name}: ${format12h(minsToTime(iv.start))} – ${format12h(minsToTime(iv.end))}).`,
          };
        }
      }
      return null;
    };

    const conflict = detectConflict(finalStart, finalEnd);
    if (conflict) {
      const nextFree = findNextFreeSlot(
        intervals,
        hours.openMin,
        hours.closeMin,
        durationMin,
        Math.max(hours.openMin, finalStart)
      ) || findNextFreeSlot(intervals, hours.openMin, hours.closeMin, durationMin, hours.openMin);

      if (b.auto_shift && nextFree) {
        finalStart = nextFree.startMin;
        finalEnd = nextFree.endMin;
        assignedTime = nextFree.assigned_time;
        autoShifted = true;
        shiftReason = conflict.message;
      } else {
        return jsonResponse(
          {
            error: nextFree
              ? `${conflict.message} Next free slot is ${format12h(nextFree.assigned_time)} – ${format12h(nextFree.estimated_end_time)}.`
              : `${conflict.message} No free slot remains today for ${durationMin} mins.`,
            conflict_kind: conflict.kind,
            suggested_time: nextFree ? nextFree.assigned_time : null,
            suggested_end_time: nextFree ? nextFree.estimated_end_time : null,
          },
          409
        );
      }
    }

    const estimatedEndTime = minsToTime(finalEnd);

    try {
      await env.DB.prepare(
        `UPDATE tokens
         SET assigned_time = ?1, duration_min = ?2, estimated_end_time = ?3,
             accepted_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?4`
      ).bind(assignedTime, durationMin, estimatedEndTime, tok.id).run();
    } catch {
      return jsonResponse(
        { error: 'Please run the ALTER TABLE migration SQL in Cloudflare D1 Console first to enable time slot assignment.' },
        500
      );
    }

    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(
        fireWebhook(env, 'token.accepted', tok.token_code, {
          branch,
          assigned_time: assignedTime,
          estimated_end_time: estimatedEndTime,
          duration_min: durationMin,
          auto_shifted: autoShifted,
        })
      );
    }
    return jsonResponse({
      ok: true,
      token_code: tok.token_code,
      assigned_time: assignedTime,
      estimated_end_time: estimatedEndTime,
      duration_min: durationMin,
      auto_shifted: autoShifted,
      shift_reason: shiftReason,
    });
  }

  // 3. Record / update manual billing & payment for any token
  if (b.action === 'update_billing' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);

    const rawFee = Number(b.fee_pkr);
    const rawPaid = Number(b.paid_amount_pkr);
    if (Number.isNaN(rawFee) || rawFee < 0 || Number.isNaN(rawPaid) || rawPaid < 0) {
      return jsonResponse({ error: 'Fee and paid amount must be 0 or greater.' }, 400);
    }
    const feePkr = Math.round(rawFee);
    const paidPkr = feePkr > 0 ? Math.min(feePkr, Math.round(rawPaid)) : Math.round(rawPaid);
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
        { error: 'Run the 5-line Billing ALTER TABLE SQL in Cloudflare D1 Console first to enable payment tracking.' },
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

  // 4. Update status (tracks no_show_count cleanly in BOTH directions)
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
    } else if (tok.status === 'no_show' && b.status !== 'no_show') {
      await env.DB.prepare(
        `UPDATE patients SET no_show_count = CASE WHEN no_show_count > 0 THEN no_show_count - 1 ELSE 0 END, updated_at=datetime('now') WHERE id = ?1`
      ).bind(tok.patient_id).run();
    }
    await env.DB.prepare(`UPDATE tokens SET status=?1, updated_at=datetime('now') WHERE id=?2`).bind(b.status, tok.id).run();
    await bumpQueueVersion(env);
    if (context.waitUntil) {
      context.waitUntil(fireWebhook(env, 'token.status_changed', tok.token_code, { branch: tok.branch, status: b.status }));
    }
    return jsonResponse({ ok: true });
  }

  // 5. Call next waiting token (strictly per branch when selected, prefers earliest assigned slot)
  if (b.action === 'call_next') {
    const d = isValidDateStr(b.date) ? b.date : getPktDateString();
    const hasBranch = b.branch && b.branch !== 'All';
    const next = hasBranch
      ? await env.DB.prepare(
          `SELECT * FROM tokens WHERE token_date=?1 AND branch=?2 AND status='waiting'
           ORDER BY CASE WHEN assigned_time IS NOT NULL AND assigned_time != '' THEN 0 ELSE 1 END,
                    assigned_time ASC, seq_number ASC LIMIT 1`
        ).bind(d, normalizeBranch(b.branch)).first()
      : await env.DB.prepare(
          `SELECT * FROM tokens WHERE token_date=?1 AND status='waiting'
           ORDER BY CASE WHEN assigned_time IS NOT NULL AND assigned_time != '' THEN 0 ELSE 1 END,
                    assigned_time ASC, seq_number ASC LIMIT 1`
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

  // 6. Delete token (keeps patients.visit_count and no_show_count accurate)
  if (b.action === 'delete' && b.id) {
    const tok = await env.DB.prepare(`SELECT id, patient_id, token_code, branch, status FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (tok) {
      await env.DB.prepare(`DELETE FROM tokens WHERE id = ?1`).bind(tok.id).run();
      await env.DB.prepare(
        `UPDATE patients
         SET visit_count = CASE WHEN visit_count > 0 THEN visit_count - 1 ELSE 0 END,
             no_show_count = CASE WHEN ?2 = 'no_show' AND no_show_count > 0 THEN no_show_count - 1 ELSE no_show_count END,
             updated_at=datetime('now')
         WHERE id = ?1`
      ).bind(tok.patient_id, tok.status).run();
      await bumpQueueVersion(env);
      if (context.waitUntil) {
        context.waitUntil(fireWebhook(env, 'token.deleted', tok.token_code, { branch: tok.branch }));
      }
    }
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
