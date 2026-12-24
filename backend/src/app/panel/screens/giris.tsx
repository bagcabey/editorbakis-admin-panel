'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import './giris.css';
import { api, errorText } from '../api.js';
import { roleName } from '../format.js';

export type GirisProps = { inviteToken: string | null; bootstrapAvailable: boolean; onDone: () => void };

type InvitationState =
  | { status: 'checking' }
  | { status: 'error'; message: string }
  | { status: 'valid'; email: string; role: 'admin' | 'lead_editor' | 'editor'; expiresAt: string }
  | { status: 'used' | 'expired' | 'cancelled' | 'unavailable' | 'unknown' };

type AuthMode = 'login' | 'bootstrap';

const closedInvitationCopy: Record<Exclude<InvitationState['status'], 'checking' | 'error' | 'valid'>, { title: string; text: string }> = {
  used: { title: 'Bu davet kullanıldı', text: 'Bu bağlantıyla hesap oluşturulmuş ve bağlantı kapanmış. Hesap seninse e-postan ve şifrenle giriş yap.' },
  expired: { title: 'Davetin süresi dolmuş', text: 'Bağlantı artık geçerli değil. Yöneticinden yeni davet iste.' },
  cancelled: { title: 'Davet iptal edilmiş', text: 'Yöneticin bu daveti iptal etmiş. Yeni davet için yöneticinle görüş.' },
  unavailable: { title: 'Davetin rolü kaldırılmış', text: 'Bu davetteki rol artık kullanılmıyor. Yöneticinden yeni davet iste.' },
  unknown: { title: 'Davet bulunamadı', text: 'Bağlantı eksik kopyalanmış ya da yenisiyle değiştirilmiş olabilir. E-postandaki son davet bağlantısını aç.' },
};

const roleNames = { admin: 'Yönetici', lead_editor: 'Baş editör', editor: 'Editör' } as const;

function ErrorMessage({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, [message]);
  if (!message) return null;
  return <div ref={ref} className="giris-hata" id="giris-hata" role="alert" aria-live="assertive" tabIndex={-1}>{message}</div>;
}

function PasswordField({ id, label, value, onChange, autoComplete, minLength }: { id: string; label: string; value: string; onChange: (value: string) => void; autoComplete: 'current-password' | 'new-password'; minLength: number }) {
  const [visible, setVisible] = useState(false);
  return <div className="giris-sifre-alani"><label htmlFor={id}>{label}</label><div className="giris-sifre"><input id={id} type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} minLength={minLength} maxLength={128} required /><button type="button" className="giris-sifre-goster" aria-pressed={visible} onClick={() => setVisible((current) => !current)}>{visible ? 'Şifreyi gizle' : 'Şifreyi göster'}</button></div></div>;
}

function BrandMark() {
  return <div className="giris-marka"><span aria-hidden="true">E</span><div><b>Editör Bakış</b><small>Çalışma merkezi</small></div></div>;
}

function AuthArt({ invitation }: { invitation: boolean }) {
  return <section className="giris-tanitim"><div className="giris-yay giris-yay-bir" /><div className="giris-yay giris-yay-iki" /><div className="giris-tanitim-icerik"><span className="giris-etiket">Editör Bakış · Çalışma sistemi</span><h1>Dağınık işleri değil,<br /><em>ekosistemi</em> yönet.</h1><p>Editörlük, atölye ve takvim akışını aynı çalışma masasında güvenli biçimde buluştur.</p><div className="giris-ozet"><span><b>01</b> kendi takvimin</span><span><b>02</b> ekip özeti</span><span><b>03</b> kayıtlı akış</span></div></div><p className="giris-tanitim-notu">{invitation ? 'Bu bağlantı yalnızca bir kez kullanılabilir.' : 'Kendi hesabınla güvenli biçimde çalış.'}</p></section>;
}

function LoginView({ bootstrapAvailable, onDone }: { bootstrapAvailable: boolean; onDone: () => void }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/bootstrap';
      const body = mode === 'login' ? { email, password } : { setupKey, email, password, displayName };
      await api(endpoint, 'POST', body);
      onDone();
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  }

  return <>
    <div className="giris-baslik"><span className="giris-etiket">{mode === 'login' ? 'Güvenli giriş' : 'İlk kurulum'}</span><h2>{mode === 'login' ? 'Çalışma alanına gir' : 'İlk yönetici hesabını aç'}</h2><p>{mode === 'login' ? 'Editör Bakış ekibinin ortak çalışma masasına devam et.' : 'Bu adım yalnızca boş çalışma alanının ilk kurulumu içindir.'}</p></div>
    <form className="giris-formu" onSubmit={(event) => { void submit(event); }}>
      {mode === 'bootstrap' ? <label htmlFor="giris-ad">Ad soyad<input id="giris-ad" value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" maxLength={120} required /></label> : null}
      <label htmlFor="giris-email">E-posta<input id="giris-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
      <PasswordField id="giris-sifre" label="Şifre" value={password} onChange={setPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? 8 : 10} />
      {mode === 'bootstrap' ? <label htmlFor="giris-kurulum">Kurulum anahtarı<input id="giris-kurulum" value={setupKey} onChange={(event) => setSetupKey(event.target.value)} autoComplete="off" required /></label> : null}
      <ErrorMessage message={error} />
      <button type="submit" className="giris-ana-dugme" disabled={busy}>{busy ? 'İşleniyor…' : mode === 'login' ? 'Giriş yap' : 'Çalışma alanını kur'}</button>
    </form>
    <div className="giris-alt"><div>{bootstrapAvailable ? <button type="button" className="giris-metin-dugme" onClick={() => { setMode((current) => current === 'bootstrap' ? 'login' : 'bootstrap'); setError(''); }}>{mode === 'bootstrap' ? 'Giriş ekranına dön' : 'İlk kurulumu aç'}</button> : null}</div><span>Oturumlar süreli tutulur.</span></div>
  </>;
}

