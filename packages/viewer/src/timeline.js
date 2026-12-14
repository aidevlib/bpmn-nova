import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';
import { createDefaultIconRegistry, createIconElement } from '../../icons/src/index.js';
import { formatRuntimeInstant } from '../../runtime/src/index.js';
import { renderRuntimeApprovalContent } from './runtime-content.js';
import { renderRuntimeAvatarStack, shouldRenderTimelineAvatars } from './runtime-avatar.js';
import { applyRuntimeTone } from '../../theme/src/index.js';

const RESULT_KEYS = Object.freeze({
  approved: 'timeline.results.approved',
  rejected: 'timeline.results.rejected',
  returned: 'timeline.results.returned',
  submitted: 'timeline.results.submitted',
  pending: 'timeline.results.pending',
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function statusIconId(status) {
  if (status === 'completed') return 'ui.statusCompleted';
  if (status === 'active') return 'ui.statusActive';
  if (status === 'failed') return 'ui.statusFailed';
  if (status === 'rejected') return 'ui.statusRejected';
  if (['skipped', 'cancelled'].includes(status)) return 'ui.statusSkipped';
  return 'ui.statusIdle';
}

function icon(registry, id, className = 'nova-icon nova-icon-md') {
  const host = element('span', className);
  const svg = createIconElement(registry.resolve(id, null), { className: 'nova-icon-svg' });
  if (svg) host.appendChild(svg);
  return host;
}

function resultText(item, i18n = DEFAULT_I18N) {
  const key = RESULT_KEYS[item.outcome];
  return (key ? i18n.t(key) : '') || item.statusLabel || '';
}

function formatTime(value, field = 'occurred', timeConfig = null) {
  return formatRuntimeInstant(value, {
    formatRuntimeTime: timeConfig?.formatRuntimeTime,
    runtimeTimeFormat: timeConfig?.runtimeTimeFormat,
    surface: 'timeline',
    field,
    locale: timeConfig?.locale || 'zh-CN',
  });
}

function timelineItemTimeField(item) {
  if (item?.timeField) return item.timeField;
  if (item?.kind === 'transition') return 'occurred';
  if (item?.status === 'active') return 'start';
  return 'end';
}

function renderParticipants(item, i18n = DEFAULT_I18N) {
  if ((item.participants || []).length < 2) return null;
  const details = element('details', 'mb-runtime-timeline-participants');
  const summary = element('summary', '', i18n.t('timeline.participantsToggle', { count: item.participants.length }));
  const list = element('div', 'mb-runtime-timeline-participant-list');
  item.participants.forEach((participant) => list.appendChild(element('span', '', participant.name)));
  details.append(summary, list);
  return details;
}

function renderTimelineAction({ container, action, resolveAsset, onAssetPreview, appearance, i18n = DEFAULT_I18N, timeConfig = null }) {
  const actionAppearance = appearance?.resolveAction(action) || { label: action.label, tone: 'neutral' };
  const article = element('article', `mb-runtime-timeline-action type-${action.type}`);
  applyRuntimeTone(article, actionAppearance.tone);
  const header = element('header', 'mb-runtime-timeline-action-head');
  header.append(
    element('strong', '', actionAppearance.label),
    element('span', '', [action.actor?.name, formatTime(action.occurredAt, 'occurred', timeConfig)].filter(Boolean).join(' · ')),
  );
  article.appendChild(header);
  if (action.targets?.length) {
    article.appendChild(element('div', 'mb-runtime-action-targets', i18n.t('timeline.targets', {
      names: action.targets.map((target) => target.name).join(i18n.t('common.listSeparator')),
    })));
  }
  renderRuntimeApprovalContent({
    container: article,
    action,
    resolveAsset,
    compact: true,
    onPreview: onAssetPreview,
    i18n,
  });
  container.appendChild(article);
}

function renderTimelineActions({ item, resolveAsset, onAssetPreview, appearance, i18n = DEFAULT_I18N, timeConfig = null }) {
  const actions = item.actions || [];
  if (!actions.length) return null;
  const host = element('div', 'mb-runtime-timeline-actions');
  const newest = actions.at(-1);
  renderTimelineAction({ container: host, action: newest, resolveAsset, onAssetPreview, appearance, i18n, timeConfig });
  if (actions.length > 1) {
    const details = element('details', 'mb-runtime-timeline-action-history');
    const summary = element('summary', '', i18n.t('timeline.earlierActions', { count: actions.length - 1 }));
    const body = element('div', 'mb-runtime-timeline-action-history-body');
    [...actions].slice(0, -1).reverse().forEach((action) => renderTimelineAction({ container: body, action, resolveAsset, onAssetPreview, appearance, i18n, timeConfig }));
    details.append(summary, body);
    host.appendChild(details);
  }
  return host;
}

function renderActivityItem({ item, registry, conditionLabel, onItemClick, onDetailsRequest, resolveAsset, onAssetPreview, appearance, i18n = DEFAULT_I18N, timeConfig = null, compact = false }) {
  const article = element('article', `mb-runtime-timeline-item status-${item.status}${item.predicted ? ' is-predicted' : ''}${compact ? ' is-group-child' : ''}`);
  applyRuntimeTone(article, appearance?.resolveStatus(item.status));
  article.dataset.traceItemId = item.id;
  article.dataset.elementId = item.elementId;
  const rail = element('div', 'mb-runtime-timeline-rail');
  rail.appendChild(icon(registry, statusIconId(item.status), 'nova-icon nova-icon-lg'));
  const card = element('div', 'mb-runtime-timeline-card');
  const trigger = element('button', 'mb-runtime-timeline-card-main');
  trigger.type = 'button';
  trigger.setAttribute('aria-label', i18n.t('timeline.itemAria', {
    name: item.name,
    status: item.statusLabel,
    summary: item.summary,
    comment: item.comment,
  }));
  const heading = element('div', 'mb-runtime-timeline-heading');
  const title = element('strong', '', item.name);
  if (item.round > 1) title.appendChild(element('small', '', i18n.t('timeline.round', { round: item.round })));
  heading.append(title, element('em', '', resultText(item, i18n)));
  const meta = element('div', 'mb-runtime-timeline-meta');
  meta.append(
    element('span', '', item.summary || (item.automated ? item.statusLabel : '')),
    element('time', '', formatTime(item.time, timelineItemTimeField(item), timeConfig)),
  );
  const copy = element('div', 'mb-runtime-timeline-card-copy');
  copy.append(heading, meta);
  const avatars = shouldRenderTimelineAvatars(item) ? renderRuntimeAvatarStack(item.participants) : null;
  if (avatars) {
    trigger.classList.add('has-avatars');
    trigger.append(avatars, copy);
  } else {
    trigger.appendChild(copy);
  }
  trigger.addEventListener('click', (event) => {
    onItemClick?.(item, event);
    onDetailsRequest?.(item, event.currentTarget, event);
  });
  card.appendChild(trigger);
  const actions = renderTimelineActions({ item, resolveAsset, onAssetPreview, appearance, i18n, timeConfig });
  if (actions) card.appendChild(actions);
  const content = element('div', 'mb-runtime-timeline-content');
  if (conditionLabel) content.appendChild(element('span', 'mb-runtime-timeline-condition', conditionLabel));
  content.appendChild(card);
  const participants = renderParticipants(item, i18n);
  if (participants) content.appendChild(participants);
  article.append(rail, content);
  return article;
}

function renderTransitionItem({ item, registry, onItemClick, onTransitionRequest, resolveAsset, onAssetPreview, appearance, i18n = DEFAULT_I18N, timeConfig = null }) {
  const article = element('article', `mb-runtime-timeline-item mb-runtime-timeline-transition type-${item.type}`);
  applyRuntimeTone(article, appearance?.resolveTransition(item).tone);
  article.dataset.traceItemId = item.id;
  const rail = element('div', 'mb-runtime-timeline-rail');
  rail.appendChild(icon(registry, 'ui.statusRejected', 'nova-icon nova-icon-lg'));
  const card = element('div', 'mb-runtime-timeline-transition-card');
  const button = element('button', 'mb-runtime-timeline-transition-main');
  button.type = 'button';
  button.append(
    element('strong', '', item.name),
    element('span', '', [item.summary, formatTime(item.time, 'occurred', timeConfig)].filter(Boolean).join(' · ')),
  );
  button.addEventListener('click', (event) => {
    onItemClick?.(item, event);
    onTransitionRequest?.(item, event.currentTarget, event);
  });
  card.appendChild(button);
  const action = item.actions?.[0];
  if (action) {
    renderRuntimeApprovalContent({ container: card, action, resolveAsset, compact: true, onPreview: onAssetPreview, i18n });
  } else if (item.comment) card.appendChild(element('p', 'mb-runtime-action-paragraph', item.comment));
  article.append(rail, card);
  return article;
}

function renderParallelGroup({ group, children, registry, linkByTarget, onItemClick, onDetailsRequest, resolveAsset, onAssetPreview, appearance, i18n = DEFAULT_I18N, timeConfig = null }) {
  const details = element('details', `mb-runtime-timeline-group status-${group.status}`);
  applyRuntimeTone(details, appearance?.resolveStatus(group.status));
  details.dataset.traceGroupId = group.id;
  const summary = element('summary', 'mb-runtime-timeline-group-summary');
  summary.append(
    icon(registry, statusIconId(group.status), 'nova-icon nova-icon-lg'),
    element('strong', '', group.label),
    element('span', '', i18n.t('timeline.parallelCompleted', { completed: group.completed, total: group.total })),
  );
  const body = element('div', 'mb-runtime-timeline-group-body');
  children.sort((a, b) => a.order - b.order).forEach((item) => body.appendChild(renderActivityItem({
    item,
    registry,
    conditionLabel: linkByTarget.get(item.id)?.label || '',
    onItemClick,
    onDetailsRequest,
    resolveAsset,
    onAssetPreview,
    appearance,
    i18n,
    timeConfig,
    compact: true,
  })));
  details.append(summary, body);
  return details;
}

export function renderDefaultRuntimeTimeline({
  container,
  model,
  projection,
  title,
  description,
  padding = 'default',
  iconRegistry,
  onItemClick,
  onDetailsRequest,
  onTransitionRequest,
  resolveAsset,
  onAssetPreview,
  appearance,
  i18n = null,
  locale,
  messages,
  formatRuntimeTime = null,
  runtimeTimeFormat = null,
}) {
  const translator = resolveI18n({ i18n: i18n || appearance?.i18n, locale, messages });
  const timeConfig = { formatRuntimeTime, runtimeTimeFormat, locale: translator.locale };
  const registry = iconRegistry || createDefaultIconRegistry();
  const root = element('section', 'mb-runtime-timeline');
  root.setAttribute('aria-label', translator.t('timeline.ariaLabel', {
    title: title || model.name || translator.t('timeline.fallbackProcessName'),
  }));
  const list = element('div', 'mb-runtime-timeline-list');
  const linkByTarget = new Map(projection.links.map((link) => [link.targetItemId, link]));
  const groupedIds = new Set(projection.groups.flatMap((group) => group.itemIds));
  const sequence = [
    ...projection.items.filter((item) => !groupedIds.has(item.id)),
    ...projection.groups.map((group) => ({ ...group, kind: 'parallel-group' })),
  ].sort((a, b) => (a.order - b.order) || a.id.localeCompare(b.id));

  sequence.forEach((entry) => {
    if (entry.kind === 'parallel-group') {
      list.appendChild(renderParallelGroup({
        group: entry,
        children: entry.itemIds.map((id) => projection.items.find((item) => item.id === id)).filter(Boolean),
        registry,
        linkByTarget,
        onItemClick,
        onDetailsRequest,
        resolveAsset,
        onAssetPreview,
        appearance,
        i18n: translator,
        timeConfig,
      }));
      return;
    }
    if (entry.kind === 'transition') {
      list.appendChild(renderTransitionItem({ item: entry, registry, onItemClick, onTransitionRequest, resolveAsset, onAssetPreview, appearance, i18n: translator, timeConfig }));
      return;
    }
    list.appendChild(renderActivityItem({
      item: entry,
      registry,
      conditionLabel: linkByTarget.get(entry.id)?.label || '',
      onItemClick,
      onDetailsRequest,
      resolveAsset,
      onAssetPreview,
      appearance,
      i18n: translator,
      timeConfig,
    }));
  });
  if (!sequence.length) list.appendChild(element('div', 'mb-runtime-timeline-empty', translator.t('timeline.empty')));
  const hasHeader = title !== null || description !== null;
  root.classList.add(hasHeader ? 'has-header' : 'is-headerless');
  if (padding === 'compact') {
    root.classList.add('is-padding-compact');
  } else if (padding === 'none') {
    root.classList.add('is-padding-none');
  } else if (padding && padding !== 'default') {
    const resolvedPadding = typeof padding === 'number'
      ? (Number.isFinite(padding) ? `${Math.max(0, padding)}px` : null)
      : String(padding);
    if (resolvedPadding) root.style.setProperty('--nova-timeline-padding', resolvedPadding);
  }
  if (hasHeader) {
    const header = element('header', 'mb-runtime-timeline-header');
    if (title !== null) header.appendChild(element('strong', '', title));
    if (description !== null) header.appendChild(element('span', '', description));
    root.appendChild(header);
  }
  root.appendChild(list);
  container.appendChild(root);
  return () => root.remove();
}

export class RuntimeTimelineHost {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.iconRegistry = options.iconRegistry || createDefaultIconRegistry();
    this.selection = null;
    this._cleanup = null;
    this.container.innerHTML = '';
    this.container.scrollTop = 0;
    this.container.classList.remove('mb-diagram-host');
    this.container.classList.add('mb-runtime-timeline-host');
    const doc = this.container.ownerDocument || document;
    this.scrollContainer = doc.createElement('div');
    this.scrollContainer.className = 'mb-runtime-timeline-scroll';
    this.container.appendChild(this.scrollContainer);
    this.render();
  }

  getScrollTop() {
    return this.scrollContainer?.scrollTop || 0;
  }

  setScrollTop(value) {
    if (!this.scrollContainer) return;
    this.scrollContainer.scrollTop = Math.max(0, Number(value) || 0);
  }

  render() {
    if (!this.scrollContainer) return;
    const scrollTop = this.getScrollTop();
    this._cleanup?.();
    this.scrollContainer.replaceChildren();
    const renderer = this.options.renderer || renderDefaultRuntimeTimeline;
    this._cleanup = renderer({ container: this.scrollContainer, iconRegistry: this.iconRegistry, ...this.options }) || null;
    this.setScrollTop(scrollTop);
  }

  setSelection(selection) {
    this.selection = selection;
    this.scrollContainer?.querySelectorAll('[data-element-id]').forEach((node) => node.classList.toggle('is-selected', selection?.kind === 'node' && node.dataset.elementId === selection.id));
  }

  fitView() { this.setScrollTop(0); }
  zoomBy() {}
  actualSize() {}

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
    this.scrollContainer?.replaceChildren();
    this.scrollContainer?.remove();
    this.scrollContainer = null;
    this.container.classList.remove('mb-runtime-timeline-host');
  }
}
