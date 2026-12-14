import { resolveI18n } from '../../i18n/src/index.js';
import {
  FLOW_TREE_NODE_DEFINITIONS,
  cloneFlowTree,
  createFlowTreeBranch,
  createFlowTreeNode,
  createFlowTreeRoute,
  flowTreeUid,
  isBranchNode,
  isRouteNode,
  normalizeBranchPriorities,
} from './schema.js';

function walkSteps(steps, visitor, parentRef) {
  if (!Array.isArray(steps)) return;
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    visitor(step, { container: parentRef, steps, index });
    if (isRouteNode(step)) {
      for (let bIndex = 0; bIndex < (step.branches || []).length; bIndex += 1) {
        const branch = step.branches[bIndex];
        visitor(branch, { container: { kind: 'route', routeId: step.id }, route: step, branchIndex: bIndex });
        walkSteps(branch.steps, visitor, { kind: 'branch', branchId: branch.id, routeId: step.id });
      }
    } else if (step.type === 'subFlow' && step.config?.subFlowMode === 'embedded' && Array.isArray(step.config.steps)) {
      walkSteps(step.config.steps, visitor, { kind: 'embedded', subFlowId: step.id });
    }
  }
}

export function walkFlowTree(doc, visitor) {
  if (!doc || typeof visitor !== 'function') return;
  if (doc.starter) visitor(doc.starter, { container: { kind: 'root' } });
  walkSteps(doc.steps, visitor, { kind: 'root' });
  if (doc.end) visitor(doc.end, { container: { kind: 'root' } });
}

export function collectAllFlowTreeNodes(doc) {
  const nodes = [];
  walkFlowTree(doc, (node) => nodes.push(node));
  return nodes;
}

export function countFlowTreeVisibleCards(doc) {
  let count = 0;
  walkFlowTree(doc, (node) => {
    if (!isRouteNode(node)) count += 1;
  });
  return count;
}

export function countBranchSteps(branch) {
  let count = 0;
  const visit = (steps) => {
    for (const step of steps || []) {
      if (isRouteNode(step)) {
        for (const childBranch of step.branches || []) {
          count += 1;
          visit(childBranch.steps);
        }
      } else {
        count += 1;
      }
    }
  };
  visit(branch?.steps);
  return count;
}

export function findFlowTreeNodeLocation(doc, nodeId) {
  if (!doc || !nodeId) return null;
  if (doc.starter?.id === nodeId) return { node: doc.starter, kind: 'starter', container: { kind: 'root' } };
  if (doc.end?.id === nodeId) return { node: doc.end, kind: 'end', container: { kind: 'root' } };

  let found = null;
  walkSteps(doc.steps, (node, info) => {
    if (!found && node.id === nodeId) {
      found = { node, kind: isBranchNode(node) ? 'branch' : isRouteNode(node) ? 'route' : 'step', ...info };
    }
  }, { kind: 'root' });
  return found;
}

export function findFlowTreeNode(doc, nodeId) {
  return findFlowTreeNodeLocation(doc, nodeId)?.node || null;
}

export function resolveStepsContainer(doc, containerRef) {
  if (!doc || !containerRef) return null;
  if (containerRef.kind === 'root') return doc.steps;
  if (containerRef.kind === 'branch') {
    const loc = findFlowTreeNodeLocation(doc, containerRef.branchId);
    return loc?.node && isBranchNode(loc.node) ? loc.node.steps : null;
  }
  if (containerRef.kind === 'embedded') {
    const loc = findFlowTreeNodeLocation(doc, containerRef.subFlowId);
    if (loc?.node?.type === 'subFlow') {
      if (!Array.isArray(loc.node.config.steps)) loc.node.config.steps = [];
      return loc.node.config.steps;
    }
  }
  return null;
}

export function isFlowTreeDescendant(doc, ancestorId, targetId) {
  if (!ancestorId || !targetId) return false;
  if (ancestorId === targetId) return true;
  const ancestor = findFlowTreeNode(doc, ancestorId);
  if (!ancestor) return false;
  let matched = false;
  const scanSteps = (steps) => {
    for (const step of steps || []) {
      if (step.id === targetId) { matched = true; return; }
      if (isRouteNode(step)) {
        for (const branch of step.branches || []) {
          if (branch.id === targetId) { matched = true; return; }
          scanSteps(branch.steps);
          if (matched) return;
        }
      } else if (step.type === 'subFlow' && Array.isArray(step.config?.steps)) {
        scanSteps(step.config.steps);
        if (matched) return;
      }
    }
  };
  if (isRouteNode(ancestor)) {
    for (const branch of ancestor.branches || []) {
      if (branch.id === targetId) return true;
      scanSteps(branch.steps);
      if (matched) return true;
    }
  } else if (isBranchNode(ancestor)) {
    scanSteps(ancestor.steps);
  } else if (ancestor.type === 'subFlow' && Array.isArray(ancestor.config?.steps)) {
    scanSteps(ancestor.config.steps);
  }
  return matched;
}

