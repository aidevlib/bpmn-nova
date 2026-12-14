import { HistoryStack } from '../../core/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import {
  cloneFlowTree,
  createDefaultFlowTreeNodeRegistry,
  isRouteNode,
  normalizeFlowTreeDocument,
} from './schema.js';
import {
  addBranchToRoute,
  canMoveFlowTreeNode,
  countFlowTreeVisibleCards,
  duplicateFlowTreeNode,
  findFlowTreeNode,
  insertRouteAt,
  insertStepAt,
  moveFlowTreeNode,
  removeFlowTreeNode,
  reorderRouteBranch,
  updateFlowTreeNode,
  updateFlowTreeNodeConfig,
} from './operations.js';
import {
  isFlowTreeNodeTypeAllowed,
  normalizeAllowedNodeTypes,
  validateFlowTree,
} from './validate.js';
import { createEmptyFlowTree } from './sample.js';

export class FlowTreeController {
  constructor(options = {}) {
    const {
      document: initialDocument = null,
      engine = 'flowable',
      historyLimit = 80,
      nodeRegistry = null,
      customNodes = [],
      allowedNodeTypes = null,
      compileOptions = null,
      validator = null,
      compiler = null,
      i18n = null,
      locale,
      messages,
    } = options;

    this._ownsI18n = !i18n;
    this.i18n = i18n ? resolveI18n(i18n) : createI18n({ locale, messages });
    this.nodeRegistry = nodeRegistry || createDefaultFlowTreeNodeRegistry(customNodes);
    this._allowedNodeTypes = normalizeAllowedNodeTypes(allowedNodeTypes);
    this._compileOptions = compileOptions && typeof compileOptions === 'object' ? { ...compileOptions } : null;
    this._validator = typeof validator === 'function' ? validator : null;
    this._compiler = compiler || null;
    this._document = initialDocument
      ? normalizeFlowTreeDocument(initialDocument, { i18n: this.i18n, nodeRegistry: this.nodeRegistry })
      : createEmptyFlowTree(engine, { i18n: this.i18n, nodeRegistry: this.nodeRegistry });
    this.history = new HistoryStack(historyLimit);
    this.selection = { kind: 'node', id: this._document.starter.id };
    this._collapsedBranches = new Set();
    this._listeners = new Set();

    this.commands = Object.freeze({
      insertStep: (containerRef, index, nodeType, overrides) => this.insertStep(containerRef, index, nodeType, overrides),
      insertRoute: (containerRef, index, routeType, options) => this.insertRoute(containerRef, index, routeType, options),
      addBranch: (routeId, overrides) => this.addBranch(routeId, overrides),
      reorderBranch: (routeId, fromIndex, toIndex) => this.reorderBranch(routeId, fromIndex, toIndex),
      duplicateNode: (nodeId) => this.duplicateNode(nodeId),
      removeNode: (nodeId) => this.removeNode(nodeId),
      moveNode: (nodeId, targetContainerRef, targetIndex) => this.moveNode(nodeId, targetContainerRef, targetIndex),
      canMoveNode: (nodeId, targetContainerRef) => this.canMoveNode(nodeId, targetContainerRef),
      updateDocument: (patch) => this.updateDocument(patch),
      updateNode: (nodeId, patch) => this.updateNode(nodeId, patch),
      updateNodeConfig: (nodeId, configPatch) => this.updateNodeConfig(nodeId, configPatch),
      setEngine: (nextEngine) => this.setEngine(nextEngine),
      select: (selection) => this.select(selection),
      toggleBranchCollapse: (branchId) => this.toggleBranchCollapse(branchId),
      undo: () => this.undo(),
      redo: () => this.redo(),
    });

    this._offI18n = this.i18n.subscribe((state) => {
      this._emit('localeChanged', { locale: state.locale, resolvedLocale: state.resolvedLocale });
    });
  }

  get document() { return this._document; }

  setCompiler(compiler) {
    this._compiler = compiler || null;
  }

  getAllowedNodeTypes() {
    return this._allowedNodeTypes ? Object.freeze([...this._allowedNodeTypes]) : null;
  }

  setAllowedNodeTypes(allowedNodeTypes) {
    this._allowedNodeTypes = normalizeAllowedNodeTypes(allowedNodeTypes);
    this._emit('viewChanged', { allowedNodeTypes: this.getAllowedNodeTypes() });
    return this.getAllowedNodeTypes();
  }

  allowsNodeType(nodeType) {
    return isFlowTreeNodeTypeAllowed(nodeType, this._allowedNodeTypes);
  }

  getCompileOptions() {
    return this._compileOptions ? Object.freeze({ ...this._compileOptions }) : null;
  }

  setCompileOptions(compileOptions) {
    this._compileOptions = compileOptions && typeof compileOptions === 'object' ? { ...compileOptions } : null;
    return this.getCompileOptions();
  }

  setValidator(validator) {
    this._validator = typeof validator === 'function' ? validator : null;
    this._emit('viewChanged', { reason: 'validator' });
  }

  refresh() {
    this._emit('viewChanged', { reason: 'refresh' });
  }

