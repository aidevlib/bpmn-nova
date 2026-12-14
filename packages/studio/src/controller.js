import {
  applyContainmentOperation,
  CONTAINMENT_LIMITS,
  EDGE_DEFINITIONS,
  HistoryStack,
  LAYOUT_DENSITIES,
  NODE_DEFINITIONS,
  NOVA_NODE_KIND_ATTR,
  STARTER_NODE_KIND,
  STARTER_TASK_PRESET,
  autoLayout,
  beautify,
  clearConnectedWaypoints,
  cloneModel,
  createEdge,
  createNode,
  edgeWaypoints,
  elementScopeId,
  findBoundaryHostAt,
  findStarterTasks,
  getEdge,
  getDescendantScopeIds,
  getNode,
  getParentScopeId,
  getScopeGraph,
  getScopeIntegrityIssues,
  getScopePath,
  hasScopeChildren,
  isBoundaryEventNode,
  isBoundaryHostActivity,
  isEmbeddedSubProcess,
  isStarterDirectlyAfterStart,
  isStarterTask,
  isStarterTaskPreset,
  readExplicitNodeKind,
  resolveContainment,
  resolveSwimlaneLabelPlacement,
  scopeExists,
  snapBoundaryNodeToHost,
  uid,
  validateParallelGateway,
} from '../../core/src/index.js';
import { exportBpmn, importBpmn } from '../../bpmn-model/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import {
  applySelectionArrangement,
  isMarqueeSelectableNode,
  mergeSelectionRefs,
  nodesInSelectionRect,
  selectedDiagramNodes,
  selectedGroupableNodes,
  selectedLayoutNodes,
  selectionBounds,
} from './selection-layout.js';
import { normalizeStudioConfig, normalizeValidationConfig } from './config.js';

const SEQUENCE_FLOW_KINDS = new Set(['event', 'boundary', 'task', 'container', 'gateway']);

export function canCreateSequenceFlow(model, sourceId, targetId) {
  if (!model || !sourceId || !targetId || sourceId === targetId) return false;
  const source = getNode(model, sourceId);
  const target = getNode(model, targetId);
  if (!source || !target) return false;
  if (elementScopeId(model, source) !== elementScopeId(model, target)) return false;
  const sourceDef = NODE_DEFINITIONS[source.type] || NODE_DEFINITIONS.generic;
  const targetDef = NODE_DEFINITIONS[target.type] || NODE_DEFINITIONS.generic;
  if (!SEQUENCE_FLOW_KINDS.has(sourceDef.kind) || !SEQUENCE_FLOW_KINDS.has(targetDef.kind)) return false;
  if (sourceDef.eventStage === 'end' || targetDef.eventStage === 'start' || targetDef.kind === 'boundary') return false;
  return !model.edges.some((edge) => (edge.type || 'sequenceFlow') === 'sequenceFlow' && edge.source === sourceId && edge.target === targetId);
}

function mergeNodePreset(preset = {}) {
  return {
    ...preset,
    properties: preset.properties ? cloneModel(preset.properties) : undefined,
  };
}

function normalizeAllowedNodeTypes(allowedNodeTypes) {
  if (allowedNodeTypes === undefined || allowedNodeTypes === null) return null;
  if (typeof allowedNodeTypes === 'string' || typeof allowedNodeTypes[Symbol.iterator] !== 'function') {
    throw new Error('allowedNodeTypes must be an iterable of BPMN node types.');
  }
  const normalized = new Set(allowedNodeTypes);
  for (const nodeType of normalized) {
    if (!NODE_DEFINITIONS[nodeType] || nodeType === 'generic') {
      throw new Error(`Unknown allowed BPMN node type: ${nodeType}`);
    }
  }
  return normalized;
}

function normalizeAllowedEdgeTypes(allowedEdgeTypes) {
  if (allowedEdgeTypes === undefined || allowedEdgeTypes === null) return null;
  if (typeof allowedEdgeTypes === 'string' || typeof allowedEdgeTypes[Symbol.iterator] !== 'function') {
    throw new Error('allowedEdgeTypes must be an iterable of BPMN edge types.');
  }
  const normalized = new Set(allowedEdgeTypes);
  for (const edgeType of normalized) {
    if (!EDGE_DEFINITIONS[edgeType]) throw new Error(`Unknown allowed BPMN edge type: ${edgeType}`);
  }
  return normalized;
}

export class BpmnStudioController {
  constructor(options = {}) {
    const {
      model,
      historyLimit = 80,
      extensions = [],
      propertiesProfile,
      allowedNodeTypes,
      allowedEdgeTypes,
      config,
      readOnly = false,
      onDuplicateElements = null,
      i18n = null,
      locale,
      messages,
    } = options;
    if (!model) throw new Error('BpmnStudioController requires a model.');
    const legacy = {};
    if (Object.prototype.hasOwnProperty.call(options, 'propertiesProfile')) legacy.propertiesProfile = propertiesProfile;
    if (Object.prototype.hasOwnProperty.call(options, 'allowedNodeTypes')) legacy.allowedNodeTypes = allowedNodeTypes;
    if (Object.prototype.hasOwnProperty.call(options, 'allowedEdgeTypes')) legacy.allowedEdgeTypes = allowedEdgeTypes;
    const normalizedConfig = normalizeStudioConfig(config, { legacy });
    this._ownsI18n = !i18n;
    this.i18n = i18n ? resolveI18n(i18n) : createI18n({ locale, messages });
    this._allowedNodeTypes = normalizeAllowedNodeTypes(normalizedConfig.modeling.allowedNodeTypes);
    this._allowedEdgeTypes = normalizeAllowedEdgeTypes(normalizedConfig.modeling.allowedEdgeTypes);
    this._nodeLimits = normalizedConfig.modeling.nodeLimits || null;
    this._starterTask = normalizedConfig.modeling.starterTask;
    this._validation = normalizedConfig.modeling.validation;
    this._assertAllowedModel(model);
    this._model = model;
    this.history = new HistoryStack(historyLimit);
    this.selection = { kind: 'process', id: model.id };
    this.activeScopeId = model.id;
    this.connectingSource = null;
    this._readOnly = Boolean(readOnly);
    this._onDuplicateElements = typeof onDuplicateElements === 'function' ? onDuplicateElements : null;
    this._clipboard = null;
    this.propertiesProfile = normalizedConfig.modeling.propertiesProfile;
    this._listeners = new Set();
    this._extensions = new Map();
    applyContainmentOperation(this._model, { type: 'reconcile' });
    this.commands = Object.freeze({
      createNode: (input) => this.createNode(input),
      createTemplate: (template, point) => this.createTemplate(template, point),
      connect: (source, target, overrides) => this.connect(source, target, overrides),
      updateProcess: (patch) => this.updateProcess(patch),
      updateNode: (id, patch) => this.updateNode(id, patch),
      updateEdge: (id, patch) => this.updateEdge(id, patch),
      updateEdges: (patches) => this.updateEdges(patches),
      remove: (selection = this.selection) => this.remove(selection),
      changeElementId: (kind, oldId, nextId) => this.changeElementId(kind, oldId, nextId),
      changeNodeType: (id, type, preset) => this.changeNodeType(id, type, preset),
      quickAdd: (sourceId, type, preset) => this.quickAdd(sourceId, type, preset),
      insertNodeOnEdge: (edgeId, type, preset) => this.insertNodeOnEdge(edgeId, type, preset),
      autoLayout: (direction) => this.autoLayout(direction),
      beautify: (options) => this.beautify(options),
      rerouteEdges: (options) => this.rerouteEdges(options),
      resetEdgeRoute: (id) => this.resetEdgeRoute(id),
      setEngine: (engine) => this.setEngine(engine),
      setPropertiesProfile: (profile) => this.setPropertiesProfile(profile),
      setReadOnly: (value) => this.setReadOnly(value),
      select: (selection) => this.select(selection),
      selectAll: () => this.selectAll(),
      selectInRect: (rect, options) => this.selectInRect(rect, options),
      getSelectionBounds: () => this.getSelectionBounds(),
      arrangeSelection: (operation) => this.arrangeSelection(operation),
      groupSelection: () => this.groupSelection(),
      ungroup: (id) => this.ungroup(id),
      copySelection: (selection) => this.copySelection(selection),
      pasteClipboard: (options) => this.pasteClipboard(options),
      duplicateSelection: (options) => this.duplicateSelection(options),
      nudgeSelection: (dx, dy, selection) => this.nudgeSelection(dx, dy, selection),
      attachLane: (laneId, participantId, index) => this.attachLane(laneId, participantId, index),
      detachLane: (laneId, point) => this.detachLane(laneId, point),
      attachBoundary: (boundaryId, hostId, point) => this.attachBoundary(boundaryId, hostId, point),
      detachBoundary: (boundaryId) => this.detachBoundary(boundaryId),
      enterScope: (id) => this.enterScope(id),
      leaveScope: () => this.leaveScope(),
      navigateToScope: (id) => this.navigateToScope(id),
      getActiveGraph: () => this.getActiveGraph(),
      undo: () => this.undo(),
      redo: () => this.redo(),
    });
    for (const extension of extensions) this.registerExtension(extension);
    this._offI18n = this.i18n.subscribe((state) => {
      this._emit('localeChanged', { locale: state.locale, resolvedLocale: state.resolvedLocale });
    });
  }

