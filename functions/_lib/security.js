// Shared helpers for DWA Lahore Cloudflare Pages Functions
// Zero external dependencies — uses native Web Crypto API.

export const BRANCH_HOURS = {
  'DHA Phase 5': { openMin: 11 * 60, closeMin: 19 * 60, label: '11:00 AM - 7:00 PM' },
  'Model Town': { openMin: 16 * 60, closeMin: 21 * 60, label: '4:00 PM - 9:00 PM' },
};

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

export function getPktDateString(dateObj = new Date()) {
  const pkt = new Date(dateObj.getTime() + 5 * 60 * 60 * 1000);
  return pkt.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function formatTokenPrefix(dateStr) {
  const parts = String(dateStr || getPktDateString()).split('-');
  if (parts.length !== 3) return '25-12';
  return `${parts[2]}-${parts[1]}`;
}

export function formatTokenCode(dateStr, seq) {
  return `DL ${formatTokenPrefix(dateStr)}-${String(seq).padStart(3, '0')}`;
}

export function timeToMins(hhmm) {
  if (!hhmm || !String(hhmm).includes(':')) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function minsToTime(totalMins) {
  const h = Math.floor(totalMins / 60) % 24;
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function normalizePkPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92') && digits.length >= 12) return digits.slice(0, 12);
  if (digits.startsWith('03') && digits.length === 11) return '92' + digits.slice(1);
  if (digits.startsWith('3') && digits.length === 10) return '92' + digits;
  return digits;
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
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

export async function requireAdmin(request, env) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies.dwa_admin;
  if (!token) return false;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT token_hash FROM admin_sessions WHERE token_hash = ?1 AND expires_at > datetime('now')`
  ).bind(tokenHash).first();
  return !!row;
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
    await env.DB.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('queue_version', ?1, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    ).bind(String(Date.now())).run();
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
  if (targetUrl && targetUrl.startsWith('https://')) {
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadJson,
      });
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
  const tokenDate = dateStr || getPktDateString();
  const src = source === 'walk_in' ? 'walk_in' : 'online';
  const nowMs = Date.now();
  const cleanBranch = branch === 'Model Town' ? 'Model Town' : 'DHA Phase 5';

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
  ).bind(normPhone, name, email || null, passwordHash || null, isRegistered ? 1 : 0).run();

  const patient = await env.DB.prepare(`SELECT id FROM patients WHERE phone = ?1`).bind(normPhone).first();

  let doctorName = 'First Available';
  if (doctorId) {
    const d = await env.DB.prepare(`SELECT name FROM doctors WHERE id = ?1`).bind(Number(doctorId)).first();
    if (d) doctorName = d.name;
  }
  let serviceName = 'Consultation';
  if (serviceId) {
    const s = await env.DB.prepare(`SELECT name FROM services WHERE id = ?1`).bind(Number(serviceId)).first();
    if (s) serviceName = s.name;
  }

  // Atomic retry loop to enforce UNIQUE(token_date, seq_number)
  let tokenCode = '';
  let seq = 1;
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await env.DB.prepare(
      `SELECT COALESCE(MAX(seq_number), 0) AS max_seq FROM tokens WHERE token_date = ?1`
    ).bind(tokenDate).first();
    seq = Number(row?.max_seq || 0) + 1;
    tokenCode = formatTokenCode(tokenDate, seq);
    try {
      await env.DB.prepare(
        `INSERT INTO tokens
          (token_code, token_date, seq_number, patient_id, patient_phone, patient_name,
           doctor_id, doctor_name, service_id, service_name, branch, source, status, notes, created_epoch_ms)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'waiting',?13,?14)`
      ).bind(
        tokenCode, tokenDate, seq, patient.id, normPhone, name,
        doctorId ? Number(doctorId) : null, doctorName,
        serviceId ? Number(serviceId) : null, serviceName,
        cleanBranch, src, notes || '', nowMs
      ).run();
      break;
    } catch (err) {
      if (attempt === 5) throw err;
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
    patient_name: name,
    patient_phone: normPhone,
    doctor_name: doctorName,
    service_name: serviceName,
    branch: cleanBranch,
    source: src,
    status: 'waiting',
  };
  if (context && context.waitUntil) {
    context.waitUntil(fireWebhook(env, 'token.created', tokenCode, created));
  }
  return created;
}
