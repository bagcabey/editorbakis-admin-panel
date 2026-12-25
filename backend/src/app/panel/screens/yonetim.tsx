'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, errorText } from '../api.js';
import { dayText, momentText } from '../format.js';
import { Dialog, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import { KIND_LABELS, KIND_TABLES, Sil, silinecekler } from '../sil.js';
import { islemAdi } from './islem-adlari.js';
import './yonetim.css';

type Tab = 'services' | 'authors' | 'announcements' | 'library' | 'help' | 'leave' | 'security' | 'trash';
type CatalogItem = { id: string; code: string; name: string; description: string | null; active: boolean; status: string; version: number; updatedAt: string };
type Author = { id: string; displayName: string; status: string; version: number; email: string | null; phone: string | null; workCount: number; activeProjectCount: number; lastActivityAt: string | null; canManage: boolean };
type Announcement = { id: string; title: string; body: string; status: string; version: number; isRead: boolean; publishedAt: string | null; expiresAt: string | null; createdAt: string; updatedAt: string };
type Article = { id: string; category: string; title: string; body: string; status: string; version: number; publishedAt: string | null; updatedAt: string };
type HelpRequest = { id: string; requesterDisplayName: string; category: string; title: string; body: string; status: string; answer: string | null; version: number; updatedAt: string };
type LeaveRequest = { id: string; ownerName: string; startsOn: string; endsOn: string; reason: string; status: string; reviewerNote: string | null; version: number; createdAt: string };
type SecurityAudit = { id: string; actorDisplayName: string | null; action: string; resourceType: string; allowed: boolean; occurredAt: string };

const TABS: { key: Tab; label: string }[] = [
  { key: 'services', label: 'Hizmetler' }, { key: 'authors', label: 'Yazarlar' }, { key: 'announcements', label: 'Duyurular' },
  { key: 'library', label: 'Kütüphane' }, { key: 'help', label: 'Yardım istekleri' }, { key: 'leave', label: 'İzin istekleri' }, { key: 'security', label: 'Güvenlik' }, { key: 'trash', label: 'Son silinenler' },
];

const statusText = (value: string): string => ({ active: 'Etkin', inactive: 'Devre dışı', archived: 'Arşivde', draft: 'Taslak', published: 'Yayında', open: 'Açık', in_progress: 'İnceleniyor', resolved: 'Çözüldü', closed: 'Kapalı', pending: 'Bekliyor', approved: 'Onaylandı', rejected: 'Geri çevrildi' }[value] ?? 'Durum bilgisi yok');
const categoryText = (value: string): string => ({ general: 'Genel', workflow: 'İş akışı', account: 'Hesap', privacy: 'Gizlilik' }[value] ?? 'Genel');
const dateTimeInput = (value: string | null): string => value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Europe/Istanbul', hour12: false }).replace(' ', 'T').slice(0, 16) : '';
const isoFromInput = (value: string): string | null => value ? new Date(`${value}:00+03:00`).toISOString() : null;

function SectionHead({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="bas"><div><h2>{title}</h2><p>{text}</p></div>{children ? <div className="dgl">{children}</div> : null}</div>;
}

function SectionState({ loading, error, reload }: { loading: boolean; error: string; reload: () => void }) {
  return <Loadable loading={loading} error={error} onRetry={reload} />;
}

function EditDialog({ item, onClose, onSaved }: { item: CatalogItem; onClose: () => void; onSaved: (item: CatalogItem) => void }) {
  const { notify } = usePanel();
  const [name, setName] = useState(item.name); const [description, setDescription] = useState(item.description ?? ''); const [active, setActive] = useState(item.status === 'active');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const result = await api<{ item: CatalogItem }>(`/api/admin/catalog/${item.id}`, 'PATCH', { version: item.version, name, description, status: active ? 'active' : 'inactive' }); onSaved(result.item); notify('Hizmet kaydedildi.'); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title="Hizmeti düzenle" onClose={onClose}><form onSubmit={submit}><div className="pg"><label>Ad<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={240} disabled={busy} /></label><label>Açıklama<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} disabled={busy} /></label><label className="yonetim-check"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} disabled={busy || item.status === 'archived'} /><span><b>Etkin</b><small>Yeni seçimlerde kullanılabilir.</small></span></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Hizmeti kaydet'}</button></div></form></Dialog>;
}