  get model() { return this._model; }
  get readOnly() { return this._readOnly; }

  setReadOnly(value) {
    const next = Boolean(value);
    if (this._readOnly === next) return false;
    this._readOnly = next;
    if (next) this.cancelConnect();
    this._emit('readOnlyChanged', { readOnly: next });
    return true;
  }

  setOnDuplicateElements(callback) {
    this._onDuplicateElements = typeof callback === 'function' ? callback : null;
  }

  setLocale(locale, messages) {
    this.i18n.setLocale(locale, messages);
    return this.getLocale();
  }

  getLocale() {
    return this.i18n.getState();
  }

  allowsNodeType(nodeType) {
    return Boolean(NODE_DEFINITIONS[nodeType])
      && nodeType !== 'generic'
      && (!this._allowedNodeTypes || this._allowedNodeTypes.has(nodeType));
  }

  allowsEdgeType(edgeType) {
    return Boolean(EDGE_DEFINITIONS[edgeType])
      && (!this._allowedEdgeTypes || this._allowedEdgeTypes.has(edgeType));
  }

  _countNodesOfType(nodeType) {
    let count = 0;
    for (const node of this._model.nodes) if (node.type === nodeType) count += 1;
    return count;
  }

  _resolveAddCheck(countOrOptions = 1, preset = null) {
    if (countOrOptions && typeof countOrOptions === 'object') {
      return { count: countOrOptions.count ?? 1, preset: countOrOptions.preset ?? preset };
    }
    return { count: countOrOptions ?? 1, preset };
  }

  // Node limits count the whole model, including every subprocess scope, and
  // like allowedNodeTypes are fixed when the controller is constructed.
  canAddNode(nodeType, countOrOptions = 1, preset = null) {
    const { count, preset: resolvedPreset } = this._resolveAddCheck(countOrOptions, preset);
    if (!this.allowsNodeType(nodeType)) return false;
    const limit = this._nodeLimits?.[nodeType];
    if (limit && this._countNodesOfType(nodeType) + count > limit.max) return false;
    if (isStarterTaskPreset(nodeType, resolvedPreset)) {
      if (!this._starterTask.enabled) return false;
      const existingStarters = findStarterTasks(this._model, this._starterTask).length;
      if (existingStarters + count > this._starterTask.max) return false;
    }
    return true;
  }

  canChangeNodeType(id, type, preset = null) {
    if (!this.allowsNodeType(type)) return false;
    const node = getNode(this._model, id);
    if (!node) return false;
    const becomingStarter = isStarterTaskPreset(type, preset);
    if (node.type === type && !becomingStarter) return true;
    if (becomingStarter) {
      if (!this._starterTask.enabled) return false;
      const otherStarters = findStarterTasks(this._model, this._starterTask)
        .filter((item) => item.id !== node.id)
        .length;
      if (otherStarters + 1 > this._starterTask.max) return false;
      if (node.type !== type) {
        const limit = this._nodeLimits?.[type];
        if (limit && this._countNodesOfType(type) + 1 > limit.max) return false;
      }
      return true;
    }
    return this.canAddNode(type, 1);
  }

  nodeLimitReason(nodeType, countOrOptions = 1, preset = null) {
    const { count, preset: resolvedPreset } = this._resolveAddCheck(countOrOptions, preset);
    const limit = this._nodeLimits?.[nodeType];
    if (limit && this._countNodesOfType(nodeType) + count > limit.max) {
      return this.i18n.t('modeling.nodeLimitExceeded', {
        max: limit.max,
        label: this.i18n.elementTypeLabel(nodeType, NODE_DEFINITIONS[nodeType]?.label),
        nodeType,
      });
    }
    if (isStarterTaskPreset(nodeType, resolvedPreset)) {
      if (!this._starterTask.enabled) return this.i18n.t('palette.starterTaskDisabled');
      const existingStarters = findStarterTasks(this._model, this._starterTask).length;
      if (existingStarters + count > this._starterTask.max) {
        return this.i18n.t('modeling.nodeLimitExceeded', {
          max: this._starterTask.max,
          label: this.i18n.t('elementTypes.starterTask'),
          nodeType,
        });
      }
    }
    return null;
  }

  _assertAllowedModel(model) {
    if (this._allowedNodeTypes) {
      const unsupportedNode = model?.nodes?.find((node) => !this._allowedNodeTypes.has(node.type));
      if (unsupportedNode) {
        throw new Error(`BPMN node type is not allowed: ${unsupportedNode.type} (${unsupportedNode.id})`);
      }
    }
    if (this._allowedEdgeTypes) {
      const unsupportedEdge = model?.edges?.find((edge) => !this._allowedEdgeTypes.has(edge.type || 'sequenceFlow'));
      if (unsupportedEdge) {
        throw new Error(`BPMN edge type is not allowed: ${unsupportedEdge.type || 'sequenceFlow'} (${unsupportedEdge.id})`);
      }
    }
    if (this._nodeLimits) {
      const counts = new Map();
      for (const node of model?.nodes || []) counts.set(node.type, (counts.get(node.type) || 0) + 1);
      for (const [nodeType, count] of counts) {
        const limit = this._nodeLimits[nodeType];
        if (limit && count > limit.max) {
          throw new Error(`BPMN node limit exceeded: ${nodeType} (max ${limit.max}, found ${count})`);
        }
      }
    }
    if (this._starterTask?.enabled) {
      const starterCount = findStarterTasks(model, this._starterTask).length;
      if (starterCount > this._starterTask.max) {
        throw new Error(`BPMN node limit exceeded: starterTask (max ${this._starterTask.max}, found ${starterCount})`);
      }
    }
  }

