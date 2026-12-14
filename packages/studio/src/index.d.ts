export * from '../../i18n/src/index.js'
export * from '../../core/src/index.js'
export * from '../../bpmn-model/src/index.js'
export * from '../../runtime/src/index.js'
export * from '../../theme/src/index.js'
export * from '../../export-svg/src/index.js'
export * from '../../designer/src/index.js'
export * from '../../viewer/src/index.js'
export * from '../../engine-flowable/src/index.js'
export * from '../../engine-activiti/src/index.js'
export * from '../../properties/src/index.js'
export * from '../../icons/src/index.js'
export * from '../../palette/src/index.js'

import type {
  BpmnEdge,
  BpmnNode,
  EdgeType,
  ElementSelection,
  EngineId,
  LayoutOptions,
  NodeType,
  Point,
  ProcessModel,
  SelectionRect,
  StarterTaskMatchOptions,
  StarterTaskPreset,
} from '../../core/src/index.js'
import type { ExportBpmnOptions } from '../../bpmn-model/src/index.js'
import type { IconRegistry } from '../../icons/src/index.js'
import type { PaletteRegistry } from '../../palette/src/index.js'
import type { PropertiesRegistry } from '../../properties/src/index.js'
import type {
  EdgeLabelResolver,
  EdgeLabelResolverContext,
  EdgeStartMarker,
  ElementBadgesMap,
  NodeBadge,
  NodeBadgeKind,
  NodeBadgePlacement,
  NodeBadgeTone,
  NodeDecoration,
  NodeDecorationResolver,
  NodeDecorationResolverContext,
  NodeSubtitleResolver,
  NormalizedNodeBadge,
  ResolvedNodeDecoration,
} from '../../node-presentation/src/index.js'
import type {
  DiagramNodeRenderer,
  DiagramRendererOptions,
  QuickMenuItem,
  QuickMenuProvider,
  QuickMenuProviderContext,
  QuickMenuSection,
} from '../../renderer-svg/src/index.js'
import type { RuntimeTimelineSvgRenderer, SvgExportArtifact, SvgExportOptions, SvgExportPreviewController, SvgNodeRenderer } from '../../export-svg/src/index.js'
import type {
  ActivityInstance as RuntimeActivityInstance,
  ProcessInstanceSnapshot as RuntimeProcessInstanceSnapshot,
  RuntimeTimeFormatOptions,
  RuntimeTimeFormatter,
} from '../../runtime/src/index.js'
import type {
  I18nController,
  NovaI18nState,
  NovaLocale,
  NovaMessagesOverride,
} from '../../i18n/src/index.js'
import type { NovaThemeInput, NovaThemeMode, NovaThemeState, RuntimeAppearanceOptions, RuntimeAppearanceResolver } from '../../theme/src/index.js'
import type {
  RuntimeDetailsRenderer,
  RuntimeTransitionDetailsRenderer,
} from '../../viewer/src/index.js'

export type { ExportBpmnOptions } from '../../bpmn-model/src/index.js'
export type {
  EdgeLabelResolver,
  EdgeLabelResolverContext,
  EdgeStartMarker,
  ElementBadgesMap,
  NodeBadge,
  NodeBadgeKind,
  NodeBadgePlacement,
  NodeBadgeTone,
  NodeDecoration,
  NodeDecorationResolver,
  NodeDecorationResolverContext,
  NodeSubtitleResolver,
  NodeSubtitleResolverContext,
  NormalizedNodeBadge,
  ResolvedNodeDecoration,
} from '../../node-presentation/src/index.js'
export type {
  QuickMenuItem,
  QuickMenuProvider,
  QuickMenuProviderContext,
  QuickMenuSection,
} from '../../renderer-svg/src/index.js'

// Aggregate compatibility surface. Studio re-exports the package-level types,
// and keeps these frequently consumed declarations visible at its own entry.
export interface ScopedElement { scopeId?: string }
export type NodeVisualSurface = 'palette' | 'canvas' | 'viewer' | 'timeline'
export interface NodeRendererContext {
  container: HTMLElement
  node: BpmnNode
  mode: 'design' | 'viewer' | 'instance'
  renderSemanticIcon(target?: Element, options?: { className?: string; title?: string }): SVGSVGElement | null
}
export function hydrateIcons(root: ParentNode, registry: IconRegistry): void
export type PropertyEntryType =
  | 'text' | 'textarea' | 'code' | 'expression' | 'number' | 'select' | 'switch' | 'range' | 'readonly' | 'action' | 'tags'
  | 'table' | 'branchList' | 'flow-list' | 'node-list' | 'user-select' | 'form-select' | 'process-select' | 'resource-select' | 'node-select'
  | (string & {})
export interface PropertyEntry {
  id: string
  type?: PropertyEntryType
  label?: string
  iconId?: string
  relation?: 'source' | 'target'
}
export interface GatewayRoleResolution {
  topologyComplete: boolean
  [key: string]: unknown
}

