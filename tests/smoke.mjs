import assert from 'node:assert/strict';
import {
  createSampleProcess,
  createNode,
  createEdge,
  cloneModel,
  autoLayout,
  beautify,
  edgeWaypoints,
  roundedPath,
  snapNodePosition,
  NODE_DEFINITIONS,
} from '../packages/core/src/index.js';
import { exportBpmn } from '../packages/bpmn-model/src/index.js';
import { projectModel } from '../packages/viewer/src/index.js';
import { edgeLabelMetrics, computeSceneBounds } from '../packages/renderer-svg/src/index.js';
import { canSequenceConnect, normalizeCanvasCoordinate } from '../packages/designer/src/index.js';
import { createDefaultPropertiesRegistry, propertyEntry, propertyGroup } from '../packages/properties/src/index.js';

assert.ok(Object.keys(NODE_DEFINITIONS).length - 1 >= 55, 'expected broad BPMN modeling surface');

for (const engine of ['flowable', 'activiti']) {
  const model = createSampleProcess(engine);
  const xml = exportBpmn(model, engine);
  assert.match(xml, /<bpmn:definitions/);
  assert.match(xml, /<bpmndi:BPMNDiagram/);
  assert.ok(xml.includes(`xmlns:${engine}=`));
  assert.ok(xml.includes(`${engine}:assignee=`));
  assert.ok(xml.includes(`${engine}:class=`));
  assert.match(xml, /<bpmn:conditionExpression/);
  assert.match(xml, /name="金额 ≥ 50,000"/);
  assert.match(xml, /<di:waypoint/);
}

const model = createSampleProcess();
const before = cloneModel(model);
autoLayout(model);
assert.equal(model.nodes.length, before.nodes.length);
assert.equal(model.edges.length, before.edges.length);

beautify(model, { direction: 'horizontal', cornerRadius: 16 });
assert.equal(model.settings.direction, 'horizontal');
assert.equal(model.settings.edgeStyle, 'rounded');
const branch = model.edges.find((edge) => edge.id === 'Flow_To_Director');
const points = edgeWaypoints(model, branch);
assert.ok(points.length >= 4);
assert.match(roundedPath(points, 16), / Q /, 'rounded route should contain quadratic corner commands');

const approval = projectModel(model, 'approval');
assert.ok(approval.nodes.every((n) => ['start', 'end'].includes(NODE_DEFINITIONS[n.type]?.eventStage) || ['userTask', 'callActivity'].includes(n.type)));
assert.ok(approval.nodes.length < model.nodes.length);

const custom = createNode('userTask', 10, 10, { id: 'UserTask_Custom' });
model.nodes.push(custom);
model.edges.push(createEdge(model.nodes[0].id, custom.id));
assert.equal(model.nodes.at(-1).id, 'UserTask_Custom');

// Event definitions / boundary event / loop characteristics.
const timerBoundary = createNode('timerBoundaryEvent', 400, 500, {
  id: 'Boundary_Timer_1',
  name: '审批超时',
  properties: { attachedToRef: 'UserTask_Custom', cancelActivity: false, timerType: 'duration', timerValue: 'PT24H' },
});
const multi = createNode('serviceTask', 700, 500, {
  id: 'ServiceTask_Multi',
  name: '批量通知',
  properties: { implementationType: 'class', implementation: 'com.demo.Notify', loopType: 'parallel' },
});
model.nodes.push(timerBoundary, multi);
model.edges.push(createEdge(timerBoundary.id, multi.id, { name: '超时处理' }));
const advancedXml = exportBpmn(model, 'flowable');
assert.match(advancedXml, /<bpmn:boundaryEvent[^>]*attachedToRef="UserTask_Custom"[^>]*cancelActivity="false"/);
assert.match(advancedXml, /<bpmn:timerEventDefinition>/);
assert.match(advancedXml, /<bpmn:timeDuration[^>]*>.*PT24H/s);
assert.match(advancedXml, /<bpmn:multiInstanceLoopCharacteristics isSequential="false"/);
assert.match(advancedXml, /name="超时处理"/);



