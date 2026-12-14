import {
  NODE_DEFINITIONS,
  PALETTE_GROUPS,
  PARALLEL_GATEWAY_PRESETS,
  STARTER_TASK_PRESET,
  createStarterTaskPreset,
  edgeWaypoints,
  isStarterTask,
  isStarterTaskPreset,
  resolveGatewayRole,
  resolveSwimlaneLabelPlacement,
  roundedPath,
  routeRuntimeTransition,
  smoothPath,
} from '../../core/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { createRuntimePresentation } from '../../runtime/src/index.js';
import { createDefaultIconRegistry, createIconElement, resolveNodeVisual } from '../../icons/src/index.js';
import {
  resolveEdgeLabel,
  resolveEdgeStartMarker,
  resolveNodeDecorations,
  resolveNodeSubtitle,
  supportsNodeSubtitle,
} from '../../node-presentation/src/index.js';
import { resolveNodeGeometry, resolvePresentationWaypoints } from '../../node-geometry/src/index.js';
import { ThemeController, applyRuntimeTone } from '../../theme/src/index.js';
import { exportDiagramSvg, openSvgExportPreview } from '../../export-svg/src/index.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

/**
 * Single source of truth for the viewport zoom range. Callers that need to
 * clamp a requested zoom (for example BpmnCanvas.revealElement) read these
 * limits instead of duplicating the numbers.
 */
export const ZOOM_LIMITS = Object.freeze({ min: 0.25, max: 2.25 });

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function quantizeZoom(value, step = 0.05) {
  const clamped = clamp(value, ZOOM_LIMITS.min, ZOOM_LIMITS.max);
  return Math.round(Math.round(clamped / step) * step * 1000) / 1000;
}

function eventShapeDiameter(node, definition) {
  const maximum = definition.kind === 'boundary' ? 40 : 46;
  const width = Number(node?.width);
  const height = Number(node?.height);
  const availableWidth = Number.isFinite(width) ? Math.max(0, width) : maximum;
  const availableHeight = Number.isFinite(height) ? Math.max(0, height) : maximum;
  return Math.min(maximum, availableWidth, availableHeight);
}

function estimateLabelTextWidth(value) {
  let width = 0;
  for (const ch of Array.from(String(value ?? ''))) {
    const code = ch.codePointAt(0);
    if (/\s/.test(ch)) width += 3.8;
    else if ((code >= 0x2e80 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff)) width += 11.6;
    else if (/[A-Z]/.test(ch)) width += 7.2;
    else if (/[a-z]/.test(ch)) width += 6.2;
    else if (/[0-9]/.test(ch)) width += 6.4;
    else if (/[.,:;]/.test(ch)) width += 4.2;
    else width += 7.4;
  }
  return width;
}

const EDGE_LABEL_TOKENS = Object.freeze({
  paddingX: 10,
  paddingY: 5,
  maxWidth: 144,
  lineHeight: 16,
  radius: 7,
});

const SCENE_MARGIN = 1200;
const MIN_SCENE_SIZE = 1;

/**
 * Computes a render envelope for SVG content without constraining the logical canvas.
 * Node coordinates may be negative or arbitrarily large; the renderer only sizes its
 * SVG layers around currently visible/content coordinates so there is no fixed 5200×3200
 * world boundary.
 */
export function computeSceneBounds(model, viewportBounds = null, margin = SCENE_MARGIN) {
  const xs = [0];
  const ys = [0];
  const nodes = model?.nodes || [];
  const edges = model?.edges || [];

  for (const node of nodes) {
    xs.push(node.x, node.x + node.width);
    ys.push(node.y, node.y + node.height);
  }
  for (const edge of edges) {
    for (const point of edgeWaypoints(model, edge)) {
      xs.push(point.x);
      ys.push(point.y);
    }
  }
  if (viewportBounds) {
    xs.push(viewportBounds.left, viewportBounds.right);
    ys.push(viewportBounds.top, viewportBounds.bottom);
  }

  const left = Math.floor(Math.min(...xs) - margin);
  const top = Math.floor(Math.min(...ys) - margin);
  const right = Math.ceil(Math.max(...xs) + margin);
  const bottom = Math.ceil(Math.max(...ys) + margin);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(MIN_SCENE_SIZE, right - left),
    height: Math.max(MIN_SCENE_SIZE, bottom - top),
  };
}

function wrapLabelText(value, maxTextWidth) {
  const paragraphs = String(value ?? '').split(/\r?\n/);
  const lines = [];
  for (const paragraph of paragraphs) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    let current = '';
    let currentWidth = 0;
    for (const ch of Array.from(paragraph)) {
      const chWidth = estimateLabelTextWidth(ch);
      if (current && currentWidth + chWidth > maxTextWidth) {
        lines.push(current.trimEnd());
        current = ch.trimStart();
        currentWidth = estimateLabelTextWidth(current);
      } else {
        current += ch;
        currentWidth += chWidth;
      }
    }
    if (current || !lines.length) lines.push(current.trimEnd());
  }
  return lines.length ? lines : [''];
}

export function edgeLabelMetrics(value, options = {}) {
  const tokens = { ...EDGE_LABEL_TOKENS, ...(options || {}) };
  const maxTextWidth = Math.max(24, tokens.maxWidth - tokens.paddingX * 2);
  const lines = wrapLabelText(value, maxTextWidth);
  const textWidth = Math.min(maxTextWidth, Math.max(...lines.map(estimateLabelTextWidth), 0));
  return {
    width: Math.ceil(textWidth + tokens.paddingX * 2),
    height: Math.ceil(lines.length * tokens.lineHeight + tokens.paddingY * 2),
    paddingX: tokens.paddingX,
    paddingY: tokens.paddingY,
    maxWidth: tokens.maxWidth,
    lineHeight: tokens.lineHeight,
    radius: tokens.radius,
    lines,
  };
}

function normalizeRect(rect) {
  if (!rect) return null;
  const left = rect.left ?? rect.x ?? 0;
  const top = rect.top ?? rect.y ?? 0;
  const right = rect.right ?? left + (rect.width ?? 0);
  const bottom = rect.bottom ?? top + (rect.height ?? 0);
  return { left, right, top, bottom };
}

function labelBounds(point, metrics) {
  const left = point.x - metrics.width / 2;
  const top = point.y - metrics.height / 2;
  return {
    x: left,
    y: top,
    width: metrics.width,
    height: metrics.height,
    left,
    right: left + metrics.width,
    top,
    bottom: top + metrics.height,
  };
}

function rectsOverlap(a, b, padding = 0) {
  const obstacle = normalizeRect(b);
  if (!obstacle) return false;
  return a.left < obstacle.right + padding
    && a.right > obstacle.left - padding
    && a.top < obstacle.bottom + padding
    && a.bottom > obstacle.top - padding;
}

function floatingNodeLabelBounds(node, geometry) {
  if (!node?.name) return null;
  const kind = NODE_DEFINITIONS[node.type]?.kind;
  if (geometry?.label && ['gateway', 'data', 'dataStore'].includes(kind)) {
    const width = Math.max(36, Math.min(180, estimateLabelTextWidth(node.name) + 8));
    const height = (geometry.label.lineHeight || 16) + 4;
    return { x: geometry.label.x - width / 2, y: geometry.label.y, width, height };
  }
  if (['event', 'boundary'].includes(kind)) {
    const width = Math.max(36, Math.min(160, estimateLabelTextWidth(node.name) + 8));
    return { x: node.x + node.width / 2 - width / 2, y: node.y + node.height + 6, width, height: 18 };
  }
  return null;
}

/**
 * Places an edge label without consuming the Sequence Flow arrow corridor.
 * Short connector segments move the label perpendicular to the path and away
 * from node/label obstacles instead of painting over the terminal marker.
 */
export function edgeLabelPlacement(points, metrics, options = {}) {
  if (!points?.length) {
    const point = { x: 0, y: 0 };
    return { ...point, bounds: labelBounds(point, metrics), strategy: 'fallback', segmentIndex: -1 };
  }
  if (points.length === 1) {
    const point = { ...points[0] };
    return { ...point, bounds: labelBounds(point, metrics), strategy: 'fallback', segmentIndex: 0 };
  }

  const startClearance = options.startClearance ?? 8;
  const endClearance = options.endClearance ?? 16;
  const innerClearance = options.innerClearance ?? 6;
  const obstaclePadding = options.obstaclePadding ?? 6;
  const labelGap = options.labelGap ?? 8;
  const offsetStep = options.offsetStep ?? 20;
  const maxOffset = options.maxOffset ?? 168;
  const obstacles = options.obstacles || [];
  const multiSegment = points.length > 2;
  const segments = [];

  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.01) continue;
    const ux = dx / length;
    const uy = dy / length;
    segments.push({ index, a, b, length, ux, uy, nx: -uy, ny: ux, horizontal: Math.abs(ux) > Math.abs(uy) });
  }
  segments.sort((a, b) => {
    if (multiSegment && a.horizontal !== b.horizontal) return a.horizontal ? -1 : 1;
    const lenDiff = b.length - a.length;
    if (Math.abs(lenDiff) > 0.01) return lenDiff;
    return multiSegment ? b.index - a.index : a.index - b.index;
  });

  const isClear = (bounds) => !obstacles.some((obstacle) => rectsOverlap(bounds, obstacle, obstaclePadding));
  for (const segment of segments) {
    const before = segment.index === 0 ? startClearance : innerClearance;
    const after = segment.index === points.length - 2 ? endClearance : innerClearance;
    const axisSize = Math.abs(segment.ux) * metrics.width + Math.abs(segment.uy) * metrics.height;
    const minCenter = before + axisSize / 2;
    const maxCenter = segment.length - after - axisSize / 2;
    if (minCenter > maxCenter) continue;
    const distance = clamp(segment.length / 2, minCenter, maxCenter);
    const point = { x: segment.a.x + segment.ux * distance, y: segment.a.y + segment.uy * distance };
    const bounds = labelBounds(point, metrics);
    if (isClear(bounds)) return { ...point, bounds, strategy: 'inline', segmentIndex: segment.index };
  }

  const branchDy = points[points.length - 1].y - points[0].y;
  for (const segment of segments) {
    const midpoint = { x: (segment.a.x + segment.b.x) / 2, y: (segment.a.y + segment.b.y) / 2 };
    const perpendicularSize = Math.abs(segment.nx) * metrics.width + Math.abs(segment.ny) * metrics.height;
    const initialOffset = perpendicularSize / 2 + labelGap;
    let sides = [-1, 1];
    if (multiSegment && segment.horizontal && Math.abs(branchDy) >= 1 && Math.abs(segment.ny) > 0.5) {
      const outwardSign = branchDy < 0 ? -1 : 1;
      const firstSide = segment.ny * outwardSign > 0 ? 1 : -1;
      sides = [firstSide, -firstSide];
    }
    for (let offset = initialOffset; offset <= maxOffset; offset += offsetStep) {
      for (const side of sides) {
        const point = { x: midpoint.x + segment.nx * offset * side, y: midpoint.y + segment.ny * offset * side };
        const bounds = labelBounds(point, metrics);
        if (isClear(bounds)) return { ...point, bounds, strategy: 'offset', segmentIndex: segment.index };
      }
    }
  }

  const point = edgeLabelPoint(points);
  return { ...point, bounds: labelBounds(point, metrics), strategy: 'fallback', segmentIndex: -1 };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function uiIconElement(registry, id, className = 'nova-icon nova-icon-sm') {
  const host = el('span', className);
  host.dataset.icon = id;
  const iconNode = createIconElement(registry.resolve(id, null), { className: 'nova-icon-svg' });
  if (iconNode) host.appendChild(iconNode);
  return host;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  }
  return node;
}

