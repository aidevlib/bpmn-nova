import { DEFAULT_I18N } from '../../i18n/src/index.js';
import { getNode, NODE_DEFINITIONS } from './model.js';
import {
  applyContainmentOperation,
  CONTAINMENT_LIMITS,
  getSwimlaneContentBounds,
  getSwimlaneContentInsets,
  resolveContainment,
} from './containment.js';

function center(node) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function anchor(node, side, offset = 0) {
  if (side === 'left') return { x: node.x, y: node.y + node.height / 2 + clamp(offset, -node.height / 2 + 13, node.height / 2 - 13) };
  if (side === 'right') return { x: node.x + node.width, y: node.y + node.height / 2 + clamp(offset, -node.height / 2 + 13, node.height / 2 - 13) };
  if (side === 'top') return { x: node.x + node.width / 2 + clamp(offset, -node.width / 2 + 13, node.width / 2 - 13), y: node.y };
  return { x: node.x + node.width / 2 + clamp(offset, -node.width / 2 + 13, node.width / 2 - 13), y: node.y + node.height };
}

export function smartAnchors(source, target) {
  const s = center(source);
  const t = center(target);
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  if (Math.abs(dx) >= Math.abs(dy) * 0.72) {
    return dx >= 0
      ? { sourceSide: 'right', targetSide: 'left' }
      : { sourceSide: 'left', targetSide: 'right' };
  }
  return dy >= 0
    ? { sourceSide: 'bottom', targetSide: 'top' }
    : { sourceSide: 'top', targetSide: 'bottom' };
}

function flowNode(node) {
  const kind = NODE_DEFINITIONS[node?.type]?.kind;
  return ['event', 'boundary', 'task', 'container', 'gateway'].includes(kind);
}

function bestAlignment(rawValue, candidates, threshold) {
  let best = null;
  for (const candidate of candidates) {
    const delta = Math.abs(candidate.value - rawValue);
    if (delta > threshold) continue;
    const score = delta + (candidate.priority || 0) * (threshold + 1);
    if (!best || score < best.score) best = { ...candidate, delta, score };
  }
  return best;
}

/**
 * Pixel-smooth drag snapping with magnetic alignment guides.
 * The visible dotted grid is deliberately independent from drag snapping so
 * different BPMN node sizes can still share exact center lines.
 */
export function snapNodePosition(model, node, x, y, options = {}) {
  if (model.settings?.alignmentGuides === false) return { x, y, guides: [] };
  const threshold = options.threshold ?? model.settings?.alignmentThreshold ?? 7;
  const others = model.nodes.filter((candidate) => candidate.id !== node.id && flowNode(candidate));
  if (!others.length || options.disabled) return { x, y, guides: [] };

  const centerX = x + node.width / 2;
  const centerY = y + node.height / 2;
  const xCandidates = [];
  const yCandidates = [];

  for (const other of others) {
    const otherCenterX = other.x + other.width / 2;
    const otherCenterY = other.y + other.height / 2;

    // Center alignment is the primary workflow-layout signal.
    xCandidates.push({ value: otherCenterX - node.width / 2, guide: otherCenterX, priority: 0, kind: 'center' });
    yCandidates.push({ value: otherCenterY - node.height / 2, guide: otherCenterY, priority: 0, kind: 'center' });

    // Edge alignment remains useful for swimlanes, stacked tasks and manual layout.
    xCandidates.push({ value: other.x, guide: other.x, priority: 1, kind: 'edge' });
    xCandidates.push({ value: other.x + other.width - node.width, guide: other.x + other.width, priority: 1, kind: 'edge' });
    yCandidates.push({ value: other.y, guide: other.y, priority: 1, kind: 'edge' });
    yCandidates.push({ value: other.y + other.height - node.height, guide: other.y + other.height, priority: 1, kind: 'edge' });
  }

  const xSnap = bestAlignment(x, xCandidates, threshold);
  const ySnap = bestAlignment(y, yCandidates, threshold);
  const nextX = xSnap ? xSnap.value : x;
  const nextY = ySnap ? ySnap.value : y;
  const guides = [];
  if (xSnap) guides.push({ orientation: 'vertical', position: xSnap.guide, kind: xSnap.kind });
  if (ySnap) guides.push({ orientation: 'horizontal', position: ySnap.guide, kind: ySnap.kind });

  return { x: nextX, y: nextY, guides };
}

function sequenceFlowsFor(model, edge) {
  const type = edge.type || 'sequenceFlow';
  return model.edges.filter((candidate) => (candidate.type || 'sequenceFlow') === type);
}

function connectionOffset(model, edge, end, side) {
  const nodeId = end === 'source' ? edge.source : edge.target;
  const node = getNode(model, nodeId);
  const nodeKind = NODE_DEFINITIONS[node?.type]?.kind;
  const peers = sequenceFlowsFor(model, edge)
    .filter((candidate) => (end === 'source' ? candidate.source === nodeId : candidate.target === nodeId));
  // Gateways share their branch anchor in both directions. Any node with
  // multiple incoming flows also shares one centered ingress anchor so the
  // branches converge before a single visual trunk/arrow enters the node.
  if (model.settings?.mergeGatewayConnections !== false && (nodeKind === 'gateway' || (end === 'target' && peers.length > 1))) return 0;
  if (peers.length <= 1) return 0;
  const horizontalSide = side === 'left' || side === 'right';
  const scored = peers.map((candidate) => {
    const otherId = end === 'source' ? candidate.target : candidate.source;
    const other = getNode(model, otherId);
    const c = other ? center(other) : { x: 0, y: 0 };
    return { id: candidate.id, score: horizontalSide ? c.y : c.x };
  }).sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
  const index = Math.max(0, scored.findIndex((item) => item.id === edge.id));
  const step = peers.length > 4 ? 10 : 14;
  return (index - (peers.length - 1) / 2) * step;
}

function sameAxisPeers(model, edge, end, expectedSourceSide, expectedTargetSide) {
  const nodeId = end === 'source' ? edge.source : edge.target;
  return sequenceFlowsFor(model, edge).filter((candidate) => {
    if ((end === 'source' ? candidate.source : candidate.target) !== nodeId) return false;
    const peerSource = getNode(model, candidate.source);
    const peerTarget = getNode(model, candidate.target);
    if (!peerSource || !peerTarget) return false;
    const sides = routedAnchors(model, peerSource, peerTarget);
    return sides.sourceSide === expectedSourceSide && sides.targetSide === expectedTargetSide;
  });
}

function boxesIntersectSegment(a, b, node, padding = 22) {
  const left = node.x - padding;
  const right = node.x + node.width + padding;
  const top = node.y - padding;
  const bottom = node.y + node.height + padding;
  if (Math.abs(a.x - b.x) < 0.01) {
    if (a.x < left || a.x > right) return false;
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    return maxY >= top && minY <= bottom;
  }
  if (Math.abs(a.y - b.y) < 0.01) {
    if (a.y < top || a.y > bottom) return false;
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    return maxX >= left && minX <= right;
  }
  return false;
}

function isAttachedBoundary(node, hostId) {
  return NODE_DEFINITIONS[node?.type]?.kind === 'boundary' && node.properties?.attachedToRef === hostId;
}

function routeBlockers(model, edge) {
  return model.nodes.filter((node) => (
    node.id !== edge.source
    && node.id !== edge.target
    && flowNode(node)
    && !isAttachedBoundary(node, edge.source)
    && !isAttachedBoundary(node, edge.target)
  ));
}

function routeHitsNode(model, points, edge) {
  const blockers = routeBlockers(model, edge);
  for (let i = 0; i < points.length - 1; i += 1) {
    for (const blocker of blockers) {
      if (boxesIntersectSegment(points[i], points[i + 1], blocker)) return blocker;
    }
  }
  return null;
}