// Interaction regression: gateway branches share exact split/merge trunks.
{
  const routed = createSampleProcess();
  const upperOut = edgeWaypoints(routed, routed.edges.find((edge) => edge.id === 'Flow_To_Director'));
  const lowerOut = edgeWaypoints(routed, routed.edges.find((edge) => edge.id === 'Flow_To_Finance'));
  assert.deepEqual(upperOut.slice(0, 2), lowerOut.slice(0, 2), 'gateway split should share the same initial trunk');

  const upperIn = edgeWaypoints(routed, routed.edges.find((edge) => edge.id === 'Flow_Director_Merge'));
  const lowerIn = edgeWaypoints(routed, routed.edges.find((edge) => edge.id === 'Flow_Finance_Merge'));
  assert.deepEqual(upperIn.slice(-2), lowerIn.slice(-2), 'gateway merge should share the same final trunk');
}

// Interaction regression: dragging aligns centers without coarse grid quantization.
{
  const alignModel = createSampleProcess();
  const manager = alignModel.nodes.find((node) => node.id === 'UserTask_Manager');
  const gateway = alignModel.nodes.find((node) => node.id === 'Gateway_Amount');
  const desiredY = manager.y + manager.height / 2 - gateway.height / 2;
  const snap = snapNodePosition(alignModel, gateway, gateway.x, desiredY + 5, { threshold: 7 });
  assert.equal(snap.y, desiredY, 'gateway should magnetically align its center with the task');
  assert.ok(snap.guides.some((guide) => guide.orientation === 'horizontal' && guide.kind === 'center'));

  alignModel.settings.alignmentGuides = false;
  const unsnapped = snapNodePosition(alignModel, gateway, gateway.x, desiredY + 5, { threshold: 7 });
  assert.equal(unsnapped.y, desiredY + 5, 'disabling alignment guides must also disable magnetic alignment');
  assert.deepEqual(unsnapped.guides, [], 'disabled alignment guides must not produce guide geometry');
}

// Beautify keeps center-line alignment by default even for different node sizes.
{
  const aligned = createSampleProcess();
  beautify(aligned, { direction: 'horizontal' });
  const manager = aligned.nodes.find((node) => node.id === 'UserTask_Manager');
  const gateway = aligned.nodes.find((node) => node.id === 'Gateway_Amount');
  assert.equal(manager.y + manager.height / 2, gateway.y + gateway.height / 2);
  assert.equal(aligned.settings.snapToGrid, false);
}

// Visual regression primitives: branch labels use fixed inner padding and wrap at a maximum width.
{
  const upper = edgeLabelMetrics('金额 ≥ 50,000');
  const lower = edgeLabelMetrics('金额 < 50,000');
  const short = edgeLabelMetrics('通过');
  const long = edgeLabelMetrics('这是一个非常长的分支名称用于测试自动换行展示和统一内间距');
  assert.equal(upper.paddingX, 10);
  assert.equal(upper.paddingY, 5);
  assert.equal(upper.height, 26);
  assert.equal(lower.height, 26);
  assert.equal(short.height, 26);
  assert.equal(short.width, 44, 'short labels should be content width plus the same horizontal padding');
  assert.ok(upper.width < 110, `branch label should be compact, got ${upper.width}px`);
  assert.ok(Math.abs(upper.width - lower.width) <= 2, 'similar branch labels should have visually consistent widths');
  assert.ok(long.width <= long.maxWidth, 'long branch labels must respect the maximum width');
  assert.ok(long.lines.length >= 2, 'long branch labels should wrap instead of growing indefinitely');
  assert.equal(long.height, long.lines.length * long.lineHeight + long.paddingY * 2);
}

