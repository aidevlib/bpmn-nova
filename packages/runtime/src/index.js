import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';
import { parseRuntimeInstant, formatRuntimeInstant, compareRuntimeOrder, runtimeInstant } from './time.js';
import { pushDiagnostic } from './diagnostics.js';
import { groupVisits, markEffectiveVisits, resolveEffectiveStatus, resolveVisitStatus } from './visits.js';

export { parseRuntimeInstant, formatRuntimeInstant, compareRuntimeOrder } from './time.js';
export { groupVisits, resolveVisitStatus, resolveEffectiveStatus } from './visits.js';

const TERMINAL_PROCESS_STATUSES = new Set(['completed', 'terminated']);
const ABNORMAL_TRANSITION_TYPES = new Set(['reject', 'return']);
const KNOWN_RUNTIME_STATUSES = new Set(['idle', 'active', 'completed', 'failed', 'cancelled', 'skipped', 'rejected', 'returned']);
const OUTCOME_ACTION_TYPES = {
  submitted: 'submit', approved: 'approve', rejected: 'reject', returned: 'return', skipped: 'skip',
};

function normalizeParticipant(record = {}) {
  if (record.participant?.name) return { ...record.participant };
  if (record.assignee) return { id: record.assigneeId || undefined, name: String(record.assignee) };
  return null;
}

function stampInstant(value) {
  return runtimeInstant(value);
}

function recordOrder(record, index) {
  return stampInstant(record.startTime || record.endTime);
}

function runtimeOrder(value) {
  return stampInstant(value?.occurredAt || value?.time || value?.endTime || value?.startTime);
}

function isAfter(left, right) {
  if (left == null || right == null) return false;
  return left > right;
}

function normalizeRuntimeAsset(asset) {
  if (!asset?.id) return null;
  return {
    id: String(asset.id),
    name: String(asset.name || asset.id),
    mediaType: String(asset.mediaType || 'application/octet-stream'),
    ...(Number.isFinite(Number(asset.size)) ? { size: Number(asset.size) } : {}),
    ...(Number.isFinite(Number(asset.width)) ? { width: Number(asset.width) } : {}),
    ...(Number.isFinite(Number(asset.height)) ? { height: Number(asset.height) } : {}),
  };
}

function normalizeApprovalContent(content, fallbackText = '') {
  const source = typeof content === 'string' ? { plainText: content } : (content || {});
  const assets = Array.isArray(source.assets) ? source.assets.map(normalizeRuntimeAsset).filter(Boolean) : [];
  const blocks = Array.isArray(source.blocks)
    ? source.blocks.filter((block) => block && typeof block === 'object').map((block) => {
      if (block.type === 'paragraph') return { type: 'paragraph', text: String(block.text || '') };
      if (block.type === 'image') return { type: 'image', assetId: String(block.assetId || ''), ...(block.alt ? { alt: String(block.alt) } : {}) };
      if (block.type === 'file') return { type: 'file', assetId: String(block.assetId || '') };
      return { type: String(block.type || 'unknown') };
    })
    : [];
  const paragraphText = blocks.filter((block) => block.type === 'paragraph').map((block) => block.text.trim()).filter(Boolean).join('\n');
  const plainText = String(source.plainText ?? fallbackText ?? paragraphText).trim() || paragraphText;
  if (!blocks.length && plainText) blocks.push({ type: 'paragraph', text: plainText });
  const referencedAssets = new Set(blocks.filter((block) => ['image', 'file'].includes(block.type)).map((block) => block.assetId));
  assets.forEach((asset) => {
    if (referencedAssets.has(asset.id)) return;
    blocks.push({ type: asset.mediaType.startsWith('image/') ? 'image' : 'file', assetId: asset.id });
  });
  return { plainText, blocks, assets };
}

function normalizeApprovalAction(action, index) {
  const type = String(action?.type || 'comment');
  const actor = action?.actor?.name ? { ...action.actor, name: String(action.actor.name) } : null;
  const targets = Array.isArray(action?.targets)
    ? action.targets.filter((target) => target?.name).map((target) => ({ ...target, name: String(target.name) }))
    : [];
  return {
    id: String(action?.id || `runtime-action-${index + 1}`),
    type,
    ...(action?.label ? { label: String(action.label) } : {}),
    elementId: String(action?.elementId || ''),
    visitId: String(action?.visitId || action?.activityId || action?.id || `runtime-action-${index + 1}`),
    ...(action?.activityId ? { activityId: String(action.activityId) } : {}),
    ...(actor ? { actor } : {}),
    occurredAt: String(action?.occurredAt || action?.time || ''),
    ...(targets.length ? { targets } : {}),
    ...(action?.targetElementId ? { targetElementId: String(action.targetElementId) } : {}),
    content: normalizeApprovalContent(action?.content),
    ...(action?.metadata && typeof action.metadata === 'object' ? { metadata: { ...action.metadata } } : {}),
  };
}

function legacyActionForRecord(record, index) {
  const comment = String(record.comment || '').trim();
  const type = OUTCOME_ACTION_TYPES[record.outcome] || (record.outcome && record.outcome !== 'pending' ? String(record.outcome) : 'comment');
  if (!comment && (!record.outcome || record.outcome === 'pending')) return null;
  return normalizeApprovalAction({
    id: `legacy-activity-action:${record.id || index + 1}`,
    type,
    activityId: record.id || undefined,
    elementId: record.elementId,
    visitId: record.visitId || record.multiInstanceId || record.id || `record-${index + 1}`,
    actor: normalizeParticipant(record) || undefined,
    occurredAt: record.endTime || record.startTime || '',
    content: comment ? { plainText: comment } : undefined,
  }, index);
}

