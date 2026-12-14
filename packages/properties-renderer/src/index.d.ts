import type { BpmnEdge, BpmnNode, ElementSelection } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions, NovaLocale, NovaLocaleState, NovaMessagesOverride } from '../../i18n/src/index.js'
import type { IconRegistry } from '../../icons/src/index.js'
import type { PropertiesContext, PropertiesRegistry, PropertiesStudio, PropertyGroup } from '../../properties-core/src/index.js'
import type { NovaThemeInput, NovaThemeMode, NovaThemeState, ThemeController } from '../../theme/src/index.js'

export interface PropertiesPanelOptions extends NovaI18nOptions {
  container: HTMLElement
  registry: PropertiesRegistry
  studio?: PropertiesStudio | null
  designer?: PropertiesStudio | null
  canvas?: unknown
  iconRegistry?: IconRegistry
  emptyText?: string
  themeController?: ThemeController | null
  theme?: NovaThemeInput | null
  onThemeChange?: ((state: NovaThemeState) => void) | null
}
export class PropertiesPanel {
  readonly i18n: I18nController
  constructor(options: PropertiesPanelOptions)
  render(selection?: ElementSelection | null, element?: BpmnNode | BpmnEdge | null): { groups: PropertyGroup[]; context: PropertiesContext }
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaLocaleState
  getLocale(): string
  setTheme(theme: NovaThemeInput): NovaThemeState
  setThemeMode(mode: NovaThemeMode): NovaThemeState
  getThemeState(): NovaThemeState
  destroy(): void
}