// Beautify density presets control column and branch spacing without changing node sizes.
{
  const gaps = {};
  for (const density of ['compact', 'balanced', 'spacious']) {
    const densityModel = createSampleProcess();
    beautify(densityModel, { direction: 'horizontal', density });
    const manager = densityModel.nodes.find((node) => node.id === 'UserTask_Manager');
    const gateway = densityModel.nodes.find((node) => node.id === 'Gateway_Amount');
    gaps[density] = gateway.x - (manager.x + manager.width);
    assert.equal(densityModel.settings.layoutDensity, density);
  }
  assert.ok(gaps.compact < gaps.balanced && gaps.balanced < gaps.spacious, 'density should monotonically control rank gap');
}

// Router regression: close nodes must never create a backtracking U-loop after manual movement.
{
  const routed = createSampleProcess();
  const edge = routed.edges.find((candidate) => candidate.id === 'Flow_Start_Submit');
  const points = edgeWaypoints(routed, edge);
  assert.deepEqual(points, [{ x: 152, y: 346 }, { x: 210, y: 346 }], 'close aligned nodes should use a direct connector');

  const submit = routed.nodes.find((node) => node.id === 'UserTask_Submit');
  submit.x = 176; // only 24px free space from the start event
  submit.y = 390; // slight manual vertical adjustment
  edge.waypoints = null;
  const movedPoints = edgeWaypoints(routed, edge);
  for (let i = 1; i < movedPoints.length; i += 1) {
    assert.ok(movedPoints[i].x + 0.001 >= movedPoints[i - 1].x, `forward route must stay monotonic after manual node movement: ${JSON.stringify(movedPoints)}`);
  }
  assert.ok(Math.max(...movedPoints.map((point) => point.y)) - Math.min(...movedPoints.map((point) => point.y)) < 180, 'close-node route should not create an oversized detour');
}

// Default balanced layout is intentionally compact enough for approval flows.
{
  const compactDefault = createSampleProcess();
  beautify(compactDefault, { direction: 'horizontal', density: 'balanced' });
  const submit = compactDefault.nodes.find((node) => node.id === 'UserTask_Submit');
  const manager = compactDefault.nodes.find((node) => node.id === 'UserTask_Manager');
  const visualGap = manager.x - (submit.x + submit.width);
  assert.equal(visualGap, 92, 'balanced density should keep the default node gap compact');
}


// Connect-existing mode is independent of target geometry and enforces basic BPMN rules.
{
  const connectionModel = createSampleProcess();
  const source = connectionModel.nodes.find((node) => node.id === 'ServiceTask_Archive');
  const leftTarget = connectionModel.nodes.find((node) => node.id === 'UserTask_Manager');
  const start = connectionModel.nodes.find((node) => NODE_DEFINITIONS[node.type]?.eventStage === 'start');
  assert.ok(source.x > leftTarget.x, 'fixture must place the target on the opposite/left side of the source');
  assert.equal(canSequenceConnect(connectionModel, source.id, leftTarget.id), true, 'existing-node connection must allow targets on the opposite side');
  assert.equal(canSequenceConnect(connectionModel, source.id, start.id), false, 'start events cannot receive sequence flow');

  const reverse = createEdge(source.id, leftTarget.id, { id: 'Flow_Reverse_Target_Test' });
  connectionModel.edges.push(reverse);
  const reversePoints = edgeWaypoints(connectionModel, reverse);
  assert.ok(reversePoints.length >= 2);
  assert.ok(reversePoints.at(-1).x < reversePoints[0].x, `reverse-side connection should route toward the left target: ${JSON.stringify(reversePoints)}`);
}