export interface RuntimeTransitionRouteOptions {
  occupiedRoutes?: Array<Point[] | { points: Point[] }>
  obstacles?: SelectionRect[]
  labelSize?: { width: number; height: number }
  nodeClearance?: number
  laneGap?: number
  laneSpacing?: number
  nearParallelDistance?: number
  anchorOverlapTolerance?: number
  maxLanesPerSide?: number
}
export interface RuntimeTransitionRoute {
  points: Point[]
  labelPoint: Point
  direction: 'horizontal' | 'vertical'
  laneSide: 'top' | 'bottom' | 'left' | 'right'
  laneIndex: number
  sourceSide: 'top' | 'right' | 'bottom' | 'left'
  targetSide: 'top' | 'right' | 'bottom' | 'left'
  anchorStrategy: 'outer-same-side' | 'flow-axis-fallback'
  portConflicts: number
}
export function routeRuntimeTransition(model: ProcessModel, transition: import('../../runtime/src/index.js').RuntimeTransition, options?: RuntimeTransitionRouteOptions): RuntimeTransitionRoute | null

export type RuntimeParticipant = import('../../runtime/src/index.js').RuntimeParticipant
export type RuntimeTransition = import('../../runtime/src/index.js').RuntimeTransition
export type NodeRuntimePresentation = import('../../runtime/src/index.js').NodeRuntimePresentation
export type RuntimePresentation = import('../../runtime/src/index.js').RuntimePresentation
export interface ActivityInstance extends RuntimeActivityInstance {
  visitId?: string
  multiInstanceId?: string
  participant?: RuntimeParticipant
  approvalMode?: 'single' | 'all' | 'any'
  multiInstanceMode?: 'parallel' | 'sequential'
  totalInstances?: number
  requiredInstances?: number
}
export interface ProcessInstanceSnapshot extends RuntimeProcessInstanceSnapshot {
  transitions?: RuntimeTransition[]
}

export type ViewerProjection = 'auto' | 'standard' | 'approval' | 'compact'
export type RuntimeTraceProjection = import('../../viewer/src/index.js').RuntimeTraceProjection
export type RuntimeTraceItem = import('../../viewer/src/index.js').RuntimeTraceItem
export type RuntimeTraceLink = import('../../viewer/src/index.js').RuntimeTraceLink
export type RuntimeTraceGroup = import('../../viewer/src/index.js').RuntimeTraceGroup
export interface RuntimeTraceProjectionOptions {
  includePredicted?: boolean
  showStartMilestone?: boolean
  showEndMilestone?: boolean
}
export type ViewerTimelinePadding = 'default' | 'compact' | 'none' | number | string
export interface ViewerTimelineOptions {
  title?: string | null | ((context: import('../../viewer/src/index.js').ViewerTimelineContext) => string | null)
  description?: string | null | ((context: import('../../viewer/src/index.js').ViewerTimelineContext) => string | null)
  padding?: ViewerTimelinePadding | ((context: import('../../viewer/src/index.js').ViewerTimelineContext) => ViewerTimelinePadding | null | undefined)
}
export interface RuntimeDetailsLayoutOptions {
  placement?: 'popover' | 'center' | 'bottom'
  width?: number | string
  maxHeight?: number | string
  backdrop?: boolean
  dragToDismiss?: boolean
}
export interface RuntimeDetailsOptions {
  autoOpen?: boolean
  desktop?: RuntimeDetailsLayoutOptions
  mobile?: RuntimeDetailsLayoutOptions
}
export type RuntimeTimelineRenderer = import('../../viewer/src/index.js').RuntimeTimelineRenderer
export type RuntimeTraceClickEvent = import('../../viewer/src/index.js').RuntimeTraceClickEvent
export interface ViewerOptions {
  container: HTMLElement
  model: ProcessModel
  runtime?: ProcessInstanceSnapshot | null
  iconRegistry?: IconRegistry
  nodeRenderers?: Record<string, Function>
  nodeRenderer?: Function
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  projection?: ViewerProjection
  responsive?: boolean
  timeline?: ViewerTimelineOptions
  runtimeDetails?: RuntimeDetailsOptions
  runtimeTraceOptions?: RuntimeTraceProjectionOptions
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  i18n?: I18nController | null
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
  onTraceClick?: (event: RuntimeTraceClickEvent) => void
  runtimePresenter?: (context: { model: ProcessModel; runtime: ProcessInstanceSnapshot | null; appearance: RuntimeAppearanceResolver }) => RuntimePresentation
  runtimeTraceProjector?: import('../../viewer/src/index.js').ViewerOptions['runtimeTraceProjector']
  runtimeAssetResolver?: import('../../viewer/src/index.js').RuntimeAssetResolver
  theme?: NovaThemeInput
  runtimeAppearance?: RuntimeAppearanceOptions
  svgExport?: SvgExportOptions & { label?: string; nodeRenderers?: Record<string, SvgNodeRenderer>; runtimeTimelineRenderer?: RuntimeTimelineSvgRenderer }
  onThemeChange?: (state: NovaThemeState) => void
  runtimeTimelineRenderer?: RuntimeTimelineRenderer
  onRuntimeTraceItemClick?: import('../../viewer/src/index.js').ViewerOptions['onRuntimeTraceItemClick']
  onProjectionChange?: import('../../viewer/src/index.js').ViewerOptions['onProjectionChange']
  runtimeDetailsRenderer?: RuntimeDetailsRenderer | null
  onRuntimeDetailsOpen?: import('../../viewer/src/index.js').ViewerOptions['onRuntimeDetailsOpen']
  runtimeTransitionDetailsRenderer?: RuntimeTransitionDetailsRenderer | null
  onRuntimeTransitionDetailsOpen?: import('../../viewer/src/index.js').ViewerOptions['onRuntimeTransitionDetailsOpen']
  onElementClick?: import('../../viewer/src/index.js').ViewerOptions['onElementClick']
}
export class BpmnViewer {
  constructor(options: ViewerOptions)
  model: ProcessModel
  runtime: ProcessInstanceSnapshot | null
  projection: ViewerProjection
  responsive: boolean
  activeProjection: Exclude<ViewerProjection, 'auto'>
  traceProjection: RuntimeTraceProjection | null
  setModel(model: ProcessModel): void
  setRuntime(runtime: ProcessInstanceSnapshot | null): void
  setElementBadges(badges: ElementBadgesMap | null): void
  refreshPresentation(): void
  setDisplayOptions(options: { timeline?: ViewerTimelineOptions; runtimeDetails?: RuntimeDetailsOptions; runtimeTraceOptions?: RuntimeTraceProjectionOptions; runtimeAssetResolver?: import('../../viewer/src/index.js').RuntimeAssetResolver | null; formatRuntimeTime?: RuntimeTimeFormatter | null; runtimeTimeFormat?: RuntimeTimeFormatOptions | null; replace?: boolean }): void
  setProjection(projection: ViewerProjection): void
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  getLocale(): NovaI18nState
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController
  setRuntimeAppearance(options: RuntimeAppearanceOptions | null): void
  fitView(): void
  zoomBy(delta: number): void
  clearSelection(): void
  openRuntimeDetails(node: BpmnNode, presentation?: NodeRuntimePresentation, anchor?: Element | null): boolean
  openRuntimeTransitionDetails(transition: import('../../runtime/src/index.js').RuntimeTransitionPresentation | string, anchor?: Element | null): boolean
  closeRuntimeAssetPreview(): void
  closeRuntimeDetails(): void
  refresh(): void
  destroy(): void
}

