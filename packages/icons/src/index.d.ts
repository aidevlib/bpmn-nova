import type { BpmnNode, NodeDefinition, NodeType, ProcessModel } from '../../core/src/index.js'

export interface IconPathDescriptor { d: string; [attribute: string]: string }
export interface IconDescriptor {
  id: string
  viewBox: string
  paths: IconPathDescriptor[]
  fill?: string
}
export type NodeVisualSurface = 'palette' | 'canvas' | 'viewer' | 'timeline'
export interface NodeVisualOptions {
  surface?: NodeVisualSurface
  model?: ProcessModel | null
  detectFromTopology?: boolean
  starterEnabled?: boolean
}
export interface NodeVisualResolution { iconId: string | null; activityMarkerIds: string[]; role?: 'starter' }

export const DEFAULT_ICONS: readonly IconDescriptor[]
export function resolveMultiInstanceMode(input: NodeType | BpmnNode | Record<string, unknown> | null | undefined): 'parallel' | 'sequential' | null
export function resolveNodeVisual(input: NodeType | BpmnNode | { nodeType?: NodeType; preset?: Partial<BpmnNode> }, options?: NodeVisualOptions): NodeVisualResolution
export function iconIdForNode(input: NodeType | BpmnNode | { nodeType?: NodeType; preset?: Partial<BpmnNode> }, definitionOrOptions?: NodeDefinition | NodeVisualOptions): string | null
export class IconRegistry {
  constructor(icons?: IconDescriptor[])
  register(icon: IconDescriptor): () => void
  resolve(id: string, fallback?: string | null): IconDescriptor | null
  has(id: string): boolean
}
export function createIconElement(descriptor: IconDescriptor | null, options?: { className?: string; title?: string }): SVGSVGElement | null
export function hydrateIcons(root: ParentNode, registry: IconRegistry): void
export function createDefaultIconRegistry(extraIcons?: IconDescriptor[]): IconRegistry
