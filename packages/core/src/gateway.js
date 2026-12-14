import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';

const sequenceFlowsFor = (model, predicate) => (model?.edges || [])
  .filter((edge) => (edge.type || 'sequenceFlow') === 'sequenceFlow')
  .filter(predicate);

const preset = (id, labelKey, direction, iconId) => {
  const label = DEFAULT_I18N.t(labelKey);
  return Object.freeze({
    id,
    labelKey,
    label,
    iconId,
    nodeType: 'parallelGateway',
    preset: Object.freeze({
      name: label,
      properties: Object.freeze({ gatewayDirection: direction }),
    }),
  });
};

export const PARALLEL_GATEWAY_PRESETS = Object.freeze({
  diverging: preset('parallel-diverging', 'elementTypes.parallelDiverging', 'Diverging', 'ui.parallelDiverging'),
  converging: preset('parallel-converging', 'elementTypes.parallelConverging', 'Converging', 'ui.parallelConverging'),
});

function inferGatewayDirection(incoming, outgoing) {
  if (incoming.length > 1 && outgoing.length > 1) return 'Mixed';
  if (incoming.length > 1 && outgoing.length <= 1) return 'Converging';
  if (outgoing.length > 1 && incoming.length <= 1) return 'Diverging';
  return 'Unspecified';
}

function isConvergingParallelGateway(model, candidate) {
  if (candidate?.type !== 'parallelGateway') return false;
  const declared = candidate?.properties?.gatewayDirection || 'Unspecified';
  if (declared === 'Converging') return true;
  if (declared === 'Diverging') return false;
  const inc = sequenceFlowsFor(model, (edge) => edge.target === candidate.id);
  const out = sequenceFlowsFor(model, (edge) => edge.source === candidate.id);
  return inferGatewayDirection(inc, out) === 'Converging';
}

function findUnjoinedParallelMerge(model, node, outgoing) {
  if (node?.type !== 'parallelGateway' || outgoing.length < 2) return null;
  const scopeId = node.scopeId ?? null;
  const nodeById = new Map(
    (model?.nodes || [])
      .filter((candidate) => candidate && (candidate.scopeId ?? null) === scopeId)
      .map((candidate) => [candidate.id, candidate]),
  );
  const outgoingByNode = new Map();
  for (const edge of sequenceFlowsFor(model, (item) => (item.scopeId ?? null) === scopeId)) {
    if (!outgoingByNode.has(edge.source)) outgoingByNode.set(edge.source, []);
    outgoingByNode.get(edge.source).push(edge.target);
  }

  const branchStates = outgoing.map((edge) => ({
    visited: new Set([node.id]),
    queue: nodeById.has(edge.target) ? [edge.target] : [],
    pausedConverging: new Set(),
  }));
  const reachedBy = new Map();
  const markReach = (id, branchIndex) => {
    if (!reachedBy.has(id)) reachedBy.set(id, new Set());
    reachedBy.get(id).add(branchIndex);
  };

  let progressed = true;
  while (progressed) {
    progressed = false;
    branchStates.forEach((state, branchIndex) => {
      while (state.queue.length) {
        const currentId = state.queue.shift();
        if (state.visited.has(currentId)) continue;
        const currentNode = nodeById.get(currentId);
        if (!currentNode) continue;
        state.visited.add(currentId);
        markReach(currentId, branchIndex);
        if (isConvergingParallelGateway(model, currentNode)) {
          state.pausedConverging.add(currentId);
          continue;
        }
        for (const nextId of outgoingByNode.get(currentId) || []) {
          if (!state.visited.has(nextId)) state.queue.push(nextId);
        }
      }
    });
    // A nested parallel join reached by only one branch of this split is an inner join;
    // resume traversal past it so outer unjoined merges can still be detected.
    branchStates.forEach((state) => {
      for (const convergingId of [...state.pausedConverging]) {
        if ((reachedBy.get(convergingId)?.size || 0) < 2) {
          state.pausedConverging.delete(convergingId);
          for (const nextId of outgoingByNode.get(convergingId) || []) {
            if (!state.visited.has(nextId)) {
              state.queue.push(nextId);
              progressed = true;
            }
          }
        }
      }
    });
  }

  for (const [candidateId, branches] of reachedBy.entries()) {
    if (branches.size < 2) continue;
    const candidate = nodeById.get(candidateId);
    if (candidate && !isConvergingParallelGateway(model, candidate)) return candidate;
  }
  return null;
}

function roleIssues(model, node, effective, incoming, outgoing, i18n = DEFAULT_I18N) {
  const issues = [];
  if (effective === 'Converging') {
    if (incoming.length < 2) issues.push(i18n.t('validation.parallelGateway.convergingMinIncoming'));
    if (outgoing.length !== 1) issues.push(i18n.t('validation.parallelGateway.convergingSingleOutgoing'));
  } else if (effective === 'Diverging') {
    if (incoming.length !== 1) issues.push(i18n.t('validation.parallelGateway.divergingSingleIncoming'));
    if (outgoing.length < 2) issues.push(i18n.t('validation.parallelGateway.divergingMinOutgoing'));
    if (outgoing.length >= 2) {
      const unjoined = findUnjoinedParallelMerge(model, node, outgoing);
      if (unjoined) {
        issues.push(i18n.t('validation.parallelGateway.missingConvergingJoin', { target: unjoined.name || unjoined.id }));
      }
    }
  } else if (effective === 'Mixed') {
    issues.push(i18n.t('validation.parallelGateway.mixedNotAllowed'));
  } else {
    issues.push(i18n.t('validation.parallelGateway.ambiguousTopology'));
  }
  if (outgoing.some((edge) => String(edge.condition || '').trim())) issues.push(i18n.t('validation.parallelGateway.noConditionAllowed'));
  if (outgoing.some((edge) => edge.isDefault)) issues.push(i18n.t('validation.parallelGateway.noDefaultAllowed'));
  return issues;
}

export function resolveGatewayRole(model, node, options = null) {
  const i18n = options ? resolveI18n(options) : DEFAULT_I18N;
  const incoming = sequenceFlowsFor(model, (edge) => edge.target === node?.id);
  const outgoing = sequenceFlowsFor(model, (edge) => edge.source === node?.id);
  const declared = node?.properties?.gatewayDirection || 'Unspecified';
  const inferred = inferGatewayDirection(incoming, outgoing);
  const effective = declared === 'Unspecified' ? inferred : declared;
  const topologyComplete = effective === 'Diverging'
    ? incoming.length === 1 && outgoing.length >= 2
    : effective === 'Converging'
      ? incoming.length >= 2 && outgoing.length === 1
      : false;
  const contradictoryTopology = (effective === 'Diverging' && incoming.length > 1)
    || (effective === 'Converging' && outgoing.length > 1);
  const invalidOutgoing = outgoing.some((edge) => String(edge.condition || '').trim() || edge.isDefault);
  const status = ['Unspecified', 'Mixed'].includes(effective)
    ? 'ambiguous'
    : contradictoryTopology || invalidOutgoing
      ? 'conflict'
      : topologyComplete ? 'valid' : 'incomplete';
  const issues = roleIssues(model, node, effective, incoming, outgoing, i18n);
  return { declared, inferred, effective, incoming, outgoing, topologyComplete, status, issues };
}

export function validateParallelGateway(model, node, options = null) {
  if (node?.type !== 'parallelGateway') return [];
  return [...resolveGatewayRole(model, node, options).issues];
}
