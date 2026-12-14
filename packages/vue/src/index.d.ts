import type { Component, DefineComponent, VNodeChild } from 'vue'
import type { BpmnEdge, BpmnNode, EdgeType, ElementSelection, EngineId, LayoutOptions, NodeType, ProcessModel } from '../../core/src/index.js'
import type { BpmnDesigner as DesignerInstance } from '../../designer/src/index.js'
import type { IconRegistry } from '../../icons/src/index.js'
import type {
  PaletteItemRenderer,
  PalettePanel as PalettePanelInstance,
  PaletteProvider,
  PaletteRegistry,
  PaletteSectionRenderer,
} from '../../palette/src/index.js'
import type { PropertiesContext, PropertiesProvider, PropertiesRegistry, PropertyEntry } from '../../properties/src/index.js'
import type {
  ProcessInstanceSnapshot,
  RuntimeTimeFormatOptions,
  RuntimeTimeFormatter,
} from '../../runtime/src/index.js'
import type {
  I18nController,
  NovaI18nState,
  NovaLocale,
  NovaMessagesOverride,
} from '../../i18n/src/index.js'
import type { SvgExportArtifact, SvgExportOptions, SvgExportPreviewController } from '../../export-svg/src/index.js'
import type {
  BpmnCanvas as CanvasInstance,
  BpmnStudioConfig,
  BpmnStudioController,
  BpmnStudioShell,
  CanvasRevealElementOptions,
  ContextMenuRegistry,
  DuplicateElementsCallback,
  EdgeLabelResolver,
  ElementBadgesMap,
  InteractionController,
  NodeDecorationResolver,
  NodeSubtitleResolver,
  QuickMenuProvider,
  StudioCommands,
  StudioMode,
  StudioModeChangeEvent,
  StudioPanelSelection,
  StudioSidebarChangeEvent,
  StudioSidebarSide,
  StudioSidebarState,
  StudioValidationEvent,
  StudioValidationIssue,
  StudioValidationIssueCode,
  StudioValidationConfig,
  ResolvedStudioValidationConfig,
  StudioShellActions,
  StudioShellOptions,
  StudioShellRegions,
  StudioShellSlots,
  StudioState,
  StudioUiContext,
  TemplateRegistry,
} from '../../studio/src/index.js'
import type { NovaThemeInput, NovaThemeState, RuntimeAppearanceOptions } from '../../theme/src/index.js'
import type {
  BpmnViewer as ViewerInstance,
  RuntimeDetailsRenderer,
  RuntimeTimelineRenderer,
  RuntimeTraceClickEvent,
  RuntimeTransitionDetailsRenderer,
  ViewerOptions,
  ViewerProjection,
} from '../../viewer/src/index.js'

export type {
  BpmnEdge,
  BpmnNode,
  EdgeType,
  ElementSelection,
  EngineId,
  LayoutOptions,
  NodeType,
  ProcessModel,
  StarterTaskMatchOptions,
  StarterTaskPreset,
} from '../../core/src/index.js'
export type {
  BpmnStudioConfig,
  DuplicateElementsCallback,
  DuplicateElementsDetail,
  DuplicateElementsResult,
  EdgeLabelResolver,
  EdgeLabelResolverContext,
  EdgeStartMarker,
  ElementBadgesMap,
  ExportBpmnOptions,
  InsertNodeOnEdgeResult,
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
  QuickMenuItem,
  QuickMenuProvider,
  QuickMenuProviderContext,
  QuickMenuSection,
  ResolvedNodeDecoration,
  ResolvedStarterTaskConfig,
  ResolvedStudioValidationConfig,
  StarterTaskConfig,
  StarterTaskPaletteMode,
  StudioCanvasHeadConfig,
  StudioControlSize,
  StudioModelingConfig,
  StudioPanelSelection,
  StudioRightPanelConfig,
  StudioSidebarChangeEvent,
  StudioSidebarChangeSource,
  StudioSidebarConfig,
  StudioSidebarSide,
  StudioSidebarState,
  StudioSvgExportOptions,
  StudioUiConfig,
  StudioUiContext,
  StudioValidationConfig,
  StudioValidationEvent,
  StudioValidationIssue,
  StudioValidationIssueCode,
  StudioValidationSource,
  StudioViewerConfig,
} from '../../studio/src/index.js'