  setLocale(locale, messages) {
    this.i18n.setLocale(locale, messages);
    return this.getLocale();
  }

  getLocale() {
    return this.i18n.getState();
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
    this.history.capture(this._document);
    const result = mutator();
    this._emit('documentChanged', { reason });
    this._emit('historyChanged', { reason });
    return result;
  }

  getSelectedNode() {
    if (!this.selection || this.selection.kind !== 'node') return null;
    return findFlowTreeNode(this._document, this.selection.id);
  }

  getState() {
    const validationIssues = this.validate();
    return {
      document: cloneFlowTree(this._document),
      selection: this.selection ? cloneFlowTree(this.selection) : null,
      selectedNode: cloneFlowTree(this.getSelectedNode()),
      collapsedBranches: [...this._collapsedBranches],
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      engine: this._document.engine,
      nodeCount: countFlowTreeVisibleCards(this._document),
      validationIssues,
      locale: this.i18n.locale,
    };
  }

  setDocument(nextDocument, { resetHistory = true } = {}) {
    this._document = normalizeFlowTreeDocument(nextDocument, { i18n: this.i18n, nodeRegistry: this.nodeRegistry });
    if (resetHistory) this.history = new HistoryStack(this.history.limit);
    this._collapsedBranches.clear();
    this.selection = { kind: 'node', id: this._document.starter.id };
    this._emit('documentChanged', { reason: 'set-document' });
    this._emit('selectionChanged', { selection: this.selection, node: this.getSelectedNode() });
    this._emit('historyChanged', { reason: 'set-document' });
    return cloneFlowTree(this._document);
  }

  select(selection) {
    if (!selection || selection.kind === 'process') {
      this.selection = { kind: 'process', id: this._document.id };
      this._emit('selectionChanged', { selection: this.selection, node: null });
      return true;
    }
    if (selection.kind === 'node') {
      const target = findFlowTreeNode(this._document, selection.id);
      if (!target) return false;
      this.selection = { kind: 'node', id: target.id };
      this._emit('selectionChanged', { selection: this.selection, node: target });
      return true;
    }
    return false;
  }

  insertStep(containerRef, index, nodeType, overrides = {}) {
    if (!this.allowsNodeType(nodeType)) return null;
    const def = this.nodeRegistry.resolve(nodeType);
    if (def?.kind === 'route') return this.insertRoute(containerRef, index, nodeType, overrides);
    let created = null;
    this._commit('insert-step', () => {
      created = insertStepAt(this._document, containerRef, index, nodeType, overrides, {
        i18n: this.i18n,
        nodeRegistry: this.nodeRegistry,
      });
    });
    if (created) this.select({ kind: 'node', id: created.id });
    return created;
  }

  insertRoute(containerRef, index, routeType, options = {}) {
    if (!this.allowsNodeType(routeType)) return null;
    let created = null;
    this._commit('insert-route', () => {
      created = insertRouteAt(this._document, containerRef, index, routeType, {
        ...options,
        i18n: this.i18n,
        nodeRegistry: this.nodeRegistry,
      });
    });
    if (created?.branches?.[0]) {
      this.select({ kind: 'node', id: created.branches[0].id });
    }
    return created;
  }

  addBranch(routeId, overrides = {}) {
    let created = null;
    this._commit('add-branch', () => {
      created = addBranchToRoute(this._document, routeId, overrides, {
        i18n: this.i18n,
        nodeRegistry: this.nodeRegistry,
      });
    });
    if (created) this.select({ kind: 'node', id: created.id });
    return created;
  }

  reorderBranch(routeId, fromIndex, toIndex) {
    let moved = false;
    this._commit('reorder-branch', () => {
      moved = reorderRouteBranch(this._document, routeId, fromIndex, toIndex);
    });
    return moved;
  }

  duplicateNode(nodeId) {
    const target = findFlowTreeNode(this._document, nodeId);
    if (!target || !this.allowsNodeType(target.type)) return null;
    let copy = null;
    this._commit('duplicate-node', () => {
      copy = duplicateFlowTreeNode(this._document, nodeId);
    });
    if (copy) {
      const selectId = isRouteNode(copy) ? copy.branches?.[0]?.id : copy.id;
      if (selectId) this.select({ kind: 'node', id: selectId });
    }
    return copy;
  }

  removeNode(nodeId) {
    let removed = false;
    this._commit('remove-node', () => {
      removed = removeFlowTreeNode(this._document, nodeId);
    });
    if (!removed) return false;
    if (this.selection?.kind === 'node' && !findFlowTreeNode(this._document, this.selection.id)) {
      this.select({ kind: 'node', id: this._document.starter.id });
    }
    return true;
  }

  canMoveNode(nodeId, targetContainerRef) {
    return canMoveFlowTreeNode(this._document, nodeId, targetContainerRef);
  }

  moveNode(nodeId, targetContainerRef, targetIndex) {
    if (!this.canMoveNode(nodeId, targetContainerRef)) return false;
    let moved = false;
    this._commit('move-node', () => {
      moved = moveFlowTreeNode(this._document, nodeId, targetContainerRef, targetIndex);
    });
    if (moved) this.select({ kind: 'node', id: nodeId });
    return moved;
  }