function detourTracksForSpan(blockers, minPrimary, maxPrimary, baseMin, baseMax, vertical = false, margin = 34) {
  const spanMin = minPrimary - 22;
  const spanMax = maxPrimary + 22;
  const inSpan = blockers.filter((node) => {
    const start = vertical ? node.y : node.x;
    const end = start + (vertical ? node.height : node.width);
    return end >= spanMin && start <= spanMax;
  });
  const intervals = inSpan
    .map((node) => {
      const start = vertical ? node.x : node.y;
      const size = vertical ? node.width : node.height;
      return { start, end: start + size };
    })
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const iv of intervals) {
    const prev = merged.at(-1);
    if (prev && iv.start <= prev.end + 4) prev.end = Math.max(prev.end, iv.end);
    else merged.push({ ...iv });
  }

  const outerLow = Math.min(baseMin, ...(merged.length ? [merged[0].start] : [])) - margin;
  const outerHigh = Math.max(baseMax, ...(merged.length ? [merged.at(-1).end] : [])) + margin;
  const tracks = [outerLow, outerHigh];
  for (let i = 0; i < merged.length - 1; i += 1) {
    if (merged[i + 1].start - merged[i].end >= 48) {
      tracks.push((merged[i].end + merged[i + 1].start) / 2);
    }
  }
  return { tracks, outerLow, outerHigh };
}

function findClearHorizontalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, canAdjustBend) {
  if (facingGap >= 0 && canAdjustBend && Math.abs(s.y - t.y) >= 0.5) {
    for (const mx of [sourceLead.x, targetLead.x, (sourceLead.x + targetLead.x) / 2]) {
      const minX = Math.min(s.x, t.x);
      const maxX = Math.max(s.x, t.x);
      if (mx < minX - 0.01 || mx > maxX + 0.01) continue;
      const candidate = [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
      if (!routeHitsNode(model, candidate, edge)) return candidate;
    }
  }

  const blockers = routeBlockers(model, edge);
  const minX = Math.min(sourceLead.x, targetLead.x);
  const maxX = Math.max(sourceLead.x, targetLead.x);
  const { tracks, outerLow, outerHigh } = detourTracksForSpan(
    blockers,
    minX,
    maxX,
    Math.min(source.y, target.y),
    Math.max(source.y + source.height, target.y + target.height),
    false,
    facingGap >= 0 ? 34 : 32,
  );
  const maxSecondary = Math.max(s.y, t.y);
  let best = null;
  let bestScore = Infinity;
  for (const detourY of tracks) {
    const candidate = [s, sourceLead, { x: sourceLead.x, y: detourY }, { x: targetLead.x, y: detourY }, targetLead, t];
    if (routeHitsNode(model, candidate, edge)) continue;
    const score = Math.abs(detourY - s.y) + Math.abs(detourY - t.y) + (detourY > maxSecondary ? 8 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (best) return best;
  const fallbackY = Math.abs(outerLow - s.y) + Math.abs(outerLow - t.y) <= Math.abs(outerHigh - s.y) + Math.abs(outerHigh - t.y) + 8
    ? outerLow
    : outerHigh;
  return [s, sourceLead, { x: sourceLead.x, y: fallbackY }, { x: targetLead.x, y: fallbackY }, targetLead, t];
}

function findClearVerticalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, canAdjustBend) {
  if (facingGap >= 0 && canAdjustBend && Math.abs(s.x - t.x) >= 0.5) {
    for (const my of [sourceLead.y, targetLead.y, (sourceLead.y + targetLead.y) / 2]) {
      const minY = Math.min(s.y, t.y);
      const maxY = Math.max(s.y, t.y);
      if (my < minY - 0.01 || my > maxY + 0.01) continue;
      const candidate = [s, { x: s.x, y: my }, { x: t.x, y: my }, t];
      if (!routeHitsNode(model, candidate, edge)) return candidate;
    }
  }

  const blockers = routeBlockers(model, edge);
  const minY = Math.min(sourceLead.y, targetLead.y);
  const maxY = Math.max(sourceLead.y, targetLead.y);
  const { tracks, outerLow, outerHigh } = detourTracksForSpan(
    blockers,
    minY,
    maxY,
    Math.min(source.x, target.x),
    Math.max(source.x + source.width, target.x + target.width),
    true,
    facingGap >= 0 ? 34 : 32,
  );
  let best = null;
  let bestScore = Infinity;
  for (const detourX of tracks) {
    const candidate = [s, sourceLead, { x: detourX, y: sourceLead.y }, { x: detourX, y: targetLead.y }, targetLead, t];
    if (routeHitsNode(model, candidate, edge)) continue;
    const score = Math.abs(detourX - s.x) + Math.abs(detourX - t.x);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  if (best) return best;
  const fallbackX = Math.abs(outerLow - s.x) + Math.abs(outerLow - t.x) < Math.abs(outerHigh - s.x) + Math.abs(outerHigh - t.x)
    ? outerLow
    : outerHigh;
  return [s, sourceLead, { x: fallbackX, y: sourceLead.y }, { x: fallbackX, y: targetLead.y }, targetLead, t];
}


function routedAnchors(model, source, target) {
  const direction = model.settings?.direction || 'horizontal';
  const tolerance = 8;
  if (direction === 'horizontal') {
    // As long as the target is on the next horizontal side, keep right -> left
    // anchors even when the user drags it far up/down. This avoids an abrupt
    // connector-style flip from horizontal to vertical during manual layout.
    if (target.x >= source.x + source.width - tolerance) return { sourceSide: 'right', targetSide: 'left' };
    if (source.x >= target.x + target.width - tolerance) return { sourceSide: 'left', targetSide: 'right' };
    const s = center(source);
    const t = center(target);
    return t.y >= s.y
      ? { sourceSide: 'bottom', targetSide: 'top' }
      : { sourceSide: 'top', targetSide: 'bottom' };
  }
  if (direction === 'vertical') {
    if (target.y >= source.y + source.height - tolerance) return { sourceSide: 'bottom', targetSide: 'top' };
    if (source.y >= target.y + target.height - tolerance) return { sourceSide: 'top', targetSide: 'bottom' };
    const s = center(source);
    const t = center(target);
    return t.x >= s.x
      ? { sourceSide: 'right', targetSide: 'left' }
      : { sourceSide: 'left', targetSide: 'right' };
  }
  return smartAnchors(source, target);
}

function adaptiveLead(distance, preferred = 30) {
  // Fixed 38px leads caused a classic router failure: when users moved two nodes
  // closer than 76px, sourceLead and targetLead crossed and the connector formed a
  // large U-shaped loop. Keep leads proportional to the actual free gap instead.
  if (distance <= 0) return preferred;
  const safeHalf = Math.max(2, distance / 2 - 2);
  return Math.min(preferred, safeHalf, Math.max(6, distance * 0.28));
}

function horizontalFacingGap(sourceSide, targetSide, s, t) {
  if (sourceSide === 'right' && targetSide === 'left') return t.x - s.x;
  if (sourceSide === 'left' && targetSide === 'right') return s.x - t.x;
  return -1;
}

function verticalFacingGap(sourceSide, targetSide, s, t) {
  if (sourceSide === 'bottom' && targetSide === 'top') return t.y - s.y;
  if (sourceSide === 'top' && targetSide === 'bottom') return s.y - t.y;
  return -1;
}

function horizontalClusterRoute(model, edge, source, target, s, t, sourceSide, targetSide, facingGap) {
  const sourceDirection = sourceSide === 'right' ? 1 : -1;
  const targetDirection = targetSide === 'left' ? -1 : 1;
  const lead = adaptiveLead(facingGap);
  const sourceLead = { x: s.x + sourceDirection * lead, y: s.y };
  const targetLead = { x: t.x + targetDirection * lead, y: t.y };

  if (Math.abs(s.y - t.y) < 0.5) {
    const direct = [s, t];
    if (!routeHitsNode(model, direct, edge)) return direct;
    return findClearHorizontalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, false);
  }

  const mergeEnabled = model.settings?.mergeGatewayConnections !== false;
  const sourceKind = NODE_DEFINITIONS[source?.type]?.kind;
  const sourceOutPeers = sameAxisPeers(model, edge, 'source', sourceSide, targetSide);
  const targetInPeers = sameAxisPeers(model, edge, 'target', sourceSide, targetSide);
  const targetConverges = mergeEnabled && targetInPeers.length > 1;
  const sourceDiverges = (mergeEnabled && sourceKind === 'gateway' && sourceOutPeers.length > 1)
    || (sourceOutPeers.length > 1 && !targetConverges);

  let mx;
  if (targetConverges) {
    const peerGaps = targetInPeers.map((peer) => {
      const ps = getNode(model, peer.source);
      const pt = getNode(model, peer.target);
      if (!ps || !pt) return facingGap;
      const psAnchor = anchor(ps, sourceSide, connectionOffset(model, peer, 'source', sourceSide));
      const ptAnchor = anchor(pt, targetSide, connectionOffset(model, peer, 'target', targetSide));
      const gap = horizontalFacingGap(sourceSide, targetSide, psAnchor, ptAnchor);
      return gap >= 0 ? gap : facingGap;
    });
    const mergeLead = adaptiveLead(Math.min(facingGap, ...peerGaps));
    const rawMx = t.x + targetDirection * mergeLead;
    mx = sourceDirection > 0 ? clamp(rawMx, s.x, t.x) : clamp(rawMx, t.x, s.x);
  } else if (sourceDiverges) {
    const peerGaps = sourceOutPeers.map((peer) => {
      const ps = getNode(model, peer.source);
      const pt = getNode(model, peer.target);
      if (!ps || !pt) return facingGap;
      const psAnchor = anchor(ps, sourceSide, connectionOffset(model, peer, 'source', sourceSide));
      const ptAnchor = anchor(pt, targetSide, connectionOffset(model, peer, 'target', targetSide));
      const gap = horizontalFacingGap(sourceSide, targetSide, psAnchor, ptAnchor);
      return gap >= 0 ? gap : facingGap;
    });
    const splitLead = adaptiveLead(Math.min(facingGap, ...peerGaps));
    const rawMx = s.x + sourceDirection * splitLead;
    mx = sourceDirection > 0 ? clamp(rawMx, s.x, t.x) : clamp(rawMx, t.x, s.x);
  } else {
    mx = (sourceLead.x + targetLead.x) / 2;
  }

  const points = [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
  if (!routeHitsNode(model, points, edge)) return points;
  return findClearHorizontalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, !targetConverges);
}

function verticalClusterRoute(model, edge, source, target, s, t, sourceSide, targetSide, facingGap) {
  const sourceDirection = sourceSide === 'bottom' ? 1 : -1;
  const targetDirection = targetSide === 'top' ? -1 : 1;
  const lead = adaptiveLead(facingGap);
  const sourceLead = { x: s.x, y: s.y + sourceDirection * lead };
  const targetLead = { x: t.x, y: t.y + targetDirection * lead };

  if (Math.abs(s.x - t.x) < 0.5) {
    const direct = [s, t];
    if (!routeHitsNode(model, direct, edge)) return direct;
    return findClearVerticalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, false);
  }

  const mergeEnabled = model.settings?.mergeGatewayConnections !== false;
  const sourceKind = NODE_DEFINITIONS[source?.type]?.kind;
  const sourceOutPeers = sameAxisPeers(model, edge, 'source', sourceSide, targetSide);
  const targetInPeers = sameAxisPeers(model, edge, 'target', sourceSide, targetSide);
  const targetConverges = mergeEnabled && targetInPeers.length > 1;
  const sourceDiverges = (mergeEnabled && sourceKind === 'gateway' && sourceOutPeers.length > 1)
    || (sourceOutPeers.length > 1 && !targetConverges);

  let my;
  if (targetConverges) {
    const peerGaps = targetInPeers.map((peer) => {
      const ps = getNode(model, peer.source);
      const pt = getNode(model, peer.target);
      if (!ps || !pt) return facingGap;
      const psAnchor = anchor(ps, sourceSide, connectionOffset(model, peer, 'source', sourceSide));
      const ptAnchor = anchor(pt, targetSide, connectionOffset(model, peer, 'target', targetSide));
      const gap = verticalFacingGap(sourceSide, targetSide, psAnchor, ptAnchor);
      return gap >= 0 ? gap : facingGap;
    });
    const mergeLead = adaptiveLead(Math.min(facingGap, ...peerGaps));
    const rawMy = t.y + targetDirection * mergeLead;
    my = sourceDirection > 0 ? clamp(rawMy, s.y, t.y) : clamp(rawMy, t.y, s.y);
  } else if (sourceDiverges) {
    const peerGaps = sourceOutPeers.map((peer) => {
      const ps = getNode(model, peer.source);
      const pt = getNode(model, peer.target);
      if (!ps || !pt) return facingGap;
      const psAnchor = anchor(ps, sourceSide, connectionOffset(model, peer, 'source', sourceSide));
      const ptAnchor = anchor(pt, targetSide, connectionOffset(model, peer, 'target', targetSide));
      const gap = verticalFacingGap(sourceSide, targetSide, psAnchor, ptAnchor);
      return gap >= 0 ? gap : facingGap;
    });
    const splitLead = adaptiveLead(Math.min(facingGap, ...peerGaps));
    const rawMy = s.y + sourceDirection * splitLead;
    my = sourceDirection > 0 ? clamp(rawMy, s.y, t.y) : clamp(rawMy, t.y, s.y);
  } else {
    my = (sourceLead.y + targetLead.y) / 2;
  }

  const points = [s, { x: s.x, y: my }, { x: t.x, y: my }, t];
  if (!routeHitsNode(model, points, edge)) return points;
  return findClearVerticalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, !targetConverges);
}

