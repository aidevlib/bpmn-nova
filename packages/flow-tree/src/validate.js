import { resolveI18n } from '../../i18n/src/index.js';
import { FLOW_TREE_NODE_DEFINITIONS, isRouteNode } from './schema.js';
import { walkFlowTree } from './operations.js';

function hasAssigneeTargets(config) {
  const type = config?.assigneeType || 'users';
  if (type === 'users') return Boolean(config?.targets?.users?.length);
  if (type === 'roles') return Boolean(config?.targets?.roles?.length);
  if (type === 'departments') return Boolean(config?.targets?.departments?.length);
  if (type === 'supervisor' || type === 'multiLevelSupervisor' || type === 'selfSelect' || type === 'initiatorSelf') return true;
  if (type === 'formUser') return Boolean(String(config?.formUserField || '').trim());
  if (type === 'expression') return Boolean(String(config?.expression || '').trim());
  return false;
}

function hasValidCondition(branch) {
  if (branch.isDefault) return true;
  const config = branch.config || {};
  if (config.mode === 'expression') return Boolean(String(config.expression || '').trim());
  const groups = Array.isArray(config.conditionGroups) ? config.conditionGroups : [];
  return groups.some((group) => (group.rules || []).some((rule) => {
    if (!String(rule.field || '').trim()) return false;
    if (rule.operator === 'isEmpty' || rule.operator === 'isNotEmpty') return true;
    if (rule.operator === 'between') return String(rule.value ?? '').trim() !== '' || String(rule.valueMax ?? '').trim() !== '';
    return String(rule.value ?? '').trim() !== '';
  }));
}

const ROUTE_FOR_BRANCH = Object.freeze({
  conditionBranch: 'conditionRoute',
  parallelBranch: 'parallelRoute',
  inclusiveBranch: 'inclusiveRoute',
});

export function normalizeAllowedNodeTypes(allowedNodeTypes) {
  if (allowedNodeTypes == null) return null;
  const list = allowedNodeTypes instanceof Set
    ? [...allowedNodeTypes]
    : Array.isArray(allowedNodeTypes)
      ? allowedNodeTypes
      : null;
  if (!list) return null;
  return new Set(list.map((item) => String(item || '').trim()).filter(Boolean));
}

export function isFlowTreeNodeTypeAllowed(nodeType, allowedNodeTypes) {
  if (!nodeType) return false;
  if (nodeType === 'starter' || nodeType === 'end') return true;
  const allowedSet = allowedNodeTypes instanceof Set
    ? allowedNodeTypes
    : normalizeAllowedNodeTypes(allowedNodeTypes);
  if (!allowedSet) return true;
  if (allowedSet.has(nodeType)) return true;
  const routeType = ROUTE_FOR_BRANCH[nodeType];
  if (routeType && allowedSet.has(routeType)) return true;
  return false;
}

