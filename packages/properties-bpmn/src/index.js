import { NODE_DEFINITIONS, STARTER_TASK_PRESET, createStarterTaskPreset, isStarterTask, resolveGatewayRole, resolveSwimlaneLabelPlacement } from '../../core/src/index.js';
import { resolveI18n } from '../../i18n/src/index.js';
import { propertyEntry, propertyGroup } from '../../properties-core/src/index.js';

const activityKinds = new Set(['task', 'container']);
const eventRefs = {
  message: { resource: 'messages', labelKey: 'properties.bpmn.eventRefMessage' },
  signal: { resource: 'signals', labelKey: 'properties.bpmn.eventRefSignal' },
  error: { resource: 'errors', labelKey: 'properties.bpmn.eventRefError' },
  escalation: { resource: 'escalations', labelKey: 'properties.bpmn.eventRefEscalation' },
};

function starterOptionsFor(context) {
  const starterConfig = context.studio?.getState?.().starterTask;
  return {
    enabled: starterConfig?.enabled !== false,
    detectFromTopology: starterConfig?.detectFromTopology !== false,
  };
}

function isCurrentNodeStarter(context) {
  if (context.kind !== 'node' || !context.element) return false;
  return isStarterTask(context.element, context.model, starterOptionsFor(context));
}

function nodeTypeOptions(context) {
  const i18n = resolveI18n(context);
  const currentKind = context.definition?.kind;
  const compatible = currentKind === 'event' || currentKind === 'boundary'
    ? ['event', 'boundary']
    : currentKind === 'task' || currentKind === 'container'
      ? ['task', 'container']
      : [currentKind];
  const options = Object.entries(NODE_DEFINITIONS)
    .filter(([type, def]) => type !== 'generic'
      && compatible.includes(def.kind)
      && context.studio?.canChangeNodeType?.(context.element?.id, type) !== false)
    .map(([value, def]) => ({ value, label: i18n.elementTypeLabel(value, def.label) }));
  if (compatible.includes('task') && starterOptionsFor(context).enabled) {
    const userTaskIndex = options.findIndex((item) => item.value === 'userTask');
    const canSelectStarter = isCurrentNodeStarter(context)
      || context.studio?.canChangeNodeType?.(context.element?.id, 'userTask', STARTER_TASK_PRESET.preset) !== false;
    if (userTaskIndex >= 0 && canSelectStarter) {
      options.splice(userTaskIndex, 0, { value: 'starterTask', label: i18n.t('elementTypes.starterTask') });
    }
  }
  return options;
}

function idValidator(value, context) {
  const i18n = resolveI18n(context);
  if (!value) return i18n.t('properties.validators.idRequired');
  if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(value)) return i18n.t('properties.validators.idInvalid');
  const model = context.model;
  const processConflict = context.kind !== 'process' && model.id === value;
  const nodeConflict = model.nodes.some((item) => item.id === value && !(context.kind === 'node' && item === context.element));
  const edgeConflict = model.edges.some((item) => item.id === value && !(context.kind === 'edge' && item === context.element));
  if (processConflict || nodeConflict || edgeConflict) return i18n.t('properties.validators.idDuplicate');
  return null;
}

const basicProvider = {
  id: 'bpmn-basic',
  priority: 1000,
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    if (context.kind === 'process') {
      return [propertyGroup({
        id: 'basic', label: t('properties.bpmn.basicGroup'), collapsible: false,
        entries: [
          propertyEntry({ id: 'process-name', label: t('properties.bpmn.processName'), path: 'name', required: true }),
          propertyEntry({ id: 'process-id', label: 'Process ID', path: 'id', required: true, validate: idValidator, note: t('properties.bpmn.processIdNote'), level: 'developer' }),
          propertyEntry({ id: 'namespace', label: 'Target Namespace', path: 'targetNamespace', placeholder: 'urn:company:workflow', level: 'developer' }),
          propertyEntry({ id: 'executable', type: 'switch', label: t('properties.bpmn.executable'), path: 'isExecutable' }),
          propertyEntry({
            id: 'engine', type: 'select', label: t('properties.bpmn.engine'),
            options: [{ value: 'flowable', label: 'Flowable' }, { value: 'activiti', label: 'Activiti' }],
            getValue: (ctx) => ctx.model.engine,
            setValue: (ctx, value) => ctx.studio.setEngine(value),
          }),
        ],
      })];
    }
    if (context.kind === 'edge') {
      return [propertyGroup({
        id: 'basic', label: t(context.element.type === 'sequenceFlow' ? 'properties.bpmn.branchDefGroup' : 'properties.bpmn.edgeInfoGroup'), collapsible: false,
        entries: [
          propertyEntry({ id: 'edge-name', label: t('properties.bpmn.name'), path: 'name', placeholder: t('properties.bpmn.edgeNamePlaceholder') }),
          propertyEntry({ id: 'edge-id', label: 'Flow ID', path: 'id', required: true, validate: idValidator }),
          propertyEntry({ id: 'edge-type', type: 'readonly', label: 'BPMN Type', getValue: (ctx) => ctx.element.type === 'messageFlow' ? 'bpmn:MessageFlow' : ctx.element.type === 'association' ? 'bpmn:Association' : 'bpmn:SequenceFlow' }),
        ],
      })];
    }
    return [propertyGroup({
      id: 'basic', label: t('properties.bpmn.basicGroup'), collapsible: false,
      entries: [
        propertyEntry({ id: 'name', label: t('properties.bpmn.name'), path: 'name', required: true }),
        propertyEntry({ id: 'id', label: 'Element ID', path: 'id', required: true, validate: idValidator, level: 'developer' }),
        propertyEntry({
          id: 'node-type', type: 'select', label: t('properties.bpmn.nodeType'), options: nodeTypeOptions,
          getValue: (ctx) => (isCurrentNodeStarter(ctx) ? 'starterTask' : ctx.element.type),
          setValue: (ctx, value) => (value === 'starterTask'
            ? ctx.designer.changeNodeType(ctx.element.id, 'userTask', createStarterTaskPreset({ i18n: resolveI18n(ctx) }))
            : ctx.designer.changeNodeType(ctx.element.id, value)),
        }),
        propertyEntry({ id: 'bpmn-type', type: 'readonly', label: 'BPMN Type', getValue: (ctx) => ctx.definition?.bpmnType || ctx.element.bpmnType, level: 'developer' }),
      ],
    })];
  },
};

