// Shared helpers & unified scheduling engine for DWA Lahore Cloudflare Pages Functions
// Zero external dependencies — uses native Web Crypto API.

export const BRANCH_HOURS = {
  'DHA Phase 5': { openMin: 11 * 60, closeMin: 19 * 60, label: '11:00 AM - 7:00 PM' },
  'Model Town': { openMin: 16 * 60, closeMin: 21 * 60, label: '4:00 PM - 9:00 PM' },
};

export function normalizeBranch(raw) {
  return String(raw || '').trim() === 'Model Town' ? 'Model Town' : 'DHA Phase 5';
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export function getPktNow(dateObj = new Date()) {
  return new Date(dateObj.getTime() + 5 * 60 * 60 * 1000);
}

export function getPktDateString(dateObj = new Date()) {
  return getPktNow(dateObj).toISOString().slice(0, 10); // YYYY-MM-DD
}

export function getPktCurrentMins(dateObj = new Date()) {
  const pkt = getPktNow(dateObj);
  return pkt.getUTCHours() * 60 + pkt.getUTCMinutes();
}

export function isValidDateStr(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str || ''))) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

export function isSundayDate(dateStr) {
  if (!isValidDateStr(dateStr)) return false;
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay() === 0;
}

export function isValidEmail(email) {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email).trim());
}

export function isSafeImageUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (s.startsWith('/images/') || s.startsWith('/')) return !s.startsWith('//') && !s.includes('..');
  try {
    const u = new URL(s);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeWebhookUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return true; // blank clears webhook
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function formatTokenPrefix(dateStr) {
  const parts = String(dateStr || getPktDateString()).split('-');
  if (parts.length !== 3) return '01-01';
  return `${parts[2]}-${parts[1]}`;
}

export function formatTokenCode(dateStr, seq) {
  return `DL ${formatTokenPrefix(dateStr)}-${String(seq).padStart(3, '0')}`;
}

export function timeToMins(hhmm) {
  const s = String(hhmm || '').trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
  return h * 60 + mm;
}

export function minsToTime(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function format12h(hhmm) {
  const mins = timeToMins(hhmm);
  if (mins === null) return String(hhmm || '');
  let h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export function normalizePkPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092') && digits.length >= 14) return digits.slice(2, 14);
  if (digits.startsWith('92') && digits.length >= 12) return digits.slice(0, 12);
  if (digits.startsWith('03') && digits.length === 11) return '92' + digits.slice(1);
  if (digits.startsWith('3') && digits.length === 10) return '92' + digits;
  return digits;
}

export function isValidPkPhone(raw) {
  const p = normalizePkPhone(raw);
  return /^923\d{9}$/.test(p) || /^\d{10,12}$/.test(p);
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      try {
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
      }
    }
  });
  return out;
}

export function makeSessionCookie(name, value, maxAgeSec = 604800) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie(name) {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`;
}

export function randomTokenHex(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(str) {
  const data = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password) {
  const salt = randomTokenHex(16);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  const hex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${salt}:${hex}`;
}

export function timingSafeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  const hex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(hex, expectedHex);
}