export type NodeRenderer = DiagramNodeRenderer
export interface StudioState {
  model: ProcessModel
  selection: ElementSelection | null
  selectedElement: ProcessModel | BpmnNode | BpmnEdge | Array<BpmnNode | BpmnEdge> | null
  connectingSource: string | null
  readOnly: boolean
  canUndo: boolean
  canRedo: boolean
  engine: EngineId
  propertiesProfile: 'business' | 'developer'
  allowedNodeTypes: NodeType[] | null
  allowedEdgeTypes: EdgeType[] | null
  nodeLimits: StudioNodeLimits | null
  starterTask: ResolvedStarterTaskConfig
  validation: ResolvedStudioValidationConfig
  activeScopeId: string
  scopePath: Array<{ id: string; name: string; kind: 'process' | 'subProcess' }>
  locale: string
}
export type StudioValidationIssueCode =
  | 'missingStartEvent'
  | 'missingEndEvent'
  | 'invalidSubProcessScope'
  | 'edgeMissingNode'
  | 'edgeCrossScope'
  | 'sequenceFlowSelfLoop'
  | 'serviceTaskMissingImpl'
  | 'userTaskMissingAssignee'
  | 'starterMissingStartConnection'
  | 'boundaryMissingTarget'
  | 'parallelGatewayInvalid'
