import assert from 'node:assert/strict';

import { createEdge, createEmptyProcess, createNode, createSampleProcess } from '../packages/core/src/index.js';
import { createRuntimePresentation, demoRuntime, normalizeRuntime } from '../packages/runtime/src/index.js';

assert.deepEqual(normalizeRuntime(null).activities, [], 'null runtime must normalize for design and definition viewers');

const demo = demoRuntime();
assert.equal(demo.transitions.length, 1, 'the default runtime demo must visibly exercise a rejection transition');
assert.equal(demo.transitions[0].type, 'reject');
assert.equal(demo.transitions[0].sourceElementId, 'UserTask_Director');
assert.equal(demo.transitions[0].targetElementId, 'UserTask_Manager');
assert.equal(demo.activities.filter((item) => item.elementId === 'UserTask_Manager').length, 2, 'the rejection target must have a second activity visit');
assert.equal(demo.activities.find((item) => item.id === 'act-manager-2')?.status, 'active', 'the rejection target must be visibly waiting for re-approval');

const activeRejection = createRuntimePresentation({ model: createSampleProcess(), runtime: demo });
const activeTransition = activeRejection.getTransition('transition-reject-director-manager');
assert.equal(activeTransition.state, 'active', 'a rejection remains active while its target visit is not complete');
assert.equal(activeTransition.visible, true, 'an active rejection must remain visible on the canvas');
assert.equal(activeRejection.getNode('UserTask_Submit').pathStatus, 'completed', 'upstream completed work must stay highlighted');
assert.equal(activeRejection.getNode('UserTask_Manager').pathStatus, 'active', 'the rejection target must show the new active visit');
assert.equal(activeRejection.getNode('Gateway_Amount').pathStatus, 'idle', 'the invalidated gateway must return to its initial path style');
assert.equal(activeRejection.getNode('Gateway_Amount').superseded, true);
assert.equal(activeRejection.getNode('UserTask_Director').status, 'rejected', 'the rejecting activity keeps its semantic rejection status');
assert.equal(activeRejection.getNode('UserTask_Director').pathStatus, 'idle', 'the rejecting activity base path style must reset');
assert.equal(activeRejection.getEdge('Flow_Manager_Gateway').status, 'idle');
assert.equal(activeRejection.getEdge('Flow_Manager_Gateway').historicallyVisited, true);
assert.equal(activeRejection.getEdge('Flow_Manager_Gateway').superseded, true);
assert.equal(activeRejection.getEdge('Flow_Start_Submit').status, 'completed', 'unaffected upstream edges must stay completed');
assert.equal(activeRejection.getEdge('Flow_Submit_Manager').status, 'completed', 'an edge that already delivered work to an active task is a completed traversal, not an active dashed path');

const resolvedSnapshot = demoRuntime();
resolvedSnapshot.activities = resolvedSnapshot.activities.map((record) => record.id === 'act-manager-2'
  ? { ...record, status: 'completed', outcome: 'approved', endTime: '2026-08-24 10:40' }
  : record);
const resolvedRejection = createRuntimePresentation({ model: createSampleProcess(), runtime: resolvedSnapshot });
assert.equal(resolvedRejection.getTransition('transition-reject-director-manager').state, 'resolved', 'the rejection resolves when its target finishes the new visit');
assert.equal(resolvedRejection.getTransition('transition-reject-director-manager').visible, false, 'resolved rejection history must not remain on the canvas');
assert.equal(resolvedRejection.getNode('UserTask_Manager').pathStatus, 'completed');
assert.equal(resolvedRejection.getNode('Gateway_Amount').superseded, true, 'downstream history remains reset until that activity is visited again');
assert.equal(resolvedRejection.getEdge('Flow_Manager_Gateway').superseded, true, 'resolving the target must not revive an old edge visit');