function linearPath(points) {
  if (!points.length) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function routePathData(points, routeStyle = 'rounded', cornerRadius = 14) {
  if (routeStyle === 'straight') return linearPath(points);
  if (routeStyle === 'smooth') return smoothPath(points, Math.max(24, cornerRadius * 1.7));
  return roundedPath(points, cornerRadius);
}

function nodeAccessibleLabel(title, subtitle) {
  return subtitle === null || subtitle === '' ? title : `${title}\n${subtitle}`;
}

function applyNodeGeometry(shape, geometry) {
  shape.classList.add('mb-node-scaled-shape');
  shape.style.width = `${geometry.outline.width}px`;
  shape.style.height = `${geometry.outline.height}px`;
  shape.style.setProperty('--mb-node-shape-scale', String(geometry.scale));
  shape.style.setProperty('--mb-node-shape-rotation', `${geometry.outline.rotation}rad`);
  // CSS may quantize a 1.7px border to 1.5px; keep the document fold inside the outer outline.
  if (geometry.kind === 'data') shape.style.clipPath = `inset(0 round ${geometry.outline.radiusX}px)`;
}

function geometryLabel(node, geometry) {
  const label = el('div', 'mb-node-floating-label', node.name);
  if (geometry) {
    label.style.left = `${geometry.label.x - node.x}px`;
    label.style.top = `${geometry.label.y - node.y}px`;
    label.style.lineHeight = `${geometry.label.lineHeight}px`;
  }
  return label;
}

function runtimeStatusIconId(presentation) {
  if (presentation?.status === 'rejected') return 'ui.statusRejected';
  if (presentation?.status === 'completed') return 'ui.statusCompleted';
  if (presentation?.status === 'active') return 'ui.statusActive';
  if (presentation?.status === 'failed') return 'ui.statusFailed';
  if (['skipped', 'cancelled'].includes(presentation?.status)) return 'ui.statusSkipped';
  return 'ui.statusIdle';
}

function edgeLabelPoint(points) {
  if (!points.length) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];
  let best = null;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!best || len > best.len) best = { len, a, b };
  }
  return { x: (best.a.x + best.b.x) / 2, y: (best.a.y + best.b.y) / 2 };
}

const ACTIVITY_MARKER_TITLE_KEYS = Object.freeze({
  'marker.loop': 'canvas.activityMarkers.loop',
  'marker.multiInstance.parallel': 'canvas.activityMarkers.multiInstanceParallel',
  'marker.multiInstance.sequential': 'canvas.activityMarkers.multiInstanceSequential',
  'marker.compensation': 'canvas.activityMarkers.compensation',
  'marker.subProcess': 'canvas.activityMarkers.subProcess',
  'marker.adHoc': 'canvas.activityMarkers.adHoc',
});

function addActivityMarkers(nodeEl, visual, registry, i18n = null) {
  if (!visual.activityMarkerIds.length) return;
  const wrap = el('div', 'mb-activity-markers');
  wrap.dataset.activityMarkers = 'true';
  wrap.setAttribute('aria-hidden', 'true');
  visual.activityMarkerIds.forEach((markerId) => {
    const marker = el('span', 'mb-activity-marker');
    marker.dataset.markerId = markerId;
    const titleKey = ACTIVITY_MARKER_TITLE_KEYS[markerId];
    if (titleKey && i18n) marker.title = i18n.t(titleKey);
    const iconNode = createIconElement(registry.resolve(markerId, null), { className: 'mb-activity-marker-icon' });
    if (iconNode) marker.appendChild(iconNode);
    wrap.appendChild(marker);
  });
  nodeEl.appendChild(wrap);
}

function polylineMidpoint(points) {
  if (!points?.length) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];
  let total = 0;
  const segments = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push({ a, b, len });
    total += len;
  }
  if (total < 0.01) return points[0];
  let remaining = total / 2;
  for (const segment of segments) {
    if (remaining <= segment.len || segment === segments[segments.length - 1]) {
      const ratio = segment.len > 0.01 ? remaining / segment.len : 0.5;
      return {
        x: segment.a.x + (segment.b.x - segment.a.x) * ratio,
        y: segment.a.y + (segment.b.y - segment.a.y) * ratio,
      };
    }
    remaining -= segment.len;
  }
  return edgeLabelPoint(points);
}

export class DiagramRenderer {
  constructor(container, options = {}) {
    if (!container) throw new Error('DiagramRenderer requires a container element.');
    this.container = container;
    this.options = options;
    this.themeController = options.themeController || new ThemeController({ root: container, theme: options.theme, onChange: options.onThemeChange });
    this._ownsThemeController = !options.themeController;
    if (options.i18n) {
      this.i18n = resolveI18n(options.i18n);
      this._ownsI18n = false;
    } else {
      this.i18n = createI18n({ locale: options.locale, messages: options.messages });
      this._ownsI18n = true;
    }
    this.iconRegistry = options.iconRegistry || createDefaultIconRegistry();
    this._nodeContentCleanups = [];
    this.model = options.model || { nodes: [], edges: [] };
    this.mode = options.mode || 'design';
    this.readOnly = Boolean(options.readOnly);
    this.paletteRegistry = options.paletteRegistry || null;
    this.runtime = options.runtime || null;
    this.runtimePresentation = null;
    this.selection = null;
    this.interactionMode = options.interactionMode || 'select';
    this.connectingSource = null;
    this.boundaryDropTargetId = null;
    this.quickMenuNodeId = null;
    this.quickMenuEdgeId = null;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._isPanning = false;
    this._panStart = null;
    this._isMarquee = false;
    this._spacePressed = false;
    this.alignmentGuides = [];
    this.svgExportOptions = options.svgExport || {};
    this._svgExportPreview = null;
    this._buildDom();
    this._offI18n = options.autoSyncI18n !== false && typeof this.i18n.subscribe === 'function'
      ? this.i18n.subscribe(() => {
        this._syncEmptyStateText();
        this.render();
      })
      : null;
    this.render();
  }

  _t(key, params) {
    return this.i18n.t(key, params);
  }

  _syncEmptyStateText() {
    if (this._emptyStateTitle) this._emptyStateTitle.textContent = this._t('canvas.emptySubProcessTitle');
    if (this._emptyStateHint) this._emptyStateHint.textContent = this._t('canvas.emptySubProcessHint');
  }

  _buildDom() {
    this.container.innerHTML = '';
    this.container.classList.add('mb-diagram-host');

    this.viewport = el('div', 'mb-diagram-viewport');
    this.viewport.dataset.interactionMode = this.interactionMode;
    this.marquee = el('div', 'mb-selection-marquee');
    this.marquee.hidden = true;
    this.world = el('div', 'mb-diagram-world');
    this.edgeSvg = svgEl('svg', { class: 'mb-edge-layer' });
    this.runtimeTransitionSvg = svgEl('svg', { class: 'mb-runtime-transition-layer' });
    this.guideSvg = svgEl('svg', { class: 'mb-guide-layer' });
    this.nodeLayer = el('div', 'mb-node-layer');
    this.edgeLabelSvg = svgEl('svg', { class: 'mb-edge-label-layer' });

    const defs = svgEl('defs');
    const markers = [
      ['arrow', 'var(--mb-edge)'],
      ['arrow-completed', 'var(--mb-success)'],
      ['arrow-active', 'var(--mb-primary)'],
      ['arrow-failed', 'var(--mb-danger)'],
    ];
    for (const [id] of markers) {
      for (const docked of [false, true]) {
        const marker = svgEl('marker', { id: `${id}${docked ? '-docked' : ''}`, viewBox: '0 0 10 10', refX: docked ? '10' : '8.5', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse', markerUnits: 'strokeWidth' });
        marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: 'context-stroke' }));
        defs.appendChild(marker);
      }
    }
    const defaultStartMarker = svgEl('marker', {
      id: 'edge-start-default',
      viewBox: '0 0 24 14',
      refX: '0',
      refY: '7',
      markerWidth: '24',
      markerHeight: '14',
      orient: 'auto',
      markerUnits: 'userSpaceOnUse',
    });
    defaultStartMarker.appendChild(svgEl('path', {
      d: 'M 15.5 11 L 19.5 3',
      fill: 'none',
      stroke: 'context-stroke',
      'stroke-width': '1.7',
      'stroke-linecap': 'round',
    }));
    defs.appendChild(defaultStartMarker);

    const conditionStartMarker = svgEl('marker', {
      id: 'edge-start-condition',
      viewBox: '0 0 24 14',
      refX: '0',
      refY: '7',
      markerWidth: '24',
      markerHeight: '14',
      orient: 'auto',
      markerUnits: 'userSpaceOnUse',
    });
    conditionStartMarker.appendChild(svgEl('path', {
      d: 'M 3 7 L 7.5 3.6 L 12 7 L 7.5 10.4 Z',
      fill: 'var(--nova-color-surface, #ffffff)',
      stroke: 'context-stroke',
      'stroke-width': '1.5',
      'stroke-linejoin': 'round',
    }));
    defs.appendChild(conditionStartMarker);
    this.edgeSvg.appendChild(defs);