  updateDocument(patch = {}) {
    this._commit('update-document', () => {
      if (patch.settings && typeof patch.settings === 'object') {
        this._document.settings = { ...this._document.settings, ...cloneFlowTree(patch.settings) };
      }
      if (patch.properties && typeof patch.properties === 'object') {
        this._document.properties = { ...(this._document.properties || {}), ...cloneFlowTree(patch.properties) };
      }
      for (const [key, value] of Object.entries(patch)) {
        if (['settings', 'properties', 'starter', 'steps', 'end', 'schemaVersion'].includes(key)) continue;
        this._document[key] = cloneFlowTree(value);
      }
    });
    return true;
  }

  updateNode(nodeId, patch = {}) {
    if (!findFlowTreeNode(this._document, nodeId)) return false;
    this._commit('update-node', () => {
      updateFlowTreeNode(this._document, nodeId, patch);
    });
    return true;
  }

  updateNodeConfig(nodeId, configPatch = {}) {
    if (!findFlowTreeNode(this._document, nodeId)) return false;
    this._commit('update-node-config', () => {
      updateFlowTreeNodeConfig(this._document, nodeId, configPatch);
    });
    return true;
  }

  setEngine(engine) {
    if (!['flowable', 'activiti'].includes(engine) || engine === this._document.engine) return false;
    this._commit('set-engine', () => {
      this._document.engine = engine;
    });
    return true;
  }

  isBranchCollapsed(branchId) {
    return this._collapsedBranches.has(branchId);
  }

  toggleBranchCollapse(branchId) {
    if (!branchId) return false;
    if (this._collapsedBranches.has(branchId)) this._collapsedBranches.delete(branchId);
    else this._collapsedBranches.add(branchId);
    this._emit('viewChanged', { collapsedBranches: [...this._collapsedBranches] });
    return this._collapsedBranches.has(branchId);
  }

  validate() {
    const defaultIssues = validateFlowTree(this._document, {
      i18n: this.i18n,
      nodeRegistry: this.nodeRegistry,
      allowedNodeTypes: this._allowedNodeTypes,
    });
    if (this._validator) {
      const custom = this._validator(cloneFlowTree(this._document), {
        defaultIssues,
        i18n: this.i18n,
        nodeRegistry: this.nodeRegistry,
      });
      if (Array.isArray(custom)) return custom;
    }
    return defaultIssues;
  }

  undo() {
    const previous = this.history.undo(this._document);
    if (!previous) return false;
    this._document = previous;
    if (this.selection?.kind === 'node' && !findFlowTreeNode(this._document, this.selection.id)) {
      this.selection = { kind: 'node', id: this._document.starter.id };
    }
    this._emit('documentChanged', { reason: 'undo' });
    this._emit('selectionChanged', { selection: this.selection, node: this.getSelectedNode() });
    this._emit('historyChanged', { reason: 'undo' });
    return true;
  }

  redo() {
    const next = this.history.redo(this._document);
    if (!next) return false;
    this._document = next;
    if (this.selection?.kind === 'node' && !findFlowTreeNode(this._document, this.selection.id)) {
      this.selection = { kind: 'node', id: this._document.starter.id };
    }
    this._emit('documentChanged', { reason: 'redo' });
    this._emit('selectionChanged', { selection: this.selection, node: this.getSelectedNode() });
    this._emit('historyChanged', { reason: 'redo' });
    return true;
  }

  toJSON() {
    return cloneFlowTree(this._document);
  }

  fromJSON(json, options = {}) {
    const parsed = typeof json === 'string' ? JSON.parse(json) : json;
    return this.setDocument(parsed, options);
  }

  compileToBpmn(options = {}) {
    if (!this._compiler?.compile) throw new Error('No BPMN compiler attached to FlowTreeController.');
    return this._compiler.compile(this._document, {
      ...(this._compileOptions || {}),
      ...options,
      i18n: this.i18n,
      nodeRegistry: this.nodeRegistry,
    });
  }

  exportXml(engine = this._document.engine, options = {}) {
    if (!this._compiler?.exportXml) throw new Error('No BPMN XML exporter attached to FlowTreeController.');
    return this._compiler.exportXml(this._document, engine, {
      ...(this._compileOptions || {}),
      ...options,
      i18n: this.i18n,
      nodeRegistry: this.nodeRegistry,
    });
  }

  importXml(xml, engine, options = {}) {
    if (!this._compiler?.importXml) throw new Error('No BPMN XML importer attached to FlowTreeController.');
    const result = this._compiler.importXml(xml, engine, { i18n: this.i18n, nodeRegistry: this.nodeRegistry, ...options });
    if (result?.document) {
      this.setDocument(result.document, { resetHistory: options.resetHistory !== false });
    }
    return result;
  }

  destroy() {
    this._offI18n?.();
    this._offI18n = null;
    this._listeners.clear();
  }
}

export function createFlowTreeController(options = {}) {
  return new FlowTreeController(options);
}
