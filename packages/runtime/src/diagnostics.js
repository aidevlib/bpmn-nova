const DIAGNOSTIC_FIELDS = ['code', 'level', 'message', 'fieldPath', 'elementId', 'activityId', 'visitId', 'actionId', 'transitionId', 'edgeId'];

export function createDiagnostic(input = {}) {
  const diagnostic = {
    code: String(input.code || 'runtime-issue'),
    level: input.level === 'error' || input.level === 'info' ? input.level : 'warning',
    message: String(input.message || ''),
  };
  for (const field of DIAGNOSTIC_FIELDS.slice(3)) {
    if (input[field]) diagnostic[field] = String(input[field]);
  }
  return Object.freeze(diagnostic);
}

export function pushDiagnostic(list, input) {
  if (!list) return null;
  const diagnostic = createDiagnostic(input);
  if (!list.some((item) => item.code === diagnostic.code && item.fieldPath === diagnostic.fieldPath && item.activityId === diagnostic.activityId && item.visitId === diagnostic.visitId && item.actionId === diagnostic.actionId && item.transitionId === diagnostic.transitionId)) {
    list.push(diagnostic);
  }
  return diagnostic;
}