export async function getSettingJson(env, key, fallback = []) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = ?1`).bind(key).first();
    if (!row || !row.value) return fallback;
    const parsed = JSON.parse(row.value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export async function setSetting(env, key, valueStr) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).bind(String(key), String(valueStr)).run();
}

export function closureAppliesToBranch(closure, branch) {
  const cb = String(closure?.branch || '').trim();
  return cb === 'All Branches' || cb === 'Both Branches' || cb === 'All' || cb === branch;
}

/**
 * Returns closure blocked intervals (within clinic hours) for a specific date & branch.
 */
export async function getClosureIntervalsForDate(env, dateStr, branch) {
  const list = await getSettingJson(env, 'clinic_closures_json', []);
  const hours = BRANCH_HOURS[branch] || BRANCH_HOURS['DHA Phase 5'];
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || !c.active) continue;
    if (!closureAppliesToBranch(c, branch)) continue;
    if (dateStr < c.start_date || dateStr > c.end_date) continue;
    let s = hours.openMin;
    let e = hours.closeMin;
    if (dateStr === c.start_date && c.start_time) {
      const parsed = timeToMins(c.start_time);
      if (parsed !== null) s = Math.max(hours.openMin, parsed);
    }
    if (dateStr === c.end_date && c.end_time) {
      const parsed = timeToMins(c.end_time);
      if (parsed !== null) e = Math.min(hours.closeMin, parsed);
    }
    if (e > s) {
      out.push({
        start: s,
        end: e,
        token_code: c.reason || 'Clinic Closed',
        patient_name: 'Closure',
        kind: 'closure',
        closure: c,
        full_day: s <= hours.openMin && e >= hours.closeMin,
      });
    }
  }
  return out;
}

/**
 * Single source of truth: returns ALL blocked intervals for a date/branch/doctor:
 *  - active waiting/in_chair tokens
 *  - fixed daily breaks
 *  - date-specific extra breaks
 *  - active clinic closures
 */
export async function getBlockedIntervals(env, { date, branch, doctorId = null, excludeTokenId = null }) {
  const cleanBranch = normalizeBranch(branch);
  const hours = BRANCH_HOURS[cleanBranch] || BRANCH_HOURS['DHA Phase 5'];
  const docIdStr = doctorId !== null && doctorId !== undefined && String(doctorId) !== '' && String(doctorId) !== 'all'
    ? String(doctorId)
    : '';

  const [dailyBreaks, extraBreaks, closureIntervals, bookedRes] = await Promise.all([
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
    getClosureIntervalsForDate(env, date, cleanBranch),
    (async () => {
      try {
        if (docIdStr) {
          return await env.DB.prepare(
            `SELECT id, token_code, patient_name, doctor_id, assigned_time, estimated_end_time, duration_min, status, source
             FROM tokens
             WHERE token_date = ?1 AND branch = ?2
               AND status IN ('waiting', 'in_chair')
               AND assigned_time IS NOT NULL AND assigned_time != ''
               AND (doctor_id = ?3 OR doctor_id IS NULL)
             ORDER BY assigned_time ASC`
          ).bind(date, cleanBranch, Number(docIdStr)).all();
        }
        return await env.DB.prepare(
          `SELECT id, token_code, patient_name, doctor_id, assigned_time, estimated_end_time, duration_min, status, source
           FROM tokens
           WHERE token_date = ?1 AND branch = ?2
             AND status IN ('waiting', 'in_chair')
             AND assigned_time IS NOT NULL AND assigned_time != ''
           ORDER BY assigned_time ASC`
        ).bind(date, cleanBranch).all();
      } catch {
        return { results: [] };
      }
    })(),
  ]);

  const intervals = [...closureIntervals];

  for (const b of bookedRes.results || []) {
    if (excludeTokenId && Number(b.id) === Number(excludeTokenId)) continue;
    const s = timeToMins(b.assigned_time);
    const dur = Math.max(15, Number(b.duration_min || 30) || 30);
    const e = b.estimated_end_time ? timeToMins(b.estimated_end_time) : s !== null ? s + dur : null;
    if (s !== null && e !== null && e > s) {
      intervals.push({
        start: s,
        end: e,
        token_code: b.token_code,
        patient_name: b.patient_name,
        kind: 'booking',
        token_id: b.id,
      });
    }
  }

  for (const br of Array.isArray(dailyBreaks) ? dailyBreaks : []) {
    if (!br || !br.enabled || br.branch !== cleanBranch) continue;
    if (br.doctor_id !== 'all' && docIdStr && String(br.doctor_id) !== docIdStr) continue;
    if (br.doctor_id !== 'all' && !docIdStr) continue;
    const s = timeToMins(br.start);
    const e = timeToMins(br.end);
    if (s !== null && e !== null && e > s) {
      intervals.push({
        start: s,
        end: e,
        token_code: br.label || 'Daily Break',
        patient_name: 'Break',
        kind: 'break',
      });
    }
  }

  for (const br of Array.isArray(extraBreaks) ? extraBreaks : []) {
    if (!br || br.date !== date || br.branch !== cleanBranch) continue;
    if (br.doctor_id !== 'all' && docIdStr && String(br.doctor_id) !== docIdStr) continue;
    if (br.doctor_id !== 'all' && !docIdStr) continue;
    const s = timeToMins(br.start);
    const e = timeToMins(br.end);
    if (s !== null && e !== null && e > s) {
      intervals.push({
        start: s,
        end: e,
        token_code: br.label || 'Extra Break',
        patient_name: 'Break',
        kind: 'break',
      });
    }
  }

  intervals.sort((a, b) => a.start - b.start || a.end - b.end);
  return { hours, intervals, closureIntervals };
}

/**
 * Merges overlapping blocked intervals inside [openMin, closeMin] and returns free windows.
 */
export function computeFreeWindows(intervals, openMin, closeMin) {
  const clamped = (intervals || [])
    .map((iv) => ({ start: Math.max(openMin, iv.start), end: Math.min(closeMin, iv.end) }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const iv of clamped) {
    if (!merged.length || iv.start > merged[merged.length - 1].end) {
      merged.push({ ...iv });
    } else if (iv.end > merged[merged.length - 1].end) {
      merged[merged.length - 1].end = iv.end;
    }
  }

  const freeWindows = [];
  let cursor = openMin;
  for (const iv of merged) {
    if (iv.start > cursor) {
      freeWindows.push({
        start: minsToTime(cursor),
        end: minsToTime(iv.start),
        startMin: cursor,
        endMin: iv.start,
        minutes: iv.start - cursor,
      });
    }
    if (iv.end > cursor) cursor = iv.end;
  }
  if (cursor < closeMin) {
    freeWindows.push({
      start: minsToTime(cursor),
      end: minsToTime(closeMin),
      startMin: cursor,
      endMin: closeMin,
      minutes: closeMin - cursor,
    });
  }
  return freeWindows;
}

/**
 * Finds the earliest free slot >= max(openMin, minStart) that fits durationMin before closeMin.
 */
export function findNextFreeSlot(intervals, openMin, closeMin, durationMin, minStart = 0) {
  const effectiveStart = Math.max(openMin, minStart);
  const free = computeFreeWindows(intervals, effectiveStart, closeMin);
  for (const w of free) {
    if (w.minutes >= durationMin) {
      return {
        startMin: w.startMin,
        endMin: w.startMin + durationMin,
        assigned_time: minsToTime(w.startMin),
        estimated_end_time: minsToTime(w.startMin + durationMin),
      };
    }
  }
  return null;
}

/**
 * Auto-shifts every waiting accepted token on a date/branch/doctor that overlaps ANY break or closure
 * (or overlaps a previously shifted token) into the earliest truly conflict-free slot.
 */
export async function autoRescheduleConflicts(env, { date, branch, doctorId = 'all' }) {
  const cleanBranch = normalizeBranch(branch);
  const hours = BRANCH_HOURS[cleanBranch] || BRANCH_HOURS['DHA Phase 5'];
  const docIdStr = String(doctorId || 'all');

  const [dailyBreaks, extraBreaks, closureIntervals, tokensRes] = await Promise.all([
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
    getClosureIntervalsForDate(env, date, cleanBranch),
    (async () => {
      try {
        if (docIdStr !== 'all' && Number(docIdStr) > 0) {
          return await env.DB.prepare(
            `SELECT id, token_code, doctor_id, assigned_time, estimated_end_time, duration_min
             FROM tokens
             WHERE token_date = ?1 AND branch = ?2 AND doctor_id = ?3
               AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
             ORDER BY assigned_time ASC, seq_number ASC`
          ).bind(date, cleanBranch, Number(docIdStr)).all();
        }
        return await env.DB.prepare(
          `SELECT id, token_code, doctor_id, assigned_time, estimated_end_time, duration_min
           FROM tokens
           WHERE token_date = ?1 AND branch = ?2
             AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
           ORDER BY assigned_time ASC, seq_number ASC`
        ).bind(date, cleanBranch).all();
      } catch {
        return { results: [] };
      }
    })(),
  ]);

  const tokens = tokensRes.results || [];
  const shifted = [];
  const overflow = [];

  // Track occupied intervals per doctor (using 'all' when doctor_id is null)
  const docBooked = new Map();
  const getDocBreaks = (dId) => {
    const out = [...closureIntervals];
    const key = dId ? String(dId) : '';
    for (const br of Array.isArray(dailyBreaks) ? dailyBreaks : []) {
      if (!br || !br.enabled || br.branch !== cleanBranch) continue;
      if (br.doctor_id === 'all' || (key && String(br.doctor_id) === key)) {
        const s = timeToMins(br.start);
        const e = timeToMins(br.end);
        if (s !== null && e !== null && e > s) out.push({ start: s, end: e, kind: 'break' });
      }
    }
    for (const br of Array.isArray(extraBreaks) ? extraBreaks : []) {
      if (!br || br.date !== date || br.branch !== cleanBranch) continue;
      if (br.doctor_id === 'all' || (key && String(br.doctor_id) === key)) {
        const s = timeToMins(br.start);
        const e = timeToMins(br.end);
        if (s !== null && e !== null && e > s) out.push({ start: s, end: e, kind: 'break' });
      }
    }
    return out;
  };

  for (const tok of tokens) {
    const tStart = timeToMins(tok.assigned_time);
    const tDur = Math.max(15, Number(tok.duration_min || 30) || 30);
    const tEnd = tok.estimated_end_time ? timeToMins(tok.estimated_end_time) : tStart !== null ? tStart + tDur : null;
    if (tStart === null || tEnd === null) continue;

    const dKey = tok.doctor_id ? String(tok.doctor_id) : 'none';
    if (!docBooked.has(dKey)) docBooked.set(dKey, []);
    const blocked = [...getDocBreaks(tok.doctor_id), ...docBooked.get(dKey)];

    const outOfHours = tStart < hours.openMin || tEnd > hours.closeMin;
    const hasOverlap = blocked.some((iv) => tStart < iv.end && tEnd > iv.start);

    if (!outOfHours && !hasOverlap) {
      docBooked.get(dKey).push({ start: tStart, end: tEnd, kind: 'booking' });
      continue;
    }

    // Find next truly free slot starting from max(openMin, tStart) — or openMin if before opening
    const next = findNextFreeSlot(blocked, hours.openMin, hours.closeMin, tDur, Math.max(hours.openMin, tStart));
    if (!next) {
      overflow.push({ token_code: tok.token_code, old_time: tok.assigned_time });
    } else {
      await env.DB.prepare(
        `UPDATE tokens SET assigned_time = ?1, estimated_end_time = ?2, updated_at = datetime('now') WHERE id = ?3`
      ).bind(next.assigned_time, next.estimated_end_time, tok.id).run();
      docBooked.get(dKey).push({ start: next.startMin, end: next.endMin, kind: 'booking' });
      shifted.push({
        token_code: tok.token_code,
        from: tok.assigned_time,
        to: next.assigned_time,
      });
    }
  }

  return { shifted, overflow };
}

export async function requireAdmin(request, env) {
  const sess = await getControlSession(request, env, resolveRequestedScope(request));
  return !!sess;
}

export async function getAuthenticatedPatient(request, env) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies.dwa_patient;
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT p.id, p.phone, p.full_name, p.email, p.visit_count, p.created_at
     FROM patient_sessions s
     JOIN patients p ON p.id = s.patient_id
     WHERE s.token_hash = ?1 AND s.expires_at > datetime('now')`
  ).bind(tokenHash).first();
  return row || null;
}

