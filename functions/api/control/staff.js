import {
  jsonResponse,
  requireOwner,
  verifyCsrf,
  getSettingJson,
  setSetting,
  hashPassword,
  isValidEmail,
  sha256Hex,
  writeAuditLog,
  getClientIp,
} from '../../_lib/security.js';

function sanitizeStaff(raw) {
  return {
    username: raw?.username || '',
    has_password: Boolean(raw?.password_hash),
    otp_email: raw?.otp_email || '',
    updated_at: raw?.updated_at || '',
  };
}

async function revokeScopeSessions(env, scope) {
  const sessions = await getSettingJson(env, 'staff_sessions_json', []);
  const filtered = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.scope !== scope);
  await setSetting(env, 'staff_sessions_json', JSON.stringify(filtered));
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!(await requireOwner(request, env))) return jsonResponse({ error: 'Owner access required.' }, 403);
  const [c1, c2, ownerOtpRow, sessions] = await Promise.all([
    getSettingJson(env, 'staff_control1_json', null),
    getSettingJson(env, 'staff_control2_json', null),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'owner_otp_email'`).first(),
    getSettingJson(env, 'staff_sessions_json', []),
  ]);
  const nowMs = Date.now();
  const active = (Array.isArray(sessions) ? sessions : []).filter((s) => s && Number(s.expires_ms || 0) > nowMs);
  return jsonResponse({
    owner_otp_email: ownerOtpRow?.value || '',
    control1: { ...sanitizeStaff(c1), active_sessions: active.filter((s) => s.scope === 'control1').length },
    control2: { ...sanitizeStaff(c2), active_sessions: active.filter((s) => s.scope === 'control2').length },
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);
  const sess = await requireOwner(request, env);
  if (!sess) return jsonResponse({ error: 'Owner access required.' }, 403);
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }
  const ip = getClientIp(request);

  if (b.action === 'force_rotate_all') {
    await env.DB.prepare(`DELETE FROM admin_sessions`).run().catch(() => {});
    await setSetting(env, 'staff_sessions_json', '[]');
    for (const k of ['staff_control1_json', 'staff_control2_json']) {
      const existing = await getSettingJson(env, k, null);
      if (existing) {
        existing.auth_version = Date.now();
        existing.require_password_reset = true;
        await setSetting(env, k, JSON.stringify(existing));
      }
    }
    if (env.ADMIN_PASSWORD) {
      const fp = (await sha256Hex('owner_fp:' + env.ADMIN_PASSWORD)).slice(0, 24);
      await setSetting(env, 'owner_auth_fp', fp);
    }
    await writeAuditLog(env, { actor: sess.username || 'Owner', role: 'owner', action: 'security.force_rotate_all', target: 'all_sessions', ip });
    return jsonResponse({ ok: true, message: 'All owner and staff sessions invalidated. Please sign in again and reset staff passwords.' });
  }

  if (b.action === 'save_owner_otp') {
    const email = String(b.otp_email || '').trim().toLowerCase();
    if (email && !isValidEmail(email)) return jsonResponse({ error: 'Valid email address required.' }, 400);
    await setSetting(env, 'owner_otp_email', email);
    await writeAuditLog(env, { actor: sess.username || 'Owner', role: 'owner', action: 'staff.owner_otp_update', target: 'owner_otp_email', ip });
    return jsonResponse({ ok: true, owner_otp_email: email });
  }

  if (b.action === 'revoke_sessions') {
    const scope = b.scope === 'control2' ? 'control2' : 'control1';
    const key = scope === 'control2' ? 'staff_control2_json' : 'staff_control1_json';
    const existing = await getSettingJson(env, key, null);
    if (existing) {
      existing.auth_version = Date.now();
      existing.updated_at = new Date().toISOString();
      await setSetting(env, key, JSON.stringify(existing));
    }
    await revokeScopeSessions(env, scope);
    await writeAuditLog(env, { actor: sess.username || 'Owner', role: 'owner', action: 'staff.revoke_sessions', target: scope, ip });
    return jsonResponse({ ok: true, scope, message: `All active sessions revoked for ${scope}.` });
  }

  if (b.action === 'save_staff') {
    const scope = b.scope === 'control2' ? 'control2' : 'control1';
    const key = scope === 'control2' ? 'staff_control2_json' : 'staff_control1_json';
    const existing = (await getSettingJson(env, key, null)) || {};
    const username = String(b.username || '').trim();
    const password = String(b.password || '');
    const otpEmail = String(b.otp_email || '').trim().toLowerCase();

    if (!username || username.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
      return jsonResponse({ error: 'Staff ID must be 3+ chars (letters, numbers, dot, underscore, hyphen).' }, 400);
    }
    if (otpEmail && !isValidEmail(otpEmail)) return jsonResponse({ error: 'Valid email address required.' }, 400);

    const usernameChanged = String(existing.username || '').trim().toLowerCase() !== username.toLowerCase();
    let passwordHash = existing.password_hash || '';
    let passwordChanged = false;
    if (password) {
      if (password.length < 10) return jsonResponse({ error: 'Staff password must be at least 10 characters.' }, 400);
      passwordHash = await hashPassword(password);
      passwordChanged = true;
    } else if (!passwordHash) {
      return jsonResponse({ error: 'Initial password (10+ chars) is required.' }, 400);
    }

    const credentialsChanged = passwordChanged || usernameChanged;
    const updated = {
      username,
      password_hash: passwordHash,
      otp_email: otpEmail,
      branch: scope === 'control2' ? 'Model Town' : 'DHA Phase 5',
      auth_version: credentialsChanged ? Date.now() : Number(existing.auth_version || 0),
      require_password_reset: false,
      updated_at: new Date().toISOString(),
    };
    await setSetting(env, key, JSON.stringify(updated));
    if (credentialsChanged) await revokeScopeSessions(env, scope);

    await writeAuditLog(env, {
      actor: sess.username || 'Owner',
      role: 'owner',
      action: 'staff.update',
      target: scope,
      after: { username, password_changed: passwordChanged, sessions_revoked: credentialsChanged },
      ip,
    });

    return jsonResponse({
      ok: true,
      scope,
      revoked: credentialsChanged,
      staff: { ...sanitizeStaff(updated), active_sessions: credentialsChanged ? 0 : undefined },
      message: credentialsChanged ? 'Credentials updated — all old sessions signed out.' : 'Staff details saved.',
    });
  }

  return jsonResponse({ error: 'Unknown action.' }, 400);
}
