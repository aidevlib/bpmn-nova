import type {
  BpmnEdge,
  BpmnNode,
  EngineId,
  ElementSelection,
  LayoutOptions,
  NodeType,
  ProcessModel,
} from '../../core/src/index.js'
import type { ExportBpmnOptions } from '../../bpmn-model/src/index.js'
import type { DiagramRenderer } from '../../renderer-svg/src/index.js'
import type { I18nController, NovaI18nOptions, NovaLocale, NovaLocaleState, NovaMessagesOverride } from '../../i18n/src/index.js'
import type { NovaThemeInput, NovaThemeMode, NovaThemeState, ThemeController } from '../../theme/src/index.js'
import type { SvgExportArtifact, SvgExportOptions, SvgExportPreviewController, SvgNodeRenderer } from '../../export-svg/src/index.js'

export interface DesignerState {
  selection: ElementSelection | null
  connectingSource: string | null
  canUndo: boolean
  canRedo: boolean
  engine: EngineId
}
export interface DesignerOptions extends NovaI18nOptions {
  container: HTMLElement
  model: ProcessModel
  historyLimit?: number
  onChange?: (model: ProcessModel, reason: string) => void
  onSelectionChange?: (selection: ElementSelection | null, element: BpmnNode | BpmnEdge | null) => void
  onStateChange?: (state: DesignerState) => void
  onViewportChange?: (state: { zoom: number; pan: { x: number; y: number } }) => void
  themeController?: ThemeController
  theme?: NovaThemeInput
  onThemeChange?: (state: NovaThemeState) => void
  svgExport?: SvgExportOptions & { label?: string; nodeRenderers?: Record<string, SvgNodeRenderer> }
}

export function normalizeCanvasCoordinate(value: unknown): number
export function canSequenceConnect(model: ProcessModel, sourceId: string, targetId: string): boolean
export class BpmnDesigner {
  readonly i18n: I18nController
  constructor(options: DesignerOptions)
  model: ProcessModel
  selection: ElementSelection | null
  connectingSource: string | null
  renderer: DiagramRenderer
  properties?: unknown
  getSelectedElement(): BpmnNode | BpmnEdge | null
  getState(): DesignerState
  setModel(model: ProcessModel, options?: { resetHistory?: boolean }): void
  select(selection: ElementSelection): void
  clearSelection(): void
  on(event: 'change', handler: (payload: { model: ProcessModel; reason: string; state: DesignerState }) => void): () => void
  on(event: 'selection', handler: (payload: { selection: ElementSelection | null; element: BpmnNode | BpmnEdge | null; state: DesignerState }) => void): () => void
  off(event: 'change' | 'selection', handler: Function): void
  exportXml(engine?: EngineId, options?: ExportBpmnOptions): string
  exportSvg(options?: SvgExportOptions): Promise<SvgExportArtifact>
  openSvgExportPreview(options?: SvgExportOptions & { previewTitle?: string; onDownload?: (artifact: SvgExportArtifact) => void }): SvgExportPreviewController
  importXml(xml: string, engineHint?: EngineId): ProcessModel
  validate(): Array<{ code: string; level: 'error' | 'warning'; elementId?: string; message: string }>
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaLocaleState
  getLocale(): string
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  addNode(type: NodeType, x: number, y: number, overrides?: Partial<BpmnNode>): BpmnNode
  quickAdd(sourceId: string, type?: NodeType, preset?: Partial<BpmnNode>): BpmnNode | null
  startConnect(sourceId: string): void
  connect(source: string, target: string, overrides?: Partial<BpmnEdge>): BpmnEdge | null
  changeNodeType(id: string, type: NodeType): void
  changeElementId(kind: 'process' | 'node' | 'edge', oldId: string, nextId: string): boolean
  updateProcess(patch: Partial<ProcessModel>): void
  updateNode(id: string, patch: Partial<BpmnNode>): void
  updateEdge(id: string, patch: Partial<BpmnEdge>): void
  updateEdges(patches: Array<{ id: string; patch: Partial<BpmnEdge> }>): void
  resetEdgeRoute(id: string): void
  rerouteEdges(options?: LayoutOptions): void
  autoLayout(direction?: 'horizontal' | 'vertical'): void
  beautify(options?: LayoutOptions): void
  removeSelection(): void
  setEngine(engine: EngineId): void
  undo(): void
  redo(): void
  destroy(): void
}
