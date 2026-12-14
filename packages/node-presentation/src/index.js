import { NODE_DEFINITIONS, isStarterTask } from '../../core/src/index.js';
import { resolveI18n } from '../../i18n/src/index.js';

const VALID_BADGE_TONES = new Set(['primary', 'success', 'warning', 'danger', 'info', 'neutral']);
const VALID_BADGE_PLACEMENTS = new Set(['top-right', 'top-left', 'bottom-right', 'bottom-left']);
const VALID_BADGE_KINDS = new Set(['dot', 'count', 'pill', 'icon']);

function resolverError(kind, id, reason) {
  const targetId = id || '<unknown>';
  const detail = reason instanceof Error ? reason.message : String(reason);
  const error = new Error(`${kind} resolver failed for "${targetId}": ${detail}`);
  if (reason instanceof Error) error.cause = reason;
  return error;
}

export function resolveDefaultNodeSubtitle(node, options = null) {
  const i18n = resolveI18n(options);
  const properties = node?.properties || {};
  if (isStarterTask(node, options?.model || null, {
    detectFromTopology: options?.detectFromTopology !== false,
    enabled: options?.starterEnabled !== false,
  })) {
    const customAssignee = properties.assignee && properties.assignee !== '${initiator}' ? properties.assignee : '';
    return customAssignee || properties.candidateGroups || properties.candidateUsers || i18n.t('canvas.defaultSubtitles.starterTask');
  }
  if (node?.type === 'userTask') return properties.assignee || properties.candidateGroups || properties.candidateUsers || i18n.t('canvas.defaultSubtitles.userTask');
  if (['serviceTask', 'sendTask', 'businessRuleTask'].includes(node?.type)) return properties.implementation || i18n.t('canvas.defaultSubtitles.serviceTask');
  if (node?.type === 'scriptTask') return properties.scriptFormat || 'Script';
  if (node?.type === 'callActivity') return properties.calledElement || i18n.t('canvas.defaultSubtitles.callActivity');
  if (node?.type === 'receiveTask') return i18n.t('canvas.defaultSubtitles.receiveTask');
  if (node?.type === 'manualTask') return i18n.t('canvas.defaultSubtitles.manualTask');
  if (node?.type === 'subProcess') return i18n.t('canvas.defaultSubtitles.subProcess');
  if (node?.type === 'eventSubProcess') return i18n.t('canvas.defaultSubtitles.eventSubProcess');
  if (node?.type === 'transaction') return i18n.t('canvas.defaultSubtitles.transaction');
  return node?.bpmnType?.replace('bpmn:', '') || '';
}

export function supportsNodeSubtitle(definition) {
  return definition?.kind === 'task' || definition?.kind === 'container';
}

export function resolveNodeSubtitle({ node, definition, model, mode, surface, resolver, i18n = null, locale, messages, detectFromTopology = true, starterEnabled = true }) {
  const defaultSubtitle = resolveDefaultNodeSubtitle(node, { i18n, locale, messages, model, detectFromTopology, starterEnabled });
  if (typeof resolver !== 'function') return defaultSubtitle;

  let result;
  try {
    result = resolver(Object.freeze({
      node,
      definition,
      model,
      mode,
      surface,
      defaultSubtitle,
    }));
  } catch (error) {
    throw resolverError('Node subtitle', node?.id, error);
  }

  if (result === undefined) return defaultSubtitle;
  if (result === null || typeof result === 'string') return result;
  if (result && typeof result.then === 'function') {
    throw resolverError('Node subtitle', node?.id, 'Promise results are not supported; return a string, null, or undefined.');
  }
  throw resolverError('Node subtitle', node?.id, `invalid result type "${typeof result}"; return a string, null, or undefined.`);
}

/**
 * Resolves the standard BPMN 2.0 sequence flow start marker:
 * - 'default' ('/' diagonal slash) when edge.isDefault is true
 * - 'condition' ('◇' diamond) when edge.condition is non-empty from an activity or gateway
 * - null otherwise
 */
export function resolveEdgeStartMarker(edge, model = null) {
  if (!edge || (edge.type || 'sequenceFlow') !== 'sequenceFlow') return null;
  if (edge.isDefault === true) return 'default';
  if (String(edge.condition || '').trim()) {
    const sourceNode = model?.nodes?.find((candidate) => candidate.id === edge.source) || null;
    const sourceKind = sourceNode ? NODE_DEFINITIONS[sourceNode.type]?.kind : null;
    if (!sourceNode || ['task', 'container', 'gateway'].includes(sourceKind)) return 'condition';
  }
  return null;
}