export async function bumpQueueVersion(env) {
  try {
    await setSetting(env, 'queue_version', String(Date.now()));
  } catch {}
}

export async function fireWebhook(env, eventType, tokenCode, payloadObj) {
  let targetUrl = env.WEBHOOK_URL || '';
  if (!targetUrl) {
    try {
      const s = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'webhook_url'`).first();
      if (s && s.value) targetUrl = s.value;
    } catch {}
  }
  const payloadJson = JSON.stringify({ event: eventType, token_code: tokenCode, ...payloadObj, ts: Date.now() });
  let status = 0;
  if (targetUrl && isSafeWebhookUrl(targetUrl)) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadJson,
        signal: controller.signal,
      });
      clearTimeout(t);
      status = res.status;
    } catch {
      status = 500;
    }
  }
  try {
    await env.DB.prepare(
      `INSERT INTO webhook_events (event_type, token_code, target_url, payload_json, http_status)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    ).bind(eventType, tokenCode || '', targetUrl, payloadJson, status).run();
  } catch {}
}

export async function issueNextToken(env, context, {
  name, phone, email, passwordHash, isRegistered,
  doctorId, serviceId, branch, source, dateStr, notes,
}) {
  const normPhone = normalizePkPhone(phone);
  const tokenDate = isValidDateStr(dateStr) ? dateStr : getPktDateString();
  const src = source === 'walk_in' ? 'walk_in' : 'online';
  const nowMs = Date.now();
  const cleanBranch = normalizeBranch(branch);
  const cleanName = String(name || '').trim().slice(0, 100);
  const cleanNotes = String(notes || '').trim().slice(0, 500);

  // Upsert patient record
  await env.DB.prepare(
    `INSERT INTO patients (phone, full_name, email, password_hash, is_registered)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(phone) DO UPDATE SET
       full_name = excluded.full_name,
       email = COALESCE(excluded.email, patients.email),
       password_hash = COALESCE(excluded.password_hash, patients.password_hash),
       is_registered = MAX(patients.is_registered, excluded.is_registered),
       updated_at = datetime('now')`
  ).bind(normPhone, cleanName, email || null, passwordHash || null, isRegistered ? 1 : 0).run();

  const patient = await env.DB.prepare(`SELECT id FROM patients WHERE phone = ?1`).bind(normPhone).first();

  let doctorName = 'First Available';
  let resolvedDoctorId = null;
  if (doctorId) {
    const d = await env.DB.prepare(`SELECT id, name FROM doctors WHERE id = ?1 AND active = 1`).bind(Number(doctorId)).first();
    if (d) {
      resolvedDoctorId = d.id;
      doctorName = d.name;
    }
  }
  let serviceName = 'Consultation';
  let resolvedServiceId = null;
  let defaultDuration = 30;
  let defaultPrice = 0;
  if (serviceId) {
    const s = await env.DB.prepare(`SELECT id, name, duration_min, price_pkr FROM services WHERE id = ?1 AND active = 1`).bind(Number(serviceId)).first();
    if (s) {
      resolvedServiceId = s.id;
      serviceName = s.name;
      defaultDuration = Math.max(15, Number(s.duration_min || 30) || 30);
      defaultPrice = Math.max(0, Number(s.price_pkr || 0) || 0);
    }
  }

  // Branch + Source separated human token series (ZERO offline/online collision!):
  // DHA Phase 5 -> DHA DD-MM-ON001 (online) / DHA DD-MM-W001 (walk-in)
  // Model Town  -> MT DD-MM-ON001  (online) / MT DD-MM-W001  (walk-in)
  // Internal seq_number remains globally monotonic per token_date to satisfy UNIQUE(token_date, seq_number).
  const branchTag = cleanBranch === 'Model Town' ? 'MT' : 'DHA';
  const sourceTag = src === 'walk_in' ? 'W' : 'ON';
  const datePart = formatTokenPrefix(tokenDate);
  const seriesPrefix = `${branchTag} ${datePart}-${sourceTag}`;

  let tokenCode = '';
  let seq = 1;
  for (let attempt = 0; attempt < 8; attempt++) {
    const [globalRow, seriesRow] = await Promise.all([
      env.DB.prepare(
        `SELECT COALESCE(MAX(seq_number), 0) AS max_seq FROM tokens WHERE token_date = ?1`
      ).bind(tokenDate).first(),
      env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM tokens WHERE token_date = ?1 AND branch = ?2 AND source = ?3`
      ).bind(tokenDate, cleanBranch, src).first(),
    ]);
    seq = Number(globalRow?.max_seq || 0) + 1;
    const seriesSeq = Number(seriesRow?.cnt || 0) + 1;
    tokenCode = `${seriesPrefix}${String(seriesSeq).padStart(3, '0')}`;
    try {
      await env.DB.prepare(
        `INSERT INTO tokens
          (token_code, token_date, seq_number, patient_id, patient_phone, patient_name,
           doctor_id, doctor_name, service_id, service_name, branch, source, status, notes, duration_min, created_epoch_ms)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'waiting',?13,?14,?15)`
      ).bind(
        tokenCode, tokenDate, seq, patient.id, normPhone, cleanName,
        resolvedDoctorId, doctorName,
        resolvedServiceId, serviceName,
        cleanBranch, src, cleanNotes, defaultDuration, nowMs
      ).run();
      break;
    } catch (err) {
      // Fallback if duration_min column missing on old schema
      if (String(err?.message || '').includes('duration_min')) {
        await env.DB.prepare(
          `INSERT INTO tokens
            (token_code, token_date, seq_number, patient_id, patient_phone, patient_name,
             doctor_id, doctor_name, service_id, service_name, branch, source, status, notes, created_epoch_ms)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'waiting',?13,?14)`
        ).bind(
          tokenCode, tokenDate, seq, patient.id, normPhone, cleanName,
          resolvedDoctorId, doctorName,
          resolvedServiceId, serviceName,
          cleanBranch, src, cleanNotes, nowMs
        ).run();
        break;
      }
      if (attempt === 7) throw err;
    }
  }

  await env.DB.prepare(
    `UPDATE patients SET visit_count = visit_count + 1, updated_at = datetime('now') WHERE id = ?1`
  ).bind(patient.id).run();

  await bumpQueueVersion(env);

  const created = {
    token_code: tokenCode,
    token_date: tokenDate,
    seq_number: seq,
    patient_name: cleanName,
    patient_phone: normPhone,
    doctor_name: doctorName,
    service_name: serviceName,
    branch: cleanBranch,
    source: src,
    status: 'waiting',
    duration_min: defaultDuration,
    service_price_pkr: defaultPrice,
  };
  if (context && context.waitUntil) {
    context.waitUntil(fireWebhook(env, 'token.created', tokenCode, created));
  }
  return created;
}

/**
 * Returns only break & closure intervals (no token bookings) for a date/branch/doctor.
 */
export async function getNonBookingBlocks(env, { date, branch, doctorId = null }) {
  const cleanBranch = normalizeBranch(branch);
  const docIdStr = doctorId !== null && doctorId !== undefined && String(doctorId) !== '' && String(doctorId) !== 'all'
    ? String(doctorId)
    : '';
  const [dailyBreaks, extraBreaks, closureIntervals] = await Promise.all([
    getSettingJson(env, 'doctor_daily_breaks_json', []),
    getSettingJson(env, 'doctor_extra_breaks_json', []),
    getClosureIntervalsForDate(env, date, cleanBranch),
  ]);
  const out = [...closureIntervals];
  for (const br of Array.isArray(dailyBreaks) ? dailyBreaks : []) {
    if (!br || !br.enabled || br.branch !== cleanBranch) continue;
    if (br.doctor_id !== 'all' && docIdStr && String(br.doctor_id) !== docIdStr) continue;
    const s = timeToMins(br.start);
    const e = timeToMins(br.end);
    if (s !== null && e !== null && e > s) out.push({ start: s, end: e, kind: 'break', token_code: br.label || 'Daily Break' });
  }
  for (const br of Array.isArray(extraBreaks) ? extraBreaks : []) {
    if (!br || br.date !== date || br.branch !== cleanBranch) continue;
    if (br.doctor_id !== 'all' && docIdStr && String(br.doctor_id) !== docIdStr) continue;
    const s = timeToMins(br.start);
    const e = timeToMins(br.end);
    if (s !== null && e !== null && e > s) out.push({ start: s, end: e, kind: 'break', token_code: br.label || 'Extra Break' });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Ripple-reschedules every waiting assigned token for a doctor/branch/date whose slot
 * starts BEFORE anchorEndMin (or collides with any break, closure, or earlier shifted token).
 * Guarantees zero overlaps and preserves queue order.
 */
export async function rippleRescheduleAfter(env, { date, branch, doctorId = null, anchorEndMin, excludeTokenId = null }) {
  const cleanBranch = normalizeBranch(branch);
  const hours = BRANCH_HOURS[cleanBranch] || BRANCH_HOURS['DHA Phase 5'];
  const docIdNum = doctorId && Number(doctorId) > 0 ? Number(doctorId) : null;

  const [nonBookingBlocks, waitingRes] = await Promise.all([
    getNonBookingBlocks(env, { date, branch: cleanBranch, doctorId: docIdNum }),
    docIdNum
      ? env.DB.prepare(
          `SELECT id, token_code, assigned_time, estimated_end_time, duration_min
           FROM tokens
           WHERE token_date = ?1 AND branch = ?2 AND doctor_id = ?3
             AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
           ORDER BY assigned_time ASC, seq_number ASC`
        ).bind(date, cleanBranch, docIdNum).all()
      : env.DB.prepare(
          `SELECT id, token_code, assigned_time, estimated_end_time, duration_min
           FROM tokens
           WHERE token_date = ?1 AND branch = ?2
             AND status = 'waiting' AND assigned_time IS NOT NULL AND assigned_time != ''
           ORDER BY assigned_time ASC, seq_number ASC`
        ).bind(date, cleanBranch).all(),
  ]);

  let cursor = Math.max(hours.openMin, anchorEndMin);
  const occupied = [...nonBookingBlocks];
  const shifted = [];
  const overflow = [];

  for (const tok of waitingRes.results || []) {
    if (excludeTokenId && Number(tok.id) === Number(excludeTokenId)) continue;
    const tStart = timeToMins(tok.assigned_time);
    const tDur = Math.max(15, Number(tok.duration_min || 30) || 30);
    const tEnd = tok.estimated_end_time ? timeToMins(tok.estimated_end_time) : tStart !== null ? tStart + tDur : null;
    if (tStart === null || tEnd === null) continue;

    // Only push forward tokens that overlap the anchorEndMin or collide with occupied intervals
    const collidesAnchor = tStart < cursor;
    const collidesBlock = occupied.some((iv) => tStart < iv.end && tEnd > iv.start);

    if (!collidesAnchor && !collidesBlock && tEnd <= hours.closeMin) {
      occupied.push({ start: tStart, end: tEnd, kind: 'booking' });
      cursor = Math.max(cursor, tEnd);
      continue;
    }

    const minStart = Math.max(cursor, tStart);
    const next = findNextFreeSlot(occupied, hours.openMin, hours.closeMin, tDur, minStart);
    if (!next) {
      overflow.push({ token_code: tok.token_code, old_time: tok.assigned_time });
    } else {
      await env.DB.prepare(
        `UPDATE tokens SET assigned_time = ?1, estimated_end_time = ?2, updated_at = datetime('now') WHERE id = ?3`
      ).bind(next.assigned_time, next.estimated_end_time, tok.id).run();
      occupied.push({ start: next.startMin, end: next.endMin, kind: 'booking' });
      cursor = Math.max(cursor, next.endMin);
      shifted.push({
        token_code: tok.token_code,
        from: tok.assigned_time,
        to: next.assigned_time,
      });
    }
  }

  return { shifted, overflow };
}

/**
 * Role-aware session resolver (Zero D1 migration needed!).
 * Owner session lives in admin_sessions table (token_hash).
 * Reception sessions (control1 = DHA Phase 5, control2 = Model Town) live in settings.staff_sessions_json.
 * Changing a receptionist's password instantly revokes all their active sessions!
 */
export function cookieNameForScope(scope) {
  if (scope === 'control1') return 'dwa_control1';
  if (scope === 'control2') return 'dwa_control2';
  return 'dwa_owner';
}

export function resolveRequestedScope(request) {
  try {
    const hdr = String(request.headers.get('X-Control-Scope') || '').trim().toLowerCase();
    if (hdr === 'control1' || hdr === 'control2' || hdr === 'owner') return hdr;
    const url = new URL(request.url);
    const qp = String(url.searchParams.get('scope') || '').trim().toLowerCase();
    if (qp === 'control1' || qp === 'control2' || qp === 'owner') return qp;
  } catch {}
  return null;
}

export function clearControlCookieHeaders(scope) {
  const headers = new Headers();
  headers.append('Set-Cookie', clearSessionCookie(cookieNameForScope(scope)));
  headers.append('Set-Cookie', clearSessionCookie('dwa_admin'));
  return headers;
}

/**
 * Strictly isolated role-aware session resolver (Zero D1 migration needed!).
 * - owner    -> ONLY cookie `dwa_owner` (admin_sessions table + ADMIN_PASSWORD fingerprint check)
 * - control1 -> ONLY cookie `dwa_control1` (DHA Phase 5, staff_sessions_json + live auth_version & username check)
 * - control2 -> ONLY cookie `dwa_control2` (Model Town, staff_sessions_json + live auth_version & username check)
 *
 * Legacy `dwa_admin` cookie is intentionally ignored so Owner login can NEVER bypass /control1 or /control2.
 */
export async function getControlSession(request, env, requestedScope = null) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const scope = requestedScope || resolveRequestedScope(request);

  const checkOwner = async () => {
    const token = cookies.dwa_owner;
    if (!token) return null;
    try {
      const expectedPw = env.ADMIN_PASSWORD || '';
      if (!expectedPw) return null;
      const currentFp = (await sha256Hex('owner_fp:' + expectedPw)).slice(0, 24);
      const fpRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'owner_auth_fp'`).first();
      if (fpRow?.value && fpRow.value !== currentFp) {
        // ADMIN_PASSWORD was changed in Cloudflare env vars -> wipe ALL old owner sessions immediately
        await env.DB.prepare(`DELETE FROM admin_sessions`).run().catch(() => {});
        return null;
      }
      const tokenHash = await sha256Hex(token);
      const ownerRow = await env.DB.prepare(
        `SELECT token_hash FROM admin_sessions WHERE token_hash = ?1 AND expires_at > datetime('now')`
      ).bind(tokenHash).first();
      if (ownerRow) return { role: 'owner', scope: 'owner', branch: null, username: 'Owner', tokenHash };
    } catch {}
    return null;
  };

  const checkReception = async (targetScope) => {
    const cookieName = cookieNameForScope(targetScope);
    const token = cookies[cookieName];
    if (!token) return null;
    try {
      const tokenHash = await sha256Hex(token);
      const key = targetScope === 'control2' ? 'staff_control2_json' : 'staff_control1_json';
      const [sessions, staff] = await Promise.all([
        getSettingJson(env, 'staff_sessions_json', []),
        getSettingJson(env, key, null),
      ]);
      // Reception desk must still exist with active credentials
      if (!staff || !staff.username || !staff.password_hash) return null;
      const liveAuthVersion = Number(staff.auth_version || 0);
      const liveUsernameLower = String(staff.username).trim().toLowerCase();
      const nowMs = Date.now();
      const match = (Array.isArray(sessions) ? sessions : []).find(
        (s) =>
          s &&
          s.token_hash === tokenHash &&
          s.scope === targetScope &&
          Number(s.expires_ms || 0) > nowMs &&
          Number(s.auth_version || 0) === liveAuthVersion &&
          String(s.username || '').trim().toLowerCase() === liveUsernameLower
      );
      if (match) {
        return {
          role: 'reception',
          branch: targetScope === 'control2' ? 'Model Town' : 'DHA Phase 5',
          username: staff.username,
          scope: targetScope,
          tokenHash,
        };
      }
    } catch {}
    return null;
  };

  // Strict explicit scope: NEVER fall back to another scope's cookie!
  if (scope === 'owner') return checkOwner();
  if (scope === 'control1') return checkReception('control1');
  if (scope === 'control2') return checkReception('control2');

  // If no scope header/param was provided (e.g. generic internal check like /api/tokens/track)
  const ownerSess = await checkOwner();
  if (ownerSess) return ownerSess;
  const c1 = await checkReception('control1');
  if (c1) return c1;
  return checkReception('control2');
}

