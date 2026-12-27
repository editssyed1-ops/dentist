import {
  jsonResponse,
  requireAdmin,
  getControlSession,
  resolveRequestedScope,
  getSettingJson,
  setSetting,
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
  getNonBookingBlocks,
  rippleRescheduleAfter,
  getPktCurrentMins,
  getSlotFloorForDate,
  BRANCH_HOURS,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  const sess = await getControlSession(request, env, resolveRequestedScope(request));
  if (!sess) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = new URL(request.url);
  const today = getPktDateString();
  const rawDate = url.searchParams.get('date') || today;
  const date = isValidDateStr(rawDate) ? rawDate : today;
  const branch = sess.role === 'reception' ? sess.branch : (url.searchParams.get('branch') || 'All');
  const showAll = url.searchParams.get('all') === '1';
  const isFast = url.searchParams.get('fast') === '1';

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
  let upcomingTokens = [];
  try {
    const upStmt =
      branch !== 'All'
        ? env.DB.prepare(
            `${baseSelect} WHERE t.token_date > ?1 AND t.branch = ?2 AND t.status IN ('waiting', 'in_chair') ORDER BY t.token_date ASC, t.seq_number ASC LIMIT 100`
          ).bind(today, normalizeBranch(branch))
        : env.DB.prepare(
            `${baseSelect} WHERE t.token_date > ?1 AND t.status IN ('waiting', 'in_chair') ORDER BY t.token_date ASC, t.seq_number ASC LIMIT 100`
          ).bind(today);
    const upRes = await upStmt.all();
    upcomingTokens = upRes.results || [];
  } catch {
    upcomingTokens = [];
  }
  const [{ results }, versionRow] = await Promise.all([
    tokensStmt.all(),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'queue_version'`).first(),
  ]);

  if (!isFast) try {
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

  let lateTokens = [];
  let validityDays = 3;
  try {
    const valRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'token_validity_days'`).first();
    validityDays = Math.max(1, Math.min(30, Number(valRow?.value || 3) || 3));
    const lateRes = await env.DB.prepare(
      `${baseSelect} WHERE t.status = 'no_show' ORDER BY t.token_date DESC, t.seq_number DESC LIMIT 100`
    ).all();
    lateTokens = (lateRes.results || []).map((lt) => {
      const a = new Date(`${lt.token_date}T00:00:00Z`).getTime();
      const b = new Date(`${today}T00:00:00Z`).getTime();
      const ageDays = Number.isNaN(a) || Number.isNaN(b) ? 999 : Math.floor((b - a) / 86400000);
      return { ...lt, age_days: ageDays, is_expired: ageDays > validityDays };
    });
  } catch {
    lateTokens = [];
  }

  return jsonResponse(
    {
      today,
      date,
      branch,
      queue_version: versionRow?.value || '0',
      token_validity_days: validityDays,
      tokens: results || [],
      upcoming_tokens: upcomingTokens,
      late_tokens: lateTokens,
      date_summary: summaryResults,
      server_ts: Date.now(),
    },
    200,
    {
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      Expires: '0',
    }
  );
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

  // 1. Add live Walk-In Token (supports idempotent offline sync via client_uuid!)
  if (b.action === 'walk_in') {
    const sess = await getControlSession(request, env, resolveRequestedScope(request));
    if (!sess) return jsonResponse({ error: 'Unauthorized' }, 401);
    const clientUuid = b.client_uuid ? String(b.client_uuid).trim().slice(0, 80) : '';
    if (clientUuid) {
      const synced = await getSettingJson(env, 'synced_client_uuids_json', []);
      if (Array.isArray(synced) && synced.includes(clientUuid)) {
        return jsonResponse({ ok: true, duplicate_ignored: true, message: 'Already synced.' });
      }
    }
    const name = String(b.name || '').trim();
    if (!name || !isValidPkPhone(b.phone)) {
      return jsonResponse({ error: 'Valid patient name and Pakistani phone number are required.' }, 400);
    }
    const branch = sess.role === 'reception' ? sess.branch : normalizeBranch(b.branch);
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
    if (clientUuid) {
      const synced = await getSettingJson(env, 'synced_client_uuids_json', []);
      const nextSynced = [clientUuid, ...(Array.isArray(synced) ? synced : [])].slice(0, 500);
      await setSetting(env, 'synced_client_uuids_json', JSON.stringify(nextSynced));
    }
    return jsonResponse({ ok: true, token: created }, 201);
  }

  // 2. ACCEPT token & assign exact arrival time + duration
  //    Validates: clinic hours, Sunday, closures, FIXED DAILY BREAKS, EXTRA BREAKS, AND existing bookings!
  //    Supports auto_shift: true to automatically bump to the exact next free slot after a break/conflict.
  if (b.action === 'accept' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);
    if (tok.status !== 'waiting') {
      const hint =
        tok.status === 'in_chair'
          ? 'Patient is already in chair. Use +15m / +30m Extend instead of changing start time.'
          : tok.status === 'no_show'
          ? 'Patient is in the Late / Absent list. Use Token Rules -> Re-Slot instead.'
          : `Token is already ${tok.status} and its time slot is locked.`;
      return jsonResponse({ error: hint }, 409);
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

    // Full-day closure / Sunday / Past-date / Already-closed-today check
    const floor = getSlotFloorForDate(tok.token_date, hours);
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
    if (floor.closed) {
      return jsonResponse(
        { error: `${floor.reason} You cannot assign a time for ${tok.token_date}. Move this token to the next open day instead.` },
        409
      );
    }

    let finalStart = startMin;
    let finalEnd = finalStart + durationMin;
    let autoShifted = false;
    let shiftReason = '';

    // Helper: detect exact conflict reason
    const detectConflict = (s, e) => {
      if (floor.nowRounded !== null && s < floor.nowRounded) {
        return {
          kind: 'past_time',
          message: `${format12h(minsToTime(s))} has already passed today (current PKT time is ${format12h(minsToTime(floor.nowRounded))}). Choose a future slot.`,
        };
      }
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
        floor.floorMin,
        hours.closeMin,
        durationMin,
        Math.max(floor.floorMin, finalStart)
      ) || findNextFreeSlot(intervals, floor.floorMin, hours.closeMin, durationMin, floor.floorMin);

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

    // Strict irreversible state machine guards
    if (tok.status === 'completed' && b.status !== 'completed') {
      return jsonResponse({ error: 'Completed tokens are locked and cannot be moved back into the queue.' }, 409);
    }
    if (tok.status === 'cancelled' && b.status !== 'cancelled') {
      return jsonResponse({ error: 'Cancelled tokens are locked. Book a new token instead.' }, 409);
    }
    if (tok.status === 'no_show' && b.status === 'in_chair') {
      return jsonResponse({ error: 'Late/Absent patients must be re-slotted first before calling into chair.' }, 409);
    }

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

  // 7. Extend active in_chair session (+15m / +30m / custom) and AUTO-RIPPLE all waiting tokens forward!
  if (b.action === 'extend_chair' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);
    if (tok.status !== 'in_chair') {
      return jsonResponse({ error: 'Only the currently serving (in chair) patient can be extended.' }, 400);
    }
    const extraMin = Math.max(5, Math.min(180, Math.round(Number(b.extra_min) || 15)));
    const branch = normalizeBranch(tok.branch);
    const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
    const curStart = timeToMins(tok.assigned_time) ?? getPktCurrentMins();
    const curDur = Math.max(15, Number(tok.duration_min || 30) || 30);
    const curEnd = timeToMins(tok.estimated_end_time) ?? (curStart + curDur);
    const newEnd = Math.min(hours.closeMin, Math.max(curEnd, getPktCurrentMins()) + extraMin);
    const newDur = Math.max(curDur + extraMin, newEnd - curStart);

    await env.DB.prepare(
      `UPDATE tokens SET duration_min = ?1, estimated_end_time = ?2, updated_at = datetime('now') WHERE id = ?3`
    ).bind(newDur, minsToTime(newEnd), tok.id).run();

    const { shifted, overflow } = await rippleRescheduleAfter(env, {
      date: tok.token_date,
      branch,
      doctorId: tok.doctor_id,
      anchorEndMin: newEnd,
      excludeTokenId: tok.id,
    });

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      token_code: tok.token_code,
      new_end_time: minsToTime(newEnd),
      duration_min: newDur,
      shifted,
      overflow,
      message:
        shifted.length > 0
          ? `${tok.token_code} extended to ${format12h(minsToTime(newEnd))}. ${shifted.length} waiting booking(s) pushed forward automatically!`
          : `${tok.token_code} extended to ${format12h(minsToTime(newEnd))}.`,
    });
  }

  // 8. Mark waiting patient as Late/Absent (no_show) AND optionally call the next eligible patient
  if (b.action === 'mark_late_and_next' && b.id) {
    const tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    if (!tok) return jsonResponse({ error: 'Token not found' }, 404);
    if (tok.status !== 'no_show') {
      await env.DB.prepare(
        `UPDATE tokens SET status='no_show', updated_at=datetime('now') WHERE id=?1`
      ).bind(tok.id).run();
      await env.DB.prepare(
        `UPDATE patients SET no_show_count = no_show_count + 1, updated_at=datetime('now') WHERE id = ?1`
      ).bind(tok.patient_id).run();
    }

    let calledCode = null;
    if (b.call_next !== false) {
      const next = await env.DB.prepare(
        `SELECT * FROM tokens WHERE token_date=?1 AND branch=?2 AND status='waiting' AND id!=?3
         ORDER BY CASE WHEN assigned_time IS NOT NULL AND assigned_time != '' THEN 0 ELSE 1 END,
                  assigned_time ASC, seq_number ASC LIMIT 1`
      ).bind(tok.token_date, tok.branch, tok.id).first();
      if (next) {
        await env.DB.prepare(
          `UPDATE tokens SET status='completed', updated_at=datetime('now') WHERE token_date=?1 AND branch=?2 AND status='in_chair'`
        ).bind(tok.token_date, tok.branch).run();
        await env.DB.prepare(
          `UPDATE tokens SET status='in_chair', updated_at=datetime('now') WHERE id=?1`
        ).bind(next.id).run();
        calledCode = next.token_code;
      }
    }

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      late_token: tok.token_code,
      called_token: calledCode,
      message: calledCode
        ? `${tok.token_code} moved to Late List. Now calling ${calledCode}!`
        : `${tok.token_code} moved to Late List. No more waiting tokens in this branch.`,
    });
  }

  // 9. Admin Flexible Late-Comer Re-Slot:
  //    mode='next_free' -> slots at earliest free window (after in_chair patient & current time & breaks)
  //    mode='custom_insert' -> inserts at exact chosen time (e.g. 6:30 PM) & AUTO-PUSHES later patients forward!
  if (b.action === 'reslot_manual') {
    let tok = null;
    if (b.id) {
      tok = await env.DB.prepare(`SELECT * FROM tokens WHERE id = ?1`).bind(Number(b.id)).first();
    } else if (b.token_code) {
      tok = await env.DB.prepare(`SELECT * FROM tokens WHERE UPPER(token_code) = UPPER(?1)`).bind(String(b.token_code).trim()).first();
    }
    if (!tok) return jsonResponse({ error: 'Token not found.' }, 404);
    if (['completed', 'cancelled', 'in_chair'].includes(tok.status)) {
      return jsonResponse({ error: `Cannot re-slot a ${tok.status} token.` }, 400);
    }

    const today = getPktDateString();
    const targetDate = isValidDateStr(b.target_date) ? b.target_date : today;
    const branch = normalizeBranch(tok.branch);
    const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
    const dur = Math.max(15, Math.min(240, Math.round(Number(b.duration_min) || Number(tok.duration_min) || 30)));
    const mode = b.mode === 'custom_insert' ? 'custom_insert' : 'next_free';

    if (isSundayDate(targetDate)) {
      return jsonResponse({ error: `${targetDate} is Sunday — ${branch} clinic is closed.` }, 409);
    }
    const closures = await getClosureIntervalsForDate(env, targetDate, branch);
    const fullClosed = closures.find((c) => c.full_day);
    if (fullClosed) {
      return jsonResponse({ error: `${branch} clinic is closed on ${targetDate} (${fullClosed.token_code}).` }, 409);
    }

    // Check if validity expired (unless admin explicitly sets allow_expired: true)
    const valRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'token_validity_days'`).first();
    const validityDays = Math.max(1, Math.min(30, Number(valRow?.value || 3) || 3));
    const a = new Date(`${tok.token_date}T00:00:00Z`).getTime();
    const c = new Date(`${today}T00:00:00Z`).getTime();
    const ageDays = Number.isNaN(a) || Number.isNaN(c) ? 999 : Math.floor((c - a) / 86400000);
    if (ageDays > validityDays && !b.allow_expired) {
      return jsonResponse(
        {
          error: `Token ${tok.token_code} expired (${ageDays} days old, limit is ${validityDays} days). Enable "Override expired" if you want to allow it.`,
          expired: true,
        },
        410
      );
    }

    // Also respect currently in_chair patient end time if re-slotting onto today
    const reslotFloor = getSlotFloorForDate(targetDate, hours);
    if (reslotFloor.closed) {
      return jsonResponse({ error: `${reslotFloor.reason} Please pick tomorrow or the next open day.` }, 409);
    }
    let chairFloorMin = reslotFloor.floorMin;
    if (targetDate === today) {
      try {
        const chair = tok.doctor_id
          ? await env.DB.prepare(
              `SELECT estimated_end_time FROM tokens WHERE token_date=?1 AND branch=?2 AND doctor_id=?3 AND status='in_chair' LIMIT 1`
            ).bind(targetDate, branch, tok.doctor_id).first()
          : await env.DB.prepare(
              `SELECT estimated_end_time FROM tokens WHERE token_date=?1 AND branch=?2 AND status='in_chair' LIMIT 1`
            ).bind(targetDate, branch).first();
        const chEnd = chair?.estimated_end_time ? timeToMins(chair.estimated_end_time) : null;
        if (chEnd !== null && chEnd > chairFloorMin) chairFloorMin = chEnd;
      } catch {}
    }

    let finalStart = null;
    let finalEnd = null;
    let shifted = [];
    let overflow = [];

    if (mode === 'custom_insert') {
      const requested = timeToMins(b.custom_time);
      if (requested === null) {
        return jsonResponse({ error: 'Please select a valid custom time to insert this patient.' }, 400);
      }
      if (reslotFloor.nowRounded !== null && requested < reslotFloor.nowRounded) {
        return jsonResponse(
          { error: `${format12h(minsToTime(requested))} has already passed today (PKT). Choose a future slot.` },
          409
        );
      }
      if (requested < hours.openMin || requested + dur > hours.closeMin) {
        return jsonResponse({ error: `Chosen slot must fit inside ${branch} hours (${hours.label}).` }, 409);
      }
      // Make sure custom time doesn't fall inside a break or clinic closure
      const blocks = await getNonBookingBlocks(env, { date: targetDate, branch, doctorId: tok.doctor_id });
      const blockHit = blocks.find((iv) => requested < iv.end && requested + dur > iv.start);
      if (blockHit) {
        return jsonResponse(
          { error: `Cannot insert into ${blockHit.kind}: "${blockHit.token_code}" (${format12h(minsToTime(blockHit.start))} – ${format12h(minsToTime(blockHit.end))}).` },
          409
        );
      }
      finalStart = requested;
      finalEnd = requested + dur;

      // Update this latecomer token first, then RIPPLE-PUSH everyone after them!
      const wasNoShow = tok.status === 'no_show';
      await env.DB.prepare(
        `UPDATE tokens
         SET token_date = ?1, status = 'waiting', assigned_time = ?2, estimated_end_time = ?3,
             duration_min = ?4, accepted_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?5`
      ).bind(targetDate, minsToTime(finalStart), minsToTime(finalEnd), dur, tok.id).run();

      if (wasNoShow) {
        await env.DB.prepare(
          `UPDATE patients SET no_show_count = CASE WHEN no_show_count > 0 THEN no_show_count - 1 ELSE 0 END, updated_at=datetime('now') WHERE id = ?1`
        ).bind(tok.patient_id).run();
      }

      const ripple = await rippleRescheduleAfter(env, {
        date: targetDate,
        branch,
        doctorId: tok.doctor_id,
        anchorEndMin: finalEnd,
        excludeTokenId: tok.id,
      });
      shifted = ripple.shifted;
      overflow = ripple.overflow;
    } else {
      const { intervals } = await getBlockedIntervals(env, {
        date: targetDate,
        branch,
        doctorId: tok.doctor_id,
        excludeTokenId: tok.id,
      });
      const next = findNextFreeSlot(intervals, hours.openMin, hours.closeMin, dur, chairFloorMin);
      if (!next) {
        return jsonResponse(
          {
            ok: false,
            full: true,
            error: `No free slot remains on ${targetDate} for ${dur} mins. Choose tomorrow or use "Insert At Custom Time".`,
          },
          409
        );
      }
      finalStart = next.startMin;
      finalEnd = next.endMin;
      const wasNoShow = tok.status === 'no_show';
      await env.DB.prepare(
        `UPDATE tokens
         SET token_date = ?1, status = 'waiting', assigned_time = ?2, estimated_end_time = ?3,
             duration_min = ?4, accepted_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?5`
      ).bind(targetDate, minsToTime(finalStart), minsToTime(finalEnd), dur, tok.id).run();
      if (wasNoShow) {
        await env.DB.prepare(
          `UPDATE patients SET no_show_count = CASE WHEN no_show_count > 0 THEN no_show_count - 1 ELSE 0 END, updated_at=datetime('now') WHERE id = ?1`
        ).bind(tok.patient_id).run();
      }
    }

    await bumpQueueVersion(env);
    return jsonResponse({
      ok: true,
      token_code: tok.token_code,
      token_date: targetDate,
      assigned_time: minsToTime(finalStart),
      estimated_end_time: minsToTime(finalEnd),
      duration_min: dur,
      shifted,
      overflow,
      message:
        shifted.length > 0
          ? `${tok.token_code} re-slotted to ${format12h(minsToTime(finalStart))} (${targetDate}). ${shifted.length} waiting booking(s) auto-shifted forward!`
          : `${tok.token_code} re-slotted to ${format12h(minsToTime(finalStart))} – ${format12h(minsToTime(finalEnd))} (${targetDate}).`,
    });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
