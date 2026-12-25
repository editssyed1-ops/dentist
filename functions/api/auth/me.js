import { jsonResponse, getAuthenticatedPatient } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  const patient = await getAuthenticatedPatient(request, env);
  if (!patient) return jsonResponse({ authenticated: false }, 401);

  const tokensRes = await env.DB.prepare(
    `SELECT token_code, token_date, doctor_name, service_name, branch, source, status, created_at
     FROM tokens WHERE patient_id = ?1 ORDER BY token_date DESC, seq_number DESC LIMIT 50`
  ).bind(patient.id).all();

  return jsonResponse({ authenticated: true, patient, tokens: tokensRes.results || [] });
}