// Public type facade: every non-framework type used in this entry's signatures
// is importable from the framework entry itself, so hosts never need a direct
// @aidevlib/bpmn-nova-studio dependency for types. TypeScript-only; no runtime change.
export type { BpmnDesigner as DesignerInstance } from '../../designer/src/index.js'
export type { IconRegistry } from '../../icons/src/index.js'
export type {
  PaletteItemRenderer,
  PalettePanel as PalettePanelInstance,
  PaletteProvider,
  PaletteRegistry,
  PaletteSectionRenderer,
} from '../../palette/src/index.js'
export type {
  PropertiesContext,
  PropertiesProvider,
  PropertiesRegistry,
  PropertyEntry,
} from '../../properties/src/index.js'
export type {
  SvgExportArtifact,
  SvgExportOptions,
  SvgExportPreviewController,
} from '../../export-svg/src/index.js'
export type {
  BpmnCanvas as CanvasInstance,
  BpmnStudioController,
  BpmnStudioShell,
  CanvasRevealElementOptions,
  ContextMenuRegistry,
  InteractionController,
  StudioCommands,
  StudioMode,
  StudioModeChangeEvent,
  StudioNodeLimits,
  StudioShellActions,
  StudioShellOptions,
  StudioShellRegions,
  StudioShellSlots,
  StudioState,
  TemplateRegistry,
} from '../../studio/src/index.js'
export type {
  NovaThemeInput,
  NovaThemeState,
  RuntimeAppearanceOptions,
} from '../../theme/src/index.js'
export type {
  BpmnViewer as ViewerInstance,
  RuntimeDetailsRenderer,
  RuntimeTimelineRenderer,
  RuntimeTransitionDetailsRenderer,
  ViewerOptions,
  ViewerProjection,
} from '../../viewer/src/index.js'

/** Runtime integration facade. Types since 0.3.5-preview; inspectRuntime / formatRuntimeInstant since 0.3.6-preview. */
export type {
  ActivityInstance,
  ActivityStatus,
  ActivityVisitState,
  FormatRuntimeInstantOptions,
  ProcessInstanceSnapshot,
  RuntimeApprovalAction,
  RuntimeApprovalActionType,
  RuntimeApprovalContent,
  RuntimeApprovalContentBlock,
  RuntimeAssetRef,
  RuntimeDiagnostic,
  RuntimeEdgeVisit,
  RuntimeInstant,
  RuntimeParticipant,
  RuntimeTimeField,
  RuntimeTimeFormatContext,
  RuntimeTimeFormatOptions,
  RuntimeTimeFormatter,
  RuntimeTimeSurface,
  RuntimeTransition,
} from '../../runtime/src/index.js'
export {
  activityState,
  createRuntimePresentation,
  formatRuntimeInstant,
  inspectRuntime,
  normalizeRuntime,
  parseRuntimeInstant,
} from '../../runtime/src/index.js'
export type {
  RuntimeAssetPurpose,
  RuntimeAssetResolver,
  RuntimeTraceClickEvent,
} from '../../viewer/src/index.js'

export {
  DEFAULT_LOCALE,
  STARTER_START_TEMPLATE_ID,
  STARTER_TASK_PRESET,
  createApprovalStarterProcess,
  createContextMenuRegistry,
  createDefaultContextMenuRegistry,
  createDefaultIconRegistry,
  createDefaultPaletteRegistry,
  createDefaultPropertiesRegistry,
  createDefaultTemplateRegistry,
  createEmptyProcess,
  createI18n,
  createPaletteRegistry,
  createPropertiesRegistry,
  createStarterStartTemplate,
  createStarterTaskPreset,
  createStudioController,
  createTemplateRegistry,
  enUS,
  exportBpmn,
  findStarterTask,
  importBpmn,
  isStarterTask,
  propertyEntry,
  propertyGroup,
  registerActivitiProperties,
  registerBpmnProperties,
  registerFlowableProperties,
  resolveI18n,
  zhCN,
} from '../../studio/src/index.js'
export type {
  DeepPartial,
  I18nController,
  NovaI18n,
  NovaI18nOptions,
  NovaI18nState,
  NovaLocale,
  NovaMessageFormatter,
  NovaMessageValue,
  NovaMessages,
  NovaMessagesOverride,
} from '../../i18n/src/index.js'

