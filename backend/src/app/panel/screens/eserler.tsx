'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, errorText } from '../api.js';
import { dayText, daysUntil, dueText, genreName, momentText, stageName } from '../format.js';
import { Sil } from '../sil.js';
import { Avatar, Badge, Cover, Dialog, Empty, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import { GENRES, type BoardTask, type BoardWork, type GenreCode, type StageCode, type StageStatus, type TaskStatus, type WorkDetailResponse, type WorkInput, type WorkMessage, type WorkPatch, type WorkRow, type WorksResponse } from '../types.js';
import { IslemGecmisi } from './gecmis.js';
import { GorevVerDialog } from './gorev-ver.js';
import './eserler.css';

type WorkFilter = 'all' | 'unassigned' | 'overdue' | 'delivered' | 'archived';

const FILTERS: { key: WorkFilter; label: string }[] = [
  { key: 'all', label: 'Hepsi' },
  { key: 'unassigned', label: 'Görevsiz' },
  { key: 'overdue', label: 'Geciken' },
  { key: 'delivered', label: 'Teslim' },
  { key: 'archived', label: 'Arşiv' },
];

const TASK_STATUS_TEXT: Record<TaskStatus, string> = {
  planned: 'Planlandı',
  in_progress: 'Sürüyor',
  ready_for_review: 'Teslim bekliyor',
  completed: 'Tamamlandı',
  cancelled: 'İptal edildi',
};

const STAGE_STATUS_TEXT: Record<StageStatus, string> = {
  pending: 'Sırada',
  active: 'Etkin',
  done: 'Tamamlandı',
  skipped: 'Atlandı',
};

const STAGE_STATUS_OPTIONS: { value: StageStatus; label: string }[] = [
  { value: 'pending', label: 'Sırada' },
  { value: 'active', label: 'Etkin' },
  { value: 'done', label: 'Tamamlandı' },
  { value: 'skipped', label: 'Atlandı' },
];

const isOpenTask = (task: BoardTask): boolean => task.status !== 'completed' && task.status !== 'cancelled';
const isDelivered = (work: WorkRow): boolean => work.openTasks.some((task) => task.status === 'ready_for_review');
const isOverdue = (work: WorkRow): boolean => work.openTasks.some((task) => task.dueOn !== null && daysUntil(task.dueOn) < 0);

const taskTone = (task: BoardTask): '' | 'gec' | 'tes' => {
  if (task.status === 'ready_for_review' || task.status === 'completed') return 'tes';
  return task.dueOn && daysUntil(task.dueOn) < 0 ? 'gec' : '';
};

const workForAssignment = (work: WorkRow): BoardWork => work;

function WorkAssignment({ work, task, onClose, onDone }: { work: WorkRow; task?: BoardTask; onClose: () => void; onDone: () => void }) {
  return <GorevVerDialog
    work={workForAssignment(work)}
    {...(task ? { task, editorId: task.editorId, serviceCode: task.serviceCode } : {})}
    onClose={onClose}
    onDone={onDone}
  />;
}

export default function EserlerScreen() {
  const { route } = usePanel();
  if (route.id === 'yeni') return <WorkList />;
  if (route.view === 'eser' && route.id) return <WorkDetail workId={route.id} />;
  return <WorkList />;
}

function WorkList() {
  const { me, route, go, notify } = usePanel();
  const worksApi = useApi<WorksResponse>('/api/library-works');
  const [filter, setFilter] = useState<WorkFilter>('all');
  const [query, setQuery] = useState('');
  const [assignment, setAssignment] = useState<{ work: WorkRow; task?: BoardTask } | null>(null);

  const visibleWorks = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR');
    return (worksApi.data?.works ?? []).filter((work) => {
      if ((work.status === 'archived') !== (filter === 'archived')) return false;
      const matchesFilter = filter === 'all' || filter === 'archived'
        || (filter === 'unassigned' && work.openTasks.length === 0)
        || (filter === 'overdue' && isOverdue(work))
        || (filter === 'delivered' && isDelivered(work));
      const matchesSearch = !needle || `${work.title} ${work.author}`.toLocaleLowerCase('tr-TR').includes(needle);
      return matchesFilter && matchesSearch;
    });
  }, [filter, query, worksApi.data?.works]);

  const openNewDialog = route.id === 'yeni' && me.role === 'admin' && worksApi.data?.canEdit !== false;
  const unauthorizedNewRoute = route.id === 'yeni' && me.role !== 'admin';

  return <>
    <PageHead title="Eserler" text="Eserleri, sorumlularını ve editoryal ilerlemeyi buradan izle.">
      {me.role === 'admin' ? <button type="button" className="dg ana" onClick={() => go('eserler', 'yeni')}>Eser ekle</button> : null}
    </PageHead>
    {unauthorizedNewRoute ? <div className="uyari eserler-uyari" role="alert"><p>Yeni eser ekleme işlemini yalnız yönetici yapabilir.</p><button type="button" className="dg" onClick={() => go('eserler')}>Eserlere dön</button></div> : null}
    <div className="arac eserler-arac">
      <label className="eserler-ara"><span className="gizli-etiket">Eser veya yazar ara</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Eser veya yazar ara" aria-label="Eser veya yazar ara" /></label>
      <div className="sec eserler-suzgec" role="group" aria-label="Eser filtresi">
        {FILTERS.map((item) => <button type="button" key={item.key} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}
      </div>
    </div>
    <Loadable loading={worksApi.loading} error={worksApi.error} onRetry={worksApi.reload} />
    {!worksApi.loading && !worksApi.error ? <>
      <p className="eserler-sonuc" aria-live="polite">{visibleWorks.length} eser gösteriliyor</p>
      <ul className="liste eserler-liste" aria-label="Eser listesi">
        {visibleWorks.map((work) => {
          const task = work.openTasks.find(isOpenTask) ?? work.openTasks[0];
          const assignmentAllowed = me.role === 'admin' && worksApi.data?.canEdit === true;
          const due = task?.dueOn ? dueText(task.dueOn) : task ? 'Teslim tarihi yok' : work.doneServices.length ? 'Teslim alındı' : 'Görev bekliyor';
          return <li className="str eserler-satir" key={work.id}>
            <div className="kust">
              <Cover id={work.id} title={work.title} />
              <div><button type="button" className="ad" onClick={() => go('eser', work.id)}>{work.title}</button><p className="silik">{work.author}</p></div>
            </div>
            <div className="eserler-sorumlu">
              {task ? <><div className="kim"><Avatar id={task.editorId} name={task.editorName} /><span>{task.editorName}</span></div><span className="silik">{task.serviceName}</span></> : work.doneServices.length ? <><span className="silik">Açık görev yok</span><span className="silik">Biten: {work.doneServices.join(', ')}</span></> : <span className="silik">Henüz görev verilmedi</span>}
            </div>
            <div className="eserler-teslim"><Badge tone={task ? taskTone(task) : ''}>{task?.status === 'ready_for_review' ? 'Teslim edildi' : due}</Badge>{task?.dueOn ? <span className="silik">{dayText(task.dueOn, true)}</span> : null}</div>
            <div className="eserler-asama"><span className="rz">{work.stage ? stageName(work.stage) : 'Aşama başlamadı'}</span>{work.status === 'archived' ? <Badge tone="yok">Arşiv</Badge> : null}<div className="eserler-satir-eylemleri">{assignmentAllowed && !task ? <button type="button" className="dg ana" onClick={() => setAssignment({ work })}>Görev ver</button> : null}<button type="button" className="dg" onClick={() => go('eser', work.id)}>Aç</button><Sil kind="work" id={work.id} name={work.title} onDone={worksApi.reload} /></div></div>
          </li>;
        })}
      </ul>
      {!visibleWorks.length ? <div className="kutu eserler-bos"><Empty>{query || filter !== 'all' ? 'Bu filtreye uyan eser yok.' : 'Henüz eser yok. İlk eseri ekleyerek çalışma alanını başlat.'}</Empty>{me.role === 'admin' && !query && filter === 'all' ? <button type="button" className="dg ana" onClick={() => go('eserler', 'yeni')}>Eser ekle</button> : null}</div> : null}
    </> : null}
    {openNewDialog ? <WorkDialog onClose={() => go('eserler')} onDone={(work) => { worksApi.reload(); notify(`${work.title} eklendi`); go('eser', work.id); }} /> : null}
    {assignment ? <WorkAssignment work={assignment.work} {...(assignment.task ? { task: assignment.task } : {})} onClose={() => setAssignment(null)} onDone={() => { setAssignment(null); worksApi.reload(); notify('Görev güncellendi'); }} /> : null}
  </>;
}