const documentationProvider = {
  id: 'bpmn-documentation',
  priority: 200,
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({
      id: 'documentation', label: t('properties.bpmn.documentationGroup'), collapsed: true, position: { append: true },
      entries: [propertyEntry({
        id: 'documentation', type: 'textarea', label: 'Documentation', path: context.kind === 'process' ? 'properties.documentation' : 'properties.documentation',
        placeholder: t('properties.bpmn.documentationPlaceholder'), rows: 5,
      })],
    })];
  },
};

const processProvider = {
  id: 'bpmn-process',
  priority: 800,
  appliesTo: { kind: 'process' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [
      propertyGroup({
        id: 'process-start-permissions', label: t('properties.bpmn.startPermissionsGroup'), collapsed: true, position: { after: 'basic' },
        entries: [
          propertyEntry({ id: 'starter-users', type: 'tags', label: t('properties.bpmn.starterUsers'), path: 'properties.candidateStarterUsers', placeholder: 'user1,user2' }),
          propertyEntry({ id: 'starter-groups', type: 'tags', label: t('properties.bpmn.starterGroups'), path: 'properties.candidateStarterGroups', placeholder: 'manager,finance' }),
        ],
      }),
      propertyGroup({
        id: 'global-resources', label: t('properties.bpmn.globalResourcesGroup'), collapsed: true, position: { after: 'process-start-permissions' },
        description: t('properties.bpmn.globalResourcesDesc'),
        entries: [
          propertyEntry({ id: 'messages', type: 'table', label: 'Messages', path: 'resources.messages', rowLabel: t('properties.bpmn.messageRowLabel'), defaultRow: () => ({ id: `Message_${Date.now().toString(36)}`, name: t('properties.bpmn.messageDefaultName') }), columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: t('properties.bpmn.name') }] }),
          propertyEntry({ id: 'signals', type: 'table', label: 'Signals', path: 'resources.signals', rowLabel: t('properties.bpmn.signalRowLabel'), defaultRow: () => ({ id: `Signal_${Date.now().toString(36)}`, name: t('properties.bpmn.signalDefaultName') }), columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: t('properties.bpmn.name') }] }),
          propertyEntry({ id: 'errors', type: 'table', label: 'Errors', path: 'resources.errors', rowLabel: t('properties.bpmn.errorRowLabel'), defaultRow: () => ({ id: `Error_${Date.now().toString(36)}`, name: t('properties.bpmn.errorDefaultName'), errorCode: 'BUSINESS_ERROR' }), columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: t('properties.bpmn.name') }, { key: 'errorCode', label: 'Error Code' }] }),
          propertyEntry({ id: 'escalations', type: 'table', label: 'Escalations', path: 'resources.escalations', rowLabel: t('properties.bpmn.escalationRowLabel'), defaultRow: () => ({ id: `Escalation_${Date.now().toString(36)}`, name: t('properties.bpmn.escalationDefaultName'), escalationCode: 'ESCALATE' }), columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: t('properties.bpmn.name') }, { key: 'escalationCode', label: 'Code' }] }),
        ],
      }),
      propertyGroup({
        id: 'namespaces', label: t('properties.bpmn.namespacesGroup'), collapsed: true, position: { after: 'global-resources' },
        description: t('properties.bpmn.namespacesDesc'),
        entries: [propertyEntry({
          id: 'namespace-table', type: 'table', label: 'Namespace Declarations',
          getValue: (ctx) => Object.entries(ctx.model.namespaceDeclarations || {}).map(([name, uri]) => ({ name, uri })),
          setValue: (ctx, rows) => ctx.designer.updateProcess({ namespaceDeclarations: Object.fromEntries((rows || []).filter((row) => row.name && row.uri).map((row) => [row.name.startsWith('xmlns:') ? row.name : `xmlns:${row.name}`, row.uri])) }),
          rowLabel: t('properties.bpmn.namespaceRowLabel'), defaultRow: () => ({ name: 'xmlns:company', uri: 'urn:company:bpmn-extension' }), columns: [{ key: 'name', label: 'Prefix' }, { key: 'uri', label: 'URI' }],
        })],
      }),
      propertyGroup({
        id: 'canvas-display', label: t('properties.bpmn.canvasDisplayGroup'), position: { after: 'basic' },
        entries: [
          propertyEntry({ id: 'show-grid', type: 'switch', label: t('properties.bpmn.showGrid'), path: 'settings.showGrid', defaultValue: true }),
          propertyEntry({ id: 'grid-size', type: 'range', label: t('properties.bpmn.gridSize'), path: 'settings.gridSize', defaultValue: 16, min: 8, max: 40, step: 4, unit: 'px' }),
          propertyEntry({ id: 'snap-to-grid', type: 'switch', label: t('properties.bpmn.snapToGrid'), path: 'settings.snapToGrid', defaultValue: false }),
          propertyEntry({ id: 'alignment-guides', type: 'switch', label: t('properties.bpmn.alignmentGuides'), path: 'settings.alignmentGuides', defaultValue: true, note: t('properties.bpmn.alignmentGuidesNote') }),
        ],
      }),
      propertyGroup({
        id: 'nova-layout', label: t('properties.bpmn.layoutGroup'), position: { after: 'canvas-display' },
        entries: [
          propertyEntry({ id: 'direction', type: 'select', label: t('properties.bpmn.defaultDirection'), path: 'settings.direction', options: [['horizontal', t('properties.bpmn.directionHorizontal')], ['vertical', t('properties.bpmn.directionVertical')]] }),
          propertyEntry({ id: 'density', type: 'select', label: t('properties.bpmn.layoutDensity'), path: 'settings.layoutDensity', options: [['compact', t('shell.density.compact')], ['balanced', t('shell.density.balanced')], ['spacious', t('shell.density.spacious')]], note: t('properties.bpmn.layoutDensityNote') }),
          propertyEntry({ id: 'edge-style', type: 'select', label: t('properties.bpmn.defaultEdgeStyle'), path: 'settings.edgeStyle', options: [['rounded', t('properties.bpmn.edgeStyleRounded')], ['smooth', t('properties.bpmn.edgeStyleSmooth')], ['straight', t('properties.bpmn.edgeStyleStraight')]] }),
          propertyEntry({ id: 'beautify', type: 'action', label: t('properties.bpmn.beautifyEntryLabel'), actionLabel: t('properties.bpmn.beautifyActionLabel'), iconId: 'ui.magic', action: (ctx) => ctx.designer.beautify({ direction: ctx.model.settings?.direction, density: ctx.model.settings?.layoutDensity, edgeStyle: ctx.model.settings?.edgeStyle }) }),
        ],
      }),
    ];
  },
};

