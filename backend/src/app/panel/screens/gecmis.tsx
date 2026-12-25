import { useState } from 'react';
import { momentText } from '../format.js';
import { Empty, Loadable, useApi } from '../ui.js';
import { islemAdi } from './islem-adlari.js';
import './gecmis.css';

type AuditItem = { id: string; action: string; resourceType: string; allowed: boolean; occurredAt: string; actorDisplayName: string | null };


function GecmisList({ path }: { path: string }) {
  const history = useApi<{ audit: AuditItem[] }>(`${path}?limit=50`);
  if (history.loading || history.error || !history.data) return <Loadable loading={history.loading} error={history.error} onRetry={history.reload} />;
  if (!history.data.audit.length) return <Empty>Henüz işlem kaydı yok.</Empty>;
  return <ol className="gecmis-liste">{history.data.audit.map((item) => <li key={item.id}>
    <b>{islemAdi(item)}{item.allowed ? '' : ' (izin verilmedi)'}</b>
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