const explicitlySupersededSnapshot = structuredClone(resolvedSnapshot);
explicitlySupersededSnapshot.activities.push({ id: 'act-gateway-superseded', elementId: 'Gateway_Amount', visitId: 'visit-gateway-superseded', status: 'completed', startTime: '2026-08-24 10:41', endTime: '2026-08-24 10:41' });
explicitlySupersededSnapshot.edgeVisits.push({ id: 'edge-manager-gateway-superseded', edgeId: 'Flow_Manager_Gateway', occurredAt: '2026-08-24 10:41', status: 'superseded' });
assert.equal(createRuntimePresentation({ model: createSampleProcess(), runtime: explicitlySupersededSnapshot }).getEdge('Flow_Manager_Gateway').superseded, true, 'an explicit superseded edge visit must win over target-activity fallback');

resolvedSnapshot.activities.push(
  { id: 'act-gateway-2', elementId: 'Gateway_Amount', visitId: 'visit-gateway-2', status: 'completed', startTime: '2026-08-24 10:41', endTime: '2026-08-24 10:41' },
  { id: 'act-director-2', elementId: 'UserTask_Director', visitId: 'visit-director-2', status: 'active', assignee: '王总', startTime: '2026-08-24 10:42', outcome: 'pending' },
);
resolvedSnapshot.edgeVisits.push(
  { id: 'edge-manager-gateway-2', edgeId: 'Flow_Manager_Gateway', occurredAt: '2026-08-24 10:41' },
  { id: 'edge-gateway-director-2', edgeId: 'Flow_To_Director', occurredAt: '2026-08-24 10:42' },
);
const revisitedPath = createRuntimePresentation({ model: createSampleProcess(), runtime: resolvedSnapshot });
assert.equal(revisitedPath.getNode('Gateway_Amount').superseded, false);
assert.equal(revisitedPath.getNode('Gateway_Amount').pathStatus, 'completed');
assert.equal(revisitedPath.getNode('UserTask_Director').status, 'active', 'a new visit must replace the historical rejection state');
assert.equal(revisitedPath.getNode('UserTask_Director').pathStatus, 'active');
assert.equal(revisitedPath.getEdge('Flow_Manager_Gateway').status, 'completed');
assert.equal(revisitedPath.getEdge('Flow_To_Director').status, 'completed', 'Sequence Flow traversal completes when the target is entered');

const legacyRejectionSnapshot = demoRuntime();
delete legacyRejectionSnapshot.transitions[0].invalidatedActivityIds;
delete legacyRejectionSnapshot.transitions[0].invalidatedEdgeIds;
const inferredPath = createRuntimePresentation({ model: createSampleProcess(), runtime: legacyRejectionSnapshot });
assert.deepEqual(inferredPath.getTransition('transition-reject-director-manager').invalidatedActivityIds, ['Gateway_Amount', 'UserTask_Director']);
assert.deepEqual(inferredPath.getTransition('transition-reject-director-manager').invalidatedEdgeIds, ['Flow_Manager_Gateway', 'Flow_To_Director']);
assert.equal(inferredPath.getTransition('transition-reject-director-manager').issues.length, 0);

const ambiguousModel = createEmptyProcess();
ambiguousModel.id = 'Process_AmbiguousReject';
ambiguousModel.nodes.push(
  createNode('userTask', 20, 100, { id: 'Target', name: '驳回目标' }),
  createNode('serviceTask', 240, 40, { id: 'Branch_A', name: '分支 A' }),
  createNode('serviceTask', 240, 180, { id: 'Branch_B', name: '分支 B' }),
  createNode('userTask', 480, 100, { id: 'Source', name: '驳回来源' }),
);
ambiguousModel.edges.push(
  createEdge('Target', 'Branch_A', { id: 'Flow_Target_A' }), createEdge('Branch_A', 'Source', { id: 'Flow_A_Source' }),
  createEdge('Target', 'Branch_B', { id: 'Flow_Target_B' }), createEdge('Branch_B', 'Source', { id: 'Flow_B_Source' }),
);
const ambiguousPresentation = createRuntimePresentation({
  model: ambiguousModel,
  runtime: {
    status: 'running', visitedEdges: ambiguousModel.edges.map((edge) => edge.id),
    activities: [
      { id: 'a', elementId: 'Branch_A', status: 'completed', endTime: '2026-08-24 10:00' },
      { id: 'b', elementId: 'Branch_B', status: 'completed', endTime: '2026-08-24 10:00' },
      { id: 'source', elementId: 'Source', status: 'completed', outcome: 'rejected', endTime: '2026-08-24 10:10' },
      { id: 'target-new', elementId: 'Target', visitId: 'visit-2', status: 'active', startTime: '2026-08-24 10:11' },
    ],
    transitions: [{ id: 'reject-ambiguous', type: 'reject', sourceElementId: 'Source', targetElementId: 'Target', occurredAt: '2026-08-24 10:10' }],
  },
});
assert.equal(ambiguousPresentation.getTransition('reject-ambiguous').issues.length, 1, 'ambiguous topology must return a presentation warning');
assert.deepEqual(ambiguousPresentation.getTransition('reject-ambiguous').invalidatedEdgeIds, [], 'ambiguous topology must not reset unrelated branches');
assert.equal(ambiguousPresentation.getNode('Branch_A').superseded, false);
assert.equal(ambiguousPresentation.getNode('Branch_B').superseded, false);

