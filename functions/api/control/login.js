import {
  jsonResponse,
  timingSafeEqual,
  verifyPassword,
  getSettingJson,
  setSetting,
  randomTokenHex,
  sha256Hex,
  makeSessionCookie,
  clearSessionCookie,
  cookieNameForScope,
  verifyCsrf,
  checkAuthLockout,
  recordAuthFailure,
  clearAuthFailures,
  getClientIp,
  writeAuditLog,
} from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);

  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }

  const scope = b.scope === 'control1' || b.scope === 'control2' ? b.scope : 'owner';
  const ip = getClientIp(request);

  if (scope === 'control1' || scope === 'control2') {
    const username = String(b.username || '').trim();
    const password = String(b.password || '');
    if (!username || !password) {
      return jsonResponse({ error: 'Both Reception ID and Password are required.' }, 400);
    }
    const lockKey = `${scope}:${ip}:${username.toLowerCase().slice(0, 32)}`;
    const lock = await checkAuthLockout(env, lockKey);
    if (lock.locked) {
      return jsonResponse({ error: `Too many failed attempts. Locked for ${Math.ceil(lock.retryAfterSec / 60)} min.` }, 429);
    }

    const key = scope === 'control2' ? 'staff_control2_json' : 'staff_control1_json';
    const staff = await getSettingJson(env, key, null);
    if (!staff || !staff.password_hash || !staff.username) {
      return jsonResponse({ error: 'Reception login is not configured.' }, 403);
    }
    const idOk = timingSafeEqual(username.toLowerCase(), String(staff.username).trim().toLowerCase());
    const pwOk = await verifyPassword(password, staff.password_hash);
    if (!idOk || !pwOk) {
      await recordAuthFailure(env, lockKey, 5, 15 * 60 * 1000);
      await writeAuditLog(env, { actor: username, role: 'reception', action: 'login.failed', target: scope, ip });
      return jsonResponse({ error: 'Invalid credentials.' }, 401);
    }

    await clearAuthFailures(env, lockKey);
    const rawTok = randomTokenHex(32);
    const tokenHash = await sha256Hex(rawTok);
    const branch = scope === 'control2' ? 'Model Town' : 'DHA Phase 5';
    const nowMs = Date.now();
    const sessions = await getSettingJson(env, 'staff_sessions_json', []);
    const active = (Array.isArray(sessions) ? sessions : [])
      .filter((s) => s && Number(s.expires_ms || 0) > nowMs)
      .slice(-40);
    active.push({
      token_hash: tokenHash,
      scope,
      branch,
      username: staff.username,
      auth_version: Number(staff.auth_version || 0),
      expires_ms: nowMs + 86400 * 1000,
    });
    await setSetting(env, 'staff_sessions_json', JSON.stringify(active));
    await writeAuditLog(env, { actor: staff.username, role: 'reception', action: 'login.success', target: scope, ip });

    const headers = new Headers();
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.append('Set-Cookie', makeSessionCookie(cookieNameForScope(scope), rawTok, 86400));
    headers.append('Set-Cookie', clearSessionCookie('dwa_admin'));
    return new Response(
      JSON.stringify({ ok: true, role: 'reception', scope, branch, username: staff.username }),
      { status: 200, headers }
    );
  }

  // Owner login
  const lockKey = `owner:${ip}`;
  const lock = await checkAuthLockout(env, lockKey);
  if (lock.locked) {
    return jsonResponse({ error: `Too many failed attempts. Locked for ${Math.ceil(lock.retryAfterSec / 60)} min.` }, 429);
  }
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) {
    return jsonResponse({ error: 'Owner authentication is not configured.' }, 500);
  }
  const entered = String(b.password || '');
  if (!entered || !timingSafeEqual(entered, expected)) {
    await recordAuthFailure(env, lockKey, 5, 15 * 60 * 1000);
    await writeAuditLog(env, { actor: 'owner', role: 'owner', action: 'login.failed', target: 'owner', ip });
    return jsonResponse({ error: 'Invalid credentials.' }, 401);
  }

  await clearAuthFailures(env, lockKey);
  const currentFp = (await sha256Hex('owner_fp:' + expected)).slice(0, 24);
  const fpRow = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'owner_auth_fp'`).first();
  if (!fpRow?.value || fpRow.value !== currentFp) {
    await env.DB.prepare(`DELETE FROM admin_sessions`).run().catch(() => {});
    await setSetting(env, 'owner_auth_fp', currentFp);
  }

  const rawTok = randomTokenHex(32);
  await env.DB.prepare(
    `INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?1, datetime('now', '+24 hours'))`
  ).bind(await sha256Hex(rawTok)).run();
  await writeAuditLog(env, { actor: 'Owner', role: 'owner', action: 'login.success', target: 'owner', ip });

  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.append('Set-Cookie', makeSessionCookie('dwa_owner', rawTok, 86400));
  headers.append('Set-Cookie', clearSessionCookie('dwa_admin'));
  return new Response(JSON.stringify({ ok: true, role: 'owner', scope: 'owner' }), { status: 200, headers });
}
