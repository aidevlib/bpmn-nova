const EPSILON = 1e-9;
const BASE_SHAPES = Object.freeze({
  gateway: Object.freeze({ width: 49, height: 49, radiusX: 7, radiusY: 7, rotation: Math.PI / 4, strokeWidth: 1.8, iconSize: 24 }),
  data: Object.freeze({ width: 50, height: 62, radiusX: 4, radiusY: 4, rotation: 0, strokeWidth: 1.7, iconSize: 18 }),
  dataStore: Object.freeze({ width: 56, height: 50, radiusX: 28, radiusY: 7, rotation: 0, strokeWidth: 1.7, iconSize: 16 }),
});

function finitePoint(point) {
  return Number.isFinite(point?.x) && Number.isFinite(point?.y);
}

function toLocal(geometry, point) {
  const x = (point.x - geometry.center.x) / geometry.scale;
  const y = (point.y - geometry.center.y) / geometry.scale;
  const { rotation } = geometry.outline;
  return { x: x * Math.cos(rotation) + y * Math.sin(rotation), y: -x * Math.sin(rotation) + y * Math.cos(rotation) };
}

function contains(outline, point) {
  const x = Math.abs(point.x);
  const y = Math.abs(point.y);
  const halfWidth = outline.width / 2;
  const halfHeight = outline.height / 2;
  if (x > halfWidth + EPSILON || y > halfHeight + EPSILON) return false;
  const dx = Math.max(0, x - halfWidth + outline.radiusX) / outline.radiusX;
  const dy = Math.max(0, y - halfHeight + outline.radiusY) / outline.radiusY;
  return dx * dx + dy * dy <= 1 + EPSILON;
}

/** Intersect an incoming ray with the outer painted rounded rectangle, in base coordinates. */
function outlineIntersection(outline, from, toward) {
  if (contains(outline, from)) return null;
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  if (Math.hypot(dx, dy) <= EPSILON) return null;
  const { width, height, radiusX: rx, radiusY: ry } = outline;
  const hw = width / 2;
  const hh = height / 2;
  const candidates = [];
  const accept = (t, valid) => { if (Number.isFinite(t) && t >= 0 && valid) candidates.push(t); };
  for (const sign of [-1, 1]) {
    if (Math.abs(dx) > EPSILON) {
      const t = (sign * hw - from.x) / dx;
      accept(t, Math.abs(from.y + t * dy) <= hh - ry + EPSILON);
    }
    if (Math.abs(dy) > EPSILON) {
      const t = (sign * hh - from.y) / dy;
      accept(t, Math.abs(from.x + t * dx) <= hw - rx + EPSILON);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cx = sx * (hw - rx);
      const cy = sy * (hh - ry);
      const x = (from.x - cx) / rx;
      const y = (from.y - cy) / ry;
      const vx = dx / rx;
      const vy = dy / ry;
      const a = vx * vx + vy * vy;
      const b = 2 * (x * vx + y * vy);
      const c = x * x + y * y - 1;
      const discriminant = b * b - 4 * a * c;
      if (discriminant < -EPSILON || a === 0) continue;
      const root = Math.sqrt(Math.max(0, discriminant));
      for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
        accept(t, (from.x + t * dx - cx) * sx >= -EPSILON && (from.y + t * dy - cy) * sy >= -EPSILON);
      }
    }
  }
  return candidates.length ? Math.min(...candidates) : null;
}

/** Display-only intersection. A missing intersection must never invent a new route. */
function dockPoint(geometry, from, toward) {
  if (!geometry || !finitePoint(from) || !finitePoint(toward)) return null;
  const localFrom = toLocal(geometry, from);
  const localToward = toLocal(geometry, toward);
  if (!finitePoint(localFrom) || !finitePoint(localToward)) return null;
  const t = outlineIntersection(geometry.outline, localFrom, localToward);
  if (t === null) return null;
  const point = { x: from.x + (toward.x - from.x) * t, y: from.y + (toward.y - from.y) * t };
  return finitePoint(point) ? point : null;
}

/**
 * Standard gateway/data geometry shared by DOM and pure SVG. Model Bounds remain authoritative;
 * scaling only affects presentation, including borders and decorations. Unsupported/invalid input
 * deliberately has no geometry rather than silently rewriting a BPMN element's dimensions.
 */
export function resolveNodeGeometry(node, definition) {
  const base = BASE_SHAPES[definition?.kind];
  if (!base || !finitePoint(node) || !Number.isFinite(node.width) || !Number.isFinite(node.height) || node.width <= 0 || node.height <= 0) return null;
  const extentWidth = base.rotation ? base.width * Math.SQRT2 : base.width;
  const extentHeight = base.rotation ? base.height * Math.SQRT2 : base.height;
  const scale = Math.min(1, node.width / extentWidth, node.height / extentHeight);
  const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  const label = { x: center.x, y: node.y + node.height + 6, lineHeight: 16 };
  if (!finitePoint(center) || !finitePoint(label) || !Number.isFinite(scale) || scale <= 0) return null;
  const iconSize = (node.type === 'complexGateway' ? 20 : base.iconSize) * scale;
  const geometry = {
    kind: definition.kind,
    scale,
    center,
    outline: base,
    bounds: { x: center.x - extentWidth * scale / 2, y: center.y - extentHeight * scale / 2, width: extentWidth * scale, height: extentHeight * scale },
    iconBounds: { x: center.x - iconSize / 2, y: center.y - iconSize / 2, width: iconSize, height: iconSize },
    label,
    ports: {},
  };
  for (const [side, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['top', 0, -1], ['bottom', 0, 1]]) {
    const distance = Math.max(extentWidth, extentHeight) * scale;
    geometry.ports[side] = dockPoint(geometry, { x: center.x + dx * distance, y: center.y + dy * distance }, center);
  }
  return geometry;
}

function endpointProjection(points, geometry, target) {
  const start = target ? points.length - 1 : 0;
  const step = target ? -1 : 1;
  let next = start + step;
  while (next >= 0 && next < points.length && Math.hypot(points[next].x - points[start].x, points[next].y - points[start].y) <= EPSILON) next += step;
  if (next < 0 || next >= points.length) return null;
  const point = dockPoint(geometry, points[next], points[start]);
  return point ? { point, start, next, step } : null;
}

/** Clone routes; keep bends, collinearity and travel direction, including repeated endpoint entries. */
export function resolvePresentationWaypoints(points, sourceGeometry = null, targetGeometry = null) {
  const copy = points.map((point) => ({ ...point }));
  const unchanged = () => ({ points: points.map((point) => ({ ...point })), sourceDocked: false, targetDocked: false });
  if (points.length < 2 || !points.every(finitePoint)) return unchanged();
  const source = endpointProjection(points, sourceGeometry, false);
  const target = endpointProjection(points, targetGeometry, true);
  for (const projection of [source, target]) {
    if (!projection) continue;
    for (let index = projection.start; index !== projection.next; index += projection.step) copy[index] = { ...projection.point };
  }
  // Closely spaced/overlapping nodes must not reverse the first or last segment after docking.
  for (const projection of [source, target]) {
    if (!projection) continue;
    const { start, next } = projection;
    const before = { x: points[next].x - points[start].x, y: points[next].y - points[start].y };
    const after = { x: copy[next].x - copy[start].x, y: copy[next].y - copy[start].y };
    if (before.x * after.x + before.y * after.y <= EPSILON) return unchanged();
  }
  return { points: copy, sourceDocked: Boolean(source), targetDocked: Boolean(target) };
}