export function resolveEdgeLabel({ edge, model, mode, surface, resolver, i18n = null, locale, messages }) {
  const defaultLabel = typeof edge?.name === 'string' ? edge.name : '';
  if (typeof resolver !== 'function') return defaultLabel;

  const sourceNode = model?.nodes?.find((candidate) => candidate.id === edge?.source) || null;
  const targetNode = model?.nodes?.find((candidate) => candidate.id === edge?.target) || null;
  const translator = resolveI18n({ i18n, locale, messages });
  let result;
  try {
    result = resolver(edge, Object.freeze({
      edge,
      model,
      mode,
      surface,
      defaultLabel,
      sourceNode,
      targetNode,
      i18n: translator,
    }));
  } catch (error) {
    throw resolverError('Edge label', edge?.id, error);
  }

  if (result === undefined) return defaultLabel;
  if (result === null || typeof result === 'string') return result;
  if (result && typeof result.then === 'function') {
    throw resolverError('Edge label', edge?.id, 'Promise results are not supported; return a string, null, or undefined.');
  }
  throw resolverError('Edge label', edge?.id, `invalid result type "${typeof result}"; return a string, null, or undefined.`);
}

function normalizeBadgeTone(value, fallback = 'neutral') {
  if (value === 'error') return 'danger';
  return VALID_BADGE_TONES.has(value) ? value : fallback;
}

function normalizeBadge(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  const hasCount = raw.count !== undefined && raw.count !== null && raw.count !== '';
  const rawText = raw.text !== undefined && raw.text !== null ? raw.text : raw.label;
  const hasText = rawText !== undefined && rawText !== null && String(rawText) !== '';
  const iconId = typeof raw.iconId === 'string' && raw.iconId.trim() ? raw.iconId.trim() : null;
  const kind = VALID_BADGE_KINDS.has(raw.kind)
    ? raw.kind
    : hasCount
      ? 'count'
      : hasText
        ? 'pill'
        : iconId
          ? 'icon'
          : 'dot';
  const text = hasText ? String(rawText) : (hasCount ? String(raw.count) : '');
  const tone = normalizeBadgeTone(raw.tone, 'neutral');
  const placement = VALID_BADGE_PLACEMENTS.has(raw.placement) ? raw.placement : 'top-right';
  const title = typeof raw.title === 'string' ? raw.title : '';
  return Object.freeze({
    id: raw.id ? String(raw.id) : `badge-${index}`,
    kind,
    tone,
    text,
    count: hasCount ? Number(raw.count) : undefined,
    iconId,
    placement,
    title,
  });
}

function extractDecorationEntries(raw, badges, ringState) {
  if (!raw) return;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const normalized = normalizeBadge(item, badges.length);
      if (normalized) badges.push(normalized);
    }
    return;
  }
  if (typeof raw !== 'object') return;
  if (raw.status) {
    const statusTone = normalizeBadgeTone(raw.status, 'neutral');
    const hasCount = raw.count !== undefined && raw.count !== null && raw.count !== '';
    badges.push(Object.freeze({
      id: 'status',
      kind: hasCount ? 'count' : 'dot',
      tone: statusTone,
      text: hasCount ? String(raw.count) : '',
      count: hasCount ? Number(raw.count) : undefined,
      iconId: null,
      placement: VALID_BADGE_PLACEMENTS.has(raw.placement) ? raw.placement : 'top-right',
      title: typeof raw.title === 'string' ? raw.title : '',
    }));
    if (raw.ringTone === undefined && (raw.status === 'error' || raw.status === 'warning')) {
      ringState.ringTone = statusTone;
    }
  }
  if (raw.ringTone === null) ringState.ringTone = null;
  else if (raw.ringTone) ringState.ringTone = normalizeBadgeTone(raw.ringTone, 'neutral');
  if (Array.isArray(raw.badges)) {
    for (const item of raw.badges) {
      const normalized = normalizeBadge(item, badges.length);
      if (normalized) badges.push(normalized);
    }
  }
}

export function resolveNodeDecorations({ node, definition, model, mode, surface, resolver, elementBadges }) {
  const badges = [];
  const ringState = { ringTone: null };

  if (elementBadges && node?.id) {
    const staticEntry = elementBadges instanceof Map
      ? elementBadges.get(node.id)
      : (typeof elementBadges === 'object' ? elementBadges[node.id] : null);
    extractDecorationEntries(staticEntry, badges, ringState);
  }

  if (typeof resolver === 'function') {
    let result;
    try {
      result = resolver(Object.freeze({
        node,
        definition,
        model,
        mode,
        surface,
      }));
    } catch (error) {
      throw resolverError('Node decoration', node?.id, error);
    }
    if (result && typeof result.then === 'function') {
      throw resolverError('Node decoration', node?.id, 'Promise results are not supported; return a decoration object, badge array, null, or undefined.');
    }
    if (result !== undefined && result !== null && typeof result !== 'object') {
      throw resolverError('Node decoration', node?.id, `invalid result type "${typeof result}"; return a decoration object, badge array, null, or undefined.`);
    }
    extractDecorationEntries(result, badges, ringState);
  }

  return Object.freeze({
    badges: Object.freeze(badges),
    ringTone: ringState.ringTone,
  });
}
