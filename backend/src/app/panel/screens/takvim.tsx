'use client';

import './takvim.css';

import { useMemo, useState, type FormEvent } from 'react';
import { ApiError, api, errorText } from '../api.js';
import { dayText, momentText, todayIso } from '../format.js';
import { Sil } from '../sil.js';
import { Badge, Dialog, Empty, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import type { BoardResponse, BoardTask } from '../types.js';

const ZONE = 'Europe/Istanbul';
const EVENT_KIND_NAMES: Record<CalendarEvent['eventKind'], string> = {
  work: 'Çalışma',
  workshop: 'Atölye oturumu',
  meeting: 'Toplantı',
  delivery: 'Teslim',
  blocked: 'Meşgul',
};

type CalendarEvent = {
  id: string;
  title: string;
  eventKind: 'work' | 'workshop' | 'meeting' | 'delivery' | 'blocked';
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: 'planned' | 'confirmed' | 'completed' | 'cancelled';
  version: number;
  ownerId: string | null;
  ownerName: string | null;
  description: string | null;
  recurrenceSeriesId?: string | null;
};

type CalendarResponse = { events: CalendarEvent[] };
type CalendarItem =
  | { kind: 'event'; event: CalendarEvent }
  | { kind: 'task'; task: BoardTask };

type Month = { year: number; month: number };

const pad = (value: number): string => String(value).padStart(2, '0');
const monthKey = ({ year, month }: Month): string => `${year}-${pad(month + 1)}`;
const dateKey = (date: Date): string => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const monthStart = ({ year, month }: Month): string => `${monthKey({ year, month })}-01T00:00:00+03:00`;
const monthEnd = ({ year, month }: Month): string => `${dateKey(new Date(Date.UTC(year, month + 1, 1)))}T00:00:00+03:00`;

function localDay(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('tr-TR', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
}

function monthDays(month: Month): Date[] {
  const first = new Date(Date.UTC(month.year, month.month, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const count = mondayOffset + daysInMonth > 35 ? 42 : 35;
  return Array.from({ length: count }, (_, index) => new Date(Date.UTC(month.year, month.month, 1 - mondayOffset + index)));
}

function changeMonth(month: Month, amount: number): Month {
  const date = new Date(Date.UTC(month.year, month.month + amount, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

function startOfMonthFromToday(): Month {
  const [year, month] = todayIso().split('-').map(Number);
  return { year: year!, month: month! - 1 };
}

function eventLabel(event: CalendarEvent): string {
  return EVENT_KIND_NAMES[event.eventKind] ?? 'Etkinlik';
}

function eventTone(event: CalendarEvent): string {
  return event.eventKind === 'workshop' ? 'atolye' : 'etkinlik';
}

function isoAt(day: string, time: string): string {
  return `${day}T${time}:00+03:00`;
}

function itemsForDay(items: CalendarItem[], day: string): CalendarItem[] {
  return items.filter((item) => item.kind === 'task' ? item.task.dueOn === day : localDay(item.event.startsAt) === day);
}

function CalendarItemView({ item, onEvent, onTask }: { item: CalendarItem; onEvent: (event: CalendarEvent) => void; onTask: (task: BoardTask) => void }) {
  if (item.kind === 'task') {
    return <button type="button" className="tk-item tk-task" onClick={() => onTask(item.task)}>
      <span className="tk-item-label">Görev teslimi</span>
      <strong>{item.task.workTitle}</strong>
      <span>{item.task.serviceName}</span>
      <span>{item.task.editorName}</span>
    </button>;
  }
  return <button type="button" className={`tk-item tk-${eventTone(item.event)}`} onClick={() => onEvent(item.event)}>
    <span className="tk-item-label">{eventLabel(item.event)}</span>
    {eventLabel(item.event).toLocaleLowerCase('tr').startsWith(item.event.title.toLocaleLowerCase('tr')) ? null : <strong>{item.event.title}</strong>}
    <span>{localTime(item.event.startsAt)}</span>
    <span>{item.event.ownerName ?? 'Ekip takvimi'}</span>
  </button>;
}

function EventForm({ initial, submitLabel, onSubmit, onCancel }: {
  initial: { title: string; eventKind: CalendarEvent['eventKind']; day: string; startsAt: string; endsAt: string; description: string };
  submitLabel: string;
  onSubmit: (value: typeof initial) => Promise<void>;
  onCancel?: () => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!form.title.trim() || !form.day || !form.startsAt || !form.endsAt) { setError('Başlık, gün ve başlangıç-bitiş saatleri gerekli.'); return; }
    if (form.endsAt <= form.startsAt) { setError('Bitiş saati başlangıç saatinden sonra olmalı.'); return; }
    setBusy(true);
    try { await onSubmit({ ...form, title: form.title.trim() }); } catch (caught) { setError(errorText(caught)); setBusy(false); }
  };
  const cancel = async () => {
    if (!onCancel) return;
    setError(''); setBusy(true);
    try { await onCancel(); } catch (caught) { setError(errorText(caught)); setBusy(false); }
  };
  return <form className="tk-form" onSubmit={(event) => { void submit(event); }} aria-busy={busy}>
    <div className="pg">
      <label>Etkinlik adı<input value={form.title} onChange={(event) => update('title', event.target.value)} maxLength={200} required /></label>
      <label>Tür<select value={form.eventKind} onChange={(event) => update('eventKind', event.target.value)} disabled={Boolean(onCancel)}>
        <option value="meeting">Toplantı</option><option value="delivery">Teslim</option><option value="blocked">Meşgul zaman</option><option value="work">Çalışma</option>
      </select></label>
      <div className="tk-form-row"><label>Gün<input type="date" value={form.day} onChange={(event) => update('day', event.target.value)} required /></label><label>Başlangıç<input type="time" value={form.startsAt} onChange={(event) => update('startsAt', event.target.value)} required /></label><label>Bitiş<input type="time" value={form.endsAt} onChange={(event) => update('endsAt', event.target.value)} required /></label></div>
      <label>Açıklama (istersen)<textarea value={form.description} onChange={(event) => update('description', event.target.value)} maxLength={10000} /></label>
    </div>
    {error ? <p className="uyari tk-form-error" role="alert">{error}</p> : null}
    <div className="pa">
      {onCancel && !confirmCancel ? <button type="button" className="dg tehlike" onClick={() => setConfirmCancel(true)} disabled={busy}>Etkinliği iptal et</button> : null}
      {onCancel && confirmCancel ? <><p>Bu etkinlik iptal edilecek. İşlem geri alınamaz.</p><button type="button" className="dg tehlike" onClick={() => { void cancel(); }} disabled={busy}>{busy ? 'İptal ediliyor…' : 'İptali onayla'}</button><button type="button" className="dg" onClick={() => setConfirmCancel(false)} disabled={busy}>Vazgeç</button></> : null}
      {!confirmCancel ? <button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : submitLabel}</button> : null}
    </div>
  </form>;
}

function NewEventDialog({ day, onClose, onSaved }: { day: string; onClose: () => void; onSaved: () => void }) {
  const save = async (value: { title: string; eventKind: CalendarEvent['eventKind']; day: string; startsAt: string; endsAt: string; description: string }) => {
    await api('/api/calendar', 'POST', { title: value.title, description: value.description || null, eventKind: value.eventKind, visibility: 'team_summary', timezone: ZONE, startsAt: isoAt(value.day, value.startsAt), endsAt: isoAt(value.day, value.endsAt) });
    onSaved(); onClose();
  };
  return <Dialog title="Etkinlik ekle" onClose={onClose}><EventForm submitLabel="Takvime ekle" initial={{ title: '', eventKind: 'meeting', day, startsAt: '09:00', endsAt: '10:00', description: '' }} onSubmit={save} /></Dialog>;
}

function EditEventDialog({ event, onClose, onSaved, onConflict }: { event: CalendarEvent; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const guard = async (action: () => Promise<unknown>) => {
    try { await action(); } catch (caught) {
      if (!(caught instanceof ApiError && caught.code.includes('VERSION_CONFLICT'))) throw caught;
      // Form eski veriyi taşıdığı için kapanır; güncel kayıt takvimden yeniden açılır.
      onConflict(); onClose(); return;
    }
    onSaved(); onClose();
  };
  const save = async (value: { title: string; eventKind: CalendarEvent['eventKind']; day: string; startsAt: string; endsAt: string; description: string }) => {
    await guard(() => api(`/api/calendar/${encodeURIComponent(event.id)}`, 'PATCH', { version: event.version, title: value.title, description: value.description || null, startsAt: isoAt(value.day, value.startsAt), endsAt: isoAt(value.day, value.endsAt) }));

  };
  const cancel = async () => {
    await guard(() => api(`/api/calendar/${encodeURIComponent(event.id)}?version=${encodeURIComponent(String(event.version))}`, 'DELETE'));

  };
  return <Dialog title={`${eventLabel(event)} ayrıntısı`} onClose={onClose}><EventForm submitLabel="Değişiklikleri kaydet" initial={{ title: event.title, eventKind: event.eventKind, day: localDay(event.startsAt), startsAt: localTime(event.startsAt), endsAt: localTime(event.endsAt), description: event.description ?? '' }} onSubmit={save} onCancel={cancel} /></Dialog>;
}

function EventReadDialog({ event, canManage, onClose, onEdit, onDeleted }: { event: CalendarEvent; canManage: boolean; onClose: () => void; onEdit: () => void; onDeleted: () => void }) {
  const { me } = usePanel();
  return <Dialog title={event.title} onClose={onClose}>
    <div className="pg tk-event-detail">
      <Badge tone={event.eventKind === 'blocked' ? 'yok' : event.eventKind === 'workshop' ? 'tes' : ''}>{eventLabel(event)}</Badge>
      <p><b>{dayText(localDay(event.startsAt), true)}</b><br />{momentText(event.startsAt)} – {localTime(event.endsAt)}</p>
      {event.ownerName ? <p className="silik">Takvim sahibi: {event.ownerName}</p> : null}
      {event.description ? <p>{event.description}</p> : null}
    </div>
    {canManage || me.role === 'admin' ? <div className="pa"><Sil kind="calendar" id={event.id} name={event.title} onDone={onDeleted} />{canManage ? <button type="button" className="dg ana" onClick={onEdit}>Etkinliği düzenle</button> : null}</div> : null}
  </Dialog>;
}

export default function TakvimScreen() {
  const { me, go, notify } = usePanel();
  const [month, setMonth] = useState<Month>(startOfMonthFromToday);
  const [newDay, setNewDay] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const range = `/api/calendar?from=${encodeURIComponent(monthStart(month))}&to=${encodeURIComponent(monthEnd(month))}`;
  const calendar = useApi<CalendarResponse>(range);
  const board = useApi<BoardResponse>('/api/board');
  const days = useMemo(() => monthDays(month), [month]);
  const monthName = new Date(Date.UTC(month.year, month.month, 1)).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const isCurrentMonth = monthKey(month) === todayIso().slice(0, 7);
  const calendarEvents = (calendar.data?.events ?? []).filter((event) => event.status !== 'cancelled' && localDay(event.startsAt).slice(0, 7) === monthKey(month));
  const tasks = (board.data?.tasks ?? []).filter((task) => task.status !== 'cancelled' && task.dueOn?.slice(0, 7) === monthKey(month));
  const items = useMemo<CalendarItem[]>(() => [...calendarEvents.map((event) => ({ kind: 'event' as const, event })), ...tasks.filter((task) => task.dueOn).map((task) => ({ kind: 'task' as const, task }))], [calendarEvents, tasks]);
  const loading = calendar.loading || board.loading;
  const canCreate = me.role === 'admin';
  const refresh = () => { calendar.reload(); board.reload(); };
  const saveFeedback = (text: string) => { notify(text); refresh(); };
  const newEventDay = isCurrentMonth ? todayIso() : `${monthKey(month)}-01`;
  const itemList = (day: string) => itemsForDay(items, day);
  const agendaDays = days.filter((day) => dateKey(day).slice(0, 7) === monthKey(month) && itemList(dateKey(day)).length > 0);
  const detailCanManage = selectedEvent?.ownerId === me.id && me.role === 'admin' && selectedEvent.eventKind !== 'workshop';

  if (loading) return <><PageHead title="Takvim" text="Etkinlikleri, atölye oturumlarını ve görev teslim günlerini birlikte izle." /><Loadable loading error={calendar.error || (board.error ? 'Görev teslim günleri yüklenemedi. Yeniden dene.' : '')} onRetry={refresh} /></>;
  if (calendar.error) return <><PageHead title="Takvim" /><Loadable loading={false} error={calendar.error} onRetry={calendar.reload} /></>;

  return <>
    <PageHead title={monthName} text={me.role === 'admin' ? 'Etkinlik ekleyebilir, kendi etkinliklerini düzenleyebilir ve iptal edebilirsin.' : 'Takvimdeki etkinlikleri, atölye oturumlarını ve görev teslimlerini izle.'}>
      <button type="button" className="dg" onClick={() => setMonth(changeMonth(month, -1))}>Önceki ay</button>
      <button type="button" className="dg" onClick={() => setMonth(changeMonth(month, 1))}>Sonraki ay</button>
      <button type="button" className="dg" onClick={() => setMonth(startOfMonthFromToday())} disabled={isCurrentMonth}>Bugün</button>
      {canCreate ? <button type="button" className="dg ana" onClick={() => setNewDay(newEventDay)}>Etkinlik ekle</button> : null}
    </PageHead>
    {board.error ? <div className="uyari tk-board-warning" role="alert"><p>Görev teslim günleri yüklenemedi. Yeniden dene.</p><button type="button" className="dg" onClick={() => board.reload()}>Yeniden dene</button></div> : null}
    <div className="tk-legend" aria-label="Takvim türleri"><span className="tk-legend-item tk-legend-event">Etkinlik</span><span className="tk-legend-item tk-legend-workshop">Atölye oturumu</span><span className="tk-legend-item tk-legend-task">Görev teslimi</span></div>
    <section className="tk-calendar" aria-label={`${monthName} takvimi`}>
      <div className="tk-grid">
        {['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'].map((name) => <b key={name} className="tk-weekday">{name}</b>)}
        {days.map((day) => {
          const key = dateKey(day);
          const inMonth = key.slice(0, 7) === monthKey(month);
          const dayItems = itemList(key);
          return <div key={key} className={`tk-day ${inMonth ? '' : 'tk-day-other'} ${key === todayIso() ? 'tk-day-today' : ''}`}>
            <div className="tk-day-head"><span>{day.getUTCDate()}{key === todayIso() ? <span className="tk-today-word"> bugün</span> : null}</span>{canCreate && inMonth ? <button type="button" aria-label={`${dayText(key)} gününe etkinlik ekle`} onClick={() => setNewDay(key)}>+</button> : null}</div>
            {dayItems.map((item) => <CalendarItemView key={item.kind === 'task' ? `task-${item.task.id}` : `event-${item.event.id}`} item={item} onEvent={setSelectedEvent} onTask={(task) => go('eser', task.workId)} />)}
          </div>;
        })}
      </div>
      <div className="tk-agenda" aria-label={`${monthName} gündemi`}>
        {agendaDays.length ? agendaDays.map((day) => {
          const key = dateKey(day);
          return <section className="tk-agenda-day" key={key}><h2>{dayText(key, true)}{key === todayIso() ? ', bugün' : ''}</h2>{itemList(key).map((item) => <CalendarItemView key={item.kind === 'task' ? `task-${item.task.id}` : `event-${item.event.id}`} item={item} onEvent={setSelectedEvent} onTask={(task) => go('eser', task.workId)} />)}</section>;
        }) : <Empty>Bu ay için kayıt yok.</Empty>}
      </div>
    </section>
    {newDay ? <NewEventDialog day={newDay} onClose={() => setNewDay(null)} onSaved={() => saveFeedback('Etkinlik takvime eklendi.')} /> : null}
    {selectedEvent ? <EventReadDialog event={selectedEvent} canManage={detailCanManage} onDeleted={() => { setSelectedEvent(null); refresh(); }} onClose={() => setSelectedEvent(null)} onEdit={() => { setEditingEvent(selectedEvent); setSelectedEvent(null); }} /> : null}
    {editingEvent ? <EditEventDialog event={editingEvent} onClose={() => setEditingEvent(null)} onSaved={() => saveFeedback('Etkinlik güncellendi.')} onConflict={() => saveFeedback('Bu etkinlik az önce değişti, güncel hali yüklendi. Kontrol edip yeniden dene.')} /> : null}
  </>;
}