function modelWithTasks() {
  const model = createEmptyProcess();
  model.id = 'Process_Runtime';
  model.name = '运行时展示测试';
  model.nodes.push(
    createNode('userTask', 80, 80, { id: 'Task_Review', name: '部门审批', properties: { candidateGroups: '财务审批组' } }),
    createNode('userTask', 360, 80, { id: 'Task_Final', name: '总经理审批' }),
    createNode('serviceTask', 640, 80, { id: 'Task_Service', name: '生成订单' }),
  );
  return model;
}

const legacy = normalizeRuntime({
  processInstanceId: 'PI-legacy',
  status: 'running',
  activities: [{ id: 'a1', elementId: 'Task_Review', status: 'active', assignee: '张三' }],
});
assert.equal(legacy.activities[0].participant.name, '张三', 'legacy assignee must normalize to a participant');
assert.deepEqual(legacy.transitions, [], 'legacy snapshots must work without transitions');

const allPresentation = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-all',
    status: 'running',
    visitedEdges: [],
    activities: [
      { id: 'a1', elementId: 'Task_Review', visitId: 'visit-1', multiInstanceId: 'mi-1', status: 'completed', participant: { id: 'u1', name: '张三' }, approvalMode: 'all', totalInstances: 5 },
      { id: 'a2', elementId: 'Task_Review', visitId: 'visit-1', multiInstanceId: 'mi-1', status: 'completed', participant: { id: 'u2', name: '李四' }, approvalMode: 'all', totalInstances: 5 },
      { id: 'a3', elementId: 'Task_Review', visitId: 'visit-1', multiInstanceId: 'mi-1', status: 'active', participant: { id: 'u3', name: '王五' }, approvalMode: 'all', totalInstances: 5 },
      { id: 'a4', elementId: 'Task_Review', visitId: 'visit-1', multiInstanceId: 'mi-1', status: 'active', participant: { id: 'u4', name: '赵六' }, approvalMode: 'all', totalInstances: 5 },
      { id: 'a5', elementId: 'Task_Review', visitId: 'visit-1', multiInstanceId: 'mi-1', status: 'active', participant: { id: 'u5', name: '钱七' }, approvalMode: 'all', totalInstances: 5 },
    ],
  },
});
const allNode = allPresentation.getNode('Task_Review');
assert.equal(allNode.statusLabel, '会签 2/5');
assert.equal(allNode.summary, '张三、李四 +3');
assert.equal(allNode.participants.length, 5);
assert.equal(allNode.approvalMode, 'all');
assert.equal(allNode.hasDetails, true);

const anyPresentation = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-any', status: 'running', visitedEdges: [],
    activities: [
      { id: 'a1', elementId: 'Task_Review', visitId: 'visit-1', status: 'completed', assignee: '张三', approvalMode: 'any', totalInstances: 3 },
      { id: 'a2', elementId: 'Task_Review', visitId: 'visit-1', status: 'active', assignee: '李四', approvalMode: 'any', totalInstances: 3 },
    ],
  },
});
assert.equal(anyPresentation.getNode('Task_Review').statusLabel, '或签 1/3');

