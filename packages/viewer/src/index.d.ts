import type { BpmnEdge, BpmnNode, NodeType, ProcessModel } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions, NovaLocale, NovaLocaleState, NovaMessagesOverride } from '../../i18n/src/index.js'
import type { IconRegistry } from '../../icons/src/index.js'
import type {
  ActivityInstance,
  ActivityStatus,
  NodeRuntimePresentation,
  ProcessInstanceSnapshot,
  RuntimeApprovalActionPresentation,
  RuntimeAssetRef,
  RuntimeParticipant,
  RuntimePresentation,
  RuntimeTimeField,
  RuntimeTimeFormatOptions,
  RuntimeTimeFormatter,
  RuntimeTransition,
  RuntimeTransitionPresentation,
} from '../../runtime/src/index.js'
import type {
  NovaThemeInput,
  NovaThemeMode,
  NovaThemeState,
  RuntimeAppearanceOptions,
  RuntimeAppearanceResolver,
} from '../../theme/src/index.js'
import type { RuntimeTimelineSvgRenderer, SvgExportArtifact, SvgExportOptions, SvgExportPreviewController, SvgNodeRenderer } from '../../export-svg/src/index.js'
import type {
  EdgeLabelResolver,
  ElementBadgesMap,
  NodeDecorationResolver,
  NodeSubtitleResolver,
} from '../../node-presentation/src/index.js'

export type ViewerProjection = 'auto' | 'standard' | 'approval' | 'compact'
export interface RuntimeTraceItem {
  id: string
  kind: 'activity' | 'milestone' | 'transition'
  elementId?: string
  visitId?: string | null
  transitionId?: string
  type?: RuntimeTransition['type']
  name: string
  nodeType?: NodeType
  status: ActivityStatus | 'active' | 'resolved'
  statusLabel: string
  summary: string
  time: string
  startTime?: string
  endTime?: string
  outcome?: string
  comment?: string
  round?: number
  participants?: RuntimeParticipant[]
  records?: ActivityInstance[]
  actions?: RuntimeApprovalActionPresentation[]
  latestAction?: RuntimeApprovalActionPresentation | null
  actionText?: string
  actionSummary?: string
  imageCount?: number
  fileCount?: number
  assetCount?: number
  predicted: boolean
  automated?: boolean
  order: number
}
export interface RuntimeTraceLink {
  id: string
  sourceItemId: string
  targetItemId: string
  sourceElementId: string
  targetElementId: string
  sourceEdgeIds: string[]
  label: string
  predicted: boolean
}
export interface RuntimeTraceGroup {
  id: string
  kind: 'parallel'
  gatewayId: string
  label: string
  itemIds: string[]
  completed: number
  total: number
  status: ActivityStatus
  order: number
}
export interface RuntimeTraceProjection {
  graphModel: ProcessModel
  graphRuntime: ProcessInstanceSnapshot
  items: RuntimeTraceItem[]
  links: RuntimeTraceLink[]
  groups: RuntimeTraceGroup[]
  warnings: string[]
  mappings: {
    nodes: Record<string, string[]>
    edges: Record<string, string[]>
    items: Record<string, { elementIds: string[]; activityIds: string[]; visitIds: string[] }>
    edgeVisits: Record<string, string[]>
  }
}
export interface RuntimeTraceProjectionOptions {
  includePredicted?: boolean
  showStartMilestone?: boolean
  showEndMilestone?: boolean
}
export function createRuntimeTraceProjection(context: {
  model: ProcessModel
  runtime?: ProcessInstanceSnapshot | null
  presentation?: RuntimePresentation
  options?: RuntimeTraceProjectionOptions
} & NovaI18nOptions): RuntimeTraceProjection