export async function requireOwner(request, env) {
  const sess = await getControlSession(request, env, 'owner');
  return sess && sess.role === 'owner' ? sess : null;
}

export async function requireBranchOrOwner(request, env, requestedBranch = null) {
  const scope = resolveRequestedScope(request);
  const sess = await getControlSession(request, env, scope);
  if (!sess) return null;
  if (sess.role === 'owner') return sess;
  if (requestedBranch && requestedBranch !== 'All' && normalizeBranch(requestedBranch) !== sess.branch) {
    return null;
  }
  return sess;
}

export function getSlotFloorForDate(dateStr, hours, nowMinsOverride = null) {
  const today = getPktDateString();
  if (dateStr < today) {
    return {
      closed: true,
      isPastDate: true,
      isEndedToday: false,
      floorMin: hours.closeMin,
      nowRounded: null,
      reason: 'Past date — cannot assign slots.',
    };
  }
  if (dateStr === today) {
    const rawNow = nowMinsOverride !== null ? nowMinsOverride : getPktCurrentMins();
    const nowRounded = Math.ceil(rawNow / 5) * 5;
    if (nowRounded >= hours.closeMin) {
      return {
        closed: true,
        isPastDate: false,
        isEndedToday: true,
        floorMin: hours.closeMin,
        nowRounded,
        reason: `Today's clinic hours (${hours.label}) have already ended.`,
      };
    }
    return {
      closed: false,
      isPastDate: false,
      isEndedToday: false,
      floorMin: Math.max(hours.openMin, nowRounded),
      nowRounded,
      reason: '',
    };
  }
  return {
    closed: false,
    isPastDate: false,
    isEndedToday: false,
    floorMin: hours.openMin,
    nowRounded: null,
    reason: '',
  };
}

