// Yalnız yerel önizleme ve test için posta kutusu. Hiçbir iletiyi dışarı göndermez.
// SMTP (TLS) ile gelen daveti klasöre yazar, 127.0.0.1 üzerindeki küçük bir sayfada gösterir.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { join, resolve } from 'node:path';
import { createServer as createTlsServer } from 'node:tls';
import { pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const MAX_MESSAGE = 2_000_000;

/** Panelin TLS denetimi gevşetilmez: sertifikayı yalnız bu önizleme süreci NODE_EXTRA_CA_CERTS ile tanır. */
export function ensureCertificate(directory) {
  mkdirSync(directory, { recursive: true });
  const key = join(directory, 'anahtar.pem');
  const cert = join(directory, 'sertifika.pem');
  if (!existsSync(key) || !existsSync(cert)) {
    const openssl = process.env.EDITORBAKIS_ONIZLEME_OPENSSL ?? 'C:/Program Files/Git/usr/bin/openssl.exe';
    const made = spawnSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=Yerel posta', '-addext', `subjectAltName=IP:${HOST}`, '-keyout', key, '-out', cert],
      { stdio: 'pipe', windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    if (made.status !== 0) throw new Error(`Yerel posta sertifikası üretilemedi: ${made.stderr ?? made.error}`);
  }
  return { key, cert };
}

/** Panel sürecine verilecek posta ayarları. */
export function mailEnvironment(directory, smtpPort) {
  return {
    NODE_EXTRA_CA_CERTS: ensureCertificate(directory).cert,
    EDITORBAKIS_SMTP_HOST: HOST,
    EDITORBAKIS_SMTP_PORT: String(smtpPort),
    EDITORBAKIS_SMTP_SECURE: 'true',
    EDITORBAKIS_SMTP_USER: 'onizleme',
    EDITORBAKIS_SMTP_PASSWORD: 'yalniz-yerel',
    EDITORBAKIS_EMAIL_FROM: 'Editör Bakış <onizleme@onizleme.test>',
  };
}

function plainText(raw) {
  const part = raw.split(/\r\n--/u).find((item) => /content-type: text\/plain/iu.test(item)) ?? raw;
  const split = part.indexOf('\r\n\r\n');
  const head = part.slice(0, split);
  const body = part.slice(split + 4);
  if (/transfer-encoding: base64/iu.test(head)) return Buffer.from(body, 'base64').toString('utf8');
  if (!/transfer-encoding: quoted-printable/iu.test(head)) return Buffer.from(body, 'latin1').toString('utf8');
  const bytes = body.replace(/=\r\n/gu, '').replace(/=([0-9A-F]{2})/giu, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  return Buffer.from(bytes, 'latin1').toString('utf8');
}

const readMails = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
const escapeHtml = (value) => String(value).replace(/[&<>"']/gu, (character) => `&#${character.charCodeAt(0)};`);

function receive(socket, file) {
  let buffer = '';
  let recipients = [];
  let inData = false;
  const say = (line) => socket.write(`${line}\r\n`);
  socket.setEncoding('latin1');
  socket.setTimeout(30_000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  say('220 yerel posta');
  socket.on('data', (chunk) => {
    buffer += chunk;
    if (buffer.length > MAX_MESSAGE) { socket.destroy(); return; }
    for (;;) {
      if (inData) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end < 0) return;
        const text = plainText(buffer.slice(0, end).replace(/\r\n\.\./gu, '\r\n.'));
        buffer = buffer.slice(end + 5);
        inData = false;
        const link = text.match(/https?:\/\/[^\s]+\?invite=[\w%-]+/u)?.[0] ?? null;
        appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), to: recipients, text, link })}\n`);
        recipients = [];
        say('250 alindi');
        continue;
      }
      const end = buffer.indexOf('\r\n');
      if (end < 0) return;
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const command = line.slice(0, 4).toUpperCase();
      if (command === 'EHLO' || command === 'HELO') { say('250-yerel'); say('250 AUTH PLAIN'); }
      else if (command === 'AUTH') say('235 tamam');
      else if (command === 'RCPT') { recipients.push(line.match(/<([^>]*)>/u)?.[1] ?? ''); say('250 tamam'); }
      else if (command === 'DATA') { inData = true; say('354 yaz'); }
      else if (command === 'QUIT') { say('221 hosca kal'); socket.end(); return; }
      else say('250 tamam');
    }
  });
}

function page(mails) {
  const items = [...mails].reverse().map((mail) => `<article><h2>${escapeHtml(mail.to.join(', '))}</h2><time>${escapeHtml(new Date(mail.at).toLocaleString('tr-TR'))}</time><pre>${escapeHtml(mail.text)}</pre>${mail.link ? `<a href="${escapeHtml(mail.link)}" target="_blank" rel="noopener noreferrer">Daveti aç</a>` : ''}</article>`).join('');
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Önizleme posta kutusu</title><style>body{margin:0;background:#dde4e9;color:#14262f;font:16px/1.5 system-ui,sans-serif}main{max-width:720px;margin:auto;padding:32px 16px}article{background:#fff;border-radius:10px;padding:20px;margin:12px 0}h1{font-size:28px;margin:0}h2{font-size:18px;margin:0;overflow-wrap:anywhere}time{color:#4d606b}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}a{display:inline-block;background:#1b55ab;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:600}</style><main><h1>Önizleme posta kutusu</h1><p>Önizlemede gönderilen davetler gerçek adreslere gitmez, burada görünür. Daveti denerken bağlantıyı gizli pencerede aç; yoksa kendi oturumun kapanır.</p>${items || '<article>Henüz davet gönderilmedi.</article>'}</main></html>`;
}

export async function startMailbox({ directory, smtpPort, pagePort }) {
  const { key, cert } = ensureCertificate(directory);
  const file = join(directory, 'gelen.jsonl');
  if (!existsSync(file)) writeFileSync(file, '');
  const smtp = createTlsServer({ key: readFileSync(key), cert: readFileSync(cert), minVersion: 'TLSv1.2' }, (socket) => receive(socket, file));
  smtp.on('tlsClientError', () => {});
  const web = createHttpServer((request, response) => {
    // Başka bir sitenin alan adını bu adrese yönlendirip davet bağlantısını okumasını engeller.
    if (request.headers.host !== `${HOST}:${pagePort}`) { response.writeHead(403).end(); return; }
    const json = request.url === '/iletiler';
    response.writeHead(200, { 'content-type': json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' });
    response.end(json ? JSON.stringify(readMails(file)) : page(readMails(file)));
  });
  await Promise.all([[smtp, smtpPort], [web, pagePort]].map(([server, port]) => new Promise((done, fail) => { server.once('error', fail); server.listen(port, HOST, done); })));
  return () => { smtp.close(); web.close(); };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [directory, smtpPort, pagePort] = process.argv.slice(2);
  await startMailbox({ directory, smtpPort: Number(smtpPort), pagePort: Number(pagePort) });
}
