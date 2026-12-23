import { config } from '../config.js';

type SendArgs = { to: string; subject: string; html: string; text: string };

export type SendResult = { id: string };

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export const mailerConfigured = () => Boolean(config.RESEND_API_KEY);

export async function sendMail(args: SendArgs): Promise<SendResult> {
  if (!config.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is not set, so nothing can be sent');
  }
  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: config.MAIL_FROM, to: [args.to], subject: args.subject, html: args.html, text: args.text }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok || !body.id) {
    throw new Error(`Resend rejected the message (${res.status}): ${body.message ?? body.name ?? 'unknown error'}`);
  }
  return { id: body.id };
}
