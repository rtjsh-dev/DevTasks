import { createTransport } from 'nodemailer';
import { config } from '../config.js';

interface Mail {
  to: string;
  subject: string;
  lines: string[];
  /** Shown large, so it is easy to read and copy. */
  code?: string;
  action: { label: string; url: string };
  footer: string;
}

const transport = config.SMTP_HOST
  ? createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      // Port 465 is encrypted from the start. Others switch to encryption, which must work before a password is sent.
      secure: config.SMTP_PORT === 465,
      requireTLS: Boolean(config.SMTP_USER),
      auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS ?? '' } : undefined,
    })
  : null;

/** Logs in to the mail server without sending anything, so a wrong setting shows up at the start. */
export async function checkMail() {
  if (!transport) {
    console.log('Email is off: SMTP_HOST is empty, so emails are printed here instead.');
    return;
  }
  try {
    await transport.verify();
    console.log(`Email is ready, through ${config.SMTP_HOST}`);
  } catch (error) {
    console.error(`Email is not working. ${config.SMTP_HOST} said: ${error instanceof Error ? error.message : error}`);
  }
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function renderMail({ lines, code, action, footer }: Mail) {
  const paragraph = (line: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px">${escapeHtml(line)}</p>`;
  return {
    text: [...lines, ...(code ? [code] : []), `${action.label}: ${action.url}`, footer].join('\n\n'),
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#F6F7FC;color:#111633;font-family:Archivo,Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px">
      <p style="margin:0 0 24px;font-size:24px;line-height:32px;font-weight:800">DevTasks</p>
      <div style="background:#FFFFFF;border:1px solid #C9CEEA;padding:24px">
        ${lines.map(paragraph).join('\n        ')}
        ${code ? `<p style="margin:0 0 16px;font-size:32px;line-height:40px;font-weight:700;letter-spacing:6px">${escapeHtml(code)}</p>` : ''}
        <a href="${escapeHtml(action.url)}" style="display:inline-block;margin-top:8px;padding:12px 24px;background:#172284;color:#FFFFFF;font-weight:700;text-decoration:none">${escapeHtml(action.label)}</a>
      </div>
      <p style="margin:24px 0 0;font-size:14px;line-height:24px;color:#4A5278">${escapeHtml(footer)}</p>
    </div>
  </body>
</html>`,
  };
}

export async function sendMail(mail: Mail) {
  const { text, html } = renderMail(mail);
  if (!transport) {
    if (config.NODE_ENV !== 'test') console.log(`\n[email not sent: SMTP_HOST is empty]\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${text}\n`);
    return;
  }
  await transport.sendMail({ from: config.MAIL_FROM, to: mail.to, subject: mail.subject, text, html });
}
