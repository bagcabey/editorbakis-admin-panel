import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinanceEdge, FinanceNode } from '../../types.js';
import { addMonthsClamped, connectedFinanceNodes, fitFinanceScale, orderNodesByTree } from './yerlesim.js';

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
  assert.equal(fitFinanceScale(1000, 500, 500, 300), 0.5);
  assert.equal(fitFinanceScale(1000, 500, 200, 100, 0.4), 0.4);
});

test('ay ekleme ay sonunu aşmaz', () => {
  assert.equal(addMonthsClamped('2025-01-31', 1), '2025-02-28');
  assert.equal(addMonthsClamped('2024-01-31', 1), '2024-02-29');
  assert.equal(addMonthsClamped('2025-01-31', 2), '2025-03-31');
});
