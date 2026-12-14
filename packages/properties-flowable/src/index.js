import { resolveI18n } from '../../i18n/src/index.js';
import { propertyEntry, propertyGroup } from '../../properties-core/src/index.js';

const activityTypes = new Set(['task', 'userTask', 'manualTask', 'serviceTask', 'scriptTask', 'businessRuleTask', 'sendTask', 'receiveTask', 'callActivity', 'subProcess', 'eventSubProcess', 'transaction', 'adHocSubProcess']);
const implementationTypes = [['class', 'Java Class'], ['delegateExpression', 'Delegate Expression'], ['expression', 'Expression']];

function executionColumns(t, eventOptions = [['start', 'start'], ['end', 'end'], ['take', 'take']]) {
  return [
    { key: 'event', label: 'Event', type: 'select', options: eventOptions },
    { key: 'implementationType', label: t('properties.engine.columnType'), type: 'select', options: implementationTypes },
    { key: 'implementation', label: t('properties.engine.columnImplementation') },
  ];
}

function taskListenerColumns(t) {
  return [
    { key: 'event', label: 'Event', type: 'select', options: [['create', 'create'], ['assignment', 'assignment'], ['complete', 'complete'], ['delete', 'delete'], ['all', 'all']] },
    { key: 'implementationType', label: t('properties.engine.columnType'), type: 'select', options: implementationTypes },
    { key: 'implementation', label: t('properties.engine.columnImplementation') },
  ];
}

const flowableProcessProvider = {
  id: 'flowable-process', priority: 640, appliesTo: { kind: 'process', engine: 'flowable' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({
      id: 'flowable-process-execution', label: t('properties.engine.flowableProcessExecutionGroup'), collapsed: true, position: { after: 'global-resources' },
      entries: [propertyEntry({ id: 'process-listeners', type: 'table', label: 'Execution Listeners', path: 'properties.executionListeners', rowLabel: t('properties.engine.listenerRow'), defaultRow: () => ({ event: 'start', implementationType: 'class', implementation: '' }), columns: executionColumns(t) })],
    })];
  },
};

const flowableUserTaskProvider = {
  id: 'flowable-user-task', priority: 660, appliesTo: { kind: 'node', nodeType: 'userTask', engine: 'flowable' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [
      propertyGroup({
        id: 'assignment', label: t('properties.engine.flowableAssignmentGroup'), position: { after: 'basic' },
        entries: [
          propertyEntry({ id: 'assignee', type: 'user-select', label: t('properties.engine.assignee'), path: 'properties.assignee', dataProvider: 'identity', allowExpression: true, placeholder: '${manager}' }),
          propertyEntry({ id: 'owner', type: 'user-select', label: 'Owner', path: 'properties.owner', dataProvider: 'identity', allowExpression: true }),
          propertyEntry({ id: 'candidate-users', type: 'tags', label: t('properties.engine.candidateUsers'), path: 'properties.candidateUsers', dataProvider: 'identity', placeholder: 'user1,user2' }),
          propertyEntry({ id: 'candidate-groups', type: 'tags', label: t('properties.engine.candidateGroups'), path: 'properties.candidateGroups', dataProvider: 'identity', placeholder: 'manager,finance' }),
        ],
      }),
      propertyGroup({
        id: 'task-config', label: t('properties.engine.taskConfigGroup'), position: { after: 'assignment' },
        entries: [
          propertyEntry({ id: 'form-key', type: 'form-select', label: 'Form Key', path: 'properties.formKey', dataProvider: 'forms', allowCustom: true }),
          propertyEntry({ id: 'due-date', type: 'expression', label: 'Due Date', path: 'properties.dueDate', placeholder: '${now().plusDays(1)}' }),
          propertyEntry({ id: 'priority', type: 'number', label: 'Priority', path: 'properties.priority', min: 0, max: 100 }),
          propertyEntry({ id: 'category', label: 'Category', path: 'properties.category' }),
          propertyEntry({ id: 'skip-expression', type: 'expression', label: 'Skip Expression', path: 'properties.skipExpression', placeholder: '${skipApproval}' }),
        ],
      }),
      propertyGroup({
        id: 'task-listeners', label: 'Task Listeners', collapsed: true, position: { after: 'multi-instance' },
        entries: [propertyEntry({ id: 'task-listener-table', type: 'table', label: t('properties.engine.taskListenersLabel'), path: 'properties.taskListeners', rowLabel: 'Task Listener', defaultRow: () => ({ event: 'create', implementationType: 'class', implementation: '' }), columns: taskListenerColumns(t) })],
      }),
    ];
  },
};

