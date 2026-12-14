import type { BpmnEdge, BpmnNode, NodeDefinition, ProcessModel } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions } from '../../i18n/src/index.js'

export interface NodeSubtitleResolverContext {
  readonly node: BpmnNode
  readonly definition: NodeDefinition
  readonly model: ProcessModel
  readonly mode: 'design' | 'viewer'
  readonly surface: 'canvas' | 'svg-export'
  readonly defaultSubtitle: string
}

export type NodeSubtitleResolver = (
  context: Readonly<NodeSubtitleResolverContext>,
) => string | null | undefined

export type EdgeStartMarker = 'default' | 'condition' | null

export interface EdgeLabelResolverContext {
  readonly edge: BpmnEdge
  readonly model: ProcessModel
  readonly mode: 'design' | 'viewer' | 'instance'
  readonly surface: 'canvas' | 'svg-export'
  readonly defaultLabel: string
  readonly sourceNode: BpmnNode | null
  readonly targetNode: BpmnNode | null
  readonly i18n: I18nController
}

export type EdgeLabelResolver = (
  edge: BpmnEdge,
  context: Readonly<EdgeLabelResolverContext>,
) => string | null | undefined

export type NodeBadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'
export type NodeBadgePlacement = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
export type NodeBadgeKind = 'dot' | 'count' | 'pill' | 'icon'

export interface NodeBadge {
  id?: string
  kind?: NodeBadgeKind
  tone?: NodeBadgeTone | 'error'
  text?: string | number
  label?: string | number
  count?: number
  iconId?: string | null
  placement?: NodeBadgePlacement
  title?: string
}

export interface NormalizedNodeBadge {
  readonly id: string
  readonly kind: NodeBadgeKind
  readonly tone: NodeBadgeTone
  readonly text: string
  readonly count: number | undefined
  readonly iconId: string | null
  readonly placement: NodeBadgePlacement
  readonly title: string
}

export interface NodeDecoration {
  status?: 'error' | 'warning' | 'info' | 'success' | null
  count?: number
  title?: string
  placement?: NodeBadgePlacement
  badges?: NodeBadge[]
  ringTone?: NodeBadgeTone | 'error' | null
}

export interface ResolvedNodeDecoration {
  readonly badges: readonly NormalizedNodeBadge[]
  readonly ringTone: NodeBadgeTone | null
}

export interface NodeDecorationResolverContext {
  readonly node: BpmnNode
  readonly definition: NodeDefinition
  readonly model: ProcessModel
  readonly mode: 'design' | 'viewer' | 'instance'
  readonly surface: 'canvas' | 'svg-export'
}

export type NodeDecorationResolver = (
  context: Readonly<NodeDecorationResolverContext>,
) => NodeDecoration | NodeBadge[] | null | undefined

export type ElementBadgesMap =
  | Record<string, NodeDecoration | NodeBadge[] | null | undefined>
  | ReadonlyMap<string, NodeDecoration | NodeBadge[] | null | undefined>

export interface NodeSubtitleOptions extends NovaI18nOptions {
  model?: ProcessModel | null
  detectFromTopology?: boolean
  starterEnabled?: boolean
}

export function resolveDefaultNodeSubtitle(node: BpmnNode, options?: NodeSubtitleOptions | null): string
export function supportsNodeSubtitle(definition: NodeDefinition): boolean
export function resolveNodeSubtitle(context: {
  node: BpmnNode
  definition: NodeDefinition
  model: ProcessModel
  mode: 'design' | 'viewer'
  surface: 'canvas' | 'svg-export'
  resolver?: NodeSubtitleResolver | null
  detectFromTopology?: boolean
  starterEnabled?: boolean
} & NovaI18nOptions): string | null

export function resolveEdgeStartMarker(edge: BpmnEdge, model?: ProcessModel | null): EdgeStartMarker
export function resolveEdgeLabel(context: {
  edge: BpmnEdge
  model: ProcessModel
  mode: 'design' | 'viewer' | 'instance'
  surface: 'canvas' | 'svg-export'
  resolver?: EdgeLabelResolver | null
} & NovaI18nOptions): string | null

export function resolveNodeDecorations(context: {
  node: BpmnNode
  definition: NodeDefinition
  model: ProcessModel
  mode: 'design' | 'viewer' | 'instance'
  surface: 'canvas' | 'svg-export'
  resolver?: NodeDecorationResolver | null
  elementBadges?: ElementBadgesMap | null
}): ResolvedNodeDecoration
