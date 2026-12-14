import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  createDefaultContextMenuRegistry,
  createEmptyProcess,
  createStudioController,
} from '../packages/studio/src/index.js';

const studio = createStudioController({ model: createEmptyProcess('flowable') });
const first = studio.commands.createNode({ nodeType: 'userTask', point: { x: 100, y: 100 }, preset: { name: '提交申请' } });
const second = studio.commands.createNode({ nodeType: 'serviceTask', point: { x: 420, y: 100 }, preset: { name: '数据校验' } });
const subprocess = studio.commands.createNode({ nodeType: 'subProcess', point: { x: 740, y: 100 }, preset: { name: '复核子流程' } });

const calls = [];
const canvas = {
  fitView() { calls.push('fit-view'); },
  fitSelection() { calls.push('fit-selection'); return true; },
  setPointerMode(mode) { calls.push(`pointer:${mode}`); return true; },
  startConnect(nodeId) { calls.push(`connect:${nodeId}`); return true; },
  openQuickAdd(nodeId) { calls.push(`quick-add:${nodeId}`); return true; },
  editEdgeName(edgeId) { calls.push(`rename:${edgeId}`); return true; },
};
const registry = createDefaultContextMenuRegistry();

const context = (target, selection = target) => ({ studio, canvas, target, selection });
const ids = (actions) => actions.map((action) => action.id);

const canvasActions = registry.resolve(context({ kind: 'canvas', id: studio.model.id }, { kind: 'process', id: studio.model.id }));
assert.deepEqual(ids(canvasActions), [
  'canvas.fit', 'canvas.beautify', 'canvas.reroute',
  'pointer.select', 'pointer.marquee', 'pointer.pan',
]);

const taskActions = registry.resolve(context({ kind: 'node', id: first.id }));
assert.deepEqual(ids(taskActions), ['node.quickAdd', 'node.connect', 'node.duplicate', 'selection.delete']);
assert.ok(!taskActions.some((action) => action.id === 'node.enterScope'), 'ordinary nodes must not expose subprocess navigation');

const subprocessActions = registry.resolve(context({ kind: 'node', id: subprocess.id }));
assert.deepEqual(ids(subprocessActions), ['node.quickAdd', 'node.connect', 'node.enterScope', 'node.duplicate', 'selection.delete']);

const edge = studio.commands.connect(first.id, second.id, { name: '校验线路', waypoints: [{ x: 10, y: 10 }] });
const edgeActions = registry.resolve(context({ kind: 'edge', id: edge.id }));
assert.deepEqual(ids(edgeActions), [
  'edge.insertNode', 'edge.rename', 'edge.resetRoute', 'edge.locateSource', 'edge.locateTarget', 'selection.delete',
]);

studio.select({ kind: 'multi', items: [first, second].map((node) => ({ kind: 'node', id: node.id })) });
const multiActions = registry.resolve(context({ kind: 'multi', items: studio.selection.items }, studio.selection));
assert.equal(multiActions.find((action) => action.id === 'selection.distribute.horizontal')?.disabled, true, 'two nodes cannot be distributed');
assert.equal(multiActions.find((action) => action.id === 'selection.align.left')?.disabled, false);
assert.equal(multiActions.at(-1).id, 'selection.delete');

studio.select({ kind: 'multi', items: [first, second, subprocess].map((node) => ({ kind: 'node', id: node.id })) });
const threeNodeActions = registry.resolve(context({ kind: 'multi', items: studio.selection.items }, studio.selection));
assert.equal(threeNodeActions.find((action) => action.id === 'selection.distribute.horizontal')?.disabled, false);

canvasActions.find((action) => action.id === 'canvas.fit').execute(context({ kind: 'canvas', id: studio.model.id }));
taskActions.find((action) => action.id === 'node.connect').execute(context({ kind: 'node', id: first.id }));
edgeActions.find((action) => action.id === 'edge.rename').execute(context({ kind: 'edge', id: edge.id }));
assert.deepEqual(calls, ['fit-view', `connect:${first.id}`, `rename:${edge.id}`]);

registry.registerProvider(900, {
  id: 'company-context-actions',
  getActions() {
    return [
      { id: 'remove-reroute', position: { remove: 'canvas.reroute' } },
      { id: 'company.audit', label: '审计信息', iconId: 'ui.locate', group: 'primary', position: { after: 'canvas.fit' }, execute() {} },
      { id: 'canvas.beautify', label: '企业美化', iconId: 'ui.magic', group: 'primary', position: { replace: 'canvas.beautify' }, execute() {} },
    ];
  },
});
const customized = registry.resolve(context({ kind: 'canvas', id: studio.model.id }));
assert.ok(!ids(customized).includes('canvas.reroute'));
assert.equal(customized.find((action) => action.id === 'canvas.beautify')?.label, '企业美化');
assert.equal(ids(customized).indexOf('company.audit'), ids(customized).indexOf('canvas.fit') + 1);

const types = await readFile(new URL('../packages/studio/src/index.d.ts', import.meta.url), 'utf8');
assert.match(types, /export type ContextMenuTarget/);
assert.match(types, /export interface ContextMenuAction/);
assert.match(types, /export class ContextMenuRegistry/);
assert.match(types, /contextMenuRegistry\?: ContextMenuRegistry/);
assert.match(types, /contextMenu\?: HTMLElement \| ContextMenuSlot \| null/);

studio.destroy();
console.log('✓ context menu action registry tests passed');