const serviceCode = (name: string): string => {
  const plain = name.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
};

function NewServiceDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { notify } = usePanel();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [domain, setDomain] = useState<'editorial' | 'education'>('editorial');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    const slug = serviceCode(name);
    const code = `${domain}.${slug}`;
    if (!slug) { setError('Hizmet adında en az bir harf ya da rakam olmalı.'); return; }
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/catalog', 'POST', {
        code,
        name: name.trim(),
        domain,
        kind: domain === 'editorial' ? 'client_service' : 'education_program',
        dataClass: domain === 'editorial' ? 'manuscript' : 'student_sensitive',
        workflowTemplateVersion: 1,
        publiclySelectable: true,
        sortOrder: 500,
        description: description.trim() || null,
      });
      onSaved();
      notify('Hizmet eklendi.');
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title="Yeni hizmet" onClose={onClose}>
    <form onSubmit={submit}><div className="pg">
      <label>Ad<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={240} disabled={busy} /></label>
      <label>Alan<select value={domain} onChange={(event) => setDomain(event.target.value === 'education' ? 'education' : 'editorial')} disabled={busy}>
        <option value="editorial">Editörlük hizmeti</option>
        <option value="education">Atölye ve eğitim</option>
      </select></label>
      <label>Açıklama<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} disabled={busy} /></label>
      {error && <div className="uyari" role="alert">{error}</div>}
      </div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Ekleniyor…' : 'Hizmeti ekle'}</button></div>
    </form>
  </Dialog>;
}

function ServiceTab() {
  const state = useApi<{ items: CatalogItem[] }>('/api/admin/catalog'); const [editing, setEditing] = useState<CatalogItem | null>(null); const [adding, setAdding] = useState(false);
  return <section className="yonetim-section"><SectionHead title="Hizmetler" text="Görev verirken ve editör uzmanlıklarında seçilen hizmetler."><button type="button" className="dg ana" onClick={() => setAdding(true)}>Yeni hizmet</button></SectionHead><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.items.length ? state.data.items.map((item) => <article className="kutu yonetim-row" key={item.id}><div><h3>{item.name}</h3><p className="silik">{item.description || 'Açıklama eklenmemiş.'}</p></div><div className="yonetim-row-meta"><span className={`rz ${item.active ? 'tes' : 'yok'}`}>{item.active ? 'Etkin' : item.status === 'archived' ? 'Arşivde' : 'Devre dışı'}</span><button type="button" className="dg" onClick={() => setEditing(item)}>Düzenle</button><Sil kind="service" id={item.id} name={item.name} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">Henüz hizmet kaydı yok.</p></div>}</div>}{adding && <NewServiceDialog onClose={() => setAdding(false)} onSaved={state.reload} />}{editing && <EditDialog item={editing} onClose={() => setEditing(null)} onSaved={() => state.reload()} />}</section>;
}

function AuthorDialog({ author, onClose, onSaved }: { author: Author | null; onClose: () => void; onSaved: () => void }) {
  const { notify } = usePanel();
  const [displayName, setDisplayName] = useState(author?.displayName ?? ''); const [email, setEmail] = useState(author?.email ?? ''); const [phone, setPhone] = useState(author?.phone ?? ''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const fields = { displayName, email: email || null, phone: phone || null }; await (author ? api(`/api/authors/${author.id}`, 'PATCH', { version: author.version, ...fields }) : api('/api/authors', 'POST', fields)); onSaved(); notify(author ? 'Yazar kaydedildi.' : 'Yazar eklendi.'); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title={author ? 'Yazarı düzenle' : 'Yazar ekle'} onClose={onClose}><form onSubmit={submit}><div className="pg"><label>Ad soyad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={160} disabled={busy} /></label><label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} /></label><label>Telefon<input value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} disabled={busy} /></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : author ? 'Yazarı kaydet' : 'Yazarı ekle'}</button></div></form></Dialog>;
}

