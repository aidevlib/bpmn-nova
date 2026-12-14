import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { createEmptyProcess, getScopeIntegrityIssues } from '../packages/core/src/index.js';
import { createStudioController } from '../packages/studio/src/index.js';

const studio = createStudioController({ model: createEmptyProcess() });
const rootId = studio.model.id;

assert.equal(studio.getState().activeScopeId, rootId);
assert.deepEqual(studio.getState().scopePath, [{ id: rootId, name: '未命名流程', kind: 'process' }]);

const subprocess = studio.commands.createNode({
  nodeType: 'subProcess',
  point: { x: 200, y: 180 },
  preset: { id: 'SubProcess_Review', name: '复核子流程' },
});
const rootTask = studio.commands.createNode({ nodeType: 'userTask', point: { x: 520, y: 180 }, preset: { id: 'Task_Root' } });
assert.equal(subprocess.scopeId, rootId);
assert.equal(subprocess.isExpanded, false);
assert.equal(studio.commands.enterScope(subprocess.id), true);
assert.equal(studio.getState().activeScopeId, subprocess.id);
assert.deepEqual(studio.getState().selection, { kind: 'node', id: subprocess.id });
assert.deepEqual(studio.getState().scopePath.map((item) => item.id), [rootId, subprocess.id]);

const start = studio.commands.createNode({ nodeType: 'startEvent', point: { x: 100, y: 180 }, preset: { id: 'Start_Review' } });
const task = studio.commands.createNode({ nodeType: 'userTask', point: { x: 260, y: 160 }, preset: { id: 'Task_Review' } });
assert.equal(start.scopeId, subprocess.id);
assert.equal(task.scopeId, subprocess.id);
assert.deepEqual(studio.getActiveGraph().nodes.map((node) => node.id), [start.id, task.id]);
assert.ok(studio.commands.connect(start.id, task.id));

assert.equal(studio.commands.connect(task.id, rootTask.id), null, 'sequence flows cannot cross subprocess scopes');

const nested = studio.commands.createNode({ nodeType: 'transaction', point: { x: 520, y: 140 }, preset: { id: 'Transaction_Nested', name: '嵌套事务' } });
assert.equal(studio.commands.enterScope(nested.id), true);
const nestedTask = studio.commands.createNode({ nodeType: 'serviceTask', point: { x: 160, y: 140 }, preset: { id: 'Task_Nested' } });
assert.equal(nestedTask.scopeId, nested.id);
assert.deepEqual(studio.getState().scopePath.map((item) => item.id), [rootId, subprocess.id, nested.id]);

assert.equal(studio.commands.leaveScope(), true);
assert.equal(studio.getState().activeScopeId, subprocess.id);
assert.deepEqual(studio.getState().selection, { kind: 'node', id: nested.id }, 'leaving a scope must select its owner in the parent canvas');
assert.equal(studio.commands.changeNodeType(nested.id, 'userTask'), false, 'a non-empty subprocess cannot become a non-container node');
assert.equal(studio.commands.changeElementId('node', nested.id, 'Transaction_Renamed'), true);
assert.equal(nestedTask.scopeId, 'Transaction_Renamed');
assert.equal(studio.commands.enterScope('Transaction_Renamed'), true);
assert.equal(studio.getState().activeScopeId, 'Transaction_Renamed');

assert.equal(studio.commands.leaveScope(), true);
assert.equal(studio.commands.remove({ kind: 'node', id: 'Transaction_Renamed' }), true);
assert.equal(studio.model.nodes.some((node) => node.id === 'Task_Nested'), false, 'deleting a subprocess must delete all descendants');
assert.equal(studio.model.edges.some((edge) => edge.scopeId === 'Transaction_Renamed'), false);

studio.undo();
assert.ok(studio.model.nodes.some((node) => node.id === 'Task_Nested'));
assert.equal(studio.getState().activeScopeId, subprocess.id, 'undo should keep the current valid scope');

assert.equal(studio.commands.navigateToScope(rootId), true);
assert.equal(studio.getState().activeScopeId, rootId);
assert.deepEqual(studio.getState().selection, { kind: 'node', id: subprocess.id }, 'breadcrumb navigation must select the subprocess that was exited');
assert.equal(studio.commands.leaveScope(), false);

for (const [type, id] of [['eventSubProcess', 'Event_Sub'], ['adHocSubProcess', 'AdHoc_Sub']]) {
  const node = studio.commands.createNode({ nodeType: type, point: { x: 700, y: 200 }, preset: { id } });
  assert.equal(studio.commands.enterScope(node.id), true, `${type} must support drill-in editing`);
  assert.equal(studio.commands.leaveScope(), true);
}
const callActivity = studio.commands.createNode({ nodeType: 'callActivity', point: { x: 900, y: 200 }, preset: { id: 'Call_External' } });
assert.equal(studio.commands.enterScope(callActivity.id), false, 'Call Activity references an external process and must not drill into a local scope');

studio.destroy();

const fallbackStudio = createStudioController({ model: createEmptyProcess() });
const fallbackRootId = fallbackStudio.model.id;
const fallbackParent = fallbackStudio.createNode({ nodeType: 'subProcess', preset: { id: 'Fallback_Parent' } });
fallbackStudio.enterScope(fallbackParent.id);
const fallbackChild = fallbackStudio.createNode({ nodeType: 'subProcess', preset: { id: 'Fallback_Child' } });
fallbackStudio.enterScope(fallbackChild.id);
fallbackStudio.createNode({ nodeType: 'userTask', preset: { id: 'Fallback_Task' } });
assert.equal(fallbackStudio.undo(), true);
assert.equal(fallbackStudio.getState().activeScopeId, fallbackChild.id);
assert.equal(fallbackStudio.undo(), true);
assert.equal(fallbackStudio.getState().activeScopeId, fallbackParent.id, 'undo must fall back to the nearest surviving parent scope');
assert.deepEqual(fallbackStudio.getState().scopePath.map((item) => item.id), [fallbackRootId, fallbackParent.id]);
fallbackStudio.destroy();

const invalidModel = createEmptyProcess();
invalidModel.nodes.push({ id: 'Invalid_Node', type: 'userTask', scopeId: 'Missing_Scope' });
assert.deepEqual(getScopeIntegrityIssues(invalidModel), [
  { kind: 'node', id: 'Invalid_Node', scopeId: 'Missing_Scope', reason: 'missing-scope' },
]);

const [reactAdapter, vueAdapter, publicTypes] = await Promise.all([
  readFile(new URL('../packages/react/src/index.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../packages/vue/src/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../packages/studio/src/index.d.ts', import.meta.url), 'utf8'),
]);
assert.match(reactAdapter, /event\.type === 'scopeChanged'[^\n]*(?:props|callbacksRef\.current)\.onScopeChange/, 'React Studio must forward scope changes through the latest callback');
assert.match(vueAdapter, /'scope-change'/, 'Vue Studio must declare the scope-change event');
assert.match(vueAdapter, /event\.type === 'scopeChanged'[^\n]*emit\('scope-change'/, 'Vue Studio must forward scope changes');
assert.match(publicTypes, /activeScopeId:\s*string/);
assert.match(publicTypes, /scopeId\?:\s*string/);
console.log('subprocess scope tests passed');