function actionText(action) {
  return String(action?.content?.plainText || '').trim();
}

function approvalActionLabel(action, i18n = DEFAULT_I18N) {
  return action?.label || i18n.actionLabel(action?.type);
}

function summarizeApprovalActions(actions = [], i18n = DEFAULT_I18N) {
  const latestAction = actions.at(-1) || null;
  const latestNonEmptyComment = [...actions].reverse().find((action) => action.plainText || action.assetCount) || null;
  const assetSummary = latestAction
    ? [
      latestAction.imageCount ? i18n.t('runtime.action.imageCount', { count: latestAction.imageCount }) : '',
      latestAction.fileCount ? i18n.t('runtime.action.fileCount', { count: latestAction.fileCount }) : '',
    ].filter(Boolean).join(' · ')
    : '';
  return {
    latestAction,
    latestNonEmptyComment,
    actionText: latestAction?.plainText || '',
    actionSummary: latestAction ? [latestAction.label, latestAction.plainText, assetSummary].filter(Boolean).join(' · ') : '',
    imageCount: actions.reduce((sum, action) => sum + action.imageCount, 0),
    fileCount: actions.reduce((sum, action) => sum + action.fileCount, 0),
    assetCount: actions.reduce((sum, action) => sum + action.assetCount, 0),
  };
}

function uniqueParticipants(records = []) {
  const seen = new Set();
  const result = [];
  for (const record of records) {
    const participant = normalizeParticipant(record);
    if (!participant?.name) continue;
    const key = participant.id || participant.name;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(participant);
  }
  return result;
}

function participantSummary(participants, i18n = DEFAULT_I18N) {
  if (!participants.length) return '';
  const visible = participants.slice(0, 2).map((item) => item.name).join(i18n.t('common.listSeparator'));
  return participants.length > 2 ? `${visible} +${participants.length - 2}` : visible;
}

function candidateSummary(node, i18n = DEFAULT_I18N) {
  const properties = node?.properties || {};
  const candidate = properties.candidateGroups || properties.candidateUsers;
  if (!candidate) return '';
  const value = Array.isArray(candidate) ? candidate.join(i18n.t('common.listSeparator')) : String(candidate);
  return value ? i18n.t('runtime.summary.pendingClaim', { value }) : '';
}

function baseStatusLabel(status, i18n = DEFAULT_I18N) {
  if (KNOWN_RUNTIME_STATUSES.has(status)) return i18n.t(`runtime.status.${status}`);
  return status;
}

function transitionOrder(transition) {
  return stampInstant(transition.occurredAt || transition.time);
}

function edgeVisitOrder(visit) {
  return stampInstant(visit.occurredAt || visit.time);
}