const sequenceFlowProvider = {
  id: 'bpmn-sequence-flow',
  priority: 850,
  appliesTo: (ctx) => ctx.kind === 'edge' && (ctx.element.type || 'sequenceFlow') === 'sequenceFlow',
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const source = context.model.nodes.find((node) => node.id === context.element.source);
    const sourceDef = NODE_DEFINITIONS[source?.type] || {};
    return [
      propertyGroup({
        id: 'condition', label: t('properties.bpmn.conditionGroup'), position: { after: 'basic' },
        entries: [
          propertyEntry({ id: 'condition-expression', type: 'expression', label: t('properties.bpmn.conditionExpression'), path: 'condition', placeholder: '${amount >= 50000}', note: source?.type === 'parallelGateway' ? t('properties.bpmn.conditionParallelNote') : t('properties.bpmn.conditionDefaultNote'), visible: (ctx) => source?.type === 'parallelGateway' ? ctx.profile === 'developer' : sourceDef.kind === 'gateway' || !!context.element.condition }),
          propertyEntry({
            id: 'default-flow', type: 'switch', label: t('properties.bpmn.defaultFlow'), getValue: (ctx) => !!ctx.element.isDefault,
            setValue: (ctx, value) => {
              const patches = [];
              if (value) {
                for (const edge of ctx.model.edges.filter((edge) => edge.source === ctx.element.source && edge.id !== ctx.element.id && edge.isDefault)) patches.push({ id: edge.id, patch: { isDefault: false } });
              }
              patches.push({ id: ctx.element.id, patch: { isDefault: !!value } });
              ctx.designer.updateEdges(patches);
            },
            note: source?.type === 'parallelGateway' ? t('properties.bpmn.defaultFlowParallelNote') : '',
            visible: (ctx) => ['exclusiveGateway', 'inclusiveGateway', 'complexGateway'].includes(source?.type) || (source?.type === 'parallelGateway' && ctx.profile === 'developer'),
          }),
        ],
      }),
      propertyGroup({
        id: 'nova-edge-style', label: t('properties.bpmn.edgeStyleGroup'), collapsed: true, position: { after: 'condition' },
        entries: [
          propertyEntry({ id: 'route-style', type: 'select', label: t('properties.bpmn.routeStyle'), path: 'routeStyle', options: [['rounded', t('properties.bpmn.edgeStyleRounded')], ['smooth', t('properties.bpmn.edgeStyleSmooth')], ['straight', t('properties.bpmn.edgeStyleStraight')]] }),
          propertyEntry({ id: 'corner-radius', type: 'range', label: t('properties.bpmn.cornerRadius'), path: 'cornerRadius', min: 0, max: 28, step: 1, unit: 'px' }),
          propertyEntry({ id: 'reset-route', type: 'action', label: t('properties.bpmn.resetRouteLabel'), actionLabel: t('properties.bpmn.resetRouteActionLabel'), iconId: 'ui.routeSmooth', action: (ctx) => ctx.designer.resetEdgeRoute(ctx.element.id) }),
        ],
      }),
    ];
  },
};

