import assert from 'node:assert/strict';

import {
  PARALLEL_GATEWAY_PRESETS,
  createDefaultPaletteRegistry,
  createDefaultIconRegistry,
  createEdge,
  createEmptyProcess,
  createNode,
  createStudioController,
  exportBpmn,
  resolveGatewayRole,
  validateParallelGateway,
} from '../packages/studio/src/index.js';
import { createDefaultPropertiesRegistry } from '../packages/properties/src/index.js';

const splitPreset = PARALLEL_GATEWAY_PRESETS.diverging;
const joinPreset = PARALLEL_GATEWAY_PRESETS.converging;
assert.deepEqual(
  { label: splitPreset.label, type: splitPreset.nodeType, direction: splitPreset.preset.properties.gatewayDirection, iconId: splitPreset.iconId },
  { label: '并行分支', type: 'parallelGateway', direction: 'Diverging', iconId: 'ui.parallelDiverging' },
);
assert.deepEqual(
  { label: joinPreset.label, type: joinPreset.nodeType, direction: joinPreset.preset.properties.gatewayDirection, iconId: joinPreset.iconId },
  { label: '并行汇聚', type: 'parallelGateway', direction: 'Converging', iconId: 'ui.parallelConverging' },
);
const defaultIcons = createDefaultIconRegistry();
assert.ok(defaultIcons.has(splitPreset.iconId));
assert.ok(defaultIcons.has(joinPreset.iconId));
assert.notDeepEqual(defaultIcons.resolve(splitPreset.iconId).paths, defaultIcons.resolve(joinPreset.iconId).paths);
const overrideIcons = createDefaultIconRegistry([{ id: splitPreset.iconId, viewBox: '0 0 10 10', paths: [{ d: 'M1 1h8' }] }]);
assert.equal(overrideIcons.resolve(splitPreset.iconId).viewBox, '0 0 10 10');

const disconnectedSplit = createNode('parallelGateway', 0, 0, { id: 'Gateway_Disconnected', ...splitPreset.preset });
const disconnectedSplitModel = {
  nodes: [disconnectedSplit],
  edges: [
    createEdge(disconnectedSplit.id, 'Target_A'),
    createEdge(disconnectedSplit.id, 'Target_B'),
  ],
};
assert.ok(
  validateParallelGateway(disconnectedSplitModel, disconnectedSplit).some((message) => message.includes('一条入口')),
  '并行分支缺少入口时应提示结构不完整',
);
const disconnectedRole = resolveGatewayRole(disconnectedSplitModel, disconnectedSplit);
assert.equal(disconnectedRole.inferred, 'Diverging');
assert.equal(disconnectedRole.status, 'incomplete');
assert.equal(disconnectedRole.topologyComplete, false);
assert.deepEqual(disconnectedRole.issues, validateParallelGateway(disconnectedSplitModel, disconnectedSplit));

const undecided = createNode('parallelGateway', 0, 0, { id: 'Gateway_Undecided' });
const undecidedRole = resolveGatewayRole({ nodes: [undecided], edges: [] }, undecided);
assert.equal(undecidedRole.inferred, 'Unspecified');
assert.equal(undecidedRole.status, 'ambiguous');
assert.equal(undecidedRole.topologyComplete, false);

const palette = createDefaultPaletteRegistry();
let sections = palette.resolve();
for (const sectionId of ['favorites', 'gateways']) {
  const section = sections.find((item) => item.id === sectionId);
  const split = section.items.find((item) => item.id === 'node-parallelGateway');
  const join = section.items.find((item) => item.id === 'node-parallelGateway-converging');
  assert.equal(split.label, '并行分支');
  assert.equal(split.iconId, splitPreset.iconId);
  assert.equal(split.create.preset.properties.gatewayDirection, 'Diverging');
  assert.equal(join.label, '并行汇聚');
  assert.equal(join.iconId, joinPreset.iconId);
  assert.equal(join.create.preset.properties.gatewayDirection, 'Converging');
  assert.ok(!section.items.some((item) => /(?:exclusive|inclusive).*converging/i.test(item.id)), '非并行网关不应增加汇聚快捷入口');
}
palette.registerProvider(900, { id: 'remove-parallel-join', sections: [{ id: 'gateways', items: [{ id: 'remove-join', position: { remove: 'node-parallelGateway-converging' } }] }] });
sections = palette.resolve();
assert.ok(!sections.find((item) => item.id === 'gateways').items.some((item) => item.id === 'node-parallelGateway-converging'));

const model = createEmptyProcess();
const before = createNode('userTask', 20, 160, { id: 'Task_Before' });
const split = createNode('parallelGateway', 180, 160, { id: 'Gateway_Split', ...splitPreset.preset });
const left = createNode('userTask', 80, 80, { id: 'Task_Left' });
const right = createNode('userTask', 80, 240, { id: 'Task_Right' });
const join = createNode('parallelGateway', 420, 160, { id: 'Gateway_Join', ...joinPreset.preset });
const after = createNode('serviceTask', 680, 150, { id: 'Task_After' });
model.nodes.push(before, split, left, right, join, after);
model.edges.push(
  createEdge(before.id, split.id, { id: 'Flow_Before_Split' }),
  createEdge(split.id, left.id, { id: 'Flow_Split_Left', name: '分支 A' }),
  createEdge(split.id, right.id, { id: 'Flow_Split_Right', name: '分支 B' }),
  createEdge(left.id, join.id, { id: 'Flow_Left_Join' }),
  createEdge(right.id, join.id, { id: 'Flow_Right_Join' }),
  createEdge(join.id, after.id, { id: 'Flow_Join_After' }),
);