export interface BpmnNovaVisualProps {
  theme?: NovaThemeInput
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
  runtimeAppearance?: RuntimeAppearanceOptions
  onThemeChange?: (state: NovaThemeState) => void
}
export interface BpmnModelProps { model?: ProcessModel; xml?: string; engine?: EngineId }
export interface UseBpmnStudioOptions extends BpmnModelProps {
  studio?: BpmnStudioController
  config?: BpmnStudioConfig
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
  /** @deprecated Use config.modeling.propertiesProfile. */
  propertiesProfile?: 'business' | 'developer'
  /** @deprecated Use config.modeling.allowedNodeTypes. */
  allowedNodeTypes?: NodeType[]
  /** @deprecated Use config.modeling.allowedEdgeTypes. */
  allowedEdgeTypes?: EdgeType[]
  /** Called when the initial `xml` fails to import; the composable creates an empty process instead of throwing. Without a callback the error is logged once via console.error. */
  onImportError?: (error: Error, xml: string) => void
}
export interface UseBpmnStudioResult { studio: BpmnStudioController; state: StudioState; commands: StudioCommands }
export function useBpmnStudio(options?: UseBpmnStudioOptions): UseBpmnStudioResult

export interface BpmnCanvasProps extends BpmnNovaVisualProps {
  studio: BpmnStudioController
  interactions?: InteractionController
  templates?: TemplateRegistry
  iconRegistry?: IconRegistry
  paletteRegistry?: PaletteRegistry | null
  quickMenuProvider?: QuickMenuProvider | null
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback
  nodeRenderers?: Record<string, Function>
  nodeRenderer?: Function
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  svgExport?: ViewerOptions['svgExport']
}
export interface BpmnCanvasExposed {
  getCanvas(): CanvasInstance | null
  fitView(): void
  /** Center the viewport on a node or edge; returns false when the canvas or element is unavailable. */
  revealElement(id: string, options?: CanvasRevealElementOptions): boolean
  setViewportState(state: { zoom: number; pan: { x: number; y: number } }): boolean
  refreshPresentation(): void
  setPaletteRegistry(registry: PaletteRegistry | null): void
  setReadOnly(readOnly: boolean): void
  setElementBadges(badges: ElementBadgesMap | null): void
  openInsertNodeOnEdge(edgeId: string): boolean
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState | undefined
  getLocale(): NovaI18nState | undefined
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact> | undefined
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController | undefined
}
export const BpmnCanvas: DefineComponent<BpmnCanvasProps>

export interface BpmnPalettePanelProps extends BpmnNovaVisualProps {
  studio: BpmnStudioController
  interactions?: InteractionController
  templates?: TemplateRegistry
  registry?: PaletteRegistry
  providers?: PaletteProvider[]
  canvas?: CanvasInstance | null
  iconRegistry?: IconRegistry
  renderItem?: PaletteItemRenderer
  renderSection?: PaletteSectionRenderer
}
export interface BpmnPalettePanelExposed {
  getPanel(): PalettePanelInstance | null
  render(): void
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState | undefined
  getLocale(): NovaI18nState | undefined
}
export const BpmnPalettePanel: DefineComponent<BpmnPalettePanelProps>

