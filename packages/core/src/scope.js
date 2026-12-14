export const EMBEDDED_SUBPROCESS_TYPES = new Set(['subProcess', 'eventSubProcess', 'transaction', 'adHocSubProcess']);

export function isEmbeddedSubProcess(nodeOrType) {
  return EMBEDDED_SUBPROCESS_TYPES.has(typeof nodeOrType === 'string' ? nodeOrType : nodeOrType?.type);
}

export function elementScopeId(model, element) {
  return element?.scopeId || model?.id || '';
}

export function scopeExists(model, scopeId) {
  return scopeId === model?.id || model?.nodes?.some((node) => node.id === scopeId && isEmbeddedSubProcess(node));
}

export function getScopeOwner(model, scopeId) {
  if (!model || scopeId === model.id) return model || null;
  return model.nodes.find((node) => node.id === scopeId && isEmbeddedSubProcess(node)) || null;
}

export function getParentScopeId(model, scopeId) {
  if (!model || scopeId === model.id) return null;
  const owner = getScopeOwner(model, scopeId);
  return owner ? elementScopeId(model, owner) : null;
}

export function getScopePath(model, scopeId = model?.id) {
  if (!model) return [];
  const chain = [];
  const seen = new Set();
  let current = scopeExists(model, scopeId) ? scopeId : model.id;
  while (current && current !== model.id && !seen.has(current)) {
    seen.add(current);
    const owner = getScopeOwner(model, current);
    if (!owner) break;
    chain.unshift({ id: owner.id, name: owner.name || owner.id, kind: 'subProcess' });
    current = elementScopeId(model, owner);
  }
  return [{ id: model.id, name: model.name || model.id, kind: 'process' }, ...chain];
}

export function getScopeGraph(model, scopeId = model?.id) {
  if (!model) return { nodes: [], edges: [] };
  const activeScopeId = scopeExists(model, scopeId) ? scopeId : model.id;
  return {
    ...model,
    nodes: model.nodes.filter((node) => elementScopeId(model, node) === activeScopeId),
    edges: model.edges.filter((edge) => elementScopeId(model, edge) === activeScopeId),
  };
}

export function getDescendantScopeIds(model, ownerId) {
  const scopes = new Set();
  const queue = [ownerId];
  while (queue.length) {
    const scopeId = queue.shift();
    if (scopes.has(scopeId)) continue;
    scopes.add(scopeId);
    for (const node of model.nodes) {
      if (elementScopeId(model, node) === scopeId && isEmbeddedSubProcess(node)) queue.push(node.id);
    }
  }
  return scopes;
}

export function hasScopeChildren(model, ownerId) {
  return model.nodes.some((node) => elementScopeId(model, node) === ownerId)
    || model.edges.some((edge) => elementScopeId(model, edge) === ownerId);
}

export function getScopeIntegrityIssues(model) {
  if (!model) return [];
  const issues = [];
  for (const node of model.nodes || []) {
    const scopeId = elementScopeId(model, node);
    if (!scopeExists(model, scopeId)) issues.push({ kind: 'node', id: node.id, scopeId, reason: 'missing-scope' });
    else {
      const seen = new Set();
      let current = scopeId;
      while (current !== model.id && scopeExists(model, current)) {
        if (seen.has(current)) {
          issues.push({ kind: 'node', id: node.id, scopeId, reason: 'cyclic-scope' });
          break;
        }
        seen.add(current);
        current = getParentScopeId(model, current);
      }
    }
  }
  for (const edge of model.edges || []) {
    const scopeId = elementScopeId(model, edge);
    const source = model.nodes.find((node) => node.id === edge.source);
    const target = model.nodes.find((node) => node.id === edge.target);
    if (!scopeExists(model, scopeId)) issues.push({ kind: 'edge', id: edge.id, scopeId, reason: 'missing-scope' });
    if (source && target && (elementScopeId(model, source) !== scopeId || elementScopeId(model, target) !== scopeId)) {
      issues.push({ kind: 'edge', id: edge.id, scopeId, reason: 'cross-scope' });
    }
  }
  return issues;
}