const activityProvider = {
  id: 'bpmn-activity',
  priority: 700,
  appliesTo: (ctx) => ctx.kind === 'node' && activityKinds.has(ctx.definition?.kind),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [
      propertyGroup({
        id: 'multi-instance', label: t('properties.bpmn.multiInstanceGroup'), collapsed: true, position: { after: 'basic' },
        entries: [
          propertyEntry({ id: 'loop-type', type: 'select', label: t('properties.bpmn.loopType'), path: 'properties.loopType', options: [['none', t('properties.bpmn.loopNone')], ['standard', t('properties.bpmn.loopStandard')], ['parallel', t('properties.bpmn.loopParallel')], ['sequential', t('properties.bpmn.loopSequential')]] }),
          propertyEntry({ id: 'loop-condition', type: 'expression', label: 'Loop Condition', path: 'properties.loopCondition', placeholder: '${retry == true}', visible: (ctx) => ctx.get('properties.loopType') === 'standard' }),
          propertyEntry({ id: 'loop-test-before', type: 'switch', label: 'Test Before', path: 'properties.testBefore', visible: (ctx) => ctx.get('properties.loopType') === 'standard' }),
          propertyEntry({ id: 'loop-maximum', type: 'number', label: 'Loop Maximum', path: 'properties.loopMaximum', min: 0, visible: (ctx) => ctx.get('properties.loopType') === 'standard' }),
          propertyEntry({ id: 'collection', label: 'Collection', path: 'properties.collection', placeholder: '${approvers}', visible: (ctx) => ['parallel', 'sequential'].includes(ctx.get('properties.loopType')) }),
          propertyEntry({ id: 'element-variable', label: 'Element Variable', path: 'properties.elementVariable', placeholder: 'approver', visible: (ctx) => ['parallel', 'sequential'].includes(ctx.get('properties.loopType')) }),
          propertyEntry({ id: 'element-index-variable', label: 'Element Index Variable', path: 'properties.elementIndexVariable', placeholder: 'index', visible: (ctx) => ['parallel', 'sequential'].includes(ctx.get('properties.loopType')) }),
          propertyEntry({ id: 'loop-cardinality', type: 'expression', label: 'Loop Cardinality', path: 'properties.loopCardinality', placeholder: '${3}', visible: (ctx) => ['parallel', 'sequential'].includes(ctx.get('properties.loopType')) }),
          propertyEntry({ id: 'completion-condition', type: 'expression', label: 'Completion Condition', path: 'properties.completionCondition', placeholder: '${nrOfCompletedInstances >= 2}', visible: (ctx) => ['parallel', 'sequential'].includes(ctx.get('properties.loopType')) }),
          propertyEntry({ id: 'compensation', type: 'switch', label: t('properties.bpmn.isForCompensation'), path: 'properties.isForCompensation' }),
        ],
      }),
    ];
  },
};

const scriptProvider = {
  id: 'bpmn-script-task', priority: 720, appliesTo: { kind: 'node', nodeType: 'scriptTask' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({ id: 'script', label: t('properties.bpmn.scriptGroup'), position: { after: 'basic' }, entries: [
      propertyEntry({ id: 'script-format', label: 'Script Format', path: 'properties.scriptFormat', placeholder: 'javascript / groovy' }),
      propertyEntry({ id: 'script-body', type: 'code', label: 'Script', path: 'properties.script', rows: 9, placeholder: '// script body' }),
      propertyEntry({ id: 'script-result', label: 'Result Variable', path: 'properties.resultVariable', placeholder: 'result' }),
    ] })];
  },
};

const callActivityProvider = {
  id: 'bpmn-call-activity', priority: 720, appliesTo: { kind: 'node', nodeType: 'callActivity' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({ id: 'call-activity', label: t('properties.bpmn.callActivityGroup'), position: { after: 'basic' }, entries: [
      propertyEntry({ id: 'called-element', type: 'process-select', label: 'Called Element', path: 'properties.calledElement', placeholder: 'Process_Sub_1', dataProvider: 'processes', allowCustom: true }),
      propertyEntry({ id: 'called-business-key', type: 'expression', label: 'Business Key', path: 'properties.businessKey', placeholder: '${businessKey}' }),
      propertyEntry({ id: 'inherit-business-key', type: 'switch', label: t('properties.bpmn.inheritBusinessKey'), path: 'properties.inheritBusinessKey' }),
      propertyEntry({ id: 'inherit-variables', type: 'switch', label: t('properties.bpmn.inheritVariables'), path: 'properties.inheritVariables' }),
      propertyEntry({ id: 'input-mapping', type: 'table', label: t('properties.bpmn.inputMapping'), path: 'properties.inParameters', rowLabel: t('properties.bpmn.inputMappingRow'), defaultRow: () => ({ source: '', sourceExpression: '', target: '' }), columns: [{ key: 'source', label: 'Source' }, { key: 'sourceExpression', label: 'Expression' }, { key: 'target', label: 'Target' }] }),
      propertyEntry({ id: 'output-mapping', type: 'table', label: t('properties.bpmn.outputMapping'), path: 'properties.outParameters', rowLabel: t('properties.bpmn.outputMappingRow'), defaultRow: () => ({ source: '', sourceExpression: '', target: '' }), columns: [{ key: 'source', label: 'Source' }, { key: 'sourceExpression', label: 'Expression' }, { key: 'target', label: 'Target' }] }),
    ] })];
  },
};