export interface BpmnStudioProps extends BpmnNovaVisualProps, BpmnModelProps {
  studio?: BpmnStudioController
  config?: BpmnStudioConfig
  /** @deprecated Use config.modeling.propertiesProfile. */
  propertiesProfile?: 'business' | 'developer'
  /** @deprecated Use config.modeling.allowedNodeTypes. */
  allowedNodeTypes?: NodeType[]
  /** @deprecated Use config.modeling.allowedEdgeTypes. */
  allowedEdgeTypes?: EdgeType[]
  iconRegistry?: IconRegistry
  paletteRegistry?: PaletteRegistry
  propertiesRegistry?: PropertiesRegistry
  templateRegistry?: TemplateRegistry
  contextMenuRegistry?: ContextMenuRegistry
  nodeRenderers?: Record<string, Function>
  nodeRenderer?: Function
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  quickMenuProvider?: QuickMenuProvider | null
  readOnly?: boolean
  onDuplicateElements?: DuplicateElementsCallback
  slotsConfig?: StudioShellSlots
  layout?: StudioShellOptions['layout']
  /** @deprecated Use config.ui.regions. */
  regions?: StudioShellRegions
  /** @deprecated Use config.ui.sidebarWidth.left. */
  leftWidth?: number
  /** @deprecated Use config.ui.sidebarWidth.right. */
  rightWidth?: number
  runtime?: ProcessInstanceSnapshot | null
  runtimePresenter?: ViewerOptions['runtimePresenter']
  runtimeTraceProjector?: ViewerOptions['runtimeTraceProjector']
  runtimeAssetResolver?: ViewerOptions['runtimeAssetResolver']
  runtimeTimelineRenderer?: RuntimeTimelineRenderer
  /** @deprecated Use config.export. */
  svgExport?: ViewerOptions['svgExport']
  onRuntimeTraceItemClick?: ViewerOptions['onRuntimeTraceItemClick']
  runtimeDetailsRenderer?: RuntimeDetailsRenderer | null
  onRuntimeDetailsOpen?: ViewerOptions['onRuntimeDetailsOpen']
  runtimeTransitionDetailsRenderer?: RuntimeTransitionDetailsRenderer | null
  onRuntimeTransitionDetailsOpen?: ViewerOptions['onRuntimeTransitionDetailsOpen']
  /** @deprecated Use config.viewer.timeline. */
  timeline?: ViewerOptions['timeline']
  /** @deprecated Use config.viewer.runtimeDetails. */
  runtimeDetails?: ViewerOptions['runtimeDetails']
  /** @deprecated Use config.viewer.runtimeTraceOptions. */
  runtimeTraceOptions?: ViewerOptions['runtimeTraceOptions']
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  onTraceClick?: (event: RuntimeTraceClickEvent) => void
  onElementClick?: ViewerOptions['onElementClick']
  mode?: StudioMode
  allowedModes?: readonly StudioMode[]
  projection?: ViewerProjection
  /** @deprecated Use config.viewer.responsive. */
  responsive?: boolean
  /** @deprecated Use config.viewer.projectionOptions. */
  projectionOptions?: Array<{ value: ViewerProjection; label: string }>
  onSidebarChange?: (event: StudioSidebarChangeEvent) => void
}
export interface BpmnStudioExposed {
  getStudio(): BpmnStudioController
  getShell(): BpmnStudioShell | null
  getActions(): StudioShellActions | null
  getConfig(): Readonly<BpmnStudioConfig> | undefined
  setConfig(config?: BpmnStudioConfig): Readonly<BpmnStudioConfig> | undefined
  getMode(): StudioMode | undefined
  getAllowedModes(): readonly StudioMode[]
  setMode(mode: StudioMode): boolean
  setAllowedModes(modes: readonly StudioMode[]): readonly StudioMode[]
  setPaletteRegistry(registry: PaletteRegistry): void
  setReadOnly(readOnly: boolean): boolean
  getReadOnly(): boolean
  setElementBadges(badges: ElementBadgesMap | null): void
  getSidebarState(): StudioSidebarState | undefined
  setSidebarCollapsed(side: StudioSidebarSide, collapsed: boolean): boolean
  subscribeSidebarChange(listener: (event: StudioSidebarChangeEvent) => void): () => void
  getPanelSelection(): StudioPanelSelection | undefined
  subscribePanelSelection(listener: (selection: StudioPanelSelection) => void): () => void
  refreshPresentation(): void
  validate(): StudioValidationIssue[]
  exportXml(engine?: EngineId, options?: ExportBpmnOptions): string
  fitView(): void
  /** Center the viewport on a node or edge via the shell canvas; returns false when no canvas is mounted or the element is unknown. */
  revealElement(id: string, options?: CanvasRevealElementOptions): boolean
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  getLocale(): NovaI18nState
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact> | undefined
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController | null | undefined
}
export interface BpmnStudioSlotContext {
  readonly studio: BpmnStudioController
  readonly shell: BpmnStudioShell
  readonly i18n: I18nController
  readonly actions: StudioShellActions
  readonly state: Readonly<StudioState>
  readonly mode: StudioMode
  readonly ui: StudioUiContext
  readonly panelSelection: StudioPanelSelection
}
export interface BpmnStudioSlots {
  'header-start'?(context: BpmnStudioSlotContext): VNodeChild
  'header-actions'?(context: BpmnStudioSlotContext): VNodeChild
  header?(context: BpmnStudioSlotContext): VNodeChild
  right?(context: BpmnStudioSlotContext): VNodeChild
}
export const BpmnStudio: DefineComponent<BpmnStudioProps> & {
  new(): { $slots: BpmnStudioSlots }
}

