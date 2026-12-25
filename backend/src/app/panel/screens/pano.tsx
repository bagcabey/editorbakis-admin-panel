'use client';

import { useMemo, useState, type CSSProperties, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { api, errorText } from '../api.js';
import { daysUntil, dueText, genreName } from '../format.js';
import { Sil } from '../sil.js';
import { Avatar, Badge, Cover, Dialog, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import type { BoardEditor, BoardResponse, BoardTask, BoardWork, TaskAction } from '../types.js';
import { GorevVerDialog } from './gorev-ver.js';
import './pano.css';

type PanoScreenProps = { mode: 'board' | 'mine' };
type BoardCard = { id: string; work: BoardWork; task?: BoardTask };
type AssignmentState = { work: BoardWork; task?: BoardTask; editorId?: string; serviceCode?: string };
const ACTIVE_TASK_STATUSES: BoardTask['status'][] = ['planned', 'in_progress', 'ready_for_review'];

const workFromTask = (task: BoardTask): BoardWork => ({
  id: task.workId,
  title: task.workTitle,
  author: task.author,
  genre: task.genre,
  wordCount: null,
  doneServices: [],
  stage: null,
  createdAt: task.updatedAt,
});

const taskCard = (task: BoardTask): BoardCard => ({ id: `task-${task.id}`, work: workFromTask(task), task });

const dueBadge = (task: BoardTask): ReactNode => {
  if (task.status === 'ready_for_review') return <Badge tone="tes">Teslim edildi</Badge>;
  if (!task.dueOn) return <Badge tone="yok">Tarih yok</Badge>;
  return <Badge tone={daysUntil(task.dueOn) < 0 ? 'gec' : ''}>{dueText(task.dueOn)}</Badge>;
};

function TaskBadges({ task }: { task: BoardTask }) {
  return <div className="rzl"><Badge>{task.serviceName}</Badge>{dueBadge(task)}</div>;
}

function WorkIdentity({ work, onOpen }: { work: BoardWork; onOpen?: () => void }) {
  return <div className="kust">
    <Cover id={work.id} title={work.title} />
    <div style={{ minWidth: 0 }}>
      {onOpen ? <button type="button" className="ad" onClick={onOpen}>{work.title}</button> : <span className="ad">{work.title}</span>}
      <p className="silik">{work.author}{work.genre ? `, ${genreName(work.genre)}` : ''}</p>
    </div>
  </div>;
}

function TeslimInceleDialog({ task, onClose, onDone }: { task: BoardTask; onClose: () => void; onDone: (message: string) => void }) {
  const [returnNote, setReturnNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const action = submitter instanceof HTMLButtonElement ? submitter.value : '';
    const isReturn = action === 'return';
    if (isReturn && !returnNote.trim()) { setError('Geri gönderirken neyin düzeltileceğini yaz.'); return; }
    if (action !== 'accept' && action !== 'return') return;

    setBusy(true);
    setError('');
    const body: TaskAction = isReturn
      ? { action: 'return', version: task.version, returnNote: returnNote.trim() }
      : { action: 'accept', version: task.version };
    try {
      await api<{ task: BoardTask }>(`/api/board/${encodeURIComponent(task.id)}`, 'PATCH', body);
      onDone(isReturn ? 'Teslim geri gönderildi.' : 'Teslim kabul edildi.');
    } catch (caught: unknown) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return <Dialog title="Teslimi incele" onClose={onClose}>
    <form onSubmit={(event) => { void submit(event); }}><div className="pg">
      <WorkIdentity work={workFromTask(task)} />
      <div className="rzl"><Badge>{task.serviceName}</Badge>{task.dueOn ? <Badge>{dueText(task.dueOn)}</Badge> : null}</div>
      {task.note ? <p className="not"><b>Görev notu:</b> {task.note}</p> : null}
      <label>Geri gönderme notu<textarea value={returnNote} onChange={(event) => setReturnNote(event.target.value)}
        placeholder="Kabul etmiyorsan neyin düzeltilmesi gerektiğini yaz" /></label>
      {error ? <p className="uyari" role="alert">{error}</p> : null}
      </div><div className="pa">
        <p>İncelemeyi seç: kabul et ya da düzeltme notuyla geri gönder.</p>
        <button type="button" className="dg" onClick={onClose} disabled={busy}>İptal</button>
        <button type="submit" name="action" value="return" className="dg" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Notla geri gönder'}</button>
        <button type="submit" name="action" value="accept" className="dg ana" disabled={busy}>Teslimi kabul et</button>
      </div>
    </form>
  </Dialog>;
}

function taskActionButton(task: BoardTask, busy: boolean, onAction: (task: BoardTask, action: 'start' | 'submit') => void) {
  if (task.status === 'planned') return <button type="button" className="dg ana tam" disabled={busy} onClick={() => onAction(task, 'start')}>{busy ? 'Kaydediliyor…' : 'İşe başla'}</button>;
  if (task.status === 'in_progress') return <button type="button" className="dg ana tam" disabled={busy} onClick={() => onAction(task, 'submit')}>{busy ? 'Kaydediliyor…' : 'Teslim et'}</button>;
  return <p className="silik">Ömer inceleyecek.</p>;
}

function MineCard({ task, busy, onOpen, onAction }: { task: BoardTask; busy: boolean; onOpen: () => void; onAction: (task: BoardTask, action: 'start' | 'submit') => void }) {
  return <li className="kart">
    <WorkIdentity work={workFromTask(task)} onOpen={onOpen} />
    <TaskBadges task={task} />
    {task.note ? <p><b>Yönetici notu:</b> {task.note}</p> : null}
    {task.returnNote ? <p className="not"><b>Geri gönderme notu:</b> {task.returnNote}</p> : null}
    {taskActionButton(task, busy, onAction)}
    <button type="button" className="dg tam" onClick={onOpen}>Dosya ve mesajlar</button>
  </li>;
}

export default function PanoScreen({ mode }: PanoScreenProps) {
  const { me, go, notify } = usePanel();
  const board = useApi<BoardResponse>('/api/board');
  const [assignment, setAssignment] = useState<AssignmentState | null>(null);
  const [reviewTask, setReviewTask] = useState<BoardTask | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const canAssign = mode === 'board' && me.role === 'admin' && board.data?.canAssign === true;
  const taskCards = useMemo(() => (board.data?.tasks ?? []).filter((task) => ACTIVE_TASK_STATUSES.includes(task.status)).map(taskCard), [board.data?.tasks]);
  const unassignedCards = useMemo(() => (board.data?.unassigned ?? []).map((work): BoardCard => ({ id: `work-${work.id}`, work })), [board.data?.unassigned]);
  const editors = useMemo(() => (board.data?.editors ?? [])
    // Yönetici ve baş editör ancak elinde iş varsa sütun kaplar; görev penceresinden yine seçilebilirler.
    .filter((editor) => editor.role === 'editor' || taskCards.some((card) => card.task?.editorId === editor.id))
    .sort((left, right) => left.displayName.localeCompare(right.displayName, 'tr', { sensitivity: 'base' })), [board.data?.editors, taskCards]);

  const openAssignment = (card: BoardCard, editorId?: string) => {
    const next: AssignmentState = { work: card.work };
    if (card.task) {
      next.task = card.task;
      next.editorId = editorId ?? card.task.editorId;
      next.serviceCode = card.task.serviceCode;
    } else if (editorId) {
      next.editorId = editorId;
    }
    setAssignment(next);
  };

  const findCard = (id: string): BoardCard | undefined => unassignedCards.find((card) => card.id === id) ?? taskCards.find((card) => card.id === id);

  const onDragStart = (event: DragEvent<HTMLLIElement>, card: BoardCard) => {
    if (!canAssign) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', card.id);
    setDraggedId(card.id);
  };

  const onDrop = (event: DragEvent<HTMLElement>, editor: BoardEditor) => {
    event.preventDefault();
    setDropTarget(null);
    if (!canAssign || !draggedId) return;
    const card = findCard(draggedId);
    setDraggedId(null);
    if (!card || card.task?.editorId === editor.id) return;
    if (card.task?.status === 'ready_for_review') { notify('Önce teslimi incele, sonra görevi değiştir.'); return; }
    openAssignment(card, editor.id);
  };

  const onMineAction = async (task: BoardTask, action: 'start' | 'submit') => {
    if (actionBusy) return;
    setActionBusy(task.id);
    setActionError('');
    const body: TaskAction = { action, version: task.version };
    try {
      await api<{ task: BoardTask }>(`/api/board/${encodeURIComponent(task.id)}`, 'PATCH', body);
      notify(action === 'start' ? 'İşe başladın.' : 'Teslim edildi, Ömer inceleyecek.');
      board.reload();
    } catch (caught: unknown) {
      setActionError(errorText(caught));
    } finally {
      setActionBusy(null);
    }
  };

  const onAssignmentDone = () => {
    setAssignment(null);
    board.reload();
    notify(assignment?.task ? 'Görev değiştirildi.' : 'Görev verildi.');
  };

  const onReviewDone = (message: string) => {
    setReviewTask(null);
    board.reload();
    notify(message);
  };

  if (board.loading || board.error || !board.data) {
    return <><PageHead title={mode === 'mine' ? 'İşlerim' : me.role === 'admin' ? 'İş panosu' : 'Ekibin işleri'} />
      <Loadable loading={board.loading} error={board.error} onRetry={board.reload} />
    </>;
  }

  if (mode === 'mine') {
    const groups: { status: BoardTask['status']; title: string }[] = [
      { status: 'planned', title: 'Yapılacak' },
      { status: 'in_progress', title: 'Üzerinde çalışıyorum' },
      { status: 'ready_for_review', title: 'Teslim ettim' },
    ];
    const mine = board.data.tasks.filter((task) => task.editorId === me.id && groups.some((group) => group.status === task.status));
    return <>
      <PageHead title="İşlerim" text="İşe başlayınca ve bitirince karttaki düğmeye bas." />
      {actionError ? <p className="uyari" role="alert">{actionError}</p> : null}
      <div className="pano" style={{ '--n': groups.length } as CSSProperties}>
        {groups.map((group) => {
          const tasks = mine.filter((task) => task.status === group.status);
          return <section className="sut" key={group.status}>
            <div className="sbas"><div><h2>{group.title}</h2><span>{tasks.length} iş</span></div></div>
            <ul className="liste">{tasks.map((task) => <MineCard key={task.id} task={task} busy={actionBusy === task.id} onOpen={() => go('eser', task.workId)} onAction={onMineAction} />)}
              {!tasks.length ? <li className="bos">Burada iş yok.</li> : null}</ul>
          </section>;
        })}
      </div>
    </>;
  }

  const title = me.role === 'admin' ? 'İş panosu' : 'Ekibin işleri';
  const description = me.role === 'admin'
    ? 'Eseri vermek istediğin kişinin sütununa sürükle ya da karttaki düğmeye bas.'
    : 'Kimde ne iş var, buradan izlersin. Görevleri Ömer verir.';

  const renderBoardCard = (card: BoardCard): ReactNode => {
    const task = card.task;
    const button = canAssign
      ? task?.status === 'ready_for_review'
        ? <button type="button" className="dg tam" onClick={() => setReviewTask(task)}>Teslimi incele</button>
        : <button type="button" className={`dg ${task ? '' : 'ana'} tam`} onClick={() => openAssignment(card)}>{task ? 'Görevi değiştir' : 'Görev ver'}</button>
      : <button type="button" className="dg tam" onClick={() => go('eser', card.work.id)}>Aç</button>;
    return <li className="kart" key={card.id} draggable={canAssign} onDragStart={(event) => onDragStart(event, card)} onDragEnd={() => { setDraggedId(null); setDropTarget(null); }}>
      <WorkIdentity work={card.work} onOpen={() => go('eser', card.work.id)} />
      {task ? <TaskBadges task={task} /> : <div className="rzl"><Badge tone="yok">Kimsede değil</Badge></div>}
      {task?.returnNote ? <p className="not"><b>Geri gönderme notu:</b> {task.returnNote}</p> : null}
      {button}
      {task ? <Sil kind="task" id={task.id} name={`${card.work.title}, ${task.serviceName}`} label="Görevi sil" className="dg tehlike tam" onDone={board.reload} />
        : <Sil kind="work" id={card.work.id} name={card.work.title} label="Eseri sil" className="dg tehlike tam" onDone={board.reload} />}
    </li>;
  };

  return <>
    <PageHead title={title} text={description}>
      {canAssign ? <button type="button" className="dg ana" onClick={() => go('eserler', 'yeni')}>Eser ekle</button> : null}
    </PageHead>
    <div className="pano" style={{ '--n': editors.length + 1 } as CSSProperties}>
      <section className="sut">
        <div className="sbas"><div><h2>Kimsede değil</h2><span>{unassignedCards.length} eser</span></div></div>
        <ul className="liste">{unassignedCards.map(renderBoardCard)}{!unassignedCards.length ? <li className="bos">Bütün eserler dağıtıldı.</li> : null}</ul>
      </section>
      {editors.map((editor) => {
        const cards = taskCards.filter((card) => card.task?.editorId === editor.id);
        return <section className={`sut${dropTarget === editor.id ? ' ustunde' : ''}`} key={editor.id}
          onDragOver={(event) => { if (canAssign && draggedId) { event.preventDefault(); setDropTarget(editor.id); } }}
          onDrop={(event) => onDrop(event, editor)} onDragLeave={() => { if (dropTarget === editor.id) setDropTarget(null); }}>
          <div className="sbas"><Avatar id={editor.id} name={editor.displayName} /><div><h2>{editor.displayName}</h2><span>{cards.length ? `${cards.length} iş` : 'Elinde iş yok'}</span></div></div>
          <ul className="liste">{cards.map(renderBoardCard)}{!cards.length ? <li className="bos">Elinde iş yok.</li> : null}</ul>
        </section>;
      })}
    </div>
    {assignment ? <GorevVerDialog work={assignment.work} {...(assignment.task ? { task: assignment.task } : {})}
      {...(assignment.editorId ? { editorId: assignment.editorId } : {})}
      {...(assignment.serviceCode ? { serviceCode: assignment.serviceCode } : {})}
      onClose={() => setAssignment(null)} onDone={onAssignmentDone} /> : null}
    {reviewTask ? <TeslimInceleDialog task={reviewTask} onClose={() => setReviewTask(null)} onDone={onReviewDone} /> : null}
  </>;
}
