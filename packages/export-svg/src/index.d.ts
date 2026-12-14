import type { BpmnNode, ProcessModel } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions } from '../../i18n/src/index.js'
import type { IconRegistry, NodeVisualResolution } from '../../icons/src/index.js'
import type { NodeRuntimePresentation, ProcessInstanceSnapshot, RuntimeApprovalActionPresentation, RuntimePresentation, RuntimeAssetRef, RuntimeTimeField, RuntimeTimeFormatOptions, RuntimeTimeFormatter } from '../../runtime/src/index.js'
import type { NovaResolvedTheme, NovaThemeSnapshot, RuntimeAppearanceOptions, RuntimeAppearanceResolver, ThemeController } from '../../theme/src/index.js'
import type {
  EdgeLabelResolver,
  ElementBadgesMap,
  NodeDecorationResolver,
  NodeSubtitleResolver,
} from '../../node-presentation/src/index.js'

export type SvgExportTheme = 'current' | NovaResolvedTheme
export interface SvgExportOptions extends NovaI18nOptions {
  theme?: SvgExportTheme
  transparentBackground?: boolean
  padding?: number
  filename?: string
  title?: string
  signal?: AbortSignal
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
}
export interface SvgExportWarning {
  code: string
  message: string
  elementId?: string
  assetId?: string
}
export interface SvgExportArtifact {
  svg: string
  blob: Blob
  filename: string
  mimeType: 'image/svg+xml'
  width: number
  height: number
  viewBox: { x: number; y: number; width: number; height: number }
  warnings: readonly SvgExportWarning[]
}
export interface SvgNodeRendererContext {
  container: SVGGElement
  node: BpmnNode
  definition: Record<string, unknown>
  runtimePresentation: NodeRuntimePresentation | null
  visual: NodeVisualResolution
  model: ProcessModel
  themeSnapshot: NovaThemeSnapshot
  iconRegistry: IconRegistry
}
export type SvgNodeRenderer = (context: SvgNodeRendererContext) => void | boolean
export type RuntimeTimelineSvgRenderer = (context: {
  container: SVGGElement
  document: Document
  projection: Record<string, unknown>
  model: ProcessModel
  runtime: ProcessInstanceSnapshot | null
  themeSnapshot: NovaThemeSnapshot
  appearance: RuntimeAppearanceResolver
  resolveAsset?: SvgRuntimeAssetResolver
  formatTime?: (value?: string | null, field?: RuntimeTimeField) => string
  i18n?: I18nController
  signal?: AbortSignal
}) => void | { height?: number } | Promise<void | { height?: number }>
export type SvgRuntimeAssetResolver = (asset: RuntimeAssetRef, purpose: 'export', action: RuntimeApprovalActionPresentation) => string | null | Promise<string | null>
export interface DiagramSvgExportContext extends NovaI18nOptions {
  document?: Document
  root?: HTMLElement
  model: ProcessModel
  visualModel?: ProcessModel
  runtime?: ProcessInstanceSnapshot | null
  runtimePresentation?: RuntimePresentation
  runtimeAppearance?: RuntimeAppearanceOptions | RuntimeAppearanceResolver | null
  themeController?: ThemeController
  themeSnapshot?: NovaThemeSnapshot
  iconRegistry?: IconRegistry
  nodeRenderers?: Record<string, SvgNodeRenderer>
  htmlNodeRenderers?: Record<string, Function>
  htmlNodeRenderer?: Function
  nodeSubtitleResolver?: NodeSubtitleResolver
  edgeLabelResolver?: EdgeLabelResolver
  nodeDecorationResolver?: NodeDecorationResolver
  elementBadges?: ElementBadgesMap | null
  mode?: 'design' | 'viewer' | 'instance'
  label?: string
}
export interface RuntimeTimelineSvgExportContext extends NovaI18nOptions {
  document?: Document
  root?: HTMLElement
  model: ProcessModel
  runtime: ProcessInstanceSnapshot | null
  projection: { items: any[]; groups: any[]; links: any[] }
  title?: string | null
  description?: string | null
  runtimeAppearance?: RuntimeAppearanceOptions | RuntimeAppearanceResolver | null
  themeController?: ThemeController
  themeSnapshot?: NovaThemeSnapshot
  iconRegistry?: IconRegistry
  resolveAsset?: SvgRuntimeAssetResolver
  assetCache?: Map<string, string>
  timelineRenderer?: RuntimeTimelineSvgRenderer
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  label?: string
}
export function sanitizeSvgFilename(value: string, fallback?: string): string
export function exportDiagramSvg(context: DiagramSvgExportContext, options?: SvgExportOptions): Promise<SvgExportArtifact>
export function exportRuntimeTimelineSvg(context: RuntimeTimelineSvgExportContext, options?: SvgExportOptions & { width?: number; description?: string }): Promise<SvgExportArtifact>
export function downloadSvg(artifact: SvgExportArtifact, options?: { document?: Document }): string

export interface SvgExportPreviewOptions extends NovaI18nOptions {
  container: HTMLElement
  createArtifact(options: SvgExportOptions): Promise<SvgExportArtifact>
  title?: string
  initialTheme?: SvgExportTheme
  onClose?: () => void
  onDownload?: (artifact: SvgExportArtifact) => void
}
export class SvgExportPreviewController {
  constructor(options: SvgExportPreviewOptions)
  readonly artifact: SvgExportArtifact | null
  readonly closed: boolean
  setTheme(theme: SvgExportTheme): void
  setTransparentBackground(value: boolean): void
  fit(): void
  actualSize(): void
  focus(): void
  close(options?: { immediate?: boolean }): void
}
export function openSvgExportPreview(options: SvgExportPreviewOptions): SvgExportPreviewController