function orthogonalRoute(model, edge, source, target) {
  const { sourceSide, targetSide } = routedAnchors(model, source, target);
  const s = anchor(source, sourceSide, connectionOffset(model, edge, 'source', sourceSide));
  const t = anchor(target, targetSide, connectionOffset(model, edge, 'target', targetSide));
  const horizontal = ['left', 'right'].includes(sourceSide);

  if (horizontal && ['left', 'right'].includes(targetSide)) {
    const facingGap = horizontalFacingGap(sourceSide, targetSide, s, t);
    if (facingGap >= 0) {
      return horizontalClusterRoute(model, edge, source, target, s, t, sourceSide, targetSide, facingGap);
    }
    const sourceDirection = sourceSide === 'right' ? 1 : -1;
    const targetDirection = targetSide === 'left' ? -1 : 1;
    const lead = 24;
    const sourceLead = { x: s.x + sourceDirection * lead, y: s.y };
    const targetLead = { x: t.x + targetDirection * lead, y: t.y };
    return findClearHorizontalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, false);
  }

  if (!horizontal && ['top', 'bottom'].includes(targetSide)) {
    const facingGap = verticalFacingGap(sourceSide, targetSide, s, t);
    if (facingGap >= 0) {
      return verticalClusterRoute(model, edge, source, target, s, t, sourceSide, targetSide, facingGap);
    }
    const sourceDirection = sourceSide === 'bottom' ? 1 : -1;
    const targetDirection = targetSide === 'top' ? -1 : 1;
    const lead = 24;
    const sourceLead = { x: s.x, y: s.y + sourceDirection * lead };
    const targetLead = { x: t.x, y: t.y + targetDirection * lead };
    return findClearVerticalDetour(model, edge, source, target, s, t, sourceLead, targetLead, facingGap, false);
  }

  // Mixed-side route (usually nodes overlap on the primary axis). Keep a compact
  // two-bend connector and let collinear cleanup remove redundant points.
  if (horizontal) {
    const mx = (s.x + t.x) / 2;
    return [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
  }
  const my = (s.y + t.y) / 2;
  return [s, { x: s.x, y: my }, { x: t.x, y: my }, t];
}