assert.deepEqual(
  (({ declared, effective, incoming, outgoing }) => ({ declared, effective, incoming: incoming.length, outgoing: outgoing.length }))(resolveGatewayRole(model, join)),
  { declared: 'Converging', effective: 'Converging', incoming: 2, outgoing: 1 },
);
const automaticJoin = { ...join, properties: { ...join.properties, gatewayDirection: 'Unspecified' } };
assert.deepEqual(
  (({ inferred, effective, status, topologyComplete }) => ({ inferred, effective, status, topologyComplete }))(resolveGatewayRole(model, automaticJoin)),
  { inferred: 'Converging', effective: 'Converging', status: 'valid', topologyComplete: true },
);
assert.match(
  exportBpmn(model),
  /<bpmn:parallelGateway[^>]*id="Gateway_Join"[^>]*gatewayDirection="Converging"/,
  '并行汇聚应按标准 Converging 网关导出',
);

const studio = createStudioController({ model });
const properties = createDefaultPropertiesRegistry({ studio });
studio.select({ kind: 'node', id: split.id });
let resolved = properties.getGroups();
const splitGroupIds = resolved.groups.map((group) => group.id);
assert.ok(splitGroupIds.indexOf('gateway') < splitGroupIds.indexOf('gateway-branches'));
assert.ok(splitGroupIds.indexOf('gateway-branches') < splitGroupIds.indexOf('parallel-structure'));
assert.ok(!splitGroupIds.includes('parallel-incoming'));
const splitBranchEntry = resolved.groups.find((group) => group.id === 'gateway-branches').entries.find((entry) => entry.type === 'branchList');
assert.deepEqual(splitBranchEntry.fields, ['name']);
const splitRows = properties.getValue(splitBranchEntry, resolved.context);
splitRows[0] = { ...splitRows[0], name: '采购', condition: '${invalid}', isDefault: true };
properties.setValue(splitBranchEntry, splitRows, resolved.context);
assert.equal(model.edges.find((edge) => edge.id === 'Flow_Split_Left').name, '采购');
assert.equal(model.edges.find((edge) => edge.id === 'Flow_Split_Left').condition, '');
assert.equal(model.edges.find((edge) => edge.id === 'Flow_Split_Left').isDefault, false);

studio.select({ kind: 'node', id: join.id });
resolved = properties.getGroups();
assert.ok(resolved.groups.some((group) => group.id === 'parallel-incoming'));
assert.ok(resolved.groups.some((group) => group.id === 'parallel-outgoing'));
assert.ok(resolved.groups.some((group) => group.id === 'parallel-structure'));
assert.ok(!resolved.groups.some((group) => group.id === 'gateway-branches'));
const incomingEntry = resolved.groups.find((group) => group.id === 'parallel-incoming').entries[0];
assert.equal(incomingEntry.type, 'flow-list');
assert.equal(incomingEntry.relation, 'source');
assert.deepEqual(properties.getValue(incomingEntry, resolved.context).map((edge) => edge.id), ['Flow_Left_Join', 'Flow_Right_Join']);
const outgoingEntry = resolved.groups.find((group) => group.id === 'parallel-outgoing').entries.find((entry) => entry.type === 'flow-list');
assert.equal(outgoingEntry.relation, 'target');
assert.deepEqual(properties.getValue(outgoingEntry, resolved.context).map((edge) => edge.id), ['Flow_Join_After']);
assert.ok(resolved.groups.find((group) => group.id === 'gateway').entries.some((entry) => entry.id === 'parallel-role'));

assert.equal(studio.validate().filter((issue) => issue.elementId === join.id).length, 0, '有效并行汇聚不应被误报出口不足');
studio.select({ kind: 'edge', id: 'Flow_Split_Left' });
resolved = properties.getGroups();
assert.ok(!resolved.groups.some((group) => group.id === 'condition'), '业务视图不应为并行出口显示条件和默认线路');
studio.setPropertiesProfile('developer');
resolved = properties.getGroups();
assert.ok(resolved.groups.some((group) => group.id === 'condition'), '开发者视图应保留并行出口的原始条件配置');

studio.updateEdge('Flow_Split_Left', { condition: '${legacy}', isDefault: true });
studio.updateNode(split.id, { properties: { gatewayDirection: 'Converging' } });
assert.equal(model.edges.find((edge) => edge.id === 'Flow_Split_Left').condition, '${legacy}');
assert.equal(model.edges.find((edge) => edge.id === 'Flow_Split_Left').isDefault, true);
assert.ok(studio.validate().some((issue) => issue.elementId === split.id && issue.message.includes('条件表达式')));
assert.ok(studio.validate().some((issue) => issue.elementId === split.id && issue.message.includes('默认出口')));

const quickJoin = studio.quickAdd(after.id, joinPreset.nodeType, joinPreset.preset);
assert.equal(quickJoin.name, '并行汇聚');
assert.equal(quickJoin.properties.gatewayDirection, 'Converging');

studio.select({ kind: 'node', id: join.id });
resolved = properties.getGroups();
assert.ok(resolved.groups.find((group) => group.id === 'gateway').entries.some((entry) => entry.id === 'gateway-direction'));

studio.destroy();
console.log('parallel gateway role tests passed');