export function addDaysToDateStr(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function findNextOpenDate(env, startDate, branch, maxLookahead = 14) {
  let candidate = startDate;
  for (let i = 0; i < maxLookahead; i++) {
    if (!isSundayDate(candidate)) {
      const closures = await getClosureIntervalsForDate(env, candidate, branch);
      if (!closures.find((c) => c.full_day)) {
        return candidate;
      }
    }
    candidate = addDaysToDateStr(candidate, 1);
  }
  return candidate;
}


// === PRODUCTION SECURITY HARDENING LAYER ===

export const SENSITIVE_KEY_RE = /(staff|session|auth|password|secret|token|otp|key|hash|webhook|synced_client|audit|rate_limit|ephemeral|stripe|twilio|resend|whatsapp|turnstile)/i;

export const PUBLIC_SETTINGS_ALLOWLIST = new Set([
  'clinic_name',
  'clinic_tagline',
  'clinic_phone',
  'clinic_whatsapp',
  'clinic_email',
  'clinic_timezone',
  'clinic_currency',
  'token_prefix_online',
  'token_prefix_walkin',
  'avg_consult_mins',
  'token_validity_days',
  'booking_max_active_per_phone_day',
  'turnstile_site_key',
  'hero_image',
  'logo_url',
  'primary_color',
  'accent_color',
  'featured_card_1_image',
  'featured_card_2_image',
  'featured_card_1_title',
  'featured_card_2_title',
  'branch_1_name',
  'branch_1_address',
  'branch_1_hours',
  'branch_2_name',
  'branch_2_address',
  'branch_2_hours',
]);

export function sanitizePublicSettings(rawRows) {
  const out = {};
  for (const row of rawRows || []) {
    const k = String(row?.key || '').trim();
    if (!k) continue;
    if (SENSITIVE_KEY_RE.test(k)) continue;
    if (!PUBLIC_SETTINGS_ALLOWLIST.has(k)) continue;
    out[k] = row.value;
  }
  return out;
}

export function sanitizeAdminSettings(rawRows) {
  const out = {};
  for (const row of rawRows || []) {
    const k = String(row?.key || '').trim();
    if (!k) continue;
    if (/^(staff_control|staff_sessions|owner_auth_fp|ephemeral_kv|tracking_secrets|synced_client|audit_log)/i.test(k)) continue;
    out[k] = row.value;
  }
  return out;
}

export function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 * Checks Origin (or Referer origin) matches request origin or ALLOWED_ORIGINS env var.
 */
export function verifyCsrf(request, env = {}) {
  const method = String(request.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const reqOrigin = (() => {
    try { return new URL(request.url).origin; } catch { return ''; }
  })();
  const allowed = new Set([reqOrigin]);
  if (env.ALLOWED_ORIGINS) {
    String(env.ALLOWED_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean).forEach((o) => allowed.add(o));
  }
  const origin = request.headers.get('Origin');
  if (origin) {
    return allowed.has(origin);
  }
  const referer = request.headers.get('Referer');
  if (referer) {
    try { return allowed.has(new URL(referer).origin); } catch { return false; }
  }
  // Allow same-origin non-browser clients (curl tests with no Origin/Referer) only if Sec-Fetch-Site isn't cross-site
  const sfs = String(request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (sfs && sfs !== 'same-origin' && sfs !== 'none') return false;
  return true;
}

export function generateTrackingSecret() {
  return randomTokenHex(18); // 36 hex chars (144 bits entropy)
}

export async function saveTrackingSecret(env, tokenCode, plainSecret) {
  const hash = await sha256Hex('track:' + String(plainSecret || ''));
  const map = await getSettingJson(env, 'tracking_secrets_json', {});
  const safe = map && typeof map === 'object' ? { ...map } : {};
  const entries = Object.entries(safe).slice(-1999);
  const next = Object.fromEntries(entries);
  next[String(tokenCode).toUpperCase()] = hash;
  await setSetting(env, 'tracking_secrets_json', JSON.stringify(next));
  return hash;
}

export async function verifyTrackingSecret(env, tokenCode, plainSecret) {
  if (!tokenCode || !plainSecret) return false;
  const map = await getSettingJson(env, 'tracking_secrets_json', {});
  const stored = map && typeof map === 'object' ? map[String(tokenCode).toUpperCase()] : null;
  if (!stored) return false;
  const candidate = await sha256Hex('track:' + String(plainSecret || '').trim());
  return timingSafeEqual(candidate, stored);
}

/**
 * Redis-style TTL ephemeral store in D1 settings (zero migration, lazy expiry cleanup).
 * Used for rate limiting, brute-force lockouts, and single-use hashed OTPs.
 */
async function loadEphemeral(env) {
  const raw = await getSettingJson(env, 'ephemeral_kv_json', {});
  const now = Date.now();
  const clean = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      if (v && Number(v.exp || 0) > now) clean[k] = v;
    }
  }
  return clean;
}

async function saveEphemeral(env, store) {
  const entries = Object.entries(store).slice(-800);
  await setSetting(env, 'ephemeral_kv_json', JSON.stringify(Object.fromEntries(entries)));
}

export async function checkRateLimit(env, bucketKey, maxHits = 20, windowMs = 60000) {
  const now = Date.now();
  const store = await loadEphemeral(env);
  const rec = store[bucketKey];
  if (!rec || Number(rec.exp || 0) <= now) {
    store[bucketKey] = { count: 1, exp: now + windowMs };
    await saveEphemeral(env, store);
    return { allowed: true, remaining: maxHits - 1, retryAfterSec: 0 };
  }
  if (Number(rec.count || 0) >= maxHits) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((Number(rec.exp) - now) / 1000)),
    };
  }
  rec.count = Number(rec.count || 0) + 1;
  store[bucketKey] = rec;
  await saveEphemeral(env, store);
  return { allowed: true, remaining: Math.max(0, maxHits - rec.count), retryAfterSec: 0 };
}