// Infinite-canvas regression: logical coordinates are not clamped to x/y >= 0.
{
  assert.equal(normalizeCanvasCoordinate(-123.456), -123.46, 'designer coordinates must preserve negative positions');
  const unbounded = createSampleProcess();
  const start = unbounded.nodes.find((node) => node.id === 'StartEvent_1');
  start.x = -6200;
  start.y = -1800;
  const submit = unbounded.nodes.find((node) => node.id === 'UserTask_Submit');
  submit.x = -5900;
  submit.y = -1808;
  const bounds = computeSceneBounds(unbounded, { left: -7000, top: -2400, right: -5000, bottom: -800 }, 500);
  assert.ok(bounds.left <= -7500, `scene envelope must extend into negative world coordinates: ${JSON.stringify(bounds)}`);
  assert.ok(bounds.right >= 2360, 'scene envelope must still include positive-side process content');
  const leftEdge = unbounded.edges.find((edge) => edge.id === 'Flow_Start_Submit');
  const leftPoints = edgeWaypoints(unbounded, leftEdge);
  assert.ok(leftPoints.every((point) => point.x < -5600), `negative-coordinate connector must remain in the negative plane: ${JSON.stringify(leftPoints)}`);
  const negativeXml = exportBpmn(unbounded, 'flowable');
  assert.match(negativeXml, /<dc:Bounds x="-6200" y="-1800"/, 'BPMN DI export must preserve negative node coordinates');
}

