import { jsonResponse } from '../_lib/security.js';

export async function onRequestGet({ env }) {
  const dbOk = Boolean(env.DB);
  return jsonResponse({ status: dbOk ? 'ok' : 'degraded', ts: Date.now() }, dbOk ? 200 : 503);
}
