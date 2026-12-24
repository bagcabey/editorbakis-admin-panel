import { createHash } from 'node:crypto';
import { domainToASCII } from 'node:url';
import nodemailer from 'nodemailer';

export type InvitationEmailInput = {
  email: string;
  inviteUrl: string;
  role: string;
  token: string;
};

export type InvitationEmailResult = {
  id: string;
};

export class InvitationEmailError extends Error {
  constructor(public readonly code: 'EMAIL_PROVIDER_NOT_CONFIGURED' | 'INVITATION_EMAIL_SEND_FAILED' | 'INVITATION_ROLE_INVALID') {
    super(code);
  }
}

type InvitationTransport = {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
    messageId: string;
  }): Promise<{ messageId?: string }>;
};

export type InvitationRole = 'editor' | 'lead_editor' | 'admin';

const roleLabels: Record<InvitationRole, string> = {
  editor: 'Editör',
  lead_editor: 'Baş editör',
  admin: 'CEO',
};

export function isInvitationRole(value: unknown): value is InvitationRole {
  return value === 'editor' || value === 'lead_editor' || value === 'admin';
}

function invitationRoleLabel(role: string): string {
  if (!isInvitationRole(role)) throw new InvitationEmailError('INVITATION_ROLE_INVALID');
  return roleLabels[role];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function invitationEmailBody(input: InvitationEmailInput): { subject: string; html: string; text: string } {
  const roleLabel = invitationRoleLabel(input.role);
  const safeUrl = escapeHtml(input.inviteUrl);
  const safeRole = escapeHtml(roleLabel);
  return {
    subject: 'Editör Bakış çalışma alanına davet edildin',
    html: `<!doctype html><html lang="tr"><body style="margin:0;background:#f5f0e7;color:#322235;font-family:Arial,sans-serif"><main style="max-width:560px;margin:32px auto;padding:32px;background:#fffdf8;border:1px solid #e4d9c9;border-radius:16px"><p style="color:#6d3f68;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">EDITÖR BAKIŞ</p><h1 style="font-family:Georgia,serif;font-size:32px;font-weight:500;margin:8px 0 16px">Çalışma alanına davet edildin.</h1><p style="font-size:16px;line-height:1.6">Editör Bakış ortak çalışma alanında <strong>${safeRole}</strong> rolüyle yer açıldı.</p><p style="font-size:14px;line-height:1.6">Hesabını oluşturmak için aşağıdaki düğmeyi kullan. Bu bağlantı 7 gün geçerlidir ve yalnız bir kez kullanılabilir; hesabın oluşunca kapanır. Sonraki girişlerini e-postan ve şifrenle yaparsın.</p><p style="margin:28px 0"><a href="${safeUrl}" style="display:inline-block;padding:14px 20px;border-radius:10px;background:#6d3f68;color:#fffdf8;text-decoration:none;font-weight:700">Daveti tamamla</a></p><p style="font-size:12px;line-height:1.5;color:#756b73">Düğme çalışmazsa bu adresi tarayıcıya yapıştır:<br><span style="overflow-wrap:anywhere">${safeUrl}</span></p></main></body></html>`,
    text: `Editör Bakış çalışma alanına davet edildin.\n\nRol: ${roleLabel}\n\nHesabını oluşturmak için bu bağlantıyı aç: ${input.inviteUrl}\n\nBu bağlantı 7 gün geçerlidir ve yalnız bir kez kullanılabilir; hesabın oluşunca kapanır. Sonraki girişlerini e-postan ve şifrenle yaparsın.`,
  };
}

// Posta sunucusu Unicode alan adlı kullanıcıyı reddeder (535); adres daima ASCII (punycode) gider.
export function asciiMailAddress(value: string): string {
  return value.replace(/@([^\s<>@]+)/gu, (match, domain: string) => {
    const ascii = domainToASCII(domain);
    return ascii ? `@${ascii}` : match;
  });
}

function readSmtpConfig(): { host: string; port: number; secure: boolean; user: string; password: string; from: string } {
  const host = process.env.EDITORBAKIS_SMTP_HOST?.trim();
  const user = process.env.EDITORBAKIS_SMTP_USER?.trim();
  const password = process.env.EDITORBAKIS_SMTP_PASSWORD;
  const from = process.env.EDITORBAKIS_EMAIL_FROM?.trim();
  const rawPort = process.env.EDITORBAKIS_SMTP_PORT?.trim();
  const port = Number(rawPort);
  const secureValue = process.env.EDITORBAKIS_SMTP_SECURE?.trim().toLowerCase();
  const secure = secureValue === 'true' ? true : secureValue === 'false' ? false : null;
  if (!host || !user || !password || !from || !rawPort || !Number.isInteger(port) || port < 1 || port > 65535 || secure === null) {
    throw new InvitationEmailError('EMAIL_PROVIDER_NOT_CONFIGURED');
  }
  if ((port === 465 && !secure) || (port === 587 && secure)) {
    throw new InvitationEmailError('EMAIL_PROVIDER_NOT_CONFIGURED');
  }
  return { host, port, secure, user: asciiMailAddress(user), password, from: asciiMailAddress(from) };
}

function createSmtpTransport(): InvitationTransport {
  const config = readSmtpConfig();
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.password },
    requireTLS: !config.secure,
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

export async function sendInvitationEmail(input: InvitationEmailInput, transport?: InvitationTransport): Promise<InvitationEmailResult> {
  const body = invitationEmailBody(input);
  const config = readSmtpConfig();
  const idempotencyKey = createHash('sha256').update(input.token).digest('hex');
  try {
    const info = await (transport ?? createSmtpTransport()).sendMail({
      from: config.from,
      to: input.email,
      subject: body.subject,
      html: body.html,
      text: body.text,
      messageId: `<editor-invitation-${idempotencyKey}@xn--editrbak-q4a80d0p.com>`,
    });
    if (typeof info.messageId !== 'string' || info.messageId.length === 0) {
      throw new Error('SMTP_MESSAGE_ID_MISSING');
    }
    return { id: info.messageId };
  } catch (error) {
    if (error instanceof InvitationEmailError) throw error;
    console.error('Invitation SMTP delivery failed', error instanceof Error ? error.message : 'unknown error');
    throw new InvitationEmailError('INVITATION_EMAIL_SEND_FAILED');
  }
}