function AuthorsTab() {
  const state = useApi<{ authors: Author[] }>('/api/authors'); const { notify } = usePanel(); const [editing, setEditing] = useState<Author | null>(null); const [adding, setAdding] = useState(false); const [confirm, setConfirm] = useState<Author | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function archive() { if (!confirm) return; setBusy(true); setError(''); try { await api(`/api/authors/${confirm.id}`, 'DELETE', { version: confirm.version }); setConfirm(null); state.reload(); notify('Yazar arşivlendi.'); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  async function restore(author: Author) { setBusy(true); setError(''); try { await api(`/api/authors/${author.id}/restore`, 'POST', { version: author.version }); state.reload(); notify('Yazar geri alındı.'); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <section className="yonetim-section"><SectionHead title="Yazarlar" text="Yazarların iletişim bilgileri. Arşivlediğin yazarı istediğinde geri alabilirsin."><button type="button" className="dg ana" onClick={() => setAdding(true)}>Yazar ekle</button></SectionHead>{error && !confirm && <div className="uyari" role="alert">{error}</div>}<SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.authors.length ? state.data.authors.map((author) => <article className="kutu yonetim-row" key={author.id}><div><h3>{author.displayName}</h3><p className="silik">{author.email || 'E-posta yok'}, {author.phone || 'Telefon yok'}</p><small>{author.workCount} eser, {author.activeProjectCount} etkin proje</small></div><div className="yonetim-row-meta"><span className={`rz ${author.status === 'active' ? 'tes' : 'yok'}`}>{statusText(author.status)}</span><button type="button" className="dg" onClick={() => setEditing(author)}>Düzenle</button>{author.status === 'active' ? <button type="button" className="dg tehlike" onClick={() => { setError(''); setConfirm(author); }}>Arşivle</button> : <button type="button" className="dg" onClick={() => { void restore(author); }} disabled={busy}>Geri al</button>}<Sil kind="author" id={author.id} name={author.displayName} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">Henüz yazar kaydı yok.</p></div>}</div>}{editing && <AuthorDialog author={editing} onClose={() => setEditing(null)} onSaved={state.reload} />}{adding && <AuthorDialog author={null} onClose={() => setAdding(false)} onSaved={state.reload} />}{confirm && <Dialog title="Yazarı arşivle" onClose={() => { setError(''); setConfirm(null); }}><div className="pg"><p>{confirm.displayName} arşivlenecek. Eser kayıtları silinmez.</p>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button type="button" className="dg" onClick={() => { setError(''); setConfirm(null); }}>Vazgeç</button><button type="button" className="dg tehlike" onClick={() => { void archive(); }} disabled={busy}>{busy ? 'Arşivleniyor…' : 'Arşivle'}</button></div></Dialog>}</section>;
}

type AnnouncementDraft = { id?: string; version?: number; title: string; body: string; status: string; expiresAt: string };
function AnnouncementDialog({ draft, onClose, onSaved }: { draft: AnnouncementDraft; onClose: () => void; onSaved: () => void }) {
  const { notify } = usePanel();
  const [value, setValue] = useState(draft); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const body = { title: value.title, body: value.body, status: value.status, expiresAt: isoFromInput(value.expiresAt) }; if (value.id) await api(`/api/collaboration/announcements/${value.id}`, 'PATCH', { ...body, version: value.version }); else await api('/api/collaboration/announcements', 'POST', body); onSaved(); notify(value.id ? 'Duyuru kaydedildi.' : 'Duyuru oluşturuldu.'); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title={value.id ? 'Duyuruyu düzenle' : 'Duyuru yaz'} onClose={onClose}><form onSubmit={submit}><div className="pg"><label>Başlık<input value={value.title} onChange={(event) => setValue({ ...value, title: event.target.value })} required maxLength={240} disabled={busy} /></label><label>Metin<textarea value={value.body} onChange={(event) => setValue({ ...value, body: event.target.value })} required maxLength={12000} disabled={busy} /></label><label>Durum<select value={value.status} onChange={(event) => setValue({ ...value, status: event.target.value })} disabled={busy}><option value="draft">Taslak</option><option value="published">Yayınla</option><option value="archived">Arşive al</option></select></label><label>Son geçerlilik tarihi ve saati<input type="datetime-local" value={value.expiresAt} onChange={(event) => setValue({ ...value, expiresAt: event.target.value })} disabled={busy} /></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : value.id ? 'Duyuruyu kaydet' : 'Duyuruyu oluştur'}</button></div></form></Dialog>;
}

function AnnouncementsTab() {
  const state = useApi<{ announcements: Announcement[] }>('/api/collaboration/announcements'); const [draft, setDraft] = useState<AnnouncementDraft | null>(null);
  return <section className="yonetim-section"><SectionHead title="Duyurular" text="Ekibe görünen duyuruları taslakta tut, yayınla veya düzenle."><button type="button" className="dg ana" onClick={() => setDraft({ title: '', body: '', status: 'draft', expiresAt: '' })}>Duyuru yaz</button></SectionHead><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.announcements.length ? state.data.announcements.map((item) => <article className="kutu yonetim-row" key={item.id}><div><h3>{item.title}</h3><p>{item.body}</p><small>{item.expiresAt ? `Son geçerlilik: ${momentText(item.expiresAt)}` : 'Süresiz'}</small></div><div className="yonetim-row-meta"><span className={`rz ${item.status === 'published' ? 'tes' : 'yok'}`}>{statusText(item.status)}</span><button type="button" className="dg" onClick={() => setDraft({ id: item.id, version: item.version, title: item.title, body: item.body, status: item.status, expiresAt: dateTimeInput(item.expiresAt) })}>Düzenle</button><Sil kind="announcement" id={item.id} name={item.title} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">Henüz duyuru yok. İlk duyuruyu yazarak ekibi bilgilendir.</p></div>}</div>}{draft && <AnnouncementDialog draft={draft} onClose={() => setDraft(null)} onSaved={state.reload} />}</section>;
}

type ArticleDraft = { id?: string; version?: number; category: string; title: string; body: string; status: string };
function ArticleDialog({ draft, onClose, onSaved }: { draft: ArticleDraft; onClose: () => void; onSaved: () => void }) {
  const { notify } = usePanel();
  const [value, setValue] = useState(draft); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const body = { category: value.category, title: value.title, body: value.body, status: value.status }; if (value.id) await api(`/api/collaboration/library/${value.id}`, 'PATCH', { ...body, version: value.version }); else await api('/api/collaboration/library', 'POST', body); onSaved(); notify(value.id ? 'Kütüphane yazısı kaydedildi.' : 'Kütüphane yazısı oluşturuldu.'); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title={value.id ? 'Kütüphane yazısını düzenle' : 'Kütüphaneye yaz'} onClose={onClose}><form onSubmit={submit}><div className="pg"><label>Kategori<select value={value.category} onChange={(event) => setValue({ ...value, category: event.target.value })} disabled={busy}><option value="general">Genel</option><option value="workflow">İş akışı</option><option value="account">Hesap</option><option value="privacy">Gizlilik</option></select></label><label>Başlık<input value={value.title} onChange={(event) => setValue({ ...value, title: event.target.value })} required maxLength={240} disabled={busy} /></label><label>Metin<textarea value={value.body} onChange={(event) => setValue({ ...value, body: event.target.value })} required maxLength={12000} disabled={busy} /></label><label>Durum<select value={value.status} onChange={(event) => setValue({ ...value, status: event.target.value })} disabled={busy}><option value="draft">Taslak</option><option value="published">Yayınla</option><option value="archived">Arşive al</option></select></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : value.id ? 'Yazıyı kaydet' : 'Yazıyı oluştur'}</button></div></form></Dialog>;
}

function LibraryTab() {
  const state = useApi<{ articles: Article[] }>('/api/collaboration/library?limit=100'); const [draft, setDraft] = useState<ArticleDraft | null>(null);
  return <section className="yonetim-section"><SectionHead title="Kütüphane" text="Ekibin başvuracağı kısa bilgi yazılarını düzenle ve yayınla."><button type="button" className="dg ana" onClick={() => setDraft({ category: 'general', title: '', body: '', status: 'draft' })}>Kütüphaneye yaz</button></SectionHead><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.articles.length ? state.data.articles.map((item) => <article className="kutu yonetim-row" key={item.id}><div><h3>{item.title}</h3><p className="silik">{categoryText(item.category)}: {item.body.slice(0, 180)}{item.body.length > 180 ? '…' : ''}</p></div><div className="yonetim-row-meta"><span className={`rz ${item.status === 'published' ? 'tes' : 'yok'}`}>{statusText(item.status)}</span><button type="button" className="dg" onClick={() => setDraft({ id: item.id, version: item.version, category: item.category, title: item.title, body: item.body, status: item.status })}>Düzenle</button><Sil kind="article" id={item.id} name={item.title} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">Kütüphanede yazı yok. Ekibin işine yarayacak ilk yazıyı ekle.</p></div>}</div>}{draft && <ArticleDialog draft={draft} onClose={() => setDraft(null)} onSaved={state.reload} />}</section>;
}

function HelpDialog({ request, onClose, onSaved }: { request: HelpRequest; onClose: () => void; onSaved: () => void }) {
  const { notify } = usePanel();
  const [status, setStatus] = useState(request.status); const [answer, setAnswer] = useState(request.answer ?? ''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { await api(`/api/collaboration/help-requests/${request.id}`, 'PATCH', { status, answer: answer || null, version: request.version }); onSaved(); notify('Yardım isteği güncellendi.'); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title="Yardım isteğini yanıtla" onClose={onClose}><form onSubmit={submit}><div className="pg"><div className="kutu yonetim-detail"><b>{request.title}</b><p>{request.body}</p><small>{request.requesterDisplayName}, {categoryText(request.category)}</small></div><label>Durum<select value={status} onChange={(event) => setStatus(event.target.value)} disabled={busy}><option value="open">Açık</option><option value="in_progress">İnceleniyor</option><option value="resolved">Çözüldü</option><option value="closed">Kapalı</option></select></label><label>Yanıt<textarea value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={12000} disabled={busy} /></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Yanıtı kaydet'}</button></div></form></Dialog>;
}

function HelpTab() {
  const state = useApi<{ requests: HelpRequest[] }>('/api/collaboration/help-requests?limit=100'); const [selected, setSelected] = useState<HelpRequest | null>(null);
  return <section className="yonetim-section"><SectionHead title="Yardım istekleri" text="Ekibin yardım taleplerini oku, yanıtla ve durumunu güncel tut." /><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.requests.length ? state.data.requests.map((request) => <article className="kutu yonetim-row" key={request.id}><div><h3>{request.title}</h3><p className="silik">{request.requesterDisplayName}, {categoryText(request.category)}: {request.body.slice(0, 180)}{request.body.length > 180 ? '…' : ''}</p><small>{request.answer ? 'Yanıtlandı' : 'Yanıt bekliyor'}</small></div><div className="yonetim-row-meta"><span className="rz">{statusText(request.status)}</span><button type="button" className="dg" onClick={() => setSelected(request)}>Aç ve yanıtla</button><Sil kind="help" id={request.id} name={request.title} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">Bekleyen yardım isteği yok.</p></div>}</div>}{selected && <HelpDialog request={selected} onClose={() => setSelected(null)} onSaved={state.reload} />}</section>;
}

function LeaveDialog({ request, onClose, onReview, busy, error }: { request: LeaveRequest; onClose: () => void; onReview: (status: 'approved' | 'rejected', note: string) => Promise<void>; busy: boolean; error: string }) {
  const [note, setNote] = useState(''); const [choice, setChoice] = useState<'approved' | 'rejected' | null>(null);
  if (choice) return <Dialog title={choice === 'approved' ? 'İzin isteğini onayla' : 'İzin isteğini geri çevir'} onClose={() => setChoice(null)}><form onSubmit={(event) => { event.preventDefault(); void onReview(choice, note); }}><div className="pg"><p>{request.ownerName} için {dayText(request.startsOn, true)} – {dayText(request.endsOn, true)} tarihli istek {choice === 'approved' ? 'onaylanacak' : 'geri çevrilecek'}.</p><label>Not (istersen)<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} disabled={busy} /></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button type="button" className="dg" onClick={() => setChoice(null)}>Vazgeç</button><button className={`dg ${choice === 'rejected' ? 'tehlike' : 'ana'}`} disabled={busy}>{busy ? 'Kaydediliyor…' : choice === 'approved' ? 'Onayla' : 'Geri çevir'}</button></div></form></Dialog>;
  return <Dialog title="İzin isteğini incele" onClose={onClose}><div className="pg"><p><b>{request.ownerName}</b>, {dayText(request.startsOn, true)} – {dayText(request.endsOn, true)} tarihleri için izin istiyor.</p><div className="kutu yonetim-detail"><p>{request.reason}</p></div></div><div className="pa"><button type="button" className="dg tehlike" onClick={() => setChoice('rejected')}>Geri çevir</button><button type="button" className="dg ana" onClick={() => setChoice('approved')}>Onayla</button></div></Dialog>;
}

function LeaveTab() {
  const state = useApi<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests?scope=workspace'); const { notify } = usePanel(); const [selected, setSelected] = useState<LeaveRequest | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function review(status: 'approved' | 'rejected', note: string) { if (!selected) return; setBusy(true); setError(''); try { await api(`/api/leave-requests/${selected.id}`, 'PATCH', { version: selected.version, status, reviewerNote: note || null }); setSelected(null); state.reload(); notify(status === 'approved' ? 'İzin isteği onaylandı.' : 'İzin isteği geri çevrildi.'); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <section className="yonetim-section"><SectionHead title="İzin istekleri" text="İzin taleplerini incele; onayla ya da geri çevir." /><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.leaveRequests.length ? state.data.leaveRequests.map((request) => <article className="kutu yonetim-row" key={request.id}><div><h3>{request.ownerName}</h3><p>{dayText(request.startsOn, true)} – {dayText(request.endsOn, true)}</p><small>{request.reason}{request.reviewerNote ? `, ${request.reviewerNote}` : ''}</small></div><div className="yonetim-row-meta"><span className={`rz ${request.status === 'approved' ? 'tes' : request.status === 'rejected' ? 'gec' : 'yok'}`}>{statusText(request.status)}</span>{request.status === 'pending' && <button type="button" className="dg" onClick={() => { setError(''); setSelected(request); }}>İncele</button>}<Sil kind="leave" id={request.id} name={`${request.ownerName} izin isteği`} onDone={state.reload} /></div></article>) : <div className="kutu"><p className="bos">İzin isteği yok.</p></div>}</div>}{selected && <LeaveDialog request={selected} onClose={() => setSelected(null)} onReview={review} busy={busy} error={error} />}</section>;
}

function SecurityTab() {
  const state = useApi<{ audit: SecurityAudit[] }>('/api/admin/security?scope=workspace&limit=50');
  return <section className="yonetim-section"><SectionHead title="Güvenlik" text="Panelde kim, ne zaman, ne yaptı; hangi deneme engellendi." /><SectionState loading={state.loading} error={state.error} reload={state.reload} />{state.data && <div className="yonetim-list">{state.data.audit.length ? state.data.audit.map((event) => <article className="kutu guvenlik-row" key={event.id}><span className={`guvenlik-isaret ${event.allowed ? 'iyi' : 'kotu'}`} aria-hidden="true">{event.allowed ? '✓' : '!'}</span><div><h3>{islemAdi(event)}{event.allowed ? '' : ' (engellendi)'}</h3><p>{event.actorDisplayName || 'Sistem'}</p><small>{momentText(event.occurredAt)}</small></div></article>) : <div className="kutu"><p className="bos">Görüntülenecek güvenlik olayı yok.</p></div>}</div>}</section>;
}

type TrashItem = { id: string; kind: string; title: string; mode: 'delete' | 'hide'; counts: Record<string, number>; deletedAt: string; deletedBy: string | null };

function TrashTab() {
  const { notify } = usePanel();
  const state = useApi<{ items: TrashItem[] }>('/api/admin/trash');
  const [confirm, setConfirm] = useState<TrashItem | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function act(item: TrashItem, method: 'POST' | 'DELETE') {
    setBusy(item.id); setError('');
    try {
      await api(`/api/admin/trash/${item.id}`, method);
      notify(method === 'POST' ? 'Kayıt geri alındı.' : 'Kayıt kalıcı olarak silindi.');
      setConfirm(null); state.reload();
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(''); }
  }

  return <section className="yonetim-section">
    <SectionHead title="Son silinenler" text="Sildiğin kayıtlar burada durur. Geri alabilir ya da kalıcı olarak silebilirsin." />
    {error && !confirm ? <div className="uyari" role="alert">{error}</div> : null}
    <SectionState loading={state.loading} error={state.error} reload={state.reload} />
    {state.data ? <div className="yonetim-list">{state.data.items.length ? state.data.items.map((item) => <article className="kutu yonetim-row" key={item.id}>
      <div><h3>{item.title}</h3><p className="silik">{[KIND_LABELS[item.kind] ?? 'Kayıt', ...(item.mode === 'delete' ? silinecekler(item.counts, KIND_TABLES[item.kind]) : [])].join(', ')}</p><small>{momentText(item.deletedAt)}</small></div>
      <div className="yonetim-row-meta"><button type="button" className="dg" disabled={Boolean(busy)} aria-label={`${item.title}: Geri al`} onClick={() => { void act(item, 'POST'); }}>{busy === item.id && !confirm ? 'Geri alınıyor…' : 'Geri al'}</button>
        <button type="button" className="dg tehlike" disabled={Boolean(busy)} aria-label={`${item.title}: Kalıcı sil`} onClick={() => { setError(''); setConfirm(item); }}>Kalıcı sil</button></div>
    </article>) : <div className="kutu"><p className="bos">Silinmiş kayıt yok.</p></div>}</div> : null}
    {confirm ? <Dialog title="Kalıcı olarak silinsin mi?" onClose={() => { if (!busy) setConfirm(null); }}>
      <div className="pg"><p><b>{confirm.title}</b> bir daha geri alınamaz.</p>{error ? <div className="uyari" role="alert">{error}</div> : null}</div>
      <div className="pa"><button type="button" className="dg" disabled={Boolean(busy)} onClick={() => setConfirm(null)}>Vazgeç</button><button type="button" className="dg tehlike" disabled={Boolean(busy)} onClick={() => { void act(confirm, 'DELETE'); }}>{busy ? 'Siliniyor…' : 'Kalıcı sil'}</button></div>
    </Dialog> : null}
  </section>;
}

export default function YonetimScreen() {
  const { me } = usePanel(); const [tab, setTab] = useState<Tab>('services');
  useEffect(() => { if (me.role !== 'admin') setTab('services'); }, [me.role]);
  if (me.role !== 'admin') return <section className="yonetim-screen"><PageHead title="Yönetim" text="Bu alan yalnızca yöneticinin hesabına açıktır." /><div className="uyari" role="alert">Yönetim ekranına erişim yetkin yok.</div></section>;
  const content: Record<Tab, ReactNode> = { services: <ServiceTab />, authors: <AuthorsTab />, announcements: <AnnouncementsTab />, library: <LibraryTab />, help: <HelpTab />, leave: <LeaveTab />, security: <SecurityTab />, trash: <TrashTab /> };
  return <section className="yonetim-screen"><div className="yonetim-heading"><PageHead title="Yönetim" text="Hizmetleri, yazarları, ekip duyurularını ve güvenlik kayıtlarını tek yerden yönet." /></div><div className="sekme yonetim-tabs" role="group" aria-label="Yönetim bölümleri">{TABS.map((item) => <button key={item.key} type="button" aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>{content[tab]}</section>;
}
