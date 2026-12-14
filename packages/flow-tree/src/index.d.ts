import type { I18nController, LocaleMessages, LocaleState } from '../../i18n/src/index.js';
import type { ProcessModel } from '../../core/src/index.js';
import type { RuntimeSnapshot } from '../../runtime/src/index.js';

export type FlowTreeEngine = 'flowable' | 'activiti';
export type FlowTreeRouteType = 'conditionRoute' | 'parallelRoute' | 'inclusiveRoute';
export type FlowTreeBranchType = 'conditionBranch' | 'parallelBranch' | 'inclusiveBranch';
export type FlowTreeBuiltinNodeType =
  | 'starter'
  | 'approver'
  | 'cc'
  | 'handler'
  | FlowTreeRouteType
  | FlowTreeBranchType
  | 'delay'
  | 'trigger'
  | 'subFlow'
  | 'end';

export interface FlowTreeTargetRef {
  id: string;
  name: string;
}

export interface FlowTreeTargetGroup {
  users: FlowTreeTargetRef[];
  roles: FlowTreeTargetRef[];
  departments: FlowTreeTargetRef[];
}

export type FlowTreeFormPermission = 'editable' | 'readonly' | 'hidden';

export interface FlowTreeConditionRule {
  id: string;
  field: string;
  fieldLabel?: string;
  fieldType?: 'string' | 'number' | 'date' | 'boolean' | 'select' | 'user' | 'department';
  operator: string;
  value?: string;
  valueMax?: string;
  valueLabel?: string;
}

export interface FlowTreeConditionGroup {
  id: string;
  logic: 'AND' | 'OR';
  rules: FlowTreeConditionRule[];
}

export interface FlowTreeNodeBase {
  id: string;
  type: string;
  name: string;
  config?: Record<string, any>;
  extensionAttributes?: Record<string, string>;
}

export interface FlowTreeBranchNode extends FlowTreeNodeBase {
  type: FlowTreeBranchType;
  priority: number;
  isDefault?: boolean;
  steps: FlowTreeStep[];
}

export interface FlowTreeRouteNode {
  id: string;
  type: FlowTreeRouteType;
  name: string;
  branches: FlowTreeBranchNode[];
}

export type FlowTreeStep = FlowTreeNodeBase | FlowTreeRouteNode;

export interface FlowTreeDocument {
  schemaVersion: 1;
  id: string;
  name: string;
  engine: FlowTreeEngine;
  description?: string;
  starter: FlowTreeNodeBase;
  steps: FlowTreeStep[];
  end: FlowTreeNodeBase;
  settings: {
    direction: 'vertical' | 'horizontal';
    starterCompileMode: 'startAndUserTask' | 'startEvent';
    ccCompileMode: 'serviceTask' | 'executionListener';
    autoDeduplicateApprovers: 'none' | 'consecutive' | 'all';
    allowWithdraw: boolean;
  };
  properties?: {
    documentation?: string;
    extensionAttributes?: Record<string, string>;
  };
}

export interface FlowTreeValidationIssue {
  id: string;
  level: 'error' | 'warning';
  code: string;
  nodeId: string | null;
  message: string;
}

export type FlowTreeContainerRef =
  | { kind: 'root' }
  | { kind: 'branch'; branchId: string; routeId?: string }
  | { kind: 'embedded'; subFlowId: string };

export type FlowTreeSelection =
  | { kind: 'process'; id: string }
  | { kind: 'node'; id: string };

export interface FlowTreeCustomNodeDescriptor {
  type: string;
  label: string;
  description?: string;
  iconId?: string;
  tone?: string;
  group?: string;
  defaultConfig?: Record<string, any> | (() => Record<string, any>);
  formatSummary?: (node: FlowTreeNodeBase, context: { i18n: I18nController }) => string;
  validate?: (node: FlowTreeNodeBase, context: { document: FlowTreeDocument; i18n: I18nController }) => Array<{ level?: 'error' | 'warning'; code?: string; message: string }>;
  compileToBpmn?: (node: FlowTreeNodeBase, context: any) => any;
}

export class FlowTreeNodeRegistry {
  constructor(descriptors?: FlowTreeCustomNodeDescriptor[]);
  register(descriptor: FlowTreeCustomNodeDescriptor): () => void;
  resolve(type: string): any;
  has(type: string): boolean;
  listInsertable(): any[];
  list(): any[];
}

export interface FlowTreeControllerState {
  document: FlowTreeDocument;
  selection: FlowTreeSelection | null;
  selectedNode: FlowTreeNodeBase | FlowTreeRouteNode | null;
  collapsedBranches: string[];
  canUndo: boolean;
  canRedo: boolean;
  engine: FlowTreeEngine;
  nodeCount: number;
  validationIssues: FlowTreeValidationIssue[];
  locale: string;
}

