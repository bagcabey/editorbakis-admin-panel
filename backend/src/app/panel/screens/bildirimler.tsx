'use client';

import { useState } from 'react';
import { api, errorText } from '../api.js';
import { momentText } from '../format.js';
import { Loadable, PageHead, useApi, usePanel } from '../ui.js';
import './bildirimler.css';

type Notification = { id: string; kind: string; resourceType: string; resourceId: string | null; redactedPayload: Record<string, unknown> | null; status: string; createdAt: string; readAt: string | null; lastError: string | null };

const kindText = (kind: string): string => ({
  'task.assigned': 'Sana yeni bir görev verildi.', 'task.submitted': 'Bir görev incelemene sunuldu.', 'task.returned': 'Görevin düzeltme için geri gönderildi.', 'task.accepted': 'Teslimin kabul edildi.', 'work.message': 'Bir eserde yeni mesaj var.',
  'announcement.published': 'Yeni bir duyuru yayınlandı.', 'help.request': 'Yeni bir yardım isteği var.', 'help.request.created': 'Yeni bir yardım isteği var.', 'help.request.updated': 'Yardım isteği güncellendi.', 'help.article.published': 'Kütüphaneye yeni bir yazı eklendi.', 'leave.requested': 'Yeni bir izin isteği var.', 'leave.reviewed': 'İzin isteğin güncellendi.',
}[kind] ?? 'Yeni bir bildirimin var.');
const payloadTitle = (item: Notification): string => { const payload = item.redactedPayload; if (!payload) return ''; const value = payload.title ?? payload.workTitle ?? payload.name; return typeof value === 'string' ? value : ''; };
const isWork = (item: Notification): boolean => ['work', 'editorial_work', 'editor_task', 'task', 'work_message'].includes(item.resourceType);

export default function BildirimlerScreen() {
  const { me, go, notify } = usePanel(); const state = useApi<{ notifications: Notification[] }>('/api/notifications?limit=100'); const [busy, setBusy] = useState<string | 'all' | null>(null); const [error, setError] = useState('');
  async function markRead(item: Notification) { if (item.readAt) return; setBusy(item.id); setError(''); try { await api(`/api/notifications/${item.id}`, 'PATCH', { status: 'read' }); state.reload(); } catch (caught) { setError(errorText(caught)); } finally { setBusy(null); } }
  async function markAll() { const unread = state.data?.notifications.filter((item) => !item.readAt) ?? []; if (!unread.length) return; setBusy('all'); setError(''); try { await Promise.all(unread.map((item) => api(`/api/notifications/${item.id}`, 'PATCH', { status: 'read' }))); state.reload(); notify('Tüm bildirimler okundu.'); } catch (caught) { setError(errorText(caught)); } finally { setBusy(null); } }
  function open(item: Notification) {
    void markRead(item);
    const workId = item.redactedPayload?.workId;
    if (isWork(item)) {
      if (typeof workId === 'string') go('eser', workId);
      else if (item.resourceId && ['work', 'editorial_work'].includes(item.resourceType)) go('eser', item.resourceId);
      else go(me.role === 'editor' ? 'islerim' : 'pano');
      return;
    }
    if (item.resourceType === 'collaboration_announcement' || item.resourceType === 'help_article') go('bilgi');
    else if (item.resourceType === 'help_request') go(me.role === 'admin' ? 'yonetim' : 'bilgi');
    else if (item.resourceType === 'editor_leave_request') go(me.role === 'admin' ? 'yonetim' : 'ayarlar');
  }
  return <section className="bildirimler-screen"><PageHead title="Bildirimler" text="Görev, eser ve ekip gelişmelerini burada takip et."><button type="button" className="dg" onClick={() => { void markAll(); }} disabled={busy === 'all' || !state.data?.notifications.some((item) => !item.readAt)}>{busy === 'all' ? 'İşleniyor…' : 'Tümünü okundu yap'}</button></PageHead>{error && <div className="uyari" role="alert">{error}</div>}<Loadable loading={state.loading} error={state.error} onRetry={state.reload} />{state.data && (state.data.notifications.length ? <div className="bildirim-list">{state.data.notifications.map((item) => <article className={`kutu bildirim-item ${item.readAt ? 'okundu' : 'yeni'}`} key={item.id}><button type="button" className="bildirim-open" onClick={() => open(item)}><span className="bildirim-dot" aria-hidden="true" /><span className="bildirim-copy"><b>{kindText(item.kind)}</b>{payloadTitle(item) && <small>{payloadTitle(item)}</small>}<time dateTime={item.createdAt}>{momentText(item.createdAt)}</time></span></button><div className="bildirim-actions">{item.status === 'failed' ? <span className="rz gec">Gönderilemedi</span> : null}<button type="button" className="dg" onClick={() => { void markRead(item); }} disabled={Boolean(item.readAt) || busy === item.id || busy === 'all'}>{item.readAt ? 'Okundu' : busy === item.id ? 'Kaydediliyor…' : 'Okundu yap'}</button></div></article>)}</div> : <div className="kutu bildirim-empty"><p className="bos">Yeni bildirimin yok.</p></div>)}</section>;
}
