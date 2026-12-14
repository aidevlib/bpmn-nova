import { createDefaultIconRegistry, hydrateIcons } from '../../icons/src/index.js';
import { createDefaultPaletteRegistry, PalettePanel } from '../../palette/src/index.js';
import { createDefaultPropertiesRegistry, PropertiesPanel } from '../../properties/src/index.js';
import { BpmnViewer } from '../../viewer/src/index.js';
import { ThemeController } from '../../theme/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { openSvgExportPreview } from '../../export-svg/src/index.js';
import { BpmnCanvas } from './canvas.js';
import { StudioSidebars } from './sidebars.js';
import { createPanelSelection, samePanelSelection } from './panel-selection.js';
import {
  applyStudioControlMetrics,
  createStudioUiContext,
  normalizeStudioConfig,
  normalizeStudioRegions,
  resolveStudioControlMetrics,
} from './config.js';
import { createDefaultContextMenuRegistry } from './context-menu.js';
import { createDefaultTemplateRegistry, createInteractionController } from './interactions.js';

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function iconNode(id, className = 'nova-icon nova-icon-sm') {
  const item = node('span', className);
  item.dataset.icon = id;
  return item;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const BRAND_MARK_SHAPES = Object.freeze([
  ['path', { class: 'nova-brand-left', d: 'M21.8 0H31.8L11.28 54H1.28C0.45 54 0 53.3 0.28 52.5L20.2 1.2C20.48 0.45 21.05 0 21.8 0Z' }],
  ['path', { class: 'nova-brand-top-arc', d: 'M38 0H41A27 27 0 0 1 67.85 24.2H54.72A14 14 0 0 0 41 13H33.06Z' }],
  ['path', { class: 'nova-brand-bottom', d: 'M54.72 29.8H67.85A27 27 0 0 1 44 53.83V40.68A14 14 0 0 0 54.72 29.8Z' }],
  ['path', { class: 'nova-brand-bottom', d: 'M22.42 41H38V54H17.48Z' }],
  ['rect', { class: 'nova-brand-pill-top', x: '29.5', y: '19', width: '14', height: '5.5', rx: '2.75' }],
  ['rect', { class: 'nova-brand-pill-bottom', x: '34.5', y: '29.5', width: '14', height: '5.5', rx: '2.75' }],
]);

function createBrandMarkSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'nova-studio-brand-svg');
  svg.setAttribute('viewBox', '0 0 68 54');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of BRAND_MARK_SHAPES) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
    svg.appendChild(shape);
  }
  return svg;
}

function mountSlot(slot, container, context) {
  if (!slot) return null;
  if (slot instanceof HTMLElement) { container.appendChild(slot); return null; }
  if (typeof slot === 'function') return slot(Object.defineProperties({ container }, Object.getOwnPropertyDescriptors(context)));
  return null;
}

function sameConfigValue(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left)
      && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => sameConfigValue(value, right[index]));
  }
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && sameConfigValue(left[key], right[key]));
}

const STUDIO_MODES = ['design', 'viewer', 'instance'];
const STUDIO_MODE_OPTIONS = Object.freeze([
  Object.freeze({ value: 'design', labelKey: 'shell.modes.design', iconId: 'ui.design' }),
  Object.freeze({ value: 'viewer', labelKey: 'shell.modes.viewer', iconId: 'ui.preview' }),
  Object.freeze({ value: 'instance', labelKey: 'shell.modes.instance', iconId: 'ui.trace' }),
]);
const STUDIO_SHELL_REGIONS = ['header', 'left', 'right', 'footer'];

function normalizeAllowedModes(allowedModes, { allowDefault = true } = {}) {
  if (allowDefault && (allowedModes === undefined || allowedModes === null)) return [...STUDIO_MODES];
  if (!Array.isArray(allowedModes)) throw new Error('allowedModes must be an array of Studio modes.');
  if (!allowedModes.length || allowedModes.some((mode) => !STUDIO_MODES.includes(mode)) || new Set(allowedModes).size !== allowedModes.length) {
    throw new Error('allowedModes must contain one or more unique design, viewer, or instance modes.');
  }
  return [...allowedModes];
}

export class BpmnStudioShell {
  constructor(options = {}) {
    const {
      container,
      studio,
      config,
      iconRegistry = createDefaultIconRegistry(),
      paletteRegistry = createDefaultPaletteRegistry(),
      propertiesRegistry = null,
      templateRegistry = createDefaultTemplateRegistry(),
      contextMenuRegistry = createDefaultContextMenuRegistry(),
      rendererOptions = {},
      nodeSubtitleResolver = rendererOptions.nodeSubtitleResolver,
      edgeLabelResolver = rendererOptions.edgeLabelResolver,
      nodeDecorationResolver = rendererOptions.nodeDecorationResolver,
      elementBadges = rendererOptions.elementBadges,
      quickMenuProvider = rendererOptions.quickMenuProvider || null,
      readOnly = undefined,
      onDuplicateElements = null,
      slots = {},
      layout = null,
      regions = null,
      runtime = null,
      mode = 'design',
      allowedModes = null,
      projection = undefined,
      responsive = false,
      projectionOptions = null,
      leftWidth = 244,
      rightWidth = 360,
      timeline,
      runtimeDetails,
      runtimeTraceOptions,
      formatRuntimeTime,
      runtimeTimeFormat,
      theme = null,
      runtimeAppearance = null,
      svgExport = null,
      onThemeChange = null,
      i18n = null,
      locale,
      messages,
    } = options;
    if (!container || !studio) throw new Error('BpmnStudioShell requires container and studio.');
    const configuredRegions = regions !== null && regions !== undefined
      || config?.ui?.regions !== null && config?.ui?.regions !== undefined;
    if (typeof layout === 'function' && configuredRegions) {
      throw new Error('BpmnStudioShell options "layout" and "regions" cannot be used together.');
    }
    const hasExplicitLocale = locale !== undefined || messages !== undefined;
    if (i18n) {
      this._ownsI18n = false;
      this._sharesStudioI18n = Boolean(studio?.i18n && i18n === studio.i18n);
      this.i18n = resolveI18n(i18n);
    } else if (studio?.i18n) {
      this._ownsI18n = false;
      this._sharesStudioI18n = true;
      this.i18n = resolveI18n(studio.i18n);
      if (hasExplicitLocale) {
        if (typeof studio.setLocale === 'function') studio.setLocale(locale, messages);
        else this.i18n.setLocale(locale, messages);
      }
    } else {
      this._ownsI18n = true;
      this._sharesStudioI18n = false;
      this.i18n = createI18n({ locale, messages });
    }
    const fallbackConfig = {
      viewer: {
        timeline: rendererOptions.timeline,
        runtimeDetails: rendererOptions.runtimeDetails,
        runtimeTraceOptions: rendererOptions.runtimeTraceOptions,
        formatRuntimeTime: rendererOptions.formatRuntimeTime,
        runtimeTimeFormat: rendererOptions.runtimeTimeFormat,
      },
      export: rendererOptions.svgExport,
    };
    const legacyConfig = {};
    for (const name of ['regions', 'leftWidth', 'rightWidth', 'responsive', 'projectionOptions', 'timeline', 'runtimeDetails', 'runtimeTraceOptions', 'formatRuntimeTime', 'runtimeTimeFormat', 'svgExport']) {
      if (Object.prototype.hasOwnProperty.call(options, name)) legacyConfig[name] = options[name];
    }
    const normalizedConfig = normalizeStudioConfig(config, { fallback: fallbackConfig, legacy: legacyConfig });
    const resolvedUi = normalizedConfig.ui;
    const resolvedViewer = normalizedConfig.viewer;
    const resolvedAllowedModes = normalizeAllowedModes(allowedModes);
    const resolvedMode = resolvedAllowedModes.includes(mode) ? mode : resolvedAllowedModes[0];
    const instanceProjection = projection || (resolvedViewer.responsive ? 'auto' : 'approval');
    const activeProjection = resolvedMode === 'instance' ? instanceProjection : 'standard';
    Object.assign(this, {
      container,
      studio,
      iconRegistry,
      paletteRegistry,
      templateRegistry,
      contextMenuRegistry,
      rendererOptions: {
        ...rendererOptions,
        nodeSubtitleResolver,
        edgeLabelResolver,
        nodeDecorationResolver,
        elementBadges,
        quickMenuProvider,
        timeline: resolvedViewer.timeline,
        runtimeDetails: resolvedViewer.runtimeDetails,
        runtimeTraceOptions: resolvedViewer.runtimeTraceOptions,
        formatRuntimeTime: resolvedViewer.formatRuntimeTime,
        runtimeTimeFormat: resolvedViewer.runtimeTimeFormat,
      },
      _onDuplicateElements: typeof onDuplicateElements === 'function' ? onDuplicateElements : null,
      slots,
      runtime,
      mode: resolvedMode,
      allowedModes: resolvedAllowedModes,
      projection: activeProjection,
      _instanceProjection: instanceProjection,
      _projectionExplicit: projection !== undefined,
      responsive: resolvedViewer.responsive,
      projectionOptions: resolvedViewer.projectionOptions || null,
      runtimeAppearance,
      svgExport: normalizedConfig.export || null,
      _usesCustomLayout: typeof layout === 'function',
      _regions: normalizeStudioRegions(resolvedUi.regions),
      _config: normalizedConfig,
      _configFallback: fallbackConfig,
      _legacyConfig: legacyConfig,
      _controlMetrics: resolveStudioControlMetrics(resolvedUi.controlSize),
    });
    this.ui = createStudioUiContext(() => this._controlMetrics);
    this.propertiesRegistry = propertiesRegistry || createDefaultPropertiesRegistry({ studio, i18n: this.i18n });
    this.interactions = createInteractionController({ studio, templates: templateRegistry });
    this._cleanups = [];
    this._instances = [];
    this._modeListeners = new Set();
    this._validationListeners = new Set();
    this._panelSelectionListeners = new Set();
    this._panelSelection = Object.freeze({ selection: null, selectedElement: null, trace: null });
    this._modeViewports = new Map();
    this._destroyed = false;
    this._svgExportPreview = null;
    this.actions = Object.freeze({
      undo: () => this.studio.undo(),
      redo: () => this.studio.redo(),
      beautify: (options) => {
        this.studio.commands.beautify(options);
        requestAnimationFrame(() => this._fitActive());
      },
      rerouteEdges: (options) => {
        this.studio.commands.rerouteEdges(options);
        requestAnimationFrame(() => this._fitActive());
      },
      fitView: () => this.fitView(),
      validate: () => this._runValidation('toolbar'),
      importXml: (xml, engine) => this.studio.importXml(xml, engine),
      exportXml: (engine, options) => this.studio.exportXml(engine, options),
      exportSvg: (options) => this.exportSvg(options),
      openSvgExportPreview: (options) => this.openSvgExportPreview(options),
    });
    if (readOnly !== undefined && typeof studio.setReadOnly === 'function') {
      studio.setReadOnly(Boolean(readOnly));
    }
    this.container.classList.add('nova-studio-shell');
    if (typeof this.container.classList?.toggle === 'function') {
      this.container.classList.toggle('is-design-readonly', Boolean(studio.readOnly));
    } else if (studio.readOnly) {
      this.container.classList?.add?.('is-design-readonly');
    } else {
      this.container.classList?.remove?.('is-design-readonly');
    }
    this.themeController = new ThemeController({ root: this.container, theme, onChange: onThemeChange });
    applyStudioControlMetrics(this.container, this._controlMetrics);
    this.container.style.setProperty('--nova-left-width', `${resolvedUi.sidebarWidth.left}px`);
    this.container.style.setProperty('--nova-right-width', `${resolvedUi.sidebarWidth.right}px`);
    const context = {
      studio,
      shell: this,
      i18n: this.i18n,
      getLocale: () => this.getLocale(),
      setLocale: (nextLocale, nextMessages) => this.setLocale(nextLocale, nextMessages),
      actions: this.actions,
      ui: this.ui,
      getState: () => this.studio.getState(),
      subscribe: (listener) => this.studio.subscribe(listener),
      getMode: () => this.getMode(),
      getAllowedModes: () => this.getAllowedModes(),
      subscribeMode: (listener) => this.subscribeMode(listener),
      subscribeValidation: (listener) => this.subscribeValidation(listener),
      getSidebarState: () => this.getSidebarState(),
      setSidebarCollapsed: (side, collapsed) => this.setSidebarCollapsed(side, collapsed),
      subscribeSidebarChange: (listener) => this.subscribeSidebarChange(listener),
      getPanelSelection: () => this.getPanelSelection(),
      subscribePanelSelection: (listener) => this.subscribePanelSelection(listener),
      iconRegistry,
      paletteRegistry,
      propertiesRegistry: this.propertiesRegistry,
      templateRegistry,
      contextMenuRegistry,
      interactions: this.interactions,
    };
    const mount = {
      canvas: (host, options = {}) => this._mountCanvas(host, options),
      palette: (host, options = {}) => this._mountPalette(host, options),
      properties: (host, options = {}) => this._mountProperties(host, options),
    };
    if (typeof layout === 'function') {
      const cleanup = layout({ container, ...context, mount });
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
    } else this._buildDefault(context, mount);
    if (!this._usesCustomLayout) {
      this._updatePanelSelection();
      this._recordCleanup(this.studio.subscribe((event) => {
        if (['selectionChanged', 'modelChanged', 'scopeChanged'].includes(event.type)) this._updatePanelSelection();
      }));
      this._recordCleanup(this.i18n.subscribe(() => this._syncLocaleChrome()));
    }
  }

