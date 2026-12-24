import test from 'node:test';
import assert from 'node:assert/strict';
import { asciiMailAddress, InvitationEmailError, invitationEmailBody, sendInvitationEmail } from '../dist/email.js';

const input = {
  email: 'editor@example.com',
  inviteUrl: 'https://editorbakis-admin-panel.vercel.app/?invite=token-123',
  role: 'editor',
  token: 'token-123',
};

const envNames = [
  'EDITORBAKIS_SMTP_HOST',
  'EDITORBAKIS_SMTP_PORT',
  'EDITORBAKIS_SMTP_SECURE',
  'EDITORBAKIS_SMTP_USER',
  'EDITORBAKIS_SMTP_PASSWORD',
  'EDITORBAKIS_EMAIL_FROM',
];
const originalEnvironment = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));

function restoreEnvironment() {
  for (const name of envNames) {
    const value = originalEnvironment[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

function configureSmtp() {
  process.env.EDITORBAKIS_SMTP_HOST = 'mail.guzel.net.tr';
  process.env.EDITORBAKIS_SMTP_PORT = '465';
  process.env.EDITORBAKIS_SMTP_SECURE = 'true';
  process.env.EDITORBAKIS_SMTP_USER = 'iletisim@editörbakış.com';
  process.env.EDITORBAKIS_SMTP_PASSWORD = 'test-only-secret';
  process.env.EDITORBAKIS_EMAIL_FROM = 'Editör Bakış <iletisim@editörbakış.com>';
}

test('davet e-postası SMTP yapılandırılmamışsa fail-closed davranır', async () => {
  for (const name of envNames) delete process.env[name];
  await assert.rejects(
    () => sendInvitationEmail(input),
    (error) => error instanceof InvitationEmailError && error.code === 'EMAIL_PROVIDER_NOT_CONFIGURED',
  );
  restoreEnvironment();
});

test('davet e-postasını Güzel Hosting SMTP taşıyıcısına güvenli gövdeyle gönderir', async () => {
  configureSmtp();
  let request;
  const transport = {
    sendMail: async (options) => {
      request = options;
      return { messageId: '<smtp-message-123@mail.guzel.net.tr>' };
    },
  };

  const result = await sendInvitationEmail({ ...input, email: 'editor+test@example.com', inviteUrl: 'https://editorbakis-admin-panel.vercel.app/?invite=<unsafe>' }, transport);
  assert.deepEqual(result, { id: '<smtp-message-123@mail.guzel.net.tr>' });
  assert.equal(request.from, 'Editör Bakış <iletisim@xn--editrbak-q4a80d0p.com>');
  assert.equal(asciiMailAddress(process.env.EDITORBAKIS_SMTP_USER), 'iletisim@xn--editrbak-q4a80d0p.com');
  assert.equal(request.to, 'editor+test@example.com');
  assert.match(request.messageId, /^<editor-invitation-[a-f0-9]+@xn--editrbak-q4a80d0p\.com>$/);
  assert.match(request.html, /&lt;unsafe&gt;/);
  assert.match(request.text, /https:\/\/editorbakis-admin-panel\.vercel\.app/);
  restoreEnvironment();
});

test('SMTP hatası kullanıcıya yanlış başarı döndürmez', async () => {
  configureSmtp();
  const transport = { sendMail: async () => { throw new Error('EAUTH'); } };
  await assert.rejects(
    () => sendInvitationEmail(input, transport),
    (error) => error instanceof InvitationEmailError && error.code === 'INVITATION_EMAIL_SEND_FAILED',
  );
  restoreEnvironment();
});

test('SMTP güvenlik ayarı geçersizse veya port ile çelişirse fail-closed davranır', async () => {
  configureSmtp();
  process.env.EDITORBAKIS_SMTP_SECURE = 'maybe';
  await assert.rejects(
    () => sendInvitationEmail(input),
    (error) => error instanceof InvitationEmailError && error.code === 'EMAIL_PROVIDER_NOT_CONFIGURED',
  );

  process.env.EDITORBAKIS_SMTP_SECURE = 'false';
  await assert.rejects(
    () => sendInvitationEmail(input),
    (error) => error instanceof InvitationEmailError && error.code === 'EMAIL_PROVIDER_NOT_CONFIGURED',
  );
  restoreEnvironment();
});

test('davet gövdesi URL ve rolü HTML olarak kaçışlar', () => {
  const body = invitationEmailBody({ ...input, role: 'editor', inviteUrl: 'https://example.test/?invite=<unsafe>' });
  assert.match(body.html, /&lt;unsafe&gt;/);
  assert.match(body.text, /Rol: Editör/);
});