export function insertStepAt(doc, containerRef, index, nodeTypeOrNode, overrides = {}, options = null) {
  const steps = resolveStepsContainer(doc, containerRef);
  if (!steps) return null;
  const node = typeof nodeTypeOrNode === 'string'
    ? createFlowTreeNode(nodeTypeOrNode, overrides, options)
    : cloneFlowTree(nodeTypeOrNode);
  const clamped = Math.max(0, Math.min(index, steps.length));
  steps.splice(clamped, 0, node);
  return node;
}

export function insertRouteAt(doc, containerRef, index, routeType, options = {}) {
  const steps = resolveStepsContainer(doc, containerRef);
  if (!steps) return null;
  const clamped = Math.max(0, Math.min(index, steps.length));
  const route = createFlowTreeRoute(routeType, {
    branchCount: options.branchCount || 2,
    name: options.name,
  }, options);
  if (options.wrapFollowingSteps && clamped < steps.length) {
    const trailing = steps.splice(clamped);
    route.branches[0].steps.push(...trailing);
  }
  steps.splice(clamped, 0, route);
  normalizeBranchPriorities(route);
  return route;
}

export function addBranchToRoute(doc, routeId, overrides = {}, options = null) {
  const loc = findFlowTreeNodeLocation(doc, routeId);
  if (!loc?.node || !isRouteNode(loc.node)) return null;
  const route = loc.node;
  const def = FLOW_TREE_NODE_DEFINITIONS[route.type];
  const insertAt = def?.hasDefaultBranch
    ? Math.max(0, route.branches.findIndex((item) => item.isDefault))
    : route.branches.length;
  const safeIndex = insertAt < 0 ? route.branches.length : insertAt;
  const branch = createFlowTreeBranch(route.type, {
    ...overrides,
    priority: safeIndex + 1,
    isDefault: false,
  }, options);
  route.branches.splice(safeIndex, 0, branch);
  normalizeBranchPriorities(route);
  return branch;
}

export function reorderRouteBranch(doc, routeId, fromIndex, toIndex) {
  const loc = findFlowTreeNodeLocation(doc, routeId);
  if (!loc?.node || !isRouteNode(loc.node)) return false;
  const route = loc.node;
  const def = FLOW_TREE_NODE_DEFINITIONS[route.type];
  const maxMovable = def?.hasDefaultBranch ? route.branches.length - 2 : route.branches.length - 1;
  if (fromIndex < 0 || fromIndex > maxMovable || toIndex < 0 || toIndex > maxMovable || fromIndex === toIndex) {
    return false;
  }
  const [moved] = route.branches.splice(fromIndex, 1);
  route.branches.splice(toIndex, 0, moved);
  normalizeBranchPriorities(route);
  return true;
}

function regenerateIds(node) {
  const copy = cloneFlowTree(node);
  const assign = (item) => {
    item.id = flowTreeUid(item.type);
    if (isRouteNode(item)) {
      for (const branch of item.branches || []) {
        branch.id = flowTreeUid(branch.type);
        for (const child of branch.steps || []) assign(child);
      }
    } else if (item.type === 'subFlow' && Array.isArray(item.config?.steps)) {
      for (const child of item.config.steps) assign(child);
    }
  };
  assign(copy);
  return copy;
}

export function duplicateFlowTreeNode(doc, nodeId) {
  const loc = findFlowTreeNodeLocation(doc, nodeId);
  if (!loc) return null;
  if (loc.kind === 'starter' || loc.kind === 'end') return null;
  if (loc.kind === 'branch' && loc.route) {
    if (loc.node.isDefault) return null;
    const copy = regenerateIds(loc.node);
    copy.isDefault = false;
    copy.name = `${loc.node.name} (2)`;
    loc.route.branches.splice(loc.branchIndex + 1, 0, copy);
    normalizeBranchPriorities(loc.route);
    return copy;
  }
  if (Array.isArray(loc.steps)) {
    const copy = regenerateIds(loc.node);
    copy.name = `${loc.node.name} (2)`;
    loc.steps.splice(loc.index + 1, 0, copy);
    return copy;
  }
  return null;
}

