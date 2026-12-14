import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';
import { isStarterTaskPreset } from './starter.js';

function nodeDef(type, spec) {
  return { ...spec, labelKey: `elementTypes.${type}`, label: DEFAULT_I18N.t(`elementTypes.${type}`) };
}

export const NODE_DEFINITIONS = {
  // Events — start
  startEvent: nodeDef('startEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '', kind: 'event', eventStage: 'start', eventDefinition: null, width: 56, height: 56, palette: 'startEvents' }),
  messageStartEvent: nodeDef('messageStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '✉', kind: 'event', eventStage: 'start', eventDefinition: 'message', width: 56, height: 56, palette: 'startEvents' }),
  timerStartEvent: nodeDef('timerStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '◷', kind: 'event', eventStage: 'start', eventDefinition: 'timer', width: 56, height: 56, palette: 'startEvents' }),
  conditionalStartEvent: nodeDef('conditionalStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '≡', kind: 'event', eventStage: 'start', eventDefinition: 'conditional', width: 56, height: 56, palette: 'startEvents' }),
  signalStartEvent: nodeDef('signalStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '△', kind: 'event', eventStage: 'start', eventDefinition: 'signal', width: 56, height: 56, palette: 'startEvents' }),
  errorStartEvent: nodeDef('errorStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '⚡', kind: 'event', eventStage: 'start', eventDefinition: 'error', width: 56, height: 56, palette: 'startEvents' }),
  escalationStartEvent: nodeDef('escalationStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '▲', kind: 'event', eventStage: 'start', eventDefinition: 'escalation', width: 56, height: 56, palette: 'startEvents' }),
  compensationStartEvent: nodeDef('compensationStartEvent', { bpmnType: 'bpmn:StartEvent', localName: 'startEvent', icon: '≪', kind: 'event', eventStage: 'start', eventDefinition: 'compensate', width: 56, height: 56, palette: 'startEvents' }),

  // Events — intermediate catch / throw
  intermediateCatchEvent: nodeDef('intermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: null, width: 56, height: 56, palette: 'intermediateEvents' }),
  messageIntermediateCatchEvent: nodeDef('messageIntermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '✉', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: 'message', width: 56, height: 56, palette: 'intermediateEvents' }),
  timerIntermediateCatchEvent: nodeDef('timerIntermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '◷', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: 'timer', width: 56, height: 56, palette: 'intermediateEvents' }),
  conditionalIntermediateCatchEvent: nodeDef('conditionalIntermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '≡', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: 'conditional', width: 56, height: 56, palette: 'intermediateEvents' }),
  signalIntermediateCatchEvent: nodeDef('signalIntermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '△', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: 'signal', width: 56, height: 56, palette: 'intermediateEvents' }),
  linkIntermediateCatchEvent: nodeDef('linkIntermediateCatchEvent', { bpmnType: 'bpmn:IntermediateCatchEvent', localName: 'intermediateCatchEvent', icon: '↙', kind: 'event', eventStage: 'intermediate', eventRole: 'catch', eventDefinition: 'link', width: 56, height: 56, palette: 'intermediateEvents' }),
  intermediateThrowEvent: nodeDef('intermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: null, width: 56, height: 56, palette: 'intermediateEvents' }),
  messageIntermediateThrowEvent: nodeDef('messageIntermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '✉', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: 'message', width: 56, height: 56, palette: 'intermediateEvents' }),
  escalationIntermediateThrowEvent: nodeDef('escalationIntermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '▲', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: 'escalation', width: 56, height: 56, palette: 'intermediateEvents' }),
  signalIntermediateThrowEvent: nodeDef('signalIntermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '△', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: 'signal', width: 56, height: 56, palette: 'intermediateEvents' }),
  linkIntermediateThrowEvent: nodeDef('linkIntermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '↗', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: 'link', width: 56, height: 56, palette: 'intermediateEvents' }),
  compensationIntermediateThrowEvent: nodeDef('compensationIntermediateThrowEvent', { bpmnType: 'bpmn:IntermediateThrowEvent', localName: 'intermediateThrowEvent', icon: '≪', kind: 'event', eventStage: 'intermediate', eventRole: 'throw', eventDefinition: 'compensate', width: 56, height: 56, palette: 'intermediateEvents' }),

  // Events — boundary
  timerBoundaryEvent: nodeDef('timerBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '◷', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'timer', width: 46, height: 46, palette: 'boundaryEvents' }),
  messageBoundaryEvent: nodeDef('messageBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '✉', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'message', width: 46, height: 46, palette: 'boundaryEvents' }),
  errorBoundaryEvent: nodeDef('errorBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '⚡', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'error', width: 46, height: 46, palette: 'boundaryEvents' }),
  escalationBoundaryEvent: nodeDef('escalationBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '▲', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'escalation', width: 46, height: 46, palette: 'boundaryEvents' }),
  signalBoundaryEvent: nodeDef('signalBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '△', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'signal', width: 46, height: 46, palette: 'boundaryEvents' }),
  conditionalBoundaryEvent: nodeDef('conditionalBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '≡', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'conditional', width: 46, height: 46, palette: 'boundaryEvents' }),
  compensationBoundaryEvent: nodeDef('compensationBoundaryEvent', { bpmnType: 'bpmn:BoundaryEvent', localName: 'boundaryEvent', icon: '≪', kind: 'boundary', eventStage: 'boundary', eventRole: 'catch', eventDefinition: 'compensate', width: 46, height: 46, palette: 'boundaryEvents' }),

  // Events — end
  endEvent: nodeDef('endEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '', kind: 'event', eventStage: 'end', eventDefinition: null, width: 56, height: 56, palette: 'endEvents' }),
  messageEndEvent: nodeDef('messageEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '✉', kind: 'event', eventStage: 'end', eventDefinition: 'message', width: 56, height: 56, palette: 'endEvents' }),
  errorEndEvent: nodeDef('errorEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '⚡', kind: 'event', eventStage: 'end', eventDefinition: 'error', width: 56, height: 56, palette: 'endEvents' }),
  escalationEndEvent: nodeDef('escalationEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '▲', kind: 'event', eventStage: 'end', eventDefinition: 'escalation', width: 56, height: 56, palette: 'endEvents' }),
  cancelEndEvent: nodeDef('cancelEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '×', kind: 'event', eventStage: 'end', eventDefinition: 'cancel', width: 56, height: 56, palette: 'endEvents' }),
  compensationEndEvent: nodeDef('compensationEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '≪', kind: 'event', eventStage: 'end', eventDefinition: 'compensate', width: 56, height: 56, palette: 'endEvents' }),
  signalEndEvent: nodeDef('signalEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '△', kind: 'event', eventStage: 'end', eventDefinition: 'signal', width: 56, height: 56, palette: 'endEvents' }),
  terminateEndEvent: nodeDef('terminateEndEvent', { bpmnType: 'bpmn:EndEvent', localName: 'endEvent', icon: '●', kind: 'event', eventStage: 'end', eventDefinition: 'terminate', width: 56, height: 56, palette: 'endEvents' }),

  // Activities
  task: nodeDef('task', { bpmnType: 'bpmn:Task', localName: 'task', icon: '□', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  userTask: nodeDef('userTask', { bpmnType: 'bpmn:UserTask', localName: 'userTask', icon: '♙', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  manualTask: nodeDef('manualTask', { bpmnType: 'bpmn:ManualTask', localName: 'manualTask', icon: '✋', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  serviceTask: nodeDef('serviceTask', { bpmnType: 'bpmn:ServiceTask', localName: 'serviceTask', icon: '⚙', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  scriptTask: nodeDef('scriptTask', { bpmnType: 'bpmn:ScriptTask', localName: 'scriptTask', icon: '</>', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  businessRuleTask: nodeDef('businessRuleTask', { bpmnType: 'bpmn:BusinessRuleTask', localName: 'businessRuleTask', icon: '▦', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  sendTask: nodeDef('sendTask', { bpmnType: 'bpmn:SendTask', localName: 'sendTask', icon: '✉', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  receiveTask: nodeDef('receiveTask', { bpmnType: 'bpmn:ReceiveTask', localName: 'receiveTask', icon: '✉', kind: 'task', width: 216, height: 72, palette: 'tasks' }),
  callActivity: nodeDef('callActivity', { bpmnType: 'bpmn:CallActivity', localName: 'callActivity', icon: '↗', kind: 'task', activityKind: 'call', width: 216, height: 72, palette: 'activities' }),
  subProcess: nodeDef('subProcess', { bpmnType: 'bpmn:SubProcess', localName: 'subProcess', icon: '＋', kind: 'container', activityKind: 'subProcess', width: 272, height: 126, palette: 'activities' }),
  eventSubProcess: nodeDef('eventSubProcess', { bpmnType: 'bpmn:SubProcess', localName: 'subProcess', icon: '◉', kind: 'container', activityKind: 'eventSubProcess', width: 272, height: 126, palette: 'activities' }),
  transaction: nodeDef('transaction', { bpmnType: 'bpmn:Transaction', localName: 'transaction', icon: '▣', kind: 'container', activityKind: 'transaction', width: 272, height: 126, palette: 'activities' }),
  adHocSubProcess: nodeDef('adHocSubProcess', { bpmnType: 'bpmn:AdHocSubProcess', localName: 'adHocSubProcess', icon: '~', kind: 'container', activityKind: 'adHoc', width: 272, height: 126, palette: 'activities' }),

  // Gateways
  exclusiveGateway: nodeDef('exclusiveGateway', { bpmnType: 'bpmn:ExclusiveGateway', localName: 'exclusiveGateway', icon: '×', kind: 'gateway', width: 72, height: 72, palette: 'gateways' }),
  parallelGateway: nodeDef('parallelGateway', { bpmnType: 'bpmn:ParallelGateway', localName: 'parallelGateway', icon: '+', kind: 'gateway', width: 72, height: 72, palette: 'gateways' }),
  inclusiveGateway: nodeDef('inclusiveGateway', { bpmnType: 'bpmn:InclusiveGateway', localName: 'inclusiveGateway', icon: '○', kind: 'gateway', width: 72, height: 72, palette: 'gateways' }),
  eventBasedGateway: nodeDef('eventBasedGateway', { bpmnType: 'bpmn:EventBasedGateway', localName: 'eventBasedGateway', icon: '◉', kind: 'gateway', width: 72, height: 72, palette: 'gateways' }),
  complexGateway: nodeDef('complexGateway', { bpmnType: 'bpmn:ComplexGateway', localName: 'complexGateway', icon: '✣', kind: 'gateway', width: 72, height: 72, palette: 'gateways' }),

  // Data / artifacts / collaboration
  dataObjectReference: nodeDef('dataObjectReference', { bpmnType: 'bpmn:DataObjectReference', localName: 'dataObjectReference', icon: '▤', kind: 'data', width: 72, height: 88, palette: 'data' }),
  dataStoreReference: nodeDef('dataStoreReference', { bpmnType: 'bpmn:DataStoreReference', localName: 'dataStoreReference', icon: '⌁', kind: 'dataStore', width: 78, height: 78, palette: 'data' }),
  textAnnotation: nodeDef('textAnnotation', { bpmnType: 'bpmn:TextAnnotation', localName: 'textAnnotation', icon: 'T', kind: 'annotation', width: 180, height: 88, palette: 'artifacts' }),
  group: nodeDef('group', { bpmnType: 'bpmn:Group', localName: 'group', icon: '▦', kind: 'group', width: 300, height: 180, palette: 'artifacts' }),
  participant: nodeDef('participant', { bpmnType: 'bpmn:Participant', localName: 'participant', icon: '▥', kind: 'participant', width: 760, height: 240, palette: 'collaboration' }),
  lane: nodeDef('lane', { bpmnType: 'bpmn:Lane', localName: 'lane', icon: '═', kind: 'lane', width: 700, height: 140, palette: 'collaboration' }),

  generic: nodeDef('generic', { bpmnType: 'bpmn:Task', localName: 'task', icon: '◆', kind: 'task', width: 216, height: 72 }),
};

function paletteGroup(id, types) {
  return { id, labelKey: `palette.groups.${id}`, label: DEFAULT_I18N.t(`palette.groups.${id}`), types };
}

export const PALETTE_GROUPS = [
  paletteGroup('favorites', ['startEvent', 'userTask', 'serviceTask', 'exclusiveGateway', 'parallelGateway', 'subProcess', 'endEvent']),
  paletteGroup('startEvents', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'startEvents')),
  paletteGroup('intermediateEvents', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'intermediateEvents')),
  paletteGroup('boundaryEvents', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'boundaryEvents')),
  paletteGroup('endEvents', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'endEvents')),
  paletteGroup('tasks', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'tasks')),
  paletteGroup('activities', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'activities')),
  paletteGroup('gateways', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'gateways')),
  paletteGroup('data', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'data')),
  paletteGroup('artifacts', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'artifacts')),
  paletteGroup('collaboration', Object.keys(NODE_DEFINITIONS).filter((type) => NODE_DEFINITIONS[type]?.palette === 'collaboration')),
];

export const EDGE_DEFINITIONS = {
  sequenceFlow: { bpmnType: 'bpmn:SequenceFlow', labelKey: 'edgeTypes.sequenceFlow', label: DEFAULT_I18N.t('edgeTypes.sequenceFlow') },
  messageFlow: { bpmnType: 'bpmn:MessageFlow', labelKey: 'edgeTypes.messageFlow', label: DEFAULT_I18N.t('edgeTypes.messageFlow') },
  association: { bpmnType: 'bpmn:Association', labelKey: 'edgeTypes.association', label: DEFAULT_I18N.t('edgeTypes.association') },
};

let idSeed = 0;
export function uid(prefix = 'Element') {
  idSeed += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeed.toString(36)}`;
}

function defaultNodeProperties(type, def, overrides = {}, i18n = null) {
  const props = {
    documentation: '',
    loopType: 'none',
    isForCompensation: false,
    async: false,
    exclusive: true,
    asyncLeave: false,
    failedJobRetryTimeCycle: '',
    executionListeners: [],
    loopCondition: '',
    loopMaximum: '',
    testBefore: false,
    extensionAttributes: {},
  };

  if (type === 'userTask') Object.assign(props, { assignee: '', owner: '', candidateUsers: '', candidateGroups: '', formKey: '', dueDate: '', priority: '', category: '', skipExpression: '', taskListeners: [] });
  if (['serviceTask', 'sendTask', 'businessRuleTask'].includes(type)) Object.assign(props, { implementationType: 'class', implementation: '', fields: [], resultVariable: '' });
  if (type === 'sendTask') Object.assign(props, { messageRef: '', operationRef: '' });
  if (type === 'receiveTask') Object.assign(props, { messageRef: '', operationRef: '', instantiate: false });
  if (type === 'scriptTask') Object.assign(props, { scriptFormat: 'javascript', script: '', resultVariable: '' });
  if (type === 'callActivity') Object.assign(props, { calledElement: '', businessKey: '', inheritBusinessKey: false, inheritVariables: false, sameDeployment: false, processInstanceName: '', inParameters: [], outParameters: [] });
  if (def.eventDefinition === 'timer') Object.assign(props, { timerType: 'duration', timerValue: 'PT1H' });
  if (def.eventDefinition === 'conditional') Object.assign(props, { condition: '${approved == true}' });
  if (['message', 'signal', 'error', 'escalation', 'link'].includes(def.eventDefinition)) Object.assign(props, { eventRef: '' });
  if ((def.eventStage === 'start' || (def.eventStage === 'intermediate' && def.eventRole === 'catch')) && ['message', 'signal'].includes(def.eventDefinition)) Object.assign(props, { parallelMultiple: false });
  if (def.kind === 'boundary') Object.assign(props, { attachedToRef: '', cancelActivity: true });
  if (type === 'eventSubProcess') Object.assign(props, { triggeredByEvent: true });
  if (type === 'adHocSubProcess') Object.assign(props, { ordering: 'Parallel', adHocCompletionCondition: '', cancelRemainingInstances: true });
  if (['exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'eventBasedGateway', 'complexGateway'].includes(type)) Object.assign(props, { gatewayDirection: 'Unspecified' });
  if (type === 'eventBasedGateway') Object.assign(props, { instantiate: false, eventGatewayType: 'Exclusive' });
  if (type === 'complexGateway') Object.assign(props, { activationCondition: '' });
  if (def.eventDefinition === 'compensate') Object.assign(props, { activityRef: '', waitForCompletion: true });
  if (type === 'textAnnotation') Object.assign(props, { text: (i18n || DEFAULT_I18N).t('modeling.defaultAnnotationText'), textFormat: 'text/plain' });
  if (type === 'dataObjectReference') Object.assign(props, { dataObjectRef: '', dataState: '' });
  if (type === 'dataStoreReference') Object.assign(props, { dataStoreRef: '', dataState: '' });
  if (type === 'group') Object.assign(props, { categoryValue: '' });
  if (type === 'participant') Object.assign(props, { processRef: '', swimlaneLabelPlacement: 'side' });
  if (type === 'lane') Object.assign(props, { flowNodeRefs: [], swimlaneLabelPlacement: 'side' });

  const merged = { ...props, ...(overrides.properties || {}) };
  merged.extensionAttributes = {
    ...(props.extensionAttributes || {}),
    ...(overrides.properties?.extensionAttributes || {}),
  };
  return merged;
}

export function createNode(type, x = 100, y = 100, overrides = {}, options = null) {
  const def = NODE_DEFINITIONS[type] || NODE_DEFINITIONS.generic;
  const i18n = options ? resolveI18n(options) : null;
  const defaultName = isStarterTaskPreset(type, overrides)
    ? (i18n || DEFAULT_I18N).t('elementTypes.starterTask')
    : (i18n ? i18n.elementTypeLabel(type, def.label) : def.label);
  const base = {
    id: uid(type),
    type,
    bpmnType: def.bpmnType,
    name: overrides.name || defaultName,
    x,
    y,
    width: def.width,
    height: def.height,
    properties: defaultNodeProperties(type, def, overrides, i18n),
    unknownAttributes: [],
    extensionElements: [],
    ...(['subProcess', 'eventSubProcess', 'transaction', 'adHocSubProcess'].includes(type) ? { isExpanded: false } : {}),
  };
  return { ...base, ...overrides, properties: base.properties };
}

export function createEdge(source, target, overrides = {}) {
  return {
    id: uid('Flow'),
    type: 'sequenceFlow',
    source,
    target,
    name: '',
    condition: '',
    isDefault: false,
    waypoints: null,
    routeStyle: 'rounded',
    cornerRadius: 14,
    unknownAttributes: [],
    extensionElements: [],
    properties: { documentation: '', executionListeners: [], extensionAttributes: {}, messageRef: '', associationDirection: 'None' },
    ...overrides,
  };
}

export function createEmptyProcess(engine = 'flowable', options = null) {
  const i18n = resolveI18n(options);
  return {
    id: 'Process_1',
    name: i18n.t('modeling.defaultProcessName'),
    engine,
    isExecutable: true,
    targetNamespace: 'urn:bpmn-nova:process',
    namespaceDeclarations: {},
    properties: {
      documentation: '',
      candidateStarterUsers: '',
      candidateStarterGroups: '',
      executionListeners: [],
      extensionAttributes: {},
    },
    resources: { messages: [], signals: [], errors: [], escalations: [] },
    extensionElements: [],
    nodes: [],
    edges: [],
    settings: {
      direction: 'horizontal',
      layoutDensity: 'balanced',
      edgeStyle: 'rounded',
      cornerRadius: 14,
      showGrid: true,
      // gridSize controls the visual / optional grid. Dragging is pixel-smooth
      // by default and uses magnetic alignment instead of coarse grid steps.
      gridSize: 16,
      snapToGrid: false,
      alignmentGuides: true,
      alignmentThreshold: 7,
      mergeGatewayConnections: true,
    },
  };
}

export function cloneModel(model) {
  return JSON.parse(JSON.stringify(model));
}

export function getNode(model, id) {
  return model.nodes.find((node) => node.id === id) || null;
}

export function getEdge(model, id) {
  return model.edges.find((edge) => edge.id === id) || null;
}

export function clearConnectedWaypoints(model, nodeId) {
  for (const edge of model.edges) {
    if (edge.source === nodeId || edge.target === nodeId) edge.waypoints = null;
  }
}

export function createSampleProcess(engine = 'flowable') {
  const model = createEmptyProcess(engine);
  model.id = 'Process_PurchaseApproval';
  model.name = '采购申请审批流程';

  const start = createNode('startEvent', 96, 318, { id: 'StartEvent_1', name: '开始' });
  const submit = createNode('userTask', 210, 310, {
    id: 'UserTask_Submit',
    name: '提交采购申请',
    properties: { assignee: '${initiator}', candidateUsers: '', candidateGroups: '', formKey: 'purchase-form' },
  });
  const manager = createNode('userTask', 516, 310, {
    id: 'UserTask_Manager',
    name: '部门负责人审批',
    properties: { assignee: '${deptManager}', candidateUsers: '', candidateGroups: 'department-manager', formKey: 'approval-form' },
  });
  const gateway = createNode('exclusiveGateway', 836, 310, { id: 'Gateway_Amount', name: '金额判断' });
  const director = createNode('userTask', 1038, 170, {
    id: 'UserTask_Director',
    name: '总经理审批',
    properties: { assignee: '${director}', candidateUsers: '', candidateGroups: 'director', formKey: 'approval-form' },
  });
  const finance = createNode('userTask', 1038, 446, {
    id: 'UserTask_Finance',
    name: '财务复核',
    properties: { assignee: '${finance}', candidateUsers: '', candidateGroups: 'finance', formKey: 'finance-form' },
  });
  const merge = createNode('exclusiveGateway', 1352, 310, { id: 'Gateway_Merge', name: '汇合' });
  const archive = createNode('serviceTask', 1540, 310, {
    id: 'ServiceTask_Archive',
    name: '生成订单并通知',
    properties: { implementationType: 'class', implementation: 'com.example.workflow.CreateOrderDelegate' },
  });
  const end = createNode('endEvent', 1860, 318, { id: 'EndEvent_1', name: '结束' });

  model.nodes.push(start, submit, manager, gateway, director, finance, merge, archive, end);
  model.edges.push(
    createEdge(start.id, submit.id, { id: 'Flow_Start_Submit' }),
    createEdge(submit.id, manager.id, { id: 'Flow_Submit_Manager' }),
    createEdge(manager.id, gateway.id, { id: 'Flow_Manager_Gateway' }),
    createEdge(gateway.id, director.id, { id: 'Flow_To_Director', name: '金额 ≥ 50,000', condition: '${amount >= 50000}' }),
    createEdge(gateway.id, finance.id, { id: 'Flow_To_Finance', name: '金额 < 50,000', condition: '${amount < 50000}', isDefault: true }),
    createEdge(director.id, merge.id, { id: 'Flow_Director_Merge', name: '审批通过' }),
    createEdge(finance.id, merge.id, { id: 'Flow_Finance_Merge', name: '复核完成' }),
    createEdge(merge.id, archive.id, { id: 'Flow_Merge_Archive' }),
    createEdge(archive.id, end.id, { id: 'Flow_Archive_End' }),
  );
  return model;
}