  _t(key, params) {
    return this.i18n.t(key, params);
  }

  setLocale(locale, messages) {
    if (this._sharesStudioI18n && typeof this.studio?.setLocale === 'function') {
      this.studio.setLocale(locale, messages);
    } else {
      this.i18n.setLocale(locale, messages);
    }
    return this.getLocale();
  }

  getLocale() {
    return this.i18n.getState();
  }

  _buildDefault(context, mount) {
    this.container.innerHTML = '';
    const header = node('header', 'nova-studio-header');
    const brand = node('div', 'nova-studio-brand');
    const brandMark = node('span', 'nova-studio-brand-mark');
    brandMark.appendChild(createBrandMarkSvg());
    const brandCopy = node('div', 'nova-studio-brand-copy');
    brandCopy.append(node('strong', '', 'BPMN Nova'), node('span', '', this.studio.model.name));
    brand.append(brandMark, brandCopy);
    const modeSwitch = node('nav', 'nova-studio-mode-switch');
    modeSwitch.setAttribute('aria-label', this._t('shell.modeAria'));
    const modeButtons = new Map();
    const projectionSwitch = node('nav', 'nova-studio-projection-switch is-hidden');
    projectionSwitch.setAttribute('aria-label', this._t('shell.projectionAria'));
    const projectionButtons = new Map();
    const centerControls = node('div', 'nova-studio-center-controls');
    centerControls.append(modeSwitch, projectionSwitch);
    const tools = node('div', 'nova-studio-tools');
    const tool = (label, title, action, className = '', iconId = null, target = tools) => {
      const button = node('button', `nova-studio-tool ${className}`.trim()); button.type = 'button'; button.title = title;
      if (iconId) button.appendChild(iconNode(iconId));
      if (label) button.appendChild(node('span', '', label));
      button.addEventListener('click', action); target.appendChild(button); return button;
    };

    const divider = () => tools.appendChild(node('span', 'nova-studio-tool-divider'));
    const undo = tool('', this._t('shell.tools.undo'), () => this.actions.undo(), 'is-icon', 'ui.undo');
    const redo = tool('', this._t('shell.tools.redo'), () => this.actions.redo(), 'is-icon', 'ui.redo');
    divider();
    const beautifySplit = node('div', 'nova-studio-beautify-split');
    const beautifyButton = node('button', 'nova-studio-tool nova-studio-beautify is-magic');
    beautifyButton.type = 'button';
    beautifyButton.title = this._t('shell.tools.beautifyTitle');
    const beautifyButtonLabel = node('span', '', this._t('shell.tools.beautify'));
    beautifyButton.append(iconNode('ui.magic'), beautifyButtonLabel);
    beautifyButton.addEventListener('click', () => this._runBeautify());
    const beautifyCaret = node('button', 'nova-studio-tool nova-studio-beautify-caret is-magic');
    beautifyCaret.type = 'button';
    beautifyCaret.title = this._t('shell.tools.beautifyStrategyTitle');
    beautifyCaret.appendChild(iconNode('ui.chevron', 'nova-icon nova-icon-xs'));
    const beautifyMenu = node('div', 'nova-studio-beautify-menu is-hidden');
    const beautifyMenuTitle = node('div', 'nova-studio-beautify-title', this._t('shell.tools.beautifyMenuTitle'));
    beautifyMenu.append(beautifyMenuTitle);
    const density = node('div', 'nova-studio-density');
    const densityButtons = new Map();
    for (const item of [
      { value: 'compact', labelKey: 'shell.density.compact' },
      { value: 'balanced', labelKey: 'shell.density.balanced' },
      { value: 'spacious', labelKey: 'shell.density.spacious' },
    ]) {
      const button = node('button', '', this._t(item.labelKey));
      button.type = 'button';
      button.setAttribute('data-density', item.value);
      button.addEventListener('click', () => {
        this.studio.commands.updateProcess({ settings: { layoutDensity: item.value } });
        this._syncDensityButtons();
      });
      densityButtons.set(item.value, { button, labelKey: item.labelKey });
      density.appendChild(button);
    }
    beautifyMenu.appendChild(density);
    const actionList = node('div', 'nova-studio-beautify-actions');
    const beautifyActionRefs = [];
    for (const item of [
      { value: 'horizontal', iconId: 'ui.layoutHorizontal', labelKey: 'shell.beautifyActions.horizontal', hintKey: 'shell.beautifyActions.horizontalHint' },
      { value: 'vertical', iconId: 'ui.layoutVertical', labelKey: 'shell.beautifyActions.vertical', hintKey: 'shell.beautifyActions.verticalHint' },
      { value: 'routing', iconId: 'ui.routeRounded', labelKey: 'shell.beautifyActions.routing', hintKey: 'shell.beautifyActions.routingHint' },
      { value: 'smooth', iconId: 'ui.routeSmooth', labelKey: 'shell.beautifyActions.smooth', hintKey: 'shell.beautifyActions.smoothHint' },
    ]) {
      const button = node('button', 'nova-studio-beautify-action');
      button.type = 'button';
      button.setAttribute('data-beautify', item.value);
      const strong = node('strong', '', this._t(item.labelKey));
      const small = node('small', '', this._t(item.hintKey));
      button.append(iconNode(item.iconId, 'nova-icon nova-studio-beautify-action-icon'), strong, small);
      button.addEventListener('click', () => {
        this._runBeautify(item.value);
        beautifyMenu.classList.add('is-hidden');
      });
      beautifyActionRefs.push({ strong, small, labelKey: item.labelKey, hintKey: item.hintKey });
      actionList.appendChild(button);
    }
    beautifyMenu.appendChild(actionList);
    beautifyCaret.addEventListener('click', (event) => {
      event.stopPropagation();
      beautifyMenu.classList.toggle('is-hidden');
      this._syncDensityButtons();
    });
    beautifySplit.append(beautifyButton, beautifyCaret, beautifyMenu);
    tools.appendChild(beautifySplit);
    const headerActions = node('div', 'nova-studio-header-actions');
    let validateButton = null;
    let importButton = null;
    let exportMenu = null;
    let exportButton = null;
    let exportButtonLabel = null;
    let exportPopover = null;
    let exportSvgStrong = null;
    let exportSvgSmall = null;
    let exportBpmnButton = null;
    let exportBpmnStrong = null;
    let exportBpmnSmall = null;
    if (!this.slots.headerActions) {
      const importInput = node('input', 'nova-studio-import-input');
      importInput.type = 'file';
      importInput.accept = '.bpmn,.xml,.bpmn20.xml,text/xml,application/xml';
      importInput.hidden = true;
      validateButton = tool(this._t('shell.tools.validate'), this._t('shell.tools.validateTitle'), () => this.actions.validate(), 'nova-studio-validate', null, headerActions);
      importButton = tool(this._t('shell.tools.import'), this._t('shell.tools.importTitle'), () => importInput.click(), 'nova-studio-import', null, headerActions);
      exportMenu = node('div', 'nova-studio-export-menu');
      exportButton = node('button', 'nova-studio-tool nova-studio-export is-primary');
      exportButton.type = 'button';
      exportButton.title = this._t('shell.tools.exportTitle');
      exportButtonLabel = node('span', '', this._t('shell.tools.export'));
      exportButton.append(exportButtonLabel, iconNode('ui.chevron', 'nova-icon nova-icon-xs'));
      exportPopover = node('div', 'nova-studio-export-popover is-hidden');
      const exportSvgButton = node('button', 'nova-studio-export-option');
      exportSvgButton.type = 'button';
      exportSvgStrong = node('strong', '', this._t('shell.tools.exportSvg'));
      exportSvgSmall = node('small', '', this._t('shell.tools.exportSvgHint'));
      exportSvgButton.append(iconNode('ui.preview'), exportSvgStrong, exportSvgSmall);
      exportSvgButton.addEventListener('click', () => {
        exportPopover.classList.add('is-hidden');
        exportButton.focus({ preventScroll: true });
        this.actions.openSvgExportPreview();
      });
      exportBpmnButton = node('button', 'nova-studio-export-option');
      exportBpmnButton.type = 'button';
      exportBpmnStrong = node('strong', '', this._t('shell.tools.exportBpmn'));
      exportBpmnSmall = node('small', '', this._t('shell.tools.exportBpmnHint'));
      exportBpmnButton.append(iconNode('ui.design'), exportBpmnStrong, exportBpmnSmall);
      exportBpmnButton.addEventListener('click', () => {
        exportPopover.classList.add('is-hidden');
        this._exportBpmn();
      });
      exportPopover.append(exportSvgButton, exportBpmnButton);
      exportButton.addEventListener('click', (event) => {
        event.stopPropagation();
        exportPopover.classList.toggle('is-hidden');
      });
      exportMenu.append(exportButton, exportPopover);
      headerActions.append(exportMenu, importInput);
      importInput.addEventListener('change', async () => {
        const file = importInput.files?.[0];
        if (!file) return;
        try {
          this.actions.importXml(await file.text(), this.studio.model.engine);
          this._setStatus(this._t('shell.status.importedBpmn'), 'ok');
          requestAnimationFrame(() => this._fitActive());
        } catch (error) {
          this._setStatus(this._t('shell.status.importFailed', { message: error.message }), 'error');
        } finally {
          importInput.value = '';
        }
      });
    }
    tools.appendChild(headerActions);
    header.append(brand, centerControls, tools);

    const body = node('div', 'nova-studio-body');
    const left = node('aside', 'nova-studio-left');
    const canvasColumn = node('section', 'nova-studio-canvas-column');
    const canvasStage = node('div', 'nova-studio-canvas-stage');
    const canvasHost = node('main', 'nova-studio-canvas');
    const floatingHead = node('div', 'nova-studio-canvas-floating-head');
    const editingMode = node('strong', 'nova-studio-editing-mode');
    const editingModeLabel = node('span', 'nova-studio-editing-mode-label', this._t('shell.canvasHead.editingMode'));
    editingMode.append(iconNode('ui.design', 'nova-icon nova-icon-xs'), editingModeLabel);
    const scopeBack = node('button', 'nova-studio-scope-back');
    scopeBack.type = 'button';
    scopeBack.hidden = true;
    const scopeBackLabel = node('span', '', this._t('shell.canvasHead.back'));
    scopeBack.append(iconNode('ui.leaveScope', 'nova-icon nova-icon-sm'), scopeBackLabel);
    scopeBack.addEventListener('click', () => this.studio.leaveScope());
    const scopeNav = node('nav', 'nova-studio-scope-nav');
    scopeNav.setAttribute('aria-label', this._t('shell.canvasHead.scopeNavAria'));
    floatingHead.append(editingMode, scopeBack, scopeNav);
    canvasStage.append(canvasHost, floatingHead);
    const statusbar = node('footer', 'nova-studio-statusbar');
    const statusLeft = node('div', 'nova-studio-status-left');
    this._statusDot = node('i', 'is-ok');
    this._statusText = node('span', '', this._t('shell.status.ready'));
    statusLeft.append(this._statusDot, this._statusText);
    const viewportTools = node('div', 'nova-studio-viewport-tools');
    const viewportTool = (label, title, action, className = '', iconId = null) => {
      const button = node('button', className); button.type = 'button'; button.title = title;
      if (iconId) button.appendChild(iconNode(iconId));
      if (label) button.appendChild(node('span', '', label));
      button.addEventListener('click', action); viewportTools.appendChild(button); return button;
    };
    const zoomOutBtn = viewportTool('', this._t('shell.viewport.zoomOut'), () => this._zoomActive(0.9), '', 'ui.zoomOut');
    this._zoomText = node('span', 'nova-studio-zoom-text', '100%');
    viewportTools.appendChild(this._zoomText);
    const zoomInBtn = viewportTool('', this._t('shell.viewport.zoomIn'), () => this._zoomActive(1.1), '', 'ui.zoomIn');
    viewportTools.appendChild(node('span', 'nova-studio-status-divider'));
    const actualSizeBtn = viewportTool('1:1', this._t('shell.viewport.actualSize'), () => this._actualSize(), 'is-text');
    const fitViewBtn = viewportTool('', this._t('shell.viewport.fitView'), () => this._fitActive(), 'is-fit', 'ui.fitView');
    statusbar.append(statusLeft, viewportTools);
    canvasColumn.append(canvasStage, statusbar);
    const right = node('aside', 'nova-studio-right');
    const leftContent = node('div', 'nova-studio-sidebar-content nova-studio-left-content');
    const rightContent = node('div', 'nova-studio-sidebar-content nova-studio-right-content');
    left.appendChild(leftContent);
    right.appendChild(rightContent);
    body.append(left, canvasColumn, right);
    this.container.append(header, body);
    hydrateIcons(this.container, this.iconRegistry);
    this._localeRefs = {
      undo,
      redo,
      beautifyButton,
      beautifyButtonLabel,
      beautifyCaret,
      beautifyMenuTitle,
      densityButtons,
      beautifyActionRefs,
      validateButton,
      importButton,
      exportButton,
      exportButtonLabel,
      exportSvgStrong,
      exportSvgSmall,
      exportBpmnStrong,
      exportBpmnSmall,
      editingModeLabel,
      scopeBackLabel,
      zoomOutBtn,
      zoomInBtn,
      actualSizeBtn,
      fitViewBtn,
    };
    Object.assign(this, {
      _header: header,
      _headerStart: brand,
      _headerActions: headerActions,
      _body: body,
      _left: left,
      _right: right,
      _leftContent: leftContent,
      _rightContent: rightContent,
      _canvasColumn: canvasColumn,
      _footer: statusbar,
      _canvasHost: canvasHost,
      _floatingHead: floatingHead,
      _editingMode: editingMode,
      _scopeBack: scopeBack,
      _scopeNav: scopeNav,
      _modeButtons: modeButtons,
      _modeSwitch: modeSwitch,
      _projectionSwitch: projectionSwitch,
      _projectionButtons: projectionButtons,
      _viewportTools: viewportTools,
      _designControls: [undo, redo, beautifySplit, validateButton, importButton].filter(Boolean),
      _exportMenu: exportMenu,
      _exportPopover: exportPopover,
      _exportBpmnButton: exportBpmnButton,
      _defaultContext: context,
      _defaultMount: mount,
      _usesDefaultProperties: !this.slots.right,
    });
    this._sidebars = new StudioSidebars(this, { body, left, right, leftContent, rightContent });
    this._rebuildModeButtons();
    this._rebuildProjectionButtons();
    this.canvas = mount.canvas(canvasHost, {
      rendererOptions: {
        ...this.rendererOptions,
        onViewportChange: (viewport) => {
          this._zoomText.textContent = `${Math.round(viewport.zoom * 100)}%`;
          this.rendererOptions.onViewportChange?.(viewport);
        },
      },
    });
    this._renderScopePath();
    if (this.slots.left) this._recordCleanup(mountSlot(this.slots.left, leftContent, { ...context, canvas: this.canvas }));
    else this.palette = mount.palette(leftContent, { canvas: this.canvas });
    this._setRightSlot(this.slots.right);
    const mountHeaderActions = () => {
      if (this.slots.headerActions) {
        this._recordCleanup(mountSlot(this.slots.headerActions, headerActions, { ...context, canvas: this.canvas }));
      }
    };
    if (this.slots.header) {
      header.innerHTML = '';
      this._recordCleanup(mountSlot(this.slots.header, header, { ...context, canvas: this.canvas }));
    } else if (this.slots.headerStart) {
      brand.innerHTML = '';
      this._recordCleanup(mountSlot(this.slots.headerStart, brand, { ...context, canvas: this.canvas }));
      mountHeaderActions();
    } else mountHeaderActions();
    if (this.slots.footer) { statusbar.innerHTML = ''; this._recordCleanup(mountSlot(this.slots.footer, statusbar, { ...context, canvas: this.canvas })); }
    hydrateIcons(this.container, this.iconRegistry);
    this._offState = this.studio.subscribe((event) => {
      if (event.type === 'historyChanged' || event.type === 'modelChanged' || event.type === 'readOnlyChanged') {
        const ro = Boolean(this.studio.readOnly);
        undo.disabled = ro || !this.studio.history.canUndo;
        redo.disabled = ro || !this.studio.history.canRedo;
        beautifyButton.disabled = ro;
        beautifyCaret.disabled = ro;
        if (importButton) importButton.disabled = ro;
        this.container.classList.toggle('is-design-readonly', ro);
        if (this._localeRefs?.editingModeLabel) {
          this._localeRefs.editingModeLabel.textContent = this._t(ro ? 'shell.canvasHead.readOnlyMode' : 'shell.canvasHead.editingMode');
        }
        if (event.type !== 'readOnlyChanged') {
          brandCopy.querySelector('span').textContent = this.studio.model.name;
          if (this.viewer) this.viewer.setModel(this.studio.model);
          this._syncDensityButtons();
          const graph = this.studio.getActiveGraph();
          this._setStatus(this._t('shell.status.graphSummary', { nodes: graph.nodes.length, edges: graph.edges.length }), 'ok');
        }
      }
      if (event.type === 'elementsDuplicated') this._onDuplicateElements?.(event.idMap, event);
      if (event.type === 'scopeChanged' || event.type === 'modelChanged') this._renderScopePath();
      if (event.type === 'scopeChanged') {
        const graph = this.studio.getActiveGraph();
        this._setStatus(this._t('shell.status.graphSummary', { nodes: graph.nodes.length, edges: graph.edges.length }), 'ok');
      }
    });
    this._cleanups.push(this._offState);
    const initialReadOnly = Boolean(this.studio.readOnly);
    undo.disabled = initialReadOnly || !this.studio.history.canUndo;
    redo.disabled = initialReadOnly || !this.studio.history.canRedo;
    beautifyButton.disabled = initialReadOnly;
    beautifyCaret.disabled = initialReadOnly;
    if (importButton) importButton.disabled = initialReadOnly;
    if (this._localeRefs?.editingModeLabel && initialReadOnly) {
      this._localeRefs.editingModeLabel.textContent = this._t('shell.canvasHead.readOnlyMode');
    }
    const initialGraph = this.studio.getActiveGraph();
    this._setStatus(this._t('shell.status.graphSummary', { nodes: initialGraph.nodes.length, edges: initialGraph.edges.length }), 'ok');
    const closeBeautify = (event) => {
      if (!beautifySplit.contains(event.target)) beautifyMenu.classList.add('is-hidden');
      if (exportMenu && !exportMenu.contains(event.target)) exportPopover.classList.add('is-hidden');
    };
    document.addEventListener('click', closeBeautify);
    this._cleanups.push(() => document.removeEventListener('click', closeBeautify));
    this._syncDensityButtons();
    this._setMode(this.mode, { force: true, emit: false });
  }