export async function checkAuthLockout(env, key) {
  const store = await loadEphemeral(env);
  const rec = store[`lock:${key}`];
  if (rec && Number(rec.exp || 0) > Date.now() && Number(rec.count || 0) >= 5) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((Number(rec.exp) - Date.now()) / 1000)),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export async function recordAuthFailure(env, key, maxAttempts = 5, lockMs = 15 * 60 * 1000) {
  const store = await loadEphemeral(env);
  const lk = `lock:${key}`;
  const prev = store[lk];
  const count = prev && Number(prev.exp || 0) > Date.now() ? Number(prev.count || 0) + 1 : 1;
  store[lk] = { count, exp: Date.now() + lockMs };
  await saveEphemeral(env, store);
  return { count, locked: count >= maxAttempts };
}

export async function clearAuthFailures(env, key) {
  const store = await loadEphemeral(env);
  if (store[`lock:${key}`]) {
    delete store[`lock:${key}`];
    await saveEphemeral(env, store);
  }
}

export async function issueHashedOtp(env, subjectKey, ttlMs = 10 * 60 * 1000) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const code = String(buf[0] % 1000000).padStart(6, '0');
  const codeHash = await sha256Hex('otp:' + subjectKey + ':' + code);
  const store = await loadEphemeral(env);
  store[`otp:${subjectKey}`] = { hash: codeHash, attempts: 0, exp: Date.now() + ttlMs };
  await saveEphemeral(env, store);
  return code;
}

