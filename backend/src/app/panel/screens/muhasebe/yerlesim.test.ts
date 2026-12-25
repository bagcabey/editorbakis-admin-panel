import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinanceEdge, FinanceNode } from '../../types.js';
import { activeFinanceNodes, addMonthsClamped, connectedFinanceNodes, fitFinanceScale, layoutFinance, orderNodesByTree } from './yerlesim.js';
import { flowAmount, monthsInRange, otherIncomeSource, planPercent, sourceForService } from './model.js';

const node = (id: string, parentId: string | null, sortOrder: number): FinanceNode => ({
  id,
  parentId,
  kind: 'source',
  code: id,
  name: id,
  note: '',
  shareBp: null,
  monthlyPlanKurus: null,
  sortOrder,
  active: true,
  isLeaf: true,
  version: 1,
  inKurus: 0,
  outKurus: 0,
  balanceKurus: 0,
});

test('ağaç sırası kökü, çocuklarını ve kardeşlerini derinlik önceliğiyle dizer', () => {
  const nodes = [
    node('sibling', null, 2),
    node('root', null, 1),
    node('child', 'root', 1),
    node('grandchild', 'child', 1),
  ];
  const children = new Map<string, FinanceNode[]>([
    ['root', [nodes[2]!]],
    ['child', [nodes[3]!]],
  ]);
  const ordered = orderNodesByTree(nodes, new Set(nodes.map((item) => item.id)), children, []);
  assert.deepEqual(ordered.map((item) => item.id), ['root', 'child', 'grandchild', 'sibling']);
});

test('vurgulama kapanışı yönlü olarak yalnız ataları ve torunları alır', () => {
  const edges: FinanceEdge[] = [
    { fromId: 'gelir', toId: 'kasa', amountKurus: 100, count: 1 },
    { fromId: 'kasa', toId: 'havuz-a', amountKurus: 60, count: 1 },
    { fromId: 'kasa', toId: 'havuz-b', amountKurus: 40, count: 1 },
    { fromId: 'havuz-a', toId: 'gider-a', amountKurus: 60, count: 1 },
    { fromId: 'havuz-b', toId: 'gider-b', amountKurus: 40, count: 1 },
  ];
  assert.deepEqual(
    [...connectedFinanceNodes('havuz-a', edges)].sort(),
    ['gelir', 'havuz-a', 'gider-a', 'kasa'].sort(),
  );
});

test('sığdırma ölçeği gerçek tuval ve görünüm alanını kullanır', () => {
  assert.equal(fitFinanceScale(1000, 900), 0.9);
  assert.equal(fitFinanceScale(1000, 300), 0.8);
  assert.equal(fitFinanceScale(800, 1200), 1);
});

test('tutar dalın yönünden okunur, plan aralıktaki ay sayısıyla ölçülür', () => {
  const base = { ...node('a', null, 1), inKurus: 300, outKurus: 700, balanceKurus: 50, monthlyPlanKurus: 100 };
  assert.equal(flowAmount({ ...base, kind: 'source' }), 700);
  assert.equal(flowAmount({ ...base, kind: 'sink' }), 300);
  assert.equal(flowAmount({ ...base, kind: 'cash' }), 50);
  assert.equal(monthsInRange('2025-11-01', '2026-01-31'), 3);
  assert.equal(planPercent({ ...base, kind: 'sink' }, 3), 100);
  assert.equal(planPercent({ ...base, kind: 'sink' }, 1), 300);
});

test('boş dal gizlenir, dolu dalın üstü ve boş aşamanın kökü kalır', () => {
  const zero = { inKurus: 0, outKurus: 0, balanceKurus: 0 };
  const nodes = [
    { ...node('ust', null, 1), ...zero, kind: 'source' as const },
    { ...node('dolu', 'ust', 1), ...zero, kind: 'source' as const, outKurus: 10 },
    { ...node('bos', 'ust', 2), ...zero, kind: 'source' as const },
    { ...node('gider', null, 1), ...zero, kind: 'sink' as const },
    { ...node('gider-alt', 'gider', 1), ...zero, kind: 'sink' as const },
  ];
  assert.deepEqual(activeFinanceNodes(nodes, [], []).map((item) => item.id), ['ust', 'dolu', 'gider']);
  assert.ok(activeFinanceNodes(nodes, [], [{ nodeId: 'bos' }]).some((item) => item.id === 'bos'));
});

test('dal çizgisi üst dalın altından çıkıp alt dalın soluna girer', () => {
  const layout = layoutFinance([node('ust', null, 1), node('alt', 'ust', 1)], [], new Set());
  const [edge] = layout.hierarchyEdges;
  const parent = layout.nodes.find((item) => item.node.id === 'ust')!;
  const child = layout.nodes.find((item) => item.node.id === 'alt')!;
  assert.ok(edge);
  assert.equal(edge.y1, parent.y + parent.height);
  assert.equal(edge.x2, child.x);
  assert.ok(edge.x1 < edge.x2 && edge.y1 < edge.y2);
});

test('ay ekleme ay sonunu aşmaz', () => {
  assert.equal(addMonthsClamped('2025-01-31', 1), '2025-02-28');
  assert.equal(addMonthsClamped('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonthsClamped('2025-01-31', 2), '2025-03-31');
});

test('gelir dalı anlaşmanın hizmetinden gelir, bilinmeyen hizmette boş kalır', () => {
  const sources = ['editorial.first_read', 'editorial.copy_edit', 'education.one_to_one', 'education.creative_writing', 'other_income']
    .map((code, index) => node(code, null, index));
  assert.equal(sourceForService(sources, 'education.one_to_one'), 'education.one_to_one');
  assert.equal(sourceForService(sources, 'editorial.line_edit'), 'editorial.copy_edit');
  assert.equal(sourceForService(sources, 'education.group_five'), 'education.creative_writing');
  assert.equal(sourceForService(sources, 'editorial.yok'), '');
  assert.equal(sourceForService(sources, null), '');
  assert.equal(otherIncomeSource(sources), 'other_income');
});