  _syncLocaleChrome() {
    if (this._destroyed) return;
    const refs = this._localeRefs;
    if (this._modeSwitch) this._modeSwitch.setAttribute('aria-label', this._t('shell.modeAria'));
    if (this._projectionSwitch) this._projectionSwitch.setAttribute('aria-label', this._t('shell.projectionAria'));
    if (refs) {
      if (refs.undo) refs.undo.title = this._t('shell.tools.undo');
      if (refs.redo) refs.redo.title = this._t('shell.tools.redo');
      if (refs.beautifyButton) refs.beautifyButton.title = this._t('shell.tools.beautifyTitle');
      if (refs.beautifyButtonLabel) refs.beautifyButtonLabel.textContent = this._t('shell.tools.beautify');
      if (refs.beautifyCaret) refs.beautifyCaret.title = this._t('shell.tools.beautifyStrategyTitle');
      if (refs.beautifyMenuTitle) refs.beautifyMenuTitle.textContent = this._t('shell.tools.beautifyMenuTitle');
      refs.densityButtons?.forEach(({ button, labelKey }) => { button.textContent = this._t(labelKey); });
      refs.beautifyActionRefs?.forEach(({ strong, small, labelKey, hintKey }) => {
        strong.textContent = this._t(labelKey);
        small.textContent = this._t(hintKey);
      });
      if (refs.validateButton) {
        refs.validateButton.title = this._t('shell.tools.validateTitle');
        const span = refs.validateButton.querySelector('span');
        if (span) span.textContent = this._t('shell.tools.validate');
      }
      if (refs.importButton) {
        refs.importButton.title = this._t('shell.tools.importTitle');
        const span = refs.importButton.querySelector('span');
        if (span) span.textContent = this._t('shell.tools.import');
      }
      if (refs.exportButton) refs.exportButton.title = this._t('shell.tools.exportTitle');
      if (refs.exportButtonLabel) refs.exportButtonLabel.textContent = this._t('shell.tools.export');
      if (refs.exportSvgStrong) refs.exportSvgStrong.textContent = this._t('shell.tools.exportSvg');
      if (refs.exportSvgSmall) refs.exportSvgSmall.textContent = this._t('shell.tools.exportSvgHint');
      if (refs.exportBpmnStrong) refs.exportBpmnStrong.textContent = this._t('shell.tools.exportBpmn');
      if (refs.exportBpmnSmall) refs.exportBpmnSmall.textContent = this._t('shell.tools.exportBpmnHint');
      if (refs.editingModeLabel) refs.editingModeLabel.textContent = this._t(this.studio.readOnly ? 'shell.canvasHead.readOnlyMode' : 'shell.canvasHead.editingMode');
      if (refs.scopeBackLabel) refs.scopeBackLabel.textContent = this._t('shell.canvasHead.back');
      if (refs.zoomOutBtn) refs.zoomOutBtn.title = this._t('shell.viewport.zoomOut');
      if (refs.zoomInBtn) refs.zoomInBtn.title = this._t('shell.viewport.zoomIn');
      if (refs.actualSizeBtn) refs.actualSizeBtn.title = this._t('shell.viewport.actualSize');
      if (refs.fitViewBtn) refs.fitViewBtn.title = this._t('shell.viewport.fitView');
    }
    if (this._scopeNav) this._scopeNav.setAttribute('aria-label', this._t('shell.canvasHead.scopeNavAria'));
    this._rebuildModeButtons();
    this._rebuildProjectionButtons();
    this._renderScopePath();
    this._syncProjectionChrome();
    this._sidebars?.apply({ animate: false });
    if (this.mode !== 'design') this._renderReadonlyDetails(this._readonlyPanelDetails());
  }

