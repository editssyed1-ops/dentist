import {
  jsonResponse,
  requireOwner,
  getSettingJson,
  setSetting,
  hashPassword,
  isValidEmail,
} from '../../_lib/security.js';

function sanitizeStaff(raw) {
  return {
    username: raw?.username || '',
    has_password: Boolean(raw?.password_hash),
    otp_email: raw?.otp_email || '',
    updated_at: raw?.updated_at || '',
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  const [c1, c2, ownerOtpRow] = await Promise.all([
    getSettingJson(env, 'staff_control1_json', null),
    getSettingJson(env, 'staff_control2_json', null),
    env.DB.prepare(`SELECT value FROM settings WHERE key = 'owner_otp_email'`).first(),
  ]);
  return jsonResponse({
    owner_otp_email: ownerOtpRow?.value || '',
    control1: sanitizeStaff(c1),
    control2: sanitizeStaff(c2),
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'D1 binding missing' }, 500);
  if (!(await requireOwner(request, env))) {
    return jsonResponse({ error: 'Owner access required.' }, 403);
  }
  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

  if (b.action === 'save_owner_otp') {
    const email = String(b.otp_email || '').trim().toLowerCase();
    if (email && !isValidEmail(email)) {
      return jsonResponse({ error: 'Please enter a valid Gmail / email address.' }, 400);
    }
    await setSetting(env, 'owner_otp_email', email);
    return jsonResponse({ ok: true, owner_otp_email: email });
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
    if (otpEmail && !isValidEmail(otpEmail)) {
      return jsonResponse({ error: 'Please enter a valid Gmail / email address.' }, 400);
    }

    let passwordHash = existing.password_hash || '';
    let passwordChanged = false;
    if (password) {
      if (password.length < 6) {
        return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400);
      }
      passwordHash = await hashPassword(password);
      passwordChanged = true;
    } else if (!passwordHash) {
      return jsonResponse({ error: 'Initial password (6+ chars) is required for this reception desk.' }, 400);
    }

    const updated = {
      username,
      password_hash: passwordHash,
      otp_email: otpEmail,
      branch: scope === 'control2' ? 'Model Town' : 'DHA Phase 5',
      updated_at: new Date().toISOString(),
    };
    await setSetting(env, key, JSON.stringify(updated));

    // Immediately revoke all old sessions for this scope when password changes
    if (passwordChanged) {
      const sessions = await getSettingJson(env, 'staff_sessions_json', []);
      const filtered = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.scope !== scope);
      await setSetting(env, 'staff_sessions_json', JSON.stringify(filtered));
    }

    return jsonResponse({
      ok: true,
      scope,
      staff: sanitizeStaff(updated),
      message: passwordChanged
        ? `${scope === 'control1' ? 'DHA Reception' : 'Model Town Desk'} ID & password updated (old sessions signed out).`
        : `${scope === 'control1' ? 'DHA Reception' : 'Model Town Desk'} details saved.`,
    });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
}
