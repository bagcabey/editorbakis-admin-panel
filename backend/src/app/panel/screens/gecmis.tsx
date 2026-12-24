import { useState } from 'react';
import { momentText } from '../format.js';
import { Empty, Loadable, useApi } from '../ui.js';
import './gecmis.css';

type AuditItem = { id: string; action: string; resourceType: string; allowed: boolean; occurredAt: string; actorDisplayName: string | null };

const ACTIONS: Record<string, string> = {
  'work.created': 'Eser eklendi', 'work.updated': 'Eser bilgileri değişti', 'work.archived': 'Eser arşive kaldırıldı', 'work.restored': 'Eser arşivden çıkarıldı',
  'work.message.created': 'Mesaj yazıldı',
  'task.assigned': 'Görev verildi', 'task.accepted': 'Görev kabul edildi', 'task.submitted': 'İş teslim edildi', 'task.returned': 'İş düzeltmeye geri gönderildi',
  'revision.created': 'Düzeltme turu açıldı', 'revision.status_changed': 'Düzeltme turunun durumu değişti',
  'review.created': 'İnceleme açıldı', 'review.status_changed': 'İncelemenin durumu değişti',
  'operation.review_requested': 'İnceleme istendi', 'operation.review_started': 'İnceleme başladı', 'operation.review_approved': 'İnceleme onaylandı', 'operation.revision_requested': 'Düzeltme istendi',
  'quality_check.updated': 'Kalite kontrolü güncellendi', 'delivery.created': 'Teslim hazırlandı', 'delivery.status_changed': 'Teslimin durumu değişti',
  'workshop.created': 'Atölye açıldı', 'workshop.updated': 'Atölye bilgileri değişti', 'workshop.archived': 'Atölye arşive kaldırıldı', 'workshop.restored': 'Atölye arşivden çıkarıldı',
  'student.created': 'Katılımcı eklendi', 'student.updated': 'Katılımcı bilgileri değişti', 'student.withdrawn': 'Katılımcı ayrıldı',
  'session.created': 'Oturum eklendi', 'session.rescheduled': 'Oturumun zamanı değişti', 'session.cancelled': 'Oturum iptal edildi', 'workshop.session.updated': 'Oturum güncellendi',
  'weekly_plan.created': 'Haftalık plan eklendi', 'weekly_plan.updated': 'Haftalık plan değişti', 'weekly_plan.closed': 'Haftalık plan kapatıldı',
  'homework.created': 'Ödev eklendi', 'workshop.homework.created': 'Ödev eklendi', 'workshop.homework.updated': 'Ödev değişti', 'workshop.homework.excused': 'Katılımcı ödevden muaf tutuldu',
  'workshop.homework.submission.created': 'Ödev teslim alındı', 'workshop.homework.submission.updated': 'Ödev teslimi değişti', 'workshop.homework.feedback.created': 'Ödeve geri bildirim yazıldı',
  'workshop.attendance.recorded': 'Yoklama işlendi', 'workshop.consent.created': 'Veli izni kaydedildi', 'workshop.consent.updated': 'Veli izni değişti', 'workshop.consent.revoked': 'Veli izni geri alındı',
};
const KINDS: Record<string, string> = {
  work: 'Eser kaydı', project: 'Eser kaydı', project_service: 'Hizmet kaydı', project_operation: 'İş adımı', editor_task: 'Görev', review: 'İnceleme', quality_check: 'Kalite kontrolü',
  revision_round: 'Düzeltme turu', delivery_event: 'Teslim', delivery_approval: 'Teslim onayı', file_version: 'Dosya bağlantısı', cohort: 'Atölye', student: 'Katılımcı', enrollment: 'Katılımcı',
  workshop_session: 'Oturum', session: 'Oturum', weekly_plan: 'Haftalık plan', homework_assignment: 'Ödev', attendance: 'Yoklama',
};
/** Karşılığı olmayan işlem ham kodla değil, kaydın türüyle anlatılır. */
const actionText = (item: AuditItem): string => ACTIONS[item.action] ?? `${KINDS[item.resourceType] ?? 'Kayıt'} güncellendi`;

function GecmisList({ path }: { path: string }) {
  const history = useApi<{ audit: AuditItem[] }>(`${path}?limit=50`);
  if (history.loading || history.error || !history.data) return <Loadable loading={history.loading} error={history.error} onRetry={history.reload} />;
  if (!history.data.audit.length) return <Empty>Henüz işlem kaydı yok.</Empty>;
  return <ol className="gecmis-liste">{history.data.audit.map((item) => <li key={item.id}>
    <b>{actionText(item)}{item.allowed ? '' : ' (izin verilmedi)'}</b>
    <span className="silik">{item.actorDisplayName ? `${item.actorDisplayName}, ` : ''}<time dateTime={item.occurredAt}>{momentText(item.occurredAt)}</time></span>
  </li>)}</ol>;
}

/** Kim, neyi, ne zaman değiştirdi. Liste ancak açılınca yüklenir. */
export function IslemGecmisi({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  return <details className="kutu gecmis" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>İşlem geçmişi</summary>
    {open ? <GecmisList path={path} /> : null}
  </details>;
}
