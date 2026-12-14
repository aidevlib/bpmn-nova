import type { NodeType } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions, NovaLocale, NovaLocaleState, NovaMessagesOverride } from '../../i18n/src/index.js'
import type { IconRegistry } from '../../icons/src/index.js'
import type { NovaThemeInput, NovaThemeMode, NovaThemeState, ThemeController } from '../../theme/src/index.js'

export interface PalettePosition { before?: string; after?: string; replace?: string; remove?: string; prepend?: boolean; append?: boolean }
export type PaletteCreateIntent =
  | { kind: 'node'; nodeType: NodeType; preset?: Record<string, unknown> }
  | { kind: 'template'; templateId: string; [key: string]: unknown }
  | { kind: 'action'; [key: string]: unknown }
export interface PaletteItem {
  id: string
  label: string
  description?: string
  iconId?: string
  create?: PaletteCreateIntent
  position?: PalettePosition
  visible?: (context: unknown) => boolean
}
export interface PaletteSection {
  id: string
  label: string
  items: PaletteItem[]
  collapsed?: boolean
  position?: PalettePosition
  visible?: (context: unknown) => boolean
}
export interface PaletteProvider {
  id: string
  priority?: number
  getSections?(context: unknown): PaletteSection[]
  sections?: PaletteSection[]
}
export class PaletteRegistry {
  registerProvider(priority: number, provider: PaletteProvider): () => void
  registerProvider(provider: PaletteProvider): () => void
  resolve(context?: unknown): PaletteSection[]
}
export const defaultBpmnPaletteProvider: PaletteProvider
export function createPaletteRegistry(): PaletteRegistry
export function createDefaultPaletteRegistry(options?: { providers?: PaletteProvider[] }): PaletteRegistry

export type PaletteItemRenderer = (context: {
  container: HTMLElement
  item: PaletteItem
  panel: PalettePanel
  beginCreate(): unknown
}) => void | (() => void)
export type PaletteSectionRenderer = (context: {
  container: HTMLElement
  section: PaletteSection
  panel: PalettePanel
}) => void | (() => void)

export interface PalettePanelOptions extends NovaI18nOptions {
  container: HTMLElement
  registry: PaletteRegistry
  studio: {
    getState(): unknown
    model?: unknown
    i18n?: I18nController
    /** When present, the panel refreshes item availability on modelChanged. */
    subscribe?(listener: (event: { type: string }) => void): () => void
    canAddNode?(nodeType: NodeType, count?: number): boolean
    nodeLimitReason?(nodeType: NodeType, count?: number): string | null
  }
  interactions: {
    beginCreate(intent: PaletteCreateIntent): unknown
    serialize(session: unknown): string
    /** When present, template items are greyed out while a node limit blocks them. */
    createBlockedReason?(intent: PaletteCreateIntent, point?: unknown): string | null
  }
  canvas?: unknown
  iconRegistry?: IconRegistry
  renderItem?: PaletteItemRenderer | null
  renderSection?: PaletteSectionRenderer | null
  themeController?: ThemeController | null
  theme?: NovaThemeInput | null
  onThemeChange?: ((state: NovaThemeState) => void) | null
}
export class PalettePanel {
  readonly i18n: I18nController
  constructor(options: PalettePanelOptions)
  setRegistry(registry: PaletteRegistry): void
  render(): void
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaLocaleState
  getLocale(): string
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  destroy(): void
}