const messageTaskProvider = {
  id: 'bpmn-message-task', priority: 725,
  appliesTo: (ctx) => ctx.kind === 'node' && ['sendTask', 'receiveTask'].includes(ctx.element.type),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const entries = [
      propertyEntry({
        id: 'message-ref', type: 'resource-select', label: 'Message Ref', path: 'properties.messageRef', resource: 'messages', allowCustom: true,
        options: (ctx) => (ctx.model.resources?.messages || []).map((item) => ({ value: item.id, label: `${item.name || item.id} · ${item.id}` })),
        placeholder: t('properties.bpmn.messageRefPlaceholder'),
      }),
      propertyEntry({ id: 'operation-ref', label: 'Operation Ref', path: 'properties.operationRef', placeholder: 'Operation_1' }),
    ];
    if (context.element.type === 'receiveTask') entries.push(propertyEntry({ id: 'instantiate-receive', type: 'switch', label: 'Instantiate', path: 'properties.instantiate' }));
    return [propertyGroup({ id: 'message-task', label: t(context.element.type === 'sendTask' ? 'properties.bpmn.messageSendGroup' : 'properties.bpmn.messageReceiveGroup'), position: { after: 'basic' }, entries })];
  },
};

const subProcessProvider = {
  id: 'bpmn-sub-process', priority: 710,
  appliesTo: (ctx) => ctx.kind === 'node' && ctx.definition?.kind === 'container',
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const entries = [];
    if (context.element.type === 'eventSubProcess') entries.push(propertyEntry({ id: 'triggered-by-event', type: 'readonly', label: 'Triggered By Event', value: 'true' }));
    if (context.element.type === 'adHocSubProcess') entries.push(
      propertyEntry({ id: 'adhoc-ordering', type: 'select', label: 'Ordering', path: 'properties.ordering', options: [['Parallel', 'Parallel'], ['Sequential', 'Sequential']] }),
      propertyEntry({ id: 'adhoc-completion', type: 'expression', label: 'Completion Condition', path: 'properties.adHocCompletionCondition', placeholder: '${completed}' }),
      propertyEntry({ id: 'adhoc-cancel', type: 'switch', label: 'Cancel Remaining Instances', path: 'properties.cancelRemainingInstances' }),
    );
    if (!entries.length) return [];
    return [propertyGroup({ id: 'sub-process', label: t('properties.bpmn.subProcessGroup'), position: { after: 'basic' }, entries })];
  },
};

