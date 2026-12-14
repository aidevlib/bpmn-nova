import { NODE_DEFINITIONS } from '../../core/src/index.js';

const CONTROL_SIZE_PRESETS = Object.freeze({
  small: 28,
  medium: 32,
  large: 40,
});

const STUDIO_SHELL_REGIONS = Object.freeze(['header', 'left', 'right', 'footer']);
const STUDIO_PROJECTIONS = Object.freeze(['auto', 'standard', 'approval', 'compact']);

export const STUDIO_VALIDATION_CODES = Object.freeze([
  'missingStartEvent',
  'missingEndEvent',
  'invalidSubProcessScope',
  'edgeMissingNode',
  'edgeCrossScope',
  'sequenceFlowSelfLoop',
  'serviceTaskMissingImpl',
  'userTaskMissingAssignee',
  'starterMissingStartConnection',
  'boundaryMissingTarget',
  'parallelGatewayInvalid',
]);
const STUDIO_VALIDATION_CODE_SET = new Set(STUDIO_VALIDATION_CODES);

export const DEFAULT_STUDIO_SHELL_REGIONS = Object.freeze({
  header: 'default',
  left: 'default',
  right: 'default',
  footer: 'default',
});

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertObject(value, path) {
  if (!isObject(value)) throw new TypeError(`${path} must be an object.`);
  return value;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function copyValue(value) {
  if (Array.isArray(value)) return value.map(copyValue);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyValue(item)]));
}

function freezeValue(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freezeValue);
  return Object.freeze(value);
}

function immutableCopy(value) {
  return freezeValue(copyValue(value));
}

function optionalObject(value, path) {
  if (value === undefined) return undefined;
  return immutableCopy(assertObject(value, path));
}

function optionalTypeList(value, path) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' || typeof value?.[Symbol.iterator] !== 'function') {
    throw new TypeError(`${path} must be a readonly array or iterable.`);
  }
  const entries = [...value];
  if (entries.some((item) => typeof item !== 'string')) throw new TypeError(`${path} must contain only strings.`);
  return Object.freeze(entries);
}

function normalizeStarterTaskConfig(value) {
  const defaults = { enabled: true, max: 1, detectFromTopology: true, paletteMode: 'separate' };
  if (value === undefined) return Object.freeze(defaults);
  if (typeof value === 'boolean') return Object.freeze({ ...defaults, enabled: value });
  assertObject(value, 'config.modeling.starterTask');
  for (const key of Object.keys(value)) {
    if (!['enabled', 'max', 'detectFromTopology', 'paletteMode'].includes(key)) {
      throw new TypeError(`config.modeling.starterTask contains unknown option: ${key}`);
    }
  }
  const enabled = value.enabled === undefined ? true : value.enabled;
  if (typeof enabled !== 'boolean') {
    throw new TypeError('config.modeling.starterTask.enabled must be a boolean.');
  }
  const detectFromTopology = value.detectFromTopology === undefined ? true : value.detectFromTopology;
  if (typeof detectFromTopology !== 'boolean') {
    throw new TypeError('config.modeling.starterTask.detectFromTopology must be a boolean.');
  }
  const paletteMode = value.paletteMode === undefined ? 'separate' : value.paletteMode;
  if (paletteMode !== 'separate' && paletteMode !== 'bundled') {
    throw new TypeError('config.modeling.starterTask.paletteMode must be "separate" or "bundled".');
  }
  let max = 1;
  if (value.max !== undefined) {
    if (value.max === Infinity) max = Infinity;
    else if (!Number.isInteger(value.max) || value.max < 1) {
      throw new TypeError('config.modeling.starterTask.max must be a positive integer or Infinity.');
    } else {
      max = value.max;
    }
  }
  return Object.freeze({ enabled, max, detectFromTopology, paletteMode });
}