// Properties Panel 2.0: all modeled BPMN nodes have a non-empty inspector surface,
// engine-specific groups are selected by Engine Profile, and custom providers can extend it.
{
  const propertyModel = createSampleProcess('flowable');
  const fakeDesigner = {
    model: propertyModel,
    selection: null,
    propertiesProfile: 'developer',
    getSelectedElement() {
      if (!this.selection) return null;
      return this.selection.kind === 'node'
        ? this.model.nodes.find((node) => node.id === this.selection.id)
        : this.model.edges.find((edge) => edge.id === this.selection.id);
    },
    updateNode(id, patch) {
      const node = this.model.nodes.find((item) => item.id === id);
      if (patch.properties) node.properties = { ...node.properties, ...patch.properties };
      Object.assign(node, Object.fromEntries(Object.entries(patch).filter(([key]) => key !== 'properties')));
    },
    updateEdge(id, patch) {
      const edge = this.model.edges.find((item) => item.id === id);
      if (patch.properties) edge.properties = { ...edge.properties, ...patch.properties };
      Object.assign(edge, Object.fromEntries(Object.entries(patch).filter(([key]) => key !== 'properties')));
    },
    updateEdges(patches) { for (const item of patches) this.updateEdge(item.id, item.patch); },
    updateProcess(patch) {
      if (patch.properties) this.model.properties = { ...this.model.properties, ...patch.properties };
      if (patch.settings) this.model.settings = { ...this.model.settings, ...patch.settings };
      if (patch.resources) this.model.resources = { ...this.model.resources, ...patch.resources };
      Object.assign(this.model, Object.fromEntries(Object.entries(patch).filter(([key]) => !['properties', 'settings', 'resources'].includes(key))));
    },
    changeElementId(kind, oldId, nextId) {
      if (kind === 'process') this.model.id = nextId;
      if (kind === 'node') this.model.nodes.find((node) => node.id === oldId).id = nextId;
      if (kind === 'edge') this.model.edges.find((edge) => edge.id === oldId).id = nextId;
    },
    changeNodeType(id, type) { this.model.nodes.find((node) => node.id === id).type = type; },
    beautify() {}, resetEdgeRoute() {}, removeSelection() {}, select(selection) { this.selection = selection; },
  };
  fakeDesigner.commands = {
    updateNode: (...args) => fakeDesigner.updateNode(...args),
    updateEdge: (...args) => fakeDesigner.updateEdge(...args),
    updateEdges: (...args) => fakeDesigner.updateEdges(...args),
    updateProcess: (...args) => fakeDesigner.updateProcess(...args),
    changeElementId: (...args) => fakeDesigner.changeElementId(...args),
    changeNodeType: (...args) => fakeDesigner.changeNodeType(...args),
    remove: () => fakeDesigner.removeSelection(),
  };
  const registry = createDefaultPropertiesRegistry({ designer: fakeDesigner });

  const processGroups = registry.getGroups({ kind: 'process', id: propertyModel.id }, propertyModel).groups.map((group) => group.id);
  assert.ok(processGroups.includes('basic'));
  assert.ok(processGroups.includes('global-resources'));
  assert.ok(processGroups.includes('namespaces'));
  assert.ok(processGroups.includes('flowable-process-execution'));

  // Every concrete node type must expose base/documentation/extension properties;
  // specialized types get extra groups by composition.
  for (const type of Object.keys(NODE_DEFINITIONS).filter((key) => key !== 'generic')) {
    const node = createNode(type, 0, 0, { id: `Test_${type}` });
    fakeDesigner.model.nodes.push(node);
    const groups = registry.getGroups({ kind: 'node', id: node.id }, node).groups.map((group) => group.id);
    assert.ok(groups.includes('basic'), `${type} should have basic properties`);
    assert.ok(groups.includes('documentation'), `${type} should have documentation properties`);
    assert.ok(groups.includes('extension-attributes'), `${type} should expose extension attributes`);
    assert.ok(groups.includes('extension-elements'), `${type} should preserve raw extension elements`);
  }

  const userTask = propertyModel.nodes.find((node) => node.type === 'userTask');
  let groups = registry.getGroups({ kind: 'node', id: userTask.id }, userTask).groups.map((group) => group.id);
  assert.ok(groups.includes('assignment'));
  assert.ok(groups.includes('task-config'));
  assert.ok(groups.includes('multi-instance'));
  assert.ok(groups.includes('task-listeners'));
  assert.ok(groups.includes('engine-execution'));
  assert.ok(groups.includes('execution-listeners'));

  const gateway = propertyModel.nodes.find((node) => node.type === 'exclusiveGateway');
  groups = registry.getGroups({ kind: 'node', id: gateway.id }, gateway).groups.map((group) => group.id);
  assert.ok(groups.includes('gateway'));
  assert.ok(groups.includes('gateway-branches'));

  const branchEdge = propertyModel.edges.find((edge) => edge.id === 'Flow_To_Director');
  groups = registry.getGroups({ kind: 'edge', id: branchEdge.id }, branchEdge).groups.map((group) => group.id);
  assert.ok(groups.includes('condition'));
  assert.ok(groups.includes('edge-listeners'));
  assert.ok(groups.includes('nova-edge-style'));

  // Consumer provider extension + custom XML namespaced attribute.
  registry.registerProvider(450, {
    id: 'test-company-provider',
    appliesTo: { kind: 'node', nodeType: 'userTask' },
    getGroups() {
      return [propertyGroup({
        id: 'company-approval', label: 'Company', position: { after: 'task-config' },
        entries: [propertyEntry({
          id: 'approval-mode', type: 'select', label: 'Mode',
          getValue: (ctx) => ctx.extensions.get('company:approvalMode', 'single'),
          setValue: (ctx, value) => ctx.extensions.set('company:approvalMode', value),
          options: [['single', 'Single'], ['all', 'All']],
        })],
      })];
    },
  });
  const detail = registry.getGroups({ kind: 'node', id: userTask.id }, userTask);
  const ids = detail.groups.map((group) => group.id);
  assert.ok(ids.indexOf('company-approval') > ids.indexOf('task-config'), 'custom group placement should honor position.after');
  const customEntry = detail.groups.find((group) => group.id === 'company-approval').entries[0];
  registry.setValue(customEntry, 'all', detail.context);
  assert.equal(userTask.properties.extensionAttributes['company:approvalMode'], 'all');

  propertyModel.engine = 'activiti';
  groups = registry.getGroups({ kind: 'node', id: userTask.id }, userTask).groups.map((group) => group.id);
  assert.ok(groups.includes('assignment'), 'Activiti should expose user-task assignment provider');
}