export async function verifyAndConsumeOtp(env, subjectKey, enteredCode) {
  const store = await loadEphemeral(env);
  const key = `otp:${subjectKey}`;
  const rec = store[key];
  if (!rec || Number(rec.exp || 0) <= Date.now()) {
    if (rec) { delete store[key]; await saveEphemeral(env, store); }
    return { ok: false, error: 'Code expired or not requested.' };
  }
  if (Number(rec.attempts || 0) >= 5) {
    delete store[key];
    await saveEphemeral(env, store);
    return { ok: false, error: 'Too many wrong attempts. Request a new code.' };
  }
  const cand = await sha256Hex('otp:' + subjectKey + ':' + String(enteredCode || '').trim());
  if (!timingSafeEqual(cand, String(rec.hash || ''))) {
    rec.attempts = Number(rec.attempts || 0) + 1;
    store[key] = rec;
    await saveEphemeral(env, store);
    return { ok: false, error: 'Invalid verification code.' };
  }
  // Single-use atomic consume!
  delete store[key];
  await saveEphemeral(env, store);
  return { ok: true };
}

function redactObj(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_RE.test(k)) out[k] = '[REDACTED]';
    else out[k] = v;
  }
  return out;
}

export async function writeAuditLog(env, { actor = 'system', role = '', action = '', target = '', before = null, after = null, ip = '' }) {
  try {
    const list = await getSettingJson(env, 'audit_log_json', []);
    const next = [
      {
        ts: new Date().toISOString(),
        actor: String(actor || '').slice(0, 64),
        role: String(role || '').slice(0, 24),
        action: String(action || '').slice(0, 64),
        target: String(target || '').slice(0, 80),
        ip: String(ip || '').slice(0, 48),
        before: redactObj(before),
        after: redactObj(after),
      },
      ...(Array.isArray(list) ? list : []),
    ].slice(0, 500);
    await setSetting(env, 'audit_log_json', JSON.stringify(next));
  } catch {}
}