function dedupeCollinear(points) {
  if (points.length <= 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = out[out.length - 1];
    const b = points[i];
    const c = points[i + 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.1) continue;
    const collinearX = Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01;
    const collinearY = Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01;
    if (!collinearX && !collinearY) out.push(b);
  }
  const last = points.at(-1);
  if (Math.hypot(out.at(-1).x - last.x, out.at(-1).y - last.y) >= 0.1) out.push(last);
  return out;
}

export function edgeWaypoints(model, edge) {
  const source = getNode(model, edge.source);
  const target = getNode(model, edge.target);
  if (!source || !target) return [];
  if (edge.waypoints?.length >= 2) return edge.waypoints;
  return dedupeCollinear(orthogonalRoute(model, edge, source, target));
}

export function roundedPath(points, radius = 14) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const r = Math.min(radius, distance(prev, cur) / 2, distance(cur, next) / 2);
    const before = {
      x: cur.x + (prev.x - cur.x) * (r / Math.max(distance(prev, cur), 1)),
      y: cur.y + (prev.y - cur.y) * (r / Math.max(distance(prev, cur), 1)),
    };
    const after = {
      x: cur.x + (next.x - cur.x) * (r / Math.max(distance(next, cur), 1)),
      y: cur.y + (next.y - cur.y) * (r / Math.max(distance(next, cur), 1)),
    };
    d += ` L ${before.x} ${before.y} Q ${cur.x} ${cur.y} ${after.x} ${after.y}`;
  }
  const last = points.at(-1);
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export function smoothPath(points, radius = 24) {
  return roundedPath(points, Math.max(20, radius));
}

function graphRanks(model, candidates = null, logicalFlows = null) {
  const layoutNodes = candidates || model.nodes.filter(flowNode);
  const byId = new Map(layoutNodes.map((node) => [node.id, node]));
  const flows = logicalFlows || model.edges.filter(
    (edge) => (edge.type || 'sequenceFlow') === 'sequenceFlow' && byId.has(edge.source) && byId.has(edge.target),
  );
  const outAll = new Map(layoutNodes.map((node) => [node.id, []]));
  const inCountAll = new Map(layoutNodes.map((node) => [node.id, 0]));
  flows.forEach((edge, index) => {
    outAll.get(edge.source).push({ target: edge.target, index });
    inCountAll.set(edge.target, inCountAll.get(edge.target) + 1);
  });

  // Detect back-edges via DFS from natural roots so approval rejection cycles
  // do not distort the left-to-right / top-to-bottom rank of the main flow.
  const priority = (node) => (NODE_DEFINITIONS[node.type]?.eventStage === 'start' ? -100000 : (node.x + node.y / 10000));
  const roots = [...layoutNodes].sort((a, b) => (inCountAll.get(a.id) - inCountAll.get(b.id)) || (priority(a) - priority(b)));
  const visited = new Set();
  const stack = new Set();
  const backEdgeIndices = new Set();
  const dfs = (id) => {
    visited.add(id);
    stack.add(id);
    for (const { target, index } of outAll.get(id) || []) {
      if (stack.has(target)) backEdgeIndices.add(index);
      else if (!visited.has(target)) dfs(target);
    }
    stack.delete(id);
  };
  for (const node of roots) {
    if (!visited.has(node.id)) dfs(node.id);
  }

  const dagFlows = flows.filter((_, index) => !backEdgeIndices.has(index));
  const indegree = new Map(layoutNodes.map((node) => [node.id, 0]));
  const incoming = new Map(layoutNodes.map((node) => [node.id, []]));
  const outgoing = new Map(layoutNodes.map((node) => [node.id, []]));
  for (const edge of dagFlows) {
    indegree.set(edge.target, indegree.get(edge.target) + 1);
    incoming.get(edge.target).push(edge.source);
    outgoing.get(edge.source).push(edge.target);
  }

  const queue = layoutNodes.filter((node) => indegree.get(node.id) === 0).sort((a, b) => priority(a) - priority(b)).map((node) => node.id);
  if (!queue.length && layoutNodes[0]) queue.push(layoutNodes[0].id);
  const rank = new Map(queue.map((id) => [id, 0]));
  const processed = new Set();

  while (queue.length) {
    const id = queue.shift();
    if (processed.has(id)) continue;
    processed.add(id);
    const base = rank.get(id) || 0;
    for (const target of outgoing.get(id) || []) {
      rank.set(target, Math.max(rank.get(target) ?? 0, base + 1));
      indegree.set(target, Math.max(0, indegree.get(target) - 1));
      if (indegree.get(target) === 0) queue.push(target);
    }
  }

  // Keep remaining disconnected/cyclic nodes compact relative to processed predecessors.
  let fallback = Math.max(0, ...rank.values());
  for (const node of layoutNodes) {
    if (rank.has(node.id)) continue;
    const predecessorRanks = (incoming.get(node.id) || []).map((id) => rank.get(id)).filter((value) => value !== undefined);
    rank.set(node.id, predecessorRanks.length ? Math.max(...predecessorRanks) + 1 : ++fallback);
  }

  return { layoutNodes, rank, incoming, dagFlows, backEdgeIndices };
}

function orderRanks(layoutNodes, rank, incoming, direction) {
  const groups = new Map();
  for (const node of layoutNodes) {
    const value = rank.get(node.id) || 0;
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(node);
  }
  const secondary = (node) => direction === 'vertical' ? node.x : node.y;
  const placedIndex = new Map();
  for (const [value, nodes] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
    nodes.sort((a, b) => {
      const aPred = (incoming.get(a.id) || []).map((id) => placedIndex.get(id)).filter((v) => v !== undefined);
      const bPred = (incoming.get(b.id) || []).map((id) => placedIndex.get(id)).filter((v) => v !== undefined);
      const aBary = aPred.length ? aPred.reduce((s, v) => s + v, 0) / aPred.length : secondary(a) / 100;
      const bBary = bPred.length ? bPred.reduce((s, v) => s + v, 0) / bPred.length : secondary(b) / 100;
      return aBary - bBary || secondary(a) - secondary(b);
    });
    nodes.forEach((node, index) => placedIndex.set(node.id, index));
    groups.set(value, nodes);
  }
  return groups;
}

function estimateEdgeLabelWidth(value) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  let width = 0;
  for (const ch of Array.from(text)) {
    const code = ch.codePointAt(0);
    if (/\s/.test(ch)) width += 3.8;
    else if ((code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe4f) || (code >= 0xff00 && code <= 0xffef)) width += 11.6;
    else if (/[A-Z]/.test(ch)) width += 7.2;
    else if (/[a-z]/.test(ch)) width += 6.2;
    else if (/[0-9]/.test(ch)) width += 6.4;
    else if (/[.,:;]/.test(ch)) width += 4.2;
    else width += 7.4;
  }
  return clamp(Math.ceil(Math.min(124, width) + 20), 44, 144);
}

