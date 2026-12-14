import type { AlignmentGuide, BpmnEdge, BpmnNode, ElementSelection, Point, ProcessModel, SelectionRect } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions, NovaLocale, NovaLocaleState, NovaMessagesOverride } from '../../i18n/src/index.js'
import type { IconRegistry, NodeVisualResolution } from '../../icons/src/index.js'
import type { NodeRuntimePresentation, ProcessInstanceSnapshot, RuntimePresentation } from '../../runtime/src/index.js'
import type { NovaThemeInput, NovaThemeMode, NovaThemeState, RuntimeAppearanceResolver, ThemeController } from '../../theme/src/index.js'
import type { SvgExportArtifact, SvgExportOptions, SvgExportPreviewController, SvgNodeRenderer } from '../../export-svg/src/index.js'
import type {
  EdgeLabelResolver,
  ElementBadgesMap,
  NodeDecorationResolver,
  NodeSubtitleResolver,
} from '../../node-presentation/src/index.js'
import type { PaletteRegistry } from '../../palette/src/index.js'

/** Viewport zoom range shared by the renderer and callers that clamp a requested zoom. */
export const ZOOM_LIMITS: { readonly min: number; readonly max: number }

export interface SceneBounds {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}
export type ViewportBounds = Pick<SceneBounds, 'left' | 'top' | 'right' | 'bottom'>
export function computeSceneBounds(model: ProcessModel, viewportBounds?: ViewportBounds | null, margin?: number): SceneBounds
export interface EdgeLabelMetrics {
  width: number
  height: number
  paddingX: number
  paddingY: number
  maxWidth: number
  lineHeight: number
  radius: number
  lines: string[]
}
export interface EdgeLabelBounds extends SelectionRect {
  left: number
  top: number
  right: number
  bottom: number
}
export interface EdgeLabelPlacement {
  x: number
  y: number
  bounds: EdgeLabelBounds
  strategy: 'inline' | 'offset' | 'fallback'
  segmentIndex: number
}
export function edgeLabelMetrics(value: string, options?: Partial<Pick<EdgeLabelMetrics, 'paddingX' | 'paddingY' | 'maxWidth' | 'lineHeight' | 'radius'>>): EdgeLabelMetrics
export function edgeLabelPlacement(points: Point[], metrics: EdgeLabelMetrics, options?: {
  startClearance?: number
  endClearance?: number
  innerClearance?: number
  obstaclePadding?: number
  labelGap?: number
  offsetStep?: number
  maxOffset?: number
  obstacles?: Array<SelectionRect | ViewportBounds>
}): EdgeLabelPlacement

export interface DiagramNodeRendererContext {
  container: HTMLElement
  node: BpmnNode
  definition: Record<string, unknown>
  runtimeState: NodeRuntimePresentation
  runtimePresentation: NodeRuntimePresentation
  visual: NodeVisualResolution
  semanticIconId: string | null
  mode: 'design' | 'viewer' | 'instance'
  model: ProcessModel
  themeState: NovaThemeState
  runtimeAppearance: RuntimeAppearanceResolver | null
  select(): void
  openRuntimeDetails(anchor?: Element): void
  renderSemanticIcon(target?: Element, options?: { className?: string; title?: string }): SVGSVGElement | null
}
export type DiagramNodeRenderer = (context: DiagramNodeRendererContext) => void | (() => void)
export interface QuickMenuItem {
  id?: string
  label?: string
  iconId?: string | null
  nodeType?: string
  preset?: Record<string, unknown>
  create?: { kind: 'node'; nodeType: string; preset?: Record<string, unknown> }
}
export interface QuickMenuSection {
  id: string
  label?: string
  items: QuickMenuItem[]
}
export interface QuickMenuProviderContext {
  source: BpmnNode | null
  edge: BpmnEdge | null
  targetKind: 'node' | 'edge'
  model: ProcessModel
  i18n: I18nController
  paletteRegistry: PaletteRegistry | null
}
export type QuickMenuProvider = (context: QuickMenuProviderContext) => QuickMenuSection[] | QuickMenuItem[] | null | undefined

export interface DiagramRendererOptions extends NovaI18nOptions {
  model?: ProcessModel
  mode?: 'design' | 'viewer' | 'instance'
  readOnly?: boolean
  runtime?: ProcessInstanceSnapshot | null
  iconRegistry?: IconRegistry
  paletteRegistry?: PaletteRegistry | null
  quickMenuProvider?: QuickMenuProvider | null
  nodeRenderers?: Record<string, DiagramNodeRenderer>
  nodeRenderer?: DiagramNodeRenderer
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  runtimePresenter?: (context: { model: ProcessModel; runtime: ProcessInstanceSnapshot | null; appearance: RuntimeAppearanceResolver | null; i18n?: I18nController }) => RuntimePresentation
  runtimeAppearance?: RuntimeAppearanceResolver | null
  svgExport?: SvgExportOptions & { label?: string; nodeRenderers?: Record<string, SvgNodeRenderer> }
  themeController?: ThemeController
  theme?: NovaThemeInput
  onThemeChange?: (state: NovaThemeState) => void
  onNodeClick?: (node: BpmnNode, event: Event) => void
  onNodePointerDown?: (node: BpmnNode, event: PointerEvent) => void
  onEdgeClick?: (edge: BpmnEdge, event: Event) => void
  onInsertNodeOnEdge?: (edge: BpmnEdge, nodeType: string, preset?: Record<string, unknown>) => void
  onCanvasClick?: (event: Event) => void
  onViewportChange?: (state: { zoom: number; pan: Point }) => void
  canCreateNodeType?: (nodeType: string) => boolean
  [key: string]: unknown
}
export class DiagramRenderer {
  readonly i18n: I18nController
  constructor(container: HTMLElement, options?: DiagramRendererOptions)
  model: ProcessModel
  readOnly: boolean
  paletteRegistry: PaletteRegistry | null
  screenToWorld(clientX: number, clientY: number): Point
  openQuickMenu(nodeId: string): boolean
  openEdgeInsertMenu(edgeId: string): boolean
  editEdgeName(edgeId: string): boolean
  closeTransientOverlays(): boolean
  setAlignmentGuides(guides?: AlignmentGuide[]): void
  setBoundaryDropTarget(nodeId?: string | null): void
  setReadOnly(readOnly: boolean): void
  setPaletteRegistry(registry: PaletteRegistry | null): void
  setElementBadges(badges: ElementBadgesMap | null): void
  setModel(model: ProcessModel): void
  setMode(mode: 'design' | 'viewer' | 'instance'): void
  setRuntime(runtime: ProcessInstanceSnapshot | null): void
  refreshPresentation(): void
  setSelection(selection: ElementSelection | null): void
  setConnectingSource(nodeId: string | null): void
  setSpacePressed(active: boolean): void
  setInteractionMode(mode: string): void
  getViewportState(): { zoom: number; pan: Point }
  setViewportState(state: { zoom?: number; pan?: Point }): void
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaLocaleState
  getLocale(): string
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController
  zoomBy(delta: number): void
  fitView(padding?: number, options?: Record<string, unknown>): void
  fitReadable(padding?: number): void
  actualSize(padding?: number): void
  render(): void
  destroy(): void
}