export type FlowTreeValidator = (
  document: FlowTreeDocument,
  context: {
    defaultIssues: FlowTreeValidationIssue[];
    i18n: I18nController;
    nodeRegistry: FlowTreeNodeRegistry;
  },
) => FlowTreeValidationIssue[];

export interface FlowTreeControllerOptions {
  document?: Partial<FlowTreeDocument> | null;
  engine?: FlowTreeEngine;
  historyLimit?: number;
  nodeRegistry?: FlowTreeNodeRegistry | null;
  customNodes?: FlowTreeCustomNodeDescriptor[];
  /** Whitelist of insertable node types (e.g. `['approver', 'conditionRoute', 'parallelRoute', 'delay']`). `null` allows all. */
  allowedNodeTypes?: readonly string[] | null;
  /** Default options forwarded to `compileToBpmn` / `exportXml` (e.g. `{ pureTopology: true }`). */
  compileOptions?: Record<string, any> | null;
  /** Optional host validator replacing or refining the built-in validation issues. */
  validator?: FlowTreeValidator | null;
  compiler?: {
    compile?: (doc: FlowTreeDocument, options?: any) => ProcessModel;
    exportXml?: (doc: FlowTreeDocument, engine?: FlowTreeEngine, options?: any) => string;
    importXml?: (xml: string, engine?: FlowTreeEngine, options?: any) => { document: FlowTreeDocument | null; compatible: boolean; diagnostics: any[]; bpmnModel?: ProcessModel };
  } | null;
  i18n?: I18nController | null;
  locale?: string;
  messages?: LocaleMessages;
}

export class FlowTreeController {
  readonly i18n: I18nController;
  readonly nodeRegistry: FlowTreeNodeRegistry;
  readonly document: FlowTreeDocument;
  readonly commands: {
    insertStep(containerRef: FlowTreeContainerRef, index: number, nodeType: string, overrides?: Record<string, any>): FlowTreeStep | null;
    insertRoute(containerRef: FlowTreeContainerRef, index: number, routeType: FlowTreeRouteType, options?: Record<string, any>): FlowTreeRouteNode | null;
    addBranch(routeId: string, overrides?: Record<string, any>): FlowTreeBranchNode | null;
    reorderBranch(routeId: string, fromIndex: number, toIndex: number): boolean;
    duplicateNode(nodeId: string): FlowTreeStep | FlowTreeBranchNode | null;
    removeNode(nodeId: string): boolean;
    moveNode(nodeId: string, targetContainerRef: FlowTreeContainerRef, targetIndex: number): boolean;
    canMoveNode(nodeId: string, targetContainerRef: FlowTreeContainerRef): boolean;
    updateDocument(patch: Partial<FlowTreeDocument>): boolean;
    updateNode(nodeId: string, patch: Record<string, any>): boolean;
    updateNodeConfig(nodeId: string, configPatch: Record<string, any>): boolean;
    setEngine(engine: FlowTreeEngine): boolean;
    select(selection: FlowTreeSelection | null): boolean;
    toggleBranchCollapse(branchId: string): boolean;
    undo(): boolean;
    redo(): boolean;
  };
  constructor(options?: FlowTreeControllerOptions);
  setCompiler(compiler: FlowTreeControllerOptions['compiler']): void;
  getAllowedNodeTypes(): readonly string[] | null;
  setAllowedNodeTypes(allowedNodeTypes: readonly string[] | null): readonly string[] | null;
  allowsNodeType(nodeType: string): boolean;
  getCompileOptions(): Readonly<Record<string, any>> | null;
  setCompileOptions(compileOptions: Record<string, any> | null): Readonly<Record<string, any>> | null;
  setValidator(validator: FlowTreeValidator | null): void;
  refresh(): void;
  setLocale(locale?: string | null, messages?: LocaleMessages | null): LocaleState;
  getLocale(): LocaleState;
  subscribe(listener: (event: { type: string; state: FlowTreeControllerState; [key: string]: any }) => void): () => void;
  getSelectedNode(): FlowTreeNodeBase | FlowTreeRouteNode | null;
  getState(): FlowTreeControllerState;
  setDocument(nextDocument: Partial<FlowTreeDocument>, options?: { resetHistory?: boolean }): FlowTreeDocument;
  select(selection: FlowTreeSelection | null): boolean;
  insertStep(containerRef: FlowTreeContainerRef, index: number, nodeType: string, overrides?: Record<string, any>): FlowTreeStep | null;
  insertRoute(containerRef: FlowTreeContainerRef, index: number, routeType: FlowTreeRouteType, options?: Record<string, any>): FlowTreeRouteNode | null;
  addBranch(routeId: string, overrides?: Record<string, any>): FlowTreeBranchNode | null;
  reorderBranch(routeId: string, fromIndex: number, toIndex: number): boolean;
  duplicateNode(nodeId: string): FlowTreeStep | FlowTreeBranchNode | null;
  removeNode(nodeId: string): boolean;
  canMoveNode(nodeId: string, targetContainerRef: FlowTreeContainerRef): boolean;
  moveNode(nodeId: string, targetContainerRef: FlowTreeContainerRef, targetIndex: number): boolean;
  updateDocument(patch: Partial<FlowTreeDocument>): boolean;
  updateNode(nodeId: string, patch: Record<string, any>): boolean;
  updateNodeConfig(nodeId: string, configPatch: Record<string, any>): boolean;
  setEngine(engine: FlowTreeEngine): boolean;
  isBranchCollapsed(branchId: string): boolean;
  toggleBranchCollapse(branchId: string): boolean;
  validate(): FlowTreeValidationIssue[];
  undo(): boolean;
  redo(): boolean;
  toJSON(): FlowTreeDocument;
  fromJSON(json: string | Partial<FlowTreeDocument>, options?: { resetHistory?: boolean }): FlowTreeDocument;
  compileToBpmn(options?: Record<string, any>): ProcessModel;
  exportXml(engine?: FlowTreeEngine, options?: Record<string, any>): string;
  importXml(xml: string, engine?: FlowTreeEngine, options?: Record<string, any>): { document: FlowTreeDocument | null; compatible: boolean; diagnostics: any[]; bpmnModel?: ProcessModel };
  destroy(): void;
}