function inviteTokenFrom(value: string): string {
  const trimmed = value.trim();
  try { return new URL(trimmed).searchParams.get('invite')?.trim() ?? ''; } catch { return trimmed; }
}

function InvitationView({ token, onDone }: { token: string; onDone: () => void }) {
  const [invitation, setInvitation] = useState<InvitationState>({ status: 'checking' });
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordRepeat, setPasswordRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function inspect(): Promise<InvitationState> {
    try {
      const result = await api<{ invitation: InvitationState }>('/api/auth/invitation', 'POST', { inviteToken: token });
      return result.invitation;
    } catch (caught) { return { status: 'error', message: errorText(caught) }; }
  }

  useEffect(() => {
    let live = true;
    setInvitation({ status: 'checking' });
    void inspect().then((next) => { if (live) setInvitation(next); });
    return () => { live = false; };
  }, [token]);

  async function retry() { setInvitation({ status: 'checking' }); setInvitation(await inspect()); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invitation.status !== 'valid' || busy) return;
    if (password !== passwordRepeat) { setError('Şifreler aynı değil.'); return; }
    setBusy(true); setError('');
    try {
      await api('/api/auth/register', 'POST', { email: invitation.email, password, displayName, inviteToken: token });
      onDone();
    } catch (caught) {
      const latest = await inspect();
      if (latest.status !== 'valid' && latest.status !== 'error') setInvitation(latest);
      setError(errorText(caught)); setBusy(false);
    }
  }

  if (invitation.status === 'checking') return <div className="giris-baslik" role="status" aria-live="polite"><span className="giris-etiket">Davet</span><h2>Davetin kontrol ediliyor…</h2><p>Bağlantının geçerli olup olmadığını denetliyoruz.</p></div>;
  if (invitation.status === 'error') return <><div className="giris-baslik" role="alert"><span className="giris-etiket">Davet</span><h2>Davet kontrol edilemedi</h2><p>{invitation.message}</p></div><button type="button" className="giris-ana-dugme" onClick={() => { void retry(); }}>Tekrar dene</button></>;
  if (invitation.status !== 'valid') {
    const copy = closedInvitationCopy[invitation.status];
    return <><div className="giris-baslik" role="alert"><span className="giris-etiket">Davet kapalı</span><h2>{copy.title}</h2><p>{copy.text}</p></div><button type="button" className="giris-ana-dugme" onClick={onDone}>Giriş ekranına git</button></>;
  }
  return <>
    <div className="giris-baslik"><span className="giris-etiket">Tek seferlik davet</span><h2>Hesabını oluştur</h2><p>{roleNames[invitation.role] ?? roleName(invitation.role)} olarak davet edildin. Hesabın oluşunca bu bağlantı kapanır.</p></div>
    <form className="giris-formu" onSubmit={(event) => { void submit(event); }}>
      <label htmlFor="davet-email">E-posta<input id="davet-email" type="email" value={invitation.email} autoComplete="username" readOnly /></label>
      <label htmlFor="davet-ad">Ad soyad<input id="davet-ad" value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" maxLength={120} required /></label>
      <PasswordField id="davet-sifre" label="Şifre (en az 10 karakter)" value={password} onChange={setPassword} autoComplete="new-password" minLength={10} />
      <PasswordField id="davet-sifre-tekrar" label="Şifre tekrar" value={passwordRepeat} onChange={setPasswordRepeat} autoComplete="new-password" minLength={10} />
      <ErrorMessage message={error} />
      <button type="submit" className="giris-ana-dugme" disabled={busy}>{busy ? 'Hesabın oluşturuluyor…' : 'Hesabımı oluştur'}</button>
    </form>
    <div className="giris-alt"><span>Bağlantı yalnızca bir kez kullanılabilir.</span><button type="button" className="giris-metin-dugme" onClick={onDone}>Giriş ekranına git</button></div>
  </>;
}

export default function GirisScreen(props: GirisProps) {
  const token = props.inviteToken ? inviteTokenFrom(props.inviteToken) : '';
  return <main className="giris-kabugu"><AuthArt invitation={Boolean(token)} /><section className="giris-kart"><BrandMark />{token ? <InvitationView token={token} onDone={props.onDone} /> : <LoginView bootstrapAvailable={props.bootstrapAvailable} onDone={props.onDone} />}</section></main>;
}