export interface BpmnDesignerProps extends BpmnNovaVisualProps, BpmnModelProps { svgExport?: ViewerOptions['svgExport'] }
export interface BpmnDesignerExposed {
  getInstance(): DesignerInstance | null
  exportXml(engine?: EngineId, options?: ExportBpmnOptions): string
  fitView(): void
  beautify(options?: LayoutOptions): void
  rerouteEdges(options?: LayoutOptions): void
  validate(): Array<{ code: string; level: 'error' | 'warning'; elementId?: string; message: string }>
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState | undefined
  getLocale(): NovaI18nState | undefined
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact> | undefined
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController | undefined
}
export const BpmnDesigner: DefineComponent<BpmnDesignerProps>

export interface BpmnViewerProps extends BpmnNovaVisualProps, BpmnModelProps, Omit<ViewerOptions, 'container' | 'model' | 'theme' | 'locale' | 'messages' | 'runtimeAppearance' | 'onThemeChange'> {}
export interface BpmnViewerExposed {
  getInstance(): ViewerInstance | null
  fitView(): void
  refreshPresentation(): void
  setElementBadges(badges: ElementBadgesMap | null): void
  setProjection(projection: ViewerProjection): void
  setDisplayOptions(options: Parameters<ViewerInstance['setDisplayOptions']>[0]): void
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState | undefined
  getLocale(): NovaI18nState | undefined
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact> | undefined
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController | undefined
}
export const BpmnViewer: DefineComponent<BpmnViewerProps>

export interface VuePropertyComponentProps {
  entry: PropertyEntry
  context: PropertiesContext
  value: unknown
  onChange(value: unknown): void
}
export function createVuePropertyComponent(component: Component<VuePropertyComponentProps>): (context: Record<string, unknown>) => void | (() => void)
export interface BpmnPropertiesPanelProps extends BpmnNovaVisualProps {
  studio?: BpmnStudioController
  designer?: BpmnStudioController | DesignerInstance
  registry?: PropertiesRegistry
  providers?: PropertiesProvider[]
  dataProviders?: Record<string, unknown>
  components?: Record<string, Component<VuePropertyComponentProps>>
}
export interface BpmnPropertiesPanelExposed {
  getPanel(): unknown
  getRegistry(): PropertiesRegistry | null
  render(): void
  setTheme(theme: NovaThemeInput): NovaThemeState | undefined
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState | undefined
  getLocale(): NovaI18nState | undefined
}
export const BpmnPropertiesPanel: DefineComponent<BpmnPropertiesPanelProps>

export function createVueRuntimeDetailsComponent(component: Component<Omit<Parameters<RuntimeDetailsRenderer>[0], 'container'>>): RuntimeDetailsRenderer
export function createVueRuntimeTransitionDetailsComponent(component: Component<Omit<Parameters<RuntimeTransitionDetailsRenderer>[0], 'container'>>): RuntimeTransitionDetailsRenderer
export function createVueRuntimeTimelineComponent(component: Component<Omit<Parameters<RuntimeTimelineRenderer>[0], 'container'>>): RuntimeTimelineRenderer

