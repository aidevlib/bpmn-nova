import { edgeWaypoints } from './layout.js';

const EPSILON = 0.01;
const DEFAULTS = Object.freeze({
  nodeClearance: 16,
  laneGap: 28,
  laneSpacing: 20,
  nearParallelDistance: 12,
  anchorOverlapTolerance: 32,
  maxLanesPerSide: 8,
});

function center(node) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function expandRect(rect, amount) {
  return {
    x: rect.x - amount,
    y: rect.y - amount,
    width: rect.width + amount * 2,
    height: rect.height + amount * 2,
  };
}

function segments(points = []) {
  return points.slice(0, -1).map((start, index) => ({ start, end: points[index + 1] }));
}

function orientation(segment) {
  if (Math.abs(segment.start.x - segment.end.x) < EPSILON) return 'vertical';
  if (Math.abs(segment.start.y - segment.end.y) < EPSILON) return 'horizontal';
  return 'diagonal';
}

function interval(segment) {
  return orientation(segment) === 'vertical'
    ? [Math.min(segment.start.y, segment.end.y), Math.max(segment.start.y, segment.end.y)]
    : [Math.min(segment.start.x, segment.end.x), Math.max(segment.start.x, segment.end.x)];
}

function intervalOverlap(a, b) {
  return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
}

function segmentHitsRect(segment, rect) {
  const kind = orientation(segment);
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  if (kind === 'vertical') {
    return segment.start.x > rect.x && segment.start.x < right
      && intervalOverlap(interval(segment), [rect.y, bottom]) > EPSILON;
  }
  if (kind === 'horizontal') {
    return segment.start.y > rect.y && segment.start.y < bottom
      && intervalOverlap(interval(segment), [rect.x, right]) > EPSILON;
  }
  return false;
}

function compactPoints(points) {
  return points.filter((point, index) => {
    if (!index) return true;
    const previous = points[index - 1];
    return Math.abs(point.x - previous.x) >= EPSILON || Math.abs(point.y - previous.y) >= EPSILON;
  });
}

function labelRect(point, size = {}) {
  const width = Math.max(0, Number(size.width) || 0);
  const height = Math.max(0, Number(size.height) || 0);
  return { x: point.x - width / 2, y: point.y - height / 2, width, height };
}

function rectsIntersect(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function selectLabelPoint(points, obstacles, occupiedRoutes, size) {
  const routeSegments = segments(points)
    .map((segment, index) => ({
      ...segment,
      index,
      kind: orientation(segment),
      length: Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y),
      point: {
        x: (segment.start.x + segment.end.x) / 2,
        y: (segment.start.y + segment.end.y) / 2,
      },
    }))
    .filter((segment) => segment.length > EPSILON);
  const occupiedSegments = occupiedRoutes.flatMap((route) => segments(route.points || route));
  const scored = routeSegments.map((segment) => {
    const rect = labelRect(segment.point, size);
    const obstacleConflicts = obstacles.filter((obstacle) => rectsIntersect(rect, obstacle)).length;
    const lineConflicts = occupiedSegments.filter((occupied) => segmentHitsRect(occupied, rect)).length;
    return {
      ...segment,
      conflicts: obstacleConflicts + lineConflicts,
      fitPenalty: segment.length < ((segment.kind === 'horizontal' ? Number(size?.width) : Number(size?.height)) || 0) + 12 ? 1 : 0,
      // Horizontal labels are easier to associate with a horizontal route segment.
      orientationPenalty: segment.kind === 'horizontal' ? 0 : 1,
    };
  });
  scored.sort((a, b) => a.conflicts - b.conflicts
    || a.fitPenalty - b.fitPenalty
    || a.orientationPenalty - b.orientationPenalty
    || b.length - a.length
    || a.index - b.index);
  return scored[0] || { point: points[0], conflicts: 0 };
}