    const runtimeDefs = svgEl('defs');
    for (const id of ['runtime-arrow-forward', 'runtime-arrow-reject', 'runtime-arrow-return', 'runtime-arrow-skip']) {
      for (const docked of [false, true]) {
        const marker = svgEl('marker', { id: `${id}${docked ? '-docked' : ''}`, viewBox: '0 0 10 10', refX: docked ? '10' : '8.5', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse', markerUnits: 'strokeWidth' });
        marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: 'context-stroke' }));
        runtimeDefs.appendChild(marker);
      }
    }
    this.runtimeTransitionSvg.appendChild(runtimeDefs);

    this.world.append(this.edgeSvg, this.runtimeTransitionSvg, this.guideSvg, this.nodeLayer, this.edgeLabelSvg);
    this.viewport.append(this.world, this.marquee);
    this.emptyState = el('div', 'mb-scope-empty');
    this.emptyState.hidden = true;
    this._emptyStateTitle = el('strong', '', this._t('canvas.emptySubProcessTitle'));
    this._emptyStateHint = el('span', '', this._t('canvas.emptySubProcessHint'));
    this.emptyState.append(this._emptyStateTitle, this._emptyStateHint);
    this.container.append(this.viewport, this.emptyState);

    this.viewport.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const rect = this.viewport.getBoundingClientRect();
        const sx = event.clientX - rect.left;
        const sy = event.clientY - rect.top;
        const before = this.screenToWorld(event.clientX, event.clientY);
        const factor = event.deltaY < 0 ? 1.1 : 0.9;
        this.zoom = quantizeZoom(this.zoom * factor);
        this.pan.x = sx - before.x * this.zoom;
        this.pan.y = sy - before.y * this.zoom;
        this._applyTransform();
        this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
      } else {
        this.pan.x -= event.deltaX;
        this.pan.y -= event.deltaY;
        this._applyTransform();
        this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
      }
    }, { passive: false });

    this.viewport.addEventListener('pointerdown', (event) => {
      const target = event.target;
      if (target.closest?.('button,input,textarea,select,.mb-quick-menu,.mb-edge-bend,.mb-edge-label-editor,.mb-edge-insert-btn')) return;
      const elementTarget = target.closest?.('.mb-node') || target.closest?.('.mb-edge-hit') || target.closest?.('.mb-edge-label-group');
      if (elementTarget && this.interactionMode !== 'pan') return;
      if (event.button !== 0 && event.button !== 1) return;
      this.quickMenuNodeId = null;
      this.quickMenuEdgeId = null;
      const canvasLeftPan = event.button === 0 && (this.mode !== 'design' || this.interactionMode === 'select');
      const panGesture = event.button === 1 || (event.button === 0 && (this._spacePressed || this.interactionMode === 'pan')) || canvasLeftPan;
      const marqueeGesture = event.button === 0 && this.interactionMode === 'marquee' && !panGesture;
      // Single-select and read-only modes treat a plain left press on empty
      // canvas as a pan candidate so a click can still select the process or
      // clear Viewer selection. Dragging starts after the 5px intent threshold.
      this._isPanning = panGesture && !canvasLeftPan;
      this._isMarquee = false;
      this._panStart = {
        clientX: event.clientX,
        clientY: event.clientY,
        x: this.pan.x,
        y: this.pan.y,
        pointerId: event.pointerId,
        button: event.button,
        kind: canvasLeftPan ? 'pan-candidate' : panGesture ? 'pan' : marqueeGesture ? 'marquee' : 'click',
        mode: event.ctrlKey || event.metaKey ? 'toggle' : event.shiftKey ? 'add' : 'replace',
        moved: false,
      };
      if (this._isPanning) {
        this.viewport.setPointerCapture?.(event.pointerId);
        this.viewport.classList.add('is-panning');
      }
    });

    this.viewport.addEventListener('pointermove', (event) => {
      if (!this._panStart) return;
      const dx = event.clientX - this._panStart.clientX;
      const dy = event.clientY - this._panStart.clientY;
      if (this._panStart.kind === 'click') {
        if (Math.hypot(dx, dy) >= 5) this._panStart.moved = true;
        return;
      }
      if (this._panStart.kind === 'pan-candidate') {
        if (Math.hypot(dx, dy) < 5) return;
        this._panStart.kind = 'pan';
      }
      if (this._panStart.kind === 'marquee') {
        if (!this._isMarquee && Math.hypot(dx, dy) < 5) return;
        if (!this._isMarquee) {
          this._isMarquee = true;
          this.viewport.setPointerCapture?.(event.pointerId);
          this.viewport.classList.add('is-selecting');
          this.marquee.hidden = false;
        }
        const rect = this.viewport.getBoundingClientRect();
        const left = Math.min(this._panStart.clientX, event.clientX) - rect.left;
        const top = Math.min(this._panStart.clientY, event.clientY) - rect.top;
        this.marquee.style.left = `${left}px`;
        this.marquee.style.top = `${top}px`;
        this.marquee.style.width = `${Math.abs(dx)}px`;
        this.marquee.style.height = `${Math.abs(dy)}px`;
        return;
      }
      if (!this._isPanning) {
        this._isPanning = true;
        this.viewport.setPointerCapture?.(event.pointerId);
        this.viewport.classList.add('is-panning');
      }
      this.pan.x = this._panStart.x + dx;
      this.pan.y = this._panStart.y + dy;
      this._applyTransform();
      this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
    });

    const finishPan = (event) => {
      if (!this._panStart) return;
      const start = this._panStart;
      const wasPanning = this._isPanning;
      const wasMarquee = this._isMarquee;
      const wasLeftButton = start.button === 0;
      const pointerId = start.pointerId;
      this._isPanning = false;
      this._isMarquee = false;
      this._panStart = null;
      if (this.viewport.hasPointerCapture?.(pointerId)) this.viewport.releasePointerCapture?.(pointerId);
      this.viewport.classList.remove('is-panning');
      this.viewport.classList.remove('is-selecting');
      this.marquee.hidden = true;
      if (event.type === 'pointercancel') return;
      if (wasMarquee) {
        const from = this.screenToWorld(start.clientX, start.clientY);
        const to = this.screenToWorld(event.clientX, event.clientY);
        this.options.onMarqueeSelect?.({ x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }, { mode: start.mode, event });
      } else if (!wasPanning && wasLeftButton && !start.moved) this.options.onCanvasClick?.(event);
    };

    this.viewport.addEventListener('pointerup', finishPan);
    this.viewport.addEventListener('pointercancel', finishPan);
  }

  _applyTransform() {
    // Keep the compositor translation aligned to physical pixels. Fractional
    // pan values plus a transformed HTML layer are a common source of soft
    // text and 1px borders, especially after fit-to-view.
    const dpr = typeof window === 'undefined' ? 1 : (window.devicePixelRatio || 1);
    this.pan.x = Math.round(this.pan.x * dpr) / dpr;
    this.pan.y = Math.round(this.pan.y * dpr) / dpr;
    this.world.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})`;
    this.viewport.classList.toggle('is-low-detail', this.zoom < 0.7);
    this.viewport.classList.toggle('is-overview', this.zoom < 0.6);

    // The grid belongs to world coordinates as well. Moving/scaling its pattern
    // with the viewport makes the canvas feel genuinely unbounded instead of
    // exposing a stationary background behind a finite diagram surface.
    const showGrid = this.model.settings?.showGrid !== false;
    this.viewport.classList.toggle('is-grid-hidden', !showGrid);
    const baseGrid = this.model.settings?.gridSize || 16;
    const scaledGrid = Math.max(4, baseGrid * this.zoom);
    const mod = (value, size) => ((value % size) + size) % size;
    this.viewport.style.backgroundSize = `${scaledGrid}px ${scaledGrid}px`;
    this.viewport.style.backgroundPosition = `${mod(this.pan.x, scaledGrid)}px ${mod(this.pan.y, scaledGrid)}px`;
  }

  setSpacePressed(active) {
    this._spacePressed = Boolean(active);
    this.viewport.classList.toggle('is-pan-ready', this._spacePressed);
  }

  setInteractionMode(mode) {
    if (!['select', 'marquee', 'pan'].includes(mode)) return false;
    this.interactionMode = mode;
    this.viewport.dataset.interactionMode = mode;
    this.render();
    return true;
  }

  _visibleWorldBounds() {
    const rect = this.viewport.getBoundingClientRect();
    return {
      left: -this.pan.x / this.zoom,
      top: -this.pan.y / this.zoom,
      right: (rect.width - this.pan.x) / this.zoom,
      bottom: (rect.height - this.pan.y) / this.zoom,
    };
  }

  _syncSceneBounds() {
    this.sceneBounds = computeSceneBounds(this.model, this._visibleWorldBounds());
    const bounds = this.sceneBounds;
    for (const layer of [this.edgeSvg, this.runtimeTransitionSvg, this.guideSvg, this.edgeLabelSvg]) {
      layer.style.left = `${bounds.left}px`;
      layer.style.top = `${bounds.top}px`;
      layer.style.width = `${bounds.width}px`;
      layer.style.height = `${bounds.height}px`;
      layer.setAttribute('width', String(bounds.width));
      layer.setAttribute('height', String(bounds.height));
      layer.setAttribute('viewBox', `${bounds.left} ${bounds.top} ${bounds.width} ${bounds.height}`);
    }
  }

  screenToWorld(clientX, clientY) {
    const rect = this.viewport.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.pan.x) / this.zoom,
      y: (clientY - rect.top - this.pan.y) / this.zoom,
    };
  }

  openQuickMenu(nodeId) {
    if (this.mode !== 'design' || this.readOnly || !this.model.nodes.some((node) => node.id === nodeId)) return false;
    this.quickMenuEdgeId = null;
    this.quickMenuNodeId = nodeId;
    this.render();
    return true;
  }

  openEdgeInsertMenu(edgeId) {
    if (this.mode !== 'design' || this.readOnly || !this.model.edges.some((edge) => edge.id === edgeId && (edge.type || 'sequenceFlow') === 'sequenceFlow')) return false;
    this.quickMenuNodeId = null;
    this.quickMenuEdgeId = edgeId;
    this.render();
    return true;
  }

  editEdgeName(edgeId) {
    if (this.mode !== 'design' || this.readOnly) return false;
    const edge = this.model.edges.find((candidate) => candidate.id === edgeId);
    if (!edge) return false;
    this._beginEdgeLabelEdit(edge, edgeLabelPoint(edgeWaypoints(this.model, edge)));
    return true;
  }

  closeTransientOverlays() {
    const hadQuickMenu = Boolean(this.quickMenuNodeId || this.quickMenuEdgeId || this.nodeLayer?.querySelector?.('.mb-quick-menu'));
    this.quickMenuNodeId = null;
    this.quickMenuEdgeId = null;
    this.nodeLayer?.querySelectorAll?.('.mb-quick-menu').forEach((node) => node.remove());
    this.edgeLabelSvg?.querySelectorAll?.('.mb-edge-label-editor').forEach((node) => node.remove());
    return hadQuickMenu;
  }

  setReadOnly(readOnly) {
    const next = Boolean(readOnly);
    if (this.readOnly === next) return;
    this.readOnly = next;
    if (next) {
      this.connectingSource = null;
      this.quickMenuNodeId = null;
      this.quickMenuEdgeId = null;
      this.container.classList.remove('is-connecting');
    }
    this.render();
  }

  setPaletteRegistry(registry) {
    this.paletteRegistry = registry || null;
    if (this.mode === 'design' && !this.readOnly && (this.quickMenuNodeId || this.quickMenuEdgeId)) {
      this.nodeLayer?.querySelectorAll?.('.mb-quick-menu').forEach((node) => node.remove());
      this._renderQuickMenu();
    }
  }

  setElementBadges(badges) {
    this.options.elementBadges = badges || null;
    this.refreshPresentation();
  }

  setAlignmentGuides(guides = []) { this.alignmentGuides = guides; }
  setBoundaryDropTarget(nodeId = null) {
    const next = nodeId || null;
    if (this.boundaryDropTargetId === next) return;
    this.boundaryDropTargetId = next;
    this.nodeLayer?.querySelectorAll?.('.mb-node[data-node-id]').forEach((nodeEl) => {
      nodeEl.classList.toggle('is-boundary-drop-target', Boolean(next) && nodeEl.dataset.nodeId === next);
    });
  }
  setModel(model) { this.model = model; this.render(); }
  setMode(mode) { this.mode = mode; this.render(); }
  setRuntime(runtime) { this.runtime = runtime; this.render(); }
  refreshPresentation() {
    const nodeElements = new Map(
      [...this.nodeLayer.querySelectorAll('.mb-node[data-node-id]')]
        .map((nodeEl) => [nodeEl.dataset.nodeId, nodeEl]),
    );
    if (this.mode !== 'instance') {
      const subtitles = this._resolveDefinitionSubtitles();
      const updates = [];
      for (const node of this.model.nodes) {
        if (!subtitles.has(node.id)) continue;
        const nodeEl = nodeElements.get(node.id);
        if (!nodeEl || nodeEl.dataset.nodePresentation !== 'standard') continue;
        const definition = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
        updates.push({ nodeEl, node, definition, subtitle: subtitles.get(node.id) });
      }
      updates.forEach((update) => this._applyDefinitionPresentation(update));
    }
    const decorations = this._resolveNodeDecorationsMap();
    for (const node of this.model.nodes) {
      const nodeEl = nodeElements.get(node.id);
      if (!nodeEl) continue;
      this._applyNodeDecorations(nodeEl, decorations.get(node.id) || { badges: [], ringTone: null });
    }
    this._renderEdges();
  }
  setSelection(selection) {
    this.selection = selection;
    if (selection?.kind !== 'node' || selection.id !== this.quickMenuNodeId) this.quickMenuNodeId = null;
    if (selection?.kind !== 'edge' || selection.id !== this.quickMenuEdgeId) this.quickMenuEdgeId = null;
    this.render();
  }
  setConnectingSource(nodeId) {
    this.connectingSource = nodeId;
    this.container.classList.toggle('is-connecting', Boolean(nodeId));
    this.render();
  }
  getViewportState() { return { zoom: this.zoom, pan: { ...this.pan } }; }
  setViewportState(state) {
    if (!state) return false;
    this.zoom = quantizeZoom(state.zoom || 1);
    this.pan = { x: Number(state.pan?.x || 0), y: Number(state.pan?.y || 0) };
    this._applyTransform();
    this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
    return true;
  }
  destroy() {
    this._offI18n?.();
    this._offI18n = null;
    this._svgExportPreview?.close?.({ immediate: true });
    this._svgExportPreview = null;
    this._nodeContentCleanups.splice(0).forEach((cleanup) => cleanup?.());
    this.container.innerHTML = '';
    this.container.classList.remove('mb-diagram-host', 'is-connecting');
    if (this._ownsThemeController) this.themeController.destroy();
  }

  setLocale(locale, messages) {
    if (!this._ownsI18n) {
      this._offI18n?.();
      this.i18n = createI18n({ locale: locale ?? this.i18n.locale, messages });
      this._ownsI18n = true;
      this._offI18n = this.i18n.subscribe(() => {
        this._syncEmptyStateText();
        this.render();
      });
      this._syncEmptyStateText();
      this.render();
      return this.i18n.getState();
    }
    return this.i18n.setLocale(locale, messages);
  }
  getLocale() { return this.i18n.locale; }

  setTheme(theme) { return this.themeController.setTheme(theme); }
  setThemeMode(mode) { return this.themeController.setMode(mode); }
  getThemeState() { return this.themeController.getState(); }

  exportSvg(options = {}) {
    const starterOptions = this._starterOptions();
    return exportDiagramSvg({
      document: this.container.ownerDocument,
      root: this.container,
      model: this.model,
      visualModel: this.options.getVisualModel?.() || this.options.visualModel || this.model,
      runtime: this.runtime,
      runtimePresentation: this.runtimePresentation,
      runtimeAppearance: this.options.runtimeAppearance,
      themeController: this.themeController,
      iconRegistry: this.iconRegistry,
      nodeRenderers: options.nodeRenderers || this.svgExportOptions.nodeRenderers,
      htmlNodeRenderers: this.options.nodeRenderers,
      htmlNodeRenderer: this.options.nodeRenderer,
      nodeSubtitleResolver: this.options.nodeSubtitleResolver,
      edgeLabelResolver: this.options.edgeLabelResolver,
      nodeDecorationResolver: this.options.nodeDecorationResolver,
      elementBadges: this.options.elementBadges,
      starterTaskEnabled: starterOptions.enabled,
      detectStarterFromTopology: starterOptions.detectFromTopology,
      mode: this.mode,
      label: options.label || this.svgExportOptions.label,
      i18n: this.i18n,
    }, { ...this.svgExportOptions, ...options });
  }

  openSvgExportPreview(options = {}) {
    if (this._svgExportPreview && !this._svgExportPreview.closed) {
      this._svgExportPreview.focus();
      return this._svgExportPreview;
    }
    this._svgExportPreview = openSvgExportPreview({
      container: this.container,
      title: options.previewTitle || this._t('exportSvg.preview.defaultTitle'),
      initialTheme: options.theme || 'current',
      i18n: this.i18n,
      createArtifact: (previewOptions) => this.exportSvg({ ...options, ...previewOptions }),
      onClose: () => { this._svgExportPreview = null; },
      onDownload: options.onDownload,
    });
    return this._svgExportPreview;
  }

  zoomBy(delta) {
    const rect = this.viewport.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const before = this.screenToWorld(cx, cy);
    this.zoom = quantizeZoom(this.zoom * delta);
    this.pan.x = rect.width / 2 - before.x * this.zoom;
    this.pan.y = rect.height / 2 - before.y * this.zoom;
    this._applyTransform();
    this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
  }

  fitView(padding = 90, options = {}) {
    if (!this.model.nodes.length) {
      this.zoom = 1;
      this.pan = { x: 0, y: 0 };
      this._applyTransform();
      this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
      return;
    }
    const visible = this.model.nodes.filter((n) => !['group'].includes(n.type));
    const minX = Math.min(...visible.map((n) => n.x));
    const minY = Math.min(...visible.map((n) => n.y));
    const maxX = Math.max(...visible.map((n) => n.x + n.width));
    const maxY = Math.max(...visible.map((n) => n.y + n.height));
    const boundsW = maxX - minX || 1;
    const boundsH = maxY - minY || 1;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const maxZoom = options.maxZoom ?? 1.15;
    const minZoom = options.minZoom ?? ZOOM_LIMITS.min;
    const rawZoom = Math.min((rect.width - padding * 2) / boundsW, (rect.height - padding * 2) / boundsH, maxZoom);
    let nextZoom = clamp(rawZoom, minZoom, maxZoom);
    if (options.snapZoom !== false) nextZoom = quantizeZoom(nextZoom, options.zoomStep ?? 0.05);
    this.zoom = clamp(nextZoom, minZoom, maxZoom);

    const renderedW = boundsW * this.zoom;
    const renderedH = boundsH * this.zoom;
    const contentTooWide = renderedW > rect.width - padding * 2;
    const contentTooTall = renderedH > rect.height - padding * 2;
    this.pan.x = options.alignX === 'start' && contentTooWide
      ? padding - minX * this.zoom
      : (rect.width - renderedW) / 2 - minX * this.zoom;
    this.pan.y = options.alignY === 'start' && contentTooTall
      ? padding - minY * this.zoom
      : (rect.height - renderedH) / 2 - minY * this.zoom;
    this._applyTransform();
    this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
  }

  fitReadable(padding = 72) {
    // Designer should not automatically shrink a wide process to 40–60%.
    // At that scale transformed HTML text becomes physically tiny and looks
    // blurred. Keep a readable floor and let the user pan horizontally.
    this.fitView(padding, { minZoom: 0.85, maxZoom: 1, alignX: 'start', snapZoom: true });
  }

  actualSize(padding = 72) {
    if (!this.model.nodes.length) return;
    const visible = this.model.nodes.filter((n) => !['group'].includes(n.type));
    const minX = Math.min(...visible.map((n) => n.x));
    const minY = Math.min(...visible.map((n) => n.y));
    const maxX = Math.max(...visible.map((n) => n.x + n.width));
    const maxY = Math.max(...visible.map((n) => n.y + n.height));
    const boundsW = maxX - minX || 1;
    const boundsH = maxY - minY || 1;
    const rect = this.viewport.getBoundingClientRect();
    this.zoom = 1;
    this.pan.x = boundsW > rect.width - padding * 2
      ? padding - minX
      : (rect.width - boundsW) / 2 - minX;
    this.pan.y = boundsH > rect.height - padding * 2
      ? padding - minY
      : (rect.height - boundsH) / 2 - minY;
    this._applyTransform();
    this.options.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
  }

  render() {
    const presenter = this.options.runtimePresenter || ((context) => createRuntimePresentation(context));
    this.runtimePresentation = this.runtime
      ? presenter({ model: this.model, runtime: this.runtime, appearance: this.options.runtimeAppearance, i18n: this.i18n })
      : createRuntimePresentation({ model: this.model, runtime: null, appearance: this.options.runtimeAppearance, i18n: this.i18n });
    const subtitles = this._resolveDefinitionSubtitles();
    this._nodeGeometries = new Map(this.model.nodes.map((node) => [node.id, resolveNodeGeometry(node, NODE_DEFINITIONS[node.type])]));
    this._syncSceneBounds();
    this._renderEdges();
    this._renderRuntimeTransitions();
    this._renderGuides();
    this._renderNodes(subtitles);
    this._applyTransform();
    this._syncEmptyStateText();
    this.container.dataset.mode = this.mode;
    this.container.dataset.readonly = this.readOnly ? 'true' : 'false';
    this.container.classList.toggle('is-readonly', this.readOnly);
    if (this.emptyState) this.emptyState.hidden = this.model.nodes.length > 0 || !this.options.showEmptyState;
  }

  _resolveNodeDecorationsMap() {
    const decorations = new Map();
    for (const node of this.model.nodes) {
      const definition = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
      decorations.set(node.id, resolveNodeDecorations({
        node,
        definition,
        model: this.model,
        mode: this.mode,
        surface: 'canvas',
        resolver: this.options.nodeDecorationResolver,
        elementBadges: this.options.elementBadges,
      }));
    }
    return decorations;
  }

  _applyNodeDecorations(nodeEl, decoration) {
    Array.from(nodeEl.children || [])
      .filter((item) => item.classList?.contains?.('mb-node-decorations'))
      .forEach((item) => item.remove());
    if (decoration?.ringTone) nodeEl.dataset.decorationRingTone = decoration.ringTone;
    else delete nodeEl.dataset.decorationRingTone;
    const badges = decoration?.badges || [];
    if (!badges.length) return;
    const byPlacement = new Map();
    for (const badge of badges) {
      const list = byPlacement.get(badge.placement) || [];
      list.push(badge);
      byPlacement.set(badge.placement, list);
    }
    for (const [placement, list] of byPlacement.entries()) {
      const cluster = el('div', `mb-node-decorations mb-decoration-${placement}`);
      cluster.dataset.decorationPlacement = placement;
      for (const badge of list) {
        const badgeEl = el('span', `mb-node-badge mb-badge-${badge.kind} tone-${badge.tone}`);
        badgeEl.dataset.badgeId = badge.id;
        badgeEl.dataset.badgeKind = badge.kind;
        badgeEl.dataset.badgeTone = badge.tone;
        badgeEl.dataset.badgePlacement = placement;
        if (badge.title) {
          badgeEl.title = badge.title;
          badgeEl.setAttribute('aria-label', badge.title);
        }
        if (badge.iconId) {
          const iconNode = createIconElement(this.iconRegistry.resolve(badge.iconId, null), { className: 'mb-node-badge-icon' });
          if (iconNode) badgeEl.appendChild(iconNode);
        }
        if (badge.kind !== 'dot' && badge.kind !== 'icon' && badge.text) {
          badgeEl.appendChild(el('span', 'mb-node-badge-text', badge.text));
        }
        cluster.appendChild(badgeEl);
      }
      nodeEl.appendChild(cluster);
    }
  }

  _starterOptions() {
    const starterConfig = this.options.studio?.getState?.().starterTask;
    return {
      enabled: starterConfig?.enabled ?? (this.options.starterTaskEnabled !== false),
      detectFromTopology: starterConfig?.detectFromTopology ?? (this.options.detectStarterFromTopology !== false),
    };
  }

  _resolveDefinitionSubtitles() {
    const subtitles = new Map();
    if (this.mode === 'instance') return subtitles;
    const mode = this.mode === 'viewer' ? 'viewer' : 'design';
    const visualModel = this.options.getVisualModel?.() || this.options.visualModel || this.model;
    const starterOptions = this._starterOptions();
    for (const node of this.model.nodes) {
      const definition = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
      if (!supportsNodeSubtitle(definition)) continue;
      const renderers = this.options.nodeRenderers || {};
      if (typeof (renderers[node.type] || renderers[definition.kind] || this.options.nodeRenderer) === 'function') continue;
      subtitles.set(node.id, resolveNodeSubtitle({
        node,
        definition,
        model: visualModel,
        mode,
        surface: 'canvas',
        resolver: this.options.nodeSubtitleResolver,
        i18n: this.i18n,
        detectFromTopology: starterOptions.detectFromTopology,
        starterEnabled: starterOptions.enabled,
      }));
    }
    return subtitles;
  }

  _renderGuides() {
    this.guideSvg.replaceChildren();
    if (this.model.settings?.alignmentGuides === false) return;
    const bounds = this.sceneBounds || computeSceneBounds(this.model);
    for (const guide of this.alignmentGuides || []) {
      const attrs = guide.orientation === 'vertical'
        ? { x1: guide.position, y1: bounds.top, x2: guide.position, y2: bounds.bottom }
        : { x1: bounds.left, y1: guide.position, x2: bounds.right, y2: guide.position };
      this.guideSvg.appendChild(svgEl('line', { ...attrs, class: `mb-alignment-guide kind-${guide.kind || 'center'}` }));
    }
  }

  _renderRuntimeTransitions() {
    const defs = this.runtimeTransitionSvg.querySelector('defs');
    this.runtimeTransitionSvg.replaceChildren(defs);
    if (this.mode !== 'instance') return;
    const transitions = this.runtimePresentation.getTransitions()
      .filter((item) => ['reject', 'return'].includes(item.type) && item.visible)
      .sort((a, b) => String(a.occurredAt || '').localeCompare(String(b.occurredAt || '')) || String(a.id).localeCompare(String(b.id)));
    const occupiedRuntimeRoutes = [];
    const labelObstacles = (this._edgeLabelObstacles || []).map((bounds) => ({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    }));
    transitions.forEach((transition) => {
      const metrics = edgeLabelMetrics(transition.label, { maxWidth: 176 });
      const route = routeRuntimeTransition(this.model, transition, {
        occupiedRoutes: occupiedRuntimeRoutes,
        obstacles: labelObstacles,
        labelSize: { width: metrics.width, height: metrics.height },
      });
      if (!route) return;
      const display = resolvePresentationWaypoints(route.points, this._nodeGeometries.get(transition.sourceElementId), this._nodeGeometries.get(transition.targetElementId));
      const points = display.points;
      occupiedRuntimeRoutes.push(route.points);
      labelObstacles.push({
        x: route.labelPoint.x - metrics.width / 2,
        y: route.labelPoint.y - metrics.height / 2,
        width: metrics.width,
        height: metrics.height,
      });
      const group = svgEl('g', {
        class: `mb-runtime-transition type-${transition.type} ${transition.latest ? 'is-latest' : 'is-history'}`,
        'data-transition-id': transition.id,
        role: 'button',
        tabindex: '0',
        'aria-label': transition.operator
          ? this._t('canvas.runtimeTransitionAriaWithOperator', { label: transition.label, operator: transition.operator })
          : this._t('canvas.runtimeTransitionAria', { label: transition.label }),
      });
      applyRuntimeTone(group, this.options.runtimeAppearance?.resolveTransition(transition).tone);
      const corner = this.model.settings?.cornerRadius ?? 14;
      const routeStyle = this.model.settings?.edgeStyle || 'rounded';
      const pathData = routePathData(points, routeStyle, corner);
      group.appendChild(svgEl('path', {
        d: pathData,
        class: 'mb-runtime-transition-hit',
        fill: 'none',
      }));
      group.appendChild(svgEl('path', {
        d: pathData,
        class: 'mb-runtime-transition-path',
        fill: 'none',
        'marker-end': `url(#runtime-arrow-${transition.type}${display.targetDocked ? '-docked' : ''})`,
      }));
      const labelX = route.labelPoint.x;
      const labelY = route.labelPoint.y;
      const label = svgEl('g', { class: 'mb-runtime-transition-label', transform: `translate(${labelX - metrics.width / 2} ${labelY - metrics.height / 2})` });
      label.append(
        svgEl('rect', { x: 0, y: 0, width: metrics.width, height: metrics.height, rx: metrics.radius, ry: metrics.radius }),
        svgEl('text', { x: metrics.width / 2, y: metrics.paddingY + metrics.lineHeight * 0.74, 'text-anchor': 'middle' }),
      );
      label.querySelector('text').textContent = transition.label;
      group.appendChild(label);
      group.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onRuntimeTransitionClick?.(transition, event);
      });
      group.addEventListener('keydown', (event) => {
        if (!['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        this.options.onRuntimeTransitionClick?.(transition, event);
      });
      this.runtimeTransitionSvg.appendChild(group);
    });
  }

  _renderEdges() {
    const defs = this.edgeSvg.querySelector('defs');
    this.edgeSvg.replaceChildren(defs);
    this.edgeLabelSvg.replaceChildren();
    const nodeObstacles = this.model.nodes.flatMap((node) => {
      const boxes = [{
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
      }];
      const labelBox = floatingNodeLabelBounds(node, this._nodeGeometries.get(node.id));
      if (labelBox) boxes.push(labelBox);
      return boxes;
    });
    const labelObstacles = [];
    const renderedEdgeGroups = [];
    const bendHandles = [];

    for (const edge of this.model.edges) {
      const points = edgeWaypoints(this.model, edge);
      if (points.length < 2) continue;
      const display = resolvePresentationWaypoints(points, this._nodeGeometries.get(edge.source), this._nodeGeometries.get(edge.target));
      const corner = edge.cornerRadius ?? this.model.settings?.cornerRadius ?? 14;
      const routeStyle = edge.routeStyle || this.model.settings?.edgeStyle || 'rounded';
      const pathData = routePathData(display.points, routeStyle, corner);

      const edgeStatus = this.runtimePresentation.getEdge(edge.id).status;
      const selected = this.selection?.kind === 'edge' && this.selection.id === edge.id;
      const startMarker = resolveEdgeStartMarker(edge, this.model);
      const classes = [
        'mb-edge-group',
        `status-${edgeStatus}`,
        selected ? 'is-selected' : '',
        `type-${edge.type || 'sequenceFlow'}`,
        startMarker === 'default' ? 'is-default-flow' : '',
        startMarker === 'condition' ? 'is-conditional-flow' : '',
        this.quickMenuEdgeId === edge.id ? 'is-inserting' : '',
      ].filter(Boolean).join(' ');
      const group = svgEl('g', { class: classes, 'data-edge-id': edge.id });
      if (this.mode === 'instance') applyRuntimeTone(group, this.options.runtimeAppearance?.resolveStatus(edgeStatus));
      const pathAttrs = {
        d: pathData,
        class: 'mb-edge-path',
        fill: 'none',
      };
      if (startMarker) {
        pathAttrs['marker-start'] = `url(#edge-start-${startMarker})`;
        pathAttrs['data-edge-marker'] = startMarker;
      }
      if ((edge.type || 'sequenceFlow') === 'sequenceFlow') pathAttrs['marker-end'] = `url(#arrow${edgeStatus === 'idle' ? '' : `-${edgeStatus}`}${display.targetDocked ? '-docked' : ''})`;
      const path = svgEl('path', pathAttrs);
      const hit = svgEl('path', { d: pathData, class: 'mb-edge-hit', fill: 'none' });
      let labelPosition = edgeLabelPoint(points);
      hit.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onEdgeClick?.(edge, event);
      });
      hit.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        if (!this.readOnly) this._beginEdgeLabelEdit(edge, labelPosition);
      });
      group.append(path, hit);

      const sourceNode = this.model.nodes.find((node) => node.id === edge.source);
      const resolvedLabel = resolveEdgeLabel({
        edge,
        model: this.model,
        mode: this.mode,
        surface: 'canvas',
        resolver: this.options.edgeLabelResolver,
        i18n: this.i18n,
      });
      const shouldShowPlaceholder = !this.readOnly && this.mode === 'design' && selected && resolvedLabel !== null && !resolvedLabel && sourceNode && NODE_DEFINITIONS[sourceNode.type]?.kind === 'gateway';
      if (resolvedLabel || shouldShowPlaceholder) {
        const textValue = resolvedLabel || this._t('canvas.edgePlaceholder');
        const metrics = edgeLabelMetrics(textValue);
        const pos = edgeLabelPlacement(points, metrics, {
          obstacles: [...nodeObstacles, ...labelObstacles],
          startClearance: startMarker ? 24 : 8,
          endClearance: (edge.type || 'sequenceFlow') === 'sequenceFlow' ? 16 : 6,
        });
        labelPosition = pos;
        const { width, height, radius, paddingY, lineHeight, lines } = metrics;
        const labelClasses = [
          'mb-edge-label-group',
          resolvedLabel ? '' : 'is-placeholder',
          selected ? 'is-selected' : '',
        ].filter(Boolean).join(' ');
        const label = svgEl('g', { class: labelClasses, 'data-edge-id': edge.id, transform: `translate(${pos.x - width / 2} ${pos.y - height / 2})` });
        label.appendChild(svgEl('rect', { x: 0, y: 0, width, height, rx: radius, ry: radius, class: 'mb-edge-label-bg' }));
        const text = svgEl('text', { 'text-anchor': 'middle', class: 'mb-edge-label' });
        lines.forEach((line, index) => {
          const tspan = svgEl('tspan', {
            x: width / 2,
            y: paddingY + lineHeight * (index + 0.74),
            class: 'mb-edge-label-line',
          });
          tspan.textContent = line || ' ';
          text.appendChild(tspan);
        });
        label.appendChild(text);
        label.addEventListener('click', (event) => {
          event.stopPropagation();
          this.options.onEdgeClick?.(edge, event);
        });
        label.addEventListener('dblclick', (event) => {
          event.stopPropagation();
          if (!this.readOnly) this._beginEdgeLabelEdit(edge, pos);
        });
        this.edgeLabelSvg.appendChild(label);
        labelObstacles.push(pos.bounds);
      }

      if (this.mode === 'design' && !this.readOnly && (edge.type || 'sequenceFlow') === 'sequenceFlow' && this.options.onInsertNodeOnEdge) {
        const midpoint = polylineMidpoint(display.points);
        const insertBtn = svgEl('g', {
          class: `mb-edge-insert-btn${this.quickMenuEdgeId === edge.id ? ' is-active' : ''}`,
          'data-edge-insert-id': edge.id,
          role: 'button',
          tabindex: '0',
          'aria-label': this._t('canvas.edgeInsertNode'),
          transform: `translate(${midpoint.x} ${midpoint.y})`,
        });
        insertBtn.appendChild(svgEl('title', {}, this._t('canvas.edgeInsertNode')));
        insertBtn.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 9.5, class: 'mb-edge-insert-bg' }));
        insertBtn.appendChild(svgEl('path', { d: 'M -4 0 L 4 0 M 0 -4 L 0 4', class: 'mb-edge-insert-plus', fill: 'none' }));
        insertBtn.addEventListener('pointerdown', (event) => event.stopPropagation());
        insertBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.quickMenuNodeId = null;
          this.quickMenuEdgeId = this.quickMenuEdgeId === edge.id ? null : edge.id;
          this.render();
        });
        group.appendChild(insertBtn);
      }

      const layerRank = selected ? 3 : (edgeStatus !== 'idle' ? 2 : (startMarker === 'condition' ? 1 : 0));
      renderedEdgeGroups.push({ group, layerRank });

      if (selected && this.mode === 'design' && !this.readOnly) {
        const handlePoints = edge.waypoints?.length ? edge.waypoints : points;
        for (let index = 1; index < handlePoints.length - 1; index += 1) {
          const point = handlePoints[index];
          const handle = svgEl('circle', { cx: point.x, cy: point.y, r: 5.5, class: 'mb-edge-bend', 'data-index': index });
          handle.addEventListener('pointerdown', (event) => {
            event.stopPropagation();
            event.preventDefault();
            this.options.onEdgeBendPointerDown?.(edge, index, handlePoints.map((p) => ({ ...p })), event);
          });
          bendHandles.push(handle);
        }
      }
    }
    renderedEdgeGroups.sort((a, b) => a.layerRank - b.layerRank);
    for (const { group } of renderedEdgeGroups) this.edgeSvg.appendChild(group);
    for (const handle of bendHandles) this.edgeSvg.appendChild(handle);
    this._edgeLabelObstacles = labelObstacles;
  }

  _beginEdgeLabelEdit(edge, pos) {
    if (this.mode !== 'design' || this.readOnly) return;
    this.edgeLabelSvg.querySelectorAll('.mb-edge-label-editor').forEach((node) => node.remove());
    const foreign = svgEl('foreignObject', { x: pos.x - 84, y: pos.y - 18, width: 168, height: 36, class: 'mb-edge-label-editor' });
    const wrap = document.createElementNS(XHTML_NS, 'div');
    wrap.className = 'mb-edge-label-editor-wrap';
    const input = document.createElementNS(XHTML_NS, 'input');
    input.className = 'mb-edge-label-input';
    input.value = edge.name || '';
    input.placeholder = this._t('canvas.edgeInputPlaceholder');
    wrap.appendChild(input);
    foreign.appendChild(wrap);
    this.edgeLabelSvg.appendChild(foreign);
    const commit = () => {
      if (!foreign.isConnected) return;
      const value = input.value.trim();
      foreign.remove();
      this.options.onEdgeNameChange?.(edge, value);
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); commit(); }
      if (event.key === 'Escape') { event.preventDefault(); foreign.remove(); }
    });
    input.addEventListener('blur', commit, { once: true });
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }

  _renderNodes(subtitles = new Map()) {
    this._nodeContentCleanups.splice(0).forEach((cleanup) => cleanup?.());
    this.nodeLayer.innerHTML = '';
    const zOrder = { participant: 0, lane: 1, group: 2, container: 3, data: 4, dataStore: 4, annotation: 4, task: 5, gateway: 6, event: 7, boundary: 8 };
    const nodes = [...this.model.nodes].sort((a, b) => (zOrder[NODE_DEFINITIONS[a.type]?.kind] ?? 5) - (zOrder[NODE_DEFINITIONS[b.type]?.kind] ?? 5));

    for (const node of nodes) {
      const def = NODE_DEFINITIONS[node.type] || NODE_DEFINITIONS.generic;
      const runtimeState = this.runtimePresentation.getNode(node.id);
      const selected = (this.selection?.kind === 'node' && this.selection.id === node.id)
        || (this.selection?.kind === 'multi' && this.selection.items?.some((item) => item.kind === 'node' && item.id === node.id));
      const connectingSourceNode = this.connectingSource
        ? this.model.nodes.find((candidate) => candidate.id === this.connectingSource)
        : null;
      const isConnectingSource = this.connectingSource === node.id;
      const isConnectTarget = Boolean(
        connectingSourceNode
        && !isConnectingSource
        && this.options.canConnect?.(connectingSourceNode, node)
      );
      const swimlaneLabelPlacement = ['participant', 'lane'].includes(def.kind)
        ? resolveSwimlaneLabelPlacement(this.model, node)
        : '';
      const visual = this._resolveNodeVisual(node);
      const isStarter = visual.role === 'starter';
      const classes = [
        'mb-node', `mb-node-${def.kind}`, `mb-node-type-${node.type}`, `status-${runtimeState.pathStatus || runtimeState.status}`,
        isStarter ? 'mb-node-role-starter' : '',
        swimlaneLabelPlacement ? `mb-swimlane-label-${swimlaneLabelPlacement}` : '',
        selected ? 'is-selected' : '',
        isConnectingSource ? 'is-connecting-source' : '',
        isConnectTarget ? 'is-connect-target' : '',
        this.boundaryDropTargetId === node.id ? 'is-boundary-drop-target' : '',
      ].filter(Boolean).join(' ');

      const nodeEl = el('div', classes);
      nodeEl.dataset.nodeId = node.id;
      if (isStarter) nodeEl.dataset.nodeRole = 'starter';
      if (this.mode === 'instance') applyRuntimeTone(nodeEl, this.options.runtimeAppearance?.resolveStatus(runtimeState.status));
      nodeEl.style.left = `${node.x}px`;
      nodeEl.style.top = `${node.y}px`;
      nodeEl.style.width = `${node.width}px`;
      nodeEl.style.height = `${node.height}px`;
      nodeEl.tabIndex = 0;
      this._renderNodeShape(nodeEl, node, def, runtimeState, visual, subtitles.get(node.id));
      if (['task', 'container'].includes(def.kind)) addActivityMarkers(nodeEl, visual, this.iconRegistry, this.i18n);
      this._applyNodeDecorations(nodeEl, resolveNodeDecorations({
        node,
        definition: def,
        model: this.model,
        mode: this.mode,
        surface: 'canvas',
        resolver: this.options.nodeDecorationResolver,
        elementBadges: this.options.elementBadges,
      }));

      if (this.mode === 'design') this._renderDesignControls(nodeEl, node, def, selected && this.selection?.kind !== 'multi' && this.interactionMode !== 'pan');

      nodeEl.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onNodeClick?.(node, event);
      });
      nodeEl.addEventListener('pointerdown', (event) => {
        if (event.target.closest?.('button,input,.mb-quick-menu')) return;
        // In connect-existing mode a target click must never accidentally start
        // dragging the target. This also makes left/right/up/down targets behave
        // identically instead of depending on the target's visible port.
        if (this.connectingSource && node.id !== this.connectingSource) {
          event.preventDefault();
          return;
        }
        this.options.onNodePointerDown?.(node, event);
      });
      nodeEl.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        this.options.onNodeDoubleClick?.(node, event);
      });
      this.nodeLayer.appendChild(nodeEl);
    }

    if (this.mode === 'design' && !this.readOnly && (this.quickMenuNodeId || this.quickMenuEdgeId)) this._renderQuickMenu();
  }

  _renderNodeShape(nodeEl, node, def, runtimeState, visual, subtitle) {
    const typeLabel = node.type ? this.i18n.elementTypeLabel(node.type, def.label) : def.label;
    if (def.kind === 'event' || def.kind === 'boundary') {
      const shape = el('div', 'mb-event-shape');
      shape.style.setProperty('--mb-event-shape-size', `${eventShapeDiameter(node, def)}px`);
      shape.dataset.stage = def.eventStage || 'intermediate';
      shape.dataset.role = def.eventRole || '';
      if (def.kind === 'boundary' && node.properties?.cancelActivity === false) shape.classList.add('is-noninterrupting');
      const glyph = el('span', 'mb-event-glyph');
      if (!this._renderCustomNodeContent(glyph, node, def, runtimeState, visual)) {
        const iconNode = visual.iconId
          ? createIconElement(this.iconRegistry.resolve(visual.iconId, null), { className: 'mb-node-svg-icon', title: typeLabel })
          : null;
        if (iconNode) glyph.appendChild(iconNode);
      }
      shape.appendChild(glyph);
      nodeEl.appendChild(shape);
      nodeEl.appendChild(el('div', 'mb-node-floating-label', node.name));
      return;
    }

    if (def.kind === 'gateway') {
      const geometry = this._nodeGeometries.get(node.id);
      if (!geometry) {
        nodeEl.appendChild(geometryLabel(node, geometry));
        return;
      }
      const shape = el('div', 'mb-gateway-shape');
      applyNodeGeometry(shape, geometry);
      const symbol = el('span', 'mb-gateway-symbol');
      if (!this._renderCustomNodeContent(symbol, node, def, runtimeState, visual)) {
        const iconNode = visual.iconId
          ? createIconElement(this.iconRegistry.resolve(visual.iconId, null), { className: 'mb-node-svg-icon', title: typeLabel })
          : null;
        if (iconNode) symbol.appendChild(iconNode);
      }
      shape.appendChild(symbol);
      nodeEl.appendChild(shape);
      if (this.mode === 'design' && node.type === 'parallelGateway') {
        const role = resolveGatewayRole(this.model, node, { i18n: this.i18n });
        if (!role.topologyComplete) {
          const marker = this._t(role.effective === 'Diverging'
            ? 'canvas.gatewayRoleBadge.diverging'
            : role.effective === 'Converging'
              ? 'canvas.gatewayRoleBadge.converging'
              : 'canvas.gatewayRoleBadge.ambiguous');
          const badge = el('span', `mb-gateway-role-badge is-${role.status}`, marker);
          badge.dataset.gatewayRole = role.effective;
          badge.setAttribute('aria-hidden', 'true');
          const statusLabel = this._t(`canvas.gatewayRoleStatus.${role.status}`);
          const roleLabel = this._t(role.effective === 'Diverging'
            ? 'elementTypes.parallelDiverging'
            : role.effective === 'Converging'
              ? 'elementTypes.parallelConverging'
              : 'canvas.gatewayRoleStatus.ambiguous');
          badge.title = this._t('canvas.gatewayRoleTitle', { role: roleLabel, status: statusLabel });
          nodeEl.appendChild(badge);
        }
      }
      nodeEl.appendChild(geometryLabel(node, geometry));
      return;
    }

    if (def.kind === 'data' || def.kind === 'dataStore') {
      const geometry = this._nodeGeometries.get(node.id);
      if (geometry) {
        const shape = el('div', def.kind === 'data' ? 'mb-data-object-shape' : 'mb-data-store-shape');
        applyNodeGeometry(shape, geometry);
        shape.appendChild(el('span', def.kind === 'data' ? 'mb-data-object-lines' : '', '≡'));
        nodeEl.appendChild(shape);
      }
      nodeEl.appendChild(geometryLabel(node, geometry));
      return;
    }

    if (def.kind === 'annotation') {
      const annotation = el('div', 'mb-annotation-shape');
      annotation.appendChild(el('div', 'mb-annotation-text', node.properties?.text || node.name || this._t('canvas.defaultAnnotationCaption')));
      nodeEl.appendChild(annotation);
      return;
    }

    if (def.kind === 'group') {
      nodeEl.appendChild(el('div', 'mb-container-caption', node.properties?.categoryValue || node.name || this._t('canvas.defaultGroupCaption')));
      return;
    }

    if (def.kind === 'participant' || def.kind === 'lane') {
      const rail = el('div', 'mb-swimlane-rail');
      rail.appendChild(el('div', 'mb-swimlane-title', node.name || typeLabel));
      nodeEl.appendChild(rail);
      return;
    }

    const accent = el('div', 'mb-node-accent');
    nodeEl.appendChild(accent);
    const customHost = el('div', 'mb-node-custom-content');
    if (this._renderCustomNodeContent(customHost, node, def, runtimeState, visual)) {
      nodeEl.appendChild(customHost);
      return;
    }
    nodeEl.dataset.nodePresentation = 'standard';
    const header = el('div', 'mb-node-header');
    const icon = visual.iconId ? el('span', 'mb-node-icon') : null;
    const iconNode = visual.iconId
      ? createIconElement(this.iconRegistry.resolve(visual.iconId, null), { className: 'mb-node-svg-icon', title: typeLabel })
      : null;
    if (iconNode) icon.appendChild(iconNode);
    const titleWrap = el('div', `mb-node-title-wrap${this.mode === 'instance' ? ' mb-node-runtime-copy' : ''}`);
    if (this.mode === 'instance') {
      const requestDetails = (event) => {
        event.stopPropagation();
        this.options.onRuntimeDetailsRequest?.({ node, presentation: runtimeState, anchor: event.currentTarget, event });
      };
      titleWrap.appendChild(el('div', 'mb-node-title', node.name || typeLabel));
      const status = runtimeState.hasDetails ? el('button', `mb-runtime-status-icon status-${runtimeState.status}`) : el('span', `mb-runtime-status-icon status-${runtimeState.status}`);
      status.appendChild(uiIconElement(this.iconRegistry, runtimeStatusIconId(runtimeState), 'nova-icon nova-icon-sm'));
      status.title = runtimeState.statusLabel;
      status.dataset.runtimeStatus = runtimeState.status;
      applyRuntimeTone(status, this.options.runtimeAppearance?.resolveStatus(runtimeState.status));
      if (status instanceof HTMLButtonElement) {
        status.type = 'button';
        status.setAttribute('aria-label', this._t('canvas.viewRuntimeDetailsAria', { name: node.name || typeLabel, status: runtimeState.statusLabel }));
        status.addEventListener('click', requestDetails);
      } else {
        status.setAttribute('aria-label', runtimeState.statusLabel);
      }
      nodeEl.appendChild(status);
      if (runtimeState.summary || runtimeState.actionSummary) {
        const metaRow = el('div', 'mb-node-subtitle mb-node-runtime-meta');
        if (runtimeState.summary) {
          const summary = runtimeState.hasDetails
            ? el('button', 'mb-runtime-summary', runtimeState.summary)
            : el('span', 'mb-runtime-summary', runtimeState.summary);
          summary.title = runtimeState.fullSummary || runtimeState.summary;
          summary.setAttribute('aria-label', runtimeState.fullSummary || runtimeState.summary);
          if (summary instanceof HTMLButtonElement) {
            summary.type = 'button';
            summary.addEventListener('click', requestDetails);
          }
          metaRow.appendChild(summary);
        }
        if (runtimeState.summary && runtimeState.actionSummary) {
          const sep = el('span', 'mb-runtime-meta-sep', '·');
          sep.setAttribute('aria-hidden', 'true');
          metaRow.appendChild(sep);
        }
        if (runtimeState.actionSummary) {
          const action = runtimeState.hasDetails
            ? el('button', 'mb-runtime-action-summary', runtimeState.actionSummary)
            : el('span', 'mb-runtime-action-summary', runtimeState.actionSummary);
          action.title = runtimeState.actionSummary;
          action.setAttribute('aria-label', runtimeState.actionSummary);
          if (action instanceof HTMLButtonElement) {
            action.type = 'button';
            action.addEventListener('click', requestDetails);
          }
          metaRow.appendChild(action);
        }
        titleWrap.appendChild(metaRow);
      }
    } else {
      const title = node.name || typeLabel;
      titleWrap.appendChild(el('div', 'mb-node-title', title));
      if (subtitle !== null) titleWrap.appendChild(el('div', 'mb-node-subtitle', subtitle));
      const label = nodeAccessibleLabel(title, subtitle);
      nodeEl.title = label;
      nodeEl.setAttribute('aria-label', label);
    }
    if (icon) header.append(icon);
    header.append(titleWrap);
    nodeEl.appendChild(header);
  }

  _applyDefinitionPresentation({ nodeEl, node, definition, subtitle }) {
    const title = node.name || (node.type ? this.i18n.elementTypeLabel(node.type, definition.label) : definition.label);
    const titleWrap = nodeEl.querySelector('.mb-node-title-wrap');
    const titleEl = titleWrap?.querySelector('.mb-node-title');
    if (!titleWrap || !titleEl) return;
    titleEl.textContent = title;
    const currentSubtitle = titleWrap.querySelector('.mb-node-subtitle');
    if (subtitle === null) currentSubtitle?.remove();
    else if (currentSubtitle) currentSubtitle.textContent = subtitle;
    else titleWrap.appendChild(el('div', 'mb-node-subtitle', subtitle));
    const label = nodeAccessibleLabel(title, subtitle);
    nodeEl.title = label;
    nodeEl.setAttribute('aria-label', label);
  }

  _resolveNodeVisual(node, surface = this.mode === 'instance' ? 'viewer' : 'canvas') {
    const visualModel = this.options.getVisualModel?.() || this.options.visualModel || this.model;
    const starterOptions = this._starterOptions();
    const resolved = resolveNodeVisual(node, {
      surface,
      model: visualModel,
      detectFromTopology: starterOptions.detectFromTopology,
      starterEnabled: starterOptions.enabled,
    });
    if (!resolved.role && isStarterTask(node, visualModel, starterOptions)) {
      return { ...resolved, role: 'starter' };
    }
    return resolved;
  }

  _renderCustomNodeContent(container, node, definition, runtimeState, visual = this._resolveNodeVisual(node)) {
    const renderers = this.options.nodeRenderers || {};
    const renderer = renderers[node.type] || renderers[definition.kind] || this.options.nodeRenderer;
    if (typeof renderer !== 'function') return false;
    const cleanup = renderer({
      container,
      node,
      definition,
      runtimeState,
      runtimePresentation: runtimeState,
      visual,
      semanticIconId: visual.iconId,
      mode: this.mode,
      model: this.model,
      themeState: this.themeController.getState(),
      runtimeAppearance: this.options.runtimeAppearance || null,
      select: () => this.options.onNodeClick?.(node),
      openRuntimeDetails: (anchor = container) => this.options.onRuntimeDetailsRequest?.({ node, presentation: runtimeState, anchor }),
      renderSemanticIcon: (target = container, options = {}) => {
        if (!visual.iconId || !target?.appendChild) return null;
        const iconNode = createIconElement(this.iconRegistry.resolve(visual.iconId, null), {
          className: options.className || 'mb-node-svg-icon',
          title: options.title ?? definition.label,
        });
        if (iconNode) target.appendChild(iconNode);
        return iconNode;
      },
    });
    if (typeof cleanup === 'function') this._nodeContentCleanups.push(cleanup);
    return true;
  }

  _renderDesignControls(nodeEl, node, def, selected) {
    if (this.readOnly) {
      if (selected && def.kind === 'container' && this.options.onEnterSubProcess) {
        const actions = el('div', 'mb-node-actions');
        const enter = el('button', 'mb-action-btn mb-action-enter');
        enter.type = 'button';
        enter.title = this._t('canvas.nodeActions.enterSubProcess');
        enter.setAttribute('aria-label', enter.title);
        enter.appendChild(uiIconElement(this.iconRegistry, 'ui.enterScope'));
        enter.addEventListener('pointerdown', (event) => event.stopPropagation());
        enter.addEventListener('click', (event) => {
          event.stopPropagation();
          this.options.onEnterSubProcess?.(node, event);
        });
        actions.appendChild(enter);
        nodeEl.appendChild(actions);
      }
      return;
    }
    const flowKinds = new Set(['event', 'boundary', 'task', 'container', 'gateway']);
    const canIncoming = flowKinds.has(def.kind) && def.kind !== 'boundary' && !['start'].includes(def.eventStage);
    const canOutgoing = flowKinds.has(def.kind) && !['end'].includes(def.eventStage);
    const sourceNode = this.connectingSource
      ? this.model.nodes.find((candidate) => candidate.id === this.connectingSource)
      : null;
    const isConnectSource = this.connectingSource === node.id;
    const isConnectTarget = Boolean(
      sourceNode
      && !isConnectSource
      && canIncoming
      && this.options.canConnect?.(sourceNode, node)
    );

    const appendPort = (side, { target = false, onClick } = {}) => {
      const port = el('button', `mb-port mb-port-${side}${target ? ' mb-port-target' : ''}`);
      const anchor = this._nodeGeometries.get(node.id)?.ports[side];
      if (anchor) {
        port.classList.add('mb-port-geometry');
        port.style.left = `${anchor.x - node.x}px`;
        port.style.top = `${anchor.y - node.y}px`;
        port.style.right = 'auto';
        port.style.bottom = 'auto';
      }
      port.type = 'button';
      port.title = target
        ? this._t('canvas.ports.connectToNode')
        : (side === 'right' ? this._t('canvas.ports.createConnection') : this._t('canvas.ports.incomingPort'));
      port.tabIndex = -1;
      port.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (target) event.preventDefault();
      });
      if (onClick) {
        port.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          onClick(event);
        });
      }
      nodeEl.appendChild(port);
      return port;
    };

    if (this.connectingSource && !isConnectSource) {
      // While choosing an existing target, expose four equivalent target handles.
      // The user does not need to reason about source/target sides; the router will
      // pick the correct anchor after the target is selected.
      if (isConnectTarget) {
        const complete = (event) => this.options.onNodeClick?.(node, event);
        appendPort('left', { target: true, onClick: complete });
        appendPort('right', { target: true, onClick: complete });
        appendPort('top', { target: true, onClick: complete });
        appendPort('bottom', { target: true, onClick: complete });
      }
      return;
    }

    if (canIncoming) appendPort('left');
    if (canOutgoing) {
      appendPort('right', { onClick: (event) => this.options.onStartConnect?.(node, event) });
    }

    if (def.kind === 'lane' && node.containerId) {
      const siblings = this.model.nodes
        .filter((candidate) => candidate.type === 'lane' && candidate.containerId === node.containerId)
        .sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
      if (siblings.at(-1)?.id !== node.id) {
        const divider = el('span', 'mb-lane-divider');
        divider.title = this._t('canvas.resizeLaneDivider');
        divider.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.options.onLaneDividerPointerDown?.(node, event);
        });
        nodeEl.appendChild(divider);
      }
    }
    if (!selected) return;
    const resizeKinds = new Set(['group', 'participant', 'lane']);
    if (resizeKinds.has(def.kind) && !(def.kind === 'lane' && node.containerId)) {
      for (const handle of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
        const resize = el('span', `mb-resize-handle mb-resize-${handle}`);
        resize.dataset.resizeHandle = handle;
        resize.setAttribute('aria-hidden', 'true');
        resize.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.options.onNodeResizePointerDown?.(node, handle, event);
        });
        nodeEl.appendChild(resize);
      }
    }
    const actions = el('div', 'mb-node-actions');
    if (def.kind === 'container' && this.options.onEnterSubProcess) {
      const enter = el('button', 'mb-action-btn mb-action-enter');
      enter.type = 'button';
      enter.title = this._t('canvas.nodeActions.enterSubProcess');
      enter.setAttribute('aria-label', enter.title);
      enter.appendChild(uiIconElement(this.iconRegistry, 'ui.enterScope'));
      enter.addEventListener('pointerdown', (event) => event.stopPropagation());
      enter.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onEnterSubProcess?.(node, event);
      });
      actions.appendChild(enter);
    }
    if (canOutgoing) {
      const quick = el('button', 'mb-action-btn mb-action-primary');
      quick.type = 'button';
      quick.title = this._t('canvas.nodeActions.quickAdd');
      quick.setAttribute('aria-label', quick.title);
      quick.appendChild(uiIconElement(this.iconRegistry, 'ui.add'));
      quick.addEventListener('pointerdown', (event) => event.stopPropagation());
      quick.addEventListener('click', (event) => {
        event.stopPropagation();
        this.quickMenuNodeId = this.quickMenuNodeId === node.id ? null : node.id;
        this.render();
      });
      actions.appendChild(quick);

      const connect = el('button', `mb-action-btn mb-action-connect${isConnectSource ? ' is-active' : ''}`);
      connect.type = 'button';
      connect.title = this._t(isConnectSource ? 'canvas.nodeActions.cancelConnect' : 'canvas.nodeActions.connectExisting');
      connect.setAttribute('aria-label', connect.title);
      connect.appendChild(uiIconElement(this.iconRegistry, 'ui.connect'));
      connect.setAttribute('aria-pressed', isConnectSource ? 'true' : 'false');
      connect.addEventListener('pointerdown', (event) => event.stopPropagation());
      connect.addEventListener('click', (event) => {
        event.stopPropagation();
        this.options.onStartConnect?.(node, event);
      });
      actions.appendChild(connect);
    }
    const isGroup = def.kind === 'group';
    const remove = el('button', 'mb-action-btn mb-action-danger');
    remove.type = 'button';
    remove.title = this._t(isGroup ? 'canvas.nodeActions.ungroup' : 'canvas.nodeActions.deleteNode');
    remove.setAttribute('aria-label', remove.title);
    remove.appendChild(uiIconElement(this.iconRegistry, 'ui.delete'));
    remove.addEventListener('pointerdown', (event) => event.stopPropagation());
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      if (isGroup) this.options.onUngroup?.(node, event);
      else this.options.onDeleteNode?.(node, event);
    });
    actions.appendChild(remove);
    nodeEl.appendChild(actions);

    if (isConnectSource) {
      const hint = el('div', 'mb-connect-mode-hint', this._t('canvas.connectHint'));
      nodeEl.appendChild(hint);
    }
  }

  _resolveQuickMenuSections({ source = null, edge = null } = {}) {
    const isEdgeInsert = Boolean(edge);
    const flowTargetKinds = new Set(['event', 'task', 'container', 'gateway']);
    const acceptsNodeType = (type, preset = undefined) => {
      const def = NODE_DEFINITIONS[type];
      if (!def || !flowTargetKinds.has(def.kind)) return false;
      if (def.eventStage === 'start') return false;
      if (isEdgeInsert && def.eventStage === 'end') return false;
      if (this.options.canCreateNodeType?.(type, preset) === false) return false;
      return true;
    };
    const normalizeItem = (raw) => {
      const create = raw?.create;
      const nodeType = raw?.nodeType || (create?.kind === 'node' ? create.nodeType : null) || (NODE_DEFINITIONS[raw?.type] ? raw.type : null);
      const preset = raw.preset ?? create?.preset;
      if (!nodeType || !acceptsNodeType(nodeType, preset)) return null;
      const label = raw.label || this.i18n.elementTypeLabel(nodeType, NODE_DEFINITIONS[nodeType]?.label);
      const starterRole = raw.role === 'starter' || isStarterTaskPreset(nodeType, preset);
      return {
        id: raw.id || nodeType,
        label,
        role: starterRole ? 'starter' : undefined,
        iconId: raw.iconId || resolveNodeVisual({ nodeType, preset }, { surface: 'palette' }).iconId,
        nodeType,
        preset,
      };
    };

    if (typeof this.options.quickMenuProvider === 'function') {
      const provided = this.options.quickMenuProvider({
        source,
        edge,
        targetKind: isEdgeInsert ? 'edge' : 'node',
        model: this.model,
        i18n: this.i18n,
        paletteRegistry: this.paletteRegistry,
      });
      if (Array.isArray(provided)) {
        const isSectionList = provided.some((entry) => entry && Array.isArray(entry.items));
        if (isSectionList) {
          return provided
            .map((section) => ({
              id: section.id || 'custom',
              label: section.label || '',
              items: (section.items || []).map(normalizeItem).filter(Boolean),
            }))
            .filter((section) => section.items.length);
        }
        const items = provided.map(normalizeItem).filter(Boolean);
        return items.length ? [{ id: 'custom', label: '', items }] : [];
      }
    }

    if (this.paletteRegistry && typeof this.paletteRegistry.resolve === 'function') {
      const resolved = this.paletteRegistry.resolve({
        studio: this.options.studio,
        model: this.model,
        i18n: this.i18n,
        surface: 'quick-menu',
        source,
        edge,
      }) || [];
      return resolved
        .map((section) => ({
          id: section.id,
          label: section.label || '',
          items: (section.items || [])
            .filter((item) => item?.create?.kind === 'node' || item?.nodeType)
            .map(normalizeItem)
            .filter(Boolean),
        }))
        .filter((section) => section.items.length);
    }

    const groups = [
      PALETTE_GROUPS.find((group) => group.id === 'favorites'),
      PALETTE_GROUPS.find((group) => group.id === 'tasks'),
      PALETTE_GROUPS.find((group) => group.id === 'gateways'),
      PALETTE_GROUPS.find((group) => group.id === 'intermediateEvents'),
      PALETTE_GROUPS.find((group) => group.id === 'endEvents'),
      PALETTE_GROUPS.find((group) => group.id === 'activities'),
    ].filter(Boolean);
    const divergingLabel = this._t('elementTypes.parallelDiverging');
    const convergingLabel = this._t('elementTypes.parallelConverging');
    const starterOptions = this._starterOptions();
    const starterLabel = this._t('elementTypes.starterTask');
    return groups.map((group) => {
      const items = group.types.flatMap((type) => {
        if (type === 'parallelGateway') {
          return [
            {
              ...PARALLEL_GATEWAY_PRESETS.diverging,
              label: divergingLabel,
              preset: { ...PARALLEL_GATEWAY_PRESETS.diverging.preset, name: divergingLabel },
            },
            {
              ...PARALLEL_GATEWAY_PRESETS.converging,
              label: convergingLabel,
              preset: { ...PARALLEL_GATEWAY_PRESETS.converging.preset, name: convergingLabel },
            },
          ];
        }
        const standardItem = {
          id: type,
          label: this.i18n.elementTypeLabel(type, NODE_DEFINITIONS[type]?.label),
          iconId: resolveNodeVisual(type, { surface: 'palette' }).iconId,
          nodeType: type,
          preset: undefined,
        };
        if (type === 'userTask' && starterOptions.enabled && ['favorites', 'tasks'].includes(group.id)) {
          return [
            {
              id: STARTER_TASK_PRESET.id,
              role: 'starter',
              label: starterLabel,
              iconId: STARTER_TASK_PRESET.iconId,
              nodeType: STARTER_TASK_PRESET.nodeType,
              preset: createStarterTaskPreset({ i18n: this.i18n }),
            },
            standardItem,
          ];
        }
        return [standardItem];
      })
        .map(normalizeItem)
        .filter(Boolean);
      return { id: group.id, label: this._t(`palette.groups.${group.id}`), items };
    }).filter((section) => section.items.length);
  }

  _renderQuickMenu() {
    const source = this.quickMenuNodeId ? this.model.nodes.find((node) => node.id === this.quickMenuNodeId) : null;
    const edge = !source && this.quickMenuEdgeId ? this.model.edges.find((candidate) => candidate.id === this.quickMenuEdgeId) : null;
    if (!source && !edge) return;
    const isEdgeInsert = Boolean(edge);
    const menu = el('div', 'mb-quick-menu');
    menu.dataset.quickMenuMode = isEdgeInsert ? 'insert-on-edge' : 'quick-add';
    if (source) {
      menu.style.left = `${source.x + source.width + 58}px`;
      menu.style.top = `${source.y + source.height / 2 - 206}px`;
    } else {
      const midpoint = polylineMidpoint(edgeWaypoints(this.model, edge));
      menu.style.left = `${Math.round(midpoint.x + 18)}px`;
      menu.style.top = `${Math.round(midpoint.y - 120)}px`;
    }
    menu.addEventListener('pointerdown', (event) => event.stopPropagation());
    menu.addEventListener('click', (event) => event.stopPropagation());

    const head = el('div', 'mb-quick-menu-head');
    const headText = el('div');
    headText.appendChild(el('div', 'mb-quick-menu-title', this._t(isEdgeInsert ? 'canvas.quickMenu.insertTitle' : 'canvas.quickMenu.title')));
    headText.appendChild(el('div', 'mb-quick-menu-subtitle', this._t(isEdgeInsert ? 'canvas.quickMenu.insertSubtitle' : 'canvas.quickMenu.subtitle')));
    const close = el('button', 'mb-quick-menu-close');
    close.type = 'button';
    close.title = this._t('canvas.quickMenu.close');
    close.setAttribute('aria-label', close.title);
    close.appendChild(uiIconElement(this.iconRegistry, 'ui.close'));
    close.addEventListener('click', () => { this.quickMenuNodeId = null; this.quickMenuEdgeId = null; this.render(); });
    head.append(headText, close);
    menu.appendChild(head);

    const search = el('input', 'mb-quick-menu-search');
    search.placeholder = this._t('canvas.quickMenu.searchPlaceholder');
    menu.appendChild(search);

    const body = el('div', 'mb-quick-menu-body');
    const sections = this._resolveQuickMenuSections({ source, edge });
    for (const sectionData of sections) {
      const section = el('div', 'mb-quick-menu-section');
      section.dataset.group = sectionData.id;
      if (sectionData.label) section.appendChild(el('div', 'mb-quick-menu-section-title', sectionData.label));
      const grid = el('div', 'mb-quick-menu-grid');
      for (const quickItem of sectionData.items) {
        const type = quickItem.nodeType;
        const def = NODE_DEFINITIONS[type];
        if (!def) continue;
        const item = el('button', 'mb-quick-menu-item');
        item.type = 'button';
        item.dataset.nodeType = type;
        item.dataset.itemId = quickItem.id;
        if (quickItem.role === 'starter') item.dataset.nodeRole = 'starter';
        item.dataset.search = `${quickItem.id} ${type} ${quickItem.label}`.toLowerCase();
        const miniIcon = el('span', `mb-mini-type mb-mini-kind-${def.kind}`);
        const miniSvg = createIconElement(this.iconRegistry.resolve(quickItem.iconId || resolveNodeVisual(type, { surface: 'palette' }).iconId, null), { className: 'mb-node-svg-icon', title: quickItem.label });
        if (miniSvg) miniIcon.appendChild(miniSvg);
        item.appendChild(miniIcon);
        item.appendChild(el('span', 'mb-quick-menu-item-text', quickItem.label));
        item.addEventListener('click', () => {
          this.quickMenuNodeId = null;
          this.quickMenuEdgeId = null;
          if (isEdgeInsert) this.options.onInsertNodeOnEdge?.(edge, type, quickItem.preset);
          else this.options.onQuickAdd?.(source, type, quickItem.preset);
        });
        grid.appendChild(item);
      }
      section.appendChild(grid);
      body.appendChild(section);
    }
    menu.appendChild(body);

    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      body.querySelectorAll('.mb-quick-menu-item').forEach((item) => {
        item.classList.toggle('is-hidden', q && !item.dataset.search.includes(q));
      });
      body.querySelectorAll('.mb-quick-menu-section').forEach((section) => {
        const visible = [...section.querySelectorAll('.mb-quick-menu-item')].some((item) => !item.classList.contains('is-hidden'));
        section.classList.toggle('is-hidden', !visible);
      });
    });

    this.nodeLayer.appendChild(menu);
    requestAnimationFrame(() => search.focus());
  }
}
