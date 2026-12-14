import assert from 'node:assert/strict';
import { createEdge, createEmptyProcess, createNode, createSampleProcess } from '../packages/core/src/index.js';
import { createRuntimePresentation, demoRuntime, normalizeRuntime } from '../packages/runtime/src/index.js';
import { createRuntimeTraceProjection } from '../packages/viewer/src/index.js';

const model = createSampleProcess();
const runtime = demoRuntime();
const presentation = createRuntimePresentation({ model, runtime });
const trace = createRuntimeTraceProjection({ model, runtime, presentation });

assert.equal(model.nodes.find((node) => node.id === 'StartEvent_1')?.name, '开始');
assert.equal(model.nodes.find((node) => node.id === 'EndEvent_1')?.name, '结束');
assert.ok(runtime.activities.some((record) => record.elementId === 'StartEvent_1'), 'the runtime snapshot must retain the structural start-event visit for ordering and audit');

const graphNodeIds = new Set(trace.graphModel.nodes.map((node) => node.id));
assert.equal(graphNodeIds.has('StartEvent_1'), false, 'effective approval paths must hide the plain BPMN start event by default');
assert.equal(graphNodeIds.has('EndEvent_1'), false, 'effective approval paths must hide the plain BPMN end event by default');
assert.ok(graphNodeIds.has('UserTask_Submit'));
assert.ok(graphNodeIds.has('UserTask_Manager'));
assert.ok(graphNodeIds.has('UserTask_Director'));
assert.equal(graphNodeIds.has('Gateway_Amount'), false, 'approval graph must collapse decision gateways');
assert.equal(graphNodeIds.has('UserTask_Finance'), false, 'approval graph must omit non-taken branches');
assert.equal(graphNodeIds.has('ServiceTask_Archive'), false, 'unvisited automated tasks must stay hidden');

const selectedBranch = trace.graphModel.edges.find((edge) => edge.source === 'UserTask_Manager' && edge.target === 'UserTask_Director');
assert.ok(selectedBranch, 'the taken gateway branch must reconnect its surrounding approval tasks');
assert.equal(selectedBranch.name, '金额 ≥ 50,000');
assert.equal(selectedBranch.condition, '', 'runtime trace labels must not expose raw expressions');
assert.deepEqual(selectedBranch.sourceEdgeIds, ['Flow_Manager_Gateway', 'Flow_To_Director']);

const managerVisits = trace.items.filter((item) => item.kind === 'activity' && item.elementId === 'UserTask_Manager');
assert.equal(trace.items.some((item) => item.elementId === 'StartEvent_1'), false, 'mobile timelines must not turn a plain BPMN start event into a launch activity');
assert.equal(trace.items.find((item) => item.kind !== 'transition')?.elementId, 'UserTask_Submit', 'the first timeline item must be the first real Activity Visit');
assert.equal(managerVisits.length, 2, 're-entry must create a second timeline activity item');
assert.ok(trace.items.some((item) => item.kind === 'transition' && item.transitionId === 'transition-reject-director-manager'));
assert.equal(trace.items.find((item) => item.elementId === 'UserTask_Director').status, 'failed', 'a rejected visit must use the rejection visual state');
assert.equal(trace.items.some((item) => item.elementId === 'Gateway_Amount'), false, 'gateway activity records must not become timeline cards');

const predictable = createEmptyProcess('flowable');
const start = createNode('startEvent', 80, 120, { id: 'Start', name: '发起' });
const review = createNode('userTask', 260, 120, { id: 'Review', name: '主管审批' });
const automate = createNode('serviceTask', 500, 120, { id: 'Automate', name: '生成业务数据' });
const notify = createNode('userTask', 740, 120, { id: 'Notify', name: '结果确认' });
const end = createNode('endEvent', 980, 120, { id: 'End', name: '完成' });
predictable.nodes.push(start, review, automate, notify, end);
predictable.edges.push(
  createEdge(start.id, review.id, { id: 'F1' }),
  createEdge(review.id, automate.id, { id: 'F2' }),
  createEdge(automate.id, notify.id, { id: 'F3' }),
  createEdge(notify.id, end.id, { id: 'F4' }),
);
const predictableRuntime = normalizeRuntime({
  processInstanceId: 'predictable', status: 'running', visitedEdges: ['F1'],
  activities: [
    { id: 'start-1', elementId: 'Start', visitId: 'start-v1', status: 'completed', startTime: '2026-08-28 09:00' },
    { id: 'review-1', elementId: 'Review', visitId: 'review-v1', status: 'active', startTime: '2026-08-28 09:01', assignee: '李经理' },
  ],
});
const predictableTrace = createRuntimeTraceProjection({ model: predictable, runtime: predictableRuntime });
assert.ok(predictableTrace.graphModel.nodes.some((node) => node.id === 'Notify'), 'a uniquely predictable future approval must be appended');
assert.equal(predictableTrace.graphModel.nodes.some((node) => node.id === 'End'), false, 'plain predicted end milestones must stay hidden by default');
assert.equal(predictableTrace.graphModel.nodes.some((node) => node.id === 'Automate'), false, 'an unvisited automated task must be traversed but not displayed');
assert.ok(predictableTrace.items.some((item) => item.elementId === 'Notify' && item.predicted));

const traceWithPlainMilestones = createRuntimeTraceProjection({
  model: predictable,
  runtime: predictableRuntime,
  options: { showStartMilestone: true, showEndMilestone: true },
});
assert.ok(traceWithPlainMilestones.graphModel.nodes.some((node) => node.id === 'Start'), 'callers must be able to restore the plain start milestone');
assert.ok(traceWithPlainMilestones.graphModel.nodes.some((node) => node.id === 'End'), 'callers must be able to restore the plain end milestone');
assert.ok(traceWithPlainMilestones.items.some((item) => item.elementId === 'Start' && item.kind === 'milestone'));

