import {
  jsonResponse,
  requireOwner,
  neutralizeCsvCell,
  writeAuditLog,
  getClientIp,
} from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return jsonResponse({ error: 'Service temporarily unavailable.' }, 500);
  const sess = await requireOwner(request, env);
  if (!sess) return jsonResponse({ error: 'Owner access required.' }, 403);

  const url = new URL(request.url);
  const format = String(url.searchParams.get('format') || 'csv').toLowerCase();

  const { results } = await env.DB.prepare(
    `SELECT token_code, token_date, branch, source, status, patient_name, patient_phone, doctor_name, service_name, assigned_time, duration_min, fee_pkr, paid_amount_pkr, payment_status
     FROM tokens ORDER BY token_date DESC, seq_number ASC LIMIT 2000`
  ).all();
  const rows = results || [];

  await writeAuditLog(env, {
    actor: sess.username || 'Owner',
    role: 'owner',
    action: `export.${format}`,
    target: `${rows.length}_rows`,
    ip: getClientIp(request),
  });

  if (format === 'ical' || format === 'ics') {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ClinicQueue//Appointments//EN',
      'CALSCALE:GREGORIAN',
    ];
    for (const r of rows) {
      if (!r.token_date || r.status === 'cancelled') continue;
      const d = String(r.token_date).replace(/-/g, '');
      const t = String(r.assigned_time || '09:00').replace(':', '') + '00';
      lines.push(
        'BEGIN:VEVENT',
        `UID:${r.token_code.replace(/\s+/g, '-')}-${d}@clinicqueue`,
        `DTSTART:${d}T${t}`,
        `SUMMARY:${String(r.token_code || '').replace(/[\r\n,;]/g, ' ')} - ${String(r.service_name || 'Visit').replace(/[\r\n,;]/g, ' ')}`,
        `LOCATION:${String(r.branch || '').replace(/[\r\n,;]/g, ' ')}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return new Response(lines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="appointments.ics"',
        'Cache-Control': 'no-store',
      },
    });
  }

  const header = [
    'token_code', 'token_date', 'branch', 'source', 'status',
    'patient_name', 'patient_phone', 'doctor_name', 'service_name',
    'assigned_time', 'duration_min', 'fee_pkr', 'paid_amount_pkr', 'payment_status',
  ];
  const csvLines = [header.join(',')];
  for (const r of rows) {
    csvLines.push(header.map((k) => neutralizeCsvCell(r[k])).join(','));
  }
  return new Response(csvLines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="clinic-tokens-export.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