export function normalizeValidationConfig(value) {
  const defaults = {
    requireUserTaskAssignee: true,
    requireServiceTaskImplementation: true,
    ignoreCodes: Object.freeze([]),
  };
  if (value === undefined || value === null) return Object.freeze(defaults);
  assertObject(value, 'config.modeling.validation');
  for (const key of Object.keys(value)) {
    if (!['requireUserTaskAssignee', 'requireServiceTaskImplementation', 'ignoreCodes'].includes(key)) {
      throw new TypeError(`config.modeling.validation contains unknown option: ${key}`);
    }
  }
  const requireUserTaskAssignee = value.requireUserTaskAssignee === undefined ? true : value.requireUserTaskAssignee;
  if (typeof requireUserTaskAssignee !== 'boolean') {
    throw new TypeError('config.modeling.validation.requireUserTaskAssignee must be a boolean.');
  }
  const requireServiceTaskImplementation = value.requireServiceTaskImplementation === undefined
    ? true
    : value.requireServiceTaskImplementation;
  if (typeof requireServiceTaskImplementation !== 'boolean') {
    throw new TypeError('config.modeling.validation.requireServiceTaskImplementation must be a boolean.');
  }
  let ignoreCodes = defaults.ignoreCodes;
  if (value.ignoreCodes !== undefined && value.ignoreCodes !== null) {
    if (typeof value.ignoreCodes === 'string' || typeof value.ignoreCodes?.[Symbol.iterator] !== 'function') {
      throw new TypeError('config.modeling.validation.ignoreCodes must be a readonly array or iterable.');
    }
    const entries = [...value.ignoreCodes];
    for (const code of entries) {
      if (typeof code !== 'string' || !STUDIO_VALIDATION_CODE_SET.has(code)) {
        throw new TypeError(`config.modeling.validation.ignoreCodes contains unknown validation code: ${code}`);
      }
    }
    ignoreCodes = Object.freeze([...new Set(entries)]);
  }
  return Object.freeze({
    requireUserTaskAssignee,
    requireServiceTaskImplementation,
    ignoreCodes,
  });
}

function normalizeNodeLimits(value) {
  if (value === undefined || value === null) return undefined;
  assertObject(value, 'config.modeling.nodeLimits');
  const normalized = {};
  for (const [nodeType, limit] of Object.entries(value)) {
    if (!NODE_DEFINITIONS[nodeType] || nodeType === 'generic') {
      throw new TypeError(`config.modeling.nodeLimits contains unknown BPMN node type: ${nodeType}`);
    }
    if (!isObject(limit) || !Number.isInteger(limit.max) || limit.max < 0) {
      throw new TypeError(`config.modeling.nodeLimits.${nodeType}.max must be a non-negative integer.`);
    }
    normalized[nodeType] = Object.freeze({ max: limit.max });
  }
  return Object.freeze(normalized);
}

function normalizePropertiesProfile(value) {
  if (value === undefined) return 'business';
  if (value !== 'business' && value !== 'developer') {
    throw new TypeError('config.modeling.propertiesProfile must be "business" or "developer".');
  }
  return value;
}