const gatewayProvider = {
  id: 'bpmn-gateway', priority: 760, appliesTo: { kind: 'node', elementKind: 'gateway' },
  getGroups(context) {
    const i18n = resolveI18n(context);
    const t = (key, params) => i18n.t(key, params);
    const role = resolveGatewayRole(context.model, context.element, { i18n });
    const isParallel = context.element.type === 'parallelGateway';
    const entries = [];
    if (isParallel && context.profile === 'business') entries.push(propertyEntry({
      id: 'parallel-role', type: 'select', label: t('properties.bpmn.parallelRole'), path: 'properties.gatewayDirection',
      options: (ctx) => [
        ['Unspecified', t('properties.bpmn.parallelRoleAuto')],
        ['Diverging', t('elementTypes.parallelDiverging')],
        ['Converging', t('elementTypes.parallelConverging')],
        ...(ctx.element.properties?.gatewayDirection === 'Mixed' ? [['Mixed', t('properties.bpmn.parallelRoleMixedDev')]] : []),
      ],
      note: role.effective === 'Converging' ? t('properties.bpmn.parallelConvergingNote') : '',
    }));
    if (context.profile === 'developer' || !isParallel) entries.push(propertyEntry({ id: 'gateway-direction', type: 'select', label: 'Gateway Direction', path: 'properties.gatewayDirection', options: [['Unspecified', 'Unspecified'], ['Diverging', t('properties.bpmn.gatewayDirectionDiverging')], ['Converging', t('properties.bpmn.gatewayDirectionConverging')], ['Mixed', 'Mixed']] }));
    if (context.element.type === 'eventBasedGateway') entries.push(
      propertyEntry({ id: 'instantiate', type: 'switch', label: 'Instantiate', path: 'properties.instantiate' }),
      propertyEntry({ id: 'event-gateway-type', type: 'select', label: 'Event Gateway Type', path: 'properties.eventGatewayType', options: [['Exclusive', 'Exclusive'], ['Parallel', 'Parallel']] }),
    );
    if (context.element.type === 'complexGateway') entries.push(propertyEntry({ id: 'activation-condition', type: 'expression', label: 'Activation Condition', path: 'properties.activationCondition' }));
    const groups = [];
    if (entries.length) groups.push(propertyGroup({ id: 'gateway', label: t('properties.bpmn.gatewayGroup'), position: { after: 'basic' }, entries }));
    if (!isParallel) {
      groups.push(propertyGroup({
        id: 'gateway-branches', label: t('properties.bpmn.gatewayBranchesGroup', { count: role.outgoing.length }), collapsed: false, position: { after: 'gateway' },
        description: t('properties.bpmn.gatewayBranchesDesc'),
        entries: [propertyEntry({
          id: 'branches', type: 'branchList', label: '',
          getValue: () => role.outgoing.map((edge) => ({ id: edge.id, name: edge.name || '', condition: edge.condition || '', isDefault: !!edge.isDefault, target: edge.target })),
          setValue: (ctx, rows) => {
            const patches = rows.map((row) => ({ id: row.id, patch: { name: row.name, condition: row.condition, isDefault: !!row.isDefault } }));
            const defaultRow = rows.find((row) => row.isDefault);
            if (defaultRow) {
              for (const edge of role.outgoing) if (edge.id !== defaultRow.id && edge.isDefault) patches.push({ id: edge.id, patch: { isDefault: false } });
            }
            ctx.designer.updateEdges(patches);
          },
          selectRow: (ctx, row) => ctx.designer.select({ kind: 'edge', id: row.id }),
        })],
      }));
      return groups;
    }

    let structureAfter = 'gateway';
    if (role.effective === 'Diverging') {
      groups.push(propertyGroup({
        id: 'gateway-branches', label: t('properties.bpmn.parallelOutgoingGroup', { count: role.outgoing.length }), collapsed: false, position: { after: 'gateway' },
        description: t('properties.bpmn.parallelOutgoingDesc'),
        entries: [
          propertyEntry({
            id: 'branches', type: 'branchList', label: '', fields: ['name'],
            getValue: () => role.outgoing.map((edge) => ({ id: edge.id, name: edge.name || '', condition: edge.condition || '', isDefault: !!edge.isDefault, target: edge.target })),
            setValue: (ctx, rows) => ctx.designer.updateEdges(rows.map((row) => ({ id: row.id, patch: { name: row.name } }))),
            selectRow: (ctx, row) => ctx.designer.select({ kind: 'edge', id: row.id }),
          }),
          propertyEntry({ id: 'connect-parallel-branch', type: 'action', label: t('properties.bpmn.connectExistingNode'), actionLabel: t('properties.bpmn.connectParallelBranch'), iconId: 'ui.connect', action: (ctx) => ctx.designer.startConnect(ctx.element.id) }),
        ],
      }));
      structureAfter = 'gateway-branches';
    } else {
      const isJoin = role.effective === 'Converging';
      groups.push(propertyGroup({
        id: 'parallel-incoming', label: t(isJoin ? 'properties.bpmn.parallelJoinIncomingGroup' : 'properties.bpmn.parallelIncomingGroup', { count: role.incoming.length }), collapsed: false, position: { after: 'gateway' },
        description: t(isJoin ? 'properties.bpmn.parallelConvergingNote' : 'properties.bpmn.parallelIncomingAmbiguousDesc'),
        entries: [propertyEntry({ id: 'incoming-flows', type: 'flow-list', label: '', relation: 'source', emptyText: t('properties.bpmn.parallelIncomingEmpty'), getValue: () => role.incoming })],
      }));
      groups.push(propertyGroup({
        id: 'parallel-outgoing', label: t(isJoin ? 'properties.bpmn.parallelJoinOutgoingGroup' : 'properties.bpmn.parallelOutgoingAmbiguousGroup', { count: role.outgoing.length }), collapsed: false, position: { after: 'parallel-incoming' },
        description: t(isJoin ? 'properties.bpmn.parallelJoinOutgoingDesc' : 'properties.bpmn.parallelOutgoingAmbiguousDesc'),
        entries: [
          propertyEntry({ id: 'outgoing-flows', type: 'flow-list', label: '', relation: 'target', emptyText: t('properties.bpmn.parallelOutgoingEmpty'), getValue: () => role.outgoing }),
          ...(isJoin && role.outgoing.length === 0 ? [propertyEntry({ id: 'connect-parallel-next', type: 'action', label: t('properties.bpmn.connectParallelNext'), actionLabel: t('properties.bpmn.connectParallelNext'), iconId: 'ui.connect', action: (ctx) => ctx.designer.startConnect(ctx.element.id) })] : []),
        ],
      }));
      structureAfter = 'parallel-outgoing';
    }

    groups.push(propertyGroup({
      id: 'parallel-structure', label: t('properties.bpmn.parallelStructureGroup'), collapsed: false, position: { after: structureAfter },
      entries: [
        propertyEntry({ id: 'parallel-structure-summary', type: 'readonly', label: t('properties.bpmn.parallelStructureSummaryLabel'), value: t('properties.bpmn.parallelStructureSummaryValue', { incoming: role.incoming.length, outgoing: role.outgoing.length }) }),
        propertyEntry({ id: 'parallel-structure-status', type: 'readonly', label: t('properties.bpmn.parallelStructureStatusLabel'), variant: role.status, value: t(`canvas.gatewayRoleStatus.${role.status}`) }),
        ...(role.issues.length ? [propertyEntry({ id: 'parallel-structure-issues', type: 'readonly', label: t('properties.bpmn.parallelStructureIssuesLabel'), variant: role.status, value: role.issues.join(t('common.issueSeparator')) })] : []),
      ],
    }));
    return groups;
  },
};

