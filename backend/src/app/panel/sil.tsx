'use client';

import { useEffect, useState } from 'react';
import { api, errorText } from './api.js';
import { Dialog, usePanel } from './ui.js';

export type SilKind = 'service' | 'author' | 'announcement' | 'article' | 'help' | 'leave' | 'invitation' | 'member'
  | 'node' | 'deal' | 'movement' | 'payable' | 'workshop' | 'session' | 'plan' | 'homework' | 'student' | 'calendar'
  | 'work' | 'file' | 'message' | 'task';
type Preview = { title: string; mode: 'delete' | 'hide'; rootTable: string; counts: Record<string, number>; kept: Record<string, number> };

export const KIND_LABELS: Record<string, string> = {
  service: 'Hizmet', author: 'Yazar', announcement: 'Duyuru', article: 'Kütüphane yazısı', help: 'Yardım isteği', leave: 'İzin isteği', invitation: 'Davet', member: 'Ekip üyesi',
  node: 'Kutu', deal: 'Anlaşma', movement: 'Para hareketi', payable: 'Editör alacağı', workshop: 'Atölye', session: 'Atölye oturumu', plan: 'Haftalık plan', homework: 'Ödev',
  student: 'Katılımcı', calendar: 'Takvim kaydı', work: 'Eser', file: 'Dosya', message: 'Mesaj', task: 'Görev',
};

const TABLES: Record<string, string> = {
  work: 'eser', project: 'eser', project_service: 'hizmet kaydı', project_operation: 'iş adımı', editor_task: 'görev', file_version: 'dosya', work_message: 'mesaj',
  cohort: 'atölye', workshop_session: 'atölye oturumu', weekly_plan: 'haftalık plan', homework_assignment: 'ödev', student_record: 'katılımcı', calendar_entry: 'takvim kaydı',
  finance_node: 'muhasebe kutusu', finance_deal: 'anlaşma', finance_movement: 'para hareketi', finance_payable: 'editör alacağı',
};

/** Kullanıcının tek kayıt olarak gördüğü, veritabanında iki satır tutan kayıtlar: eser ve görev. */
const PAIRS = [['work', 'project'], ['project_operation', 'editor_task']];

/** Her silinebilir türün veritabanındaki kök tablosu; çöp listesinde kaydın kendisini saymamak için. */
export const KIND_TABLES: Record<string, string> = {
  service: 'service_catalog_item', author: 'author', announcement: 'collaboration_announcement', article: 'help_article', help: 'help_request', leave: 'editor_leave_request',
  invitation: 'workspace_invitation', member: 'workspace_membership', node: 'finance_node', deal: 'finance_deal', movement: 'finance_movement', payable: 'finance_payable',
  workshop: 'cohort', session: 'workshop_session', plan: 'weekly_plan', homework: 'homework_assignment', student: 'student_record', calendar: 'calendar_entry',
  work: 'work', file: 'file_version', message: 'work_message', task: 'project_operation',
};

/** Tablo sayımlarını okunur satırlara çevirir; kaydın kendisi sayılmaz, iç tablolar tek satırda toplanır. */
export function silinecekler(counts: Record<string, number>, rootTable = ''): string[] {
  const totals = new Map<string, number>();
  const own = PAIRS.find((pair) => pair.includes(rootTable)) ?? [rootTable];
  let inner = 0;
  for (const [table, raw] of Object.entries(counts)) {
    const count = Number(raw) - (own.includes(table) ? 1 : 0);
    if (count < 1) continue;
    const label = TABLES[table];
    if (label) totals.set(label, Math.max(totals.get(label) ?? 0, count));
    else inner += count;
  }
  const lines = [...totals].map(([label, count]) => `${count} ${label}`);
  if (inner) lines.push(`${inner} bağlı iç kayıt`);
  return lines;
}

