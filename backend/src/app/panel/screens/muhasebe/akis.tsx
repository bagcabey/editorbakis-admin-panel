'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dayText, money } from '../../format.js';
import { Empty, Loadable, useApi } from '../../ui.js';
import type { FinanceMovement, FinanceNode, FinanceProblem, FinanceSummary } from '../../types.js';
import { connectedFinanceNodes, edgeWidth, fitFinanceScale, layoutFinance, nodeDepth } from './yerlesim.js';
import {
  flowAmount,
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
  onToggle: (id: string) => void;
  canEdit: boolean;
  onIncome: () => void;
};

function nodeIssues(node: FinanceNode, problems: FinanceProblem[]): FinanceProblem[] {
  return problems.filter((problem) => problem.nodeId === node.id);
}

function NodeContent({ node, problems }: { node: FinanceNode; problems: FinanceProblem[] }) {
  const plan = planPercent(node);
  return (
    <>
      <span className="finance-node-head">
        <strong>{node.name}</strong>
        <span className="finance-node-kind">{KIND_LABEL[node.kind]}</span>
      </span>
      <span className="finance-node-amount">{money(flowAmount(node))}</span>
      <span className="finance-node-meta">
        {node.kind === 'cash' || node.kind === 'pool' ? <span>Bakiye {money(node.balanceKurus)}</span> : null}
        {plan !== null ? <span>Plan %{plan}</span> : null}
      </span>
      {problems[0] ? <span className="finance-node-issue">! {problems[0].title}</span> : null}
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

export function FlowGraph({ summary, selectedId, onSelect, collapsed, onToggle, canEdit, onIncome }: GraphProps) {
  const layout = useMemo(
    () => layoutFinance(summary.nodes, summary.edges, collapsed),
    [summary.nodes, summary.edges, collapsed],
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 18, y: 18 });
  const [listView, setListView] = useState(false);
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
    const scale = fitFinanceScale(
      layout.width,
      layout.height,
      viewport.clientWidth,
      viewport.clientHeight,
    );
    const scaledWidth = layout.width * scale;
    const scaledHeight = layout.height * scale;
    setZoom(scale);
    setPan({
      x: Math.max(12, (viewport.clientWidth - scaledWidth) / 2),
      y: Math.max(12, (viewport.clientHeight - scaledHeight) / 2),
    });
    setListView(viewport.clientWidth < 760 && scale < 0.65);
  }, [layout.height, layout.width]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    fitCanvas();
    const observer = new ResizeObserver(fitCanvas);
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

  const selectAndFocus = (id: string) => {
    onSelect(id);
    window.requestAnimationFrame(() => buttonRefs.current.get(id)?.focus());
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
        d={`M ${edge.x1} ${edge.y1} C ${controlOne} ${edge.y1}, ${controlTwo} ${edge.y2}, ${edge.x2} ${edge.y2}`}
        strokeWidth={hierarchy ? 2 : edgeWidth(edge.amountKurus, maxEdge)}
      />
    );
  };

  const kinds: FinanceNode['kind'][] = ['source', 'cash', 'pool', 'sink'];
  return (
    <div className={`finance-flow-card ${listView ? 'finance-list-view' : ''}`}>
      <div className="finance-flow-head">
        <div><h2>Akış ağacı</h2><p>Düğüme odaklan, Ctrl ile tekerleği çevir veya sürükleyerek gezin.</p></div>
        <div className="finance-zoom">
          <button type="button" onClick={() => setZoom((value) => Math.max(0.4, value - 0.1))} aria-label="Uzaklaştır">−</button>
          <output>{Math.round(zoom * 100)}%</output>
          <button type="button" onClick={() => setZoom((value) => Math.min(1.5, value + 0.1))} aria-label="Yakınlaştır">+</button>
          <button type="button" onClick={fitCanvas}>Sığdır</button>
          <button type="button" onClick={() => setListView((value) => !value)}>{listView ? 'Ağaç' : 'Liste'}</button>
        </div>
      </div>
      <div
        ref={viewportRef}
        className="finance-canvas-viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="finance-desktop-flow">
          <div
            className="finance-canvas"
            style={{ width: layout.width, height: layout.height, left: pan.x, top: pan.y, transform: `scale(${zoom})` }}
          >
            <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label="Gelirden giderlere para akışı">
              {layout.hierarchyEdges.map((edge) => renderEdge(edge, true))}
              {layout.edges.map((edge) => renderEdge(edge))}
            </svg>
            {kinds.map((kind, index) => (
              <div className="finance-stage-label" style={{ left: 32 + index * (220 + 86), top: 6 }} key={kind}>{STAGE_LABEL[kind]}</div>
            ))}
            {layout.nodes.map((positioned) => {
              const issues = nodeIssues(positioned.node, summary.problems);
              const active = !selectedId || connected.has(positioned.node.id);
              return (
                <div key={positioned.node.id} className="finance-node-wrap" style={{ left: positioned.x, top: positioned.y }}>
                  <button
                    type="button"
                    className={`finance-node ${issues.length ? 'issue' : ''} ${active ? '' : 'dim'}`}
                    aria-pressed={selectedId === positioned.node.id}
                    tabIndex={selectedId === positioned.node.id || (!selectedId && positioned.node.id === layout.nodes[0]?.node.id) ? 0 : -1}
                    ref={(element) => {
                      if (element) buttonRefs.current.set(positioned.node.id, element);
                      else buttonRefs.current.delete(positioned.node.id);
                    }}
                    onClick={() => selectAndFocus(positioned.node.id)}
                    onKeyDown={moveFocus}
                    aria-label={`${positioned.node.name}, ${money(flowAmount(positioned.node))}`}
                  >
                    <NodeContent node={positioned.node} problems={issues} />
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
        <MobileFlow summary={summary} selectedId={selectedId} onSelect={selectAndFocus} collapsed={collapsed} onToggle={onToggle} />
      </div>
    </div>
  );
}

function MobileFlow({ summary, selectedId, onSelect, collapsed, onToggle }: Omit<GraphProps, 'canEdit' | 'onIncome'>) {
  const layout = layoutFinance(summary.nodes, summary.edges, collapsed);
  const visibleIds = new Set(layout.nodes.map((item) => item.node.id));
  const max = Math.max(1, ...summary.nodes.map((node) => Math.max(node.inKurus, node.outKurus)));
  const kinds: FinanceNode['kind'][] = ['source', 'cash', 'pool', 'sink'];

  return (
    <div className="finance-mobile-flow">
      {kinds.map((kind) => {
        const nodes = summary.nodes
          .filter((node) => node.kind === kind && visibleIds.has(node.id))
          .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'tr'));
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
                    <span>{money(flowAmount(node))}{issue ? ' · Dikkat gerekiyor' : ''}</span>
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
};

export function FlowDetails({ summary, selectedId, canEdit, onEdit, onAddNode, onTransfer }: FlowDetailsProps) {
  const node = summary.nodes.find((item) => item.id === selectedId) ?? null;
  const params = new URLSearchParams({ from: summary.from, to: summary.to });
  if (node) params.set('nodeId', node.id);
  const recent = useApi<MovementsResponse>(node ? `/api/finance/movements?${params.toString()}` : null);

  if (!node) {
    return (
      <aside className="finance-detail">
        <h2>Akış ayrıntısı</h2>
        <p className="finance-detail-subtitle">Bir düğüm seçince giren, çıkan ve son hareketler burada görünür.</p>
        <div className="finance-empty"><strong>Akıştan bir düğüm seç</strong><p>Seçtiğin dalın ayrıntıları ve düzenleme eylemleri açılır.</p></div>
      </aside>
    );
  }

  const issues = nodeIssues(node, summary.problems);
  return (
    <aside className="finance-detail">
      <h2>{node.name}</h2>
      <p className="finance-detail-subtitle">{KIND_LABEL[node.kind]} · {node.note || 'Not eklenmemiş'}</p>
      <dl>
        <dt>Giren</dt><dd className="para">{money(node.inKurus)}</dd>
        <dt>Çıkan</dt><dd className="para">{money(node.outKurus)}</dd>
        {node.kind === 'cash' || node.kind === 'pool' ? <><dt>Bakiye</dt><dd className="para">{money(node.balanceKurus)}</dd></> : null}
        {planPercent(node) !== null ? <><dt>Plan doluluğu</dt><dd>%{planPercent(node)}</dd></> : null}
      </dl>
      {issues.length ? (
        <div className="finance-problems">
          <h3>Dikkat isteyenler</h3>
          {issues.map((problem) => <p className={`finance-problem ${problemTone(problem)}`} key={`${problem.code}-${problem.title}`}><span className="finance-problem-mark">!</span><span><strong>{problem.title}</strong>{problem.detail}</span></p>)}
        </div>
      ) : null}
      <div className="finance-detail-actions">
        {canEdit ? <><button type="button" className="dg" onClick={() => onEdit(node)}>Düzenle</button><button type="button" className="dg" onClick={() => onAddNode(node)}>Alt dal ekle</button><button type="button" className="dg" onClick={onTransfer}>Para taşı</button></> : null}
      </div>
      <h3>Son hareketler</h3>
      {recent.loading ? <Loadable loading error="" onRetry={recent.reload} /> : recent.error ? <Loadable loading={false} error={recent.error} onRetry={recent.reload} /> : recent.data?.movements.length ? (
        <ul className="finance-movement-mini">
          {recent.data.movements.slice(0, 5).map((movement) => <li key={movement.id}><strong>{MOVEMENT_LABEL[movement.kind]} · {money(movement.amountKurus)}</strong><span>{dayText(movement.occurredOn)} · {movement.fromName} → {movement.toName}</span></li>)}
        </ul>
      ) : <Empty>Bu aralıkta hareket yok.</Empty>}
    </aside>
  );
}

export function nodeProblemTone(problem: FinanceProblem): string {
  return problemTone(problem);
}
