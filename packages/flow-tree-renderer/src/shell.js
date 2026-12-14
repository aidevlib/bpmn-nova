import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { createDefaultIconRegistry, hydrateIcons } from '../../icons/src/index.js';
import { ThemeController } from '../../theme/src/index.js';
import { BpmnViewer } from '../../viewer/src/index.js';
import { openSvgExportPreview } from '../../export-svg/src/index.js';
import { FlowTreePropertiesPanel } from '../../properties-flow-tree/src/index.js';
import {
  compileFlowTreeToBpmn,
  createFlowTreeBpmnCompiler,
  decompileBpmnToFlowTree,
  exportFlowTreeBpmnXml,
} from '../../flow-tree-bpmn/src/index.js';
import { FlowTreeCanvas } from './canvas.js';

const SHELL_MODES = ['design', 'viewer', 'instance'];

function el(tag, className = '', text = undefined) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(id, className = 'nova-icon nova-icon-sm') {
  const span = el('span', className);
  span.dataset.icon = id;
  return span;
}

function mountSlot(slot, container, context) {
  if (!slot) return null;
  if (slot instanceof HTMLElement) { container.appendChild(slot); return null; }
  if (typeof slot === 'function') return slot(Object.defineProperties({ container }, Object.getOwnPropertyDescriptors(context)));
  return null;
}