export interface StudioValidationConfig {
  requireUserTaskAssignee?: boolean
  requireServiceTaskImplementation?: boolean
  ignoreCodes?: readonly StudioValidationIssueCode[]
}
export type ResolvedStudioValidationConfig = Readonly<{
  requireUserTaskAssignee: boolean
  requireServiceTaskImplementation: boolean
  ignoreCodes: readonly StudioValidationIssueCode[]
}>
export interface StudioValidationIssue {
  code: StudioValidationIssueCode
  level: 'error' | 'warning'
  elementId?: string
  message: string
}
export interface NodePreset extends Partial<Omit<BpmnNode, 'properties'>> { properties?: Record<string, unknown> }
export interface TemplateDefinition {
  nodes: Array<{ key: string; nodeType: NodeType; offset?: Point; preset?: NodePreset }>
  edges?: Array<{ source: string; target: string; preset?: Partial<BpmnEdge> }>
}
export type SelectionLayoutOperation =
  | { type: 'align'; alignment: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' }
  | { type: 'distribute'; axis: 'horizontal' | 'vertical' }
  | { type: 'layout' }
  | { type: 'reroute' }
export interface StudioExtension {
  id: string
  setup(context: { studio: BpmnStudioController }): void | (() => void)
}
export type StudioControlSize = 'small' | 'medium' | 'large' | `${number}px`
/** Per-type node caps counted across the whole model (all subprocess scopes). Fixed at controller construction. */
export type StudioNodeLimits = Partial<Record<NodeType, { max: number }>>
export type StarterTaskPaletteMode = 'separate' | 'bundled'
export type StarterTaskConfig = boolean | {
  enabled?: boolean
  max?: number
  detectFromTopology?: boolean
  paletteMode?: StarterTaskPaletteMode
}
export type ResolvedStarterTaskConfig = Readonly<{
  enabled: boolean
  max: number
  detectFromTopology: boolean
  paletteMode: StarterTaskPaletteMode
}>
export interface StudioModelingConfig {
  propertiesProfile?: 'business' | 'developer'
  allowedNodeTypes?: readonly NodeType[]
  allowedEdgeTypes?: readonly EdgeType[]
  /** For example `{ startEvent: { max: 1 } }`. `max` must be a non-negative integer; unknown node types throw TypeError. */
  nodeLimits?: StudioNodeLimits
  starterTask?: StarterTaskConfig
  validation?: StudioValidationConfig
}
export interface StudioSidebarConfig {
  /** Defaults to true. Disabling collapse keeps an available sidebar expanded. */
  collapsible?: boolean
  /** Initial wide-container state only; later config updates do not reset user choices. */
  defaultCollapsed?: boolean
}
export interface StudioRightPanelConfig extends StudioSidebarConfig {
  /** Defaults to flex. In scroll mode Nova scrolls the entire supplied content. */
  layout?: 'flex' | 'scroll'
}
/** Floating head in the top-left corner of the design canvas. Since 0.3.9-preview. */
export interface StudioCanvasHeadConfig {
  /** Show the "编辑模式" badge. Defaults to true. */
  editingMode?: boolean
  /**
   * `always` (default) shows the scope path at every level; `nested` shows it only
   * inside nested scopes such as sub-processes. The back button only appears in
   * nested scopes either way. With nothing to show, the head takes no space.
   */
  scopePath?: 'always' | 'nested'
}
export interface StudioUiConfig {
  controlSize?: StudioControlSize
  regions?: StudioShellRegions
  leftPanel?: StudioSidebarConfig
  rightPanel?: StudioRightPanelConfig
  canvasHead?: StudioCanvasHeadConfig
  sidebarWidth?: {
    left?: number
    right?: number
  }
}
export interface StudioViewerConfig {
  responsive?: boolean
  projectionOptions?: readonly { value: ViewerProjection; label: string }[]
  timeline?: ViewerTimelineOptions
  runtimeDetails?: RuntimeDetailsOptions
  runtimeTraceOptions?: RuntimeTraceProjectionOptions
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
}
export type StudioSvgExportOptions = SvgExportOptions & {
  label?: string
  nodeRenderers?: Record<string, SvgNodeRenderer>
  runtimeTimelineRenderer?: RuntimeTimelineSvgRenderer
}
export interface BpmnStudioConfig {
  modeling?: StudioModelingConfig
  ui?: StudioUiConfig
  viewer?: StudioViewerConfig
  export?: StudioSvgExportOptions
}
export interface StudioUiContext {
  readonly controlSize: StudioControlSize
  readonly controlHeight: `${number}px`
}
export interface InsertNodeOnEdgeResult {
  node: BpmnNode
  incomingEdge: BpmnEdge
  outgoingEdge: BpmnEdge
}
export interface DuplicateElementsDetail {
  nodes: BpmnNode[]
  edges: BpmnEdge[]
  reason: 'duplicate' | 'paste' | string
}
export interface DuplicateElementsResult {
  idMap: Readonly<Record<string, string>>
  nodes: BpmnNode[]
  edges: BpmnEdge[]
}
export type DuplicateElementsCallback = (idMap: Readonly<Record<string, string>>, detail?: DuplicateElementsDetail) => void

export interface StudioControllerOptions {
  model: ProcessModel
  historyLimit?: number
  extensions?: StudioExtension[]
  config?: BpmnStudioConfig
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback | null
  i18n?: I18nController | null
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
  /** @deprecated Use config.modeling.propertiesProfile. */
  propertiesProfile?: 'business' | 'developer'
  /** @deprecated Use config.modeling.allowedNodeTypes. */
  allowedNodeTypes?: Iterable<NodeType> | null
  /** @deprecated Use config.modeling.allowedEdgeTypes. */
  allowedEdgeTypes?: Iterable<EdgeType> | null
}
export interface StudioCommands {
  createNode(input: { nodeType: NodeType; point?: Point; preset?: NodePreset }): BpmnNode
  createTemplate(template: TemplateDefinition, point: Point): { nodes: BpmnNode[]; edges: BpmnEdge[] }
  connect(source: string, target: string, overrides?: Partial<BpmnEdge>): BpmnEdge | null
  updateProcess(patch: Partial<ProcessModel>): void
  updateNode(id: string, patch: Partial<BpmnNode>): boolean
  updateEdge(id: string, patch: Partial<BpmnEdge>): boolean
  updateEdges(patches: Array<{ id: string; patch: Partial<BpmnEdge> }>): boolean
  remove(selection?: ElementSelection | null): boolean
  changeElementId(kind: 'process' | 'node' | 'edge', oldId: string, nextId: string): boolean
  changeNodeType(id: string, type: NodeType): boolean
  quickAdd(sourceId: string, type?: NodeType, preset?: NodePreset): BpmnNode | null
  insertNodeOnEdge(edgeId: string, type?: NodeType, preset?: NodePreset): InsertNodeOnEdgeResult | null
  autoLayout(direction?: 'horizontal' | 'vertical'): void
  beautify(options?: LayoutOptions): void
  rerouteEdges(options?: LayoutOptions): void
  resetEdgeRoute(id: string): boolean
  setEngine(engine: EngineId): void
  setPropertiesProfile(profile: 'business' | 'developer'): void
  setReadOnly(readOnly: boolean): boolean
  select(selection: ElementSelection | null): boolean
  selectAll(): ElementSelection | null
  selectInRect(rect: SelectionRect, options?: { mode?: 'replace' | 'add' | 'toggle' }): ElementSelection
  getSelectionBounds(): SelectionRect | null
  arrangeSelection(operation: SelectionLayoutOperation): boolean
  groupSelection(): BpmnNode | null
  ungroup(id?: string): boolean
  copySelection(selection?: ElementSelection | null): { nodes: BpmnNode[]; edges: BpmnEdge[] } | null
  pasteClipboard(options?: { offset?: Point | null }): DuplicateElementsResult | null
  duplicateSelection(options?: { offset?: Point; selection?: ElementSelection | null }): DuplicateElementsResult | null
  nudgeSelection(dx: number, dy: number, selection?: ElementSelection | null): boolean
  attachLane(laneId: string, participantId: string, index?: number): boolean
  detachLane(laneId: string, point?: Point): boolean
  attachBoundary(boundaryId: string, hostId: string, point?: Point | null): boolean
  detachBoundary(boundaryId: string): boolean
  enterScope(subProcessId: string): boolean
  leaveScope(): boolean
  navigateToScope(scopeId: string): boolean
  getActiveGraph(): ProcessModel
  undo(): boolean
  redo(): boolean
}
export interface StudioEvent {
  type: 'modelChanged' | 'selectionChanged' | 'historyChanged' | 'scopeChanged' | 'propertiesProfileChanged' | 'localeChanged' | 'readOnlyChanged' | 'elementsDuplicated' | string
  reason?: string
  state: StudioState
  [key: string]: unknown
}
export function canCreateSequenceFlow(model: ProcessModel, sourceId: string, targetId: string): boolean
export class BpmnStudioController {
  constructor(options: StudioControllerOptions)
  readonly model: ProcessModel
  readonly readOnly: boolean
  readonly i18n: I18nController
  selection: ElementSelection | null
  connectingSource: string | null
  activeScopeId: string
  propertiesProfile: 'business' | 'developer'
  readonly commands: StudioCommands
  setReadOnly(readOnly: boolean): boolean
  setOnDuplicateElements(callback: DuplicateElementsCallback | null): void
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  getLocale(): NovaI18nState
  getState(): StudioState
  getSelectedElement(): StudioState['selectedElement']
  getActiveGraph(): ProcessModel
  subscribe(listener: (event: StudioEvent) => void): () => void
  select(selection: ElementSelection | null): boolean
  selectAll(): ElementSelection | null
  selectInRect(rect: SelectionRect, options?: { mode?: 'replace' | 'add' | 'toggle' }): ElementSelection
  getSelectionBounds(): SelectionRect | null
  arrangeSelection(operation: SelectionLayoutOperation): boolean
  groupSelection(): BpmnNode | null
  ungroup(id?: string): boolean
  copySelection(selection?: ElementSelection | null): { nodes: BpmnNode[]; edges: BpmnEdge[] } | null
  pasteClipboard(options?: { offset?: Point | null }): DuplicateElementsResult | null
  duplicateSelection(options?: { offset?: Point; selection?: ElementSelection | null }): DuplicateElementsResult | null
  nudgeSelection(dx: number, dy: number, selection?: ElementSelection | null): boolean
  attachLane(laneId: string, participantId: string, index?: number): boolean
  detachLane(laneId: string, point?: Point): boolean
  attachBoundary(boundaryId: string, hostId: string, point?: Point | null): boolean
  detachBoundary(boundaryId: string): boolean
  enterScope(subProcessId: string): boolean
  leaveScope(): boolean
  navigateToScope(scopeId: string): boolean
  setModel(model: ProcessModel, options?: { resetHistory?: boolean }): void
  setPropertiesProfile(profile: 'business' | 'developer'): void
  setValidationConfig(validation?: StudioValidationConfig): void
  allowsNodeType(nodeType: NodeType): boolean
  allowsEdgeType(edgeType: EdgeType): boolean
  /** Type is allowed and adding `count` nodes (default 1) stays within config.modeling.nodeLimits / starterTask, counted across the whole model. */
  canAddNode(nodeType: NodeType, countOrOptions?: number | { count?: number; preset?: NodePreset | null }, preset?: NodePreset | null): boolean
  /** Type is allowed and converting node `id` to it stays within node limits / starterTask; a node already of that type does not count again. */
  canChangeNodeType(id: string, type: NodeType, preset?: NodePreset | null): boolean
  /** Human-readable limit reason (for example `最多 1 个开始事件`) when adding `count` nodes (default 1) would exceed the cap, otherwise null. */
  nodeLimitReason(nodeType: NodeType, countOrOptions?: number | { count?: number; preset?: NodePreset | null }, preset?: NodePreset | null): string | null
  startConnect(sourceId: string): boolean
  cancelConnect(): void
  createNode(input: Parameters<StudioCommands['createNode']>[0]): BpmnNode
  createTemplate(template: TemplateDefinition, point: Point): ReturnType<StudioCommands['createTemplate']>
  connect(source: string, target: string, overrides?: Partial<BpmnEdge>): BpmnEdge | null
  updateProcess(patch: Partial<ProcessModel>): void
  updateNode(id: string, patch: Partial<BpmnNode>): boolean
  updateEdge(id: string, patch: Partial<BpmnEdge>): boolean
  updateEdges(patches: Array<{ id: string; patch: Partial<BpmnEdge> }>): boolean
  remove(selection?: ElementSelection | null): boolean
  changeElementId(kind: 'process' | 'node' | 'edge', oldId: string, nextId: string): boolean
  changeNodeType(id: string, type: NodeType, preset?: NodePreset | null): boolean
  quickAdd(sourceId: string, type?: NodeType, preset?: NodePreset): BpmnNode | null
  insertNodeOnEdge(edgeId: string, type?: NodeType, preset?: NodePreset): InsertNodeOnEdgeResult | null
  autoLayout(direction?: 'horizontal' | 'vertical'): void
  beautify(options?: LayoutOptions): void
  rerouteEdges(options?: LayoutOptions): void
  resetEdgeRoute(id: string): boolean
  setEngine(engine: EngineId): void
  undo(): boolean
  redo(): boolean
  exportXml(engine?: EngineId, options?: ExportBpmnOptions): string
  importXml(xml: string, engine?: EngineId): ProcessModel
  validate(): StudioValidationIssue[]
  registerExtension(extension: StudioExtension): () => void
  destroy(): void
}
export function createStudioController(options: StudioControllerOptions): BpmnStudioController

export const CREATE_INTENT_MIME: 'application/x-bpmn-nova-create-intent+json'
export type CreateIntent =
  | { kind: 'node'; nodeType: NodeType; preset?: NodePreset }
  | { kind: 'template'; templateId: string; [key: string]: unknown }
  | { kind: 'action'; [key: string]: unknown }
export interface TemplateRegistration {
  id: string
  label?: string
  create(context: unknown): TemplateDefinition
}
export class TemplateRegistry {
  constructor(templates?: TemplateRegistration[])
  register(template: TemplateRegistration): () => void
  resolve(id: string): TemplateRegistration | null
  list(): TemplateRegistration[]
}
export class InteractionController {
  constructor(options: { studio: BpmnStudioController; templates?: TemplateRegistry })
  beginCreate(intent: CreateIntent): { intent: CreateIntent; startedAt: number }
  serialize(session: unknown): string
  deserialize(value: string): unknown
  /** Readable reason when this create intent would exceed config.modeling.nodeLimits, otherwise null. Templates are judged by their combined per-type counts. */
  createBlockedReason(intent: CreateIntent, point?: Point | null): string | null
  /** Readable reason when a template definition would exceed node limits, otherwise null. */
  templateLimitReason(definition: TemplateDefinition | null | undefined): string | null
  drop(session: unknown, pointer: { clientX: number; clientY: number }, canvas: { clientToWorld(x: number, y: number): Point }): unknown
}
export function createTemplateRegistry(templates?: TemplateRegistration[]): TemplateRegistry
export function createStarterStartTemplate(): TemplateRegistration
export function createDefaultTemplateRegistry(templates?: TemplateRegistration[]): TemplateRegistry
export function createInteractionController(options: ConstructorParameters<typeof InteractionController>[0]): InteractionController

export type ContextMenuTarget =
  | { kind: 'canvas'; id: string }
  | { kind: 'node' | 'edge'; id: string }
  | { kind: 'multi'; items: Array<{ kind: 'node' | 'edge'; id: string }> }
export interface ContextMenuContext {
  studio: BpmnStudioController
  canvas: BpmnCanvas
  i18n?: I18nController
  target: ContextMenuTarget
  selection: ElementSelection | null
  position?: Point
}
export interface ContextMenuAction {
  id: string
  label?: string
  iconId?: string
  group?: string
  disabled?: boolean | ((context: ContextMenuContext) => boolean)
  danger?: boolean
  visible?: (context: ContextMenuContext) => boolean
  position?: { before?: string; after?: string; replace?: string; remove?: string; prepend?: boolean; append?: boolean }
  execute?(context: ContextMenuContext): unknown
}
export interface ContextMenuProvider { id: string; priority?: number; getActions?(context: ContextMenuContext): ContextMenuAction[]; actions?: ContextMenuAction[] }
export const defaultContextMenuProvider: ContextMenuProvider
export class ContextMenuRegistry {
  registerProvider(priority: number, provider: ContextMenuProvider): () => void
  registerProvider(provider: ContextMenuProvider): () => void
  resolve(context: ContextMenuContext): ContextMenuAction[]
}
export function createContextMenuRegistry(): ContextMenuRegistry
export function createDefaultContextMenuRegistry(options?: { providers?: ContextMenuProvider[] }): ContextMenuRegistry

export type SelectionToolbarSlot = (context: {
  container: HTMLElement
  studio: BpmnStudioController
  canvas: BpmnCanvas
  i18n?: I18nController
  selection: Extract<ElementSelection, { kind: 'multi' }>
  elements: BpmnNode[]
  bounds: SelectionRect
  actions: {
    align(alignment: Extract<SelectionLayoutOperation, { type: 'align' }>['alignment']): boolean
    distribute(axis: Extract<SelectionLayoutOperation, { type: 'distribute' }>['axis']): boolean
    layout(): boolean
    reroute(): boolean
    fit(): boolean
    group(): BpmnNode | null
  }
}) => void | (() => void)
export type ContextMenuSlot = (context: ContextMenuContext & {
  container: HTMLElement
  position: Point
  actions: ContextMenuAction[]
  execute(id: string): boolean
  close(): void
}) => void | (() => void)
export interface BpmnCanvasOptions {
  container: HTMLElement
  studio: BpmnStudioController
  rendererOptions?: DiagramRendererOptions
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  paletteRegistry?: PaletteRegistry | null
  quickMenuProvider?: QuickMenuProvider | null
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback | null
  interactions?: InteractionController | null
  selectionToolbar?: HTMLElement | SelectionToolbarSlot | null
  contextMenu?: HTMLElement | ContextMenuSlot | null
  contextMenuRegistry?: ContextMenuRegistry
  pointerMode?: 'select' | 'marquee' | 'pan'
  theme?: NovaThemeInput
  onThemeChange?: (state: NovaThemeState) => void
  i18n?: I18nController | null
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
}
export interface CanvasRevealElementOptions {
  /** Restrict the lookup to nodes or edges; by id alone nodes are searched first. */
  kind?: 'node' | 'edge'
  /** Select the element after revealing it. Defaults to true. */
  select?: boolean
  /** 'keep' (default) only pans; 'fit' reuses fitSelection's zoom computation; a number targets that zoom, clamped to the renderer's 0.25–2.25 limits. */
  zoom?: 'keep' | 'fit' | number
  /** Padding around the element for fit zoom and zero-size edge boxes. Defaults to 72. */
  padding?: number
}
export class BpmnCanvas {
  constructor(options: BpmnCanvasOptions)
  clientToWorld(clientX: number, clientY: number): Point
  getViewportCenterWorld(): Point
  fitView(padding?: number, options?: Record<string, unknown>): void
  refreshPresentation(): void
  isReadOnly(): boolean
  setReadOnly(readOnly: boolean): void
  setPaletteRegistry(registry: PaletteRegistry | null): void
  setElementBadges(badges: ElementBadgesMap | null): void
  openInsertNodeOnEdge(edgeId: string): boolean
  fitSelection(padding?: number): boolean
  /** Center the viewport on a node or edge (auto-routed edges included), switching scope when needed. Returns false when the id is unknown, leaving viewport and selection untouched. */
  revealElement(id: string, options?: CanvasRevealElementOptions): boolean
  /** Delegate to the renderer viewport: apply zoom and pan in one step. */
  setViewportState(state: { zoom: number; pan: Point }): boolean
  setPointerMode(mode: 'select' | 'marquee' | 'pan'): boolean
  getPointerMode(): 'select' | 'marquee' | 'pan'
  zoomBy(factor: number): void
  actualSize(padding?: number): void
  getViewportState(): { zoom: number; pan: Point }
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  getLocale(): NovaI18nState
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController
  closeContextMenu(): void
  destroy(): void
}
export function createBpmnCanvas(options: BpmnCanvasOptions): BpmnCanvas

export interface StudioShellActions {
  undo(): boolean
  redo(): boolean
  beautify(options?: LayoutOptions): void
  rerouteEdges(options?: LayoutOptions): void
  fitView(): void
  validate(): StudioValidationIssue[]
  importXml(xml: string, engine?: EngineId): ProcessModel
  exportXml(engine?: EngineId, options?: ExportBpmnOptions): string
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & {
    previewTitle?: string
    onDownload?: (artifact: SvgExportArtifact) => void
  }): SvgExportPreviewController | null
}
export type StudioMode = 'design' | 'viewer' | 'instance'
export type StudioSidebarSide = 'left' | 'right'
export type StudioSidebarState = Readonly<Record<StudioSidebarSide, {
  readonly collapsed: boolean
  readonly hidden: boolean
  readonly collapsible: boolean
}>>
export type StudioSidebarChangeSource = 'button' | 'api' | 'responsive' | 'config'
export interface StudioSidebarChangeEvent {
  readonly side: StudioSidebarSide
  readonly collapsed: boolean
  readonly previousCollapsed: boolean
  readonly mode: StudioMode
  readonly source: StudioSidebarChangeSource
}
export interface StudioPanelSelection {
  readonly selection: ElementSelection | null
  readonly selectedElement: StudioState['selectedElement']
  readonly trace: RuntimeTraceClickEvent | null
}
export type StudioModeChangeSource = 'toolbar' | 'api' | 'allowed-modes'
export interface StudioModeChangeEvent {
  readonly mode: StudioMode
  readonly previousMode: StudioMode
  readonly source: StudioModeChangeSource
  readonly allowedModes: readonly StudioMode[]
}
export type StudioValidationSource = 'toolbar' | 'api'
export interface StudioValidationEvent {
  readonly source: StudioValidationSource
  readonly valid: boolean
  readonly errorCount: number
  readonly warningCount: number
  readonly issues: readonly StudioValidationIssue[]
}
export interface StudioShellSlotContext {
  studio: BpmnStudioController
  shell: BpmnStudioShell
  readonly i18n: I18nController
  getLocale(): NovaI18nState
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  canvas: BpmnCanvas
  actions: StudioShellActions
  readonly ui: StudioUiContext
  getState(): StudioState
  subscribe(listener: (event: StudioEvent) => void): () => void
  getMode(): StudioMode
  getAllowedModes(): readonly StudioMode[]
  subscribeMode(listener: (event: StudioModeChangeEvent) => void): () => void
  subscribeValidation(listener: (event: StudioValidationEvent) => void): () => void
  getSidebarState(): StudioSidebarState
  setSidebarCollapsed(side: StudioSidebarSide, collapsed: boolean): boolean
  subscribeSidebarChange(listener: (event: StudioSidebarChangeEvent) => void): () => void
  getPanelSelection(): StudioPanelSelection
  subscribePanelSelection(listener: (selection: StudioPanelSelection) => void): () => void
}
export type StudioShellDomSlot =
  | HTMLElement
  | ((context: StudioShellSlotContext & { container: HTMLElement }) => void | (() => void))
