const env = require('../config/env');

/**
 * Outgoing email. MAIL_MODE=log (development) prints the message to the
 * server console instead of sending it; MAIL_MODE=resend sends through
 * Resend's HTTP API. Swap in another provider here; callers only use send().
 */
async function send({ to, subject, text, html }) {
  if (env.MAIL_MODE === 'log') {
    if (env.NODE_ENV !== 'test') console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n${text}\n`);
    return { id: 'logged' };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Mail provider returned ${res.status}`);
  return res.json();
}

module.exports = { send };