function crossing(a, b) {
  const ak = orientation(a);
  const bk = orientation(b);
  if (ak === bk || ak === 'diagonal' || bk === 'diagonal') return false;
  const vertical = ak === 'vertical' ? a : b;
  const horizontal = ak === 'horizontal' ? a : b;
  const vx = vertical.start.x;
  const hy = horizontal.start.y;
  const [vy1, vy2] = interval(vertical);
  const [hx1, hx2] = interval(horizontal);
  return vx > hx1 + EPSILON && vx < hx2 - EPSILON && hy > vy1 + EPSILON && hy < vy2 - EPSILON;
}

function routeMetrics(points, occupiedRoutes, obstacles, config) {
  const routeSegments = segments(points);
  const occupiedSegments = occupiedRoutes.flatMap((route) => segments(route.points || route));
  let overlapLength = 0;
  let nearParallelLength = 0;
  let crossings = 0;
  for (const candidate of routeSegments) {
    const candidateKind = orientation(candidate);
    for (const occupied of occupiedSegments) {
      const occupiedKind = orientation(occupied);
      if (candidateKind === occupiedKind && ['horizontal', 'vertical'].includes(candidateKind)) {
        const axisDistance = candidateKind === 'vertical'
          ? Math.abs(candidate.start.x - occupied.start.x)
          : Math.abs(candidate.start.y - occupied.start.y);
        const shared = intervalOverlap(interval(candidate), interval(occupied));
        if (axisDistance < EPSILON) overlapLength += Math.max(0, shared - config.anchorOverlapTolerance);
        else if (axisDistance < config.nearParallelDistance) nearParallelLength += shared;
      } else if (crossing(candidate, occupied)) crossings += 1;
    }
  }
  const nodeHits = obstacles.reduce((count, rect) => count + (routeSegments.some((segment) => segmentHitsRect(segment, rect)) ? 1 : 0), 0);
  const length = routeSegments.reduce((sum, segment) => sum + Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y), 0);
  return { nodeHits, overlapLength, nearParallelLength, crossings, bends: Math.max(0, points.length - 2), length };
}

function compareCandidates(a, b) {
  const fields = ['nodeHits', 'portConflicts', 'overlapLength', 'labelConflicts', 'nearParallelLength', 'crossings', 'strategyPenalty', 'bends', 'length', 'order'];
  for (const field of fields) {
    const delta = (a[field] || 0) - (b[field] || 0);
    if (Math.abs(delta) > EPSILON) return delta;
  }
  return 0;
}

function sideAnchor(node, side) {
  if (side === 'left') return { x: node.x, y: node.y + node.height / 2 };
  if (side === 'right') return { x: node.x + node.width, y: node.y + node.height / 2 };
  if (side === 'top') return { x: node.x + node.width / 2, y: node.y };
  return { x: node.x + node.width / 2, y: node.y + node.height };
}

function pointAnchorSide(node, point, tolerance = 2) {
  if (!node || !point) return null;
  const withinX = point.x >= node.x - tolerance && point.x <= node.x + node.width + tolerance;
  const withinY = point.y >= node.y - tolerance && point.y <= node.y + node.height + tolerance;
  const candidates = [
    { side: 'left', distance: Math.abs(point.x - node.x), valid: withinY },
    { side: 'right', distance: Math.abs(point.x - (node.x + node.width)), valid: withinY },
    { side: 'top', distance: Math.abs(point.y - node.y), valid: withinX },
    { side: 'bottom', distance: Math.abs(point.y - (node.y + node.height)), valid: withinX },
  ].filter((candidate) => candidate.valid && candidate.distance <= tolerance);
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0]?.side || null;
}

function sequenceFlowPortUsage(model, edges) {
  const usage = new Map();
  const add = (nodeId, side) => {
    if (!side) return;
    const key = `${nodeId}:${side}`;
    usage.set(key, (usage.get(key) || 0) + 1);
  };
  for (const edge of edges) {
    if ((edge.type || 'sequenceFlow') !== 'sequenceFlow') continue;
    const points = edgeWaypoints(model, edge);
    if (points.length < 2) continue;
    const source = model.nodes.find((node) => node.id === edge.source);
    const target = model.nodes.find((node) => node.id === edge.target);
    add(edge.source, pointAnchorSide(source, points[0]));
    add(edge.target, pointAnchorSide(target, points.at(-1)));
  }
  return usage;
}