export interface ViewerTimelineContext {
  model: ProcessModel
  runtime: ProcessInstanceSnapshot | null
  projection: Exclude<ViewerProjection, 'auto'>
  traceProjection: RuntimeTraceProjection | null
  viewer: BpmnViewer
}
export type ViewerTimelinePadding = 'default' | 'compact' | 'none' | number | string
export interface ViewerTimelineOptions {
  title?: string | null | ((context: ViewerTimelineContext) => string | null)
  description?: string | null | ((context: ViewerTimelineContext) => string | null)
  padding?: ViewerTimelinePadding | ((context: ViewerTimelineContext) => ViewerTimelinePadding | null | undefined)
}
export type RuntimeDetailsPlacement = 'popover' | 'center' | 'bottom'
export interface RuntimeDetailsLayoutOptions {
  placement?: RuntimeDetailsPlacement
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
export type RuntimeAssetPurpose = 'thumbnail' | 'preview' | 'download' | 'export'
export type RuntimeAssetResolver = (
  asset: RuntimeAssetRef,
  context: { purpose: RuntimeAssetPurpose; action: RuntimeApprovalActionPresentation; signal: AbortSignal },
) => string | null | Promise<string | null>
export type ResolveRuntimeAsset = (
  asset: RuntimeAssetRef,
  purpose: RuntimeAssetPurpose,
  action: RuntimeApprovalActionPresentation,
) => Promise<string | null>
export type RuntimeDetailsRenderer = (context: {
  container: HTMLElement
  viewer: BpmnViewer
  node: BpmnNode
  presentation: NodeRuntimePresentation
  anchor: Element | null
  layout: Required<RuntimeDetailsLayoutOptions>
  resolveAsset: ResolveRuntimeAsset
  themeState: NovaThemeState
  runtimeAppearance: RuntimeAppearanceResolver
  i18n?: I18nController
  formatTime?: (value?: string | null, field?: RuntimeTimeField) => string
  close(): void
}) => void | (() => void)
export type RuntimeTransitionDetailsRenderer = (context: {
  container: HTMLElement
  viewer: BpmnViewer
  transition: RuntimeTransitionPresentation
  sourceNode: BpmnNode | null
  targetNode: BpmnNode | null
  anchor: Element | null
  layout: Required<RuntimeDetailsLayoutOptions>
  resolveAsset: ResolveRuntimeAsset
  themeState: NovaThemeState
  runtimeAppearance: RuntimeAppearanceResolver
  i18n?: I18nController
  formatTime?: (value?: string | null, field?: RuntimeTimeField) => string
  close(): void
  locateSource(): void
  locateTarget(): void
}) => void | (() => void)
export type RuntimeTimelineRenderer = (context: {
  container: HTMLElement
  model: ProcessModel
  runtime: ProcessInstanceSnapshot
  presentation: RuntimePresentation
  projection: RuntimeTraceProjection
  title: string | null
  description: string | null
  padding?: ViewerTimelinePadding
  iconRegistry: IconRegistry
  themeState: NovaThemeState
  appearance: RuntimeAppearanceResolver
  i18n?: I18nController
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  formatTime?: (value?: string | null, field?: RuntimeTimeField) => string
  resolveAsset: ResolveRuntimeAsset
  onAssetPreview(asset: RuntimeAssetRef, action: RuntimeApprovalActionPresentation): void
  onItemClick(item: RuntimeTraceItem, event: Event): void
  onDetailsRequest(item: RuntimeTraceItem, anchor: Element, event: Event): void
  onTransitionRequest(item: RuntimeTraceItem, anchor: Element, event: Event): void
}) => void | (() => void)
export interface RuntimeTraceClickEvent {
  targetType: 'node' | 'edge' | 'visit' | 'transition'
  elementId?: string
  element?: BpmnNode | BpmnEdge | null
  visitId?: string | null
  traceItem?: RuntimeTraceItem | null
  transition?: RuntimeTransitionPresentation | null
  presentation?: NodeRuntimePresentation | null
  activityInstances: ActivityInstance[]
  actions: RuntimeApprovalActionPresentation[]
  runtime: ProcessInstanceSnapshot | null
  projection: Exclude<ViewerProjection, 'auto'>
  originalEvent?: Event
  viewer: BpmnViewer
}
export interface ViewerOptions extends NovaI18nOptions {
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
  runtimeTraceOptions?: RuntimeTraceProjectionOptions
  timeline?: ViewerTimelineOptions
  runtimeDetails?: RuntimeDetailsOptions
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  onTraceClick?: (payload: RuntimeTraceClickEvent) => void
  runtimePresenter?: (context: { model: ProcessModel; runtime: ProcessInstanceSnapshot | null; appearance: RuntimeAppearanceResolver; i18n?: I18nController }) => RuntimePresentation
  runtimeTraceProjector?: (context: { model: ProcessModel; runtime: ProcessInstanceSnapshot; presentation: RuntimePresentation; options: RuntimeTraceProjectionOptions; i18n?: I18nController }) => RuntimeTraceProjection
  runtimeAssetResolver?: RuntimeAssetResolver
  theme?: NovaThemeInput
  runtimeAppearance?: RuntimeAppearanceOptions
  svgExport?: SvgExportOptions & { label?: string; nodeRenderers?: Record<string, SvgNodeRenderer>; runtimeTimelineRenderer?: RuntimeTimelineSvgRenderer }
  onThemeChange?: (state: NovaThemeState) => void
  runtimeTimelineRenderer?: RuntimeTimelineRenderer
  onRuntimeTraceItemClick?: (payload: { item: RuntimeTraceItem; projection: RuntimeTraceProjection; viewer: BpmnViewer; event: Event }) => void
  onProjectionChange?: (payload: { requested: ViewerProjection; active: Exclude<ViewerProjection, 'auto'> }) => void
  runtimeDetailsRenderer?: RuntimeDetailsRenderer | null
  onRuntimeDetailsOpen?: (payload: { node: BpmnNode; presentation: NodeRuntimePresentation; layout: Required<RuntimeDetailsLayoutOptions>; close(): void }) => void
  runtimeTransitionDetailsRenderer?: RuntimeTransitionDetailsRenderer | null
  onRuntimeTransitionDetailsOpen?: (payload: { transition: RuntimeTransitionPresentation; sourceNode: BpmnNode | null; targetNode: BpmnNode | null; layout: Required<RuntimeDetailsLayoutOptions>; close(): void }) => void
  onElementClick?: (payload: { kind: 'node' | 'edge'; element: BpmnNode | BpmnEdge; runtime: ProcessInstanceSnapshot | null; presentation: NodeRuntimePresentation | null } | null) => void
}

export function renderDefaultRuntimeTimeline(context: Parameters<RuntimeTimelineRenderer>[0]): void | (() => void)
export function formatRuntimeAssetSize(value: number | null | undefined): string
export function renderRuntimeApprovalContent(context: {
  container: HTMLElement
  actions?: RuntimeApprovalActionPresentation[]
  action?: RuntimeApprovalActionPresentation
  resolveAsset?: ResolveRuntimeAsset
  onAssetPreview?: (asset: RuntimeAssetRef, action: RuntimeApprovalActionPresentation) => void
  onPreview?: (asset: RuntimeAssetRef, action: RuntimeApprovalActionPresentation) => void
  compact?: boolean
  imageLimit?: number
} & NovaI18nOptions): void | (() => void)
export function renderDefaultRuntimeDetails(context: Parameters<RuntimeDetailsRenderer>[0]): void | (() => void)
export function renderDefaultRuntimeTransitionDetails(context: Parameters<RuntimeTransitionDetailsRenderer>[0]): void | (() => void)
export function projectModel(model: ProcessModel, projection?: ViewerProjection): ProcessModel

export class BpmnViewer {
  readonly i18n: I18nController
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
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaLocaleState
  getLocale(): string
  setDisplayOptions(options: { timeline?: ViewerTimelineOptions; runtimeDetails?: RuntimeDetailsOptions; runtimeTraceOptions?: RuntimeTraceProjectionOptions; runtimeAssetResolver?: RuntimeAssetResolver | null; formatRuntimeTime?: RuntimeTimeFormatter | null; runtimeTimeFormat?: RuntimeTimeFormatOptions | null; replace?: boolean }): void
  setProjection(projection: ViewerProjection): void
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController
  setRuntimeAppearance(options: RuntimeAppearanceOptions | null): void
  fitView(): void
  zoomBy(delta: number): void
  clearSelection(): void
  openRuntimeDetails(node: BpmnNode, presentation?: NodeRuntimePresentation, anchor?: Element | null): boolean
  openRuntimeTransitionDetails(transition: RuntimeTransitionPresentation | string, anchor?: Element | null): boolean
  closeRuntimeAssetPreview(): void
  closeRuntimeDetails(): void
  refresh(): void
  destroy(): void
}
