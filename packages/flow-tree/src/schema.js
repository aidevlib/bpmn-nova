import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';

export const FLOW_TREE_SCHEMA_VERSION = 1;

export const FLOW_TREE_ROUTE_TYPES = Object.freeze(['conditionRoute', 'parallelRoute', 'inclusiveRoute']);
export const FLOW_TREE_BRANCH_TYPES = Object.freeze(['conditionBranch', 'parallelBranch', 'inclusiveBranch']);

export const ROUTE_TO_BRANCH_TYPE = Object.freeze({
  conditionRoute: 'conditionBranch',
  parallelRoute: 'parallelBranch',
  inclusiveRoute: 'inclusiveBranch',
});

export const CONDITION_OPERATORS = Object.freeze([
  { value: 'eq', unary: false, range: false, multi: false, types: ['string', 'number', 'date', 'boolean', 'select', 'user', 'department'] },
  { value: 'neq', unary: false, range: false, multi: false, types: ['string', 'number', 'date', 'boolean', 'select', 'user', 'department'] },
  { value: 'gt', unary: false, range: false, multi: false, types: ['number', 'date'] },
  { value: 'gte', unary: false, range: false, multi: false, types: ['number', 'date'] },
  { value: 'lt', unary: false, range: false, multi: false, types: ['number', 'date'] },
  { value: 'lte', unary: false, range: false, multi: false, types: ['number', 'date'] },
  { value: 'between', unary: false, range: true, multi: false, types: ['number', 'date'] },
  { value: 'in', unary: false, range: false, multi: true, types: ['string', 'number', 'select', 'user', 'department'] },
  { value: 'notIn', unary: false, range: false, multi: true, types: ['string', 'number', 'select', 'user', 'department'] },
  { value: 'contains', unary: false, range: false, multi: false, types: ['string'] },
  { value: 'notContains', unary: false, range: false, multi: false, types: ['string'] },
  { value: 'isEmpty', unary: true, range: false, multi: false, types: ['string', 'number', 'date', 'select', 'user', 'department'] },
  { value: 'isNotEmpty', unary: true, range: false, multi: false, types: ['string', 'number', 'date', 'select', 'user', 'department'] },
  { value: 'belongsToDept', unary: false, range: false, multi: true, types: ['user', 'department', 'string'] },
  { value: 'hasRole', unary: false, range: false, multi: true, types: ['user', 'string'] },
]);