const eventProvider = {
  id: 'bpmn-events', priority: 750,
  appliesTo: (ctx) => ctx.kind === 'node' && ['event', 'boundary'].includes(ctx.definition?.kind),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const def = context.definition;
    const entries = [];
    if (def.eventDefinition === 'timer') entries.push(
      propertyEntry({ id: 'timer-type', type: 'select', label: t('properties.bpmn.timerType'), path: 'properties.timerType', options: [['duration', 'Duration'], ['date', 'Date'], ['cycle', 'Cycle']] }),
      propertyEntry({ id: 'timer-value', type: 'expression', label: t('properties.bpmn.timerValue'), path: 'properties.timerValue', placeholder: 'PT1H / 2026-08-26T09:00 / R3/PT10M' }),
    );
    if (def.eventDefinition === 'conditional') entries.push(propertyEntry({ id: 'event-condition', type: 'expression', label: t('properties.bpmn.conditionExpression'), path: 'properties.condition', placeholder: '${approved == true}' }));
    if (eventRefs[def.eventDefinition]) {
      const meta = eventRefs[def.eventDefinition];
      entries.push(propertyEntry({
        id: 'event-ref', type: 'resource-select', label: t(meta.labelKey), path: 'properties.eventRef', resource: meta.resource, allowCustom: true,
        options: (ctx) => (ctx.model.resources?.[meta.resource] || []).map((item) => ({ value: item.id, label: `${item.name || item.id} · ${item.id}` })),
        placeholder: t('properties.bpmn.eventRefPlaceholder'),
      }));
    }
    if (def.eventDefinition === 'link') entries.push(propertyEntry({ id: 'link-name', label: 'Link Name', path: 'properties.eventRef', placeholder: 'Link_A' }));
    if (def.eventDefinition === 'compensate') entries.push(
      propertyEntry({ id: 'activity-ref', type: 'node-select', label: 'Activity Ref', path: 'properties.activityRef', nodeFilter: (node) => activityKinds.has(NODE_DEFINITIONS[node.type]?.kind) }),
      propertyEntry({ id: 'wait-for-completion', type: 'switch', label: 'Wait For Completion', path: 'properties.waitForCompletion' }),
    );
    if ((def.eventStage === 'start' || (def.eventStage === 'intermediate' && def.eventRole === 'catch')) && ['message', 'signal'].includes(def.eventDefinition)) {
      entries.push(propertyEntry({ id: 'parallel-multiple', type: 'switch', label: 'Parallel Multiple', path: 'properties.parallelMultiple' }));
    }
    if (!entries.length) entries.push(propertyEntry({ id: 'event-info', type: 'readonly', label: t('properties.bpmn.eventDefinition'), getValue: () => def.eventDefinition ? def.eventDefinition : 'None' }));
    const groups = [propertyGroup({ id: 'event-definition', label: t('properties.bpmn.eventDefinition'), position: { after: 'basic' }, entries })];
    if (def.kind === 'boundary') groups.push(propertyGroup({
      id: 'boundary', label: t('properties.bpmn.boundaryGroup'), position: { after: 'event-definition' }, entries: [
        propertyEntry({ id: 'attached-to', type: 'node-select', label: t('properties.bpmn.attachedToRef'), path: 'properties.attachedToRef', nodeFilter: (node) => activityKinds.has(NODE_DEFINITIONS[node.type]?.kind) }),
        propertyEntry({ id: 'cancel-activity', type: 'switch', label: t('properties.bpmn.cancelActivity'), path: 'properties.cancelActivity' }),
      ],
    }));
    return groups;
  },
};

const artifactProvider = {
  id: 'bpmn-artifacts', priority: 730,
  appliesTo: (ctx) => ctx.kind === 'node' && ['data', 'dataStore', 'annotation', 'group', 'participant', 'lane'].includes(ctx.definition?.kind),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const type = context.element.type;
    const entries = [];
    if (type === 'textAnnotation') entries.push(propertyEntry({ id: 'annotation-text', type: 'textarea', label: t('properties.bpmn.annotationText'), path: 'properties.text', rows: 6 }), propertyEntry({ id: 'annotation-format', label: 'Text Format', path: 'properties.textFormat', placeholder: 'text/plain' }));
    if (type === 'dataObjectReference') entries.push(propertyEntry({ id: 'data-object-ref', label: 'Data Object Ref', path: 'properties.dataObjectRef' }), propertyEntry({ id: 'data-state', label: 'Data State', path: 'properties.dataState' }));
    if (type === 'dataStoreReference') entries.push(propertyEntry({ id: 'data-store-ref', label: 'Data Store Ref', path: 'properties.dataStoreRef' }), propertyEntry({ id: 'data-state', label: 'Data State', path: 'properties.dataState' }));
    if (type === 'participant') entries.push(
      propertyEntry({
        id: 'swimlane-label-placement', type: 'select', label: t('properties.bpmn.swimlaneLabelPlacement'), path: 'properties.swimlaneLabelPlacement', defaultValue: 'side',
        options: [['side', t('properties.bpmn.swimlaneSide')], ['top', t('properties.bpmn.swimlaneTop')]],
        note: t('properties.bpmn.swimlanePoolNote'),
      }),
      propertyEntry({ id: 'process-ref', label: 'Process Ref', path: 'properties.processRef' }),
    );
    if (type === 'lane') entries.push(
      context.element.containerId
        ? propertyEntry({
            id: 'swimlane-label-placement-inherited', type: 'readonly', label: t('properties.bpmn.swimlaneLabelPlacement'),
            getValue: (ctx) => resolveI18n(ctx).t(resolveSwimlaneLabelPlacement(ctx.model, ctx.element) === 'top' ? 'properties.bpmn.swimlaneTopInherited' : 'properties.bpmn.swimlaneSideInherited'),
            note: t('properties.bpmn.swimlaneLaneInheritedNote'),
          })
        : propertyEntry({
            id: 'swimlane-label-placement', type: 'select', label: t('properties.bpmn.swimlaneLabelPlacement'), path: 'properties.swimlaneLabelPlacement', defaultValue: 'side',
            options: [['side', t('properties.bpmn.swimlaneSide')], ['top', t('properties.bpmn.swimlaneTop')]],
            note: t('properties.bpmn.swimlaneLaneLocalNote'),
          }),
      propertyEntry({ id: 'lane-members', type: 'node-list', label: t('properties.bpmn.laneMembers'), getValue: (ctx) => ctx.element.properties?.flowNodeRefs || [], note: t('properties.bpmn.laneMembersNote') }),
    );
    if (type === 'group') entries.push(propertyEntry({ id: 'category-value', label: 'Category Value', path: 'properties.categoryValue', placeholder: context.element.name }));
    return entries.length ? [propertyGroup({ id: 'artifact', label: t('properties.bpmn.artifactGroup'), position: { after: 'basic' }, entries })] : [];
  },
};