function collectIdentityDiagnostics(runtime, { model = null, diagnostics, i18n = DEFAULT_I18N }) {
  const activityIds = new Set();
  const actionIds = new Set();
  const transitionIds = new Set();
  const edgeVisitIds = new Set();
  const visitOwners = new Map();
  const nodeIds = new Set((model?.nodes || []).map((node) => node.id));
  const edgeIds = new Set((model?.edges || []).map((edge) => edge.id));

  runtime.activities.forEach((record, index) => {
    const fieldPath = `activities[${index}]`;
    if (record.id) {
      if (activityIds.has(record.id)) pushDiagnostic(diagnostics, { code: 'duplicate-activity-id', level: 'error', message: i18n.t('runtime.diagnostics.duplicateActivityId'), fieldPath, activityId: record.id, elementId: record.elementId });
      activityIds.add(record.id);
    }
    if (record.visitId) {
      const owner = visitOwners.get(record.visitId);
      if (owner && owner !== record.elementId) {
        pushDiagnostic(diagnostics, { code: 'visit-element-mismatch', level: 'error', message: i18n.t('runtime.diagnostics.visitElementMismatch'), fieldPath, visitId: record.visitId, elementId: record.elementId });
      }
      visitOwners.set(record.visitId, record.elementId);
    }
    ['startTime', 'endTime'].forEach((field) => {
      const parsed = parseRuntimeInstant(record[field]);
      if (parsed.kind === 'invalid') pushDiagnostic(diagnostics, { code: 'invalid-time', level: 'warning', message: i18n.t('runtime.diagnostics.invalidTime'), fieldPath: `${fieldPath}.${field}`, activityId: record.id, elementId: record.elementId });
      else if (parsed.kind === 'naive') pushDiagnostic(diagnostics, { code: 'naive-time', level: 'info', message: i18n.t('runtime.diagnostics.naiveTime'), fieldPath: `${fieldPath}.${field}`, activityId: record.id, elementId: record.elementId });
    });
    if (model && record.elementId && !nodeIds.has(record.elementId)) {
      pushDiagnostic(diagnostics, { code: 'unknown-element', level: 'error', message: i18n.t('runtime.diagnostics.unknownElement'), fieldPath: `${fieldPath}.elementId`, activityId: record.id, elementId: record.elementId });
    }
  });

  runtime.actions.forEach((action, index) => {
    const fieldPath = `actions[${index}]`;
    if (actionIds.has(action.id)) pushDiagnostic(diagnostics, { code: 'duplicate-action-id', level: 'error', message: i18n.t('runtime.diagnostics.duplicateActionId'), fieldPath, actionId: action.id, elementId: action.elementId });
    actionIds.add(action.id);
    if (action.activityId && !activityIds.has(action.activityId) && !String(action.id).startsWith('legacy-')) {
      pushDiagnostic(diagnostics, { code: 'unknown-activity', level: 'error', message: i18n.t('runtime.diagnostics.unknownActivity'), fieldPath: `${fieldPath}.activityId`, actionId: action.id, activityId: action.activityId, elementId: action.elementId });
    }
    const record = runtime.activities.find((item) => item.id && item.id === action.activityId);
    if (record && ((action.elementId && record.elementId !== action.elementId) || (action.visitId && record.visitId && record.visitId !== action.visitId))) {
      pushDiagnostic(diagnostics, { code: 'action-identity-mismatch', level: 'error', message: i18n.t('runtime.diagnostics.actionIdentityMismatch'), fieldPath, actionId: action.id, activityId: action.activityId, elementId: action.elementId, visitId: action.visitId });
    }
    const parsed = parseRuntimeInstant(action.occurredAt);
    if (parsed.kind === 'invalid') pushDiagnostic(diagnostics, { code: 'invalid-time', level: 'warning', message: i18n.t('runtime.diagnostics.actionInvalidTime'), fieldPath: `${fieldPath}.occurredAt`, actionId: action.id });
    else if (parsed.kind === 'naive') pushDiagnostic(diagnostics, { code: 'naive-time', level: 'info', message: i18n.t('runtime.diagnostics.actionNaiveTime'), fieldPath: `${fieldPath}.occurredAt`, actionId: action.id });
    else if (parsed.kind === 'missing' && !String(action.id).startsWith('legacy-')) {
      pushDiagnostic(diagnostics, { code: 'missing-time', level: 'warning', message: i18n.t('runtime.diagnostics.actionMissingTime'), fieldPath: `${fieldPath}.occurredAt`, actionId: action.id });
    }
  });

  runtime.transitions.forEach((transition, index) => {
    const fieldPath = `transitions[${index}]`;
    const id = transition.id || `runtime-transition-${index + 1}`;
    if (transitionIds.has(id)) pushDiagnostic(diagnostics, { code: 'duplicate-transition-id', level: 'error', message: i18n.t('runtime.diagnostics.duplicateTransitionId'), fieldPath, transitionId: id });
    transitionIds.add(id);
    if (transition.sourceActivityId && !activityIds.has(transition.sourceActivityId)) {
      pushDiagnostic(diagnostics, { code: 'unknown-activity', level: 'error', message: i18n.t('runtime.diagnostics.transitionUnknownActivity'), fieldPath: `${fieldPath}.sourceActivityId`, transitionId: id, activityId: transition.sourceActivityId, elementId: transition.sourceElementId });
    }
    if (transition.actionId && !actionIds.has(transition.actionId) && !String(transition.actionId).startsWith('legacy-')) {
      pushDiagnostic(diagnostics, { code: 'unknown-action', level: 'error', message: i18n.t('runtime.diagnostics.transitionUnknownAction'), fieldPath: `${fieldPath}.actionId`, transitionId: id, actionId: transition.actionId });
    }
    if (model && transition.sourceElementId && !nodeIds.has(transition.sourceElementId)) {
      pushDiagnostic(diagnostics, { code: 'unknown-element', level: 'error', message: i18n.t('runtime.diagnostics.transitionUnknownSource'), fieldPath: `${fieldPath}.sourceElementId`, transitionId: id, elementId: transition.sourceElementId });
    }
    if (model && transition.targetElementId && !nodeIds.has(transition.targetElementId)) {
      pushDiagnostic(diagnostics, { code: 'unknown-element', level: 'error', message: i18n.t('runtime.diagnostics.transitionUnknownTarget'), fieldPath: `${fieldPath}.targetElementId`, transitionId: id, elementId: transition.targetElementId });
    }
    const parsed = parseRuntimeInstant(transition.occurredAt || transition.time);
    if ((transition.occurredAt || transition.time) && parsed.kind === 'invalid') {
      pushDiagnostic(diagnostics, { code: 'invalid-time', level: 'warning', message: i18n.t('runtime.diagnostics.transitionInvalidTime'), fieldPath: `${fieldPath}.occurredAt`, transitionId: id });
    } else if (parsed.kind === 'naive') {
      pushDiagnostic(diagnostics, { code: 'naive-time', level: 'info', message: i18n.t('runtime.diagnostics.transitionNaiveTime'), fieldPath: `${fieldPath}.occurredAt`, transitionId: id });
    }
  });

  runtime.edgeVisits.forEach((visit, index) => {
    if (visit.id) {
      if (edgeVisitIds.has(visit.id)) pushDiagnostic(diagnostics, { code: 'duplicate-edge-visit-id', level: 'error', message: i18n.t('runtime.diagnostics.duplicateEdgeVisitId'), fieldPath: `edgeVisits[${index}]`, edgeId: visit.edgeId });
      edgeVisitIds.add(visit.id);
    }
    if (model && visit.edgeId && !edgeIds.has(visit.edgeId)) {
      pushDiagnostic(diagnostics, { code: 'unknown-edge', level: 'error', message: i18n.t('runtime.diagnostics.unknownEdge'), fieldPath: `edgeVisits[${index}].edgeId`, edgeId: visit.edgeId });
    }
  });
}