export interface BpmnStudioEmits {
  /** `model` is an immutable snapshot; mutating it never affects the component, its XML output or undo history. */
  change: [model: ProcessModel, reason: string, xml: string]
  /** `selection` and `element` are immutable snapshots, detached from the live model. */
  'selection-change': [selection: ElementSelection | null, element: StudioState['selectedElement']]
  /** `state` is the event's immutable state snapshot. */
  'scope-change': [activeScopeId: string, scopePath: StudioState['scopePath'], state: StudioState]
  'element-click': [payload: Parameters<NonNullable<ViewerOptions['onElementClick']>>[0]]
  'trace-click': [payload: RuntimeTraceClickEvent]
  'update:mode': [mode: StudioMode]
  'mode-change': [event: StudioModeChangeEvent]
  validation: [event: StudioValidationEvent]
  'sidebar-change': [event: StudioSidebarChangeEvent]
  'duplicate-elements': [idMap: Readonly<Record<string, string>>, detail?: import('../../studio/src/index.js').DuplicateElementsDetail]
  /** An `xml` import failed (initial mount or later update). Initial failures mount an empty process; update failures keep the current model. Without a listener the error is logged once via console.error. */
  'import-error': [error: Error, xml: string]
}
export interface BpmnDesignerEmits {
  /** `model` is an immutable snapshot; mutating it never affects the component, its XML output or undo history. */
  change: [model: ProcessModel, reason: string, xml: string]
  /** `selection` and `element` are immutable snapshots, detached from the live model. */
  'selection-change': [selection: ElementSelection | null, element: BpmnNode | BpmnEdge | null]
  /** An `xml` import failed (initial mount or later update). Initial failures mount an empty process; update failures keep the current model. Without a listener the error is logged once via console.error. */
  'import-error': [error: Error, xml: string]
}
export interface BpmnViewerEmits {
  'element-click': [payload: Parameters<NonNullable<ViewerOptions['onElementClick']>>[0]]
  'trace-click': [payload: RuntimeTraceClickEvent]
  /** An `xml` import failed (initial mount or later update). Initial failures mount an empty process; update failures keep the current model. Without a listener the error is logged once via console.error. */
  'import-error': [error: Error, xml: string]
}

// FlowTree (DingTalk / Feishu style approval designer) -----------------------
export type {
  FlowTreeBranchNode,
  FlowTreeBranchType,
  FlowTreeBuiltinNodeType,
  FlowTreeConditionGroup,
  FlowTreeConditionRule,
  FlowTreeContainerRef,
  FlowTreeController,
  FlowTreeControllerOptions,
  FlowTreeControllerState,
  FlowTreeCustomNodeDescriptor,
  FlowTreeDocument,
  FlowTreeEngine,
  FlowTreeFormPermission,
  FlowTreeNodeBase,
  FlowTreeNodeRegistry,
  FlowTreeRouteNode,
  FlowTreeRouteType,
  FlowTreeSelection,
  FlowTreeStep,
  FlowTreeTargetGroup,
  FlowTreeTargetRef,
  FlowTreeValidationIssue,
  FlowTreeValidator,
} from '../../flow-tree/src/index.js'
export type {
  FlowTreeCompileOptions,
  FlowTreeDecompileDiagnostic,
  FlowTreeDecompileResult,
} from '../../flow-tree-bpmn/src/index.js'
export type {
  FlowTreeDataProviders,
  FlowTreeFormFieldSchema,
  FlowTreeNodePanelRenderer,
  FlowTreeOptionItem,
  FlowTreePropertiesPanelOptions,
} from '../../properties-flow-tree/src/index.js'
export type {
  FlowTreeCanvasOptions,
  FlowTreeShellMode,
  FlowTreeShellOptions,
  FlowTreeShellView,
  FlowTreeValidationResult,
} from '../../flow-tree-renderer/src/index.js'
export {
  createDefaultFlowTreeNodeRegistry,
  createEmptyFlowTree,
  createFlowTreeController,
  createSampleFlowTree,
  createSampleFlowTreeDataProviders,
  createSampleFlowTreeRuntime,
  formatFlowTreeNodeSummary,
  normalizeFlowTreeDocument,
  validateFlowTree,
} from '../../flow-tree/src/index.js'
export {
  compileBranchCondition,
  compileConditionGroups,
  compileFlowTreeToBpmn,
  createFlowTreeBpmnCompiler,
  decompileBpmnToFlowTree,
  exportFlowTreeBpmnXml,
} from '../../flow-tree-bpmn/src/index.js'
export { exportFlowTreeSvg } from '../../flow-tree-renderer/src/index.js'