function candidatePortConflicts(candidate, source, target, portUsage) {
  return (portUsage.get(`${source.id}:${candidate.sourceSide}`) || 0)
    + (portUsage.get(`${target.id}:${candidate.targetSide}`) || 0);
}

function outerSameSideCandidate(source, target, bounds, direction, side, laneIndex, config, leadDistance = config.laneGap) {
  const start = sideAnchor(source, side);
  const end = sideAnchor(target, side);
  const laneOffset = config.laneGap + laneIndex * config.laneSpacing;
  if (direction === 'vertical') {
    const sign = side === 'left' ? -1 : 1;
    const lane = side === 'left' ? bounds.left - laneOffset : bounds.right + laneOffset;
    const sourceLead = { x: start.x + sign * leadDistance, y: start.y };
    const targetLead = { x: end.x + sign * leadDistance, y: end.y };
    return {
      points: compactPoints([start, sourceLead, { x: lane, y: sourceLead.y }, { x: lane, y: targetLead.y }, targetLead, end]),
      laneSide: side,
      laneIndex,
      sourceSide: side,
      targetSide: side,
      anchorStrategy: 'outer-same-side',
      strategyPenalty: 0,
    };
  }
  const sign = side === 'top' ? -1 : 1;
  const lane = side === 'top' ? bounds.top - laneOffset : bounds.bottom + laneOffset;
  const sourceLead = { x: start.x, y: start.y + sign * leadDistance };
  const targetLead = { x: end.x, y: end.y + sign * leadDistance };
  return {
    points: compactPoints([start, sourceLead, { x: sourceLead.x, y: lane }, { x: targetLead.x, y: lane }, targetLead, end]),
    laneSide: side,
    laneIndex,
    sourceSide: side,
    targetSide: side,
    anchorStrategy: 'outer-same-side',
    strategyPenalty: 0,
  };
}

function inferDirection(model, source, target) {
  if (['horizontal', 'vertical'].includes(model?.settings?.direction)) return model.settings.direction;
  const s = center(source);
  const t = center(target);
  return Math.abs(s.y - t.y) >= Math.abs(s.x - t.x) ? 'vertical' : 'horizontal';
}

function verticalCandidate(source, target, bounds, side, laneIndex, config, leadDistance = config.laneGap) {
  const s = center(source);
  const t = center(target);
  const backwards = s.y >= t.y;
  const start = backwards ? { x: s.x, y: source.y } : { x: s.x, y: source.y + source.height };
  const end = backwards ? { x: t.x, y: target.y + target.height } : { x: t.x, y: target.y };
  const sourceLead = { x: start.x, y: start.y + (backwards ? -leadDistance : leadDistance) };
  const targetLead = { x: end.x, y: end.y + (backwards ? leadDistance : -leadDistance) };
  const laneOffset = config.laneGap + laneIndex * config.laneSpacing;
  const lane = side === 'left'
    ? bounds.left - laneOffset
    : bounds.right + laneOffset;
  const points = compactPoints([start, sourceLead, { x: lane, y: sourceLead.y }, { x: lane, y: targetLead.y }, targetLead, end]);
  return {
    points,
    laneSide: side,
    laneIndex,
    sourceSide: backwards ? 'top' : 'bottom',
    targetSide: backwards ? 'bottom' : 'top',
    anchorStrategy: 'flow-axis-fallback',
    strategyPenalty: 1,
  };
}

