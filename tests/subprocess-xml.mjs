import assert from 'node:assert/strict';

import { createEdge, createEmptyProcess, createNode } from '../packages/core/src/index.js';
import { exportBpmn } from '../packages/bpmn-model/src/index.js';
import { projectModel } from '../packages/viewer/src/index.js';

const model = createEmptyProcess();
model.id = 'Process_Nested';
model.name = '嵌套流程';

const subprocess = createNode('subProcess', 300, 180, { id: 'SubProcess_A', name: '审批子流程', scopeId: model.id });
const start = createNode('startEvent', 80, 120, { id: 'Start_A', scopeId: subprocess.id });
const task = createNode('userTask', 220, 100, { id: 'Task_A', scopeId: subprocess.id });
const transaction = createNode('transaction', 480, 100, { id: 'Transaction_B', name: '事务处理', scopeId: subprocess.id });
const nestedTask = createNode('serviceTask', 140, 120, { id: 'Task_B', scopeId: transaction.id });

model.nodes.push(subprocess, start, task, transaction, nestedTask);
model.edges.push(
  createEdge(start.id, task.id, { id: 'Flow_A', scopeId: subprocess.id }),
);

const xml = exportBpmn(model);
const subprocessStart = xml.indexOf('<bpmn:subProcess id="SubProcess_A"');
const subprocessEnd = xml.indexOf('</bpmn:subProcess>', subprocessStart);
const transactionStart = xml.indexOf('<bpmn:transaction id="Transaction_B"', subprocessStart);
const transactionEnd = xml.indexOf('</bpmn:transaction>', transactionStart);

assert.ok(subprocessStart >= 0 && subprocessEnd > subprocessStart, 'subprocess must serialize with a nested body');
assert.ok(xml.indexOf('<bpmn:startEvent id="Start_A"', subprocessStart) < subprocessEnd, 'child nodes must serialize inside their subprocess');
assert.ok(xml.indexOf('<bpmn:sequenceFlow id="Flow_A"', subprocessStart) < subprocessEnd, 'child edges must serialize inside their subprocess');
assert.ok(transactionStart > subprocessStart && transactionEnd < subprocessEnd, 'nested subprocess containers must serialize recursively');
assert.ok(xml.indexOf('<bpmn:serviceTask id="Task_B"', transactionStart) < transactionEnd, 'grandchild nodes must serialize inside the nested scope');
assert.match(xml, /bpmnElement="SubProcess_A" isExpanded="false"/);
assert.match(xml, /bpmnElement="Transaction_B" isExpanded="false"/);
assert.doesNotMatch(xml.slice(subprocessEnd + '</bpmn:subProcess>'.length, xml.indexOf('</bpmn:process>')), /id="(?:Start_A|Task_A|Transaction_B|Task_B|Flow_A)"/, 'nested flow elements must not leak into the root process body');

const viewerModel = projectModel(model, 'standard');
assert.deepEqual(viewerModel.nodes.map((node) => node.id), [subprocess.id], 'readonly viewers must show only the root scope');
assert.deepEqual(viewerModel.edges, []);

console.log('subprocess XML tests passed');