export function validateFlowTree(doc, options = null) {
  const i18n = resolveI18n(options);
  const t = (key, params) => i18n.t(key, params);
  const registry = options?.nodeRegistry || null;
  const allowedSet = normalizeAllowedNodeTypes(options?.allowedNodeTypes);
  const issues = [];
  if (!doc) return issues;

  const seenIds = new Set();
  const push = (level, code, nodeId, message) => {
    issues.push({
      id: `${code}:${nodeId || 'process'}:${issues.length + 1}`,
      level,
      code,
      nodeId: nodeId || null,
      message,
    });
  };

  walkFlowTree(doc, (node) => {
    if (seenIds.has(node.id)) {
      push('error', 'duplicate-node-id', node.id, t('flowTree.validation.duplicateNodeId', { id: node.id }));
    }
    seenIds.add(node.id);

    if (allowedSet && !isFlowTreeNodeTypeAllowed(node.type, allowedSet)) {
      push('error', 'disallowed-node-type', node.id, t('flowTree.validation.disallowedNodeType', { name: node.name || node.id, type: node.type }));
    }

    const config = node.config || {};

    if (node.type === 'approver') {
      if (config.assigneeType === 'expression' && !String(config.expression || '').trim()) {
        push('error', 'approver-missing-expression', node.id, t('flowTree.validation.approverMissingExpression', { name: node.name }));
      } else if (config.assigneeType === 'formUser' && !String(config.formUserField || '').trim()) {
        push('error', 'approver-missing-form-field', node.id, t('flowTree.validation.approverMissingFormField', { name: node.name }));
      } else if (!hasAssigneeTargets(config)) {
        push('error', 'approver-missing-target', node.id, t('flowTree.validation.approverMissingTarget', { name: node.name }));
      }
      if (config.emptyStrategy === 'toSpecified' && !(config.fallbackUsers?.length)) {
        push('warning', 'approver-missing-fallback', node.id, t('flowTree.validation.approverMissingFallback', { name: node.name }));
      }
    } else if (node.type === 'cc') {
      if (!hasAssigneeTargets(config) && !config.allowStarterSelfSelect) {
        push('warning', 'cc-missing-target', node.id, t('flowTree.validation.ccMissingTarget', { name: node.name }));
      }
    } else if (node.type === 'handler') {
      if (!hasAssigneeTargets(config)) {
        push('error', 'handler-missing-target', node.id, t('flowTree.validation.handlerMissingTarget', { name: node.name }));
      }
    } else if (isRouteNode(node)) {
      const def = FLOW_TREE_NODE_DEFINITIONS[node.type];
      if ((node.branches || []).length < 2) {
        push('error', 'route-min-branches', node.id, t('flowTree.validation.routeMinBranches', { name: node.name }));
      }
      if (def?.hasDefaultBranch && !(node.branches || []).some((branch) => branch.isDefault)) {
        push('error', 'condition-missing-default', node.id, t('flowTree.validation.conditionMissingDefault', { name: node.name }));
      }
      if (node.type === 'inclusiveRoute' && doc.engine === 'activiti') {
        push('warning', 'activiti-inclusive-advisory', node.id, t('flowTree.validation.activitiInclusiveAdvisory', { name: node.name }));
      }
    } else if (node.type === 'conditionBranch' || node.type === 'inclusiveBranch') {
      if (!node.isDefault && !hasValidCondition(node)) {
        push('error', 'condition-branch-empty', node.id, t('flowTree.validation.conditionBranchEmpty', { name: node.name }));
      }
    } else if (node.type === 'delay') {
      const valid = config.delayType === 'fixedDate'
        ? Boolean(String(config.fixedDate || '').trim())
        : config.delayType === 'cron'
          ? Boolean(String(config.cronExpression || '').trim())
          : Number(config.duration) > 0;
      if (!valid) {
        push('error', 'delay-missing-value', node.id, t('flowTree.validation.delayMissingValue', { name: node.name }));
      }
    } else if (node.type === 'trigger') {
      const valid = config.triggerType === 'webhook'
        ? Boolean(String(config.url || '').trim())
        : Boolean(String(config.implementation || '').trim());
      if (!valid) {
        push('error', 'trigger-missing-target', node.id, t('flowTree.validation.triggerMissingTarget', { name: node.name }));
      }
    } else if (node.type === 'subFlow') {
      if (config.subFlowMode === 'embedded') {
        if (!(config.steps?.length)) {
          push('warning', 'subflow-empty-embedded', node.id, t('flowTree.validation.subFlowEmptyEmbedded', { name: node.name }));
        }
      } else if (!String(config.calledElement || '').trim()) {
        push('error', 'subflow-missing-called-element', node.id, t('flowTree.validation.subFlowMissingCalledElement', { name: node.name }));
      }
    } else if (registry) {
      const customDef = registry.resolve(node.type);
      if (typeof customDef?.validate === 'function') {
        const customIssues = customDef.validate(node, { document: doc, i18n }) || [];
        for (const item of customIssues) {
          push(item.level || 'warning', item.code || `custom-${node.type}`, node.id, item.message || String(item));
        }
      }
    }
  });

  return issues;
}
