'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { dayText, money } from '../../format.js';
import { Sil } from '../../sil.js';
import { Empty, Loadable, useApi } from '../../ui.js';
import type { FinanceMovement, FinanceNode, FinanceProblem, FinanceSummary } from '../../types.js';
import { activeFinanceNodes, columnLeft, connectedFinanceNodes, edgeWidth, fitFinanceScale, layoutFinance, nodeDepth } from './yerlesim.js';
import {
  FLOW_LABEL,
  flowAmount,
  monthsInRange,
  KIND_LABEL,
  planPercent,
  problemTone,
  STAGE_LABEL,
  MOVEMENT_LABEL,
  type MovementsResponse,
} from './model.js';

type GraphProps = {
  summary: FinanceSummary;
  selectedId: string | null;
  onSelect: (id: string) => void;
  collapsed: ReadonlySet<string>;
  pinnedIds: readonly string[];
  onToggle: (id: string) => void;
  canEdit: boolean;
  onIncome: () => void;
};

function nodeIssues(node: FinanceNode, problems: FinanceProblem[]): FinanceProblem[] {
  return problems.filter((problem) => problem.nodeId === node.id);
}

function NodeContent({ node, problems, months }: { node: FinanceNode; problems: FinanceProblem[]; months: number }) {
  const plan = planPercent(node, months);
  return (
    <>
      <strong className="finance-node-name">{node.name}</strong>
      <span className="finance-node-amount">{money(flowAmount(node))}</span>
      {problems[0]
        ? <span className="finance-node-meta issue">! {problems[0].title}</span>
        : <span className="finance-node-meta">{plan !== null ? `Planın %${plan}'i kullanıldı` : FLOW_LABEL[node.kind]}</span>}
    </>
  );
}

function FinanceSkeleton({ canEdit, onIncome }: { canEdit: boolean; onIncome: () => void }) {
  const kinds: FinanceNode['kind'][] = ['source', 'cash', 'pool', 'sink'];
  return (
    <div className="finance-skeleton" aria-label="Muhasebe akışının iskeleti">
      {kinds.map((kind) => (
        <section className="finance-skeleton-column" key={kind}>
          <h3>{STAGE_LABEL[kind]}</h3>
          <div className="finance-skeleton-node">
            <strong>{kind === 'source' ? 'Müşteriden gelen' : kind === 'cash' ? 'Kasadaki para' : kind === 'pool' ? 'Pay ayrılan havuz' : 'Kayıtlı gider'}</strong>
            <p>{kind === 'source' ? 'İlk geliri kaydettiğinde burada görünür.' : kind === 'cash' ? 'Gelirler kasaya bağlanır.' : kind === 'pool' ? 'Dağıtımlar havuzları doldurur.' : 'Giderler kasadan çıkar.'}</p>
          </div>
          {kind === 'source' && canEdit ? <button type="button" className="dg ana" onClick={onIncome}>İlk geliri kaydet</button> : null}
        </section>
      ))}
    </div>
  );
}

const DETAIL_WIDTH = 346;

