import {
  jsonResponse,
  requireOwner,
  verifyCsrf,
  normalizePkPhone,
  writeAuditLog,
  getClientIp,
} from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  if (!verifyCsrf(request, env)) return jsonResponse({ error: 'Cross-site request blocked.' }, 403);
  const sess = await requireOwner(request, env);
  if (!sess) return jsonResponse({ error: 'Owner access required.' }, 403);

  let b;
  try { b = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON.' }, 400); }
  const phone = normalizePkPhone(b.phone);
  if (!phone) return jsonResponse({ error: 'Valid patient phone required.' }, 400);

  if (b.action === 'anonymize_patient') {
    const anonPhone = `deleted_${Date.now()}`;
    const patient = await env.DB.prepare(`SELECT id FROM patients WHERE phone = ?1`).bind(phone).first();
    if (!patient) return jsonResponse({ error: 'Patient not found.' }, 404);
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM patient_sessions WHERE patient_id = ?1`).bind(patient.id),
      env.DB.prepare(`UPDATE patients SET full_name='Deleted Patient', phone=?1, email=NULL, password_hash=NULL, is_registered=0, updated_at=datetime('now') WHERE id=?2`).bind(anonPhone, patient.id),
      env.DB.prepare(`UPDATE tokens SET patient_name='Deleted Patient', patient_phone=?1, notes='', updated_at=datetime('now') WHERE patient_id=?2`).bind(anonPhone, patient.id),
    ]);
    await writeAuditLog(env, {
      actor: sess.username || 'Owner',
      role: 'owner',
      action: 'privacy.anonymize_patient',
      target: `patient:${patient.id}`,
      ip: getClientIp(request),
    });
    return jsonResponse({ ok: true, message: 'Patient personal data anonymized and sessions revoked.' });
  }

  return jsonResponse({ error: 'Unknown action.' }, 400);
}
