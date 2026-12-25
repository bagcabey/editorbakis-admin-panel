'use client';

import { useState, type FormEvent } from 'react';
import { api, errorText } from '../api.js';
import { momentText } from '../format.js';
import { Dialog, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import './bilgi.css';

type Announcement = { id: string; title: string; body: string; status: string; isRead: boolean; publishedAt: string | null; createdAt: string };
type Article = { id: string; category: string; title: string; body: string; status: string; version: number; publishedAt: string | null; updatedAt: string };
type HelpRequest = { id: string; title: string; body: string; category: string; status: string; answer: string | null; version: number; updatedAt: string };

const categoryText = (value: string): string => ({ general: 'Genel', workflow: 'İş akışı', account: 'Hesap', privacy: 'Gizlilik' }[value] ?? 'Genel');
const statusText = (value: string): string => ({ open: 'Açık', in_progress: 'İnceleniyor', resolved: 'Çözüldü', closed: 'Kapalı' }[value] ?? 'Bekliyor');

function HelpRequestDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState('general'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { await api('/api/collaboration/help-requests', 'POST', { category, title, body }); onSaved(); onClose(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); } }
  return <Dialog title="Yardım isteği oluştur" onClose={onClose}><form onSubmit={submit}><div className="pg"><label>Kategori<select value={category} onChange={(event) => setCategory(event.target.value)} disabled={busy}><option value="general">Genel</option><option value="workflow">İş akışı</option><option value="account">Hesap</option><option value="privacy">Gizlilik</option></select></label><label>Başlık<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={240} disabled={busy} /></label><label>Ne konuda yardıma ihtiyacın var?<textarea value={body} onChange={(event) => setBody(event.target.value)} required maxLength={8000} disabled={busy} /></label>{error && <div className="uyari" role="alert">{error}</div>}</div><div className="pa"><button className="dg ana" disabled={busy}>{busy ? 'Gönderiliyor…' : 'Yardım isteğini gönder'}</button></div></form></Dialog>;
}

function ArticleDialog({ article, onClose }: { article: Article; onClose: () => void }) {
  return <Dialog title={article.title} onClose={onClose}><div className="pg bilgi-article-detail"><p className="silik">{categoryText(article.category)}{article.updatedAt ? `, ${momentText(article.updatedAt)}` : ''}</p><p>{article.body}</p></div></Dialog>;
}

export default function BilgiScreen() {
  const { notify } = usePanel();
  const announcements = useApi<{ announcements: Announcement[] }>('/api/collaboration/announcements');
  const articles = useApi<{ articles: Article[] }>('/api/collaboration/library?status=published&limit=100');
  const requests = useApi<{ requests: HelpRequest[] }>('/api/collaboration/help-requests?limit=100');
  const [helpOpen, setHelpOpen] = useState(false); const [article, setArticle] = useState<Article | null>(null); const [busyRead, setBusyRead] = useState<string | null>(null); const [readError, setReadError] = useState('');
  async function markRead(item: Announcement) { if (item.isRead) return; setBusyRead(item.id); setReadError(''); try { await api(`/api/collaboration/announcements/${item.id}/read`, 'POST', {}); announcements.reload(); notify('Duyuru okundu olarak işaretlendi.'); } catch (caught) { setReadError(errorText(caught)); } finally { setBusyRead(null); } }
  return <section className="bilgi-screen"><PageHead title="Bilgi" text="Duyuruları takip et, kütüphaneye göz at ve ihtiyaç olduğunda yardım iste."><button type="button" className="dg ana" onClick={() => setHelpOpen(true)}>Yardım iste</button></PageHead>
    {readError && <div className="uyari" role="alert">{readError}</div>}
    <div className="bilgi-grid">
      <section className="kutu bilgi-panel"><div className="bilgi-panel-head"><div><h2>Duyurular</h2><p className="silik">Okuduğun duyuruları kendin işaretle.</p></div></div><Loadable loading={announcements.loading} error={announcements.error} onRetry={announcements.reload} />{announcements.data && (announcements.data.announcements.length ? <div className="bilgi-list">{announcements.data.announcements.map((item) => <article className={`bilgi-item ${item.isRead ? '' : 'okunmadi'}`} key={item.id}><div><h3>{item.title}</h3><p>{item.body}</p><small>{item.publishedAt ? momentText(item.publishedAt) : momentText(item.createdAt)}</small></div><button type="button" className="dg" onClick={() => { void markRead(item); }} disabled={item.isRead || busyRead === item.id}>{item.isRead ? 'Okundu' : busyRead === item.id ? 'Kaydediliyor…' : 'Okundu yap'}</button></article>)}</div> : <p className="bos">Şu an yayınlanmış duyuru yok.</p>)}</section>
      <section className="kutu bilgi-panel"><div className="bilgi-panel-head"><div><h2>Kütüphane</h2><p className="silik">Ekibin ortak bilgi notları.</p></div></div><Loadable loading={articles.loading} error={articles.error} onRetry={articles.reload} />{articles.data && (articles.data.articles.length ? <div className="bilgi-list">{articles.data.articles.map((item) => <article className="bilgi-item" key={item.id}><div><h3>{item.title}</h3><p className="silik">{categoryText(item.category)}: {item.body.slice(0, 180)}{item.body.length > 180 ? '…' : ''}</p></div><button type="button" className="dg" onClick={() => setArticle(item)}>Oku</button></article>)}</div> : <p className="bos">Kütüphanede yayınlanmış yazı yok.</p>)}</section>
      <section className="kutu bilgi-panel bilgi-help"><div className="bilgi-panel-head"><div><h2>Yardım isteklerim</h2><p className="silik">Gönderdiğin taleplerin son durumunu izle.</p></div></div><Loadable loading={requests.loading} error={requests.error} onRetry={requests.reload} />{requests.data && (requests.data.requests.length ? <div className="bilgi-list">{requests.data.requests.map((item) => <article className="bilgi-item" key={item.id}><div><h3>{item.title}</h3><p className="silik">{categoryText(item.category)}: {item.answer ? item.answer : 'Yanıt bekliyor'}</p></div><span className="rz">{statusText(item.status)}</span></article>)}</div> : <p className="bos">Henüz yardım isteği göndermedin.</p>)}</section>
    </div>
    {helpOpen && <HelpRequestDialog onClose={() => setHelpOpen(false)} onSaved={() => { requests.reload(); notify('Yardım isteğin gönderildi.'); }} />}
    {article && <ArticleDialog article={article} onClose={() => setArticle(null)} />}
  </section>;
}