export interface StudioShellSlots {
  left?: StudioShellDomSlot
  right?: StudioShellDomSlot
  headerStart?: StudioShellDomSlot
  headerActions?: StudioShellDomSlot
  header?: StudioShellDomSlot
  footer?: StudioShellDomSlot
  contextMenu?: ContextMenuSlot
  selectionToolbar?: SelectionToolbarSlot
  runtimeDetails?: RuntimeDetailsRenderer
  runtimeTransitionDetails?: RuntimeTransitionDetailsRenderer
  runtimeTimeline?: RuntimeTimelineRenderer
  [name: string]: HTMLElement | Function | undefined
}
export type StudioShellRegionMode = 'default' | 'hidden'
export interface StudioShellRegions {
  header?: StudioShellRegionMode
  left?: StudioShellRegionMode
  right?: StudioShellRegionMode
  footer?: StudioShellRegionMode
}
export interface StudioShellRegionState {
  header: StudioShellRegionMode
  left: StudioShellRegionMode
  right: StudioShellRegionMode
  footer: StudioShellRegionMode
}
export interface StudioShellOptions {
  container: HTMLElement
  studio: BpmnStudioController
  config?: BpmnStudioConfig
  iconRegistry?: IconRegistry
  paletteRegistry?: PaletteRegistry
  propertiesRegistry?: PropertiesRegistry
  templateRegistry?: TemplateRegistry
  contextMenuRegistry?: ContextMenuRegistry
  rendererOptions?: DiagramRendererOptions & {
    runtimeTraceOptions?: RuntimeTraceProjectionOptions
    timeline?: ViewerTimelineOptions
    runtimeDetails?: RuntimeDetailsOptions
    formatRuntimeTime?: RuntimeTimeFormatter | null
    runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  }
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  quickMenuProvider?: QuickMenuProvider | null
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback | null
  slots?: StudioShellSlots
  /** @deprecated Use config.ui.regions. */
  regions?: StudioShellRegions
  layout?: (context: Record<string, unknown>) => void | (() => void)
  runtime?: ProcessInstanceSnapshot | null
  mode?: StudioMode
  allowedModes?: readonly StudioMode[]
  projection?: ViewerProjection
  /** @deprecated Use config.viewer.responsive. */
  responsive?: boolean
  /** @deprecated Use config.viewer.projectionOptions. */
  projectionOptions?: Array<{ value: ViewerProjection; label: string }>
  /** @deprecated Use config.ui.sidebarWidth.left. */
  leftWidth?: number
  /** @deprecated Use config.ui.sidebarWidth.right. */
  rightWidth?: number
  /** @deprecated Use config.viewer.timeline. */
  timeline?: ViewerTimelineOptions
  /** @deprecated Use config.viewer.runtimeDetails. */
  runtimeDetails?: RuntimeDetailsOptions
  /** @deprecated Use config.viewer.runtimeTraceOptions. */
  runtimeTraceOptions?: RuntimeTraceProjectionOptions
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  i18n?: I18nController | null
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
  theme?: NovaThemeInput
  runtimeAppearance?: RuntimeAppearanceOptions
  /** @deprecated Use config.export. */
  svgExport?: StudioSvgExportOptions
  onThemeChange?: (state: NovaThemeState) => void
}
export class BpmnStudioShell {
  constructor(options: StudioShellOptions)
  readonly i18n: I18nController
  readonly actions: StudioShellActions
  readonly ui: StudioUiContext
  canvas?: BpmnCanvas
  viewer?: BpmnViewer
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  getLocale(): NovaI18nState
  getMode(): StudioMode
  getAllowedModes(): readonly StudioMode[]
  subscribeMode(listener: (event: StudioModeChangeEvent) => void): () => void
  subscribeValidation(listener: (event: StudioValidationEvent) => void): () => void
  getSidebarState(): StudioSidebarState
  setSidebarCollapsed(side: StudioSidebarSide, collapsed: boolean): boolean
  subscribeSidebarChange(listener: (event: StudioSidebarChangeEvent) => void): () => void
  getPanelSelection(): StudioPanelSelection
  subscribePanelSelection(listener: (selection: StudioPanelSelection) => void): () => void
  getConfig(): Readonly<BpmnStudioConfig>
  setConfig(config?: BpmnStudioConfig): Readonly<BpmnStudioConfig>
  setAllowedModes(modes: readonly StudioMode[]): readonly StudioMode[]
  getRegions(): Readonly<StudioShellRegionState>
  setRegions(regions: StudioShellRegions): Readonly<StudioShellRegionState>
  setMode(mode: StudioMode): boolean
  setRuntime(runtime: ProcessInstanceSnapshot | null): void
  setProjection(projection: ViewerProjection): void
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  subscribeTheme(listener: (state: NovaThemeState) => void): () => void
  setRuntimeAppearance(options: RuntimeAppearanceOptions | null): void
  setPaletteRegistry(registry: PaletteRegistry): void
  setReadOnly(readOnly: boolean): boolean
  getReadOnly(): boolean
  setElementBadges(badges: ElementBadgesMap | null): void
  refreshPresentation(): void
  validate(): StudioValidationIssue[]
  fitView(): void
  zoomBy(factor: number): void
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController | null
  destroy(): void
}
export function createStudioShell(options: StudioShellOptions): BpmnStudioShell