  _syncCanvasHead() {
    if (!this._floatingHead) return;
    const { editingMode, scopePath } = this._config.ui.canvasHead;
    const path = this.studio.getState().scopePath || [];
    const nested = path.length > 1;
    const showScopePath = scopePath === 'always' || nested;
    if (this._editingMode) this._editingMode.hidden = !editingMode;
    if (this._scopeNav) this._scopeNav.hidden = !showScopePath;
    // With nothing to show the head takes no space and no pointer events.
    this._floatingHead.hidden = !editingMode && !showScopePath;
  }

  _renderScopePath() {
    if (!this._scopeNav) return;
    this._scopeNav.replaceChildren();
    const path = this.studio.getState().scopePath || [];
    const parent = path.length > 1 ? path[path.length - 2] : null;
    this._syncCanvasHead();
    this._scopeBack.hidden = !parent;
    if (parent) {
      const backLabel = this._t('shell.canvasHead.backToParent', { name: parent.name });
      this._scopeBack.title = backLabel;
      this._scopeBack.setAttribute('aria-label', backLabel);
    } else {
      this._scopeBack.removeAttribute('title');
      this._scopeBack.removeAttribute('aria-label');
    }
    path.forEach((item, index) => {
      if (index) {
        const separator = iconNode('ui.chevron', 'nova-icon nova-icon-xs nova-studio-scope-separator');
        separator.setAttribute('aria-hidden', 'true');
        this._scopeNav.appendChild(separator);
      }
      if (index === path.length - 1) {
        const current = node('span', 'nova-studio-scope-current', item.name);
        current.title = item.name;
        current.setAttribute('aria-current', 'page');
        this._scopeNav.appendChild(current);
        return;
      }
      const button = node('button', `nova-studio-scope-ancestor${index === 0 ? ' is-root' : ''}`, item.name);
      button.type = 'button';
      button.title = this._t('shell.canvasHead.backToScope', { name: item.name });
      button.addEventListener('click', () => this.studio.navigateToScope(item.id));
      this._scopeNav.appendChild(button);
    });
    hydrateIcons(this._scopeNav, this.iconRegistry);
  }

