import { NODE_DEFINITIONS } from './model.js';
import { elementScopeId } from './scope.js';

export const BOUNDARY_SNAP_MARGIN = 22;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function isBoundaryEventNode(node) {
  const type = typeof node === 'string' ? node : node?.type;
  return NODE_DEFINITIONS[type]?.kind === 'boundary';
}

export function isBoundaryHostActivity(node) {
  const type = typeof node === 'string' ? node : node?.type;
  const kind = NODE_DEFINITIONS[type]?.kind;
  return kind === 'task' || kind === 'container';
}

/**
 * Projects an arbitrary world point onto the nearest point on a host
 * activity's outer rectangle perimeter.
 */
export function snapPointToNodePerimeter(host, point) {
  const left = host.x;
  const right = host.x + host.width;
  const top = host.y;
  const bottom = host.y + host.height;

  const clampedX = clamp(point.x, left, right);
  const clampedY = clamp(point.y, top, bottom);

  const outsideX = point.x < left || point.x > right;
  const outsideY = point.y < top || point.y > bottom;

  if (outsideX || outsideY) {
    let side = 'bottom';
    if (point.x < left) side = 'left';
    else if (point.x > right) side = 'right';
    else if (point.y < top) side = 'top';
    else if (point.y > bottom) side = 'bottom';
    const distance = Math.hypot(point.x - clampedX, point.y - clampedY);
    return { x: clampedX, y: clampedY, side, distance };
  }

  const candidates = [
    { side: 'bottom', x: clampedX, y: bottom, distance: bottom - clampedY },
    { side: 'top', x: clampedX, y: top, distance: clampedY - top },
    { side: 'right', x: right, y: clampedY, distance: right - clampedX },
    { side: 'left', x: left, y: clampedY, distance: clampedX - left },
  ];
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0];
}

/**
 * Finds the best eligible host activity near a world point for boundary event
 * attachment. Prefers hosts directly containing the point (smallest area first),
 * then nearest perimeter within `margin`.
 */
export function findBoundaryHostAt(model, point, { scopeId = null, margin = BOUNDARY_SNAP_MARGIN, excludeId = null } = {}) {
  if (!model?.nodes?.length || !point) return null;
  const targetScope = scopeId ?? model.id;
  const matches = [];
  for (const candidate of model.nodes) {
    if (!candidate || candidate.id === excludeId) continue;
    if (!isBoundaryHostActivity(candidate)) continue;
    if (targetScope !== null && elementScopeId(model, candidate) !== targetScope) continue;
    const withinMargin = point.x >= candidate.x - margin
      && point.x <= candidate.x + candidate.width + margin
      && point.y >= candidate.y - margin
      && point.y <= candidate.y + candidate.height + margin;
    if (!withinMargin) continue;
    const inside = point.x >= candidate.x
      && point.x <= candidate.x + candidate.width
      && point.y >= candidate.y
      && point.y <= candidate.y + candidate.height;
    const perimeter = snapPointToNodePerimeter(candidate, point);
    const area = candidate.width * candidate.height;
    matches.push({ node: candidate, inside, distance: perimeter.distance, area });
  }
  if (!matches.length) return null;
  matches.sort((a, b) => {
    if (a.inside !== b.inside) return a.inside ? -1 : 1;
    if (a.inside) return a.area - b.area || a.distance - b.distance;
    return a.distance - b.distance || a.area - b.area;
  });
  return matches[0].node;
}

/**
 * Computes top-left coordinates so that a boundary event node's center lies
 * cleanly on the nearest point of the host activity's perimeter.
 */
export function snapBoundaryNodeToHost(boundaryNode, host, centerPoint = null) {
  const width = boundaryNode?.width ?? 46;
  const height = boundaryNode?.height ?? 46;
  const targetCenter = centerPoint || {
    x: (boundaryNode?.x ?? 0) + width / 2,
    y: (boundaryNode?.y ?? 0) + height / 2,
  };
  const perimeter = snapPointToNodePerimeter(host, targetCenter);
  return {
    x: Math.round(perimeter.x - width / 2),
    y: Math.round(perimeter.y - height / 2),
    side: perimeter.side,
    perimeter,
  };
}