function splitWeaklyConnectedComponents(layoutNodes, logicalFlows) {
  const adj = new Map(layoutNodes.map((node) => [node.id, []]));
  for (const flow of logicalFlows) {
    adj.get(flow.source)?.push(flow.target);
    adj.get(flow.target)?.push(flow.source);
  }
  const byId = new Map(layoutNodes.map((node) => [node.id, node]));
  const visited = new Set();
  const components = [];
  for (const seed of layoutNodes) {
    if (visited.has(seed.id)) continue;
    const nodes = [];
    const queue = [seed.id];
    visited.add(seed.id);
    while (queue.length) {
      const id = queue.shift();
      const node = byId.get(id);
      if (node) nodes.push(node);
      for (const nxt of adj.get(id) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    const idSet = new Set(nodes.map((node) => node.id));
    const flows = logicalFlows.filter((flow) => idSet.has(flow.source) && idSet.has(flow.target));
    const hasStart = nodes.some((node) => NODE_DEFINITIONS[node.type]?.eventStage === 'start');
    const minPos = Math.min(...nodes.map((node) => node.x + node.y / 10000));
    components.push({ nodes, flows, hasStart, minPos });
  }
  components.sort((a, b) => Number(b.hasStart) - Number(a.hasStart) || b.nodes.length - a.nodes.length || a.minPos - b.minPos);
  return components;
}

function buildLayeredItems(componentNodes, rank, dagFlows, isVert) {
  const pSize = (node) => (isVert ? node.height : node.width);
  const sSize = (node) => (isVert ? node.width : node.height);
  const sCenter = (node) => (isVert ? node.x + node.width / 2 : node.y + node.height / 2);

  const edgeOrder = new Map();
  dagFlows.forEach((flow, idx) => {
    if (!edgeOrder.has(flow.target)) edgeOrder.set(flow.target, idx);
  });

  const items = new Map();
  const layers = new Map();
  const addItem = (item) => {
    items.set(item.id, item);
    if (!layers.has(item.rank)) layers.set(item.rank, []);
    layers.get(item.rank).push(item);
  };

  for (const node of componentNodes) {
    const kind = NODE_DEFINITIONS[node.type]?.kind;
    const hasFloatingLabel = ['event', 'gateway', 'data', 'dataStore'].includes(kind) && Boolean(node.name);
    addItem({
      id: node.id,
      node,
      rank: rank.get(node.id) || 0,
      pSize: pSize(node),
      sSize: sSize(node),
      isDummy: false,
      hasFloatingLabel,
      initS: sCenter(node),
      tieOrder: edgeOrder.get(node.id) ?? 1e6,
      preds: [],
      succs: [],
    });
  }

  let dummySeq = 0;
  for (const flow of dagFlows) {
    const r1 = rank.get(flow.source);
    const r2 = rank.get(flow.target);
    if (r2 - r1 <= 1) {
      items.get(flow.source).succs.push(flow.target);
      items.get(flow.target).preds.push(flow.source);
    } else {
      let prev = flow.source;
      const ss = items.get(flow.source).initS;
      const ts = items.get(flow.target).initS;
      for (let r = r1 + 1; r < r2; r += 1) {
        const did = `__dummy_${++dummySeq}`;
        const t = (r - r1) / (r2 - r1);
        addItem({
          id: did,
          node: null,
          rank: r,
          pSize: 0,
          sSize: 20,
          isDummy: true,
          hasFloatingLabel: false,
          initS: ss + (ts - ss) * t,
          tieOrder: edgeOrder.get(flow.target) ?? 1e6,
          preds: [prev],
          succs: [],
          originSource: flow.source,
          originTarget: flow.target,
        });
        items.get(prev).succs.push(did);
        prev = did;
      }
      items.get(prev).succs.push(flow.target);
      items.get(flow.target).preds.push(prev);
    }
  }

  const rankKeys = [...layers.keys()].sort((a, b) => a - b);
  for (const r of rankKeys) {
    layers.get(r).sort((a, b) => (Math.abs(a.initS - b.initS) > 1 ? a.initS - b.initS : a.tieOrder - b.tieOrder));
  }
  return { items, layers, rankKeys };
}

function minimizeLayerCrossings(layers, rankKeys) {
  const countCrossings = () => {
    let total = 0;
    const idx = new Map();
    for (const r of rankKeys) layers.get(r).forEach((item, i) => idx.set(item.id, i));
    for (let ri = 0; ri < rankKeys.length - 1; ri += 1) {
      const pairs = [];
      for (const u of layers.get(rankKeys[ri])) {
        const ui = idx.get(u.id);
        for (const vid of u.succs) pairs.push([ui, idx.get(vid)]);
      }
      for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
          if ((pairs[i][0] - pairs[j][0]) * (pairs[i][1] - pairs[j][1]) < 0) total += 1;
        }
      }
    }
    return total;
  };

  let bestOrder = new Map(rankKeys.map((r) => [r, [...layers.get(r)]]));
  let bestCrossings = countCrossings();
  const posIndex = new Map();
  const refreshPos = () => {
    for (const r of rankKeys) layers.get(r).forEach((item, i) => posIndex.set(item.id, i));
  };
  const tieBreak = (a, b) => (Math.abs(a.initS - b.initS) > 1 ? a.initS - b.initS : a.tieOrder - b.tieOrder);
  refreshPos();

  for (let pass = 0; pass < 6 && bestCrossings > 0; pass += 1) {
    for (let ri = 1; ri < rankKeys.length; ri += 1) {
      layers.get(rankKeys[ri]).sort((a, b) => {
        const ab = a.preds.length ? a.preds.reduce((s, id) => s + posIndex.get(id), 0) / a.preds.length : posIndex.get(a.id);
        const bb = b.preds.length ? b.preds.reduce((s, id) => s + posIndex.get(id), 0) / b.preds.length : posIndex.get(b.id);
        return ab - bb || tieBreak(a, b);
      });
      refreshPos();
    }
    for (let ri = rankKeys.length - 2; ri >= 0; ri -= 1) {
      layers.get(rankKeys[ri]).sort((a, b) => {
        const ab = a.succs.length ? a.succs.reduce((s, id) => s + posIndex.get(id), 0) / a.succs.length : posIndex.get(a.id);
        const bb = b.succs.length ? b.succs.reduce((s, id) => s + posIndex.get(id), 0) / b.succs.length : posIndex.get(b.id);
        return ab - bb || tieBreak(a, b);
      });
      refreshPos();
    }
    const c = countCrossings();
    if (c < bestCrossings) {
      bestCrossings = c;
      bestOrder = new Map(rankKeys.map((r) => [r, [...layers.get(r)]]));
    }
  }
  for (const r of rankKeys) layers.set(r, bestOrder.get(r));
}

function buildAlignmentBlocks(items, layers, rankKeys, splitSingletons = false) {
  const blockOf = new Map();
  const blocks = new Map();
  let blockSeq = 0;
  const makeBlock = (item) => {
    const bid = `B${++blockSeq}`;
    blockOf.set(item.id, bid);
    blocks.set(bid, [item]);
    return bid;
  };
  for (const r of rankKeys) {
    for (const item of layers.get(r)) {
      let parentToJoin = null;
      if (!splitSingletons) {
        if (item.preds.length === 1) {
          const pred = items.get(item.preds[0]);
          if (pred.succs.length === 1) parentToJoin = pred;
        } else if (item.preds.length >= 2) {
          const spineDummies = item.preds
            .map((id) => items.get(id))
            .filter((pred) => pred.isDummy && items.get(pred.originSource)?.preds.length >= 2);
          if (spineDummies.length === 1) parentToJoin = spineDummies[0];
        }
      }
      if (parentToJoin) {
        const bid = blockOf.get(parentToJoin.id);
        if (!blocks.get(bid).some((member) => member.rank === item.rank)) {
          blockOf.set(item.id, bid);
          blocks.get(bid).push(item);
          continue;
        }
      }
      makeBlock(item);
    }
  }
  return { blockOf, blocks };
}