function downloadText(content, filename, mimeType = 'application/xml;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class FlowTreeShell {
  constructor(options = {}) {
    const {
      container,
      controller,
      mode = 'design',
      allowedModes = null,
      allowedNodeTypes = undefined,
      compileOptions = undefined,
      validator = undefined,
      view = 'tree',
      runtime = null,
      runtimeAppearance = null,
      runtimeAssetResolver = null,
      formatRuntimeTime = null,
      runtimeTimeFormat = null,
      dataProviders = {},
      nodePanels = {},
      nodeSummaryResolver = null,
      nodeCardRenderer = null,
      slots = {},
      regions = {},
      rightWidth = 380,
      rightCollapsed = false,
      autoCollapseRight = false,
      iconRegistry = createDefaultIconRegistry(),
      theme = null,
      onThemeChange = null,
      onModeChange = null,
      onValidation = null,
      onImportError = null,
      i18n = null,
      locale,
      messages,
    } = options;

    if (!container || !controller) {
      throw new Error('FlowTreeShell requires container and controller.');
    }

    this.container = container;
    this.controller = controller;
    if (!controller._compiler) controller.setCompiler(createFlowTreeBpmnCompiler());
    if (allowedNodeTypes !== undefined && typeof controller.setAllowedNodeTypes === 'function') {
      controller.setAllowedNodeTypes(allowedNodeTypes);
    }
    if (compileOptions !== undefined && typeof controller.setCompileOptions === 'function') {
      controller.setCompileOptions(compileOptions);
    }
    if (validator !== undefined && typeof controller.setValidator === 'function') {
      controller.setValidator(validator);
    }
    this.compileOptions = compileOptions && typeof compileOptions === 'object' ? { ...compileOptions } : null;

    this.allowedModes = Array.isArray(allowedModes) && allowedModes.length
      ? allowedModes.filter((item) => SHELL_MODES.includes(item))
      : [...SHELL_MODES];
    if (!this.allowedModes.length) this.allowedModes = [...SHELL_MODES];
    this.mode = this.allowedModes.includes(mode) ? mode : this.allowedModes[0];
    this.view = ['tree', 'bpmn', 'timeline'].includes(view) ? view : 'tree';
    this.runtime = runtime;
    this.runtimeAppearance = runtimeAppearance;
    this.runtimeAssetResolver = runtimeAssetResolver;
    this.formatRuntimeTime = formatRuntimeTime;
    this.runtimeTimeFormat = runtimeTimeFormat;
    this.dataProviders = dataProviders || {};
    this.nodePanels = nodePanels || {};
    this.nodeSummaryResolver = nodeSummaryResolver;
    this.nodeCardRenderer = nodeCardRenderer;
    this.slots = slots || {};
    this.regions = {
      header: regions.header || 'default',
      right: regions.right || undefined,
      footer: regions.footer || 'default',
    };
    this.rightWidth = Number.isFinite(Number(rightWidth)) ? Number(rightWidth) : 380;
    this._rightCollapsed = Boolean(rightCollapsed);
    this.autoCollapseRight = Boolean(autoCollapseRight);
    this.iconRegistry = iconRegistry;
    this.onModeChange = onModeChange;
    this.onValidation = onValidation;
    this.onImportError = onImportError;

    if (i18n) {
      this.i18n = resolveI18n(i18n);
      this._ownsI18n = false;
    } else if (controller.i18n) {
      this.i18n = controller.i18n;
      this._ownsI18n = false;
      if (locale !== undefined || messages !== undefined) controller.setLocale(locale, messages);
    } else {
      this.i18n = createI18n({ locale, messages });
      this._ownsI18n = true;
    }

    this.container.classList.add('nova-ft-shell');
    this.container.style.setProperty('--ft-right-width', `${this.rightWidth}px`);
    this.themeController = new ThemeController({ root: this.container, theme, onChange: onThemeChange });

    this._cleanups = [];
    this._modeListeners = new Set();
    this._validationListeners = new Set();
    this._panelSelectionListeners = new Set();
    this._sidebarListeners = new Set();
    this._canvas = null;
    this._bpmnViewer = null;
    this._propertiesPanel = null;
    this._xmlModal = null;
    this._svgExportPreview = null;
    this._validationPopover = null;
    this._importMenu = null;
    this._exportMenu = null;
    this._destroyed = false;

    this.actions = Object.freeze({
      undo: () => this.controller.commands.undo(),
      redo: () => this.controller.commands.redo(),
      validate: () => this.validate('toolbar'),
      fitView: () => this.fitView(),
      exportXml: (engine) => this.exportXml(engine),
      importXml: (xml, engine) => this.importXml(xml, engine),
      exportJson: () => this.controller.toJSON(),
      importJson: (json) => this.controller.fromJSON(json),
      exportSvg: (opts) => this.exportSvg(opts),
      openSvgExportPreview: (opts) => this.openSvgExportPreview(opts),
      openXmlPreview: () => this.openXmlPreview(),
    });

    this._build();

    this._onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (this._xmlModal) {
        event.preventDefault();
        this._xmlModal.remove();
        this._xmlModal = null;
        return;
      }
      if (this._validationPopover) {
        this._validationPopover.remove();
        this._validationPopover = null;
      }
      if (this._importMenu) this._importMenu.hidden = true;
      if (this._exportMenu) this._exportMenu.hidden = true;
    };
    document.addEventListener('keydown', this._onKeyDown);
    this._cleanups.push(() => document.removeEventListener('keydown', this._onKeyDown));

    this._offController = this.controller.subscribe((event) => {
      if (this._destroyed) return;
      if (event.type === 'documentChanged' || event.type === 'historyChanged') {
        this._syncToolbarState();
        this._syncBpmnViewerIfActive();
        this._syncStatusBar();
      }
      if (event.type === 'viewChanged') {
        this._syncToolbarState();
        this._syncStatusBar();
      }
      if (event.type === 'selectionChanged' || event.type === 'documentChanged') {
        this._notifyPanelSelection();
      }
      if (event.type === 'selectionChanged' && this.autoCollapseRight && this.mode === 'design') {
        const shouldCollapse = event.selection?.kind !== 'node';
        if (shouldCollapse !== this._rightCollapsed) this.setSidebarCollapsed(shouldCollapse);
      }
      if (event.type === 'localeChanged') {
        this._rebuildChromeText();
      }
    });
  }

  _t(key, params) {
    return this.i18n.t(key, params);
  }

  _shellContext() {
    return {
      controller: this.controller,
      shell: this,
      i18n: this.i18n,
      actions: this.actions,
      getState: () => this.controller.getState(),
      subscribe: (listener) => this.controller.subscribe(listener),
      getMode: () => this.mode,
      setMode: (nextMode) => this.setMode(nextMode),
      getView: () => this.view,
      setView: (nextView) => this.setView(nextView),
      getPanelSelection: () => this.getPanelSelection(),
      subscribePanelSelection: (listener) => this.subscribePanelSelection(listener),
    };
  }

  _build() {
    this.container.innerHTML = '';
    const ctx = this._shellContext();

    // Header
    this._header = el('header', 'ft-shell-header');
    if (this.regions.header === 'hidden') {
      this._header.hidden = true;
      this.container.classList.add('is-header-hidden');
    } else if (this.slots.header) {
      const cleanup = mountSlot(this.slots.header, this._header, ctx);
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
    } else {
      this._buildDefaultHeader(ctx);
    }

    // Body
    this._body = el('div', 'ft-shell-body');
    this._stageCol = el('div', 'ft-shell-stage-col');
    this._stageHost = el('div', 'ft-shell-stage');

    // Floating viewport zoom pill
    this._zoomBar = el('div', 'ft-zoom-pill');
    const zoomOut = el('button', 'ft-zoom-btn');
    zoomOut.type = 'button';
    zoomOut.title = this._t('flowTree.shell.tools.zoomOut');
    zoomOut.appendChild(icon('ui.zoomOut', 'nova-icon nova-icon-xs'));
    zoomOut.addEventListener('click', () => this._canvas?.zoomOut?.());
    this._zoomReadout = el('button', 'ft-zoom-readout', '100%');
    this._zoomReadout.type = 'button';
    this._zoomReadout.title = this._t('flowTree.shell.tools.actualSize');
    this._zoomReadout.addEventListener('click', () => this._canvas?.actualSize?.());
    const zoomIn = el('button', 'ft-zoom-btn');
    zoomIn.type = 'button';
    zoomIn.title = this._t('flowTree.shell.tools.zoomIn');
    zoomIn.appendChild(icon('ui.zoomIn', 'nova-icon nova-icon-xs'));
    zoomIn.addEventListener('click', () => this._canvas?.zoomIn?.());
    const fitBtn = el('button', 'ft-zoom-btn');
    fitBtn.type = 'button';
    fitBtn.title = this._t('flowTree.shell.tools.fitView');
    fitBtn.appendChild(icon('ui.fitView', 'nova-icon nova-icon-xs'));
    fitBtn.addEventListener('click', () => this.fitView({ animate: true }));
    this._zoomBtns = { zoomOut, zoomIn, fitBtn };
    this._zoomBar.append(zoomOut, this._zoomReadout, zoomIn, fitBtn);

    // Status bar
    this._footer = el('footer', 'ft-shell-footer');
    this._statusDot = el('span', 'ft-status-dot');
    this._statusText = el('span', 'ft-status-text');
    this._statusMeta = el('span', 'ft-status-meta');
    this._footer.append(this._statusDot, this._statusText, this._statusMeta);
    if (this.regions.footer === 'hidden') {
      this._footer.hidden = true;
      this._stageCol.classList.add('is-footer-hidden');
    }

    this._stageCol.append(this._stageHost, this._footer);

    // Right sidebar + collapse handle
    this._rightWrap = el('aside', 'ft-shell-right');
    this._rightToggle = el('button', 'ft-right-toggle');
    this._rightToggle.type = 'button';
    this._rightToggle.appendChild(icon('flowTree.chevronRight', 'nova-icon nova-icon-xs'));
    this._rightToggle.addEventListener('click', () => this.setSidebarCollapsed(!this._rightCollapsed));
    this._rightContent = el('div', 'ft-shell-right-content');
    this._rightWrap.append(this._rightToggle, this._rightContent);

    if (this.slots.right) {
      const cleanup = mountSlot(this.slots.right, this._rightContent, ctx);
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
    } else {
      this._propertiesPanel = new FlowTreePropertiesPanel({
        container: this._rightContent,
        controller: this.controller,
        dataProviders: this.dataProviders,
        nodePanels: this.nodePanels,
        onClose: () => {
          if (this.autoCollapseRight) {
            this.controller.commands.select({ kind: 'process', id: this.controller.document.id });
          }
          this.setSidebarCollapsed(true);
        },
        iconRegistry: this.iconRegistry,
        themeController: this.themeController,
        i18n: this.i18n,
      });
    }

    this._body.append(this._stageCol, this._rightWrap);
    this.container.append(this._header, this._body);

    this._mountActiveStage();
    this._syncSidebarVisibility();
    this._syncToolbarState();
    this._syncStatusBar();
    hydrateIcons(this.container, this.iconRegistry);
  }

  _buildDefaultHeader(ctx) {
    // Left brand / headerStart
    const startHost = el('div', 'ft-shell-header-start');
    if (this.slots.headerStart) {
      const cleanup = mountSlot(this.slots.headerStart, startHost, ctx);
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
    } else {
      const brandMark = el('span', 'ft-brand-mark');
      brandMark.appendChild(icon('flowTree.tree', 'nova-icon nova-icon-sm'));
      const copy = el('div', 'ft-brand-copy');
      this._brandTitle = el('strong', '', this._t('flowTree.brandTitle'));
      this._brandProcessName = el('span', '', this.controller.document.name);
      copy.append(this._brandTitle, this._brandProcessName);
      this._engineSelect = el('select', 'ft-engine-select');
      this._engineSelect.title = this._t('flowTree.shell.tools.engineLabel');
      for (const opt of [
        { value: 'flowable', label: 'Flowable' },
        { value: 'activiti', label: 'Activiti' },
      ]) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (this.controller.document.engine === opt.value) o.selected = true;
        this._engineSelect.appendChild(o);
      }
      this._engineSelect.addEventListener('change', () => {
        this.controller.commands.setEngine(this._engineSelect.value);
      });
      startHost.append(brandMark, copy, this._engineSelect);
    }

    // Center: mode switch + view switch
    const center = el('div', 'ft-shell-center');
    this._modeSwitch = el('nav', 'ft-segmented');
    this._modeButtons = new Map();
    if (this.allowedModes.length <= 1) this._modeSwitch.hidden = true;
    const modeIcons = { design: 'ui.design', viewer: 'ui.preview', instance: 'ui.trace' };
    for (const m of this.allowedModes) {
      const btn = el('button', `ft-seg-btn${m === this.mode ? ' is-active' : ''}`);
      btn.type = 'button';
      btn.dataset.mode = m;
      const labelEl = el('span', '', this._t(`flowTree.shell.modes.${m}`));
      btn.append(icon(modeIcons[m], 'nova-icon nova-icon-xs'), labelEl);
      btn.addEventListener('click', () => this.setMode(m));
      this._modeButtons.set(m, { btn, labelEl });
      this._modeSwitch.appendChild(btn);
    }

    this._viewSwitch = el('nav', 'ft-segmented is-sub');
    this._viewButtons = new Map();
    for (const v of ['tree', 'bpmn', 'timeline']) {
      const btn = el('button', `ft-seg-btn${v === this.view ? ' is-active' : ''}`, this._t(`flowTree.shell.views.${v}`));
      btn.type = 'button';
      btn.dataset.view = v;
      btn.addEventListener('click', () => this.setView(v));
      this._viewButtons.set(v, btn);
      this._viewSwitch.appendChild(btn);
    }
    center.append(this._modeSwitch, this._viewSwitch);

    // Right tools
    const tools = el('div', 'ft-shell-tools');
    this._undoBtn = el('button', 'ft-tool-btn is-icon');
    this._undoBtn.type = 'button';
    this._undoBtn.title = this._t('flowTree.shell.tools.undo');
    this._undoBtn.appendChild(icon('ui.undo', 'nova-icon nova-icon-sm'));
    this._undoBtn.addEventListener('click', () => this.actions.undo());

    this._redoBtn = el('button', 'ft-tool-btn is-icon');
    this._redoBtn.type = 'button';
    this._redoBtn.title = this._t('flowTree.shell.tools.redo');
    this._redoBtn.appendChild(icon('ui.redo', 'nova-icon nova-icon-sm'));
    this._redoBtn.addEventListener('click', () => this.actions.redo());

    this._xmlBtn = el('button', 'ft-tool-btn');
    this._xmlBtn.type = 'button';
    this._xmlLabel = el('span', '', this._t('flowTree.shell.tools.previewXml'));
    this._xmlBtn.append(icon('flowTree.xml', 'nova-icon nova-icon-xs'), this._xmlLabel);
    this._xmlBtn.addEventListener('click', () => this.openXmlPreview());

    this._designTools = [this._undoBtn, this._redoBtn];
    tools.append(this._undoBtn, this._redoBtn, this._xmlBtn);

    // Trailing action group (replaceable via slots.headerActions)
    const actionsHost = el('div', 'ft-shell-header-actions');
    if (this.slots.headerActions) {
      const cleanup = mountSlot(this.slots.headerActions, actionsHost, ctx);
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
    } else {
      // Validate button with badge
      this._validateWrap = el('div', 'ft-menu-wrap');
      this._validateBtn = el('button', 'ft-tool-btn');
      this._validateBtn.type = 'button';
      this._validateLabel = el('span', '', this._t('flowTree.shell.tools.validate'));
      this._validateBadge = el('em', 'ft-tool-badge', '0');
      this._validateBadge.hidden = true;
      this._validateBtn.append(icon('ui.check', 'nova-icon nova-icon-xs'), this._validateLabel, this._validateBadge);
      this._validateBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        this._toggleValidationPopover();
      });
      this._validateWrap.appendChild(this._validateBtn);

      // Import menu
      this._importWrap = el('div', 'ft-menu-wrap');
      this._importInput = document.createElement('input');
      this._importInput.type = 'file';
      this._importInput.hidden = true;
      this._importInput.addEventListener('change', () => this._handleImportFile());
      const importBtn = el('button', 'ft-tool-btn');
      importBtn.type = 'button';
      this._importLabel = el('span', '', this._t('flowTree.shell.tools.importLabel'));
      importBtn.append(icon('flowTree.upload', 'nova-icon nova-icon-xs'), this._importLabel);
      const importMenu = el('div', 'ft-dropdown-menu');
      importMenu.hidden = true;
      this._importMenu = importMenu;
      this._dropdownTextBindings = [];
      const addImportOption = (accept, kind, titleKey, hintKey) => {
        const opt = el('button', 'ft-dropdown-option');
        opt.type = 'button';
        const titleEl = el('strong', '', this._t(titleKey));
        const hintEl = el('small', '', this._t(hintKey));
        this._dropdownTextBindings.push({ titleEl, hintEl, titleKey, hintKey });
        opt.append(titleEl, hintEl);
        opt.addEventListener('click', () => {
          importMenu.hidden = true;
          this._pendingImportKind = kind;
          this._importInput.accept = accept;
          this._importInput.value = '';
          this._importInput.click();
        });
        importMenu.appendChild(opt);
      };
      addImportOption('.bpmn,.xml,application/xml,text/xml', 'bpmn', 'flowTree.shell.tools.importBpmn', 'flowTree.shell.tools.importBpmnHint');
      addImportOption('.json,application/json', 'json', 'flowTree.shell.tools.importJson', 'flowTree.shell.tools.importJsonHint');
      importBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        exportMenu.hidden = true;
        if (this._validationPopover) { this._validationPopover.remove(); this._validationPopover = null; }
        importMenu.hidden = !importMenu.hidden;
      });
      this._importWrap.append(importBtn, importMenu, this._importInput);
      this._designTools.push(this._importWrap);

      // Export menu
      const exportWrap = el('div', 'ft-menu-wrap');
      const exportBtn = el('button', 'ft-tool-btn is-primary');
      exportBtn.type = 'button';
      this._exportLabel = el('span', '', this._t('flowTree.shell.tools.exportLabel'));
      exportBtn.append(icon('flowTree.download', 'nova-icon nova-icon-xs'), this._exportLabel);
      const exportMenu = el('div', 'ft-dropdown-menu');
      exportMenu.hidden = true;
      this._exportMenu = exportMenu;
      const addExportOption = (titleKey, hintKey, handler) => {
        const opt = el('button', 'ft-dropdown-option');
        opt.type = 'button';
        const titleEl = el('strong', '', this._t(titleKey));
        const hintEl = el('small', '', this._t(hintKey));
        this._dropdownTextBindings.push({ titleEl, hintEl, titleKey, hintKey });
        opt.append(titleEl, hintEl);
        opt.addEventListener('click', () => {
          exportMenu.hidden = true;
          handler();
        });
        exportMenu.appendChild(opt);
      };
      addExportOption('flowTree.shell.tools.exportBpmn', 'flowTree.shell.tools.exportBpmnHint', () => {
        const xml = this.exportXml();
        downloadText(xml, `${this.controller.document.id || 'approval-process'}.bpmn20.xml`, 'application/xml;charset=utf-8');
        this._setTransientStatus(this._t('flowTree.shell.status.exportedXml'));
      });
      addExportOption('flowTree.shell.tools.exportJson', 'flowTree.shell.tools.exportJsonHint', () => {
        const json = JSON.stringify(this.controller.toJSON(), null, 2);
        downloadText(json, `${this.controller.document.id || 'approval-process'}.flowtree.json`, 'application/json;charset=utf-8');
        this._setTransientStatus(this._t('flowTree.shell.status.exportedJson'));
      });
      addExportOption('flowTree.shell.tools.exportSvg', 'flowTree.shell.tools.exportSvgHint', () => {
        this.openSvgExportPreview();
      });
      exportBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        importMenu.hidden = true;
        if (this._validationPopover) { this._validationPopover.remove(); this._validationPopover = null; }
        exportMenu.hidden = !exportMenu.hidden;
      });
      exportWrap.append(exportBtn, exportMenu);

      const closeMenus = (event) => {
        if (!this._importWrap.contains(event.target)) importMenu.hidden = true;
        if (!exportWrap.contains(event.target)) exportMenu.hidden = true;
        if (this._validationPopover && !this._validateWrap.contains(event.target)) {
          this._validationPopover.remove();
          this._validationPopover = null;
        }
      };
      document.addEventListener('click', closeMenus);
      this._cleanups.push(() => document.removeEventListener('click', closeMenus));

      actionsHost.append(this._validateWrap, this._importWrap, exportWrap);
    }

    tools.appendChild(actionsHost);
    this._header.append(startHost, center, tools);
  }

  _mountActiveStage() {
    this._destroyStageView();
    this._stageHost.innerHTML = '';

    const activeView = this.mode === 'design' ? 'tree' : this.view;
    if (activeView === 'tree') {
      const canvasHost = el('div', 'ft-stage-fill');
      this._stageHost.append(canvasHost, this._zoomBar);
      this._zoomBar.hidden = false;
      this._canvas = new FlowTreeCanvas({
        container: canvasHost,
        controller: this.controller,
        mode: this.mode,
        runtime: this.mode === 'instance' ? this.runtime : null,
        runtimeAppearance: this.runtimeAppearance,
        runtimeAssetResolver: this.runtimeAssetResolver,
        formatRuntimeTime: this.formatRuntimeTime,
        runtimeTimeFormat: this.runtimeTimeFormat,
        nodeSummaryResolver: this.nodeSummaryResolver,
        nodeCardRenderer: this.nodeCardRenderer,
        iconRegistry: this.iconRegistry,
        themeController: this.themeController,
        i18n: this.i18n,
        onViewportChange: ({ zoom }) => {
          if (this._zoomReadout) this._zoomReadout.textContent = `${Math.round(zoom * 100)}%`;
        },
      });
    } else {
      const viewerHost = el('div', 'ft-stage-fill');
      this._stageHost.appendChild(viewerHost);
      this._zoomBar.hidden = true;
      const compiled = compileFlowTreeToBpmn(this.controller.document, {
        ...(this.controller.getCompileOptions?.() || {}),
        ...(this.compileOptions || {}),
        i18n: this.i18n,
        nodeRegistry: this.controller.nodeRegistry,
      });
      this._bpmnViewer = new BpmnViewer({
        container: viewerHost,
        model: compiled,
        mode: this.mode === 'instance' ? 'instance' : 'viewer',
        runtime: this.mode === 'instance' ? this.runtime : null,
        projection: activeView === 'timeline' ? 'compact' : 'standard',
        runtimeAppearance: this.runtimeAppearance,
        runtimeAssetResolver: this.runtimeAssetResolver,
        formatRuntimeTime: this.formatRuntimeTime,
        runtimeTimeFormat: this.runtimeTimeFormat,
        iconRegistry: this.iconRegistry,
        themeController: this.themeController,
        i18n: this.i18n,
      });
      if (activeView !== 'timeline') {
        requestAnimationFrame(() => {
          if (!this._destroyed) this._bpmnViewer?.fitView?.();
        });
      }
    }
    this._syncViewButtons();
  }

  _destroyStageView() {
    this._canvas?.destroy();
    this._canvas = null;
    this._bpmnViewer?.destroy();
    this._bpmnViewer = null;
  }

  _syncBpmnViewerIfActive() {
    if (!this._bpmnViewer) return;
    const compiled = compileFlowTreeToBpmn(this.controller.document, {
      ...(this.controller.getCompileOptions?.() || {}),
      ...(this.compileOptions || {}),
      i18n: this.i18n,
      nodeRegistry: this.controller.nodeRegistry,
    });
    this._bpmnViewer.setModel(compiled);
  }

  _syncViewButtons() {
    if (!this._viewSwitch) return;
    const showSwitch = this.mode !== 'design';
    this._viewSwitch.hidden = !showSwitch;
    if (!showSwitch) return;
    for (const [v, btn] of this._viewButtons.entries()) {
      btn.hidden = v === 'timeline' && this.mode !== 'instance';
      btn.classList.toggle('is-active', v === this.view);
    }
  }

  _syncSidebarVisibility() {
    const showRight = this.regions.right === 'hidden'
      ? false
      : this.regions.right === 'default'
        ? true
        : this.mode === 'design';
    this._rightWrap.hidden = !showRight;
    this._body.classList.toggle('is-right-hidden', !showRight);
    this._body.classList.toggle('is-right-collapsed', showRight && this._rightCollapsed);
    this._rightWrap.classList.toggle('is-collapsed', this._rightCollapsed);
  }

  _syncToolbarState() {
    const state = this.controller.getState();
    if (this._brandProcessName) this._brandProcessName.textContent = state.document.name;
    if (this._engineSelect) this._engineSelect.value = state.document.engine;
    if (this._undoBtn) this._undoBtn.disabled = !state.canUndo;
    if (this._redoBtn) this._redoBtn.disabled = !state.canRedo;
    const readonly = this.mode !== 'design';
    for (const item of this._designTools || []) item.hidden = readonly;
    if (this._engineSelect) this._engineSelect.disabled = readonly;
    if (this._validateBadge) {
      const count = state.validationIssues.length;
      this._validateBadge.hidden = count === 0;
      this._validateBadge.textContent = String(count);
      this._validateBadge.classList.toggle('is-error', state.validationIssues.some((i) => i.level === 'error'));
    }
  }

  _syncStatusBar() {
    if (!this._statusText) return;
    const state = this.controller.getState();
    const errors = state.validationIssues.filter((i) => i.level === 'error').length;
    const warnings = state.validationIssues.filter((i) => i.level === 'warning').length;
    this._statusDot.className = `ft-status-dot is-${errors ? 'error' : warnings ? 'warning' : 'ok'}`;
    this._statusText.textContent = errors || warnings
      ? this._t('flowTree.shell.status.validationIssues', { errors, warnings })
      : this._t('flowTree.shell.status.validPassed');
    this._statusMeta.textContent = `${this._t('flowTree.shell.status.nodeCount', { count: state.nodeCount })} · ${state.engine.toUpperCase()}`;
  }

  _setTransientStatus(message) {
    if (!this._statusText) return;
    this._statusText.textContent = message;
  }

  _rebuildChromeText() {
    if (this._brandTitle) this._brandTitle.textContent = this._t('flowTree.brandTitle');
    if (this._engineSelect) this._engineSelect.title = this._t('flowTree.shell.tools.engineLabel');
    this._modeButtons?.forEach(({ labelEl }, m) => {
      labelEl.textContent = this._t(`flowTree.shell.modes.${m}`);
    });
    this._viewButtons?.forEach((btn, v) => {
      btn.textContent = this._t(`flowTree.shell.views.${v}`);
    });
    if (this._undoBtn) this._undoBtn.title = this._t('flowTree.shell.tools.undo');
    if (this._redoBtn) this._redoBtn.title = this._t('flowTree.shell.tools.redo');
    if (this._xmlLabel) this._xmlLabel.textContent = this._t('flowTree.shell.tools.previewXml');
    if (this._validateLabel) this._validateLabel.textContent = this._t('flowTree.shell.tools.validate');
    if (this._importLabel) this._importLabel.textContent = this._t('flowTree.shell.tools.importLabel');
    if (this._exportLabel) this._exportLabel.textContent = this._t('flowTree.shell.tools.exportLabel');
    this._dropdownTextBindings?.forEach(({ titleEl, hintEl, titleKey, hintKey }) => {
      titleEl.textContent = this._t(titleKey);
      hintEl.textContent = this._t(hintKey);
    });
    if (this._zoomBtns) {
      this._zoomBtns.zoomOut.title = this._t('flowTree.shell.tools.zoomOut');
      this._zoomBtns.zoomIn.title = this._t('flowTree.shell.tools.zoomIn');
      this._zoomBtns.fitBtn.title = this._t('flowTree.shell.tools.fitView');
    }
    if (this._zoomReadout) this._zoomReadout.title = this._t('flowTree.shell.tools.actualSize');
    this._syncStatusBar();
  }

  _toggleValidationPopover() {
    if (this._validationPopover) {
      this._validationPopover.remove();
      this._validationPopover = null;
      return;
    }
    const result = this.validate('toolbar');
    const pop = el('div', 'ft-validation-popover');
    pop.appendChild(el('div', 'ft-validation-head', this._t('flowTree.shell.validationPanel.title')));
    const list = el('div', 'ft-validation-list');
    if (!result.issues.length) {
      list.appendChild(el('div', 'ft-validation-empty', this._t('flowTree.shell.validationPanel.empty')));
    } else {
      for (const issue of result.issues) {
        const row = el('button', `ft-validation-row is-${issue.level}`);
        row.type = 'button';
        row.append(
          icon('flowTree.warning', 'nova-icon nova-icon-xs'),
          el('span', '', issue.message),
          ...(issue.nodeId ? [el('em', '', this._t('flowTree.shell.validationPanel.locate'))] : []),
        );
        row.addEventListener('click', () => {
          if (issue.nodeId) {
            this.controller.commands.select({ kind: 'node', id: issue.nodeId });
            this.revealNode(issue.nodeId);
          }
          pop.remove();
          this._validationPopover = null;
        });
        list.appendChild(row);
      }
    }
    pop.appendChild(list);
    this._validateWrap.appendChild(pop);
    hydrateIcons(pop, this.iconRegistry);
    this._validationPopover = pop;
  }

  async _handleImportFile() {
    const file = this._importInput?.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      if (this._pendingImportKind === 'json') {
        this.controller.fromJSON(content);
      } else {
        const res = this.importXml(content);
        if (!res.compatible) {
          const err = new Error(this._t('flowTree.shell.status.importIncompatible'));
          err.diagnostics = res.diagnostics;
          this.onImportError?.(err, content);
          this._setTransientStatus(err.message);
          return;
        }
      }
      this._setTransientStatus(this._t('flowTree.shell.status.importedSuccess'));
      requestAnimationFrame(() => this.fitView());
    } catch (error) {
      this.onImportError?.(error, '');
      this._setTransientStatus(error?.message || String(error));
    }
  }

  openXmlPreview() {
    this._xmlModal?.remove();
    const xml = this.exportXml();
    const backdrop = el('div', 'ft-modal-backdrop');
    const modal = el('section', 'ft-xml-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', this._t('flowTree.shell.status.xmlPreviewTitle'));

    const head = el('header', 'ft-xml-modal-head');
    head.append(
      el('strong', '', `${this._t('flowTree.shell.status.xmlPreviewTitle')} (${this.controller.document.engine.toUpperCase()})`),
      (() => {
        const btns = el('div', 'ft-xml-modal-actions');
        const copyBtn = el('button', 'ft-tool-btn', this._t('flowTree.shell.status.copyXml'));
        copyBtn.type = 'button';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard?.writeText(xml);
            copyBtn.textContent = this._t('flowTree.shell.status.copiedXml');
          } catch {
            // Clipboard unavailable
          }
        });
        const dlBtn = el('button', 'ft-tool-btn is-primary', this._t('flowTree.shell.status.downloadXml'));
        dlBtn.type = 'button';
        dlBtn.addEventListener('click', () => {
          downloadText(xml, `${this.controller.document.id || 'approval-process'}.bpmn20.xml`);
        });
        const closeBtn = el('button', 'ft-icon-btn');
        closeBtn.type = 'button';
        closeBtn.appendChild(icon('ui.close', 'nova-icon nova-icon-sm'));
        closeBtn.addEventListener('click', () => { backdrop.remove(); this._xmlModal = null; });
        btns.append(copyBtn, dlBtn, closeBtn);
        return btns;
      })(),
    );

    const pre = el('pre', 'ft-xml-pre');
    pre.textContent = xml;
    modal.append(head, pre);
    backdrop.appendChild(modal);
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) { backdrop.remove(); this._xmlModal = null; }
    });
    this.container.appendChild(backdrop);
    hydrateIcons(backdrop, this.iconRegistry);
    this._xmlModal = backdrop;
  }

  getMode() { return this.mode; }
  setMode(nextMode) {
    if (!this.allowedModes.includes(nextMode) || nextMode === this.mode) return false;
    this.mode = nextMode;
    if (this.mode === 'design') this.view = 'tree';
    else if (this.mode === 'viewer' && this.view === 'timeline') this.view = 'tree';
    if (this.autoCollapseRight && this.mode === 'design') {
      const sel = this.controller.getState().selection;
      this._rightCollapsed = sel?.kind !== 'node';
    }
    this._modeButtons?.forEach(({ btn }, m) => btn.classList.toggle('is-active', m === this.mode));
    this._syncSidebarVisibility();
    this._syncToolbarState();
    this._mountActiveStage();
    this.onModeChange?.({ mode: this.mode, view: this.view });
    this._modeListeners.forEach((fn) => fn({ mode: this.mode, view: this.view }));
    return true;
  }

  getView() { return this.view; }
  setView(nextView) {
    if (!['tree', 'bpmn', 'timeline'].includes(nextView)) return false;
    if (nextView === 'timeline' && this.mode !== 'instance') return false;
    if (this.mode === 'design' && nextView !== 'tree') return false;
    if (this.view === nextView) return true;
    this.view = nextView;
    this._mountActiveStage();
    return true;
  }

  setRuntime(runtime) {
    this.runtime = runtime;
    if (this.mode === 'instance') {
      if (this._canvas) this._canvas.setRuntime(runtime);
      if (this._bpmnViewer) this._bpmnViewer.setRuntime(runtime);
    }
  }

  setDataProviders(providers) {
    this.dataProviders = providers || {};
    this._propertiesPanel?.setDataProviders(this.dataProviders);
  }

  setSidebarCollapsed(collapsed) {
    this._rightCollapsed = Boolean(collapsed);
    this._syncSidebarVisibility();
    this._sidebarListeners.forEach((fn) => fn(this.getSidebarState()));
    return this._rightCollapsed;
  }

  getSidebarState() {
    return Object.freeze({ rightCollapsed: this._rightCollapsed });
  }

  subscribeSidebarChange(listener) {
    if (typeof listener !== 'function') return () => {};
    this._sidebarListeners.add(listener);
    return () => this._sidebarListeners.delete(listener);
  }

  getPanelSelection() {
    const state = this.controller.getState();
    return Object.freeze({
      selection: state.selection,
      selectedNode: state.selectedNode,
    });
  }

  subscribePanelSelection(listener) {
    if (typeof listener !== 'function') return () => {};
    this._panelSelectionListeners.add(listener);
    return () => this._panelSelectionListeners.delete(listener);
  }

  _notifyPanelSelection() {
    const snapshot = this.getPanelSelection();
    this._panelSelectionListeners.forEach((fn) => fn(snapshot));
  }

  subscribeMode(listener) {
    if (typeof listener !== 'function') return () => {};
    this._modeListeners.add(listener);
    return () => this._modeListeners.delete(listener);
  }

  subscribeValidation(listener) {
    if (typeof listener !== 'function') return () => {};
    this._validationListeners.add(listener);
    return () => this._validationListeners.delete(listener);
  }

  validate(source = 'api') {
    const issues = this.controller.validate();
    const errorCount = issues.filter((item) => item.level === 'error').length;
    const warningCount = issues.filter((item) => item.level === 'warning').length;
    const result = Object.freeze({
      source,
      issues,
      errorCount,
      warningCount,
      valid: errorCount === 0,
    });
    this._syncToolbarState();
    this._syncStatusBar();
    this.onValidation?.(result);
    this._validationListeners.forEach((fn) => fn(result));
    return result;
  }

  exportXml(engine = this.controller.document.engine, options = {}) {
    return exportFlowTreeBpmnXml(this.controller.document, engine, {
      ...(this.controller.getCompileOptions?.() || {}),
      ...(this.compileOptions || {}),
      i18n: this.i18n,
      nodeRegistry: this.controller.nodeRegistry,
      ...options,
    });
  }

  refresh() {
    this.controller.refresh?.();
    this._canvas?.render();
    this._syncToolbarState();
    this._syncStatusBar();
  }

  importXml(xml, engine = null, options = {}) {
    const result = decompileBpmnToFlowTree(xml, engine, {
      i18n: this.i18n,
      nodeRegistry: this.controller.nodeRegistry,
      ...options,
    });
    if (result.compatible && result.document) {
      this.controller.setDocument(result.document);
    }
    return result;
  }

  exportSvg(options = {}) {
    if (this._canvas) return this._canvas.exportSvg(options);
    if (this._bpmnViewer) return this._bpmnViewer.exportSvg(options);
    return null;
  }

  openSvgExportPreview(options = {}) {
    if (this._svgExportPreview && !this._svgExportPreview.closed) {
      this._svgExportPreview.focus();
      return this._svgExportPreview;
    }
    if (!this._canvas && !this._bpmnViewer) return null;
    const viewLabel = this._t(`flowTree.shell.views.${this.mode === 'design' ? 'tree' : this.view}`);
    const filename = options.filename || `${this.controller.document.name || this.controller.document.id || 'approval-flow'}-${viewLabel}`;
    this._svgExportPreview = openSvgExportPreview({
      container: this.container,
      title: options.previewTitle || this._t('exportSvg.preview.defaultTitle'),
      initialTheme: options.theme || 'current',
      i18n: this.i18n,
      createArtifact: (previewOptions) => this.exportSvg({ ...options, ...previewOptions, filename }),
      onClose: () => { this._svgExportPreview = null; },
      onDownload: (artifact) => {
        this._setTransientStatus(this._t('shell.status.exportedSvg', { filename: artifact.filename }));
        options.onDownload?.(artifact);
      },
    });
    return this._svgExportPreview;
  }

  fitView(options = {}) {
    this._canvas?.fitView?.(28, options);
    this._bpmnViewer?.fitView?.();
  }

  revealNode(nodeId) {
    return this._canvas?.revealNode?.(nodeId) ?? false;
  }

  setTheme(theme) { return this.themeController.setTheme(theme); }
  setLocale(locale, messages) {
    if (!this._ownsI18n && this.controller?.setLocale) return this.controller.setLocale(locale, messages);
    return this.i18n.setLocale(locale, messages);
  }
  getLocale() { return this.i18n.getState(); }

  destroy() {
    this._destroyed = true;
    this._xmlModal?.remove();
    this._svgExportPreview?.close?.({ immediate: true });
    this._validationPopover?.remove();
    this._destroyStageView();
    this._propertiesPanel?.destroy();
    this._offController?.();
    this._cleanups.splice(0).forEach((fn) => fn?.());
    this.themeController.destroy();
    this.container.innerHTML = '';
    this.container.classList.remove('nova-ft-shell', 'is-header-hidden');
  }
}
