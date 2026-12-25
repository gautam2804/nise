import nodemailer from 'nodemailer';

export const CONTACT_RECEIVER_EMAIL = process.env.CONTACT_RECEIVER_EMAIL || 'info@niseskill.com';

function escapeHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isMailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.hostinger.com',
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

export async function sendEmailToNise({ subject, replyTo = '', rows = [], intro = '' }) {
  const receiver = process.env.CONTACT_RECEIVER_EMAIL || 'info@niseskill.com';
  const lines = [
    intro,
    '',
    ...rows.map(([label, value]) => `${label}: ${value || '-'}`),
    '',
    `Sent from NISE Digital Knowledge Platform (${new Date().toISOString()})`
  ];
  const textBody = lines.join('\n');

  const tableRowsHtml = rows
    .map(
      ([label, value]) =>
        `<tr>
          <td style="padding:8px 12px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:700;color:#1E293B;width:180px;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border:1px solid #E2E8F0;color:#334155;">${escapeHtml(value || '-').replace(/\n/g, '<br/>')}</td>
        </tr>`
    )
    .join('');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
      <div style="background:#4D0AA4;color:#FFFFFF;padding:16px 20px;">
        <h2 style="margin:0;font-size:18px;">NISE Digital Knowledge Platform</h2>
        <div style="font-size:13px;opacity:0.9;margin-top:4px;">${escapeHtml(subject)}</div>
      </div>
      <div style="padding:20px;background:#FFFFFF;">
        <p style="margin:0 0 14px;font-size:14px;color:#334155;">${escapeHtml(intro)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13.5px;">
          ${tableRowsHtml}
        </table>
      </div>
      <div style="padding:12px 20px;background:#F8FAFC;font-size:12px;color:#64748B;border-top:1px solid #E2E8F0;">
        Direct Reply-To: ${escapeHtml(replyTo || receiver)} • Delivered to ${escapeHtml(receiver)}
      </div>
    </div>
  `;

  if (!isMailConfigured()) {
    console.warn(`[MAILER] SMTP_USER/SMTP_PASS not set in server/.env. Logged enquiry for ${receiver}: ${subject}`);
    return { sent: false, configured: false, receiver };
  }

  try {
    const transporter = createTransporter();
    const fromAddr = process.env.SMTP_FROM || `"NISE Digital Knowledge Platform" <${process.env.SMTP_USER}>`;
    const info = await transporter.sendMail({
      from: fromAddr,
      to: receiver,
      replyTo: replyTo || receiver,
      subject,
      text: textBody,
      html: htmlBody
    });
    return { sent: true, configured: true, receiver, messageId: info.messageId };
  } catch (err) {
    console.error('[MAILER] SMTP delivery failed:', err.message);
    return { sent: false, configured: true, receiver, error: err.message };
  }
}