const specialEvents = createEmptyProcess('flowable');
const messageStart = createNode('messageStartEvent', 80, 120, { id: 'MessageStart', name: '消息触发' });
const specialReview = createNode('userTask', 300, 120, { id: 'SpecialReview', name: '处理消息' });
const signalEnd = createNode('signalEndEvent', 560, 120, { id: 'SignalEnd', name: '发送完成信号' });
specialEvents.nodes.push(messageStart, specialReview, signalEnd);
specialEvents.edges.push(createEdge(messageStart.id, specialReview.id, { id: 'SpecialF1' }), createEdge(specialReview.id, signalEnd.id, { id: 'SpecialF2' }));
const specialTrace = createRuntimeTraceProjection({
  model: specialEvents,
  runtime: {
    processInstanceId: 'special-events', status: 'completed', visitedEdges: ['SpecialF1', 'SpecialF2'],
    activities: [
      { id: 'message-start-1', elementId: 'MessageStart', visitId: 'message-start-v1', status: 'completed', startTime: '2026-08-28 09:00' },
      { id: 'special-review-1', elementId: 'SpecialReview', visitId: 'special-review-v1', status: 'completed', startTime: '2026-08-28 09:01', assignee: '李经理' },
      { id: 'signal-end-1', elementId: 'SignalEnd', visitId: 'signal-end-v1', status: 'completed', startTime: '2026-08-28 09:02' },
    ],
  },
});
assert.ok(specialTrace.graphModel.nodes.some((node) => node.id === 'MessageStart'), 'special start events must remain visible by default');
assert.ok(specialTrace.graphModel.nodes.some((node) => node.id === 'SignalEnd'), 'special end events must remain visible by default');
assert.ok(specialTrace.items.some((item) => item.elementId === 'MessageStart' && item.kind === 'milestone'));

const ambiguous = structuredClone(predictable);
ambiguous.nodes.splice(2, 1, createNode('exclusiveGateway', 500, 120, { id: 'Decision', name: '条件判断' }));
ambiguous.nodes.push(createNode('userTask', 740, 260, { id: 'Alternative', name: '备选审批' }));
ambiguous.edges = [
  createEdge('Start', 'Review', { id: 'A1' }),
  createEdge('Review', 'Decision', { id: 'A2' }),
  createEdge('Decision', 'Notify', { id: 'A3', name: '条件 A' }),
  createEdge('Decision', 'Alternative', { id: 'A4', name: '条件 B' }),
];
const ambiguousTrace = createRuntimeTraceProjection({ model: ambiguous, runtime: { ...predictableRuntime, visitedEdges: ['A1'] } });
assert.equal(ambiguousTrace.items.some((item) => item.predicted), false, 'prediction must stop at an unresolved conditional gateway');

const scoped = createEmptyProcess('flowable');
const scopedStart = createNode('startEvent', 80, 120, { id: 'ScopedStart', name: '发起' });
const scopedSubProcess = createNode('subProcess', 300, 120, { id: 'ScopedSubProcess', name: '合同审批子流程' });
const scopedEnd = createNode('endEvent', 600, 120, { id: 'ScopedEnd', name: '完成' });
const internalTask = createNode('userTask', 100, 100, { id: 'InternalReview', name: '内部审批', scopeId: scopedSubProcess.id });
scoped.nodes.push(scopedStart, scopedSubProcess, scopedEnd, internalTask);
scoped.edges.push(createEdge(scopedStart.id, scopedSubProcess.id, { id: 'ScopedFlow1' }), createEdge(scopedSubProcess.id, scopedEnd.id, { id: 'ScopedFlow2' }));
const scopedTrace = createRuntimeTraceProjection({
  model: scoped,
  options: { showStartMilestone: true },
  runtime: {
    processInstanceId: 'scoped', status: 'running', visitedEdges: ['ScopedFlow1'],
    activities: [
      { id: 'scoped-start', elementId: 'ScopedStart', visitId: 'scoped-start-v1', status: 'completed', startTime: '2026-08-28 09:00' },
      { id: 'internal-review', elementId: 'InternalReview', visitId: 'internal-review-v1', status: 'active', startTime: '2026-08-28 09:02', assignee: '赵经理' },
    ],
  },
});
assert.ok(scopedTrace.graphModel.nodes.some((node) => node.id === 'ScopedSubProcess'), 'root trace must retain a subprocess that owns runtime visits');
assert.equal(scopedTrace.items.filter((item) => item.elementId === 'ScopedSubProcess').length, 1, 'subprocess-internal visits must aggregate into one root timeline item');
assert.deepEqual(scopedTrace.mappings.nodes.ScopedSubProcess, ['ScopedSubProcess', 'InternalReview']);
assert.deepEqual(scopedTrace.mappings.items['TraceItem_ScopedSubProcess_subprocess:ScopedSubProcess'].activityIds, ['internal-review']);
assert.deepEqual(scopedTrace.mappings.items['TraceItem_ScopedSubProcess_subprocess:ScopedSubProcess'].visitIds, ['internal-review-v1']);
assert.deepEqual(scopedTrace.mappings.edges[scopedTrace.graphModel.edges[0].id], scopedTrace.graphModel.edges[0].sourceEdgeIds);

console.log('runtime trace projection tests passed');