function buildBlockConstraintDag(blocks, blockOf, layers, rankKeys, sep) {
  const blockIds = [...blocks.keys()];
  const blockConstraints = new Map(blockIds.map((b) => [b, new Map()]));
  const revConstraints = new Map(blockIds.map((b) => [b, new Map()]));
  for (const r of rankKeys) {
    const list = layers.get(r);
    for (let i = 0; i < list.length - 1; i += 1) {
      const b1 = blockOf.get(list[i].id);
      const b2 = blockOf.get(list[i + 1].id);
      if (b1 === b2) continue;
      const d = sep(list[i], list[i + 1]);
      blockConstraints.get(b1).set(b2, Math.max(blockConstraints.get(b1).get(b2) || 0, d));
      revConstraints.get(b2).set(b1, Math.max(revConstraints.get(b2).get(b1) || 0, d));
    }
  }
  const cIndeg = new Map(blockIds.map((b) => [b, revConstraints.get(b).size]));
  const cQueue = blockIds.filter((b) => cIndeg.get(b) === 0);
  const topo = [];
  while (cQueue.length) {
    const b = cQueue.shift();
    topo.push(b);
    for (const nxt of blockConstraints.get(b).keys()) {
      cIndeg.set(nxt, cIndeg.get(nxt) - 1);
      if (cIndeg.get(nxt) === 0) cQueue.push(nxt);
    }
  }
  return { blockIds, blockConstraints, revConstraints, topo, acyclic: topo.length === blockIds.length };
}

function assignSecondaryCoordinates(items, layers, rankKeys, nodeGap, isVert) {
  const sep = (u, v) => {
    const extraLabel = (!isVert && u.hasFloatingLabel) ? 18 : 0;
    const gap = (u.isDummy || v.isDummy) ? Math.max(nodeGap, 44) : (nodeGap + extraLabel);
    return u.sSize / 2 + v.sSize / 2 + gap;
  };

  let { blockOf, blocks } = buildAlignmentBlocks(items, layers, rankKeys, false);
  let dag = buildBlockConstraintDag(blocks, blockOf, layers, rankKeys, sep);
  if (!dag.acyclic) {
    ({ blockOf, blocks } = buildAlignmentBlocks(items, layers, rankKeys, true));
    dag = buildBlockConstraintDag(blocks, blockOf, layers, rankKeys, sep);
  }
  const { blockIds, blockConstraints, revConstraints, topo } = dag;

  const blockPreds = new Map(blockIds.map((b) => [b, new Set()]));
  const blockSuccs = new Map(blockIds.map((b) => [b, new Set()]));
  for (const [bid, members] of blocks) {
    for (const item of members) {
      for (const pid of item.preds) {
        const pb = blockOf.get(pid);
        if (pb !== bid) blockPreds.get(bid).add(pb);
      }
      for (const sid of item.succs) {
        const sb = blockOf.get(sid);
        if (sb !== bid) blockSuccs.get(bid).add(sb);
      }
    }
  }

  const by = new Map(blockIds.map((b) => [b, 0]));
  for (const b of topo) {
    let minVal = 0;
    for (const [up, d] of revConstraints.get(b)) minVal = Math.max(minVal, by.get(up) + d);
    by.set(b, minVal);
  }

  const isGateway = (item) => Boolean(item?.node && NODE_DEFINITIONS[item.node.type]?.kind === 'gateway');

  const desiredBlockS = (b) => {
    const members = blocks.get(b);
    const first = members[0];
    const last = members[members.length - 1];
    const firstPreds = first.preds.map((id) => blockOf.get(id)).filter((pb) => pb !== b);
    const lastSuccs = last.succs.map((id) => blockOf.get(id)).filter((sb) => sb !== b);
    const candidates = [];
    if (isGateway(first) && firstPreds.length >= 2) candidates.push(firstPreds.reduce((s, pb) => s + by.get(pb), 0) / firstPreds.length);
    if (isGateway(last) && lastSuccs.length >= 2) candidates.push(lastSuccs.reduce((s, sb) => s + by.get(sb), 0) / lastSuccs.length);
    if (candidates.length) return candidates.reduce((s, v) => s + v, 0) / candidates.length;
    const all = [...blockPreds.get(b), ...blockSuccs.get(b)];
    if (all.length) return all.reduce((s, nb) => s + by.get(nb), 0) / all.length;
    return by.get(b);
  };

  const isAnchorBlock = (b) => {
    const members = blocks.get(b);
    const first = members[0];
    const last = members[members.length - 1];
    return (isGateway(first) && first.preds.length >= 2) || (isGateway(last) && last.succs.length >= 2);
  };

  const topoIndex = new Map(topo.map((b, i) => [b, i]));
  const enforceDown = (startBlock) => {
    const startIdx = topoIndex.get(startBlock) ?? 0;
    for (let i = startIdx; i < topo.length; i += 1) {
      const b = topo[i];
      for (const [dn, d] of blockConstraints.get(b)) {
        if (by.get(dn) < by.get(b) + d) by.set(dn, by.get(b) + d);
      }
    }
  };

  for (let iter = 0; iter < 16; iter += 1) {
    for (const b of topo) {
      if (!isAnchorBlock(b)) continue;
      let lo = -Infinity;
      let hi = Infinity;
      for (const [up, d] of revConstraints.get(b)) lo = Math.max(lo, by.get(up) + d);
      for (const [dn, d] of blockConstraints.get(b)) hi = Math.min(hi, by.get(dn) - d);
      const target = desiredBlockS(b);
      if (target > hi && target >= lo) {
        by.set(b, target);
        enforceDown(b);
      } else if (Number.isFinite(target)) {
        by.set(b, clamp(target, lo, hi));
      }
    }
    const order = iter % 2 === 0 ? topo : [...topo].reverse();
    for (const b of order) {
      let lo = -Infinity;
      let hi = Infinity;
      for (const [up, d] of revConstraints.get(b)) lo = Math.max(lo, by.get(up) + d);
      for (const [dn, d] of blockConstraints.get(b)) hi = Math.min(hi, by.get(dn) - d);
      const next = clamp(desiredBlockS(b), lo, hi);
      if (Number.isFinite(next)) by.set(b, next);
    }
  }

  const centerS = new Map();
  for (const [bid, members] of blocks) {
    const val = Math.round(by.get(bid));
    for (const member of members) centerS.set(member.id, val);
  }
  return centerS;
}

function computeDynamicRankGap(r, nextR, layers, dagFlows, rankMap, centerS, baseGap, density, explicitGap, isVert) {
  if (explicitGap !== undefined && explicitGap !== null) return explicitGap;
  const directEdges = dagFlows.filter((flow) => rankMap.get(flow.source) === r && rankMap.get(flow.target) === nextR);
  if (isVert) {
    const hasFloating = (layers.get(r) || []).some((item) => !item.isDummy && item.hasFloatingLabel);
    const hasLabeledEdge = directEdges.some((flow) => Boolean(flow.name && String(flow.name).trim()));
    let gap = baseGap + (hasFloating ? 18 : 0);
    if (hasLabeledEdge) gap = Math.max(gap, density === 'compact' ? 84 : density === 'spacious' ? 136 : 96);
    return gap;
  }
  const labeled = directEdges.filter((flow) => Boolean(flow.name && String(flow.name).trim()));
  if (!labeled.length) return baseGap;
  const maxLabelW = Math.max(...labeled.map((flow) => estimateEdgeLabelWidth(flow.name)));
  const hasBranchingLabeled = labeled.some((flow) => Math.abs((centerS.get(flow.source) ?? 0) - (centerS.get(flow.target) ?? 0)) >= 1);
  const needed = maxLabelW + (hasBranchingLabeled ? 58 : 36);
  if (density === 'compact') return Math.max(baseGap, Math.min(144, needed - 12));
  if (density === 'spacious') return Math.max(baseGap, Math.min(204, needed + 16));
  return Math.max(baseGap, Math.min(176, needed));
}

