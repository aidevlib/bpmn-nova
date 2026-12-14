import {
  NODE_DEFINITIONS,
  getEdge,
  getNode,
  isEmbeddedSubProcess,
} from '../../core/src/index.js';
import { resolveI18n } from '../../i18n/src/index.js';
import { selectedDiagramNodes, selectedGroupableNodes, selectedLayoutNodes } from './selection-layout.js';

function insert(actions, action) {
  if (!action?.id) return actions;
  const position = action.position || {};
  if (position.remove) return actions.filter((item) => item.id !== position.remove && item.id !== action.id);
  const next = [...actions];
  let index = next.length;
  const existing = next.findIndex((item) => item.id === action.id);
  if (existing >= 0) { index = existing; next.splice(existing, 1); }
  if (position.replace) {
    const target = next.findIndex((item) => item.id === position.replace);
    if (target >= 0) { index = target; next.splice(target, 1); }
  } else if (position.prepend) index = 0;
  else if (position.before) {
    const target = next.findIndex((item) => item.id === position.before);
    if (target >= 0) index = target;
  } else if (position.after) {
    const target = next.findIndex((item) => item.id === position.after);
    if (target >= 0) index = target + 1;
  } else if (position.append) index = next.length;
  index = Math.max(0, Math.min(index, next.length));
  next.splice(index, 0, action);
  return next;
}

function action(config) {
  return { group: 'primary', disabled: false, danger: false, ...config };
}

const flowKinds = new Set(['event', 'boundary', 'task', 'container', 'gateway']);

function contextI18n(context) {
  return resolveI18n(context?.i18n || context?.studio?.i18n || context);
}

function canvasActions(context) {
  const i18n = contextI18n(context);
  const readOnly = Boolean(context.studio?.readOnly);
  return [
    action({ id: 'canvas.fit', label: i18n.t('contextMenu.actions.canvasFit'), iconId: 'ui.fitView', execute: ({ canvas }) => canvas.fitView(72) }),
    action({ id: 'canvas.beautify', label: i18n.t('contextMenu.actions.canvasBeautify'), iconId: 'ui.magic', disabled: readOnly, execute: ({ studio }) => studio.commands.beautify() }),
    action({ id: 'canvas.reroute', label: i18n.t('contextMenu.actions.canvasReroute'), iconId: 'ui.rerouteSelection', disabled: readOnly, execute: ({ studio }) => studio.commands.rerouteEdges() }),
    action({ id: 'pointer.select', label: i18n.t('contextMenu.actions.pointerSelect'), iconId: 'ui.pointer', group: 'pointer', execute: ({ canvas }) => canvas.setPointerMode('select') }),
    action({ id: 'pointer.marquee', label: i18n.t('contextMenu.actions.pointerMarquee'), iconId: 'ui.marquee', group: 'pointer', execute: ({ canvas }) => canvas.setPointerMode('marquee') }),
    action({ id: 'pointer.pan', label: i18n.t('contextMenu.actions.pointerPan'), iconId: 'ui.hand', group: 'pointer', execute: ({ canvas }) => canvas.setPointerMode('pan') }),
  ];
}

function nodeActions(context) {
  const i18n = contextI18n(context);
  const readOnly = Boolean(context.studio?.readOnly);
  const node = getNode(context.studio.model, context.target.id);
  if (!node) return [];
  const definition = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
  const canOutgoing = flowKinds.has(definition.kind) && definition.eventStage !== 'end';
  const actions = [];
  if (canOutgoing) {
    actions.push(
      action({ id: 'node.quickAdd', label: i18n.t('contextMenu.actions.nodeQuickAdd'), iconId: 'ui.add', disabled: readOnly, execute: ({ canvas, target }) => canvas.openQuickAdd(target.id) }),
      action({ id: 'node.connect', label: i18n.t('contextMenu.actions.nodeConnect'), iconId: 'ui.connect', disabled: readOnly, execute: ({ canvas, target }) => canvas.startConnect(target.id) }),
    );
  }
  if (isEmbeddedSubProcess(node)) {
    actions.push(action({ id: 'node.enterScope', label: i18n.t('contextMenu.actions.nodeEnterScope'), iconId: 'ui.enterScope', group: 'navigation', execute: ({ studio, target }) => studio.enterScope(target.id) }));
  }
  if (definition.kind === 'group') {
    actions.push(action({ id: 'node.ungroup', label: i18n.t('contextMenu.actions.nodeUngroup'), iconId: 'ui.layoutSelection', disabled: readOnly, execute: ({ studio, target }) => studio.commands.ungroup(target.id) }));
    return actions;
  }
  actions.push(action({ id: 'node.duplicate', label: i18n.t('contextMenu.actions.nodeDuplicate'), iconId: 'flowTree.copy', disabled: readOnly || context.studio.canAddNode?.(node.type, 1, node) === false, execute: ({ studio, target }) => studio.commands.duplicateSelection({ selection: target }) }));
  actions.push(action({ id: 'selection.delete', label: i18n.t('contextMenu.actions.nodeDelete'), iconId: 'ui.delete', group: 'danger', danger: true, disabled: readOnly, execute: ({ studio, target }) => studio.commands.remove(target) }));
  return actions;
}

