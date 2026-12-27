// Feature-flagged notifications abstraction (Resend Email, Twilio SMS, WhatsApp Cloud API).
// Gracefully no-ops when provider env keys are absent so the app runs cleanly at $0 cost.

export async function sendEmail(env, { to, subject, html, text }) {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  const from = String(env.EMAIL_FROM || '').trim();
  if (!apiKey || !from || !to) return { ok: true, skipped: true };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, error: 'email_send_failed' };
  }
}

export async function sendSms(env, { to, body }) {
  const sid = String(env.TWILIO_ACCOUNT_SID || '').trim();
  const token = String(env.TWILIO_AUTH_TOKEN || '').trim();
  const from = String(env.TWILIO_FROM_NUMBER || '').trim();
  if (!sid || !token || !from || !to) return { ok: true, skipped: true };
  try {
    const auth = btoa(`${sid}:${token}`);
    const fd = new URLSearchParams({ To: to, From: from, Body: body });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}` },
      body: fd,
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, error: 'sms_send_failed' };
  }
}

export async function sendBookingConfirmation(env, { email, phone, tokenCode, branch, date, trackingUrl }) {
  const msg = `Your token ${tokenCode} for ${branch} on ${date} is confirmed. Track live: ${trackingUrl}`;
  await Promise.allSettled([
    email ? sendEmail(env, { to: email, subject: `Token Confirmed: ${tokenCode}`, text: msg, html: `<p>${msg}</p>` }) : Promise.resolve(),
    phone ? sendSms(env, { to: `+${String(phone).replace(/^\+/, '')}`, body: msg }) : Promise.resolve(),
  ]);
}

export async function sendTurnNearReminder(env, { email, phone, tokenCode, branch }) {
  const msg = `Your turn is near for token ${tokenCode} at ${branch}. Please proceed to reception.`;
  await Promise.allSettled([
    email ? sendEmail(env, { to: email, subject: `Your Turn Is Near: ${tokenCode}`, text: msg, html: `<p>${msg}</p>` }) : Promise.resolve(),
    phone ? sendSms(env, { to: `+${String(phone).replace(/^\+/, '')}`, body: msg }) : Promise.resolve(),
  ]);
}

export async function sendCancellationNotice(env, { email, phone, tokenCode, branch, date }) {
  const msg = `Your token ${tokenCode} (${branch}, ${date}) has been cancelled. Book again anytime.`;
  await Promise.allSettled([
    email ? sendEmail(env, { to: email, subject: `Token Cancelled: ${tokenCode}`, text: msg, html: `<p>${msg}</p>` }) : Promise.resolve(),
    phone ? sendSms(env, { to: `+${String(phone).replace(/^\+/, '')}`, body: msg }) : Promise.resolve(),
  ]);
}
