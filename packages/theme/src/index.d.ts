import type { I18nController, NovaI18nOptions } from '../../i18n/src/index.js'

export type NovaThemeMode = 'light' | 'dark' | 'auto'
export type NovaResolvedTheme = 'light' | 'dark'

export interface NovaThemeState {
  mode: NovaThemeMode
  resolvedTheme: NovaResolvedTheme
}

export interface NovaThemeSnapshot {
  resolvedTheme: NovaResolvedTheme
  colors: Readonly<Record<NovaSemanticColorToken, string>>
  tones: Readonly<Record<string, Readonly<Required<NovaThemeTone>>>>
  fontFamily: string
}

export type NovaSemanticColorToken =
  | 'canvas' | 'surface' | 'surfaceRaised' | 'surfaceSubtle' | 'surfaceMuted'
  | 'text' | 'textSecondary' | 'textMuted' | 'textInverse'
  | 'border' | 'borderStrong' | 'divider'
  | 'primary' | 'primaryHover' | 'primarySoft' | 'focusRing'
  | 'edge' | 'gridDot' | 'backdrop'

export interface NovaThemeTone {
  foreground?: string
  background?: string
  border?: string
  strong?: string
}

export interface NovaThemePalette {
  colors?: Partial<Record<NovaSemanticColorToken, string>>
  shadows?: Partial<Record<'sm' | 'md' | 'lg', string>>
  tones?: Record<string, NovaThemeTone>
}

export interface NovaThemeOptions {
  mode?: NovaThemeMode
  light?: NovaThemePalette | null
  dark?: NovaThemePalette | null
}

export type NovaThemeInput = NovaThemeMode | NovaThemeOptions

export interface RuntimeActionAppearance {
  label?: string
  iconId?: string
  tone?: string
}

export interface RuntimeAppearanceOptions extends NovaI18nOptions {
  statuses?: Record<string, string>
  actions?: Record<string, RuntimeActionAppearance>
  transitions?: Record<string, { tone?: string }>
}

export interface RuntimeAppearanceActionInput {
  type?: string
  explicitLabel?: string
  label?: string
}

export interface RuntimeAppearanceTransitionInput {
  type?: string
}

export interface RuntimeAppearanceResolver {
  readonly i18n?: I18nController
  resolveStatus(status: string): string
  resolveAction(action?: RuntimeAppearanceActionInput): Required<RuntimeActionAppearance>
  resolveTransition(transition?: RuntimeAppearanceTransitionInput): { tone: string }
}

export class ThemeController {
  constructor(options: {
    root: HTMLElement
    theme?: NovaThemeInput | null
    onChange?: (state: NovaThemeState) => void
  })
  setTheme(theme: NovaThemeInput | null): NovaThemeState
  setMode(mode: NovaThemeMode): NovaThemeState
  getState(): NovaThemeState
  getSnapshot(theme?: 'current' | NovaResolvedTheme): NovaThemeSnapshot
  subscribe(listener: (state: NovaThemeState) => void): () => void
  destroy(): void
}

export function createThemeController(options: ConstructorParameters<typeof ThemeController>[0]): ThemeController
export function createRuntimeAppearance(options?: RuntimeAppearanceOptions, extra?: NovaI18nOptions | null): RuntimeAppearanceResolver
export function applyRuntimeTone(element: HTMLElement | SVGElement, tone?: string | null): string

export const NOVA_THEME_MODES: readonly NovaThemeMode[]
export const DEFAULT_RUNTIME_APPEARANCE: Readonly<{
  statuses: Readonly<Record<string, string>>
  actions: Readonly<Record<string, Readonly<Required<RuntimeActionAppearance>>>>
  transitions: Readonly<Record<string, Readonly<{ tone: string }>>>
}>
