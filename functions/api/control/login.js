import {
  jsonResponse,
  timingSafeEqual,
  verifyPassword,
  getSettingJson,
  setSetting,
  randomTokenHex,
  sha256Hex,
  makeSessionCookie,
} from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 database binding missing' }, 500);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  const scope = b.scope === 'control1' || b.scope === 'control2' ? b.scope : 'owner';

  // Reception Desk Login (requires BOTH Staff ID + Password)
  if (scope === 'control1' || scope === 'control2') {
    const username = String(b.username || '').trim();
    const password = String(b.password || '');
    if (!username || !password) {
      return jsonResponse({ error: 'Both Reception ID and Password are required.' }, 400);
    }
    const key = scope === 'control2' ? 'staff_control2_json' : 'staff_control1_json';
    const staff = await getSettingJson(env, key, null);
    if (!staff || !staff.password_hash || !staff.username) {
      return jsonResponse(
        { error: 'This reception desk login is not configured yet. Set its ID & password in /control (Owner Panel).' },
        403
      );
    }
    if (!timingSafeEqual(username.toLowerCase(), String(staff.username).toLowerCase())) {
      return jsonResponse({ error: 'Incorrect Reception ID or Password.' }, 401);
    }
    const ok = await verifyPassword(password, staff.password_hash);
    if (!ok) {
      return jsonResponse({ error: 'Incorrect Reception ID or Password.' }, 401);
    }

    const rawTok = randomTokenHex(32);
    const tokenHash = await sha256Hex(rawTok);
    const branch = scope === 'control2' ? 'Model Town' : 'DHA Phase 5';
    const nowMs = Date.now();
    const sessions = await getSettingJson(env, 'staff_sessions_json', []);
    const active = (Array.isArray(sessions) ? sessions : []).filter((s) => s && Number(s.expires_ms || 0) > nowMs).slice(-40);
    active.push({
      token_hash: tokenHash,
      scope,
      branch,
      username: staff.username,
      expires_ms: nowMs + 86400 * 1000,
    });
    await setSetting(env, 'staff_sessions_json', JSON.stringify(active));

    return jsonResponse(
      { ok: true, role: 'reception', scope, branch, username: staff.username },
      200,
      { 'Set-Cookie': makeSessionCookie('dwa_admin', rawTok, 86400) }
    );
  }

  // Owner Login (/control)
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) {
    return jsonResponse({ error: 'ADMIN_PASSWORD is not configured in Cloudflare Environment Variables.' }, 500);
  }
  const entered = String(b.password || '');
  if (!entered || !timingSafeEqual(entered, expected)) {
    return jsonResponse({ error: 'Incorrect owner password.' }, 401);
  }
  const rawTok = randomTokenHex(32);
  await env.DB.prepare(
    `INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?1, datetime('now', '+24 hours'))`
  ).bind(await sha256Hex(rawTok)).run();
  return jsonResponse({ ok: true, role: 'owner' }, 200, {
    'Set-Cookie': makeSessionCookie('dwa_admin', rawTok, 86400),
  });
}
