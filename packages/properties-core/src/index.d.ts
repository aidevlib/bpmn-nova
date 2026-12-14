import type { BpmnEdge, BpmnNode, ElementSelection, EngineId, ProcessModel } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions } from '../../i18n/src/index.js'

export type PropertyEntryType =
  | 'text' | 'textarea' | 'code' | 'expression' | 'number' | 'select' | 'switch' | 'range' | 'readonly' | 'action' | 'tags'
  | 'table' | 'branchList' | 'flow-list' | 'node-list' | 'user-select' | 'form-select' | 'process-select' | 'resource-select' | 'node-select'
  | (string & {})
export interface PropertiesStudio {
  model: ProcessModel
  selection: ElementSelection | null
  i18n?: I18nController
  propertiesProfile?: 'business' | 'developer'
  getSelectedElement(): ProcessModel | BpmnNode | BpmnEdge | Array<BpmnNode | BpmnEdge> | null
  updateProcess?(patch: Partial<ProcessModel>): unknown
  updateNode?(id: string, patch: Partial<BpmnNode>): unknown
  updateEdge?(id: string, patch: Partial<BpmnEdge>): unknown
  commands?: Record<string, Function>
}
export interface PropertiesContext {
  registry: PropertiesRegistry
  studio: PropertiesStudio
  designer: PropertiesStudio
  model: ProcessModel
  selection: ElementSelection | null
  element: ProcessModel | BpmnNode | BpmnEdge
  kind: 'none' | 'process' | 'node' | 'edge' | 'multi'
  profile: 'business' | 'developer'
  definition?: { bpmnType: string; label: string; kind: string; [key: string]: unknown } | null
  engine: EngineId
  i18n: I18nController
  t(key: string, params?: Record<string, unknown>): string
  is(value: string | ((context: PropertiesContext) => boolean)): boolean
  get(path: string, fallback?: unknown): unknown
  set(path: string, value: unknown): void
  extensions: { get(name: string, fallback?: unknown): unknown; set(name: string, value: unknown): void }
  data(name: string): unknown
}
export interface PropertyOption { value: unknown; label: string; disabled?: boolean }
export interface PropertyEntry {
  id: string
  type?: PropertyEntryType
  label?: string
  iconId?: string
  fields?: Array<'name' | 'condition' | 'default'>
  relation?: 'source' | 'target'
  emptyText?: string
  path?: string
  component?: string
  placeholder?: string
  note?: string
  required?: boolean
  readonly?: boolean
  level?: 'business' | 'developer'
  visible?: (context: PropertiesContext) => boolean
  appliesTo?: AppliesTo
  getValue?: (context: PropertiesContext) => unknown
  setValue?: (context: PropertiesContext, value: unknown) => void
  validate?: (value: unknown, context: PropertiesContext) => string | null
  parse?: (value: unknown, context: PropertiesContext) => unknown
  options?: Array<PropertyOption | [unknown, string] | string> | ((context: PropertiesContext) => Array<PropertyOption | [unknown, string] | string>)
  [key: string]: unknown
}
export interface PropertyPosition { prepend?: boolean; append?: boolean; before?: string; after?: string; replace?: string; remove?: string }
export interface PropertyGroup {
  id: string
  label: string
  entries: PropertyEntry[]
  description?: string
  collapsed?: boolean
  collapsible?: boolean
  level?: 'business' | 'developer'
  position?: PropertyPosition
  appliesTo?: AppliesTo
  [key: string]: unknown
}
export interface AppliesTo {
  kind?: 'none' | 'process' | 'node' | 'edge' | 'multi' | Array<'none' | 'process' | 'node' | 'edge' | 'multi'>
  nodeType?: string | string[]
  bpmnType?: string | string[]
  engine?: EngineId
  engines?: EngineId[]
  predicate?: (context: PropertiesContext) => boolean
  [key: string]: unknown
}
export interface PropertiesProvider {
  id: string
  priority?: number
  appliesTo?: AppliesTo | ((context: PropertiesContext) => boolean)
  getGroups?: (context: PropertiesContext) => PropertyGroup[] | ((groups: PropertyGroup[], context: PropertiesContext) => PropertyGroup[])
  groups?: PropertyGroup[] | ((context: PropertiesContext) => PropertyGroup[])
}
export type PropertyComponentRenderer = (context: {
  container: HTMLElement
  entry: PropertyEntry
  context: PropertiesContext
  value: unknown
  commit(value: unknown): void
}) => void | (() => void)
export interface PropertiesRegistryOptions extends NovaI18nOptions {
  studio?: PropertiesStudio | null
  designer?: PropertiesStudio | null
  components?: Record<string, PropertyComponentRenderer>
  dataProviders?: Record<string, unknown>
}

export function getPath(object: unknown, path: string, fallback?: unknown): unknown
export function setPath<T extends object>(object: T, path: string, value: unknown): T
export function normalizeOptions(options?: Array<PropertyOption | [unknown, string] | string>): PropertyOption[]
export function matchesAppliesTo(appliesTo: AppliesTo | ((context: PropertiesContext) => boolean) | undefined, context: PropertiesContext): boolean
export function propertyEntry(config: PropertyEntry): PropertyEntry
export function propertyGroup(config: PropertyGroup): PropertyGroup
export class PropertiesRegistry {
  constructor(options?: PropertiesRegistryOptions)
  studio: PropertiesStudio | null
  designer: PropertiesStudio | null
  i18n: I18nController | null
  setStudio(studio: PropertiesStudio): this
  setDesigner(designer: PropertiesStudio): this
  setI18n(i18n: I18nController | null): this
  registerProvider(priority: number, provider: PropertiesProvider): () => void
  registerProvider(provider: PropertiesProvider): () => void
  registerComponent(name: string, renderer: PropertyComponentRenderer): () => void
  registerDataProvider(name: string, provider: unknown): () => void
  getDataProvider(name: string): unknown
  createContext(selection?: ElementSelection | null, element?: BpmnNode | BpmnEdge | null, options?: NovaI18nOptions | null): PropertiesContext
  getGroups(selection?: ElementSelection | null, element?: BpmnNode | BpmnEdge | null, options?: NovaI18nOptions | null): { groups: PropertyGroup[]; context: PropertiesContext }
  getValue(entry: PropertyEntry, context: PropertiesContext): unknown
  setValue(entry: PropertyEntry, value: unknown, context: PropertiesContext): unknown
}
export function createPropertiesRegistry(options?: PropertiesRegistryOptions): PropertiesRegistry