  _runBeautify(action = null) {
    const settings = this.studio.model.settings || {};
    if (action === 'routing') this.actions.rerouteEdges({ edgeStyle: 'rounded' });
    else if (action === 'smooth') this.actions.rerouteEdges({ edgeStyle: 'smooth' });
    else this.actions.beautify({
      direction: action || settings.direction || 'horizontal',
      density: settings.layoutDensity || 'balanced',
      edgeStyle: settings.edgeStyle || 'rounded',
    });
  }

  _syncDensityButtons() {
    if (!this.container?.querySelectorAll) return;
    const value = this.studio.model.settings?.layoutDensity || 'balanced';
    this.container.querySelectorAll('[data-density]').forEach((button) => button.classList.toggle('is-active', button.dataset.density === value));
  }

  _rebuildModeButtons() {
    if (!this._modeSwitch) return;
    this._modeSwitch.replaceChildren();
    this._modeButtons = new Map();
    // A switch with a single option has nothing to switch to, so it is not rendered.
    const single = this.allowedModes.length <= 1;
    this._modeSwitch.classList.toggle('is-hidden', single);
    if (single) return;
    for (const item of STUDIO_MODE_OPTIONS.filter(({ value }) => this.allowedModes.includes(value))) {
      const label = this._t(item.labelKey);
      const button = node('button');
      const active = item.value === this.mode;
      button.type = 'button';
      button.setAttribute('data-mode', item.value);
      button.setAttribute('aria-label', this._t('shell.modeSwitchTo', { label }));
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
      button.append(iconNode(item.iconId, 'nova-icon nova-icon-xs'), node('span', '', label));
      button.addEventListener('click', () => this.setMode(item.value, 'toolbar'));
      this._modeButtons.set(item.value, button);
      this._modeSwitch.appendChild(button);
    }
    hydrateIcons(this._modeSwitch, this.iconRegistry);
  }

  _rebuildProjectionButtons() {
    if (!this._projectionSwitch) return;
    this._projectionSwitch.replaceChildren();
    this._projectionButtons = new Map();
    // Default zh-CN projection labels: 实际路径 / 完整 BPMN
    const options = this.projectionOptions || [
      { value: this.responsive ? 'auto' : 'approval', label: this._t('shell.projections.approval') },
      { value: 'standard', label: this._t('shell.projections.standard') },
    ];
    for (const item of options) {
      const button = node('button', '', item.label);
      button.type = 'button';
      button.dataset.projection = item.value;
      button.addEventListener('click', () => this.setProjection(item.value));
      this._projectionButtons.set(item.value, button);
      this._projectionSwitch.appendChild(button);
    }
    hydrateIcons(this._projectionSwitch, this.iconRegistry);
    this._syncProjectionButtons();
  }