export function removeFlowTreeNode(doc, nodeId) {
  const loc = findFlowTreeNodeLocation(doc, nodeId);
  if (!loc || loc.kind === 'starter' || loc.kind === 'end') return false;

  if (loc.kind === 'branch' && loc.route) {
    const route = loc.route;
    const def = FLOW_TREE_NODE_DEFINITIONS[route.type];
    if (def?.hasDefaultBranch && loc.node.isDefault && route.branches.length > 2) {
      return false;
    }
    route.branches.splice(loc.branchIndex, 1);
    if (route.branches.length < 2) {
      // Auto-unwrap route container and promote remaining branch steps to parent container.
      const routeLoc = findFlowTreeNodeLocation(doc, route.id);
      if (routeLoc && Array.isArray(routeLoc.steps)) {
        const remainingSteps = route.branches[0]?.steps || [];
        routeLoc.steps.splice(routeLoc.index, 1, ...remainingSteps);
      }
    } else {
      normalizeBranchPriorities(route);
    }
    return true;
  }

  if (Array.isArray(loc.steps)) {
    loc.steps.splice(loc.index, 1);
    return true;
  }
  return false;
}

export function canMoveFlowTreeNode(doc, nodeId, targetContainerRef) {
  const loc = findFlowTreeNodeLocation(doc, nodeId);
  if (!loc || !Array.isArray(loc.steps)) return false;
  if (loc.kind === 'starter' || loc.kind === 'end' || loc.kind === 'branch') return false;
  if (!targetContainerRef) return false;
  if (targetContainerRef.kind === 'branch') {
    if (isFlowTreeDescendant(doc, nodeId, targetContainerRef.branchId)) return false;
  }
  if (targetContainerRef.kind === 'embedded') {
    if (isFlowTreeDescendant(doc, nodeId, targetContainerRef.subFlowId)) return false;
  }
  return Boolean(resolveStepsContainer(doc, targetContainerRef));
}

export function moveFlowTreeNode(doc, nodeId, targetContainerRef, targetIndex) {
  if (!canMoveFlowTreeNode(doc, nodeId, targetContainerRef)) return false;
  const sourceLoc = findFlowTreeNodeLocation(doc, nodeId);
  const targetSteps = resolveStepsContainer(doc, targetContainerRef);
  if (!sourceLoc || !targetSteps) return false;

  const sameList = sourceLoc.steps === targetSteps;
  let adjustedIndex = Math.max(0, Math.min(targetIndex, targetSteps.length));
  if (sameList && (adjustedIndex === sourceLoc.index || adjustedIndex === sourceLoc.index + 1)) {
    return false;
  }
  const [moved] = sourceLoc.steps.splice(sourceLoc.index, 1);
  if (sameList && sourceLoc.index < adjustedIndex) adjustedIndex -= 1;
  targetSteps.splice(adjustedIndex, 0, moved);
  return true;
}

export function updateFlowTreeNode(doc, nodeId, patch = {}) {
  const node = findFlowTreeNode(doc, nodeId);
  if (!node) return false;
  if (patch.config && typeof patch.config === 'object') {
    node.config = { ...(node.config || {}), ...cloneFlowTree(patch.config) };
  }
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'config' || key === 'id' || key === 'type') continue;
    node[key] = cloneFlowTree(value);
  }
  return true;
}

export function updateFlowTreeNodeConfig(doc, nodeId, configPatch = {}) {
  const node = findFlowTreeNode(doc, nodeId);
  if (!node) return false;
  node.config = deepAssign(node.config || {}, configPatch);
  return true;
}

function deepAssign(target, patch) {
  const out = cloneFlowTree(target || {});
  for (const [key, value] of Object.entries(patch || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && out[key] && typeof out[key] === 'object' && !Array.isArray(out[key])) {
      out[key] = deepAssign(out[key], value);
    } else {
      out[key] = cloneFlowTree(value);
    }
  }
  return out;
}

function listLabels(items = [], limit = 2) {
  const labels = (items || []).map((item) => typeof item === 'string' ? item : (item?.name || item?.label || item?.id || '')).filter(Boolean);
  if (!labels.length) return '';
  if (labels.length <= limit) return labels.join('、');
  return `${labels.slice(0, limit).join('、')} +${labels.length - limit}`;
}

