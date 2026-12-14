import type { BpmnNode, NodeDefinition, Point } from '../../core/src/index.js'

export interface NodeGeometry {
  kind: 'gateway' | 'data' | 'dataStore'
  scale: number
  center: Point
  outline: Readonly<{ width: number; height: number; radiusX: number; radiusY: number; rotation: number; strokeWidth: number; iconSize: number }>
  bounds: { x: number; y: number; width: number; height: number }
  iconBounds: { x: number; y: number; width: number; height: number }
  label: Point & { lineHeight: number }
  ports: Record<'left' | 'right' | 'top' | 'bottom', Point | null>
}

export function resolveNodeGeometry(node: BpmnNode, definition: NodeDefinition): NodeGeometry | null
export function resolvePresentationWaypoints(points: readonly Point[], sourceGeometry?: NodeGeometry | null, targetGeometry?: NodeGeometry | null): {
  points: Point[]
  sourceDocked: boolean
  targetDocked: boolean
}