export const FLOW_TREE_SCHEMA_VERSION: 1;
export const FLOW_TREE_ROUTE_TYPES: readonly FlowTreeRouteType[];
export const FLOW_TREE_BRANCH_TYPES: readonly FlowTreeBranchType[];
export const CONDITION_OPERATORS: readonly any[];
export const FLOW_TREE_NODE_DEFINITIONS: Record<string, any>;

export function createDefaultFlowTreeNodeRegistry(customTypes?: FlowTreeCustomNodeDescriptor[]): FlowTreeNodeRegistry;
export function createFlowTreeController(options?: FlowTreeControllerOptions): FlowTreeController;
export function createEmptyFlowTree(engine?: FlowTreeEngine, options?: any): FlowTreeDocument;
export function createSampleFlowTree(engine?: FlowTreeEngine, options?: any): FlowTreeDocument;
export function createSampleFlowTreeRuntime(doc?: FlowTreeDocument | null, options?: any): RuntimeSnapshot;
export function createSampleFlowTreeDataProviders(options?: any): Record<string, any>;
export function createFlowTreeNode(type: string, overrides?: Record<string, any>, options?: any): FlowTreeStep;
export function createFlowTreeRoute(routeType: FlowTreeRouteType, overrides?: Record<string, any>, options?: any): FlowTreeRouteNode;
export function createFlowTreeBranch(routeType: FlowTreeRouteType, overrides?: Record<string, any>, options?: any): FlowTreeBranchNode;
export function createEmptyConditionGroup(overrides?: Partial<FlowTreeConditionGroup>): FlowTreeConditionGroup;
export function createEmptyConditionRule(overrides?: Partial<FlowTreeConditionRule>): FlowTreeConditionRule;
export function normalizeFlowTreeDocument(input: Partial<FlowTreeDocument>, options?: any): FlowTreeDocument;
export function cloneFlowTree<T>(value: T): T;
export function isRouteNode(node: any): node is FlowTreeRouteNode;
export function isBranchNode(node: any): node is FlowTreeBranchNode;
export function walkFlowTree(doc: FlowTreeDocument, visitor: (node: any, info: any) => void): void;
export function collectAllFlowTreeNodes(doc: FlowTreeDocument): any[];
export function findFlowTreeNode(doc: FlowTreeDocument, nodeId: string): any;
export function findFlowTreeNodeLocation(doc: FlowTreeDocument, nodeId: string): any;
export function countFlowTreeVisibleCards(doc: FlowTreeDocument): number;
export function countBranchSteps(branch: FlowTreeBranchNode): number;
export function formatFlowTreeNodeSummary(node: any, options?: any): string;
export function validateFlowTree(doc: FlowTreeDocument, options?: any): FlowTreeValidationIssue[];
export function resolveFlowTreeTypeLabel(type: string, options?: any): string;