function resolveInvalidatedElements(transition, { activities, model, diagnostics, i18n = DEFAULT_I18N }) {
  const legacy = Array.isArray(transition.invalidatedActivityIds) ? transition.invalidatedActivityIds.map(String) : null;
  const next = Array.isArray(transition.invalidatedElementIds) ? transition.invalidatedElementIds.map(String) : null;
  const activityIds = new Set(activities.map((record) => record.id).filter(Boolean));
  const nodeIds = new Set((model?.nodes || []).map((node) => node.id));
  const warnIds = (ids, field) => {
    ids.forEach((id) => {
      if (activityIds.has(id) && !nodeIds.has(id)) {
        pushDiagnostic(diagnostics, {
          code: 'invalidation-work-item-id',
          level: 'warning',
          message: i18n.t('runtime.diagnostics.invalidationWorkItemId'),
          fieldPath: `transitions.${transition.id}.${field}`,
          transitionId: transition.id,
          activityId: id,
        });
      } else if (model && !nodeIds.has(id)) {
        pushDiagnostic(diagnostics, {
          code: 'unknown-element',
          level: 'error',
          message: i18n.t('runtime.diagnostics.invalidationUnknownElement'),
          fieldPath: `transitions.${transition.id}.${field}`,
          transitionId: transition.id,
          elementId: id,
        });
      }
    });
  };
  if (legacy && next) {
    const same = legacy.length === next.length && [...legacy].sort().every((id, index) => id === [...next].sort()[index]);
    if (!same) {
      pushDiagnostic(diagnostics, {
        code: 'invalidation-field-conflict',
        level: 'warning',
        message: i18n.t('runtime.diagnostics.invalidationFieldConflict'),
        fieldPath: `transitions.${transition.id}.invalidatedElementIds`,
        transitionId: transition.id,
      });
    }
    warnIds(next, 'invalidatedElementIds');
    return [...next];
  }
  const resolved = [...(next || legacy || [])];
  warnIds(resolved, next ? 'invalidatedElementIds' : 'invalidatedActivityIds');
  return resolved;
}

function inferInvalidatedPath(model, runtime, transition, i18n = DEFAULT_I18N) {
  const source = model?.nodes?.find((node) => node.id === transition.sourceElementId);
  const target = model?.nodes?.find((node) => node.id === transition.targetElementId);
  if (!source || !target) return { activityIds: [], edgeIds: [], issues: [i18n.t('runtime.invalidationIssues.missingEndpoints')] };
  const rootScope = model.id;
  if ((source.scopeId || rootScope) !== (target.scopeId || rootScope)) return { activityIds: [], edgeIds: [], issues: [i18n.t('runtime.invalidationIssues.crossScope')] };
  const visited = new Set(runtime.visitedEdges);
  const edges = (model.edges || []).filter((edge) => visited.has(edge.id) && (edge.scopeId || rootScope) === (source.scopeId || rootScope));
  const outgoing = new Map();
  for (const edge of edges) {
    if (!outgoing.has(edge.source)) outgoing.set(edge.source, []);
    outgoing.get(edge.source).push(edge);
  }
  const paths = [];
  const walk = (nodeId, nodeIds, edgeIds) => {
    if (paths.length > 1 || nodeIds.length > (model.nodes?.length || 0) + 1) return;
    if (nodeId === source.id) {
      paths.push({ nodeIds, edgeIds });
      return;
    }
    for (const edge of outgoing.get(nodeId) || []) {
      if (nodeIds.includes(edge.target)) continue;
      walk(edge.target, [...nodeIds, edge.target], [...edgeIds, edge.id]);
    }
  };
  walk(target.id, [target.id], []);
  if (paths.length !== 1) {
    return {
      activityIds: [], edgeIds: [],
      issues: [paths.length ? i18n.t('runtime.invalidationIssues.multipleCandidatePaths') : i18n.t('runtime.invalidationIssues.pathNotFound')],
    };
  }
  return { activityIds: paths[0].nodeIds.slice(1), edgeIds: paths[0].edgeIds, issues: [] };
}

export function normalizeRuntime(snapshot = {}, options = {}) {
  snapshot = snapshot || {};
  const diagnostics = options.diagnostics || null;
  const activities = Array.isArray(snapshot.activities)
    ? snapshot.activities.map((record) => ({ ...record, participant: normalizeParticipant(record) || undefined }))
    : [];
  const explicitActions = Array.isArray(snapshot.actions)
    ? snapshot.actions.map(normalizeApprovalAction)
    : [];
  const actions = [...explicitActions];
  const explicitActivityIds = new Set(explicitActions.map((action) => action.activityId).filter(Boolean));
  activities.forEach((record, index) => {
    if (record.id && explicitActivityIds.has(record.id)) return;
    const action = legacyActionForRecord(record, index);
    if (action) actions.push(action);
  });
  const transitions = Array.isArray(snapshot.transitions)
    ? snapshot.transitions.map((transition, index) => ({ id: transition.id || `runtime-transition-${index + 1}`, type: transition.type || 'forward', ...transition }))
    : [];
  transitions.forEach((transition, index) => {
    if (transition.actionId && actions.some((action) => action.id === transition.actionId)) return;
    if (!['reject', 'return', 'skip'].includes(transition.type)) return;
    const comment = String(transition.comment || '').trim();
    const sourceRecord = activities.find((record) => record.id === transition.sourceActivityId);
    const reusable = actions.find((action) => action.activityId && action.activityId === transition.sourceActivityId
      && action.type === transition.type && (!comment || actionText(action) === comment));
    if (reusable) {
      transition.actionId = reusable.id;
      return;
    }
    const action = normalizeApprovalAction({
      id: `legacy-transition-action:${transition.id}`,
      type: transition.type,
      activityId: transition.sourceActivityId,
      elementId: transition.sourceElementId,
      visitId: sourceRecord?.visitId || sourceRecord?.multiInstanceId || sourceRecord?.id || `transition:${transition.id}`,
      actor: transition.operator ? { name: String(transition.operator) } : undefined,
      occurredAt: transition.occurredAt || transition.time || '',
      targetElementId: transition.targetElementId,
      content: comment ? { plainText: comment } : undefined,
    }, activities.length + actions.length + index);
    actions.push(action);
    transition.actionId = action.id;
  });
  const edgeVisits = Array.isArray(snapshot.edgeVisits)
    ? snapshot.edgeVisits.map((visit, index) => ({ id: visit.id || `runtime-edge-visit-${index + 1}`, status: visit.status || 'effective', ...visit }))
    : [];
  const orderedActions = actions
    .map((action, index) => ({ action, index }))
    .sort((left, right) => compareRuntimeOrder(
      { instant: runtimeOrder(left.action), index: left.index },
      { instant: runtimeOrder(right.action), index: right.index },
    ))
    .map(({ action }) => action);
  const normalized = {
    ...snapshot,
    processInstanceId: snapshot.processInstanceId || '',
    status: snapshot.status || 'running',
    activities,
    actions: orderedActions,
    visitedEdges: Array.isArray(snapshot.visitedEdges) ? [...snapshot.visitedEdges] : [],
    transitions,
    edgeVisits,
  };
  if (diagnostics) collectIdentityDiagnostics(normalized, { model: options.model, diagnostics, i18n: resolveI18n(options) });
  return normalized;
}