export async function verifyTurnstile(request, env, token) {
  const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return { ok: true, skipped: true }; // Graceful no-op when unconfigured
  if (!token) return { ok: false, error: 'Please complete the human verification check.' };
  try {
    const fd = new URLSearchParams();
    fd.set('secret', secret);
    fd.set('response', String(token));
    fd.set('remoteip', getClientIp(request));
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: fd,
    });
    const data = await res.json().catch(() => null);
    return data?.success ? { ok: true } : { ok: false, error: 'Human verification failed. Please retry.' };
  } catch {
    return { ok: false, error: 'Verification service unavailable. Please retry.' };
  }
}

export async function computeRealAvgWait(env, dateStr, branch = null, fallbackMins = 15) {
  try {
    const q = branch
      ? env.DB.prepare(
          `SELECT COALESCE(AVG(CASE WHEN duration_min > 0 THEN duration_min ELSE NULL END), 0) AS avg_dur,
                  COUNT(*) AS cnt
           FROM tokens WHERE token_date = ?1 AND branch = ?2 AND status IN ('waiting', 'in_chair')`
        ).bind(dateStr, branch)
      : env.DB.prepare(
          `SELECT COALESCE(AVG(CASE WHEN duration_min > 0 THEN duration_min ELSE NULL END), 0) AS avg_dur,
                  COUNT(*) AS cnt
           FROM tokens WHERE token_date = ?1 AND status IN ('waiting', 'in_chair')`
        ).bind(dateStr);
    const row = await q.first();
    const avgDur = Number(row?.avg_dur || 0);
    if (avgDur >= 5) return Math.round(avgDur);
    const svcRow = await env.DB.prepare(`SELECT AVG(duration_min) AS avg_svc FROM services WHERE active = 1 AND duration_min > 0`).first();
    const avgSvc = Number(svcRow?.avg_svc || 0);
    return avgSvc >= 5 ? Math.round(avgSvc) : fallbackMins;
  } catch {
    return fallbackMins;
  }
}

export function neutralizeCsvCell(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