export const FLOW_TREE_NODE_DEFINITIONS = Object.freeze({
  starter: Object.freeze({
    type: 'starter',
    kind: 'starter',
    iconId: 'flowTree.starter',
    tone: 'primary',
    insertable: false,
    deletable: false,
    draggable: false,
  }),
  approver: Object.freeze({
    type: 'approver',
    kind: 'step',
    iconId: 'flowTree.approver',
    tone: 'user-task',
    insertable: true,
    group: 'approval',
    deletable: true,
    draggable: true,
  }),
  cc: Object.freeze({
    type: 'cc',
    kind: 'step',
    iconId: 'flowTree.cc',
    tone: 'info',
    insertable: true,
    group: 'approval',
    deletable: true,
    draggable: true,
  }),
  handler: Object.freeze({
    type: 'handler',
    kind: 'step',
    iconId: 'flowTree.handler',
    tone: 'message-task',
    insertable: true,
    group: 'approval',
    deletable: true,
    draggable: true,
  }),
  conditionRoute: Object.freeze({
    type: 'conditionRoute',
    kind: 'route',
    branchType: 'conditionBranch',
    iconId: 'flowTree.conditionRoute',
    tone: 'success',
    insertable: true,
    group: 'routing',
    deletable: true,
    draggable: true,
    hasDefaultBranch: true,
  }),
  conditionBranch: Object.freeze({
    type: 'conditionBranch',
    kind: 'branch',
    routeType: 'conditionRoute',
    iconId: 'flowTree.conditionRoute',
    tone: 'success',
    insertable: false,
    deletable: true,
    draggable: false,
  }),
  parallelRoute: Object.freeze({
    type: 'parallelRoute',
    kind: 'route',
    branchType: 'parallelBranch',
    iconId: 'flowTree.parallelRoute',
    tone: 'script-task',
    insertable: true,
    group: 'routing',
    deletable: true,
    draggable: true,
    hasDefaultBranch: false,
  }),
  parallelBranch: Object.freeze({
    type: 'parallelBranch',
    kind: 'branch',
    routeType: 'parallelRoute',
    iconId: 'flowTree.parallelRoute',
    tone: 'script-task',
    insertable: false,
    deletable: true,
    draggable: false,
  }),
  inclusiveRoute: Object.freeze({
    type: 'inclusiveRoute',
    kind: 'route',
    branchType: 'inclusiveBranch',
    iconId: 'flowTree.inclusiveRoute',
    tone: 'rule-task',
    insertable: true,
    group: 'routing',
    deletable: true,
    draggable: true,
    hasDefaultBranch: true,
  }),
  inclusiveBranch: Object.freeze({
    type: 'inclusiveBranch',
    kind: 'branch',
    routeType: 'inclusiveRoute',
    iconId: 'flowTree.inclusiveRoute',
    tone: 'rule-task',
    insertable: false,
    deletable: true,
    draggable: false,
  }),
  delay: Object.freeze({
    type: 'delay',
    kind: 'step',
    iconId: 'flowTree.delay',
    tone: 'warning',
    insertable: true,
    group: 'automation',
    deletable: true,
    draggable: true,
  }),
  trigger: Object.freeze({
    type: 'trigger',
    kind: 'step',
    iconId: 'flowTree.trigger',
    tone: 'service-task',
    insertable: true,
    group: 'automation',
    deletable: true,
    draggable: true,
  }),
  subFlow: Object.freeze({
    type: 'subFlow',
    kind: 'step',
    iconId: 'flowTree.subFlow',
    tone: 'manual-task',
    insertable: true,
    group: 'automation',
    deletable: true,
    draggable: true,
  }),
  end: Object.freeze({
    type: 'end',
    kind: 'end',
    iconId: 'flowTree.end',
    tone: 'neutral',
    insertable: false,
    deletable: false,
    draggable: false,
  }),
});

let idCounter = 0;