// Properties-backed BPMN/engine serialization: listeners, fields, multi-instance,
// standard loops, message tasks, global resources and namespace extension attributes.
{
  const rich = createSampleProcess('flowable');
  rich.namespaceDeclarations['xmlns:company'] = 'urn:company:bpmn';
  rich.properties.candidateStarterGroups = 'workflow-admin';
  rich.properties.executionListeners = [{ event: 'start', implementationType: 'class', implementation: 'com.demo.ProcessStart' }];
  rich.resources.messages.push({ id: 'Message_OrderCreated', name: 'OrderCreated' });

  const manager = rich.nodes.find((node) => node.id === 'UserTask_Manager');
  manager.properties.owner = '${workflowOwner}';
  manager.properties.taskListeners = [{ event: 'complete', implementationType: 'delegateExpression', implementation: '${auditListener}' }];
  manager.properties.executionListeners = [{ event: 'start', implementationType: 'class', implementation: 'com.demo.NodeStart' }];
  manager.properties.extensionAttributes['company:approvalMode'] = 'all';
  manager.properties.loopType = 'parallel';
  manager.properties.collection = '${approvers}';
  manager.properties.elementVariable = 'approver';
  manager.properties.completionCondition = '${nrOfCompletedInstances >= 2}';

  const service = rich.nodes.find((node) => node.id === 'ServiceTask_Archive');
  service.properties.fields = [{ name: 'timeout', type: 'string', value: '3000' }];
  service.properties.failedJobRetryTimeCycle = 'R3/PT5M';

  const loop = createNode('manualTask', 2000, 400, { id: 'ManualTask_Loop', properties: { loopType: 'standard', loopCondition: '${retry}', testBefore: true, loopMaximum: 3 } });
  const send = createNode('sendTask', 2300, 400, { id: 'SendTask_Message', properties: { messageRef: 'Message_OrderCreated', operationRef: 'Operation_Send' } });
  rich.nodes.push(loop, send);
  rich.edges.push(createEdge(loop.id, send.id, { id: 'Flow_Loop_Send' }));
  const branch = rich.edges.find((edge) => edge.id === 'Flow_To_Director');
  branch.properties.documentation = '高金额分支';
  branch.properties.executionListeners = [{ event: 'take', implementationType: 'class', implementation: 'com.demo.BranchTaken' }];

  const xml = exportBpmn(rich, 'flowable');
  assert.match(xml, /xmlns:company="urn:company:bpmn"/);
  assert.match(xml, /flowable:candidateStarterGroups="workflow-admin"/);
  assert.match(xml, /<bpmn:message id="Message_OrderCreated" name="OrderCreated"/);
  assert.match(xml, /flowable:owner="\$\{workflowOwner\}"/);
  assert.match(xml, /company:approvalMode="all"/);
  assert.match(xml, /<flowable:taskListener event="complete" delegateExpression="\$\{auditListener\}"/);
  assert.match(xml, /<flowable:executionListener event="start" class="com\.demo\.NodeStart"/);
  assert.match(xml, /<flowable:field name="timeout"><flowable:string>3000<\/flowable:string><\/flowable:field>/);
  assert.match(xml, /<flowable:failedJobRetryTimeCycle>R3\/PT5M<\/flowable:failedJobRetryTimeCycle>/);
  assert.match(xml, /<bpmn:multiInstanceLoopCharacteristics[^>]*flowable:collection="\$\{approvers\}"[^>]*flowable:elementVariable="approver"/);
  assert.match(xml, /<bpmn:completionCondition[^>]*>.*nrOfCompletedInstances/s);
  assert.match(xml, /<bpmn:standardLoopCharacteristics[^>]*testBefore="true"[^>]*loopMaximum="3"/);
  assert.match(xml, /<bpmn:loopCondition[^>]*>.*\$\{retry\}/s);
  assert.match(xml, /<bpmn:sendTask[^>]*messageRef="Message_OrderCreated"[^>]*operationRef="Operation_Send"/);
  assert.match(xml, /<bpmn:documentation><!\[CDATA\[高金额分支\]\]><\/bpmn:documentation>/);
  assert.match(xml, /<flowable:executionListener event="take" class="com\.demo\.BranchTaken"/);
}

console.log('✓ smoke tests passed');