const unknownMulti = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-multi', status: 'running', visitedEdges: [],
    activities: [
      { id: 'a1', elementId: 'Task_Review', visitId: 'visit-1', status: 'completed', assignee: '张三' },
      { id: 'a2', elementId: 'Task_Review', visitId: 'visit-1', status: 'active', assignee: '李四' },
    ],
  },
});
assert.equal(unknownMulti.getNode('Task_Review').statusLabel, '多人审批 1/2', 'multiple people must not be guessed as countersign');

const rejectionPresentation = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-reject', status: 'running', visitedEdges: [],
    activities: [
      { id: 'old-failure', elementId: 'Task_Review', visitId: 'visit-1', status: 'failed', assignee: '张三', startTime: '2026-08-01 09:00' },
      { id: 'rework', elementId: 'Task_Review', visitId: 'visit-2', status: 'active', assignee: '李四', startTime: '2026-08-01 10:00' },
      { id: 'rejector', elementId: 'Task_Final', visitId: 'visit-final', status: 'completed', assignee: '王总', outcome: 'rejected', endTime: '2026-08-01 09:50' },
    ],
    transitions: [{
      id: 'reject-1', type: 'reject', sourceActivityId: 'rejector', sourceElementId: 'Task_Final', targetElementId: 'Task_Review', operator: '王总', occurredAt: '2026-08-01 09:50', comment: '资料不完整',
    }],
  },
});
assert.equal(rejectionPresentation.getNode('Task_Review').status, 'active', 'an old failed visit must not override the active revisit');
assert.equal(rejectionPresentation.getNode('Task_Review').statusLabel, '重新审批');
assert.equal(rejectionPresentation.getNode('Task_Review').round, 2);
assert.equal(rejectionPresentation.getNode('Task_Final').statusLabel, '已驳回');
assert.equal(rejectionPresentation.getTransitions()[0].label, '驳回至：部门审批');
assert.equal(rejectionPresentation.getTransitions()[0].latest, true);

const completedReentry = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-reapproved', status: 'completed', visitedEdges: [],
    activities: [
      { id: 'first', elementId: 'Task_Final', visitId: 'visit-1', status: 'completed', assignee: '王总', outcome: 'rejected', endTime: '2026-08-01 09:50' },
      { id: 'second', elementId: 'Task_Final', visitId: 'visit-2', status: 'completed', assignee: '王总', outcome: 'approved', endTime: '2026-08-01 11:00' },
    ],
    transitions: [{ id: 'reject-old', type: 'reject', sourceElementId: 'Task_Final', targetElementId: 'Task_Review', occurredAt: '2026-08-01 09:50' }],
  },
});
assert.equal(completedReentry.getNode('Task_Final').status, 'completed', 'an old rejection must not override a later completed visit');

const runningEmpty = createRuntimePresentation({ model: modelWithTasks(), runtime: { processInstanceId: 'PI-empty', status: 'running', activities: [], visitedEdges: [] } });
assert.equal(runningEmpty.getNode('Task_Review').summary, '尚未流转');
assert.equal(runningEmpty.getNode('Task_Service').summary, '等待执行');

const completedEmpty = createRuntimePresentation({ model: modelWithTasks(), runtime: { processInstanceId: 'PI-done', status: 'completed', activities: [], visitedEdges: [] } });
assert.equal(completedEmpty.getNode('Task_Review').summary, '流程未经过');

const skipped = createRuntimePresentation({
  model: modelWithTasks(),
  runtime: {
    processInstanceId: 'PI-skip', status: 'running', activities: [], visitedEdges: [],
    transitions: [{ id: 'skip-1', type: 'skip', sourceElementId: 'Task_Review', targetElementId: 'Task_Final' }],
  },
});
assert.equal(skipped.getNode('Task_Final').status, 'skipped');
assert.equal(skipped.getNode('Task_Final').summary, '分支未经过');

console.log('runtime presentation tests passed');