function edgeActions(context) {
  const i18n = contextI18n(context);
  const readOnly = Boolean(context.studio?.readOnly);
  const edge = getEdge(context.studio.model, context.target.id);
  if (!edge) return [];
  const isSequenceFlow = (edge.type || 'sequenceFlow') === 'sequenceFlow';
  const actions = [];
  if (isSequenceFlow) {
    actions.push(action({ id: 'edge.insertNode', label: i18n.t('contextMenu.actions.edgeInsertNode'), iconId: 'ui.add', disabled: readOnly, execute: ({ canvas, target }) => canvas.openInsertNodeOnEdge?.(target.id) }));
  }
  actions.push(
    action({ id: 'edge.rename', label: i18n.t('contextMenu.actions.edgeRename'), iconId: 'ui.edit', disabled: readOnly, execute: ({ canvas, target }) => canvas.editEdgeName(target.id) }),
    action({ id: 'edge.resetRoute', label: i18n.t('contextMenu.actions.edgeResetRoute'), iconId: 'ui.rerouteSelection', disabled: readOnly || !edge.waypoints?.length, execute: ({ studio, target }) => studio.commands.resetEdgeRoute(target.id) }),
    action({ id: 'edge.locateSource', label: i18n.t('contextMenu.actions.edgeLocateSource'), iconId: 'ui.locateSource', group: 'navigation', execute: ({ studio }) => studio.select({ kind: 'node', id: edge.source }) }),
    action({ id: 'edge.locateTarget', label: i18n.t('contextMenu.actions.edgeLocateTarget'), iconId: 'ui.locateTarget', group: 'navigation', execute: ({ studio }) => studio.select({ kind: 'node', id: edge.target }) }),
    action({ id: 'selection.delete', label: i18n.t('contextMenu.actions.edgeDelete'), iconId: 'ui.delete', group: 'danger', danger: true, disabled: readOnly, execute: ({ studio, target }) => studio.commands.remove(target) }),
  );
  return actions;
}

const alignments = [
  ['left', 'contextMenu.actions.alignLeft', 'ui.alignLeft'],
  ['centerX', 'contextMenu.actions.alignCenterX', 'ui.alignCenterHorizontal'],
  ['right', 'contextMenu.actions.alignRight', 'ui.alignRight'],
  ['top', 'contextMenu.actions.alignTop', 'ui.alignTop'],
  ['centerY', 'contextMenu.actions.alignCenterY', 'ui.alignCenterVertical'],
  ['bottom', 'contextMenu.actions.alignBottom', 'ui.alignBottom'],
];