const nonSequenceEdgeProvider = {
  id: 'bpmn-non-sequence-edge', priority: 845,
  appliesTo: (ctx) => ctx.kind === 'edge' && ['messageFlow', 'association'].includes(ctx.element.type),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const entries = context.element.type === 'messageFlow'
      ? [propertyEntry({
          id: 'message-flow-ref', type: 'resource-select', label: 'Message Ref', path: 'properties.messageRef', resource: 'messages', allowCustom: true,
          options: (ctx) => (ctx.model.resources?.messages || []).map((item) => ({ value: item.id, label: `${item.name || item.id} · ${item.id}` })),
        })]
      : [propertyEntry({ id: 'association-direction', type: 'select', label: 'Association Direction', path: 'properties.associationDirection', options: [['None', 'None'], ['One', 'One'], ['Both', 'Both']] })];
    return [propertyGroup({ id: 'edge-semantics', label: t(context.element.type === 'messageFlow' ? 'edgeTypes.messageFlow' : 'edgeTypes.association'), position: { after: 'basic' }, entries })];
  },
};

const extensionElementsProvider = {
  id: 'bpmn-extension-elements', priority: 110,
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({
      id: 'extension-elements', label: 'Extension Elements', collapsed: true, position: { append: true },
      description: t('properties.bpmn.extensionElementsDesc'),
      entries: [propertyEntry({
        id: 'raw-extension-elements', type: 'table', label: 'Raw XML',
        getValue: (ctx) => (ctx.get('extensionElements', []) || []).map((xml) => ({ xml })),
        setValue: (ctx, rows) => ctx.set('extensionElements', (rows || []).map((row) => row.xml).filter(Boolean)),
        rowLabel: 'Extension Element', defaultRow: () => ({ xml: '<company:property value="" />' }), columns: [{ key: 'xml', label: 'XML' }],
      })],
    })];
  },
};

const extensionAttributesProvider = {
  id: 'bpmn-extension-attributes', priority: 120,
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const rootPath = 'properties.extensionAttributes';
    return [propertyGroup({
      id: 'extension-attributes', label: t('properties.bpmn.extensionAttributesGroup'), collapsed: true, position: { append: true },
      description: t('properties.bpmn.extensionAttributesDesc'),
      entries: [propertyEntry({
        id: 'extension-attribute-table', type: 'table', label: 'Custom Attributes',
        getValue: (ctx) => Object.entries(ctx.get(rootPath, {}) || {}).map(([name, value]) => ({ name, value })),
        setValue: (ctx, rows) => ctx.set(rootPath, Object.fromEntries((rows || []).filter((row) => row.name).map((row) => [row.name, row.value || '']))),
        rowLabel: t('properties.bpmn.extensionAttributeRow'), defaultRow: () => ({ name: 'company:property', value: '' }), columns: [{ key: 'name', label: 'QName' }, { key: 'value', label: 'Value' }],
      })],
    })];
  },
};

const destructiveActionsProvider = {
  id: 'bpmn-actions', priority: 20,
  appliesTo: (ctx) => ctx.kind === 'node' || ctx.kind === 'edge',
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({
      id: 'element-actions', label: t('properties.bpmn.elementActionsGroup'), collapsed: true, position: { append: true },
      entries: [propertyEntry({ id: 'delete-element', type: 'action', label: t('properties.bpmn.deleteElementLabel'), actionLabel: t('properties.bpmn.deleteElementAction'), variant: 'danger', action: (ctx) => ctx.studio.commands.remove() })],
    })];
  },
};

export const bpmnPropertiesProviders = [
  basicProvider,
  processProvider,
  sequenceFlowProvider,
  gatewayProvider,
  eventProvider,
  scriptProvider,
  callActivityProvider,
  messageTaskProvider,
  subProcessProvider,
  artifactProvider,
  activityProvider,
  documentationProvider,
  nonSequenceEdgeProvider,
  extensionAttributesProvider,
  extensionElementsProvider,
  destructiveActionsProvider,
];

export function registerBpmnProperties(registry) {
  const disposers = bpmnPropertiesProviders.map((provider) => registry.registerProvider(provider.priority ?? 500, provider));
  return () => disposers.forEach((dispose) => dispose());
}
