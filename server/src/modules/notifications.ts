import { prisma } from '../db.js';
import { config } from '../config.js';
import { mailerConfigured, sendMail } from '../lib/mail.js';
import { shopDateOf } from '../lib/time.js';

type Payload = {
  reference?: string;
  startsAt?: string;
  service?: string;
  total?: string;
  customerName?: string;
  name?: string;
  email?: string;
  phone?: string;
  link?: string;
  minutes?: number;
  when?: string;
  offers?: { title: string; code: string; ends: string }[];
};

const money = (v?: string) => (v ? `${Number(v).toFixed(2)} EGP` : '');

function buildMessage(template: string, payload: Payload, fallbackName: string) {
  const when = payload.startsAt ? shopDateOf(new Date(payload.startsAt)).toFormat('cccc d LLLL, HH:mm') : 'your appointment';
  const ref = payload.reference ?? '';
  if (template === 'booking_confirmed') {
    const subject = `Booking ${ref} confirmed for ${when}`;
    const text = [
      `Hello ${payload.customerName ?? fallbackName},`,
      '',
      `Your chair is booked: ${payload.service ?? 'appointment'} on ${when}.`,
      `Reference ${ref}. Price ${money(payload.total)}. Pay at the shop, cash or card.`,
      '',
      'Need to change it? Cancel or reschedule from your account up to 12 hours before.',
      '',
      'Fade & Blade, 12 El Nasr St, Nasr City, Cairo',
    ].join('\n');
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#1b1b1b">
<p>Hello ${payload.customerName ?? fallbackName},</p>
<p>Your chair is booked: <strong>${payload.service ?? 'appointment'}</strong> on <strong>${when}</strong>.</p>
<p>Reference <strong>${ref}</strong>. Price <strong>${money(payload.total)}</strong>. Pay at the shop, cash or card.</p>
<p>Need to change it? Cancel or reschedule from your account up to 12 hours before.</p>
<p style="color:#666">Fade &amp; Blade, 12 El Nasr St, Nasr City, Cairo</p></div>`;
    return { subject, text, html };
  }
  if (template === 'welcome') {
    const offers = payload.offers ?? [];
    const offerLines = offers.length
      ? offers.map((o) => `- ${o.title} (code ${o.code}, until ${o.ends})`)
      : ['Nothing is running this week, but the chair is open.'];
    const subject = 'Welcome to Fade & Blade';
    const text = [
      `Hello ${payload.name ?? fallbackName},`,
      '',
      'Your account is ready. Book a chair, keep your points, and cancel or move a visit from your account up to 12 hours before.',
      '',
      'Running right now:',
      ...offerLines,
      '',
      'Book here: ' + (payload.link ?? ''),
      '',
      'Fade & Blade, 12 El Nasr St, Nasr City, Cairo',
    ].join('\n');
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#1b1b1b">
<p>Hello ${payload.name ?? fallbackName},</p>
<p>Your account is ready. Book a chair, keep your points, and cancel or move a visit from your account up to 12 hours before.</p>
<p><strong>Running right now</strong></p>
<ul>${offers.map((o) => `<li>${o.title} &middot; code <strong>${o.code}</strong> &middot; until ${o.ends}</li>`).join('') || '<li>Nothing is running this week, but the chair is open.</li>'}</ul>
<p><a href="${payload.link ?? '#'}">Book a chair</a></p>
<p style="color:#666">Fade &amp; Blade, 12 El Nasr St, Nasr City, Cairo</p></div>`;
    return { subject, text, html };
  }
  if (template === 'admin_new_signup') {
    const subject = `New account: ${payload.name ?? 'someone'} (${payload.email ?? 'no email'})`;
    const text = [
      'A new customer just made an account.',
      '',
      `Name: ${payload.name ?? ''}`,
      `Email: ${payload.email ?? ''}`,
      `Phone: ${payload.phone ?? 'not given'}`,
      `When: ${payload.when ?? new Date().toISOString()}`,
    ].join('\n');
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6">
<p>A new customer just made an account.</p>
<p><strong>${payload.name ?? ''}</strong><br/>${payload.email ?? ''}<br/>${payload.phone ?? 'no phone given'}</p>
<p style="color:#666">${payload.when ?? new Date().toISOString()}</p></div>`;
    return { subject, text, html };
  }
  if (template === 'password_reset') {
    const minutes = payload.minutes ?? 60;
    const subject = 'Reset your Fade & Blade password';
    const text = [
      `Hello ${payload.name ?? fallbackName},`,
      '',
      `Use this link to set a new password. It works once and expires in ${minutes} minutes:`,
      payload.link ?? '',
      '',
      'If you did not ask for this, ignore the email. Your current password keeps working until the link is used.',
    ].join('\n');
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#1b1b1b">
<p>Hello ${payload.name ?? fallbackName},</p>
<p>Use the button below to set a new password. It works once and expires in ${minutes} minutes.</p>
<p><a href="${payload.link ?? '#'}" style="display:inline-block;background:#c8a24a;color:#111;padding:12px 20px;border-radius:999px;text-decoration:none">Set a new password</a></p>
<p>If you did not ask for this, ignore this email. Your current password keeps working until the link is used.</p>
<p style="color:#666">Fade &amp; Blade</p></div>`;
    return { subject, text, html };
  }
  const subject = `Update for booking ${ref}`;
  const text = `Hello ${payload.customerName ?? fallbackName}, this is an update about booking ${ref} on ${when}.`;
  return { subject, text, html: `<p>${text}</p>` };
}

export type DrainResult = { attempted: number; sent: number; failed: number; skipped: number; reason?: string };

export async function drainNotifications(limit = 20): Promise<DrainResult> {
  if (!mailerConfigured()) {
    return { attempted: 0, sent: 0, failed: 0, skipped: 0, reason: 'RESEND_API_KEY is not set on the server' };
  }
  const queued = await prisma.notification.findMany({
    where: { status: 'QUEUED', channel: 'EMAIL' },
    include: { user: { select: { email: true, name: true } } },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const n of queued) {
    const payload = (n.payload ?? {}) as Payload;
    // A booking made without an account has no address on file, so the shop hears
    // about it instead of the guest. Never pretend it reached the customer.
    const intended = n.user?.email ?? null;
    // With Resend's test sender (no domain verified yet) the only address that
    // accepts mail is the account owner's, so everything is routed there and the
    // subject says who it was meant for. Swap in a verified domain to lift this.
    const testSender = /resend\.dev/i.test(config.MAIL_FROM);
    const to = testSender ? config.SHOP_NOTIFY_EMAIL ?? intended : intended ?? config.SHOP_NOTIFY_EMAIL;
    if (!to) {
      skipped += 1;
      await prisma.notification.update({
        where: { id: n.id },
        data: { status: 'FAILED', error: 'No email address on file for this booking' },
      });
      continue;
    }
    const msg = buildMessage(n.template, payload, n.user?.name ?? 'there');
    const subject = testSender && intended && intended !== to
      ? `[test sender, meant for ${intended}] ${msg.subject}`
      : intended ? msg.subject : `[guest booking] ${msg.subject}`;
    try {
      await sendMail({ to, subject, html: msg.html, text: msg.text });
      sent += 1;
      await prisma.notification.update({ where: { id: n.id }, data: { status: 'SENT', sentAt: new Date(), error: null } });
    } catch (err) {
      failed += 1;
      await prisma.notification.update({
        where: { id: n.id },
        data: { status: 'FAILED', error: err instanceof Error ? err.message.slice(0, 400) : 'send failed' },
      });
    }
  }
  return { attempted: queued.length, sent, failed, skipped };
}