  _syncModeChrome() {
    this._modeButtons?.forEach((button, value) => {
      const active = value === this.mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const readonly = this.mode !== 'design';
    this._body?.classList.toggle('is-readonly', readonly);
    this._applyRegions({ fit: false });
    this._floatingHead?.classList.toggle('is-hidden', readonly);
    this._syncCanvasHead();
    this._designControls?.forEach((control) => control.classList.toggle('is-hidden-by-mode', readonly));
    this._projectionSwitch?.classList.toggle('is-hidden', this.mode !== 'instance');
    this._exportBpmnButton?.classList.toggle('is-hidden', this.mode !== 'design');
    this._syncProjectionButtons();
    this._syncProjectionChrome();
  }

  _syncProjectionChrome() {
    const timeline = this.mode === 'instance' && this.viewer?.activeProjection === 'compact';
    this._body?.classList.toggle('is-timeline', timeline);
    this._viewportTools?.classList.toggle('is-hidden', timeline);
    if (this.mode === 'design') {
      const graph = this.studio.getActiveGraph();
      this._setStatus(this._t('shell.status.graphSummary', { nodes: graph.nodes.length, edges: graph.edges.length }), 'ok');
    } else if (this.mode === 'viewer') this._setStatus(this._t('shell.status.viewerReadonly'), 'ok');
    else {
      const active = this.viewer?.activeProjection || this.projection;
      const status = active === 'compact'
        ? this._t('shell.status.traceTimeline')
        : active === 'standard'
          ? this._t('shell.status.traceStandard')
          : this._t('shell.status.traceApproval');
      this._setStatus(status, 'ok');
    }
  }

  _captureModeViewport(mode = this.mode) {
    if (this.viewer?.activeProjection === 'compact') return;
    const renderer = this.canvas?.renderer || this.viewer?.renderer;
    const viewport = renderer?.getViewportState?.();
    if (viewport) this._modeViewports.set(mode, viewport);
  }

  _restoreModeViewport(mode) {
    const viewport = this._modeViewports.get(mode);
    const renderer = this.canvas?.renderer || this.viewer?.renderer;
    if (viewport && renderer?.setViewportState) {
      renderer.setViewportState(viewport);
      return;
    }
    requestAnimationFrame(() => {
      if (this._destroyed || this.mode !== mode) return;
      this._fitActive();
    });
  }

  _createViewer(container, mode) {
    let viewer = null;
    const starterTask = this.studio.getState?.().starterTask;
    viewer = new BpmnViewer({
      container,
      themeController: this.themeController,
      i18n: this.i18n,
      runtimeAppearance: this.runtimeAppearance,
      model: this.studio.model,
      mode,
      starterTaskEnabled: starterTask?.enabled ?? true,
      detectStarterFromTopology: starterTask?.detectFromTopology ?? true,
      iconRegistry: this.iconRegistry,
      nodeRenderers: this.rendererOptions.nodeRenderers,
      nodeRenderer: this.rendererOptions.nodeRenderer,
      nodeSubtitleResolver: this.rendererOptions.nodeSubtitleResolver,
      edgeLabelResolver: this.rendererOptions.edgeLabelResolver,
      nodeDecorationResolver: this.rendererOptions.nodeDecorationResolver,
      elementBadges: this.rendererOptions.elementBadges,
      runtime: mode === 'instance' ? this.runtime : null,
      projection: mode === 'instance' ? this._instanceProjection : 'standard',
      responsive: this.responsive,
      runtimeTraceOptions: this.rendererOptions.runtimeTraceOptions,
      timeline: this.rendererOptions.timeline,
      runtimeDetails: this.rendererOptions.runtimeDetails,
      formatRuntimeTime: this.rendererOptions.formatRuntimeTime,
      runtimeTimeFormat: this.rendererOptions.runtimeTimeFormat,
      runtimePresenter: this.rendererOptions.runtimePresenter,
      runtimeTraceProjector: this.rendererOptions.runtimeTraceProjector,
      runtimeAssetResolver: this.rendererOptions.runtimeAssetResolver,
      svgExport: this.svgExport,
      runtimeTimelineRenderer: this.slots.runtimeTimeline
        ? (timeline) => mountSlot(this.slots.runtimeTimeline, timeline.container, { ...timeline, studio: this.studio, shell: this })
        : this.rendererOptions.runtimeTimelineRenderer,
      onRuntimeTraceItemClick: this.rendererOptions.onRuntimeTraceItemClick,
      runtimeDetailsRenderer: this.slots.runtimeDetails
        ? (details) => mountSlot(this.slots.runtimeDetails, details.container, { ...details, studio: this.studio, shell: this })
        : this.rendererOptions.runtimeDetailsRenderer,
      onRuntimeDetailsOpen: this.rendererOptions.onRuntimeDetailsOpen,
      runtimeTransitionDetailsRenderer: this.slots.runtimeTransitionDetails
        ? (details) => mountSlot(this.slots.runtimeTransitionDetails, details.container, { ...details, studio: this.studio, shell: this })
        : this.rendererOptions.runtimeTransitionDetailsRenderer,
      onRuntimeTransitionDetailsOpen: this.rendererOptions.onRuntimeTransitionDetailsOpen,
      onTraceClick: (payload) => {
        this.rendererOptions.onTraceClick?.(payload);
      },
      _onPanelSelection: (trace) => {
        if (viewer && this.viewer === viewer) this._updatePanelSelection(trace);
      },
      onProjectionChange: () => {
        if (this.viewer === viewer) this._syncProjectionChrome();
      },
      onViewportChange: (viewport) => {
        if (this.viewer === viewer) this._handleViewport(viewport);
      },
      onElementClick: (selection) => {
        this.rendererOptions.onElementClick?.(selection);
      },
    });
    return viewer;
  }

  _emitModeChange(previousMode, source) {
    const event = Object.freeze({
      mode: this.mode,
      previousMode,
      source,
      allowedModes: this.getAllowedModes(),
    });
    for (const listener of [...this._modeListeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error('BpmnStudioShell mode listener failed.', error);
      }
    }
  }

  _setMode(mode, { force = false, emit = true, source = 'api', allowedModes = this.allowedModes } = {}) {
    if (this._destroyed || !allowedModes.includes(mode)) return false;
    const previousMode = this.mode;
    if (!force && previousMode === mode) return false;

    const reusable = (mode === 'design' && this.canvas) || (mode !== 'design' && this.viewer);
    if (force && previousMode === mode && reusable) {
      this.allowedModes = allowedModes;
      this.projection = mode === 'instance' ? this._instanceProjection : 'standard';
      this._rebuildModeButtons();
      this._syncModeChrome();
      this._restoreModeViewport(mode);
      return true;
    }

    if (!this._canvasHost) {
      this.allowedModes = allowedModes;
      this.mode = mode;
      this.projection = mode === 'instance' ? this._instanceProjection : 'standard';
      this._rebuildModeButtons();
      this._syncModeChrome();
      if (emit && previousMode !== mode) this._emitModeChange(previousMode, source);
      return true;
    }

    if (!force || previousMode !== mode) this._captureModeViewport(previousMode);
    const previousHost = this._canvasHost;
    const nextHost = node('main', 'nova-studio-canvas');
    nextHost.hidden = true;
    previousHost.parentNode?.insertBefore(nextHost, previousHost.nextSibling);
    let nextCanvas = null;
    let nextViewer = null;
    try {
      if (mode === 'design') {
        nextCanvas = this._createCanvas(nextHost, {
          rendererOptions: {
            ...this.rendererOptions,
            onViewportChange: (viewport) => {
              if (this.canvas === nextCanvas) this._handleViewport(viewport);
            },
          },
        });
      } else nextViewer = this._createViewer(nextHost, mode);
    } catch (error) {
      nextCanvas?.destroy?.();
      nextViewer?.destroy?.();
      nextHost.remove();
      this._syncModeChrome();
      console.error(`BpmnStudioShell failed to mount mode "${mode}".`, error);
      return false;
    }

    const previousCanvas = this.canvas;
    const previousViewer = this.viewer;
    nextHost.hidden = false;
    previousHost.replaceWith(nextHost);
    this._canvasHost = nextHost;
    this.canvas = nextCanvas;
    this.viewer = nextViewer;
    this.allowedModes = allowedModes;
    this.mode = mode;
    this.projection = mode === 'instance' ? this._instanceProjection : 'standard';
    if (nextCanvas) this._instances.push(nextCanvas);
    this._releaseInstance(previousCanvas);
    if (this._sidebars?.motionViewer === previousViewer) this._sidebars.finishMotion({ resume: false });
    previousViewer?.destroy?.();

    if (this.palette) this.palette.canvas = this.canvas;
    if (this._usesDefaultProperties) {
      this._releaseInstance(this.properties);
      this.properties = null;
      if (this.canvas) this.properties = this._mountProperties(this._rightContent, { canvas: this.canvas });
      else this._renderReadonlyDetails(null);
    }
    this._rebuildModeButtons();
    this._syncModeChrome();
    this._updatePanelSelection(null);
    this._restoreModeViewport(mode);
    if (emit && previousMode !== mode) this._emitModeChange(previousMode, source);
    return true;
  }

  _handleViewport(viewport) {
    if (this._zoomText) this._zoomText.textContent = `${Math.round(viewport.zoom * 100)}%`;
    this.rendererOptions.onViewportChange?.(viewport);
  }

  // Adapter-only seam: replace right content without remounting the workbench.
  _setRightSlot(slot) {
    if (this._destroyed || !this._rightContent) return;
    const next = slot || null;
    if (this._rightSlot === next) return;
    this._rightSlotCleanup?.();
    this._rightSlotCleanup = null;
    this._releaseInstance(this.properties);
    this.properties = null;
    this._rightContent.replaceChildren();
    this._rightSlot = next;
    this._usesDefaultProperties = !next;
    if (next) {
      const shell = this;
      const context = { ...this._defaultContext, get canvas() { return shell.canvas; } };
      this._rightSlotCleanup = mountSlot(next, this._rightContent, context);
    } else if (this.canvas) this.properties = this._mountProperties(this._rightContent, { canvas: this.canvas });
    else this._renderReadonlyDetails(this._readonlyPanelDetails());
  }

  getPanelSelection() { return this._panelSelection; }
  subscribePanelSelection(listener) {
    if (typeof listener !== 'function') throw new TypeError('subscribePanelSelection() requires a listener function.');
    if (this._destroyed) return () => {};
    this._panelSelectionListeners.add(listener);
    return () => this._panelSelectionListeners.delete(listener);
  }
  _readonlyPanelDetails() {
    const { selection, selectedElement, trace } = this._panelSelection;
    return selectedElement ? { kind: selection?.kind, element: selectedElement, presentation: trace?.presentation, transition: trace?.transition } : null;
  }
  _updatePanelSelection(trace = this._panelSelection.trace) {
    if (this._destroyed) return;
    const next = createPanelSelection(this.studio, this.mode === 'design' ? null : this.viewer, trace);
    if (samePanelSelection(next, this._panelSelection)) {
      if (this.mode !== 'design' && !next.selectedElement) this._renderReadonlyDetails(null);
      return;
    }
    this._panelSelection = next;
    if (this.mode !== 'design') this._renderReadonlyDetails(this._readonlyPanelDetails());
    for (const listener of [...this._panelSelectionListeners]) {
      try { listener(next); } catch (error) { console.error('BpmnStudioShell panel selection listener failed.', error); }
    }
  }

  _renderReadonlyDetails(selection) {
    if (!this._usesDefaultProperties || !this._rightContent) return;
    const model = this.studio.model;
    const element = selection?.element;
    this._rightContent.innerHTML = '';
    const panel = node('div', 'nova-studio-readonly-panel');
    const header = node('header', 'nova-studio-readonly-header');
    header.append(node('strong', '', element?.name || (selection?.kind === 'edge' ? this._t('shell.readonlyDetails.edgeFallbackTitle') : model.name)), node('span', '', element?.id || model.id));
    const badge = node('em', '', this.mode === 'instance' ? this._t('shell.readonlyDetails.traceBadge') : this._t('shell.readonlyDetails.readonlyBadge'));
    header.appendChild(badge);
    panel.appendChild(header);
    const runtimeRows = this.mode === 'instance' && selection?.presentation
      ? [
        [this._t('shell.readonlyDetails.currentStatus'), selection.presentation.statusLabel],
        [this._t('shell.readonlyDetails.participants'), selection.presentation.fullSummary || selection.presentation.summary || '-'],
        [this._t('shell.readonlyDetails.round'), selection.presentation.round ? this._t('shell.readonlyDetails.roundValue', { round: selection.presentation.round }) : '-'],
        ...(selection.presentation.actionSummary ? [[this._t('shell.readonlyDetails.latestAction'), selection.presentation.actionSummary]] : []),
      ]
      : [];
    const rows = selection?.kind === 'node'
      ? [
        ...runtimeRows,
        [this._t('shell.readonlyDetails.elementType'), element.type],
        [this._t('shell.readonlyDetails.bpmnType'), element.bpmnType || '-'],
        [this._t('shell.readonlyDetails.name'), element.name || '-'],
        [this._t('shell.readonlyDetails.elementId'), element.id],
      ]
      : selection?.kind === 'edge'
        ? [
          [this._t('shell.readonlyDetails.source'), element.source],
          [this._t('shell.readonlyDetails.target'), element.target],
          [this._t('shell.readonlyDetails.condition'), element.condition || '-'],
          [this._t('shell.readonlyDetails.elementId'), element.id],
        ]
        : [
          [this._t('shell.readonlyDetails.processName'), model.name],
          [this._t('shell.readonlyDetails.engine'), model.engine],
          [this._t('shell.readonlyDetails.nodeCount'), String(model.nodes.length)],
          [this._t('shell.readonlyDetails.edgeCount'), String(model.edges.length)],
        ];
    const body = node('div', 'nova-studio-readonly-body');
    for (const [label, value] of rows) {
      const row = node('div', 'nova-studio-readonly-row');
      row.append(node('span', '', label), node('strong', '', value));
      body.appendChild(row);
    }
    panel.appendChild(body);
    this._rightContent.appendChild(panel);
  }

  _zoomActive(factor) { (this.canvas || this.viewer)?.zoomBy?.(factor); }
  _actualSize() {
    if (this.canvas) this.canvas.actualSize();
    else this.viewer?.renderer?.actualSize?.();
  }
  _fitActive() {
    if (this.canvas) this.canvas.fitView(72);
    else this.viewer?.fitView?.();
  }
  getConfig() {
    const state = this.studio.getState();
    const modeling = Object.freeze({
      propertiesProfile: state.propertiesProfile,
      ...(state.allowedNodeTypes ? { allowedNodeTypes: Object.freeze([...state.allowedNodeTypes]) } : {}),
      ...(state.allowedEdgeTypes ? { allowedEdgeTypes: Object.freeze([...state.allowedEdgeTypes]) } : {}),
      ...(state.nodeLimits ? { nodeLimits: Object.freeze({ ...state.nodeLimits }) } : {}),
      starterTask: Object.freeze({ ...state.starterTask }),
      validation: Object.freeze({
        ...state.validation,
        ignoreCodes: Object.freeze([...state.validation.ignoreCodes]),
      }),
    });
    return Object.freeze({
      modeling,
      ui: this._config.ui,
      viewer: this._config.viewer,
      ...(this._config.export ? { export: this._config.export } : {}),
    });
  }
  setConfig(config) {
    if (this._destroyed) return this.getConfig();
    const next = normalizeStudioConfig(config, {
      fallback: this._configFallback,
      legacy: this._legacyConfig,
    });
    const hasRegions = config?.ui
      && Object.prototype.hasOwnProperty.call(config.ui, 'regions')
      && config.ui.regions !== undefined
      && config.ui.regions !== null;
    if (this._usesCustomLayout && hasRegions) {
      throw new Error('BpmnStudioShell config.ui.regions is unavailable when a custom layout is active.');
    }

    const previous = this._config;
    const previousSidebars = this._sidebars?.getState();
    const nextMetrics = resolveStudioControlMetrics(next.ui.controlSize);
    const regionsChanged = !sameConfigValue(previous.ui.regions, next.ui.regions);
    const canvasHeadChanged = !sameConfigValue(previous.ui.canvasHead, next.ui.canvasHead);
    const projectionOptionsChanged = !sameConfigValue(previous.viewer.projectionOptions, next.viewer.projectionOptions);
    const responsiveChanged = previous.viewer.responsive !== next.viewer.responsive;
    const displayChanged = ['timeline', 'runtimeDetails', 'runtimeTraceOptions', 'formatRuntimeTime', 'runtimeTimeFormat']
      .some((name) => !sameConfigValue(previous.viewer[name], next.viewer[name]));
    const exportChanged = !sameConfigValue(previous.export, next.export);
    const validationChanged = !sameConfigValue(previous.modeling.validation, next.modeling.validation);
    const nextDefaultProjection = next.viewer.responsive ? 'auto' : 'approval';
    const projectionChanged = responsiveChanged
      && !this._projectionExplicit
      && this._instanceProjection !== nextDefaultProjection;
    const viewport = this.viewer?.activeProjection === 'compact'
      ? null
      : (this.canvas?.renderer || this.viewer?.renderer)?.getViewportState?.();

    this._config = next;
    if (validationChanged) this.studio.setValidationConfig?.(next.modeling.validation);
    this._controlMetrics = nextMetrics;
    applyStudioControlMetrics(this.container, nextMetrics);
    this.container.style.setProperty('--nova-left-width', `${next.ui.sidebarWidth.left}px`);
    this.container.style.setProperty('--nova-right-width', `${next.ui.sidebarWidth.right}px`);
    this._regions = normalizeStudioRegions(next.ui.regions);
    this.responsive = next.viewer.responsive;
    this.projectionOptions = next.viewer.projectionOptions || null;
    this.rendererOptions.timeline = next.viewer.timeline;
    this.rendererOptions.runtimeDetails = next.viewer.runtimeDetails;
    this.rendererOptions.runtimeTraceOptions = next.viewer.runtimeTraceOptions;
    this.rendererOptions.formatRuntimeTime = next.viewer.formatRuntimeTime;
    this.rendererOptions.runtimeTimeFormat = next.viewer.runtimeTimeFormat;
    this.svgExport = next.export || null;
    this.rendererOptions.svgExport = this.svgExport;
    if (projectionChanged) {
      this._instanceProjection = nextDefaultProjection;
      if (this.mode === 'instance') this.projection = nextDefaultProjection;
    }

    if (regionsChanged) this._applyRegions({ fit: false, sidebars: false });
    if (canvasHeadChanged) this._syncCanvasHead();
    if (previousSidebars) this._sidebars.updateConfig(previousSidebars);
    if (projectionOptionsChanged || responsiveChanged) this._rebuildProjectionButtons();
    if (this.canvas?.renderer && exportChanged) this.canvas.renderer.svgExportOptions = this.svgExport || {};
    if (this.viewer) {
      this.viewer.responsive = this.responsive;
      this.viewer.options.responsive = this.responsive;
      if (exportChanged) this.viewer.svgExportOptions = this.svgExport || {};
      if (projectionChanged && this.mode === 'instance') this.viewer.projection = this._instanceProjection;
      if (displayChanged) {
        this.viewer.setDisplayOptions({
          timeline: next.viewer.timeline,
          runtimeDetails: next.viewer.runtimeDetails,
          runtimeTraceOptions: next.viewer.runtimeTraceOptions,
          formatRuntimeTime: next.viewer.formatRuntimeTime,
          runtimeTimeFormat: next.viewer.runtimeTimeFormat,
          replace: true,
        });
      } else if (projectionChanged && this.mode === 'instance') this.viewer.refresh();
    }
    if (viewport) (this.canvas?.renderer || this.viewer?.renderer)?.setViewportState?.(viewport);
    this._syncProjectionButtons();
    return this.getConfig();
  }
  getMode() { return this.mode; }
  getAllowedModes() { return Object.freeze([...this.allowedModes]); }
  subscribeMode(listener) {
    if (typeof listener !== 'function') throw new TypeError('subscribeMode() requires a listener function.');
    if (this._destroyed) return () => {};
    this._modeListeners.add(listener);
    return () => this._modeListeners.delete(listener);
  }
  subscribeValidation(listener) {
    if (typeof listener !== 'function') throw new TypeError('subscribeValidation() requires a listener function.');
    if (this._destroyed) return () => {};
    this._validationListeners.add(listener);
    return () => this._validationListeners.delete(listener);
  }
  setMode(mode, source = 'api') { return this._setMode(mode, { source }); }
  setAllowedModes(modes) {
    const next = normalizeAllowedModes(modes, { allowDefault: false });
    if (this._destroyed) return this.getAllowedModes();
    if (next.length === this.allowedModes.length && next.every((mode, index) => mode === this.allowedModes[index])) {
      return this.getAllowedModes();
    }
    if (next.includes(this.mode)) {
      this.allowedModes = next;
      this._rebuildModeButtons();
      this._syncModeChrome();
    } else this._setMode(next[0], { source: 'allowed-modes', allowedModes: next });
    return this.getAllowedModes();
  }
  setRuntime(runtime) {
    this.runtime = runtime;
    if (this.mode === 'instance') this.viewer?.setRuntime(runtime);
  }
  setProjection(projection) {
    this._projectionExplicit = true;
    this._instanceProjection = projection;
    if (this.mode === 'instance') this.projection = projection;
    this._syncProjectionButtons();
    if (this.mode === 'instance') this.viewer?.setProjection?.(projection);
  }
  getRegions() { return Object.freeze({ ...this._regions, left: this._isSidebarHidden('left') ? 'hidden' : 'default', right: this._isSidebarHidden('right') ? 'hidden' : 'default' }); }
  setRegions(regions) {
    if (this._usesCustomLayout) {
      throw new Error('BpmnStudioShell setRegions() is unavailable when a custom layout is active.');
    }
    const next = normalizeStudioRegions(regions, this._regions);
    const changed = STUDIO_SHELL_REGIONS.some((name) => next[name] !== this._regions[name]);
    this._regions = next;
    if (this._config) {
      this._config = Object.freeze({
        ...this._config,
        ui: Object.freeze({ ...this._config.ui, regions: Object.freeze(normalizeStudioRegions(regions, this._config.ui.regions)) }),
      });
    }
    if (changed || regions?.right === 'default') this._applyRegions({ fit: false });
    return this.getRegions();
  }
  _isSidebarHidden(side) {
    if (this._regions[side] === 'hidden') return true;
    if (side === 'left') return this.mode !== 'design';
    return this.mode === 'instance' && this._config?.ui.regions.right !== 'default';
  }
  getSidebarState() {
    if (this._sidebars) return this._sidebars.getState();
    return Object.freeze(Object.fromEntries(['left', 'right'].map((side) => [side, Object.freeze({ collapsed: false, hidden: true, collapsible: false })])));
  }
  setSidebarCollapsed(side, collapsed) { return this._sidebars?.setCollapsed(side, collapsed) || false; }
  subscribeSidebarChange(listener) {
    if (typeof listener !== 'function') throw new TypeError('subscribeSidebarChange() requires a listener function.');
    return this._sidebars?.subscribe(listener) || (() => {});
  }
  _applyRegions({ fit = true, sidebars = true } = {}) {
    if (this._usesCustomLayout || !this._body) return;
    const readonly = this.mode !== 'design';
    const headerHidden = this._regions.header === 'hidden';
    const leftHidden = this._isSidebarHidden('left');
    const rightHidden = this._isSidebarHidden('right');
    const footerHidden = this._regions.footer === 'hidden';
    this.container.classList.toggle('is-header-hidden', headerHidden);
    this._body.classList.toggle('is-left-hidden', leftHidden);
    this._body.classList.toggle('is-right-hidden', rightHidden);
    this._canvasColumn?.classList.toggle('is-footer-hidden', footerHidden);
    if (this._header) this._header.hidden = headerHidden;
    if (!this._sidebars) {
      if (this._left) this._left.hidden = leftHidden;
      if (this._right) this._right.hidden = rightHidden;
    }
    if (this._footer) this._footer.hidden = footerHidden;
    if (sidebars) this._sidebars?.apply({ animate: false });
    if (fit) requestAnimationFrame(() => this._fitActive());
  }
  setTheme(theme) { return this.themeController.setTheme(theme); }
  setThemeMode(mode) { return this.themeController.setMode(mode); }
  getThemeState() { return this.themeController.getState(); }
  subscribeTheme(listener) { return this.themeController.subscribe(listener); }
  setRuntimeAppearance(runtimeAppearance) {
    this.runtimeAppearance = runtimeAppearance || null;
    this.viewer?.setRuntimeAppearance?.(this.runtimeAppearance);
  }
  setPaletteRegistry(registry) {
    if (!registry) return;
    this.paletteRegistry = registry;
    this.palette?.setRegistry?.(registry);
    this.canvas?.setPaletteRegistry?.(registry);
  }
  setReadOnly(readOnly) {
    const next = Boolean(readOnly);
    this.studio.setReadOnly?.(next);
    this.canvas?.setReadOnly?.(next);
    if (typeof this.container?.classList?.toggle === 'function') {
      this.container.classList.toggle('is-design-readonly', next);
    } else if (next) {
      this.container?.classList?.add?.('is-design-readonly');
    } else {
      this.container?.classList?.remove?.('is-design-readonly');
    }
    if (this._localeRefs?.editingModeLabel) {
      this._localeRefs.editingModeLabel.textContent = this._t(next ? 'shell.canvasHead.readOnlyMode' : 'shell.canvasHead.editingMode');
    }
    return next;
  }
  getReadOnly() { return Boolean(this.studio?.readOnly); }
  setElementBadges(badges) {
    this.rendererOptions.elementBadges = badges || null;
    this.canvas?.setElementBadges?.(badges || null);
    this.viewer?.setElementBadges?.(badges || null);
  }
  refreshPresentation() { (this.canvas || this.viewer)?.refreshPresentation?.(); }
  validate() { return this._runValidation('api'); }

  _syncProjectionButtons() {
    this._projectionButtons?.forEach((button, value) => {
      const active = value === this._instanceProjection;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  fitView() { this._fitActive(); }
  zoomBy(factor) { this._zoomActive(factor); }
  _exportViewLabel() {
    if (this.mode === 'design') return this._t('exportSvg.defaultLabels.design');
    if (this.mode === 'viewer') return this._t('exportSvg.defaultLabels.viewer');
    if (this.viewer?.activeProjection === 'compact') return this._t('exportSvg.defaultLabels.timeline');
    if (this.viewer?.activeProjection === 'approval') return this._t('exportSvg.defaultLabels.approval');
    return this._t('exportSvg.defaultLabels.standard');
  }
  exportSvg(options) {
    const active = this.canvas || this.viewer;
    if (!active?.exportSvg) return Promise.reject(new Error(this._t('shell.errors.svgExportUnsupported')));
    const label = this._exportViewLabel();
    const filename = options?.filename || this.svgExport?.filename || `${this.studio.model.name || this.studio.model.id}-${label}`;
    return active.exportSvg({ label, i18n: this.i18n, ...(options || {}), filename });
  }
  openSvgExportPreview(options = {}) {
    if (this._svgExportPreview && !this._svgExportPreview.closed) {
      this._svgExportPreview.focus();
      return this._svgExportPreview;
    }
    const active = this.canvas || this.viewer;
    if (!active?.exportSvg) return null;
    const label = this._exportViewLabel();
    const filename = options.filename || this.svgExport?.filename || `${this.studio.model.name || this.studio.model.id}-${label}`;
    this._svgExportPreview = openSvgExportPreview({
      container: this.container,
      i18n: this.i18n,
      title: options.previewTitle || this._t('shell.exportSvgPreviewTitle', { label }),
      initialTheme: options.theme || 'current',
      createArtifact: (previewOptions) => this.exportSvg({ label, ...options, ...previewOptions, filename }),
      onClose: () => { this._svgExportPreview = null; },
      onDownload: (artifact) => {
        this._setStatus(this._t('shell.status.exportedSvg', { filename: artifact.filename }), 'ok');
        options.onDownload?.(artifact);
      },
    });
    return this._svgExportPreview;
  }

  _setStatus(message, tone = 'ok') {
    if (!this._statusText || !this._statusDot) return;
    this._statusText.textContent = message;
    this._statusDot.className = `is-${tone}`;
  }

  _runValidation(source) {
    const issues = this.studio.validate();
    const errorCount = issues.filter((issue) => issue.level === 'error').length;
    const warningCount = issues.filter((issue) => issue.level === 'warning').length;
    if (!issues.length) this._setStatus(this._t('shell.status.validationPassed'), 'ok');
    else {
      const summary = [
        errorCount ? this._t('shell.status.errorCount', { count: errorCount }) : null,
        warningCount ? this._t('shell.status.warningCount', { count: warningCount }) : null,
      ].filter(Boolean).join(' · ');
      this._setStatus(this._t('shell.status.validationSummary', { summary }), errorCount ? 'error' : 'warning');
    }
    const eventIssues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
    const event = Object.freeze({
      source,
      valid: errorCount === 0,
      errorCount,
      warningCount,
      issues: eventIssues,
    });
    for (const listener of [...this._validationListeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error('BpmnStudioShell validation listener failed.', error);
      }
    }
    return issues;
  }

  _exportBpmn() {
    const blob = new Blob([this.actions.exportXml()], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = node('a');
    anchor.href = url;
    anchor.download = `${this.studio.model.id || 'process'}.bpmn20.xml`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    this._setStatus(this._t('shell.status.exportedBpmn'), 'ok');
  }

  _recordCleanup(cleanup) { if (typeof cleanup === 'function') this._cleanups.push(cleanup); }
  _createCanvas(container, options = {}) {
    return new BpmnCanvas({
      container,
      studio: this.studio,
      i18n: this.i18n,
      interactions: this.interactions,
      paletteRegistry: this.paletteRegistry,
      quickMenuProvider: this.rendererOptions.quickMenuProvider || null,
      readOnly: Boolean(this.studio?.readOnly),
      selectionToolbar: options.selectionToolbar ?? this.slots.selectionToolbar ?? null,
      contextMenu: options.contextMenu ?? this.slots.contextMenu ?? null,
      contextMenuRegistry: options.contextMenuRegistry ?? this.contextMenuRegistry,
      rendererOptions: {
        iconRegistry: this.iconRegistry,
        ...this.rendererOptions,
        svgExport: this.svgExport,
        ...(options.rendererOptions || {}),
      },
      themeController: this.themeController,
    });
  }
  _mountCanvas(container, options = {}) {
    const instance = this._createCanvas(container, options);
    this._instances.push(instance); return instance;
  }
  _mountPalette(container, options = {}) {
    const instance = new PalettePanel({ container, studio: this.studio, registry: this.paletteRegistry, interactions: this.interactions, iconRegistry: this.iconRegistry, themeController: this.themeController, i18n: this.i18n, ...options });
    this._instances.push(instance); return instance;
  }
  _mountProperties(container, options = {}) {
    const instance = new PropertiesPanel({ container, studio: this.studio, registry: this.propertiesRegistry, iconRegistry: this.iconRegistry, themeController: this.themeController, i18n: this.i18n, ...options });
    instance.render(); this._instances.push(instance); return instance;
  }
  _releaseInstance(instance) {
    if (!instance) return;
    const index = this._instances.indexOf(instance);
    if (index >= 0) this._instances.splice(index, 1);
    instance.destroy?.();
  }
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._modeListeners.clear();
    this._validationListeners.clear();
    this._panelSelectionListeners.clear();
    this._sidebars?.destroy();
    this._rightSlotCleanup?.();
    this._rightSlotCleanup = null;
    this._svgExportPreview?.close?.({ immediate: true });
    this._svgExportPreview = null;
    this._cleanups.splice(0).reverse().forEach((cleanup) => cleanup?.());
    this.viewer?.destroy?.();
    this.viewer = null;
    this._instances.splice(0).reverse().forEach((instance) => instance.destroy?.());
    this.canvas = null;
    this.properties = null;
    this.container.innerHTML = '';
    this.container.classList.remove('nova-studio-shell');
    this.themeController.destroy();
  }
}

export function createStudioShell(options) { return new BpmnStudioShell(options); }