import type {
  FlowTreeController as FTController,
  FlowTreeControllerOptions as FTControllerOptions,
  FlowTreeControllerState as FTControllerState,
  FlowTreeDocument as FTDocument,
  FlowTreeEngine as FTEngine,
  FlowTreeSelection as FTSelection,
  FlowTreeValidator as FTValidator,
} from '../../flow-tree/src/index.js'
import type {
  FlowTreeCompileOptions as FTCompileOptions,
  FlowTreeDecompileResult as FTDecompileResult,
} from '../../flow-tree-bpmn/src/index.js'
import type {
  FlowTreeDataProviders as FTDataProviders,
  FlowTreeNodePanelRenderer as FTNodePanelRenderer,
} from '../../properties-flow-tree/src/index.js'
import type {
  FlowTreeCanvas as FTCanvasInstance,
  FlowTreeCanvasOptions as FTCanvasOptions,
  FlowTreeShell as FTShellInstance,
  FlowTreeShellMode as FTShellMode,
  FlowTreeShellOptions as FTShellOptions,
  FlowTreeShellView as FTShellView,
  FlowTreeValidationResult as FTValidationResult,
} from '../../flow-tree-renderer/src/index.js'

export interface UseFlowTreeOptions extends FTControllerOptions {
  controller?: FTController
  xml?: string
  onImportError?: (error: Error, xml: string) => void
}
export function useFlowTree(options?: UseFlowTreeOptions): {
  controller: FTController
  state: FTControllerState
  commands: FTController['commands']
}

export interface FlowTreeCanvasProps extends BpmnNovaVisualProps {
  controller: FTController
  mode?: FTShellMode
  runtime?: ProcessInstanceSnapshot | null
  runtimeAssetResolver?: RuntimeAssetResolver
  formatRuntimeTime?: RuntimeTimeFormatter
  runtimeTimeFormat?: RuntimeTimeFormatOptions
  nodeSummaryResolver?: FTCanvasOptions['nodeSummaryResolver']
  nodeCardRenderer?: FTCanvasOptions['nodeCardRenderer']
  iconRegistry?: IconRegistry
  onNodeClick?: FTCanvasOptions['onNodeClick']
  onViewportChange?: FTCanvasOptions['onViewportChange']
}
export const FlowTreeCanvas: DefineComponent<FlowTreeCanvasProps>

export interface FlowTreePropertiesPanelProps extends BpmnNovaVisualProps {
  controller: FTController
  dataProviders?: FTDataProviders
  nodePanels?: Record<string, FTNodePanelRenderer>
  iconRegistry?: IconRegistry
}
export const FlowTreePropertiesPanel: DefineComponent<FlowTreePropertiesPanelProps>

export interface FlowTreeStudioProps extends BpmnNovaVisualProps {
  controller?: FTController
  document?: Partial<FTDocument> | null
  xml?: string
  engine?: FTEngine
  customNodes?: FTControllerOptions['customNodes']
  nodeRegistry?: FTControllerOptions['nodeRegistry']
  allowedNodeTypes?: readonly string[] | null
  compileOptions?: FTCompileOptions | null
  validator?: FTValidator | null
  mode?: FTShellMode
  allowedModes?: FTShellMode[] | null
  view?: FTShellView
  runtime?: ProcessInstanceSnapshot | null
  runtimeAssetResolver?: RuntimeAssetResolver
  formatRuntimeTime?: RuntimeTimeFormatter
  runtimeTimeFormat?: RuntimeTimeFormatOptions
  dataProviders?: FTDataProviders
  nodePanels?: Record<string, FTNodePanelRenderer>
  nodeSummaryResolver?: FTCanvasOptions['nodeSummaryResolver']
  nodeCardRenderer?: FTCanvasOptions['nodeCardRenderer']
  slotsConfig?: FTShellOptions['slots']
  regions?: FTShellOptions['regions']
  rightWidth?: number
  rightCollapsed?: boolean
  iconRegistry?: IconRegistry
}
export interface FlowTreeStudioEmits {
  change: [payload: { document: FTDocument; reason: string; exportXml: (engine?: FTEngine, options?: FTCompileOptions) => string }]
  'selection-change': [selection: FTSelection | null, selectedNode: any]
  'mode-change': [event: { mode: FTShellMode; view: FTShellView }]
  'update:mode': [mode: FTShellMode]
  validation: [result: FTValidationResult]
  'import-error': [error: Error, raw: string]
}
export const FlowTreeStudio: DefineComponent<FlowTreeStudioProps>