  getState() {
    return {
      model: cloneModel(this._model),
      selection: this.selection ? cloneModel(this.selection) : null,
      selectedElement: cloneModel(this.getSelectedElement()),
      connectingSource: this.connectingSource,
      readOnly: this._readOnly,
      canUndo: !this._readOnly && this.history.canUndo,
      canRedo: !this._readOnly && this.history.canRedo,
      engine: this._model.engine,
      propertiesProfile: this.propertiesProfile,
      allowedNodeTypes: this._allowedNodeTypes ? [...this._allowedNodeTypes] : null,
      allowedEdgeTypes: this._allowedEdgeTypes ? [...this._allowedEdgeTypes] : null,
      nodeLimits: this._nodeLimits
        ? Object.fromEntries(Object.entries(this._nodeLimits).map(([nodeType, limit]) => [nodeType, { ...limit }]))
        : null,
      starterTask: { ...this._starterTask },
      validation: { ...this._validation, ignoreCodes: [...this._validation.ignoreCodes] },
      activeScopeId: this.activeScopeId,
      scopePath: getScopePath(this._model, this.activeScopeId),
      locale: this.i18n.locale,
    };
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit(type, detail = {}) {
    const event = { type, ...detail, state: this.getState() };
    for (const listener of this._listeners) listener(event);
  }

  _commit(reason, mutator) {
    this.history.capture(this._model);
    const result = mutator();
    this._emit('modelChanged', { reason });
    this._emit('historyChanged', { reason });
    return result;
  }

  setModel(model, { resetHistory = true } = {}) {
    this._assertAllowedModel(model);
    const previousScopeId = this.activeScopeId;
    this._model = model;
    applyContainmentOperation(this._model, { type: 'reconcile' });
    if (resetHistory) this.history = new HistoryStack(this.history.limit);
    this.connectingSource = null;
    this.activeScopeId = model.id;
    if (previousScopeId !== this.activeScopeId) this._emit('scopeChanged', { activeScopeId: this.activeScopeId, scopePath: getScopePath(model, this.activeScopeId) });
    this.select({ kind: 'process', id: model.id });
    this._emit('modelChanged', { reason: 'set-model' });
  }

  select(selection) {
    if (selection?.kind === 'process') selection = { kind: 'process', id: this._model.id };
    if (selection?.kind === 'node' && !getNode(this._model, selection.id)) return false;
    if (selection?.kind === 'edge' && !getEdge(this._model, selection.id)) return false;
    this.selection = selection ? cloneModel(selection) : null;
    this._emit('selectionChanged', { selection: this.selection, element: this.getSelectedElement() });
    return true;
  }

  getSelectedElement() {
    if (!this.selection) return null;
    if (this.selection.kind === 'process') return this._model;
    if (this.selection.kind === 'node') return getNode(this._model, this.selection.id);
    if (this.selection.kind === 'edge') return getEdge(this._model, this.selection.id);
    if (this.selection.kind === 'multi') return this.selection.items.map((ref) => ref.kind === 'node' ? getNode(this._model, ref.id) : getEdge(this._model, ref.id)).filter(Boolean);
    return null;
  }

  selectInRect(rect, { mode = 'replace' } = {}) {
    mode = ['replace', 'add', 'toggle'].includes(mode) ? mode : 'replace';
    const hits = nodesInSelectionRect(this._model, this.activeScopeId, rect);
    const current = selectedDiagramNodes(this._model, this.selection, this.activeScopeId);
    const refs = mergeSelectionRefs(current, hits, mode);
    let selection;
    if (!refs.length) selection = this.activeScopeId === this._model.id
      ? { kind: 'process', id: this._model.id }
      : { kind: 'node', id: this.activeScopeId };
    else if (refs.length === 1) selection = refs[0];
    else selection = { kind: 'multi', items: refs };
    this.select(selection);
    return cloneModel(this.selection);
  }

  selectAll() {
    const selectable = this.getActiveGraph().nodes.filter((node) => isMarqueeSelectableNode(node));
    if (!selectable.length) {
      const fallback = this.activeScopeId === this._model.id
        ? { kind: 'process', id: this._model.id }
        : { kind: 'node', id: this.activeScopeId };
      this.select(fallback);
      return cloneModel(this.selection);
    }
    const selection = selectable.length === 1
      ? { kind: 'node', id: selectable[0].id }
      : { kind: 'multi', items: selectable.map((node) => ({ kind: 'node', id: node.id })) };
    this.select(selection);
    return cloneModel(this.selection);
  }

  getSelectionBounds() {
    return selectionBounds(selectedDiagramNodes(this._model, this.selection, this.activeScopeId));
  }

  groupSelection() {
    if (this._readOnly) return null;
    if (!this.allowsNodeType('group')) return null;
    const selected = selectedDiagramNodes(this._model, this.selection, this.activeScopeId);
    const groupable = selectedGroupableNodes(this._model, this.selection, this.activeScopeId);
    if (!groupable.length || groupable.length !== selected.length) return null;
    const bounds = selectionBounds(groupable);
    if (!bounds) return null;
    const padding = CONTAINMENT_LIMITS.groupPadding;
    let group;
    this._commit('group-selection', () => {
      group = createNode('group', bounds.x - padding, bounds.y - padding, {
        scopeId: this.activeScopeId,
        width: Math.max(CONTAINMENT_LIMITS.groupMinWidth, bounds.width + padding * 2),
        height: Math.max(CONTAINMENT_LIMITS.groupMinHeight, bounds.height + padding * 2),
        properties: { categoryValue: this.i18n.t('modeling.defaultGroupCategory') },
      }, { i18n: this.i18n });
      const firstIndex = Math.min(...groupable.map((node) => this._model.nodes.indexOf(node)));
      this._model.nodes.splice(Math.max(0, firstIndex), 0, group);
    });
    this.select({ kind: 'node', id: group.id });
    return group;
  }

  ungroup(id) {
    if (this._readOnly) return false;
    const targetId = id || (this.selection?.kind === 'node' ? this.selection.id : '');
    const group = getNode(this._model, targetId);
    if (!group || NODE_DEFINITIONS[group.type]?.kind !== 'group') return false;
    this._commit('ungroup', () => {
      this._model.nodes = this._model.nodes.filter((node) => node.id !== targetId);
      this._model.edges = this._model.edges.filter((edge) => edge.source !== targetId && edge.target !== targetId);
    });
    this.select(this.activeScopeId === this._model.id
      ? { kind: 'process', id: this._model.id }
      : { kind: 'node', id: this.activeScopeId });
    return true;
  }

  attachLane(laneId, participantId, index) {
    if (this._readOnly) return false;
    const lane = getNode(this._model, laneId);
    const participant = getNode(this._model, participantId);
    if (NODE_DEFINITIONS[lane?.type]?.kind !== 'lane'
      || NODE_DEFINITIONS[participant?.type]?.kind !== 'participant'
      || participant.properties?.processRef !== this._model.id) return false;
    return this._commit('attach-lane', () => applyContainmentOperation(this._model, {
      type: 'attach-lane', laneId, participantId, index,
    }).changed);
  }

  detachLane(laneId, point = {}) {
    if (this._readOnly) return false;
    const lane = getNode(this._model, laneId);
    if (NODE_DEFINITIONS[lane?.type]?.kind !== 'lane' || !lane.containerId) return false;
    return this._commit('detach-lane', () => applyContainmentOperation(this._model, {
      type: 'detach-lane', laneId, x: point.x, y: point.y,
    }).changed);
  }

  attachBoundary(boundaryId, hostId, point = null) {
    if (this._readOnly) return false;
    const boundary = getNode(this._model, boundaryId);
    const host = getNode(this._model, hostId);
    if (!isBoundaryEventNode(boundary) || !isBoundaryHostActivity(host)) return false;
    if (elementScopeId(this._model, boundary) !== elementScopeId(this._model, host)) return false;
    return this._commit('attach-boundary', () => {
      const snapped = snapBoundaryNodeToHost(boundary, host, point);
      boundary.x = snapped.x;
      boundary.y = snapped.y;
      boundary.properties = { ...(boundary.properties || {}), attachedToRef: host.id };
      clearConnectedWaypoints(this._model, boundary.id);
      applyContainmentOperation(this._model, { type: 'assign-node', nodeId: boundary.id });
      applyContainmentOperation(this._model, { type: 'reconcile' });
      return true;
    });
  }

  detachBoundary(boundaryId) {
    if (this._readOnly) return false;
    const boundary = getNode(this._model, boundaryId);
    if (!isBoundaryEventNode(boundary) || !boundary.properties?.attachedToRef) return false;
    return this._commit('detach-boundary', () => {
      boundary.properties = { ...(boundary.properties || {}), attachedToRef: '' };
      applyContainmentOperation(this._model, { type: 'assign-node', nodeId: boundary.id });
      applyContainmentOperation(this._model, { type: 'reconcile' });
      return true;
    });
  }

  arrangeSelection(operation) {
    if (this._readOnly) return false;
    const valid = operation?.type === 'align'
      ? ['left', 'centerX', 'right', 'top', 'centerY', 'bottom'].includes(operation.alignment)
      : operation?.type === 'distribute'
        ? ['horizontal', 'vertical'].includes(operation.axis)
        : ['layout', 'reroute'].includes(operation?.type);
    if (!valid) return false;
    const nodes = selectedLayoutNodes(this._model, this.selection, this.activeScopeId);
    if (nodes.length < (operation?.type === 'reroute' ? 1 : 2)) return false;
    if (operation?.type === 'distribute' && nodes.length < 3) return false;
    return this._commit(`selection-${operation?.type || 'arrange'}`, () => (
      applySelectionArrangement(this._model, this.selection, this.activeScopeId, operation)
    ));
  }

  getActiveGraph() { return getScopeGraph(this._model, this.activeScopeId); }

  _nearestAvailableScope(model, previousPath) {
    for (let index = previousPath.length - 1; index >= 0; index -= 1) {
      if (scopeExists(model, previousPath[index].id)) return previousPath[index].id;
    }
    return model.id;
  }

  _setActiveScope(scopeId, nextSelection = null) {
    if (!scopeExists(this._model, scopeId) || scopeId === this.activeScopeId) return false;
    this.cancelConnect();
    this.activeScopeId = scopeId;
    const selection = nextSelection || (scopeId === this._model.id ? { kind: 'process', id: this._model.id } : { kind: 'node', id: scopeId });
    this.selection = selection;
    this._emit('scopeChanged', { activeScopeId: scopeId, scopePath: getScopePath(this._model, scopeId) });
    this._emit('selectionChanged', { selection, element: this.getSelectedElement() });
    return true;
  }

  enterScope(subProcessId) {
    const node = getNode(this._model, subProcessId);
    if (!node || !isEmbeddedSubProcess(node) || elementScopeId(this._model, node) !== this.activeScopeId) return false;
    return this._setActiveScope(node.id);
  }

  leaveScope() {
    const exitedScopeId = this.activeScopeId;
    const parentScopeId = getParentScopeId(this._model, this.activeScopeId);
    return parentScopeId ? this._setActiveScope(parentScopeId, { kind: 'node', id: exitedScopeId }) : false;
  }

  navigateToScope(scopeId) {
    const currentPath = getScopePath(this._model, this.activeScopeId);
    const targetIndex = currentPath.findIndex((item) => item.id === scopeId);
    const exited = targetIndex >= 0 && targetIndex < currentPath.length - 1 ? currentPath[targetIndex + 1] : null;
    return this._setActiveScope(scopeId, exited ? { kind: 'node', id: exited.id } : null);
  }

  createNode({ nodeType, point, preset = {} } = {}) {
    if (this._readOnly) return null;
    const def = NODE_DEFINITIONS[nodeType];
    if (!def) throw new Error(`Unknown BPMN node type: ${nodeType}`);
    if (!this.allowsNodeType(nodeType)) throw new Error(`BPMN node type is not allowed: ${nodeType}`);
    if (!this.canAddNode(nodeType, 1, preset)) {
      if (isStarterTaskPreset(nodeType, preset)) {
        if (!this._starterTask.enabled) throw new Error('BPMN starter task is disabled.');
        throw new Error(`BPMN node limit exceeded: starterTask (max ${this._starterTask.max})`);
      }
      throw new Error(`BPMN node limit reached: ${nodeType} (max ${this._nodeLimits[nodeType].max})`);
    }
    const position = point || { x: 100, y: 100 };
    let node;
    this._commit('create-node', () => {
      const mergedPreset = mergeNodePreset(preset);
      if (nodeType === 'participant') {
        mergedPreset.properties = { ...(mergedPreset.properties || {}), processRef: mergedPreset.properties?.processRef || this._model.id };
      }
      node = createNode(nodeType, position.x, position.y, { ...mergedPreset, scopeId: this.activeScopeId }, { i18n: this.i18n });
      this._model.nodes.push(node);
      if (nodeType === 'lane') {
        const participant = resolveContainment(this._model).getParticipantAt({
          x: node.x + node.width / 2,
          y: node.y + node.height / 2,
        });
        if (participant) applyContainmentOperation(this._model, { type: 'attach-lane', laneId: node.id, participantId: participant.id });
      } else if (isBoundaryEventNode(node) && node.properties?.attachedToRef) {
        applyContainmentOperation(this._model, { type: 'assign-node', nodeId: node.id });
        applyContainmentOperation(this._model, { type: 'reconcile' });
      }
    });
    this.select({ kind: 'node', id: node.id });
    return node;
  }

  createTemplate(template = {}, point = { x: 100, y: 100 }) {
    if (this._readOnly) return null;
    const nodeSpecs = template.nodes || [];
    if (!nodeSpecs.length) throw new Error('A template must contain at least one node.');
    const keys = new Set();
    const typeCounts = new Map();
    let starterCount = 0;
    for (const spec of nodeSpecs) {
      if (!spec.key || keys.has(spec.key)) throw new Error('Template node keys must be unique.');
      if (!NODE_DEFINITIONS[spec.nodeType]) throw new Error(`Unknown BPMN node type: ${spec.nodeType}`);
      if (!this.allowsNodeType(spec.nodeType)) throw new Error(`BPMN node type is not allowed: ${spec.nodeType}`);
      keys.add(spec.key);
      typeCounts.set(spec.nodeType, (typeCounts.get(spec.nodeType) || 0) + 1);
      if (isStarterTaskPreset(spec.nodeType, spec.preset)) starterCount += 1;
    }
    // Limits apply to the template's combined per-type counts, checked before
    // any commit so a rejected template leaves model and history untouched.
    for (const [nodeType, count] of typeCounts) {
      if (!this.canAddNode(nodeType, count)) throw new Error(`BPMN node limit reached: ${nodeType} (max ${this._nodeLimits[nodeType].max})`);
    }
    if (starterCount > 0 && !this.canAddNode('userTask', starterCount, STARTER_TASK_PRESET.preset)) {
      if (!this._starterTask.enabled) throw new Error('BPMN starter task is disabled.');
      throw new Error(`BPMN node limit exceeded: starterTask (max ${this._starterTask.max})`);
    }
    for (const edge of template.edges || []) {
      if (!keys.has(edge.source) || !keys.has(edge.target)) throw new Error('Template edge references an unknown node key.');
      const edgeType = edge.preset?.type || 'sequenceFlow';
      if (!EDGE_DEFINITIONS[edgeType]) throw new Error(`Unknown BPMN edge type: ${edgeType}`);
      if (!this.allowsEdgeType(edgeType)) throw new Error(`BPMN edge type is not allowed: ${edgeType}`);
    }
    const result = { nodes: [], edges: [] };
    const byKey = new Map();
    this._commit('create-template', () => {
      for (const spec of nodeSpecs) {
        const offset = spec.offset || { x: 0, y: 0 };
        const node = createNode(spec.nodeType, Math.round(point.x + (offset.x || 0)), Math.round(point.y + (offset.y || 0)), { ...mergeNodePreset(spec.preset), scopeId: this.activeScopeId }, { i18n: this.i18n });
        byKey.set(spec.key, node);
        result.nodes.push(node);
        this._model.nodes.push(node);
      }
      for (const spec of template.edges || []) {
        const edge = createEdge(byKey.get(spec.source).id, byKey.get(spec.target).id, { ...(spec.preset || {}), scopeId: this.activeScopeId });
        result.edges.push(edge);
        this._model.edges.push(edge);
      }
    });
    this.select({ kind: 'multi', items: result.nodes.map((node) => ({ kind: 'node', id: node.id })) });
    return result;
  }

  connect(source, target, overrides = {}) {
    if (this._readOnly) return null;
    const edgeType = overrides.type || 'sequenceFlow';
    if (!EDGE_DEFINITIONS[edgeType]) throw new Error(`Unknown BPMN edge type: ${edgeType}`);
    if (!this.allowsEdgeType(edgeType)) throw new Error(`BPMN edge type is not allowed: ${edgeType}`);
    if (!canCreateSequenceFlow(this._model, source, target)) return null;
    let edge;
    this._commit('connect', () => {
      edge = createEdge(source, target, { ...overrides, scopeId: elementScopeId(this._model, getNode(this._model, source)) });
      this._model.edges.push(edge);
    });
    this.select({ kind: 'edge', id: edge.id });
    return edge;
  }

  startConnect(sourceId) {
    if (this._readOnly) return false;
    if (!this.allowsEdgeType('sequenceFlow')) return false;
    const source = getNode(this._model, sourceId);
    const definition = source && (NODE_DEFINITIONS[source.type] || NODE_DEFINITIONS.generic);
    if (!source || elementScopeId(this._model, source) !== this.activeScopeId || !SEQUENCE_FLOW_KINDS.has(definition.kind) || definition.eventStage === 'end') return false;
    this.connectingSource = this.connectingSource === sourceId ? null : sourceId;
    if (this.connectingSource) this.select({ kind: 'node', id: sourceId });
    this._emit('connectingChanged', { sourceId: this.connectingSource });
    return true;
  }

  cancelConnect() {
    if (!this.connectingSource) return;
    this.connectingSource = null;
    this._emit('connectingChanged', { sourceId: null });
  }

  beginGesture() { return cloneModel(this._model); }

  commitGesture(snapshot, reason = 'gesture') {
    if (this._readOnly || !snapshot) return false;
    this.history.undoStack.push(snapshot);
    if (this.history.undoStack.length > this.history.limit) this.history.undoStack.shift();
    this.history.redoStack.length = 0;
    this._emit('modelChanged', { reason });
    this._emit('historyChanged', { reason });
    return true;
  }

  updateProcess(patch = {}) {
    if (this._readOnly) return;
    this._commit('update-process', () => {
      if (patch.properties) this._model.properties = { ...(this._model.properties || {}), ...patch.properties };
      if (patch.settings) this._model.settings = { ...(this._model.settings || {}), ...patch.settings };
      if (patch.resources) this._model.resources = { ...(this._model.resources || {}), ...patch.resources };
      const rest = { ...patch };
      delete rest.properties; delete rest.settings; delete rest.resources;
      Object.assign(this._model, rest);
    });
  }

  updateNode(id, patch = {}) {
    if (this._readOnly) return false;
    const node = getNode(this._model, id);
    if (!node) return false;
    if (patch.type !== undefined && patch.type !== node.type) {
      throw new Error('Node type changes must use changeNodeType().');
    }
    const previousLabelPlacement = resolveSwimlaneLabelPlacement(this._model, node);
    this._commit('update-node', () => {
      if (patch.properties) node.properties = { ...node.properties, ...patch.properties };
      const rest = { ...patch }; delete rest.properties;
      Object.assign(node, rest);
      clearConnectedWaypoints(this._model, id);
      const nextLabelPlacement = resolveSwimlaneLabelPlacement(this._model, node);
      if (previousLabelPlacement !== nextLabelPlacement) {
        const result = applyContainmentOperation(this._model, {
          type: 'update-label-placement',
          nodeId: id,
          previousPlacement: previousLabelPlacement,
        });
        if (result.changed) for (const edge of this._model.edges) edge.waypoints = null;
      } else {
        applyContainmentOperation(this._model, { type: 'reconcile' });
      }
    });
    return true;
  }

  updateEdge(id, patch = {}) {
    if (this._readOnly) return false;
    const edge = getEdge(this._model, id);
    if (!edge) return false;
    if (patch.type !== undefined && patch.type !== (edge.type || 'sequenceFlow')) {
      throw new Error('Edge type cannot be changed through updateEdge().');
    }
    this._commit('update-edge', () => {
      if (patch.properties) edge.properties = { ...(edge.properties || {}), ...patch.properties };
      const rest = { ...patch }; delete rest.properties;
      Object.assign(edge, rest);
    });
    return true;
  }

  updateEdges(patches = []) {
    if (this._readOnly) return false;
    const valid = patches.filter((item) => item?.id && getEdge(this._model, item.id));
    if (!valid.length) return false;
    this._commit('update-edges', () => {
      for (const { id, patch = {} } of valid) {
        const edge = getEdge(this._model, id);
        if (patch.properties) edge.properties = { ...(edge.properties || {}), ...patch.properties };
        const rest = { ...patch }; delete rest.properties;
        Object.assign(edge, rest);
      }
    });
    return true;
  }

  changeElementId(kind, oldId, nextId) {
    if (this._readOnly) return false;
    const value = String(nextId || '').trim();
    if (!value || value === oldId) return false;
    if (!['process', 'node', 'edge'].includes(kind)) return false;
    if (kind === 'process' && this._model.id !== oldId) return false;
    if (kind === 'node' && !getNode(this._model, oldId)) return false;
    if (kind === 'edge' && !getEdge(this._model, oldId)) return false;
    const conflict = this._model.id === value || this._model.nodes.some((node) => node.id === value) || this._model.edges.some((edge) => edge.id === value);
    if (conflict) return false;
    this._commit('change-element-id', () => {
      if (kind === 'process') {
        this._model.id = value;
        for (const node of this._model.nodes) if (!node.scopeId || node.scopeId === oldId) node.scopeId = value;
        for (const edge of this._model.edges) if (!edge.scopeId || edge.scopeId === oldId) edge.scopeId = value;
        if (this.activeScopeId === oldId) this.activeScopeId = value;
        for (const node of this._model.nodes) if (node.type === 'participant' && node.properties?.processRef === oldId) node.properties.processRef = value;
      } else if (kind === 'node') {
        const node = getNode(this._model, oldId);
        if (!node) return;
        node.id = value;
        for (const item of this._model.nodes) if (item.scopeId === oldId) item.scopeId = value;
        for (const item of this._model.edges) if (item.scopeId === oldId) item.scopeId = value;
        if (this.activeScopeId === oldId) this.activeScopeId = value;
        for (const edge of this._model.edges) {
          if (edge.source === oldId) edge.source = value;
          if (edge.target === oldId) edge.target = value;
        }
        for (const item of this._model.nodes) {
          if (item.containerId === oldId) item.containerId = value;
          if (item.properties?.attachedToRef === oldId) item.properties.attachedToRef = value;
          if (Array.isArray(item.properties?.flowNodeRefs)) item.properties.flowNodeRefs = item.properties.flowNodeRefs.map((ref) => ref === oldId ? value : ref);
        }
      } else if (kind === 'edge') {
        const edge = getEdge(this._model, oldId);
        if (!edge) return;
        edge.id = value;
        for (const node of this._model.nodes) if (node.defaultFlowId === oldId) node.defaultFlowId = value;
      }
    });
    if (kind !== 'edge') this._emit('scopeChanged', { activeScopeId: this.activeScopeId, scopePath: getScopePath(this._model, this.activeScopeId) });
    this.select({ kind, id: value });
    return true;
  }

  changeNodeType(id, type, preset = null) {
    if (this._readOnly) return false;
    const node = getNode(this._model, id);
    const def = NODE_DEFINITIONS[type];
    const becomingStarter = isStarterTaskPreset(type, preset);
    const wasExplicitStarter = readExplicitNodeKind(node) === STARTER_NODE_KIND;
    const leavingStarter = !becomingStarter && wasExplicitStarter;
    const sameStarterRole = becomingStarter && wasExplicitStarter;
    if (!node || !def || !this.canChangeNodeType(id, type, preset) || (node.type === type && !becomingStarter && !leavingStarter) || (node.type === type && sameStarterRole)) return false;
    if (isEmbeddedSubProcess(node) && !isEmbeddedSubProcess(type) && hasScopeChildren(this._model, id)) return false;
    this._commit('change-node-type', () => {
      const next = createNode(type, node.x, node.y, { id: node.id, name: node.name }, { i18n: this.i18n });
      Object.assign(node, { type, bpmnType: def.bpmnType, width: def.width, height: def.height, originalLocalName: def.localName });
      node.isExpanded = isEmbeddedSubProcess(type) ? false : undefined;
      node.properties = { ...next.properties, ...node.properties };
      if (leavingStarter) {
        if (node.properties?.extensionAttributes?.[NOVA_NODE_KIND_ATTR] === STARTER_NODE_KIND) {
          const nextExt = { ...node.properties.extensionAttributes };
          delete nextExt[NOVA_NODE_KIND_ATTR];
          node.properties.extensionAttributes = nextExt;
        }
        if (Array.isArray(node.unknownAttributes) && node.unknownAttributes.some((attr) => attr?.name === NOVA_NODE_KIND_ATTR)) {
          node.unknownAttributes = node.unknownAttributes.filter((attr) => attr?.name !== NOVA_NODE_KIND_ATTR);
        }
      } else if (becomingStarter) {
        node.properties.extensionAttributes = {
          ...(node.properties.extensionAttributes || {}),
          [NOVA_NODE_KIND_ATTR]: STARTER_NODE_KIND,
        };
      }
      clearConnectedWaypoints(this._model, id);
      applyContainmentOperation(this._model, { type: 'reconcile' });
    });
    return true;
  }

  quickAdd(sourceId, type = 'userTask', preset = {}) {
    if (this._readOnly) return null;
    if (!this.allowsEdgeType('sequenceFlow')) return null;
    const source = getNode(this._model, sourceId);
    const def = NODE_DEFINITIONS[type];
    if (!source || elementScopeId(this._model, source) !== this.activeScopeId || !def || !this.canAddNode(type, 1, preset)) return null;
    const direction = this._model.settings?.direction || 'horizontal';
    const spacing = LAYOUT_DENSITIES[this._model.settings?.layoutDensity || 'balanced'] || LAYOUT_DENSITIES.balanced;
    const outgoingCount = this._model.edges.filter((edge) => edge.source === sourceId).length;
    const x = direction === 'vertical'
      ? source.x + source.width / 2 - def.width / 2
      : source.x + source.width + spacing.rankGap;
    const y = direction === 'vertical'
      ? source.y + source.height + spacing.rankGap
      : source.y + source.height / 2 - def.height / 2 + (outgoingCount ? outgoingCount * (def.height + spacing.nodeGap) : 0);
    let node;
    this._commit('quick-add', () => {
      node = createNode(type, Math.round(x), Math.round(y), { ...mergeNodePreset(preset), scopeId: elementScopeId(this._model, source) }, { i18n: this.i18n });
      this._model.nodes.push(node);
      this._model.edges.push(createEdge(sourceId, node.id, { name: NODE_DEFINITIONS[source.type]?.kind === 'gateway' ? this.i18n.t('modeling.branchName', { index: outgoingCount + 1 }) : '', scopeId: elementScopeId(this._model, source) }));
    });
    this.select({ kind: 'node', id: node.id });
    return node;
  }

  insertNodeOnEdge(edgeId, type = 'userTask', preset = {}) {
    if (this._readOnly) return null;
    if (!this.allowsEdgeType('sequenceFlow')) return null;
    const edge = getEdge(this._model, edgeId);
    const def = NODE_DEFINITIONS[type];
    if (!edge || (edge.type || 'sequenceFlow') !== 'sequenceFlow' || !def || !this.canAddNode(type, 1, preset)) return null;
    if (!['event', 'task', 'container', 'gateway'].includes(def.kind)) return null;
    if (def.eventStage === 'start' || def.eventStage === 'end') return null;
    const scopeId = elementScopeId(this._model, edge);
    const points = edgeWaypoints(this._model, edge);
    let midX = 160;
    let midY = 160;
    if (points.length >= 2) {
      let total = 0;
      const segments = [];
      for (let index = 0; index < points.length - 1; index += 1) {
        const a = points[index];
        const b = points[index + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        segments.push({ a, b, len });
        total += len;
      }
      if (total > 0.01) {
        let remaining = total / 2;
        for (const segment of segments) {
          if (remaining <= segment.len || segment === segments[segments.length - 1]) {
            const ratio = segment.len > 0.01 ? remaining / segment.len : 0.5;
            midX = segment.a.x + (segment.b.x - segment.a.x) * ratio;
            midY = segment.a.y + (segment.b.y - segment.a.y) * ratio;
            break;
          }
          remaining -= segment.len;
        }
      } else {
        midX = points[0].x;
        midY = points[0].y;
      }
    }
    const originalTarget = edge.target;
    let node;
    let outgoingEdge;
    this._commit('insert-node-on-edge', () => {
      node = createNode(type, Math.round(midX - def.width / 2), Math.round(midY - def.height / 2), {
        ...mergeNodePreset(preset),
        scopeId,
      }, { i18n: this.i18n });
      this._model.nodes.push(node);
      edge.target = node.id;
      edge.waypoints = null;
      outgoingEdge = createEdge(node.id, originalTarget, { scopeId });
      this._model.edges.push(outgoingEdge);
      applyContainmentOperation(this._model, { type: 'assign-node', nodeId: node.id });
      applyContainmentOperation(this._model, { type: 'reconcile' });
    });
    this.select({ kind: 'node', id: node.id });
    return { node, incomingEdge: edge, outgoingEdge };
  }

  _collectCopyableSnapshot(selection = this.selection) {
    const selectedNodes = selectedDiagramNodes(this._model, selection, this.activeScopeId);
    if (!selectedNodes.length) return null;
    const topLevelIds = new Set(selectedNodes.map((node) => node.id));
    const includedIds = new Set(topLevelIds);
    // Include attached boundary events and embedded subprocess descendants.
    for (const candidate of this._model.nodes) {
      if (isBoundaryEventNode(candidate) && topLevelIds.has(candidate.properties?.attachedToRef)) {
        includedIds.add(candidate.id);
      }
    }
    const descendantScopes = new Set();
    for (const node of selectedNodes) {
      if (isEmbeddedSubProcess(node)) {
        for (const scopeId of getDescendantScopeIds(this._model, node.id)) descendantScopes.add(scopeId);
      }
    }
    if (descendantScopes.size) {
      for (const candidate of this._model.nodes) {
        if (descendantScopes.has(elementScopeId(this._model, candidate))) includedIds.add(candidate.id);
      }
    }
    const nodes = this._model.nodes.filter((node) => includedIds.has(node.id)).map((node) => cloneModel(node));
    const edges = this._model.edges
      .filter((edge) => includedIds.has(edge.source) && includedIds.has(edge.target))
      .map((edge) => cloneModel(edge));
    return {
      nodes,
      edges,
      topLevelIds: [...topLevelIds],
      sourceScopeId: this.activeScopeId,
      pasteCount: 0,
    };
  }

  _materializeClonedElements(snapshot, { offset = { x: 32, y: 32 }, reason = 'duplicate' } = {}) {
    if (this._readOnly || !snapshot?.nodes?.length) return null;
    const typeCounts = new Map();
    let starterCount = 0;
    for (const node of snapshot.nodes) {
      if (!this.allowsNodeType(node.type)) return null;
      typeCounts.set(node.type, (typeCounts.get(node.type) || 0) + 1);
      if (isStarterTaskPreset(node.type, node)) starterCount += 1;
    }
    for (const [nodeType, count] of typeCounts) {
      if (!this.canAddNode(nodeType, count)) return null;
    }
    if (starterCount > 0 && !this.canAddNode('userTask', starterCount, STARTER_TASK_PRESET.preset)) return null;
    for (const edge of snapshot.edges || []) {
      if (!this.allowsEdgeType(edge.type || 'sequenceFlow')) return null;
    }
    const dx = Math.round(offset?.x ?? 32);
    const dy = Math.round(offset?.y ?? 32);
    const idMap = {};
    const topLevelOldIds = new Set(snapshot.topLevelIds || snapshot.nodes.map((node) => node.id));
    for (const node of snapshot.nodes) idMap[node.id] = uid(node.type);
    for (const edge of snapshot.edges || []) idMap[edge.id] = uid('Flow');

    const createdNodes = [];
    const createdEdges = [];
    const topLevelNewIds = [];
    this._commit(reason, () => {
      for (const sourceNode of snapshot.nodes) {
        const cloned = cloneModel(sourceNode);
        const oldId = sourceNode.id;
        const nextId = idMap[oldId];
        cloned.id = nextId;
        const oldScope = sourceNode.scopeId || snapshot.sourceScopeId || this.activeScopeId;
        const isTopLevel = topLevelOldIds.has(oldId) || !idMap[oldScope];
        cloned.scopeId = idMap[oldScope] || this.activeScopeId;
        if (isTopLevel) {
          cloned.x = Math.round((cloned.x || 0) + dx);
          cloned.y = Math.round((cloned.y || 0) + dy);
          topLevelNewIds.push(nextId);
        }
        if (cloned.containerId) {
          if (idMap[cloned.containerId]) cloned.containerId = idMap[cloned.containerId];
          else delete cloned.containerId;
        }
        if (cloned.defaultFlowId) {
          cloned.defaultFlowId = idMap[cloned.defaultFlowId] || '';
        }
        if (isBoundaryEventNode(cloned)) {
          const oldHost = cloned.properties?.attachedToRef;
          cloned.properties = {
            ...(cloned.properties || {}),
            attachedToRef: oldHost && idMap[oldHost] ? idMap[oldHost] : '',
          };
        }
        if (Array.isArray(cloned.properties?.flowNodeRefs)) {
          cloned.properties.flowNodeRefs = cloned.properties.flowNodeRefs
            .filter((ref) => Boolean(idMap[ref]))
            .map((ref) => idMap[ref]);
        }
        this._model.nodes.push(cloned);
        createdNodes.push(cloned);
      }
      for (const sourceEdge of snapshot.edges || []) {
        const cloned = cloneModel(sourceEdge);
        cloned.id = idMap[sourceEdge.id];
        cloned.source = idMap[sourceEdge.source];
        cloned.target = idMap[sourceEdge.target];
        const oldScope = sourceEdge.scopeId || snapshot.sourceScopeId || this.activeScopeId;
        cloned.scopeId = idMap[oldScope] || this.activeScopeId;
        if (Array.isArray(cloned.waypoints) && !idMap[oldScope]) {
          cloned.waypoints = cloned.waypoints.map((point) => ({ x: Math.round(point.x + dx), y: Math.round(point.y + dy) }));
        } else {
          cloned.waypoints = null;
        }
        this._model.edges.push(cloned);
        createdEdges.push(cloned);
      }
      for (const node of createdNodes) {
        if (elementScopeId(this._model, node) === this.activeScopeId) {
          applyContainmentOperation(this._model, { type: 'assign-node', nodeId: node.id });
        }
      }
      applyContainmentOperation(this._model, { type: 'reconcile' });
    });

    const nextSelection = topLevelNewIds.length === 1
      ? { kind: 'node', id: topLevelNewIds[0] }
      : topLevelNewIds.length > 1
        ? { kind: 'multi', items: topLevelNewIds.map((id) => ({ kind: 'node', id })) }
        : this.selection;
    if (nextSelection) this.select(nextSelection);
    const frozenIdMap = Object.freeze({ ...idMap });
    this._emit('elementsDuplicated', { idMap: frozenIdMap, nodes: cloneModel(createdNodes), edges: cloneModel(createdEdges), reason });
    this._onDuplicateElements?.(frozenIdMap, { nodes: cloneModel(createdNodes), edges: cloneModel(createdEdges), reason });
    return { idMap: frozenIdMap, nodes: createdNodes, edges: createdEdges };
  }

  copySelection(selection = this.selection) {
    const snapshot = this._collectCopyableSnapshot(selection);
    if (!snapshot) return null;
    this._clipboard = snapshot;
    return cloneModel({ nodes: snapshot.nodes, edges: snapshot.edges });
  }

  pasteClipboard({ offset = null } = {}) {
    if (this._readOnly || !this._clipboard?.nodes?.length) return null;
    this._clipboard.pasteCount += 1;
    const step = 32 * this._clipboard.pasteCount;
    const resolvedOffset = offset || { x: step, y: step };
    return this._materializeClonedElements(this._clipboard, { offset: resolvedOffset, reason: 'paste' });
  }

  duplicateSelection({ offset = { x: 32, y: 32 }, selection = this.selection } = {}) {
    if (this._readOnly) return null;
    const snapshot = this._collectCopyableSnapshot(selection);
    if (!snapshot) return null;
    return this._materializeClonedElements(snapshot, { offset, reason: 'duplicate' });
  }

  nudgeSelection(dx = 0, dy = 0, selection = this.selection) {
    if (this._readOnly || (!dx && !dy)) return false;
    const selected = selectedDiagramNodes(this._model, selection, this.activeScopeId);
    if (!selected.length) return false;
    const selectedIds = new Set(selected.map((node) => node.id));
    const movableIds = new Set(selectedIds);
    const containment = resolveContainment(this._model);
    for (const node of selected) {
      const kind = NODE_DEFINITIONS[node.type]?.kind;
      if (kind === 'participant') {
        for (const lane of containment.getParticipantLanes(node.id)) {
          movableIds.add(lane.id);
          for (const ref of lane.properties?.flowNodeRefs || []) movableIds.add(ref);
        }
      } else if (kind === 'lane' && (!node.containerId || selectedIds.has(node.containerId))) {
        for (const ref of node.properties?.flowNodeRefs || []) movableIds.add(ref);
      }
    }
    for (const candidate of this._model.nodes) {
      if (isBoundaryEventNode(candidate) && movableIds.has(candidate.properties?.attachedToRef)) {
        movableIds.add(candidate.id);
      }
    }
    const movable = this.getActiveGraph().nodes.filter((candidate) => movableIds.has(candidate.id));
    if (!movable.length) return false;
    this._commit('nudge-selection', () => {
      for (const candidate of movable) {
        candidate.x = Math.round(candidate.x + dx);
        candidate.y = Math.round(candidate.y + dy);
        clearConnectedWaypoints(this._model, candidate.id);
      }
      for (const id of selectedIds) applyContainmentOperation(this._model, { type: 'assign-node', nodeId: id });
      applyContainmentOperation(this._model, { type: 'reconcile' });
    });
    return true;
  }

  remove(selection = this.selection) {
    if (this._readOnly) return false;
    if (!selection || selection.kind === 'process') return false;
    const refs = selection.kind === 'multi' ? selection.items : [selection];
    const previousScopeId = this.activeScopeId;
    const requestedNodeIds = refs.filter((ref) => ref.kind === 'node').map((ref) => ref.id);
    let fallbackScopeId = this.activeScopeId;
    for (const id of requestedNodeIds) {
      if (id === fallbackScopeId || getDescendantScopeIds(this._model, id).has(fallbackScopeId)) fallbackScopeId = elementScopeId(this._model, getNode(this._model, id));
    }
    this._commit('remove', () => {
      const nodeIds = new Set(requestedNodeIds);
      const removedScopes = new Set();
      for (const id of requestedNodeIds) {
        const node = getNode(this._model, id);
        if (!isEmbeddedSubProcess(node)) continue;
        const descendantScopes = getDescendantScopeIds(this._model, id);
        for (const scopeId of descendantScopes) removedScopes.add(scopeId);
        for (const candidate of this._model.nodes) if (descendantScopes.has(elementScopeId(this._model, candidate))) nodeIds.add(candidate.id);
      }
      const edgeIds = new Set(refs.filter((ref) => ref.kind === 'edge').map((ref) => ref.id));
      for (const nodeId of nodeIds) applyContainmentOperation(this._model, { type: 'prepare-remove', nodeId });
      this._model.nodes = this._model.nodes.filter((node) => !nodeIds.has(node.id));
      for (const remaining of this._model.nodes) {
        if (isBoundaryEventNode(remaining) && nodeIds.has(remaining.properties?.attachedToRef)) {
          remaining.properties = { ...(remaining.properties || {}), attachedToRef: '' };
        }
      }
      this._model.edges = this._model.edges.filter((edge) => !edgeIds.has(edge.id) && !removedScopes.has(elementScopeId(this._model, edge)) && !nodeIds.has(edge.source) && !nodeIds.has(edge.target));
      applyContainmentOperation(this._model, { type: 'reconcile' });
    });
    if (!scopeExists(this._model, this.activeScopeId)) this.activeScopeId = scopeExists(this._model, fallbackScopeId) ? fallbackScopeId : this._model.id;
    this.select(this.activeScopeId === this._model.id ? { kind: 'process', id: this._model.id } : { kind: 'node', id: this.activeScopeId });
    if (previousScopeId !== this.activeScopeId) this._emit('scopeChanged', { activeScopeId: this.activeScopeId, scopePath: getScopePath(this._model, this.activeScopeId) });
    return true;
  }

  autoLayout(direction = this._model.settings?.direction || 'horizontal') { if (this._readOnly) return; this._commit('auto-layout', () => autoLayout(this.getActiveGraph(), { direction })); }
  beautify(options = {}) {
    if (this._readOnly) return;
    this._commit('beautify', () => {
      const graph = this.getActiveGraph();
      beautify(graph, options);
      this._model.settings = graph.settings;
    });
  }
  rerouteEdges(options = {}) {
    if (this._readOnly) return;
    this._commit('reroute-edges', () => {
      const edgeStyle = options.edgeStyle || this._model.settings?.edgeStyle || 'rounded';
      const cornerRadius = options.cornerRadius ?? this._model.settings?.cornerRadius ?? 16;
      this._model.settings = { ...(this._model.settings || {}), edgeStyle, cornerRadius };
      for (const edge of this.getActiveGraph().edges) Object.assign(edge, { waypoints: null, routeStyle: edgeStyle, cornerRadius });
    });
  }
  resetEdgeRoute(id) { return this.updateEdge(id, { waypoints: null }); }

  setEngine(engine) {
    if (this._readOnly) return false;
    if (!['flowable', 'activiti'].includes(engine) || engine === this._model.engine) return false;
    this._commit('set-engine', () => { this._model.engine = engine; });
    return true;
  }
  setPropertiesProfile(profile) {
    if (!['business', 'developer'].includes(profile) || profile === this.propertiesProfile) return false;
    this.propertiesProfile = profile;
    this._emit('propertiesProfileChanged', { profile });
    return true;
  }
  setValidationConfig(validation) {
    this._validation = normalizeValidationConfig(validation);
  }
  exportXml(engine, options) { return exportBpmn(this._model, engine, options); }
  importXml(xml, engine) { const model = importBpmn(xml, engine, { i18n: this.i18n }); this.setModel(model); return model; }

  validate() {
    const i18n = this.i18n;
    const issues = [];
    const starts = this._model.nodes.filter((node) => NODE_DEFINITIONS[node.type]?.eventStage === 'start');
    const ends = this._model.nodes.filter((node) => NODE_DEFINITIONS[node.type]?.eventStage === 'end');
    if (!starts.length) issues.push({ code: 'missingStartEvent', level: 'error', message: i18n.t('validation.missingStartEvent') });
    if (!ends.length) issues.push({ code: 'missingEndEvent', level: 'warning', message: i18n.t('validation.missingEndEvent') });
    const scopeIssues = getScopeIntegrityIssues(this._model);
    const invalidScopeEdges = new Set(scopeIssues.filter((issue) => issue.kind === 'edge').map((issue) => issue.id));
    for (const issue of scopeIssues.filter((item) => item.kind === 'node')) {
      issues.push({ code: 'invalidSubProcessScope', level: 'error', elementId: issue.id, message: i18n.t('validation.invalidSubProcessScope') });
    }
    for (const edge of this._model.edges) {
      if (!getNode(this._model, edge.source) || !getNode(this._model, edge.target)) issues.push({ code: 'edgeMissingNode', level: 'error', elementId: edge.id, message: i18n.t('validation.edgeMissingNode') });
      else if (invalidScopeEdges.has(edge.id)) issues.push({ code: 'edgeCrossScope', level: 'error', elementId: edge.id, message: i18n.t('validation.edgeCrossScope') });
      if ((edge.type || 'sequenceFlow') === 'sequenceFlow' && edge.source === edge.target) issues.push({ code: 'sequenceFlowSelfLoop', level: 'error', elementId: edge.id, message: i18n.t('validation.sequenceFlowSelfLoop') });
    }
    for (const node of this._model.nodes) {
      const definition = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
      const starter = isStarterTask(node, this._model, this._starterTask);
      if (this._validation.requireServiceTaskImplementation && node.type === 'serviceTask' && !node.properties?.implementation) {
        issues.push({ code: 'serviceTaskMissingImpl', level: 'warning', elementId: node.id, message: i18n.t('validation.serviceTaskMissingImpl', { name: node.name }) });
      }
      if (this._validation.requireUserTaskAssignee && node.type === 'userTask' && !starter && !node.properties?.assignee && !node.properties?.candidateUsers && !node.properties?.candidateGroups) {
        issues.push({ code: 'userTaskMissingAssignee', level: 'warning', elementId: node.id, message: i18n.t('validation.userTaskMissingAssignee', { name: node.name }) });
      }
      if (starter && !isStarterDirectlyAfterStart(node, this._model)) {
        issues.push({ code: 'starterMissingStartConnection', level: 'warning', elementId: node.id, message: i18n.t('validation.starterMissingStartConnection', { name: node.name || node.id }) });
      }
      if (definition.kind === 'boundary' && !node.properties?.attachedToRef) {
        issues.push({ code: 'boundaryMissingTarget', level: 'warning', elementId: node.id, message: i18n.t('validation.boundaryMissingTarget', { name: node.name }) });
      }
      for (const message of validateParallelGateway(this._model, node, { i18n })) {
        issues.push({ code: 'parallelGatewayInvalid', level: 'warning', elementId: node.id, message: i18n.t('validation.nodeIssue', { name: node.name, message }) });
      }
    }
    if (!this._validation.ignoreCodes.length) return issues;
    const ignored = new Set(this._validation.ignoreCodes);
    return issues.filter((issue) => !ignored.has(issue.code));
  }

  undo() {
    if (this._readOnly) return false;
    const previousScopeId = this.activeScopeId;
    const previousPath = getScopePath(this._model, previousScopeId);
    const model = this.history.undo(this._model);
    if (!model) return false;
    this._model = model;
    applyContainmentOperation(this._model, { type: 'reconcile' });
    this.activeScopeId = this._nearestAvailableScope(model, previousPath);
    this.selection = this.activeScopeId === model.id ? { kind: 'process', id: model.id } : { kind: 'node', id: this.activeScopeId };
    if (previousScopeId !== this.activeScopeId) this._emit('scopeChanged', { activeScopeId: this.activeScopeId, scopePath: getScopePath(model, this.activeScopeId) });
    this._emit('modelChanged', { reason: 'undo' });
    this._emit('selectionChanged', { selection: this.selection, element: this.getSelectedElement() });
    this._emit('historyChanged', { reason: 'undo' });
    return true;
  }

  redo() {
    if (this._readOnly) return false;
    const previousScopeId = this.activeScopeId;
    const previousPath = getScopePath(this._model, previousScopeId);
    const model = this.history.redo(this._model);
    if (!model) return false;
    this._model = model;
    applyContainmentOperation(this._model, { type: 'reconcile' });
    this.activeScopeId = this._nearestAvailableScope(model, previousPath);
    this.selection = this.activeScopeId === model.id ? { kind: 'process', id: model.id } : { kind: 'node', id: this.activeScopeId };
    if (previousScopeId !== this.activeScopeId) this._emit('scopeChanged', { activeScopeId: this.activeScopeId, scopePath: getScopePath(model, this.activeScopeId) });
    this._emit('modelChanged', { reason: 'redo' });
    this._emit('selectionChanged', { selection: this.selection, element: this.getSelectedElement() });
    this._emit('historyChanged', { reason: 'redo' });
    return true;
  }

  registerExtension(extension) {
    if (!extension?.id || typeof extension.setup !== 'function') throw new Error('Studio extension requires id and setup().');
    if (this._extensions.has(extension.id)) throw new Error(`Studio extension already registered: ${extension.id}`);
    const cleanup = extension.setup({ studio: this }) || (() => {});
    this._extensions.set(extension.id, cleanup);
    return () => { this._extensions.get(extension.id)?.(); this._extensions.delete(extension.id); };
  }

  destroy() {
    this._offI18n?.();
    this._offI18n = null;
    for (const cleanup of this._extensions.values()) cleanup?.();
    this._extensions.clear();
    this._listeners.clear();
  }
}

export function createStudioController(options) {
  return new BpmnStudioController(options);
}