function normalizeSidebarWidth(value, fallback, path) {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${path} must be a finite non-negative number.`);
  }
  return value;
}

function normalizeSidebarConfig(value, side) {
  const path = `config.ui.${side}Panel`;
  const input = value === undefined ? {} : assertObject(value, path);
  for (const key of ['collapsible', 'defaultCollapsed']) {
    if (input[key] !== undefined && typeof input[key] !== 'boolean') {
      throw new TypeError(`${path}.${key} must be a boolean.`);
    }
  }
  const result = { collapsible: input.collapsible ?? true, defaultCollapsed: input.defaultCollapsed ?? false };
  if (side === 'right') {
    const layout = input.layout === undefined ? 'flex' : input.layout;
    if (!['flex', 'scroll'].includes(layout)) throw new TypeError(`${path}.layout must be flex or scroll.`);
    result.layout = layout;
  }
  return Object.freeze(result);
}

export function normalizeStudioControlSize(value) {
  if (value === undefined) return 'medium';
  if (typeof value !== 'string') {
    throw new TypeError('config.ui.controlSize must be small, medium, large, or a 24px–48px CSS pixel value.');
  }
  if (hasOwn(CONTROL_SIZE_PRESETS, value)) return value;
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)px$/.test(value)) {
    throw new TypeError('config.ui.controlSize must be small, medium, large, or a 24px–48px CSS pixel value.');
  }
  const pixels = Number(value.slice(0, -2));
  if (!Number.isFinite(pixels) || pixels < 24 || pixels > 48) {
    throw new RangeError('config.ui.controlSize must be between 24px and 48px.');
  }
  return `${pixels}px`;
}

export function resolveStudioControlMetrics(controlSize) {
  const normalized = normalizeStudioControlSize(controlSize);
  const height = CONTROL_SIZE_PRESETS[normalized] || Number(normalized.slice(0, -2));
  const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
  const pixels = (value) => `${Number(value.toFixed(2))}px`;
  return Object.freeze({
    controlSize: normalized,
    controlHeight: pixels(height),
    headerHeight: pixels(height + 26),
    modeHeight: pixels(height + 4),
    modeButtonHeight: pixels(height - 4),
    projectionButtonHeight: pixels(height - 6),
    iconButtonSize: pixels(height - 1),
    splitCaretWidth: pixels(height - 5),
    fontSize: pixels(clamp(height * 0.25 + 4, 11, 14)),
    paddingInline: pixels(clamp((height - 12) / 2, 8, 14)),
    modePaddingInline: pixels(clamp(height / 2 - 4, 10, 14)),
    iconSize: pixels(clamp(height / 2 - 2, 12, 18)),
    radius: pixels(clamp(height / 4 - 1, 6, 9)),
  });
}

export function normalizeStudioRegions(regions, current = DEFAULT_STUDIO_SHELL_REGIONS) {
  if (regions === undefined || regions === null) return { ...current };
  assertObject(regions, 'config.ui.regions');
  for (const name of Object.keys(regions)) {
    if (!STUDIO_SHELL_REGIONS.includes(name)) throw new Error(`Unknown Studio Shell region: ${name}.`);
    if (!['default', 'hidden'].includes(regions[name])) {
      throw new Error(`Studio Shell region "${name}" must be "default" or "hidden".`);
    }
  }
  return { ...current, ...regions };
}

const CANVAS_HEAD_KEYS = Object.freeze(['editingMode', 'scopePath']);
const CANVAS_HEAD_SCOPE_PATHS = Object.freeze(['always', 'nested']);

export const DEFAULT_STUDIO_CANVAS_HEAD = Object.freeze({
  editingMode: true,
  scopePath: 'always',
});

export function normalizeStudioCanvasHead(value) {
  if (value === undefined || value === null) return DEFAULT_STUDIO_CANVAS_HEAD;
  assertObject(value, 'config.ui.canvasHead');
  for (const key of Object.keys(value)) {
    if (!CANVAS_HEAD_KEYS.includes(key)) {
      throw new TypeError(`config.ui.canvasHead contains unknown option "${key}"; expected editingMode or scopePath.`);
    }
  }
  if (value.editingMode !== undefined && typeof value.editingMode !== 'boolean') {
    throw new TypeError('config.ui.canvasHead.editingMode must be a boolean.');
  }
  if (value.scopePath !== undefined && !CANVAS_HEAD_SCOPE_PATHS.includes(value.scopePath)) {
    throw new TypeError('config.ui.canvasHead.scopePath must be "always" or "nested".');
  }
  return Object.freeze({
    editingMode: value.editingMode ?? DEFAULT_STUDIO_CANVAS_HEAD.editingMode,
    scopePath: value.scopePath ?? DEFAULT_STUDIO_CANVAS_HEAD.scopePath,
  });
}

function normalizeProjectionOptions(value) {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) throw new TypeError('config.viewer.projectionOptions must be a readonly array.');
  const seen = new Set();
  const options = value.map((item, index) => {
    assertObject(item, `config.viewer.projectionOptions[${index}]`);
    if (!STUDIO_PROJECTIONS.includes(item.value)) {
      throw new TypeError(`config.viewer.projectionOptions[${index}].value must be auto, standard, approval, or compact.`);
    }
    if (seen.has(item.value)) throw new TypeError(`config.viewer.projectionOptions contains duplicate value "${item.value}".`);
    if (typeof item.label !== 'string' || !item.label.trim()) {
      throw new TypeError(`config.viewer.projectionOptions[${index}].label must be a non-empty string.`);
    }
    seen.add(item.value);
    return Object.freeze({ value: item.value, label: item.label });
  });
  return Object.freeze(options);
}

function normalizeStudioConfigInput(config) {
  if (config === undefined) return {};
  return assertObject(config, 'config');
}

function assignPath(target, section, key, value) {
  if (!target[section]) target[section] = {};
  target[section][key] = value;
}

function applyKnownConfig(target, source) {
  if (!source) return;
  const config = normalizeStudioConfigInput(source);
  for (const section of ['modeling', 'ui', 'viewer']) {
    if (config[section] !== undefined) target[section] = { ...(target[section] || {}), ...assertObject(config[section], `config.${section}`) };
  }
  if (hasOwn(config, 'export')) target.export = config.export;
}

function applyLegacyConfig(target, legacy) {
  if (!legacy) return;
  for (const [key, path] of Object.entries({
    propertiesProfile: ['modeling', 'propertiesProfile'],
    allowedNodeTypes: ['modeling', 'allowedNodeTypes'],
    allowedEdgeTypes: ['modeling', 'allowedEdgeTypes'],
    regions: ['ui', 'regions'],
    leftWidth: ['ui', 'leftWidth'],
    rightWidth: ['ui', 'rightWidth'],
    responsive: ['viewer', 'responsive'],
    projectionOptions: ['viewer', 'projectionOptions'],
    timeline: ['viewer', 'timeline'],
    runtimeDetails: ['viewer', 'runtimeDetails'],
    runtimeTraceOptions: ['viewer', 'runtimeTraceOptions'],
    formatRuntimeTime: ['viewer', 'formatRuntimeTime'],
    runtimeTimeFormat: ['viewer', 'runtimeTimeFormat'],
  })) {
    if (hasOwn(legacy, key) && legacy[key] !== undefined) assignPath(target, path[0], path[1], legacy[key]);
  }
  if (hasOwn(legacy, 'svgExport') && legacy.svgExport !== undefined) target.export = legacy.svgExport;
}

export function normalizeStudioConfig(config, { fallback = null, legacy = null } = {}) {
  const merged = {};
  applyKnownConfig(merged, fallback);
  applyKnownConfig(merged, config);
  applyLegacyConfig(merged, legacy);

  const modelingInput = merged.modeling === undefined ? {} : assertObject(merged.modeling, 'config.modeling');
  const uiInput = merged.ui === undefined ? {} : assertObject(merged.ui, 'config.ui');
  const viewerInput = merged.viewer === undefined ? {} : assertObject(merged.viewer, 'config.viewer');
  const sidebarInput = uiInput.sidebarWidth === undefined
    ? {}
    : assertObject(uiInput.sidebarWidth, 'config.ui.sidebarWidth');
  const leftWidth = hasOwn(uiInput, 'leftWidth') ? uiInput.leftWidth : sidebarInput.left;
  const rightWidth = hasOwn(uiInput, 'rightWidth') ? uiInput.rightWidth : sidebarInput.right;
  const controlSize = normalizeStudioControlSize(uiInput.controlSize);
  const allowedNodeTypes = optionalTypeList(modelingInput.allowedNodeTypes, 'config.modeling.allowedNodeTypes');
  const allowedEdgeTypes = optionalTypeList(modelingInput.allowedEdgeTypes, 'config.modeling.allowedEdgeTypes');
  const nodeLimits = normalizeNodeLimits(modelingInput.nodeLimits);
  const starterTask = normalizeStarterTaskConfig(modelingInput.starterTask);
  const validation = normalizeValidationConfig(modelingInput.validation);
  const responsive = viewerInput.responsive === undefined ? false : viewerInput.responsive;
  if (typeof responsive !== 'boolean') throw new TypeError('config.viewer.responsive must be a boolean.');

  const modeling = {
    propertiesProfile: normalizePropertiesProfile(modelingInput.propertiesProfile),
    ...(allowedNodeTypes ? { allowedNodeTypes } : {}),
    ...(allowedEdgeTypes ? { allowedEdgeTypes } : {}),
    ...(nodeLimits ? { nodeLimits } : {}),
    starterTask,
    validation,
  };
  const ui = {
    controlSize,
    // Keep omitted regions omitted: an explicit right='default' opts into the
    // Instance sidebar, whereas the mode default must survive get/setConfig.
    regions: Object.freeze(normalizeStudioRegions(uiInput.regions, {})),
    leftPanel: normalizeSidebarConfig(uiInput.leftPanel, 'left'),
    rightPanel: normalizeSidebarConfig(uiInput.rightPanel, 'right'),
    canvasHead: normalizeStudioCanvasHead(uiInput.canvasHead),
    sidebarWidth: Object.freeze({
      left: normalizeSidebarWidth(leftWidth, 244, 'config.ui.sidebarWidth.left'),
      right: normalizeSidebarWidth(rightWidth, 360, 'config.ui.sidebarWidth.right'),
    }),
  };
  const projectionOptions = normalizeProjectionOptions(viewerInput.projectionOptions);
  const timeline = optionalObject(viewerInput.timeline, 'config.viewer.timeline');
  const runtimeDetails = optionalObject(viewerInput.runtimeDetails, 'config.viewer.runtimeDetails');
  const runtimeTraceOptions = optionalObject(viewerInput.runtimeTraceOptions, 'config.viewer.runtimeTraceOptions');
  const formatRuntimeTime = viewerInput.formatRuntimeTime === undefined || viewerInput.formatRuntimeTime === null
    ? undefined
    : viewerInput.formatRuntimeTime;
  if (formatRuntimeTime !== undefined && typeof formatRuntimeTime !== 'function') {
    throw new TypeError('config.viewer.formatRuntimeTime must be a function.');
  }
  const runtimeTimeFormat = viewerInput.runtimeTimeFormat === undefined || viewerInput.runtimeTimeFormat === null
    ? undefined
    : optionalObject(viewerInput.runtimeTimeFormat, 'config.viewer.runtimeTimeFormat');
  const viewer = {
    responsive,
    ...(projectionOptions ? { projectionOptions } : {}),
    ...(timeline ? { timeline } : {}),
    ...(runtimeDetails ? { runtimeDetails } : {}),
    ...(runtimeTraceOptions ? { runtimeTraceOptions } : {}),
    ...(formatRuntimeTime ? { formatRuntimeTime } : {}),
    ...(runtimeTimeFormat ? { runtimeTimeFormat } : {}),
  };
  const exportOptions = merged.export === undefined || merged.export === null
    ? undefined
    : optionalObject(merged.export, 'config.export');

  return Object.freeze({
    modeling: Object.freeze(modeling),
    ui: Object.freeze(ui),
    viewer: Object.freeze(viewer),
    ...(exportOptions ? { export: exportOptions } : {}),
  });
}

export function createStudioUiContext(getMetrics) {
  return Object.freeze({
    get controlSize() { return getMetrics().controlSize; },
    get controlHeight() { return getMetrics().controlHeight; },
  });
}

export function applyStudioControlMetrics(root, metrics) {
  const properties = {
    '--nova-control-height': metrics.controlHeight,
    '--nova-header-height': metrics.headerHeight,
    '--nova-control-font-size': metrics.fontSize,
    '--nova-control-padding-inline': metrics.paddingInline,
    '--nova-mode-control-padding-inline': metrics.modePaddingInline,
    '--nova-control-icon-size': metrics.iconSize,
    '--nova-control-radius': metrics.radius,
    '--nova-mode-control-height': metrics.modeHeight,
    '--nova-mode-button-height': metrics.modeButtonHeight,
    '--nova-projection-button-height': metrics.projectionButtonHeight,
    '--nova-icon-button-size': metrics.iconButtonSize,
    '--nova-split-caret-width': metrics.splitCaretWidth,
  };
  for (const [name, value] of Object.entries(properties)) root.style.setProperty(name, value);
}