function layoutComponentLayered(model, componentNodes, componentFlows, { direction, density, baseGap, explicitGap, nodeGap }) {
  if (!componentNodes.length) return { minS: 0, maxS: 0, positions: new Map() };
  const isVert = direction === 'vertical';
  const { rank, dagFlows } = graphRanks(model, componentNodes, componentFlows);
  const { items, layers, rankKeys } = buildLayeredItems(componentNodes, rank, dagFlows, isVert);
  minimizeLayerCrossings(layers, rankKeys);
  const centerS = assignSecondaryCoordinates(items, layers, rankKeys, nodeGap, isVert);

  const rankPrimarySizes = new Map();
  for (const r of rankKeys) {
    const realItems = layers.get(r).filter((item) => !item.isDummy);
    rankPrimarySizes.set(r, realItems.length ? Math.max(...realItems.map((item) => item.pSize), 56) : 0);
  }

  let pCursor = 0;
  const positions = new Map();
  let minS = Infinity;
  let maxS = -Infinity;

  rankKeys.forEach((r, idx) => {
    const maxP = rankPrimarySizes.get(r);
    for (const item of layers.get(r)) {
      if (item.isDummy) continue;
      const cs = centerS.get(item.id);
      const topS = Math.round(cs - item.sSize / 2);
      const leftP = Math.round(pCursor + (maxP - item.pSize) / 2);
      const x = isVert ? topS : leftP;
      const y = isVert ? leftP : topS;
      positions.set(item.id, { x, y });
      minS = Math.min(minS, topS);
      maxS = Math.max(maxS, topS + item.sSize);
    }
    if (idx < rankKeys.length - 1) {
      const nextR = rankKeys[idx + 1];
      const gap = computeDynamicRankGap(r, nextR, layers, dagFlows, rank, centerS, baseGap, density, explicitGap, isVert);
      pCursor += maxP + gap;
    }
  });

  if (!Number.isFinite(minS)) {
    minS = 0;
    maxS = 0;
  }
  return { minS, maxS, positions };
}

export const LAYOUT_DENSITIES = Object.freeze({
  // rankGap is the visible gap between adjacent ranks, not center-to-center distance.
  // Keep the default deliberately compact for enterprise approval diagrams; users can
  // expand to spacious when presenting on a large canvas.
  compact: Object.freeze({ rankGap: 68, nodeGap: 30, labelKey: 'shell.density.compact', label: DEFAULT_I18N.t('shell.density.compact') }),
  balanced: Object.freeze({ rankGap: 92, nodeGap: 48, labelKey: 'shell.density.balanced', label: DEFAULT_I18N.t('shell.density.balanced') }),
  spacious: Object.freeze({ rankGap: 136, nodeGap: 78, labelKey: 'shell.density.spacious', label: DEFAULT_I18N.t('shell.density.spacious') }),
});

function laneAwareAutoLayout(model, options, densityPreset) {
  const containment = resolveContainment(model);
  const lanes = model.nodes.filter((node) => NODE_DEFINITIONS[node.type]?.kind === 'lane');
  if (!lanes.length) return false;
  const boundaryNodes = model.nodes.filter((node) => NODE_DEFINITIONS[node.type]?.kind === 'boundary');
  const layoutNodes = model.nodes.filter((node) => flowNode(node) && NODE_DEFINITIONS[node.type]?.kind !== 'boundary');
  const byId = new Map(layoutNodes.map((node) => [node.id, node]));
  const { rank, incoming } = graphRanks(model, layoutNodes);
  const orderedRanks = orderRanks(layoutNodes, rank, incoming, 'horizontal');
  const rankGap = options.rankGap ?? densityPreset.rankGap;
  const nodeGap = options.nodeGap ?? densityPreset.nodeGap;
  const padding = CONTAINMENT_LIMITS.participantContentPadding;
  const originalPositions = new Map(model.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));
  const assigned = new Set();
  const membersByLane = new Map();

  for (const lane of lanes) {
    const laneInsets = getSwimlaneContentInsets(model, lane);
    const members = (lane.properties?.flowNodeRefs || []).map((id) => byId.get(id)).filter(Boolean);
    membersByLane.set(lane.id, members);
    for (const member of members) assigned.add(member.id);
    const groups = new Map();
    for (const member of members) {
      const value = rank.get(member.id) || 0;
      const group = groups.get(value) || [];
      group.push(member);
      groups.set(value, group);
    }
    const requiredHeight = Math.max(
      CONTAINMENT_LIMITS.laneMinHeight + laneInsets.top + laneInsets.bottom,
      ...[...groups.values()].map((group) => (
        group.reduce((sum, node) => sum + node.height, 0)
        + Math.max(0, group.length - 1) * nodeGap
        + padding * 2
        + laneInsets.top
        + laneInsets.bottom
      )),
    );
    lane.height = Math.max(lane.height, requiredHeight);
  }

  for (const [participantId, participantLanes] of containment.lanesByParticipant) {
    const participant = containment.nodesById.get(participantId);
    if (!participant) continue;
    const participantInsets = getSwimlaneContentInsets(model, participant);
    participant.height = Math.max(
      CONTAINMENT_LIMITS.participantMinHeight,
      participantInsets.top
        + participantLanes.reduce((sum, lane) => sum + lane.height, 0)
        + participantInsets.bottom,
    );
  }
  applyContainmentOperation(model, { type: 'reconcile', normalize: true });

  const rankWidths = new Map();
  for (const [value, nodes] of orderedRanks) {
    const eligible = nodes.filter((node) => assigned.has(node.id));
    if (eligible.length) rankWidths.set(value, Math.max(...eligible.map((node) => node.width), 56));
  }
  const ranks = [...rankWidths.keys()].sort((a, b) => a - b);
  const rankOffsets = new Map();
  let cursor = 0;
  for (const value of ranks) {
    rankOffsets.set(value, cursor);
    cursor += rankWidths.get(value) + rankGap;
  }
  const contentWidth = Math.max(0, cursor - rankGap) + padding * 2;

  for (const [participantId, participantLanes] of containment.lanesByParticipant) {
    const participant = containment.nodesById.get(participantId);
    if (!participant) continue;
    const participantInsets = getSwimlaneContentInsets(model, participant);
    const laneInsets = participantLanes[0]
      ? getSwimlaneContentInsets(model, participantLanes[0])
      : { top: 0, right: 0, bottom: 0, left: 0 };
    participant.width = Math.max(
      participant.width,
      contentWidth + participantInsets.left + participantInsets.right + laneInsets.left + laneInsets.right,
      CONTAINMENT_LIMITS.participantMinWidth,
    );
  }
  for (const lane of lanes.filter((candidate) => !candidate.containerId)) {
    const laneInsets = getSwimlaneContentInsets(model, lane);
    lane.width = Math.max(
      lane.width,
      contentWidth + laneInsets.left + laneInsets.right,
      CONTAINMENT_LIMITS.laneMinWidth,
    );
  }
  applyContainmentOperation(model, { type: 'reconcile', normalize: true });

  for (const lane of lanes) {
    const groups = new Map();
    for (const member of membersByLane.get(lane.id) || []) {
      const value = rank.get(member.id) || 0;
      const group = groups.get(value) || [];
      group.push(member);
      groups.set(value, group);
    }
    for (const [value, group] of groups) {
      const content = getSwimlaneContentBounds(model, lane);
      group.sort((a, b) => {
        const aPred = (incoming.get(a.id) || []).map((id) => originalPositions.get(id)?.y).filter(Number.isFinite);
        const bPred = (incoming.get(b.id) || []).map((id) => originalPositions.get(id)?.y).filter(Number.isFinite);
        const aScore = aPred.length ? aPred.reduce((sum, y) => sum + y, 0) / aPred.length : originalPositions.get(a.id)?.y || 0;
        const bScore = bPred.length ? bPred.reduce((sum, y) => sum + y, 0) / bPred.length : originalPositions.get(b.id)?.y || 0;
        return aScore - bScore || a.id.localeCompare(b.id);
      });
      const totalHeight = group.reduce((sum, node) => sum + node.height, 0) + Math.max(0, group.length - 1) * nodeGap;
      let y = content.y + Math.max(padding, (content.height - totalHeight) / 2);
      const baseX = content.x + padding;
      const maxWidth = rankWidths.get(value) || Math.max(...group.map((node) => node.width));
      for (const member of group) {
        member.x = Math.round(baseX + (rankOffsets.get(value) || 0) + (maxWidth - member.width) / 2);
        member.y = Math.round(y);
        y += member.height + nodeGap;
      }
    }
  }

  const unassigned = layoutNodes.filter((node) => !assigned.has(node.id));
  if (unassigned.length) {
    const bottom = Math.max(options.startY ?? 112, ...lanes.map((lane) => lane.y + lane.height + nodeGap));
    autoLayout({
      ...model,
      nodes: unassigned,
      edges: model.edges.filter((edge) => unassigned.some((node) => node.id === edge.source) && unassigned.some((node) => node.id === edge.target)),
    }, { ...options, startY: bottom });
  }

  for (const boundary of boundaryNodes) {
    const host = byId.get(boundary.properties?.attachedToRef);
    const before = originalPositions.get(host?.id);
    if (!host || !before) continue;
    boundary.x = Math.round(boundary.x + host.x - before.x);
    boundary.y = Math.round(boundary.y + host.y - before.y);
  }
  for (const edge of model.edges) edge.waypoints = null;
  return true;
}