function horizontalCandidate(source, target, bounds, side, laneIndex, config, leadDistance = config.laneGap) {
  const s = center(source);
  const t = center(target);
  const backwards = s.x >= t.x;
  const start = backwards ? { x: source.x, y: s.y } : { x: source.x + source.width, y: s.y };
  const end = backwards ? { x: target.x + target.width, y: t.y } : { x: target.x, y: t.y };
  const sourceLead = { x: start.x + (backwards ? -leadDistance : leadDistance), y: start.y };
  const targetLead = { x: end.x + (backwards ? leadDistance : -leadDistance), y: end.y };
  const laneOffset = config.laneGap + laneIndex * config.laneSpacing;
  const lane = side === 'top'
    ? bounds.top - laneOffset
    : bounds.bottom + laneOffset;
  const points = compactPoints([start, sourceLead, { x: sourceLead.x, y: lane }, { x: targetLead.x, y: lane }, targetLead, end]);
  return {
    points,
    laneSide: side,
    laneIndex,
    sourceSide: backwards ? 'left' : 'right',
    targetSide: backwards ? 'right' : 'left',
    anchorStrategy: 'flow-axis-fallback',
    strategyPenalty: 1,
  };
}

/**
 * Routes a runtime-only rejection/return transition without mutating the BPMN model.
 */
export function routeRuntimeTransition(model, transition, options = {}) {
  const source = model?.nodes?.find((node) => node.id === transition?.sourceElementId);
  const target = model?.nodes?.find((node) => node.id === transition?.targetElementId);
  if (!source || !target) return null;
  const sourceScopeId = source.scopeId || model.id;
  if ((target.scopeId || model.id) !== sourceScopeId) return null;
  const config = { ...DEFAULTS, ...options };
  const direction = inferDirection(model, source, target);
  const scopedNodes = (model.nodes || []).filter((node) => (node.scopeId || model.id) === sourceScopeId);
  const scopedEdges = (model.edges || []).filter((edge) => (edge.scopeId || model.id) === sourceScopeId);
  const portUsage = sequenceFlowPortUsage(model, scopedEdges);
  const occupiedRoutes = [
    ...scopedEdges.map((edge) => edgeWaypoints(model, edge)),
    ...(options.occupiedRoutes || []),
  ];
  const obstacles = [
    ...scopedNodes
      .filter((node) => node.id !== source.id && node.id !== target.id)
      .map((node) => expandRect(node, config.nodeClearance)),
    ...(options.obstacles || []),
  ];
  const bounds = scopedNodes.reduce((result, node) => ({
    left: Math.min(result.left, node.x),
    top: Math.min(result.top, node.y),
    right: Math.max(result.right, node.x + node.width),
    bottom: Math.max(result.bottom, node.y + node.height),
  }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const labelObstacles = [
    ...obstacles,
    expandRect(source, config.nodeClearance),
    expandRect(target, config.nodeClearance),
  ];
  const sides = direction === 'vertical' ? ['left', 'right'] : ['top', 'bottom'];
  const candidates = [];
  let order = 0;
  const leadDistances = [config.laneGap, config.laneGap / 2, 0];
  for (const side of sides) {
    for (let laneIndex = 0; laneIndex < config.maxLanesPerSide; laneIndex += 1) {
      for (const leadDistance of leadDistances) {
        const strategyCandidates = [
          outerSameSideCandidate(source, target, bounds, direction, side, laneIndex, config, leadDistance),
          direction === 'vertical'
            ? verticalCandidate(source, target, bounds, side, laneIndex, config, leadDistance)
            : horizontalCandidate(source, target, bounds, side, laneIndex, config, leadDistance),
        ];
        for (const candidate of strategyCandidates) {
          candidate.portConflicts = candidatePortConflicts(candidate, source, target, portUsage);
          const label = selectLabelPoint(candidate.points, labelObstacles, occupiedRoutes, options.labelSize);
          const labelConflicts = label.conflicts;
          candidates.push({
            ...candidate,
            labelPoint: label.point,
            ...routeMetrics(candidate.points, occupiedRoutes, obstacles, config),
            labelConflicts,
            order,
          });
          order += 1;
        }
      }
    }
  }
  const selected = candidates.filter((candidate) => candidate.nodeHits === 0).sort(compareCandidates)[0];
  return selected ? { ...selected, direction } : null;
}