function multiActions(context) {
  const i18n = contextI18n(context);
  const readOnly = Boolean(context.studio?.readOnly);
  const nodes = selectedLayoutNodes(context.studio.model, context.selection, context.studio.activeScopeId);
  const diagramNodes = selectedDiagramNodes(context.studio.model, context.selection, context.studio.activeScopeId);
  const groupableNodes = selectedGroupableNodes(context.studio.model, context.selection, context.studio.activeScopeId);
  const actions = alignments.map(([alignment, labelKey, iconId]) => action({
    id: `selection.align.${alignment}`,
    label: i18n.t(labelKey),
    iconId,
    group: 'align',
    disabled: readOnly || nodes.length < 2,
    execute: ({ studio }) => studio.arrangeSelection({ type: 'align', alignment }),
  }));
  actions.push(
    action({ id: 'selection.group', label: i18n.t('contextMenu.actions.selectionGroup'), iconId: 'ui.layoutSelection', group: 'layout', disabled: readOnly || context.studio.allowsNodeType?.('group') === false || !groupableNodes.length || groupableNodes.length !== diagramNodes.length, execute: ({ studio }) => studio.commands.groupSelection() }),
    action({ id: 'selection.distribute.horizontal', label: i18n.t('contextMenu.actions.distributeHorizontal'), iconId: 'ui.distributeHorizontal', group: 'distribute', disabled: readOnly || nodes.length < 3, execute: ({ studio }) => studio.arrangeSelection({ type: 'distribute', axis: 'horizontal' }) }),
    action({ id: 'selection.distribute.vertical', label: i18n.t('contextMenu.actions.distributeVertical'), iconId: 'ui.distributeVertical', group: 'distribute', disabled: readOnly || nodes.length < 3, execute: ({ studio }) => studio.arrangeSelection({ type: 'distribute', axis: 'vertical' }) }),
    action({ id: 'selection.layout', label: i18n.t('contextMenu.actions.selectionLayout'), iconId: 'ui.layoutSelection', group: 'layout', disabled: readOnly || nodes.length < 2, execute: ({ studio }) => studio.arrangeSelection({ type: 'layout' }) }),
    action({ id: 'selection.reroute', label: i18n.t('contextMenu.actions.selectionReroute'), iconId: 'ui.rerouteSelection', group: 'layout', disabled: readOnly || nodes.length < 1, execute: ({ studio }) => studio.arrangeSelection({ type: 'reroute' }) }),
    action({ id: 'selection.fit', label: i18n.t('contextMenu.actions.selectionFit'), iconId: 'ui.fitSelection', group: 'layout', disabled: nodes.length < 1, execute: ({ canvas }) => canvas.fitSelection() }),
    action({ id: 'selection.delete', label: i18n.t('contextMenu.actions.selectionDelete'), iconId: 'ui.delete', group: 'danger', danger: true, disabled: readOnly, execute: ({ studio, selection }) => studio.commands.remove(selection) }),
  );
  return actions;
}

export const defaultContextMenuProvider = {
  id: 'bpmn-default-context-menu',
  priority: 100,
  getActions(context) {
    if (context.target?.kind === 'canvas') return canvasActions(context);
    if (context.target?.kind === 'node') return nodeActions(context);
    if (context.target?.kind === 'edge') return edgeActions(context);
    if (context.target?.kind === 'multi') return multiActions(context);
    return [];
  },
};

export class ContextMenuRegistry {
  constructor() { this._providers = []; }

  registerProvider(priority = 500, provider) {
    if (typeof priority === 'object') { provider = priority; priority = provider.priority ?? 500; }
    if (!provider?.id) throw new Error('Context menu provider requires an id.');
    const record = { priority, provider, order: this._providers.length };
    this._providers.push(record);
    this._providers.sort((a, b) => b.priority - a.priority || a.order - b.order);
    return () => { this._providers = this._providers.filter((item) => item !== record); };
  }

  resolve(context = {}) {
    let actions = [];
    for (const { provider } of [...this._providers].reverse()) {
      const output = typeof provider.getActions === 'function' ? provider.getActions(context) : provider.actions;
      for (const rawAction of output || []) {
        if (!rawAction) continue;
        if (typeof rawAction.visible === 'function' && !rawAction.visible(context)) continue;
        const resolved = {
          ...rawAction,
          disabled: typeof rawAction.disabled === 'function' ? Boolean(rawAction.disabled(context)) : Boolean(rawAction.disabled),
          danger: Boolean(rawAction.danger),
        };
        actions = insert(actions, resolved);
      }
    }
    return actions;
  }
}

export function createContextMenuRegistry() { return new ContextMenuRegistry(); }

export function createDefaultContextMenuRegistry({ providers = [] } = {}) {
  const registry = createContextMenuRegistry();
  registry.registerProvider(defaultContextMenuProvider.priority, defaultContextMenuProvider);
  for (const provider of providers) registry.registerProvider(provider.priority ?? 500, provider);
  return registry;
}