const NOTES: Partial<Record<SilKind, string>> = {
  member: 'Hesabı kapanır, açık oturumları sonlanır ve ekip listesinden çıkar. Yaptığı işler ve ödeme kayıtları durur.',
  node: 'Kutunun altındaki kutular ve bu kutulara ait para hareketleri de silinir; kasadaki toplamlar değişir.',
  movement: 'Kutuların bakiyesi yeniden hesaplanır. Bu bir editör ödemesiyse borç yeniden açılır.',
  deal: 'Anlaşmanın taksitleri de silinir.',
  calendar: 'Kayıt bir atölye oturumuna bağlıysa oturum da silinir.',
};

function SilDialog({ kind, id, onClose, onDone, onRestored }: { kind: SilKind; id: string; onClose: () => void; onDone: () => void; onRestored: () => void }) {
  const { notify } = usePanel();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = `/api/admin/records/${kind}/${id}`;

  useEffect(() => {
    let live = true;
    api<Preview>(path).then((data) => { if (live) setPreview(data); }).catch((caught: unknown) => { if (live) setError(errorText(caught)); });
    return () => { live = false; };
  }, [path]);

  async function remove() {
    setBusy(true); setError('');
    try {
      const result = await api<{ trashId: string; title: string }>(path, 'DELETE');
      notify(`${KIND_LABELS[kind]} silindi.`, () => {
        void api(`/api/admin/trash/${result.trashId}`, 'POST').then(() => { notify(`${KIND_LABELS[kind]} geri alındı.`); onRestored(); })
          .catch((caught: unknown) => notify(errorText(caught)));
      });
      onClose(); onDone();
    } catch (caught) { setError(errorText(caught)); setBusy(false); }
  }

  const lines = preview ? silinecekler(preview.counts, preview.rootTable) : [];
  const kept = preview ? silinecekler(preview.kept) : [];
  return <Dialog title={`${KIND_LABELS[kind]} silinsin mi?`} onClose={onClose}>
    <div className="pg">
      {preview ? <p><b>{preview.title}</b></p> : error ? null : <p className="yukleniyor" role="status">Bağlı kayıtlara bakılıyor…</p>}
      {preview && NOTES[kind] ? <p>{NOTES[kind]}</p> : null}
      {preview?.mode === 'hide' && kind !== 'member' ? <p>Eski işlerde kullanıldığı için oralarda adı durur; listelerden ve yeni seçimlerden kalkar.</p> : null}
      {lines.length ? <div><p>Bununla birlikte silinecekler:</p><ul className="sil-liste">{lines.map((line) => <li key={line}>{line}</li>)}</ul></div> : null}
      {kept.length ? <div><p>Silinmeyip duracaklar:</p><ul className="sil-liste">{kept.map((line) => <li key={line}>{line}</li>)}</ul></div> : null}
      {preview ? <p className="silik">Yönetim, Son silinenler bölümünden geri alabilirsin.</p> : null}
      {error ? <div className="uyari" role="alert">{error}</div> : null}
    </div>
    <div className="pa"><button type="button" className="dg" onClick={onClose} disabled={busy}>Vazgeç</button>
      <button type="button" className="dg tehlike" onClick={() => { void remove(); }} disabled={busy || !preview}>{busy ? 'Siliniyor…' : 'Sil'}</button></div>
  </Dialog>;
}

/** Yöneticinin her kayıtta gördüğü silme düğmesi. onRestored verilmezse geri almadan sonra da onDone çalışır. Diğer rollerde hiçbir şey çizmez; yetkiyi sunucu da denetler. */
export function Sil({ kind, id, name, onDone, onRestored = onDone, label = 'Sil', className = 'dg tehlike' }: { kind: SilKind; id: string; name: string; onDone: () => void; onRestored?: () => void; label?: string; className?: string }) {
  const { me } = usePanel();
  const [open, setOpen] = useState(false);
  if (me.role !== 'admin') return null;
  return <><button type="button" className={className} aria-label={`${name}: ${label}`} onClick={() => setOpen(true)}>{label}</button>
    {open ? <SilDialog kind={kind} id={id} onClose={() => setOpen(false)} onDone={onDone} onRestored={onRestored} /> : null}</>;
}