function WorkDialog({ work, onClose, onDone }: { work?: WorkDetailResponse['work']; onClose: () => void; onDone: (work: WorkRow) => void }) {
  const [title, setTitle] = useState(work?.title ?? '');
  const [author, setAuthor] = useState(work?.author ?? '');
  const [genre, setGenre] = useState<GenreCode | ''>(work?.genre ?? '');
  const [wordCount, setWordCount] = useState(work?.wordCount?.toString() ?? '');
  const [brief, setBrief] = useState(work?.brief ?? '');
  const [fileUrl, setFileUrl] = useState(work?.fileUrl ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    if (!cleanTitle || !cleanAuthor) { setError('Eserin adını ve yazarını yaz.'); return; }
    const count = wordCount.trim() ? Number(wordCount) : null;
    if (count !== null && (!Number.isSafeInteger(count) || count < 0)) { setError('Kelime sayısı sıfır veya daha büyük bir tam sayı olmalı.'); return; }
    setBusy(true);
    setError('');
    const input: WorkInput = { title: cleanTitle, author: cleanAuthor, genre: genre || null, wordCount: count, brief: brief.trim(), fileUrl: fileUrl.trim() || null };
    try {
      const response = work
        ? await api<WorkDetailResponse>(`/api/library-works/${encodeURIComponent(work.id)}`, 'PATCH', { ...input, version: work.version } satisfies WorkPatch)
        : await api<{ work: WorkRow }>('/api/library-works', 'POST', input);
      onDone(response.work);
    } catch (caught: unknown) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  return <Dialog title={work ? 'Eseri düzenle' : 'Eser ekle'} onClose={onClose}>
    <form onSubmit={(event) => { void submit(event); }} noValidate>
      <div className="pg">
        {error ? <div className="uyari" role="alert">{error}</div> : null}
        <label>Eserin adı<input value={title} onChange={(event) => setTitle(event.target.value)} required autoFocus /></label>
        <label>Yazarı<input value={author} onChange={(event) => setAuthor(event.target.value)} required /></label>
        <label>Türü<select value={genre} onChange={(event) => setGenre(event.target.value as GenreCode | '')}><option value="">Tür seçilmedi</option>{GENRES.map(([code, name]) => <option value={code} key={code}>{name}</option>)}</select></label>
        <label>Kelime sayısı<input type="number" min="0" step="1" inputMode="numeric" value={wordCount} onChange={(event) => setWordCount(event.target.value)} placeholder="İstersen yaz" /></label>
        <label>Not (istersen)<textarea value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="Eserle ilgili kısa not" /></label>
        <label>Dosya bağlantısı (geldiyse)<input type="url" value={fileUrl} onChange={(event) => setFileUrl(event.target.value)} placeholder="https://…" /></label>
      </div>
      <div className="pa"><p>{busy ? 'Eser kaydediliyor…' : ''}</p><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : work ? 'Değişikliği kaydet' : 'Eseri ekle'}</button></div>
    </form>
  </Dialog>;
}