export function activityState(runtime, elementId, options = {}) {
  if (!runtime) return { status: 'idle', records: [], latestRecords: [], visits: [], effectiveVisits: [] };
  const records = runtime.activities.filter((item) => item.elementId === elementId);
  const visits = markEffectiveVisits(groupVisits(records), {
    elementId,
    transitions: runtime.transitions || [],
    diagnostics: options.diagnostics || null,
    i18n: resolveI18n(options),
  });
  const effectiveVisits = visits.filter((visit) => visit.effective);
  const latestRecords = (effectiveVisits.at(-1) || visits.at(-1))?.records || [];
  return {
    status: resolveEffectiveStatus(effectiveVisits.length ? effectiveVisits : visits),
    records,
    latestRecords,
    visits,
    effectiveVisits,
  };
}

export function inspectRuntime(snapshot, options = {}) {
  const diagnostics = [];
  const presentation = createRuntimePresentation({
    model: options.model || { id: '', nodes: [], edges: [] },
    runtime: snapshot,
    appearance: options.appearance || null,
    diagnostics,
    i18n: resolveI18n(options),
  });
  return { runtime: presentation.runtime, diagnostics: presentation.diagnostics };
}

export function createRuntimePresentation({ model, runtime, appearance = null, diagnostics = null, i18n = null, locale, messages } = {}) {
  const translator = i18n || locale !== undefined || messages !== undefined
    ? resolveI18n({ i18n, locale, messages })
    : resolveI18n(appearance?.i18n);
  const collected = diagnostics || [];
  const normalized = normalizeRuntime(runtime, { diagnostics: collected, model, i18n: translator });
  const nodes = new Map((model?.nodes || []).map((node) => [node.id, node]));
  const activityStates = new Map((model?.nodes || []).map((node) => [node.id, activityState(normalized, node.id, { diagnostics: collected, i18n: translator })]));
  const nodePresentations = new Map();
  const actionPresentations = normalized.actions.map((action, index) => {
    const assets = action.content.assets || [];
    const referenced = (action.content.blocks || []).filter((block) => ['image', 'file'].includes(block.type));
    const imageIds = new Set(referenced.filter((block) => block.type === 'image').map((block) => block.assetId));
    const fileIds = new Set(referenced.filter((block) => block.type === 'file').map((block) => block.assetId));
    const images = assets.filter((asset) => imageIds.has(asset.id) || (!referenced.length && asset.mediaType.startsWith('image/')));
    const files = assets.filter((asset) => fileIds.has(asset.id) || (!referenced.length && !asset.mediaType.startsWith('image/')));
    const baseAction = {
      ...action,
      explicitLabel: action.label || null,
      label: approvalActionLabel(action, translator),
      plainText: action.content.plainText || '',
      images,
      files,
      imageCount: images.length,
      fileCount: files.length,
      assetCount: images.length + files.length,
      order: runtimeOrder(action) ?? index,
    };
    const resolvedAppearance = appearance?.resolveAction?.(baseAction);
    return resolvedAppearance
      ? { ...baseAction, label: resolvedAppearance.label, iconId: resolvedAppearance.iconId, tone: resolvedAppearance.tone }
      : baseAction;
  });
  const actionMap = new Map(actionPresentations.map((action) => [action.id, action]));
  const rawTransitions = normalized.transitions
    .map((transition, index) => ({ ...transition, order: transitionOrder(transition) ?? index }))
    .sort((left, right) => compareRuntimeOrder(
      { instant: transitionOrder(left), index: left.order },
      { instant: transitionOrder(right), index: right.order },
    ));
  const transitionPresentations = rawTransitions.map((transition) => {
    const targetName = nodes.get(transition.targetElementId)?.name || transition.targetElementId || '';
    const transitionKey = transition.type === 'reject' ? 'reject' : transition.type === 'return' ? 'return' : transition.type === 'skip' ? 'skip' : 'forward';
    const targetState = activityStates.get(transition.targetElementId);
    const targetRecordsAfter = (targetState?.records || []).filter((record) => isAfter(recordOrder(record), transition.order));
    const targetStatusAfter = resolveVisitStatus(groupVisits(targetRecordsAfter).at(-1)?.records || []);
    const state = transition.state || (ABNORMAL_TRANSITION_TYPES.has(transition.type)
      ? (targetRecordsAfter.length && targetStatusAfter !== 'active' ? 'resolved' : 'active')
      : 'resolved');
    const hasExplicitInvalidation = Array.isArray(transition.invalidatedElementIds) || Array.isArray(transition.invalidatedActivityIds) || Array.isArray(transition.invalidatedEdgeIds);
    const invalidation = hasExplicitInvalidation
      ? {
        activityIds: resolveInvalidatedElements(transition, { activities: normalized.activities, model, diagnostics: collected, i18n: translator }),
        edgeIds: [...(transition.invalidatedEdgeIds || [])],
        issues: [],
      }
      : ABNORMAL_TRANSITION_TYPES.has(transition.type)
        ? inferInvalidatedPath(model, normalized, transition, translator)
        : { activityIds: [], edgeIds: [], issues: [] };
    return {
      ...transition,
      action: actionMap.get(transition.actionId) || null,
      sourceName: nodes.get(transition.sourceElementId)?.name || transition.sourceElementId || '',
      targetName,
      label: targetName
        ? translator.t(`runtime.transitions.${transitionKey}To`, { target: targetName })
        : translator.t(`runtime.transitions.${transitionKey}Prefix`),
      state,
      visible: ABNORMAL_TRANSITION_TYPES.has(transition.type) && state === 'active',
      resolvedAt: transition.resolvedAt || (state === 'resolved' ? targetRecordsAfter.map((record) => record.endTime).filter(Boolean).at(-1) : undefined),
      invalidatedElementIds: invalidation.activityIds,
      invalidatedActivityIds: invalidation.activityIds,
      invalidatedEdgeIds: invalidation.edgeIds,
      issues: invalidation.issues,
    };
  });
  const latestAbnormal = [...transitionPresentations].reverse().find((item) => ABNORMAL_TRANSITION_TYPES.has(item.type));
  transitionPresentations.forEach((transition) => { transition.latest = transition === latestAbnormal; });

  const invalidatedNodes = new Map();
  const invalidatedEdges = new Map();
  const hasActivityAfter = (elementId, transition) => (activityStates.get(elementId)?.records || [])
    .some((record) => isAfter(recordOrder(record), transition.order));
  const hasEdgeVisitAfter = (edgeId, transition) => {
    const edgeVisits = normalized.edgeVisits.filter((visit) => visit.edgeId === edgeId);
    if (edgeVisits.length) return edgeVisits.some((visit) => visit.status !== 'superseded' && isAfter(edgeVisitOrder(visit), transition.order));
    const edge = model?.edges?.find((item) => item.id === edgeId);
    return edge ? hasActivityAfter(edge.target, transition) : false;
  };
  for (const transition of transitionPresentations.filter((item) => ABNORMAL_TRANSITION_TYPES.has(item.type))) {
    for (const elementId of transition.invalidatedActivityIds) {
      const state = activityStates.get(elementId);
      const concurrent = (state?.effectiveVisits || []).length > 1;
      if (concurrent) {
        pushDiagnostic(collected, {
          code: 'element-invalidation-with-concurrent-visits',
          level: 'warning',
          message: translator.t('runtime.diagnostics.elementInvalidationConcurrentVisits'),
          fieldPath: `transitions.${transition.id}.invalidatedElementIds`,
          transitionId: transition.id,
          elementId,
        });
        const endedBefore = (state?.visits || []).filter((visit) => {
          const ended = visit.records.map((record) => recordOrder(record)).filter((value) => value != null);
          const last = ended.length ? Math.max(...ended) : null;
          return last != null && last <= transition.order;
        });
        if (endedBefore.length && endedBefore.length < (state?.visits || []).length && !hasActivityAfter(elementId, transition)) {
          invalidatedNodes.set(elementId, transition);
        }
        continue;
      }
      if (!hasActivityAfter(elementId, transition)) invalidatedNodes.set(elementId, transition);
    }
    for (const edgeId of transition.invalidatedEdgeIds) if (!hasEdgeVisitAfter(edgeId, transition)) invalidatedEdges.set(edgeId, transition);
  }

  const listSeparator = translator.t('common.listSeparator');
  for (const node of model?.nodes || []) {
    const state = activityStates.get(node.id);
    const actions = actionPresentations.filter((action) => action.elementId === node.id);
    const visits = state.visits.map((visit) => {
      const visitActions = actions.filter((action) => action.visitId === visit.id);
      return { ...visit, actions: visitActions, ...summarizeApprovalActions(visitActions, translator) };
    });
    const effectiveVisits = visits.filter((visit) => visit.effective);
    const latestVisit = effectiveVisits.at(-1) || visits.at(-1) || null;
    const latestRecords = latestVisit?.records || [];
    const currentRecords = effectiveVisits.flatMap((visit) => visit.records);
    const currentActions = effectiveVisits.flatMap((visit) => visit.actions);
    const participants = uniqueParticipants(currentRecords.length ? currentRecords : latestRecords);
    const approvalMode = latestRecords.find((item) => item.approvalMode)?.approvalMode || null;
    const multiInstanceMode = latestRecords.find((item) => item.multiInstanceMode)?.multiInstanceMode || null;
    const declaredTotal = latestRecords.reduce((max, item) => Math.max(max, Number(item.totalInstances) || 0), 0);
    const total = Math.max(declaredTotal, latestRecords.length, uniqueParticipants(latestRecords).length);
    const completed = latestRecords.filter((item) => item.status === 'completed').length;
    const required = latestRecords.reduce((max, item) => Math.max(max, Number(item.requiredInstances) || 0), 0) || (approvalMode === 'any' ? 1 : total);
    const inboundReentry = transitionPresentations.some((item) => ABNORMAL_TRANSITION_TYPES.has(item.type) && item.targetElementId === node.id);
    const latestSourceRejection = [...transitionPresentations].reverse().find((item) => item.type === 'reject' && item.sourceElementId === node.id);
    const rejectionSource = latestRecords.some((item) => item.outcome === 'rejected')
      || (latestSourceRejection && (!latestVisit || (latestSourceRejection.order ?? 0) >= (recordOrder(latestRecords.at(-1) || {}) ?? 0)));
    const skipped = !state.records.length && transitionPresentations.some((item) => item.type === 'skip' && item.targetElementId === node.id);
    let status = skipped ? 'skipped' : state.status;
    if (rejectionSource && status === 'completed' && effectiveVisits.length <= 1) status = 'rejected';
    const isReentry = inboundReentry && Boolean(latestVisit) && (latestVisit.round > 1 || status === 'active');
    const superseded = invalidatedNodes.has(node.id);
    const pathStatus = superseded || status === 'rejected' ? 'idle' : status;

    let statusLabel = baseStatusLabel(status, translator);
    const activeVisitCount = effectiveVisits.filter((visit) => resolveVisitStatus(visit.records) === 'active').length;
    if (effectiveVisits.length > 1 && activeVisitCount) {
      statusLabel = activeVisitCount === effectiveVisits.length
        ? translator.t('runtime.status.activeVisits', { active: activeVisitCount })
        : translator.t('runtime.status.activeVisitsOfTotal', { active: activeVisitCount, total: effectiveVisits.length });
    } else if (isReentry && status === 'active') statusLabel = translator.t('runtime.status.reentry');
    else if (status === 'active' || status === 'completed') {
      if (approvalMode === 'all') {
        statusLabel = translator.t(
          multiInstanceMode === 'sequential' ? 'runtime.status.sequentialCountersign' : 'runtime.status.countersign',
          { completed, total: total || required },
        );
      } else if (approvalMode === 'any') statusLabel = translator.t('runtime.status.orSign', { completed, total: total || required });
      else if (participants.length > 1 && effectiveVisits.length <= 1) statusLabel = translator.t('runtime.status.multiApproval', { completed, total });
    }

    let summary = participantSummary(participants, translator);
    const isApprovalTask = ['userTask', 'callActivity'].includes(node.type);
    const isAutomatedTask = ['serviceTask', 'scriptTask', 'businessRuleTask', 'sendTask', 'receiveTask'].includes(node.type);
    if (!summary && isApprovalTask) {
      if (status === 'active') summary = candidateSummary(node, translator) || translator.t('runtime.summary.pendingAssignee');
      else if (status === 'skipped') summary = translator.t('runtime.summary.branchSkipped');
      else if (!state.records.length) {
        summary = TERMINAL_PROCESS_STATUSES.has(normalized.status)
          ? translator.t('runtime.summary.notVisited')
          : translator.t('runtime.summary.notReachedYet');
      }
    } else if (!summary && isAutomatedTask) {
      summary = status === 'active'
        ? translator.t('runtime.summary.automatedActive')
        : status === 'completed'
          ? translator.t('runtime.summary.automatedCompleted')
          : status === 'failed'
            ? translator.t('runtime.summary.automatedFailed')
            : status === 'skipped'
              ? translator.t('runtime.summary.branchSkipped')
              : translator.t('runtime.summary.automatedWaiting');
    }

    const relatedTransitions = transitionPresentations.filter((item) => item.sourceElementId === node.id || item.targetElementId === node.id);
    const currentSummary = summarizeApprovalActions(currentActions, translator);
    const historySummary = summarizeApprovalActions(actions, translator);
    nodePresentations.set(node.id, {
      elementId: node.id, status, pathStatus, superseded, statusLabel, summary, fullSummary: participants.map((item) => item.name).join(listSeparator) || summary,
      participants, approvalMode, multiInstanceMode, completed, total, required, round: latestVisit?.round || 0,
      records: state.records, latestRecords, visits, effectiveVisits, transitions: relatedTransitions, actions,
      ...currentSummary,
      latestNonEmptyComment: historySummary.latestNonEmptyComment,
      isReentry,
      hasDetails: Boolean(state.records.length || actions.length || relatedTransitions.length),
    });
  }

  const frozenDiagnostics = Object.freeze(collected.slice());
  const emptyNode = (elementId) => ({
    elementId, status: 'idle', pathStatus: 'idle', superseded: false, statusLabel: translator.t('runtime.status.idle'), summary: '', fullSummary: '', participants: [], approvalMode: null,
    multiInstanceMode: null, completed: 0, total: 0, required: 0, round: 0, records: [], latestRecords: [], visits: [], effectiveVisits: [], transitions: [], actions: [], latestAction: null,
    latestNonEmptyComment: null, actionText: '', actionSummary: '', imageCount: 0, fileCount: 0, assetCount: 0, isReentry: false, hasDetails: false,
  });

  return {
    runtime: normalized,
    diagnostics: frozenDiagnostics,
    getNode(elementId) { return nodePresentations.get(elementId) || emptyNode(elementId); },
    getEdge(edgeId) {
      const edgeVisits = normalized.edgeVisits.filter((visit) => visit.edgeId === edgeId);
      const latestVisit = edgeVisits
        .map((visit, index) => ({ visit, index, instant: edgeVisitOrder(visit) }))
        .sort((left, right) => compareRuntimeOrder(left, right))
        .at(-1)?.visit;
      const visited = normalized.visitedEdges.includes(edgeId) || edgeVisits.length > 0;
      const superseded = invalidatedEdges.has(edgeId) || latestVisit?.status === 'superseded';
      const status = !visited || superseded ? 'idle' : 'completed';
      return { edgeId, status, visited, historicallyVisited: visited, superseded };
    },
    getAction(actionId) { return actionMap.get(actionId) || null; },
    getActions(elementId = null) { return elementId ? actionPresentations.filter((action) => action.elementId === elementId) : [...actionPresentations]; },
    getTransition(transitionId) { return transitionPresentations.find((item) => item.id === transitionId) || null; },
    getTransitions() { return transitionPresentations; },
  };
}