export function FlowGraph({ summary, selectedId, onSelect, collapsed, pinnedIds, onToggle, canEdit, onIncome }: GraphProps) {
  const [showIdle, setShowIdle] = useState(false);
  const activeNodes = useMemo(
    () => activeFinanceNodes(summary.nodes, summary.edges, [...summary.problems, ...[...pinnedIds, selectedId].map((nodeId) => ({ nodeId }))]),
    [summary.nodes, summary.edges, summary.problems, pinnedIds, selectedId],
  );
  const idleCount = summary.nodes.length - activeNodes.length;
  const shownNodes = showIdle ? summary.nodes : activeNodes;
  const months = monthsInRange(summary.from, summary.to);
  const layout = useMemo(
    () => layoutFinance(shownNodes, summary.edges, collapsed),
    [shownNodes, summary.edges, collapsed],
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 18, y: 18 });
  const [fitScale, setFitScale] = useState(1);
  const [listView, setListView] = useState(false);
  const fittedWidth = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; panX: number; panY: number } | null>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const allEdges = useMemo(() => [...layout.edges, ...layout.hierarchyEdges], [layout.edges, layout.hierarchyEdges]);
  const connected = useMemo(
    () => connectedFinanceNodes(selectedId, allEdges),
    [selectedId, allEdges],
  );
  const maxEdge = Math.max(0, ...layout.edges.map((edge) => edge.amountKurus));

  const fitCanvas = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const width = viewport.clientWidth;
    const scale = fitFinanceScale(layout.width, width);
    fittedWidth.current = width;
    setZoom(scale);
    setFitScale(scale);
    setPan({ x: Math.max(0, (width - layout.width * scale) / 2), y: 0 });
    setListView(width < 760);
  }, [layout.width]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    fitCanvas();
    const observer = new ResizeObserver(() => {
      if (viewport.clientWidth !== fittedWidth.current) fitCanvas();
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [fitCanvas]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    const handleWheel = (event: globalThis.WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      setZoom((value) => Math.min(1.5, Math.max(0.4, value + (event.deltaY < 0 ? 0.1 : -0.1))));
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  // Ayrıntı kapanınca kaydırılmış tuval yerine döner.
  useEffect(() => { if (!selectedId) fitCanvas(); }, [selectedId, fitCanvas]);

  const selectAndFocus = (id: string) => {
    onSelect(id);
    const target = layout.nodes.find((item) => item.node.id === id);
    const viewport = viewportRef.current;
    if (target && viewport && !listView) {
      // Ayrıntı paneli sağda açılır; seçilen dal panelin altında kalmasın.
      const free = viewport.clientWidth - (window.innerWidth > 1100 ? DETAIL_WIDTH : 0) - 16;
      setPan((value) => {
        const right = value.x + (target.x + target.width) * zoom;
        const left = value.x + target.x * zoom;
        if (right > free) return { ...value, x: value.x - (right - free) };
        return left < 8 ? { ...value, x: value.x + 8 - left } : value;
      });
    }
    window.requestAnimationFrame(() => buttonRefs.current.get(id)?.focus({ preventScroll: true }));
  };

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const nodes = layout.nodes;
    const current = nodes.find((item) => item.node.id === (selectedId ?? nodes[0]?.node.id));
    if (!current) return;
    const sameColumn = nodes.filter((item) => item.x === current.x).sort((left, right) => left.y - right.y);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const index = sameColumn.findIndex((item) => item.node.id === current.node.id);
      const next = sameColumn[(index + (event.key === 'ArrowUp' ? -1 : 1) + sameColumn.length) % sameColumn.length];
      if (next) selectAndFocus(next.node.id);
      return;
    }
    const columns = [...new Set(nodes.map((item) => item.x))].sort((left, right) => left - right);
    const columnIndex = columns.indexOf(current.x);
    const nextColumn = columns[columnIndex + (event.key === 'ArrowLeft' ? -1 : 1)];
    if (nextColumn === undefined) return;
    const next = nodes
      .filter((item) => item.x === nextColumn)
      .sort((left, right) => Math.abs(left.y - current.y) - Math.abs(right.y - current.y))[0];
    if (next) selectAndFocus(next.node.id);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    setPan({ x: state.panX + event.clientX - state.x, y: state.panY + event.clientY - state.y });
  };
  const onPointerUp = () => { drag.current = null; };

  if (!summary.nodes.length) {
    return (
      <div className="finance-flow-card">
        <div className="finance-flow-head">
          <div><h2>Akış ağacı</h2><p>Kayıtlar geldikçe para bu dört aşamada izlenir.</p></div>
        </div>
        <FinanceSkeleton canEdit={canEdit} onIncome={onIncome} />
      </div>
    );
  }

  const renderEdge = (edge: typeof layout.edges[number], hierarchy = false) => {
    const active = !selectedId || (connected.has(edge.fromId) && connected.has(edge.toId));
    const curve = Math.max(50, Math.abs(edge.x2 - edge.x1) / 2);
    const rightward = edge.x1 < edge.x2;
    const controlOne = edge.x1 + (rightward ? curve : -curve);
    const controlTwo = edge.x2 - (rightward ? curve : -curve);
    return (
      <path
        key={`${hierarchy ? 'tree' : 'flow'}-${edge.fromId}-${edge.toId}`}
        className={`finance-edge ${hierarchy ? 'hierarchy' : ''} ${active ? 'highlight' : 'dim'}`}
        d={hierarchy ? `M ${edge.x1} ${edge.y1} V ${edge.y2} H ${edge.x2}` : `M ${edge.x1} ${edge.y1} C ${controlOne} ${edge.y1}, ${controlTwo} ${edge.y2}, ${edge.x2} ${edge.y2}`}
        strokeWidth={hierarchy ? 2 : edgeWidth(edge.amountKurus, maxEdge)}
      />
    );
  };

  const kinds: FinanceNode['kind'][] = ['source', 'cash', 'pool', 'sink'];
  return (
    <div className={`finance-flow-card ${listView ? 'finance-list-view' : ''}`}>
      <div className="finance-flow-head">
        <div><h2>Akış ağacı</h2><p>Para soldan sağa akar. Ayrıntısını görmek istediğin dala tıkla.</p></div>
        <div className="finance-zoom">
          {idleCount > 0 ? <button type="button" className="finance-idle" aria-pressed={showIdle} onClick={() => setShowIdle((value) => !value)}>{showIdle ? 'Boş dalları gizle' : `Boş dalları göster (${idleCount})`}</button> : null}
          {listView ? null : <>
          <button type="button" onClick={() => setZoom((value) => Math.max(0.4, value - 0.1))} aria-label="Uzaklaştır">−</button>
          <output>{Math.round(zoom * 100)}%</output>
          <button type="button" onClick={() => setZoom((value) => Math.min(1.5, value + 0.1))} aria-label="Yakınlaştır">+</button>
          <button type="button" onClick={fitCanvas}>Sığdır</button>
          </>}
          <button type="button" onClick={() => setListView((value) => !value)}>{listView ? 'Ağaç' : 'Liste'}</button>
        </div>
      </div>
      <div
        ref={viewportRef}
        className="finance-canvas-viewport"
        style={listView ? undefined : { height: Math.max(420, layout.height * fitScale) }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="finance-desktop-flow">
          <div
            className="finance-canvas"
            style={{ width: layout.width, height: layout.height, left: pan.x, top: pan.y, transform: `scale(${zoom})`, '--ters-olcek': 1 / zoom } as CSSProperties}
          >
            <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label="Gelirden giderlere para akışı">
              {layout.hierarchyEdges.map((edge) => renderEdge(edge, true))}
              {layout.edges.map((edge) => renderEdge(edge))}
            </svg>
            {kinds.map((kind, index) => (
              <div className="finance-stage-label" style={{ left: columnLeft(index), top: 12 }} key={kind}>{STAGE_LABEL[kind]}</div>
            ))}
            {layout.nodes.map((positioned) => {
              const issues = nodeIssues(positioned.node, summary.problems);
              const active = !selectedId || connected.has(positioned.node.id);
              return (
                <div key={positioned.node.id} className="finance-node-wrap" style={{ left: positioned.x, top: positioned.y }}>
                  <button
                    type="button"
                    className={`finance-node ${positioned.hiddenChildren ? 'has-children' : ''} ${issues.length ? 'issue' : ''} ${active ? '' : 'dim'}`}
                    aria-pressed={selectedId === positioned.node.id}
                    tabIndex={selectedId === positioned.node.id || (!selectedId && positioned.node.id === layout.nodes[0]?.node.id) ? 0 : -1}
                    ref={(element) => {
                      if (element) buttonRefs.current.set(positioned.node.id, element);
                      else buttonRefs.current.delete(positioned.node.id);
                    }}
                    onClick={() => selectAndFocus(positioned.node.id)}
                    onKeyDown={moveFocus}
                    aria-label={`${positioned.node.name}, ${FLOW_LABEL[positioned.node.kind]} ${money(flowAmount(positioned.node))}${issues[0] ? `, ${issues[0].title}` : ''}`}
                  >
                    <NodeContent node={positioned.node} problems={issues} months={months} />
                  </button>
                  {positioned.hiddenChildren > 0 ? (
                    <button type="button" className="finance-toggle" onClick={() => onToggle(positioned.node.id)} aria-label={`${positioned.node.name} alt dallarını ${collapsed.has(positioned.node.id) ? 'aç' : 'kapat'}`} aria-expanded={!collapsed.has(positioned.node.id)}>
                      {collapsed.has(positioned.node.id) ? '+' : '−'}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <MobileFlow summary={{ ...summary, nodes: shownNodes }} selectedId={selectedId} onSelect={selectAndFocus} collapsed={collapsed} onToggle={onToggle} />
      </div>
    </div>
  );
}

/** Her dalı kendi alt dallarının hemen üstüne koyar. */
function treeOrder(nodes: FinanceNode[]): FinanceNode[] {
  const ids = new Set(nodes.map((node) => node.id));
  const sorted = [...nodes].sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'tr'));
  const seen = new Set<string>();
  const ordered: FinanceNode[] = [];
  const visit = (node: FinanceNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    ordered.push(node);
    sorted.filter((child) => child.parentId === node.id).forEach(visit);
  };
  sorted.filter((node) => !node.parentId || !ids.has(node.parentId)).forEach(visit);
  return ordered;
}

function MobileFlow({ summary, selectedId, onSelect, collapsed, onToggle }: Omit<GraphProps, 'canEdit' | 'onIncome' | 'pinnedIds'>) {
  const layout = layoutFinance(summary.nodes, summary.edges, collapsed);
  const visibleIds = new Set(layout.nodes.map((item) => item.node.id));
  const max = Math.max(1, ...summary.nodes.map((node) => Math.max(node.inKurus, node.outKurus)));
  const kinds: FinanceNode['kind'][] = ['source', 'cash', 'pool', 'sink'];

  return (
    <div className="finance-mobile-flow">
      {kinds.map((kind) => {
        const nodes = treeOrder(summary.nodes.filter((node) => node.kind === kind && visibleIds.has(node.id)));
        return (
          <section className="finance-mobile-stage" key={kind}>
            <h3>{STAGE_LABEL[kind]}</h3>
            {nodes.length ? nodes.map((node) => {
              const issue = nodeIssues(node, summary.problems).length > 0;
              const depth = Math.min(6, nodeDepth(node, summary.nodes));
              return (
                <div className="finance-mobile-row" style={{ paddingLeft: depth * 14 }} key={node.id}>
                  {node.isLeaf ? <span /> : <button type="button" className="finance-toggle" onClick={() => onToggle(node.id)} aria-label={`${node.name} alt dallarını ${collapsed.has(node.id) ? 'aç' : 'kapat'}`} aria-expanded={!collapsed.has(node.id)}>{collapsed.has(node.id) ? '+' : '−'}</button>}
                  <button type="button" className={`finance-mobile-node ${issue ? 'issue' : ''}`} aria-pressed={selectedId === node.id} onClick={() => onSelect(node.id)}>
                    <strong>{node.name}</strong>
                    <span>{money(flowAmount(node))}{issue ? ', dikkat gerekiyor' : ''}</span>
                    <span className="finance-mobile-bar" style={{ width: `${Math.max(8, Math.min(100, (Math.max(node.inKurus, node.outKurus) / max) * 100))}%` }} />
                  </button>
                </div>
              );
            }) : <p className="silik">Henüz kayıt yok.</p>}
          </section>
        );
      })}
    </div>
  );
}

type FlowDetailsProps = {
  summary: FinanceSummary;
  selectedId: string | null;
  canEdit: boolean;
  onEdit: (node: FinanceNode) => void;
  onAddNode: (node: FinanceNode) => void;
  onTransfer: () => void;
  onClose: () => void;
  onDeleted: () => void;
};

export function FlowDetails({ summary, selectedId, canEdit, onEdit, onAddNode, onTransfer, onClose, onDeleted }: FlowDetailsProps) {
  const node = summary.nodes.find((item) => item.id === selectedId) ?? null;
  const params = new URLSearchParams({ from: summary.from, to: summary.to });
  if (node) params.set('nodeId', node.id);
  const recent = useApi<MovementsResponse>(node ? `/api/finance/movements?${params.toString()}` : null);

  const open = Boolean(node);
  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open], [role="dialog"]')) onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  if (!node) return null;

  const issues = nodeIssues(node, summary.problems);
  const plan = planPercent(node, monthsInRange(summary.from, summary.to));
  return (
    <aside className="finance-detail">
      <div className="finance-detail-head"><h2>{node.name}</h2><button type="button" className="dg" onClick={onClose}>Kapat</button></div>
      <p className="finance-detail-subtitle">{KIND_LABEL[node.kind]}{node.note ? `. ${node.note}` : ''}</p>
      <dl>
        <dt>Giren</dt><dd className="para">{money(node.inKurus)}</dd>
        <dt>Çıkan</dt><dd className="para">{money(node.outKurus)}</dd>
        {node.kind === 'cash' || node.kind === 'pool' ? <><dt>Bakiye</dt><dd className="para">{money(node.balanceKurus)}</dd></> : null}
        {plan !== null ? <><dt>Kullanılan plan</dt><dd>%{plan}</dd></> : null}
      </dl>
      {issues.length ? (
        <div className="finance-problems">
          <h3>Dikkat isteyenler</h3>
          {issues.map((problem) => <p className={`finance-problem ${problemTone(problem)}`} key={`${problem.code}-${problem.title}`}><span className="finance-problem-mark">!</span><span><strong>{problem.title}</strong>{problem.detail}</span></p>)}
        </div>
      ) : null}
      <div className="finance-detail-actions">
        {canEdit ? <><button type="button" className="dg" onClick={() => onEdit(node)}>Düzenle</button><button type="button" className="dg" onClick={() => onAddNode(node)}>Alt dal ekle</button><button type="button" className="dg" onClick={onTransfer}>Para taşı</button>{node.parentId ? <Sil kind="node" id={node.id} name={node.name} onDone={onDeleted} /> : null}</> : null}
      </div>
      <h3>Son hareketler</h3>
      {recent.loading ? <Loadable loading error="" onRetry={recent.reload} /> : recent.error ? <Loadable loading={false} error={recent.error} onRetry={recent.reload} /> : recent.data?.movements.length ? (
        <ul className="finance-movement-mini">
          {recent.data.movements.slice(0, 5).map((movement) => <li key={movement.id}><strong>{MOVEMENT_LABEL[movement.kind]}: {money(movement.amountKurus)}</strong><span>{dayText(movement.occurredOn)}, {movement.fromName} kaleminden {movement.toName} kalemine</span></li>)}
        </ul>
      ) : <Empty>Bu aralıkta hareket yok.</Empty>}
    </aside>
  );
}

export function nodeProblemTone(problem: FinanceProblem): string {
  return problemTone(problem);
}