const flowableImplementationProvider = {
  id: 'flowable-implementation', priority: 660,
  appliesTo: (ctx) => ctx.kind === 'node' && ctx.model.engine === 'flowable' && ['serviceTask', 'sendTask', 'businessRuleTask'].includes(ctx.element.type),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    const label = context.element.type === 'businessRuleTask'
      ? t('properties.engine.flowableRuleImplGroup')
      : context.element.type === 'sendTask'
        ? t('properties.engine.flowableSendImplGroup')
        : t('properties.engine.flowableServiceImplGroup');
    return [
      propertyGroup({ id: 'engine-implementation', label, position: { after: 'basic' }, entries: [
        propertyEntry({ id: 'implementation-type', type: 'select', label: t('properties.engine.implementationType'), path: 'properties.implementationType', options: implementationTypes }),
        propertyEntry({ id: 'implementation', type: 'expression', label: t('properties.engine.implementationValue'), path: 'properties.implementation', placeholder: 'com.example.MyDelegate / ${delegateBean}' }),
        propertyEntry({ id: 'result-variable', label: 'Result Variable', path: 'properties.resultVariable', placeholder: 'result' }),
      ] }),
      propertyGroup({ id: 'field-injection', label: 'Field Injection', collapsed: true, position: { after: 'engine-implementation' }, entries: [
        propertyEntry({ id: 'fields', type: 'table', label: t('properties.engine.fieldInjectionLabel'), path: 'properties.fields', rowLabel: 'Field', defaultRow: () => ({ name: '', type: 'string', value: '' }), columns: [{ key: 'name', label: 'Name' }, { key: 'type', label: t('properties.engine.columnType'), type: 'select', options: [['string', 'String'], ['expression', 'Expression']] }, { key: 'value', label: 'Value' }] }),
      ] }),
    ];
  },
};

const flowableActivityExecutionProvider = {
  id: 'flowable-activity-execution', priority: 610,
  appliesTo: (ctx) => ctx.kind === 'node' && ctx.model.engine === 'flowable' && activityTypes.has(ctx.element.type),
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [
      propertyGroup({ id: 'engine-execution', label: t('properties.engine.flowableExecutionGroup'), collapsed: true, position: { after: 'multi-instance' }, entries: [
        propertyEntry({ id: 'async', type: 'switch', label: 'Async', path: 'properties.async' }),
        propertyEntry({ id: 'exclusive', type: 'switch', label: 'Exclusive Job', path: 'properties.exclusive' }),
        propertyEntry({ id: 'async-leave', type: 'switch', label: 'Async Leave', path: 'properties.asyncLeave' }),
        propertyEntry({ id: 'failed-retry', type: 'expression', label: 'Failed Job Retry Cycle', path: 'properties.failedJobRetryTimeCycle', placeholder: 'R3/PT5M' }),
      ] }),
      propertyGroup({ id: 'execution-listeners', label: 'Execution Listeners', collapsed: true, position: { after: 'engine-execution' }, entries: [
        propertyEntry({ id: 'execution-listener-table', type: 'table', label: t('properties.engine.executionListenersLabel'), path: 'properties.executionListeners', rowLabel: 'Execution Listener', defaultRow: () => ({ event: 'start', implementationType: 'class', implementation: '' }), columns: executionColumns(t, [['start', 'start'], ['end', 'end']]) }),
      ] }),
    ];
  },
};

const flowableCallActivityProvider = {
  id: 'flowable-call-activity', priority: 650, appliesTo: { kind: 'node', nodeType: 'callActivity', engine: 'flowable' },
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({ id: 'flowable-call', label: t('properties.engine.flowableCallGroup'), collapsed: true, position: { after: 'call-activity' }, entries: [
      propertyEntry({ id: 'same-deployment', type: 'switch', label: 'Same Deployment', path: 'properties.sameDeployment' }),
      propertyEntry({ id: 'process-instance-name', type: 'expression', label: 'Process Instance Name', path: 'properties.processInstanceName' }),
    ] })];
  },
};

const flowableEdgeProvider = {
  id: 'flowable-edge-listeners', priority: 620,
  appliesTo: (ctx) => ctx.kind === 'edge' && ctx.model.engine === 'flowable' && (ctx.element.type || 'sequenceFlow') === 'sequenceFlow',
  getGroups(context) {
    const t = (key, params) => resolveI18n(context).t(key, params);
    return [propertyGroup({ id: 'edge-listeners', label: 'Take Listener · Flowable', collapsed: true, position: { after: 'condition' }, entries: [
      propertyEntry({ id: 'edge-execution-listeners', type: 'table', label: 'Execution Listeners', path: 'properties.executionListeners', rowLabel: 'Take Listener', defaultRow: () => ({ event: 'take', implementationType: 'class', implementation: '' }), columns: executionColumns(t, [['take', 'take']]) }),
    ] })];
  },
};

export const flowablePropertiesProviders = [flowableProcessProvider, flowableUserTaskProvider, flowableImplementationProvider, flowableActivityExecutionProvider, flowableCallActivityProvider, flowableEdgeProvider];

export function registerFlowableProperties(registry) {
  const disposers = flowablePropertiesProviders.map((provider) => registry.registerProvider(provider.priority ?? 500, provider));
  return () => disposers.forEach((dispose) => dispose());
}