export function demoRuntime() {
  return normalizeRuntime({
    processInstanceId: 'PI-DEMO-20260824-001',
    status: 'running',
    visitedEdges: ['Flow_Start_Submit', 'Flow_Submit_Manager', 'Flow_Manager_Gateway', 'Flow_To_Director'],
    edgeVisits: [
      { id: 'edge-start-submit-1', edgeId: 'Flow_Start_Submit', occurredAt: '2026-08-24 09:00' },
      { id: 'edge-submit-manager-1', edgeId: 'Flow_Submit_Manager', occurredAt: '2026-08-24 09:08' },
      { id: 'edge-manager-gateway-1', edgeId: 'Flow_Manager_Gateway', occurredAt: '2026-08-24 10:12' },
      { id: 'edge-gateway-director-1', edgeId: 'Flow_To_Director', occurredAt: '2026-08-24 10:12' },
    ],
    activities: [
      { id: 'act-start-1', elementId: 'StartEvent_1', visitId: 'visit-start-1', status: 'completed', startTime: '2026-08-24 09:00', endTime: '2026-08-24 09:00' },
      { id: 'act-submit-1', elementId: 'UserTask_Submit', visitId: 'visit-submit-1', status: 'completed', assignee: '张三', startTime: '2026-08-24 09:00', endTime: '2026-08-24 09:08', outcome: 'submitted', comment: '采购申请已提交。' },
      { id: 'act-manager-1', elementId: 'UserTask_Manager', visitId: 'visit-manager-1', status: 'completed', assignee: '李经理', startTime: '2026-08-24 09:08', endTime: '2026-08-24 10:12', outcome: 'approved', comment: '资料完整，同意提交总经理审批。' },
      { id: 'act-gateway-1', elementId: 'Gateway_Amount', visitId: 'visit-gateway-1', status: 'completed', startTime: '2026-08-24 10:12', endTime: '2026-08-24 10:12' },
      { id: 'act-director-1', elementId: 'UserTask_Director', visitId: 'visit-director-1', status: 'completed', assignee: '王总', startTime: '2026-08-24 10:12', endTime: '2026-08-24 10:30', outcome: 'rejected', comment: '采购金额说明不完整，请补充后重新提交。' },
      { id: 'act-manager-2', elementId: 'UserTask_Manager', visitId: 'visit-manager-2', status: 'active', assignee: '李经理', startTime: '2026-08-24 10:31', outcome: 'pending' },
    ],
    actions: [
      {
        id: 'action-submit-1', type: 'submit', activityId: 'act-submit-1', elementId: 'UserTask_Submit', visitId: 'visit-submit-1',
        actor: { id: 'user-zhang', name: '张三' }, occurredAt: '2026-08-24 09:08',
        content: { plainText: '采购申请已提交。' },
      },
      {
        id: 'action-manager-add-sign-1', type: 'add-sign', activityId: 'act-manager-1', elementId: 'UserTask_Manager', visitId: 'visit-manager-1',
        actor: { id: 'user-manager-li', name: '李经理' }, targets: [{ id: 'user-supervisor-wang', name: '王主管' }], occurredAt: '2026-08-24 09:36',
        content: { plainText: '采购金额较大，请协同核验报价材料。' },
      },
      {
        id: 'action-manager-approve-1', type: 'approve', activityId: 'act-manager-1', elementId: 'UserTask_Manager', visitId: 'visit-manager-1',
        actor: { id: 'user-manager-li', name: '李经理' }, occurredAt: '2026-08-24 10:12',
        content: {
          plainText: '资料完整，同意提交总经理审批。',
          blocks: [
            { type: 'paragraph', text: '资料完整，同意提交总经理审批。现场报价单和采购核验清单见附件。' },
            { type: 'image', assetId: 'asset-quotation-image', alt: '现场报价单预览' },
            { type: 'file', assetId: 'asset-purchase-checklist' },
          ],
          assets: [
            { id: 'asset-quotation-image', name: '现场报价单.svg', mediaType: 'image/svg+xml', size: 2861, width: 960, height: 600 },
            { id: 'asset-purchase-checklist', name: '采购核验清单.txt', mediaType: 'text/plain', size: 248 },
          ],
        },
      },
      {
        id: 'action-director-reject-1', type: 'reject', activityId: 'act-director-1', elementId: 'UserTask_Director', visitId: 'visit-director-1',
        actor: { id: 'user-director-wang', name: '王总' }, occurredAt: '2026-08-24 10:30', targetElementId: 'UserTask_Manager',
        content: { plainText: '采购金额说明不完整，请补充后重新提交。' },
      },
      {
        id: 'action-manager-transfer-2', type: 'transfer', activityId: 'act-manager-2', elementId: 'UserTask_Manager', visitId: 'visit-manager-2',
        actor: { id: 'user-manager-li', name: '李经理' }, targets: [{ id: 'user-supervisor-wang', name: '王主管' }], occurredAt: '2026-08-24 10:34',
        content: { plainText: '材料补充由王主管继续跟进。' },
      },
    ],
    transitions: [{
      id: 'transition-reject-director-manager',
      type: 'reject',
      sourceActivityId: 'act-director-1',
      sourceElementId: 'UserTask_Director',
      targetElementId: 'UserTask_Manager',
      operator: '王总',
      occurredAt: '2026-08-24 10:30',
      actionId: 'action-director-reject-1',
      comment: '采购金额说明不完整，请补充后重新提交。',
      invalidatedActivityIds: ['Gateway_Amount', 'UserTask_Director'],
      invalidatedEdgeIds: ['Flow_Manager_Gateway', 'Flow_To_Director'],
    }],
  });
}
