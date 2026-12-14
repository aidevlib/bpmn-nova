import assert from 'node:assert/strict';

import {
  createStudioController,
  createEmptyProcess,
} from '../packages/studio/src/index.js';

const studio = createStudioController({ model: createEmptyProcess('flowable') });

assert.deepEqual(studio.getState().selection, { kind: 'process', id: 'Process_1' });
assert.equal(studio.model.settings.showGrid, true, 'new processes must show the editor grid by default');
assert.equal(studio.model.settings.gridSize, 16, 'the existing 16px grid size remains the default');
assert.equal(studio.model.settings.snapToGrid, false, 'grid snapping remains opt-in');
assert.equal(studio.model.settings.alignmentGuides, true, 'magnetic alignment guides must remain enabled by default');

const reasons = [];
const off = studio.subscribe((event) => reasons.push(event.type));

const node = studio.commands.createNode({
  nodeType: 'userTask',
  point: { x: 120, y: 240 },
  preset: { name: '部门审批', properties: { candidateGroups: 'department-manager' } },
});

assert.equal(node.name, '部门审批');
assert.equal(node.properties.candidateGroups, 'department-manager');
assert.deepEqual(studio.getState().selection, { kind: 'node', id: node.id });
assert.ok(reasons.includes('modelChanged'));
assert.ok(reasons.includes('selectionChanged'));

studio.undo();
assert.equal(studio.getState().model.nodes.length, 0);
studio.redo();
assert.equal(studio.getState().model.nodes.length, 1);

studio.select(null);
assert.equal(studio.getState().selection, null);
off();
studio.destroy();

console.log('✓ studio controller tests passed');
