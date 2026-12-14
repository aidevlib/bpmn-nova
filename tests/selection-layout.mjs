import assert from 'node:assert/strict';

import {
  createEmptyProcess,
  createStudioController,
} from '../packages/studio/src/index.js';

const studio = createStudioController({ model: createEmptyProcess('flowable') });
const first = studio.commands.createNode({ nodeType: 'userTask', point: { x: 100, y: 100 }, preset: { name: '发起申请' } });
const second = studio.commands.createNode({ nodeType: 'serviceTask', point: { x: 400, y: 100 }, preset: { name: '数据校验' } });
const third = studio.commands.createNode({ nodeType: 'userTask', point: { x: 700, y: 100 }, preset: { name: '经理审批' } });

const selection = studio.selectInRect({ x: 90, y: 80, width: 540, height: 120 });
assert.deepEqual(selection, {
  kind: 'multi',
  items: [
    { kind: 'node', id: first.id },
    { kind: 'node', id: second.id },
  ],
});
assert.deepEqual(studio.getSelectionBounds(), { x: 100, y: 100, width: 516, height: 72 });

studio.selectInRect({ x: 690, y: 80, width: 240, height: 120 }, { mode: 'add' });
assert.equal(studio.selection.kind, 'multi');
assert.deepEqual(studio.selection.items.map((item) => item.id), [first.id, second.id, third.id]);

studio.selectInRect({ x: 390, y: 80, width: 240, height: 120 }, { mode: 'toggle' });
assert.deepEqual(studio.selection.items.map((item) => item.id), [first.id, third.id]);

studio.selectInRect({ x: 2000, y: 2000, width: 20, height: 20 });
assert.deepEqual(studio.selection, { kind: 'process', id: studio.model.id });

studio.commands.updateNode(first.id, { x: 100, y: 120 });
studio.commands.updateNode(second.id, { x: 420, y: 260 });
studio.commands.updateNode(third.id, { x: 760, y: 420 });
studio.select({ kind: 'multi', items: [first, second, third].map((node) => ({ kind: 'node', id: node.id })) });
assert.equal(studio.arrangeSelection({ type: 'align', alignment: 'top' }), true);
assert.deepEqual(studio.model.nodes.map((node) => node.y), [120, 120, 120]);
studio.undo();
assert.deepEqual(studio.model.nodes.map((node) => node.y), [120, 260, 420], 'selection arrangement must undo as one history entry');

studio.commands.updateNode(first.id, { x: 100 });
studio.commands.updateNode(second.id, { x: 460 });
studio.commands.updateNode(third.id, { x: 1000 });
studio.select({ kind: 'multi', items: [first, second, third].map((node) => ({ kind: 'node', id: node.id })) });
assert.equal(studio.arrangeSelection({ type: 'distribute', axis: 'horizontal' }), true);
assert.deepEqual(studio.model.nodes.map((node) => node.x), [100, 550, 1000]);

const firstFlow = studio.commands.connect(first.id, second.id, { name: '内部线路', condition: '${approved}', waypoints: [{ x: 1, y: 2 }] });
const secondFlow = studio.commands.connect(second.id, third.id, { name: '外部线路', waypoints: [{ x: 3, y: 4 }] });
studio.select({ kind: 'multi', items: [first, second].map((node) => ({ kind: 'node', id: node.id })) });
assert.equal(studio.arrangeSelection({ type: 'reroute' }), true);
assert.equal(studio.model.edges.find((edge) => edge.id === firstFlow.id).waypoints, null);
assert.equal(studio.model.edges.find((edge) => edge.id === secondFlow.id).waypoints, null, 'incident external routes must also be refreshed');
assert.equal(studio.model.edges.find((edge) => edge.id === firstFlow.id).condition, '${approved}', 'rerouting must preserve business data');

const unselectedBefore = { x: studio.model.nodes[2].x, y: studio.model.nodes[2].y };
assert.equal(studio.arrangeSelection({ type: 'layout' }), true);
assert.deepEqual(
  { x: studio.model.nodes[2].x, y: studio.model.nodes[2].y },
  unselectedBefore,
  'selection layout must not move unselected nodes',
);

studio.destroy();

const dependentStudio = createStudioController({ model: createEmptyProcess('flowable') });
const host = dependentStudio.commands.createNode({ nodeType: 'userTask', point: { x: 100, y: 100 }, preset: { name: '审批任务' } });
const peer = dependentStudio.commands.createNode({ nodeType: 'serviceTask', point: { x: 420, y: 300 }, preset: { name: '归档任务' } });
const boundary = dependentStudio.commands.createNode({
  nodeType: 'timerBoundaryEvent',
  point: { x: 280, y: 150 },
  preset: { name: '超时', properties: { attachedToRef: host.id, cancelActivity: true } },
});
dependentStudio.commands.createNode({ nodeType: 'participant', point: { x: 60, y: 60 }, preset: { name: '采购池' } });
dependentStudio.selectInRect({ x: 0, y: 0, width: 900, height: 500 });
assert.deepEqual(dependentStudio.selection.items.map((item) => item.id), [host.id, peer.id], 'marquee selection must exclude dependent boundary events and structural containers');
const boundaryY = boundary.y;
dependentStudio.arrangeSelection({ type: 'align', alignment: 'bottom' });
assert.equal(host.y, peer.y);
assert.equal(boundary.y, boundaryY + 200, 'attached boundary events must follow their host during arrangement');
let invalidChanges = 0;
const offInvalid = dependentStudio.subscribe((event) => { if (event.type === 'modelChanged') invalidChanges += 1; });
assert.equal(dependentStudio.arrangeSelection({ type: 'align', alignment: 'unknown' }), false);
assert.equal(invalidChanges, 0, 'invalid selection operations must not create history or model changes');
offInvalid();
dependentStudio.destroy();

console.log('✓ selection layout tests passed');
