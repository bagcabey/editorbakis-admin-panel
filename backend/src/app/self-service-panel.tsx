'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';

type Membership = { workspaceId: string; role: string };
type User = { id: string; displayName: string; email: string; memberships: Membership[] };
type Profile = { id: string; version: number; timezone: string; availability: Availability[] };
type Availability = { id?: string; weekday: number; startsLocal: string; endsLocal: string; label?: string | null; isActive?: boolean };
type Earning = { id: string; ownerId: string; ownerName?: string; periodStart: string; periodEnd: string; grossAmount: string; taxAmount: string; netAmount: string; currency: string; status: string; note?: string | null; version: number };
type DocumentRecord = { id: string; ownerId: string; ownerName?: string; documentKind: string; originalName: string; declaredMimeType: string; byteSize: number; scanStatus: string; storageState: string; storageAvailable: boolean; download: { available: boolean; href: string } };
type LeaveRequest = { id: string; ownerId: string; ownerName?: string; startsOn: string; endsOn: string; reason: string; status: string; reviewerNote?: string | null; version: number };
type Tab = 'earnings' | 'documents' | 'leave';

const weekdays = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const labels: Record<string, string> = { pending: 'Bekliyor', approved: 'Onaylandı', paid: 'Ödendi', cancelled: 'İptal', rejected: 'Reddedildi', personal: 'Kişisel', finance: 'Finansal', general: 'Genel', quarantined: 'Karantinada' };

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers: { accept: 'application/json', ...(options?.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(options?.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'REQUEST_FAILED');
  return body as T;
}

function date(value: string): string {
  return new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
}

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function status(value: string): string {
  return labels[value] ?? value.replaceAll('_', ' ');
}

function ErrorBox({ error }: { error: string }) {
  return error ? <div className="form-error" role="alert">{error}</div> : null;
}

function AvailabilityEditor({ profile, onSaved }: { profile: Profile; onSaved: (profile: Profile) => void }) {
  const [rows, setRows] = useState<Availability[]>(profile.availability ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setRows(profile.availability ?? []), [profile]);
  function update(index: number, patch: Partial<Availability>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }
  async function save() {
    setBusy(true); setError('');
    try {
      const result = await request<{ profile: Profile }>('/api/profile', { method: 'PATCH', body: JSON.stringify({ version: profile.version, availability: rows }) });
      onSaved(result.profile);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Müsaitlik kaydedilemedi'); } finally { setBusy(false); }
  }
  return <section className="panel">
    <div className="panel-head"><div><span className="eyebrow">MÜSAİTLİK</span><h2>Çalışma aralıklarım</h2><p>Atölye ve çalışma planlamasında referans alınır. Saatler profil zaman dilimindedir: {profile.timezone}.</p></div><button type="button" className="button button-soft" onClick={() => setRows((current) => [...current, { weekday: 1, startsLocal: '10:00', endsLocal: '18:00', label: 'Çalışma saati', isActive: true }])}>Aralık ekle</button></div>
    {rows.length ? rows.map((row, index) => <div className="availability-row" key={`${row.id ?? 'new'}-${index}`}><select value={row.weekday} onChange={(event) => update(index, { weekday: Number(event.target.value) })} aria-label="Hafta günü">{weekdays.map((weekday, weekdayIndex) => <option key={weekday} value={weekdayIndex + 1}>{weekday}</option>)}</select><input type="time" value={row.startsLocal} onChange={(event) => update(index, { startsLocal: event.target.value })} aria-label="Başlangıç" /><span>—</span><input type="time" value={row.endsLocal} onChange={(event) => update(index, { endsLocal: event.target.value })} aria-label="Bitiş" /><input value={row.label ?? ''} onChange={(event) => update(index, { label: event.target.value })} aria-label="Etiket" placeholder="Etiket" /><label className="check-card"><input type="checkbox" checked={row.isActive !== false} onChange={(event) => update(index, { isActive: event.target.checked })} />Aktif</label><button type="button" className="remove-button" aria-label="Aralığı kaldır" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}>×</button></div>) : <div className="empty compact"><b>Müsaitlik aralığı yok.</b><span>İlk çalışma aralığını ekleyerek planlamayı başlat.</span></div>}
    <ErrorBox error={error} /><div className="form-actions"><button type="button" className="button button-primary" disabled={busy} onClick={() => { void save(); }}>{busy ? 'Kaydediliyor…' : 'Müsaitliği kaydet'}</button></div>
  </section>;
}

function EarningsPanel({ user, admin, scope, setScope }: { user: User; admin: boolean; scope: 'mine' | 'workspace'; setScope: (scope: 'mine' | 'workspace') => void }) {
  const [earnings, setEarnings] = useState<Earning[]>([]);
  const [members, setMembers] = useState<{ id: string; displayName: string }[]>([]);
  const [ownerId, setOwnerId] = useState(user.id); const [periodStart, setPeriodStart] = useState(''); const [periodEnd, setPeriodEnd] = useState(''); const [grossAmount, setGrossAmount] = useState(''); const [taxAmount, setTaxAmount] = useState('0'); const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function load() { const result = await request<{ earnings: Earning[] }>(`/api/earnings?scope=${scope}`); setEarnings(result.earnings); }
  useEffect(() => { void load().catch((caught) => setError(caught instanceof Error ? caught.message : 'Hak edişler yüklenemedi')); }, [scope]);
  useEffect(() => { if (admin) void request<{ members: { id: string; displayName: string }[] }>('/api/team').then((result) => setMembers(result.members)).catch(() => undefined); }, [admin]);
  async function create(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { await request('/api/earnings', { method: 'POST', body: JSON.stringify({ ownerId, periodStart, periodEnd, grossAmount, taxAmount, currency: 'TRY', note }) }); setPeriodStart(''); setPeriodEnd(''); setGrossAmount(''); setTaxAmount('0'); setNote(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Hak ediş kaydedilemedi'); } finally { setBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">FİNANS</span><h1>Hak edişlerim</h1><p>Finansal kayıtlar yalnızca kayıt sahibine ve çalışma alanı yöneticisine görünür.</p></div>{admin && <select value={scope} onChange={(event) => setScope(event.target.value as 'mine' | 'workspace')} aria-label="Hak ediş kapsamı"><option value="mine">Benim kayıtlarım</option><option value="workspace">Ekip kayıtları</option></select>}</div>{admin && scope === 'workspace' && <form className="panel form-panel" onSubmit={create}><div className="panel-head"><div><span className="eyebrow">YÖNETİCİ İŞLEMİ</span><h2>Hak ediş kaydı ekle</h2><p>Bu form yalnızca workspace admin rolüne açıktır.</p></div></div><div className="form-grid"><label>Sahip<select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} required>{members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></label><label>Not<input value={note} onChange={(event) => setNote(event.target.value)} /></label><label>Başlangıç<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required /></label><label>Bitiş<input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required /></label><label>Brüt tutar<input inputMode="decimal" value={grossAmount} onChange={(event) => setGrossAmount(event.target.value)} required /></label><label>Kesinti<input inputMode="decimal" value={taxAmount} onChange={(event) => setTaxAmount(event.target.value)} required /></label></div><div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydı oluştur'}</button></div></form>}{error && <ErrorBox error={error} />}<section className="panel"><div className="table-toolbar"><b>{earnings.length} kayıt</b><span> · hak ediş geçmişi</span></div>{earnings.length ? earnings.map((earning) => <div className="compact-row" key={earning.id}><div><b>{scope === 'workspace' ? `${earning.ownerName ?? earning.ownerId} · ` : ''}{date(earning.periodStart)} – {date(earning.periodEnd)}</b><small>{earning.grossAmount} {earning.currency} brüt · {earning.taxAmount} kesinti · {earning.netAmount} net{earning.note ? ` · ${earning.note}` : ''}</small></div><span className={`pill ${earning.status === 'paid' ? 'green' : 'yellow'}`}>{status(earning.status)}</span></div>) : <div className="empty compact"><b>Hak ediş kaydı yok.</b><span>Finansal kayıtlar oluşturulduğunda burada görünür.</span></div>}</section></>;
}

function DocumentsPanel({ admin, scope, setScope }: { admin: boolean; scope: 'mine' | 'workspace'; setScope: (scope: 'mine' | 'workspace') => void }) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]); const [kind, setKind] = useState('personal'); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function load() { const result = await request<{ documents: DocumentRecord[] }>(`/api/documents?scope=${scope}`); setDocuments(result.documents); }
  useEffect(() => { void load().catch((caught) => setError(caught instanceof Error ? caught.message : 'Belgeler yüklenemedi')); }, [scope]);
  async function upload(event: FormEvent) { event.preventDefault(); if (!file) { setError('Bir belge seçmelisin.'); return; } setBusy(true); setError(''); try { const form = new FormData(); form.set('file', file); form.set('documentKind', kind); form.set('idempotencyKey', typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${file.name}`); await request('/api/documents', { method: 'POST', body: form }); setFile(null); const input = document.getElementById('self-service-document-file') as HTMLInputElement | null; if (input) input.value = ''; await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Belge yüklenemedi'); } finally { setBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">GİZLİ DOSYALAR</span><h1>Belgelerim</h1><p>Kişisel ve finansal belgeler owner/admin sınırında kalır. Yüklenen dosya tarama ve özel depolama onayı gelene kadar indirilemez.</p></div>{admin && <select value={scope} onChange={(event) => setScope(event.target.value as 'mine' | 'workspace')} aria-label="Belge kapsamı"><option value="mine">Belgelerim</option><option value="workspace">Ekip belgeleri</option></select>}</div>{scope === 'mine' && <form className="panel form-panel" onSubmit={upload}><div className="panel-head"><div><span className="eyebrow">OWNER UPLOAD</span><h2>Belge yükle</h2><p>PDF, DOC, DOCX, RTF veya düz metin · en fazla 50 MB. MIME ve dosya imzası sunucuda doğrulanır.</p></div></div><div className="form-grid"><label>Belge türü<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="personal">Kişisel</option><option value="finance">Finansal</option><option value="general">Genel</option></select></label><label>Dosya<input id="self-service-document-file" type="file" accept="application/pdf,application/msword,application/rtf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required /></label></div><div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Doğrulanıyor…' : 'Belgeyi yükle'}</button></div></form>}{error && <ErrorBox error={error} />}<section className="panel"><div className="table-toolbar"><b>{documents.length} kayıt</b><span> · {scope === 'workspace' ? 'admin görünümü' : 'özel belge kasası'}</span></div>{documents.length ? documents.map((document) => <div className="compact-row" key={document.id}><div><b>{scope === 'workspace' && document.ownerName ? `${document.ownerName} · ` : ''}{document.originalName}</b><small>{status(document.documentKind)} · {bytes(Number(document.byteSize))} · {document.declaredMimeType} · {status(document.scanStatus)}</small></div>{document.download.available ? <a className="link-button" href={document.download.href}>İndir</a> : <span className="pill yellow">Tarama bekliyor</span>}</div>) : <div className="empty compact"><b>Belge yok.</b><span>Özel belgeler yalnızca sahibi ve workspace admin tarafından listelenir.</span></div>}</section></>;
}

function LeavePanel({ profile, onProfileSaved, admin, scope, setScope }: { profile: Profile; onProfileSaved: (profile: Profile) => void; admin: boolean; scope: 'mine' | 'workspace'; setScope: (scope: 'mine' | 'workspace') => void }) {
  const [requests, setRequests] = useState<LeaveRequest[]>([]); const [startsOn, setStartsOn] = useState(''); const [endsOn, setEndsOn] = useState(''); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function load() { const result = await request<{ leaveRequests: LeaveRequest[] }>(`/api/leave-requests?scope=${scope}`); setRequests(result.leaveRequests); }
  useEffect(() => { void load().catch((caught) => setError(caught instanceof Error ? caught.message : 'İzin kayıtları yüklenemedi')); }, [scope]);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { await request('/api/leave-requests', { method: 'POST', body: JSON.stringify({ startsOn, endsOn, reason }) }); setStartsOn(''); setEndsOn(''); setReason(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin talebi gönderilemedi'); } finally { setBusy(false); } }
  async function change(item: LeaveRequest, next: 'cancelled' | 'approved' | 'rejected') { setBusy(true); setError(''); try { await request(`/api/leave-requests/${item.id}`, { method: 'PATCH', body: JSON.stringify({ version: item.version, status: next }) }); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin kaydı güncellenemedi'); } finally { setBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">İZİN & MÜSAİTLİK</span><h1>İzin ve müsaitlik</h1><p>Müsaitlik aralıklarını ve izin taleplerini tek kişisel akışta yönet. Kişisel ayrıntılar ekip özetine açılmaz.</p></div>{admin && <select value={scope} onChange={(event) => setScope(event.target.value as 'mine' | 'workspace')} aria-label="İzin kapsamı"><option value="mine">İzinlerim</option><option value="workspace">Ekip izinleri</option></select>}</div><AvailabilityEditor profile={profile} onSaved={onProfileSaved} />{scope === 'mine' && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">YENİ TALEP</span><h2>İzin talebi oluştur</h2><p>Çakışan bekleyen/onaylı izinler sunucuda reddedilir.</p></div></div><div className="form-grid"><label>Başlangıç<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Bitiş<input type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required /></label><label className="full">Neden<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={2} maxLength={1000} required /></label></div><div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Gönderiliyor…' : 'İzin talebi gönder'}</button></div></form>}{error && <ErrorBox error={error} />}<section className="panel"><div className="table-toolbar"><b>{requests.length} kayıt</b><span> · {scope === 'workspace' ? 'admin onay kuyruğu' : 'kişisel izin geçmişi'}</span></div>{requests.length ? requests.map((item) => <div className="compact-row" key={item.id}><div><b>{scope === 'workspace' && item.ownerName ? `${item.ownerName} · ` : ''}{date(item.startsOn)} – {date(item.endsOn)}</b><small>{item.reason}{item.reviewerNote ? ` · ${item.reviewerNote}` : ''}</small></div><div className="top-actions"><span className={`pill ${item.status === 'approved' ? 'green' : 'yellow'}`}>{status(item.status)}</span>{scope === 'workspace' && item.status === 'pending' && <><button type="button" className="link-button" disabled={busy} onClick={() => { void change(item, 'approved'); }}>Onayla</button><button type="button" className="link-button" disabled={busy} onClick={() => { void change(item, 'rejected'); }}>Reddet</button></>}{scope === 'mine' && item.status === 'pending' && <button type="button" className="link-button" disabled={busy} onClick={() => { void change(item, 'cancelled'); }}>İptal et</button>}</div></div>) : <div className="empty compact"><b>İzin kaydı yok.</b><span>İzin talebi oluşturduğunda durumunu burada takip edebilirsin.</span></div>}</section></>;
}

export default function SelfServicePanel() {
  const [user, setUser] = useState<User | null>(null); const [profile, setProfile] = useState<Profile | null>(null); const [tab, setTab] = useState<Tab>('earnings'); const [scope, setScope] = useState<'mine' | 'workspace'>('mine'); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const admin = useMemo(() => Boolean(user?.memberships.some((membership) => membership.role === 'admin')), [user]);
  useEffect(() => { Promise.all([request<{ user: User }>('/api/auth/me'), request<{ profile: Profile }>('/api/profile')]).then(([auth, profileResult]) => { setUser(auth.user); setProfile(profileResult.profile); }).catch((caught) => setError(caught instanceof Error ? caught.message : 'Oturum bilgisi yüklenemedi')).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (!admin && scope !== 'mine') setScope('mine'); }, [admin, scope]);
  if (loading) return <div className="loading-screen"><span>Özel çalışma alanı hazırlanıyor…</span></div>;
  if (error || !user || !profile) return <main className="content"><div className="global-error"><b>Bu alan açılamadı.</b><span>{error || 'Oturum açıp tekrar dene.'}</span><a className="button button-soft" href="/">Çalışma alanına dön</a></div></main>;
  return <main className="content"><div className="page-head"><div><span className="eyebrow">KİŞİSEL ÇALIŞMA ALANI</span><h1>Özel kayıtlar</h1><p>{user.displayName} · finans, belgeler, izin ve müsaitlik</p></div><a className="button button-soft" href="/">Çalışma alanına dön</a></div><div className="tab-list" role="tablist" aria-label="Özel kayıt modülleri"><button role="tab" aria-selected={tab === 'earnings'} className={tab === 'earnings' ? 'active' : ''} onClick={() => { setTab('earnings'); setScope('mine'); }}>Hak edişlerim</button><button role="tab" aria-selected={tab === 'documents'} className={tab === 'documents' ? 'active' : ''} onClick={() => { setTab('documents'); setScope('mine'); }}>Belgelerim</button><button role="tab" aria-selected={tab === 'leave'} className={tab === 'leave' ? 'active' : ''} onClick={() => { setTab('leave'); setScope('mine'); }}>İzin & müsaitlik</button></div>{tab === 'earnings' && <EarningsPanel user={user} admin={admin} scope={scope} setScope={setScope} />}{tab === 'documents' && <DocumentsPanel admin={admin} scope={scope} setScope={setScope} />}{tab === 'leave' && <LeavePanel profile={profile} onProfileSaved={setProfile} admin={admin} scope={scope} setScope={setScope} />}</main>;
}