function WorkDetail({ workId }: { workId: string }) {
  const { me, go, notify } = usePanel();
  const path = `/api/library-works/${encodeURIComponent(workId)}`;
  const detailApi = useApi<WorkDetailResponse>(path);
  const detail = detailApi.data;
  const messagesPath = detail?.canReadMessages ? `${path}/messages` : null;
  const messagesApi = useApi<{ messages: WorkMessage[] }>(messagesPath);
  const [assignment, setAssignment] = useState<{ task?: BoardTask } | null>(null);
  const [stageDraft, setStageDraft] = useState<Partial<Record<StageCode, StageStatus>>>({});
  const [stageBusy, setStageBusy] = useState(false);
  const [stageError, setStageError] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState('');
  const messageList = useRef<HTMLOListElement>(null);
  const [editing, setEditing] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);

  useEffect(() => {
    if (!detail) return;
    setStageDraft(Object.fromEntries(detail.stages.map((stage) => [stage.code, stage.status])) as Partial<Record<StageCode, StageStatus>>);
  }, [detail]);

  useEffect(() => {
    if (!messagesPath) return;
    const refreshOnReturn = () => { if (document.visibilityState === 'visible') messagesApi.reload(); };
    const timer = window.setInterval(() => messagesApi.reload(), 30_000);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refreshOnReturn); };
  }, [messagesApi.reload, messagesPath]);

  useEffect(() => {
    const list = messageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messagesApi.data?.messages.length]);

  if (detailApi.loading || detailApi.error || !detail) return <Loadable loading={detailApi.loading} error={detailApi.error} onRetry={detailApi.reload} />;

  const activeTasks = detail.tasks.filter(isOpenTask);
  const pastTasks = detail.tasks.filter((task) => !isOpenTask(task));
  const backView = me.role === 'editor' ? (detail.tasks.some((task) => task.editorId === me.id && isOpenTask(task)) ? 'islerim' : 'pano') : 'eserler';
  const backText = backView === 'islerim' ? 'İşlerime' : backView === 'pano' ? 'Ekibin işlerine' : 'Eserlere';
  const canAssign = detail.canEdit && me.role === 'admin';

  const toggleArchive = async () => {
    if (archiveBusy) return;
    const status = detail.work.status === 'archived' ? 'active' : 'archived';
    setArchiveBusy(true);
    try {
      await api<WorkDetailResponse>(path, 'PATCH', { version: detail.work.version, status } satisfies WorkPatch);
      detailApi.reload();
      notify(status === 'archived' ? 'Eser arşive kaldırıldı' : 'Eser arşivden çıkarıldı');
    } catch (caught: unknown) {
      notify(errorText(caught));
    } finally {
      setArchiveBusy(false);
    }
  };

  const saveStages = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (stageBusy) return;
    setStageBusy(true);
    setStageError('');
    const stages = detail.stages.map((stage) => ({ code: stage.code, status: stageDraft[stage.code] ?? stage.status }));
    const patch: WorkPatch = { version: detail.work.version, stages };
    try {
      await api<WorkDetailResponse>(path, 'PATCH', patch);
      detailApi.reload();
      notify('Aşamalar güncellendi');
    } catch (caught: unknown) {
      setStageError(errorText(caught));
    } finally {
      setStageBusy(false);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (messageBusy || !messagesPath || !messageDraft.trim()) return;
    const body = messageDraft.trim();
    setMessageBusy(true);
    setMessageError('');
    try {
      await api<{ message: WorkMessage }>(messagesPath, 'POST', { body });
      setMessageDraft('');
      messagesApi.reload();
      notify('Mesaj gönderildi');
    } catch (caught: unknown) {
      setMessageError(errorText(caught));
    } finally {
      setMessageBusy(false);
    }
  };

  return <>
    <button type="button" className="geri" onClick={() => go(backView)}>‹ {backText} dön</button>
    <div className="eser eserler-detay">
      <div>
        <section className="kutu tanit eserler-tanit">
          <Cover id={detail.work.id} title={detail.work.title} big />
          <div>
            <h1>{detail.work.title}</h1>
            <p className="silik">{detail.work.author}<br />{genreName(detail.work.genre)}</p>
            <dl className="eserler-meta">
              <dt>Kelime sayısı</dt><dd>{detail.work.wordCount === null ? 'Belirtilmedi' : `${detail.work.wordCount.toLocaleString('tr-TR')} kelime`}</dd>
              <dt>Yaklaşık sayfa</dt><dd>{detail.work.wordCount === null ? 'Belirtilmedi' : `~${Math.ceil(detail.work.wordCount / 250).toLocaleString('tr-TR')} sayfa`}</dd>
              <dt>Eklenme tarihi</dt><dd>{dayText(detail.work.createdAt, true)}</dd>
            </dl>
            {detail.work.fileUrl ? <a className="dg eserler-dosya" href={detail.work.fileUrl} target="_blank" rel="noreferrer">Dosyayı aç</a> : <p className="silik eserler-dosya">Dosya bağlantısı eklenmedi.</p>}
            {detail.work.brief ? <p className="not eserler-dosya">{detail.work.brief}</p> : null}
            {detail.canEdit ? <div className="eserler-satir-eylemleri eserler-dosya">
              <button type="button" className="dg" onClick={() => setEditing(true)}>Eseri düzenle</button>
              <button type="button" className="dg" disabled={archiveBusy || (activeTasks.length > 0 && detail.work.status === 'active')} onClick={() => { void toggleArchive(); }}>{detail.work.status === 'archived' ? 'Arşivden çıkar' : 'Arşive kaldır'}</button>
              <Sil kind="work" id={detail.work.id} name={detail.work.title} label="Eseri sil" onDone={() => go('eserler')} onRestored={() => go('eser', detail.work.id)} />
              {activeTasks.length > 0 && detail.work.status === 'active' ? <p className="silik eserler-arsiv-not">Süren görev varken arşive kaldırılamaz.</p> : null}
            </div> : null}
          </div>
        </section>
        <section className="kutu">
          <div className="eserler-bolum-bas"><h2>Şu anki görev</h2></div>
          {activeTasks.length ? <ul className="liste eserler-aktif-gorevler">{activeTasks.map((task) => <TaskItem key={task.id} task={task} canAssign={canAssign} onAssign={() => setAssignment({ task })} onDeleted={detailApi.reload} />)}</ul> : <div className="isk"><p className="kim">Bu eser için şu anda süren görev yok.</p>{canAssign ? <button type="button" className="dg ana" onClick={() => setAssignment({})}>Görev ver</button> : null}</div>}
        </section>
        <section className="kutu">
          <div className="eserler-bolum-bas"><h2>Aşamalar</h2>{detail.canEdit ? <span className="silik">Sekiz aşamayı yönet</span> : null}</div>
          {detail.canEdit ? <form onSubmit={(event) => { void saveStages(event); }}>
            <ol className="yol eserler-yol">{detail.stages.map((stage) => <li className={stage.status === 'done' ? 'ok' : stage.status === 'active' ? 'simdi' : ''} key={stage.code}><strong>{stageName(stage.code)}</strong><label><span className="gizli-etiket">{stageName(stage.code)} durumu</span><select value={stageDraft[stage.code] ?? stage.status} onChange={(event) => { setStageError(''); setStageDraft((old) => ({ ...old, [stage.code]: event.target.value as StageStatus })); }}>{STAGE_STATUS_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label></li>)}</ol>
            {stageError ? <div className="uyari eserler-uyari" role="alert"><p>{stageError}</p><button type="button" className="dg" onClick={detailApi.reload}>Güncel kaydı yükle</button></div> : null}
            <div className="eserler-kaydet"><button type="submit" className="dg ana" disabled={stageBusy}>{stageBusy ? 'Kaydediliyor…' : 'Aşamaları kaydet'}</button></div>
          </form> : <ol className="yol eserler-yol">{detail.stages.map((stage) => <li className={stage.status === 'done' ? 'ok' : stage.status === 'active' ? 'simdi' : ''} key={stage.code}><strong>{stageName(stage.code)}</strong><span>{STAGE_STATUS_TEXT[stage.status]}</span></li>)}</ol>}
        </section>
        <section className="kutu eserler-gorevler">
          <div className="eserler-gorev-grup"><h2>Yapılan görevler</h2>{pastTasks.length ? <ul className="liste">{pastTasks.map((task) => <TaskItem key={task.id} task={task} canAssign={false} onDeleted={detailApi.reload} />)}</ul> : <p className="silik">Henüz yapılan görev yok.</p>}</div>
        </section>
      </div>
      <div>
        <section className="kutu eserler-mesajlar">
          <h2>Mesajlar</h2>
          {!detail.canReadMessages ? <p className="silik eserler-mesaj-izin">Bu eserin mesajlarını görevli editör, baş editör ve yönetici görür.</p> : <>
            {messagesApi.error ? <div className="uyari eserler-uyari" role="alert"><p>{messagesApi.error}</p><button type="button" className="dg" onClick={messagesApi.reload}>Yeniden dene</button></div> : null}
            <ol ref={messageList} className="msj eserler-mesaj-list" aria-live="polite">
              {(messagesApi.data?.messages ?? []).map((message) => <li className={message.authorId === me.id ? 'ben' : ''} key={message.id}><b>{message.authorName}</b><span>{message.body}</span><small>{momentText(message.createdAt)}</small><Sil kind="message" id={message.id} name={`${message.authorName} mesajı`} className="sil-bag" onDone={messagesApi.reload} /></li>)}
              {!messagesApi.loading && !messagesApi.data?.messages.length ? <li className="eserler-mesaj-bos">Henüz mesaj yok.</li> : null}
              {messagesApi.loading && !messagesApi.data ? <li className="silik">Mesajlar yükleniyor…</li> : null}
            </ol>
            {detail.canMessage ? <form className="yaz eserler-mesaj-form" onSubmit={(event) => { void sendMessage(event); }}>
              <label className="gizli-etiket" htmlFor="eser-mesaj">Mesaj yaz</label><input id="eser-mesaj" value={messageDraft} onChange={(event) => { setMessageDraft(event.target.value); setMessageError(''); }} placeholder="Mesaj yaz" autoComplete="off" />
              <button type="submit" className="dg ana" disabled={messageBusy || !messageDraft.trim()}>{messageBusy ? 'Gönderiliyor…' : 'Gönder'}</button>
            </form> : null}
            {messageError ? <p className="eserler-form-hata" role="alert">{messageError}</p> : null}
          </>}
        </section>
      </div>
    </div>
    <IslemGecmisi path={`/api/works/${detail.work.id}/audit`} />
    {editing ? <WorkDialog work={detail.work} onClose={() => setEditing(false)} onDone={() => { setEditing(false); detailApi.reload(); notify('Eser güncellendi'); }} /> : null}
    {assignment ? <WorkAssignment work={detail.work} {...(assignment.task ? { task: assignment.task } : {})} onClose={() => setAssignment(null)} onDone={() => { setAssignment(null); detailApi.reload(); notify('Görev güncellendi'); }} /> : null}
  </>;
}

function TaskItem({ task, canAssign, onAssign, onDeleted }: { task: BoardTask; canAssign: boolean; onAssign?: () => void; onDeleted: () => void }) {
  return <li className="eserler-gorev">
    <div><strong>{task.serviceName}</strong><span className="silik">{task.editorName}</span></div>
    <div className="eserler-gorev-meta"><Badge tone={taskTone(task)}>{TASK_STATUS_TEXT[task.status]}</Badge>{task.dueOn ? <span>{dueText(task.dueOn)}</span> : <span className="silik">Teslim tarihi yok</span>}</div>
    {task.note ? <p>{task.note}</p> : null}{task.returnNote ? <p className="not">Geri dönüş: {task.returnNote}</p> : null}
    {canAssign && onAssign ? <button type="button" className="dg" onClick={onAssign}>Görevi değiştir</button> : null}{' '}
    <Sil kind="task" id={task.id} name={`${task.serviceName}, ${task.editorName}`} onDone={onDeleted} />
  </li>;
}