export function autoLayout(model, options = {}) {
  const direction = options.direction || model.settings?.direction || 'horizontal';
  const startX = options.startX ?? 112;
  const startY = options.startY ?? 112;
  const density = options.density || model.settings?.layoutDensity || (options.compact ? 'compact' : 'balanced');
  const densityPreset = LAYOUT_DENSITIES[density] || LAYOUT_DENSITIES.balanced;
  if (laneAwareAutoLayout(model, options, densityPreset)) return model;

  const isVert = direction === 'vertical';
  const baseGap = options.rankGap ?? densityPreset.rankGap;
  const explicitGap = options.rankGap;
  const nodeGap = options.nodeGap ?? densityPreset.nodeGap;

  const allFlowNodes = model.nodes.filter(flowNode);
  const nonBoundaryIds = new Set(
    allFlowNodes.filter((node) => NODE_DEFINITIONS[node.type]?.kind !== 'boundary').map((node) => node.id),
  );
  const attachedBoundaryHost = new Map();
  const boundaryNodes = [];
  for (const node of allFlowNodes) {
    if (NODE_DEFINITIONS[node.type]?.kind !== 'boundary') continue;
    boundaryNodes.push(node);
    const hostId = node.properties?.attachedToRef;
    if (hostId && nonBoundaryIds.has(hostId)) attachedBoundaryHost.set(node.id, hostId);
  }

  const layoutNodes = allFlowNodes.filter((node) => !attachedBoundaryHost.has(node.id));
  const layoutById = new Map(layoutNodes.map((node) => [node.id, node]));
  const originalPositions = new Map(layoutNodes.map((node) => [node.id, { x: node.x, y: node.y }]));

  const logicalFlows = [];
  for (const edge of model.edges) {
    if ((edge.type || 'sequenceFlow') !== 'sequenceFlow') continue;
    const source = attachedBoundaryHost.get(edge.source) || edge.source;
    const target = attachedBoundaryHost.get(edge.target) || edge.target;
    if (source !== target && layoutById.has(source) && layoutById.has(target)) {
      logicalFlows.push({ ...edge, source, target });
    }
  }

  const components = splitWeaklyConnectedComponents(layoutNodes, logicalFlows);
  const componentResults = components.map((component) => ({
    component,
    ...layoutComponentLayered(model, component.nodes, component.flows, {
      direction,
      density: LAYOUT_DENSITIES[density] ? density : 'balanced',
      baseGap,
      explicitGap,
      nodeGap,
    }),
  }));

  const componentGap = Math.round(nodeGap * 1.5);
  let totalSecondary = 0;
  componentResults.forEach((result, idx) => {
    const span = Math.max(0, result.maxS - result.minS);
    if (idx > 0) totalSecondary += componentGap;
    totalSecondary += span;
  });

  const secondaryOrigin = (isVert ? startX : startY) + Math.max(0, ((isVert ? 920 : 640) - totalSecondary) / 2);
  let secondaryCursor = secondaryOrigin;

  for (const result of componentResults) {
    const sShift = Math.round(secondaryCursor - result.minS);
    const pShift = isVert ? startY : startX;
    for (const [nodeId, pos] of result.positions) {
      const node = layoutById.get(nodeId);
      if (!node) continue;
      node.x = Math.round(pos.x + (isVert ? sShift : pShift));
      node.y = Math.round(pos.y + (isVert ? pShift : sShift));
    }
    secondaryCursor += Math.max(0, result.maxS - result.minS) + componentGap;
  }

  for (const boundary of boundaryNodes) {
    const hostId = attachedBoundaryHost.get(boundary.id);
    const host = hostId ? layoutById.get(hostId) : null;
    const before = hostId ? originalPositions.get(hostId) : null;
    if (!host || !before) continue;
    boundary.x = Math.round(boundary.x + host.x - before.x);
    boundary.y = Math.round(boundary.y + host.y - before.y);
  }

  for (const edge of model.edges) edge.waypoints = null;
  return model;
}

export function beautify(model, options = {}) {
  autoLayout(model, options);
  const grid = options.gridSize ?? model.settings?.gridSize ?? 16;
  const snapToGrid = options.snapToGrid ?? model.settings?.snapToGrid ?? false;
  // Do not quantize top-left coordinates by default. BPMN elements have
  // different dimensions (events, gateways, tasks); top-left grid snapping
  // destroys their center-line alignment even after a perfect auto layout.
  if (snapToGrid) {
    for (const node of model.nodes) {
      if (!flowNode(node)) continue;
      node.x = Math.round(node.x / grid) * grid;
      node.y = Math.round(node.y / grid) * grid;
    }
  }
  model.settings = {
    ...(model.settings || {}),
    direction: options.direction || model.settings?.direction || 'horizontal',
    layoutDensity: options.density || model.settings?.layoutDensity || (options.compact ? 'compact' : 'balanced'),
    edgeStyle: options.edgeStyle || 'rounded',
    cornerRadius: options.cornerRadius ?? 16,
    gridSize: grid,
    snapToGrid,
    alignmentThreshold: options.alignmentThreshold ?? model.settings?.alignmentThreshold ?? 7,
    mergeGatewayConnections: options.mergeGatewayConnections ?? model.settings?.mergeGatewayConnections ?? true,
  };
  for (const edge of model.edges) {
    edge.waypoints = null;
    edge.routeStyle = model.settings.edgeStyle;
    edge.cornerRadius = model.settings.cornerRadius;
  }
  return model;
}