export function flowTreeUid(prefix = 'Node') {
  idCounter += 1;
  const safePrefix = String(prefix || 'Node').replace(/[^A-Za-z0-9_]/g, '_');
  return `${safePrefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function cloneFlowTree(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

export function isRouteNode(node) {
  return Boolean(node && FLOW_TREE_ROUTE_TYPES.includes(node.type));
}

export function isBranchNode(node) {
  return Boolean(node && FLOW_TREE_BRANCH_TYPES.includes(node.type));
}

export function createEmptyConditionRule(overrides = {}) {
  return {
    id: overrides.id || flowTreeUid('Rule'),
    field: '',
    fieldLabel: '',
    fieldType: 'string',
    operator: 'eq',
    value: '',
    valueMax: '',
    valueLabel: '',
    ...overrides,
  };
}

export function createEmptyConditionGroup(overrides = {}) {
  return {
    id: overrides.id || flowTreeUid('CondGroup'),
    logic: 'AND',
    rules: [createEmptyConditionRule()],
    ...overrides,
  };
}

export function defaultTargets(overrides = {}) {
  return {
    users: [],
    roles: [],
    departments: [],
    ...overrides,
  };
}

export function defaultNodeConfig(type, overrides = {}) {
  let base = {};
  if (type === 'starter') {
    base = {
      starterScope: 'all',
      targets: defaultTargets(),
      allowResubmit: true,
      formPermissions: {},
    };
  } else if (type === 'approver') {
    base = {
      assigneeType: 'users',
      targets: defaultTargets(),
      supervisorLevel: 1,
      supervisorEndLevel: 2,
      formUserField: '',
      expression: '',
      selfSelectMultiple: false,
      approvalMode: 'or',
      passPercentage: 60,
      emptyStrategy: 'autoPass',
      fallbackUsers: [],
      sameAsInitiatorStrategy: 'default',
      dedupStrategy: 'inherit',
      timeout: {
        enabled: false,
        duration: 24,
        unit: 'hour',
        action: 'remind',
      },
      buttons: {
        approve: true,
        reject: true,
        returnEnabled: true,
        returnMode: 'previous',
        returnTargetIds: [],
        transfer: true,
        addSign: false,
        delegate: false,
        commentRequiredOnReject: true,
      },
      formPermissions: {},
    };
  } else if (type === 'cc') {
    base = {
      assigneeType: 'users',
      targets: defaultTargets(),
      supervisorLevel: 1,
      formUserField: '',
      allowStarterSelfSelect: false,
      ccTiming: 'onArrive',
      delegateExpression: '${novaCcDelegate}',
      formPermissions: {},
    };
  } else if (type === 'handler') {
    base = {
      assigneeType: 'users',
      targets: defaultTargets(),
      supervisorLevel: 1,
      formUserField: '',
      expression: '',
      completionMode: 'or',
      emptyStrategy: 'toAdmin',
      fallbackUsers: [],
      timeout: {
        enabled: false,
        duration: 24,
        unit: 'hour',
        action: 'remind',
      },
      buttons: {
        complete: true,
        transfer: true,
        returnEnabled: false,
        returnMode: 'previous',
      },
      formPermissions: {},
    };
  } else if (type === 'conditionBranch' || type === 'inclusiveBranch') {
    base = {
      mode: 'visual',
      conditionGroups: [],
      expression: '',
    };
  } else if (type === 'parallelBranch') {
    base = {};
  } else if (type === 'delay') {
    base = {
      delayType: 'duration',
      duration: 1,
      unit: 'hour',
      fixedDate: '',
      cronExpression: '',
    };
  } else if (type === 'trigger') {
    base = {
      triggerType: 'webhook',
      method: 'POST',
      url: '',
      headers: [],
      bodyTemplate: '{\n  "processInstanceId": "${execution.processInstanceId}"\n}',
      implementation: '',
      resultVariable: '',
      async: true,
      retryCycle: 'R3/PT5M',
      fields: [],
    };
  } else if (type === 'subFlow') {
    base = {
      subFlowMode: 'callActivity',
      calledElement: '',
      inheritBusinessKey: true,
      inheritVariables: true,
      inParameters: [],
      outParameters: [],
      steps: [],
    };
  } else if (type === 'end') {
    base = {
      documentation: '',
    };
  }

  return deepMergePlain(base, overrides);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function deepMergePlain(base, patch) {
  if (!isPlainObject(patch)) return cloneFlowTree(base);
  const result = isPlainObject(base) ? cloneFlowTree(base) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = deepMergePlain(result[key], value);
    } else {
      result[key] = cloneFlowTree(value);
    }
  }
  return result;
}

export class FlowTreeNodeRegistry {
  constructor(descriptors = []) {
    this._definitions = new Map();
    for (const def of Object.values(FLOW_TREE_NODE_DEFINITIONS)) {
      this._definitions.set(def.type, def);
    }
    for (const descriptor of descriptors) this.register(descriptor);
  }

  register(descriptor) {
    if (!descriptor?.type) throw new Error('Custom FlowTree node type requires a non-empty type.');
    const normalized = Object.freeze({
      kind: 'step',
      iconId: 'flowTree.trigger',
      tone: 'primary',
      insertable: true,
      group: 'custom',
      deletable: true,
      draggable: true,
      ...descriptor,
    });
    this._definitions.set(normalized.type, normalized);
    return () => {
      if (!FLOW_TREE_NODE_DEFINITIONS[normalized.type]) this._definitions.delete(normalized.type);
    };
  }

  resolve(type) {
    return this._definitions.get(type) || null;
  }

  has(type) {
    return this._definitions.has(type);
  }

  listInsertable() {
    return [...this._definitions.values()].filter((item) => item.insertable);
  }

  list() {
    return [...this._definitions.values()];
  }
}

export function createDefaultFlowTreeNodeRegistry(customTypes = []) {
  return new FlowTreeNodeRegistry(customTypes);
}

export function resolveFlowTreeTypeLabel(type, options = null) {
  const registry = options?.nodeRegistry;
  const custom = registry?.resolve?.(type);
  if (custom?.label && !FLOW_TREE_NODE_DEFINITIONS[type]) return custom.label;
  const i18n = resolveI18n(options);
  return i18n.t(`flowTree.nodeTypes.${type}`) || custom?.label || type;
}

export function createFlowTreeBranch(routeType, overrides = {}, options = null) {
  const i18n = resolveI18n(options);
  const branchType = ROUTE_TO_BRANCH_TYPE[routeType] || 'conditionBranch';
  const isDefault = Boolean(overrides.isDefault);
  const priority = Number.isInteger(overrides.priority) ? overrides.priority : 1;
  let defaultName = i18n.t('flowTree.canvas.branchName', { index: priority });
  if (isDefault) defaultName = i18n.t('flowTree.canvas.defaultBranchName');
  else if (routeType === 'parallelRoute') defaultName = i18n.t('flowTree.canvas.parallelBranchName', { index: priority });
  else if (routeType === 'inclusiveRoute') defaultName = i18n.t('flowTree.canvas.inclusiveBranchName', { index: priority });

  return {
    id: overrides.id || flowTreeUid(branchType === 'parallelBranch' ? 'Parallel' : 'Branch'),
    type: branchType,
    name: overrides.name || defaultName,
    priority,
    isDefault,
    config: defaultNodeConfig(branchType, overrides.config || {}),
    steps: Array.isArray(overrides.steps) ? cloneFlowTree(overrides.steps) : [],
  };
}

export function createFlowTreeRoute(routeType = 'conditionRoute', overrides = {}, options = null) {
  const def = FLOW_TREE_NODE_DEFINITIONS[routeType] || FLOW_TREE_NODE_DEFINITIONS.conditionRoute;
  const hasDefault = Boolean(def.hasDefaultBranch);
  const branchCount = Math.max(2, overrides.branchCount || 2);
  let branches;
  if (Array.isArray(overrides.branches) && overrides.branches.length >= 2) {
    branches = overrides.branches.map((branch, index) => createFlowTreeBranch(routeType, {
      ...branch,
      priority: index + 1,
      isDefault: hasDefault ? Boolean(branch.isDefault) : false,
    }, options));
    if (hasDefault && !branches.some((item) => item.isDefault)) {
      branches[branches.length - 1].isDefault = true;
    }
  } else {
    branches = [];
    for (let i = 0; i < branchCount; i += 1) {
      const isDefault = hasDefault && i === branchCount - 1;
      branches.push(createFlowTreeBranch(routeType, { priority: i + 1, isDefault }, options));
    }
  }
  return {
    id: overrides.id || flowTreeUid(routeType === 'parallelRoute' ? 'ParallelRoute' : routeType === 'inclusiveRoute' ? 'InclusiveRoute' : 'ConditionRoute'),
    type: def.type,
    name: overrides.name || resolveFlowTreeTypeLabel(def.type, options),
    branches,
  };
}

export function createFlowTreeNode(type, overrides = {}, options = null) {
  if (FLOW_TREE_ROUTE_TYPES.includes(type)) {
    return createFlowTreeRoute(type, overrides, options);
  }
  const registry = options?.nodeRegistry;
  const def = registry?.resolve?.(type) || FLOW_TREE_NODE_DEFINITIONS[type];
  const baseConfig = typeof def?.defaultConfig === 'function'
    ? def.defaultConfig()
    : (def?.defaultConfig ? cloneFlowTree(def.defaultConfig) : defaultNodeConfig(type));
  const prefixMap = {
    starter: 'Starter',
    approver: 'Approver',
    cc: 'Cc',
    handler: 'Handler',
    delay: 'Delay',
    trigger: 'Trigger',
    subFlow: 'SubFlow',
    end: 'End',
  };
  return {
    id: overrides.id || flowTreeUid(prefixMap[type] || type),
    type,
    name: overrides.name || resolveFlowTreeTypeLabel(type, options),
    config: deepMergePlain(baseConfig, overrides.config || {}),
    ...(overrides.extensionAttributes ? { extensionAttributes: cloneFlowTree(overrides.extensionAttributes) } : {}),
  };
}

export function normalizeBranchPriorities(route) {
  if (!isRouteNode(route) || !Array.isArray(route.branches)) return;
  const def = FLOW_TREE_NODE_DEFINITIONS[route.type];
  if (def?.hasDefaultBranch) {
    const regulars = route.branches.filter((branch) => !branch.isDefault);
    const defaults = route.branches.filter((branch) => branch.isDefault);
    if (defaults.length > 0) {
      const defaultBranch = defaults[0];
      const extras = defaults.slice(1).map((branch) => ({ ...branch, isDefault: false }));
      route.branches = [...regulars, ...extras, defaultBranch];
    }
  }
  route.branches.forEach((branch, index) => {
    branch.priority = index + 1;
  });
}

function normalizeStep(step, options) {
  if (!step || typeof step !== 'object') return null;
  if (isRouteNode(step)) {
    const normalized = createFlowTreeRoute(step.type, {
      id: step.id,
      name: step.name,
      branches: (step.branches || []).map((branch, index) => ({
        ...branch,
        priority: index + 1,
        steps: (branch.steps || []).map((child) => normalizeStep(child, options)).filter(Boolean),
      })),
    }, options);
    normalizeBranchPriorities(normalized);
    return normalized;
  }
  const normalized = createFlowTreeNode(step.type || 'approver', step, options);
  if (normalized.type === 'subFlow' && Array.isArray(normalized.config?.steps)) {
    normalized.config.steps = normalized.config.steps.map((child) => normalizeStep(child, options)).filter(Boolean);
  }
  return normalized;
}

export function normalizeFlowTreeDocument(input, options = null) {
  const i18n = resolveI18n(options);
  const source = isPlainObject(input) ? input : {};
  const engine = source.engine === 'activiti' ? 'activiti' : 'flowable';
  const starter = createFlowTreeNode('starter', {
    id: source.starter?.id || 'Starter_1',
    name: source.starter?.name || i18n.t('flowTree.defaultStarterName'),
    config: source.starter?.config || {},
  }, { ...options, i18n });
  const end = createFlowTreeNode('end', {
    id: source.end?.id || 'End_1',
    name: source.end?.name || i18n.t('flowTree.defaultEndName'),
    config: source.end?.config || {},
  }, { ...options, i18n });

  return {
    schemaVersion: FLOW_TREE_SCHEMA_VERSION,
    id: String(source.id || 'Process_Approval_1').trim() || 'Process_Approval_1',
    name: String(source.name || i18n.t('flowTree.defaultProcessName')),
    engine,
    description: String(source.description || ''),
    starter,
    steps: Array.isArray(source.steps) ? source.steps.map((step) => normalizeStep(step, { ...options, i18n })).filter(Boolean) : [],
    end,
    settings: {
      direction: source.settings?.direction === 'horizontal' ? 'horizontal' : 'vertical',
      starterCompileMode: source.settings?.starterCompileMode === 'startEvent' ? 'startEvent' : 'startAndUserTask',
      ccCompileMode: source.settings?.ccCompileMode === 'executionListener' ? 'executionListener' : 'serviceTask',
      autoDeduplicateApprovers: ['none', 'consecutive', 'all'].includes(source.settings?.autoDeduplicateApprovers)
        ? source.settings.autoDeduplicateApprovers
        : 'none',
      allowWithdraw: source.settings?.allowWithdraw !== false,
    },
    properties: {
      documentation: String(source.properties?.documentation || ''),
      extensionAttributes: isPlainObject(source.properties?.extensionAttributes)
        ? cloneFlowTree(source.properties.extensionAttributes)
        : {},
    },
  };
}