export function formatFlowTreeNodeSummary(node, options = null) {
  if (!node) return '';
  const i18n = resolveI18n(options);
  const t = (key, params) => i18n.t(key, params);
  const customResolver = options?.nodeSummaryResolver;
  const registry = options?.nodeRegistry;
  const config = node.config || {};

  let defaultSummary = '';

  if (node.type === 'starter') {
    if (config.starterScope === 'specified') {
      const count = (config.targets?.users?.length || 0)
        + (config.targets?.departments?.length || 0)
        + (config.targets?.roles?.length || 0);
      defaultSummary = count ? t('flowTree.summaries.starterSpecified', { count }) : t('flowTree.summaries.starterAll');
    } else {
      defaultSummary = t('flowTree.summaries.starterAll');
    }
  } else if (node.type === 'approver' || node.type === 'handler') {
    const modeKey = node.type === 'approver' ? config.approvalMode : config.completionMode;
    let assigneeText = '';
    if (config.assigneeType === 'users') {
      const names = listLabels(config.targets?.users);
      if (names) assigneeText = t('flowTree.summaries.assigneeUsers', { names });
    } else if (config.assigneeType === 'roles') {
      const names = listLabels(config.targets?.roles);
      if (names) assigneeText = t('flowTree.summaries.assigneeRoles', { names });
    } else if (config.assigneeType === 'departments') {
      const names = listLabels(config.targets?.departments);
      if (names) assigneeText = t('flowTree.summaries.assigneeDepartments', { names });
    } else if (config.assigneeType === 'supervisor') {
      assigneeText = t('flowTree.summaries.assigneeSupervisor', { level: Number(config.supervisorLevel) || 1 });
    } else if (config.assigneeType === 'multiLevelSupervisor') {
      assigneeText = t('flowTree.summaries.assigneeMultiSupervisor', { endLevel: Number(config.supervisorEndLevel) || 2 });
    } else if (config.assigneeType === 'selfSelect') {
      assigneeText = t('flowTree.summaries.assigneeSelfSelect');
    } else if (config.assigneeType === 'formUser') {
      if (config.formUserField) assigneeText = t('flowTree.summaries.assigneeFormUser', { field: config.formUserField });
    } else if (config.assigneeType === 'initiatorSelf') {
      assigneeText = t('flowTree.summaries.assigneeInitiatorSelf');
    } else if (config.assigneeType === 'expression') {
      if (config.expression) assigneeText = t('flowTree.summaries.assigneeExpression', { expression: config.expression });
    }

    if (!assigneeText) {
      defaultSummary = t('flowTree.canvas.unconfigured');
    } else {
      const modeLabel = modeKey === 'percentage'
        ? t('flowTree.summaries.approvalMode.percentage', { percent: config.passPercentage ?? 60 })
        : t(`flowTree.summaries.approvalMode.${modeKey || 'or'}`);
      defaultSummary = `${assigneeText} · ${modeLabel}`;
    }
  } else if (node.type === 'cc') {
    let text = '';
    if (config.assigneeType === 'users') {
      const names = listLabels(config.targets?.users);
      if (names) text = t('flowTree.summaries.assigneeUsers', { names });
    } else if (config.assigneeType === 'roles') {
      const names = listLabels(config.targets?.roles);
      if (names) text = t('flowTree.summaries.assigneeRoles', { names });
    } else if (config.assigneeType === 'departments') {
      const names = listLabels(config.targets?.departments);
      if (names) text = t('flowTree.summaries.assigneeDepartments', { names });
    } else if (config.assigneeType === 'supervisor') {
      text = t('flowTree.summaries.assigneeSupervisor', { level: Number(config.supervisorLevel) || 1 });
    } else if (config.assigneeType === 'formUser' && config.formUserField) {
      text = t('flowTree.summaries.assigneeFormUser', { field: config.formUserField });
    }
    if (!text && config.allowStarterSelfSelect) text = t('flowTree.summaries.assigneeSelfSelect');
    else if (text && config.allowStarterSelfSelect) text += t('flowTree.summaries.ccSelfSelectSuffix');
    defaultSummary = text || t('flowTree.summaries.ccUnconfigured');
  } else if (node.type === 'conditionBranch' || node.type === 'inclusiveBranch') {
    if (node.isDefault) {
      defaultSummary = t('flowTree.canvas.defaultBranchSummary');
    } else if (config.mode === 'expression') {
      defaultSummary = config.expression?.trim()
        ? t('flowTree.summaries.conditionExpression', { expression: config.expression.trim() })
        : t('flowTree.summaries.conditionUnconfigured');
    } else {
      const symbolOps = { eq: '=', neq: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤' };
      const formatRule = (rule) => {
        const fieldLabel = rule.fieldLabel || rule.field;
        if (rule.operator === 'isEmpty' || rule.operator === 'isNotEmpty') {
          return `${fieldLabel} ${t(`flowTree.properties.condition.operators.${rule.operator}`)}`;
        }
        if (rule.operator === 'between') {
          return `${fieldLabel} ${rule.value ?? ''} ~ ${rule.valueMax ?? ''}`;
        }
        const opLabel = symbolOps[rule.operator] || t(`flowTree.properties.condition.operators.${rule.operator}`);
        const displayVal = rule.valueLabel || (rule.value ?? '');
        return `${fieldLabel} ${opLabel} ${displayVal}`.trim();
      };
      const nonEmptyGroups = (config.conditionGroups || [])
        .map((group) => ({
          logic: group.logic || 'AND',
          rules: (group.rules || []).filter((rule) => rule.field),
        }))
        .filter((group) => group.rules.length > 0);
      const totalRules = nonEmptyGroups.reduce((acc, g) => acc + g.rules.length, 0);
      if (totalRules > 3) {
        defaultSummary = t('flowTree.summaries.conditionRulesCount', { count: totalRules });
      } else if (totalRules > 0) {
        const orJoiner = t('flowTree.summaries.conditionOrJoiner');
        const andJoiner = t('flowTree.summaries.conditionAndJoiner');
        defaultSummary = nonEmptyGroups.map((group) => {
          const joiner = group.logic === 'OR' ? orJoiner : andJoiner;
          const expr = group.rules.map(formatRule).join(joiner);
          return nonEmptyGroups.length > 1 && group.rules.length > 1 ? `(${expr})` : expr;
        }).join(orJoiner);
      } else {
        defaultSummary = t('flowTree.summaries.conditionUnconfigured');
      }
    }
  } else if (node.type === 'parallelBranch') {
    defaultSummary = t('flowTree.canvas.parallelBranchSummary');
  } else if (node.type === 'delay') {
    if (config.delayType === 'fixedDate') {
      defaultSummary = config.fixedDate ? t('flowTree.summaries.delayFixedDate', { value: config.fixedDate }) : t('flowTree.summaries.delayUnconfigured');
    } else if (config.delayType === 'cron') {
      defaultSummary = config.cronExpression ? t('flowTree.summaries.delayCron', { value: config.cronExpression }) : t('flowTree.summaries.delayUnconfigured');
    } else if (Number(config.duration) > 0) {
      const unitKey = config.unit === 'minute' ? 'unitMinute' : config.unit === 'day' ? 'unitDay' : 'unitHour';
      defaultSummary = t('flowTree.summaries.delayDuration', { value: config.duration, unit: t(`flowTree.properties.options.${unitKey}`) });
    } else {
      defaultSummary = t('flowTree.summaries.delayUnconfigured');
    }
  } else if (node.type === 'trigger') {
    if (config.triggerType === 'webhook') {
      defaultSummary = config.url ? t('flowTree.summaries.triggerWebhook', { method: config.method || 'POST', url: config.url }) : t('flowTree.summaries.triggerUnconfigured');
    } else {
      defaultSummary = config.implementation
        ? t('flowTree.summaries.triggerService', { type: config.triggerType, value: config.implementation })
        : t('flowTree.summaries.triggerUnconfigured');
    }
  } else if (node.type === 'subFlow') {
    if (config.subFlowMode === 'embedded') {
      defaultSummary = t('flowTree.summaries.subFlowEmbedded', { count: (config.steps || []).length });
    } else {
      defaultSummary = config.calledElement
        ? t('flowTree.summaries.subFlowCall', { target: config.calledElement })
        : t('flowTree.summaries.subFlowUnconfigured');
    }
  } else if (node.type === 'end') {
    defaultSummary = t('flowTree.canvas.endSummary');
  } else {
    const customDef = registry?.resolve?.(node.type);
    if (typeof customDef?.formatSummary === 'function') {
      defaultSummary = customDef.formatSummary(node, { i18n }) || t('flowTree.canvas.unconfigured');
    } else {
      defaultSummary = t('flowTree.canvas.unconfigured');
    }
  }

  if (typeof customResolver === 'function') {
    const resolved = customResolver({ node, defaultSummary, document: options?.document || null });
    if (typeof resolved === 'string') return resolved;
  }
  return defaultSummary;
}
