import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { createDefaultIconRegistry, hydrateIcons } from '../../icons/src/index.js';
import { ThemeController, applyRuntimeTone, createRuntimeAppearance } from '../../theme/src/index.js';
import { createRuntimePresentation } from '../../runtime/src/index.js';
import { renderDefaultRuntimeDetails } from '../../viewer/src/index.js';
import { openSvgExportPreview } from '../../export-svg/src/index.js';
import {
  FLOW_TREE_NODE_DEFINITIONS,
  countBranchSteps,
  findFlowTreeNode,
  formatFlowTreeNodeSummary,
  isRouteNode,
  resolveFlowTreeTypeLabel,
} from '../../flow-tree/src/index.js';
import { compileFlowTreeToBpmn } from '../../flow-tree-bpmn/src/index.js';
import { exportFlowTreeSvg } from './export-svg.js';

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 2.0;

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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class FlowTreeCanvas {
  constructor(options = {}) {
    const {
      container,
      controller,
      mode = 'design',
      runtime = null,
      runtimeAppearance = null,
      runtimeAssetResolver = null,
      formatRuntimeTime = null,
      runtimeTimeFormat = null,
      nodeSummaryResolver = null,
      nodeCardRenderer = null,
      iconRegistry = createDefaultIconRegistry(),
      themeController = null,
      theme = null,
      onThemeChange = null,
      onNodeClick = null,
      onViewportChange = null,
      i18n = null,
      locale,
      messages,
    } = options;

    if (!container) throw new Error('FlowTreeCanvas requires a container.');
    if (!controller) throw new Error('FlowTreeCanvas requires a FlowTreeController.');

    this.container = container;
    this.controller = controller;
    this.mode = ['design', 'viewer', 'instance'].includes(mode) ? mode : 'design';
    this.runtime = runtime;
    this.runtimeAppearanceOptions = runtimeAppearance || {};
    this.runtimeAssetResolver = runtimeAssetResolver;
    this.formatRuntimeTime = formatRuntimeTime;
    this.runtimeTimeFormat = runtimeTimeFormat;
    this.nodeSummaryResolver = nodeSummaryResolver;
    this.nodeCardRenderer = nodeCardRenderer;
    this.iconRegistry = iconRegistry;
    this.onNodeClick = onNodeClick;
    this.onViewportChange = onViewportChange;

    if (i18n) {
      this.i18n = resolveI18n(i18n);
      this._ownsI18n = false;
    } else if (locale !== undefined || messages !== undefined) {
      this.i18n = createI18n({ locale, messages });
      this._ownsI18n = true;
    } else if (controller.i18n) {
      this.i18n = controller.i18n;
      this._ownsI18n = false;
    } else {
      this.i18n = createI18n();
      this._ownsI18n = true;
    }

    this.themeController = themeController || new ThemeController({ root: container, theme, onChange: onThemeChange });
    this._ownsThemeController = !themeController;
    this.runtimeAppearance = createRuntimeAppearance(this.runtimeAppearanceOptions, { i18n: this.i18n });

    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._panning = null;
    this._draggingNodeId = null;
    this._addMenu = null;
    this._addMenuAnchor = null;
    this._pendingCardDown = null;
    this._knownNodeIds = new Set();
    this._hasRenderedOnce = false;
    this._hasInitialFit = false;
    this._transformAnimTimer = null;
    this._detailsCleanup = null;
    this._detailsRoot = null;
    this._cardCleanups = [];
    this._svgExportPreview = null;
    this._runtimePresentation = null;
    this._undoToast = null;
    this._undoToastTimer = null;
    this._renamingNodeId = null;

    this._buildFrame();
    this._bindEvents();

    this._offController = controller.subscribe((event) => {
      if (event.type === 'localeChanged') {
        this.runtimeAppearance = createRuntimeAppearance(this.runtimeAppearanceOptions, { i18n: this.i18n });
      }
      this.render();
    });
    this._offI18n = this._ownsI18n ? this.i18n.subscribe(() => {
      this.runtimeAppearance = createRuntimeAppearance(this.runtimeAppearanceOptions, { i18n: this.i18n });
      this.render();
    }) : null;

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        if (!this._hasInitialFit) this.fitView(56, { animate: false });
      });
      this._resizeObserver.observe(this.viewport);
    }

    this.render();
    requestAnimationFrame(() => this.fitView(56, { animate: false }));
  }

  _t(key, params) {
    return this.i18n.t(key, params);
  }

  _buildFrame() {
    this.container.innerHTML = '';
    this.container.classList.add('nova-ft-canvas');
    this.container.tabIndex = this.container.tabIndex >= 0 ? this.container.tabIndex : 0;

    this.viewport = el('div', 'ft-viewport');
    this.stage = el('div', 'ft-stage');
    this.treeHost = el('div', 'ft-tree-host');
    this.stage.appendChild(this.treeHost);
    this.viewport.appendChild(this.stage);

    this.overlayHost = el('div', 'ft-overlay-host');
    this.container.append(this.viewport, this.overlayHost);
  }

  _bindEvents() {
    this._onWheel = (event) => {
      if (event.target?.closest?.('.ft-add-menu, .mb-runtime-details-popover')) return;
      event.preventDefault();
      this._stopTransformAnimation();
      if (event.ctrlKey || event.metaKey) {
        const factor = event.deltaY < 0 ? 1.1 : 0.9;
        this._zoomAtClientPoint(this.zoom * factor, event.clientX, event.clientY, { animate: false });
      } else {
        this.pan.x -= event.deltaX;
        this.pan.y -= event.deltaY;
        this._applyTransform({ animate: false });
      }
    };

    this._onPointerDown = (event) => {
      if (event.button !== 0) return;
      const cardOrEnd = event.target?.closest?.('.ft-card, .ft-end-node');
      if (cardOrEnd) {
        if (!event.target?.closest?.('.ft-card-action, .ft-branch-shift')) {
          const nodeId = cardOrEnd.dataset?.ftNodeId;
          if (nodeId) {
            this._pendingCardDown = {
              nodeId,
              x: event.clientX,
              y: event.clientY,
              handled: false,
            };
          }
        }
        return;
      }
      if (event.target?.closest?.('.ft-add-btn, .ft-add-branch-btn, .ft-add-menu, .ft-branch-collapsed-pill, .mb-runtime-details-popover, button, input')) {
        return;
      }
      this._stopTransformAnimation();
      this._closeAddMenu();
      this.closeRuntimeDetails();
      this._panning = {
        startX: event.clientX,
        startY: event.clientY,
        originX: this.pan.x,
        originY: this.pan.y,
        moved: false,
      };
      this.viewport.classList.add('is-panning');
      this.viewport.setPointerCapture?.(event.pointerId);
    };

    this._onPointerMove = (event) => {
      if (!this._panning) return;
      const dx = event.clientX - this._panning.startX;
      const dy = event.clientY - this._panning.startY;
      if (Math.hypot(dx, dy) > 3) this._panning.moved = true;
      this.pan.x = this._panning.originX + dx;
      this.pan.y = this._panning.originY + dy;
      this._applyTransform({ animate: false });
    };

    this._onPointerUp = (event) => {
      if (this._pendingCardDown) {
        const pending = this._pendingCardDown;
        const moved = Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 6;
        queueMicrotask(() => {
          if (this._pendingCardDown === pending) this._pendingCardDown = null;
          if (!moved && !pending.handled && !this._draggingNodeId && this.container.isConnected) {
            this._activateNodeById(pending.nodeId);
          }
        });
      }
      if (!this._panning) return;
      const wasClick = !this._panning.moved;
      this._panning = null;
      this.viewport.classList.remove('is-panning');
      this.viewport.releasePointerCapture?.(event.pointerId);
      if (wasClick) {
        this.container.focus({ preventScroll: true });
        if (this.mode === 'design') {
          this.controller.commands.select({ kind: 'process', id: this.controller.document.id });
        }
      }
    };

    this._onOutsidePointerDown = (event) => {
      if (this._addMenu && !this._addMenu.contains(event.target) && !event.target?.closest?.('.ft-add-btn')) {
        this._closeAddMenu();
      }
      if (this._detailsRoot && !this._detailsRoot.contains(event.target) && !event.target?.closest?.('.ft-card')) {
        this.closeRuntimeDetails();
      }
    };

    this._onKeyDown = (event) => {
      if (event.key === 'Escape') {
        this._closeAddMenu();
        this.closeRuntimeDetails();
        return;
      }
      if (this.mode !== 'design') return;
      if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) this.controller.commands.redo();
        else this.controller.commands.undo();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        this.controller.commands.redo();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        const selected = this.controller.getSelectedNode();
        if (selected && !['starter', 'end'].includes(selected.type)) {
          event.preventDefault();
          this.controller.commands.removeNode(selected.id);
        }
      }
    };

    this.viewport.addEventListener('wheel', this._onWheel, { passive: false });
    this.viewport.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    document.addEventListener('pointerdown', this._onOutsidePointerDown, true);
    this.container.addEventListener('keydown', this._onKeyDown);
  }

  _stopTransformAnimation() {
    if (this._transformAnimTimer) {
      clearTimeout(this._transformAnimTimer);
      this._transformAnimTimer = null;
    }
    this.stage?.classList.remove('is-animating');
  }

  _applyTransform({ animate = false } = {}) {
    if (animate) {
      this.stage.classList.add('is-animating');
      if (this._transformAnimTimer) clearTimeout(this._transformAnimTimer);
      this._transformAnimTimer = setTimeout(() => {
        this.stage?.classList.remove('is-animating');
        this._transformAnimTimer = null;
      }, 220);
    } else {
      this._stopTransformAnimation();
    }
    this.stage.style.transform = `translate3d(${Math.round(this.pan.x)}px, ${Math.round(this.pan.y)}px, 0) scale(${this.zoom})`;
    this.onViewportChange?.({ zoom: this.zoom, pan: { ...this.pan } });
  }

  _zoomAtClientPoint(nextZoom, clientX, clientY, { animate = false } = {}) {
    const rect = this.viewport.getBoundingClientRect();
    const clamped = Math.round(clamp(nextZoom, ZOOM_MIN, ZOOM_MAX) * 100) / 100;
    const vx = clientX - rect.left;
    const vy = clientY - rect.top;
    const worldX = (vx - this.pan.x) / this.zoom;
    const worldY = (vy - this.pan.y) / this.zoom;
    this.zoom = clamped;
    this.pan.x = vx - worldX * this.zoom;
    this.pan.y = vy - worldY * this.zoom;
    this._applyTransform({ animate });
  }

  zoomIn() {
    const rect = this.viewport.getBoundingClientRect();
    this._zoomAtClientPoint(this.zoom + 0.1, rect.left + rect.width / 2, rect.top + rect.height / 2, { animate: true });
  }

  zoomOut() {
    const rect = this.viewport.getBoundingClientRect();
    this._zoomAtClientPoint(this.zoom - 0.1, rect.left + rect.width / 2, rect.top + rect.height / 2, { animate: true });
  }

  actualSize() {
    const rect = this.viewport.getBoundingClientRect();
    const contentW = Math.max(this.treeHost.offsetWidth, this.treeHost.scrollWidth) || 260;
    this.zoom = 1;
    this.pan.x = Math.round((rect.width - contentW) / 2);
    this.pan.y = 32;
    this._applyTransform({ animate: true });
  }

  fitView(padding = 28, { animate = false } = {}) {
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this._hasInitialFit = true;
    const contentW = Math.max(this.treeHost.offsetWidth, this.treeHost.scrollWidth) || 260;
    const contentH = Math.max(this.treeHost.offsetHeight, this.treeHost.scrollHeight) || 360;
    const scaleX = (rect.width - padding * 2) / Math.max(contentW, 1);
    const scaleY = (rect.height - padding * 2) / Math.max(contentH, 1);
    const nextZoom = clamp(Math.min(scaleX, scaleY, 1), ZOOM_MIN, 1);
    this.zoom = Math.round(nextZoom * 20) / 20;
    this.pan.x = Math.round((rect.width - contentW * this.zoom) / 2);
    this.pan.y = Math.round(contentH * this.zoom < rect.height - padding * 2
      ? (rect.height - contentH * this.zoom) / 2
      : padding);
    this._applyTransform({ animate });
  }

  revealNode(nodeId) {
    const card = this.treeHost.querySelector(`[data-ft-node-id="${CSS.escape(nodeId)}"]`);
    if (!card) return false;
    const vpRect = this.viewport.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const targetX = vpRect.left + vpRect.width / 2;
    const targetY = vpRect.top + vpRect.height * 0.38;
    this.pan.x += targetX - (cardRect.left + cardRect.width / 2);
    this.pan.y += targetY - (cardRect.top + cardRect.height / 2);
    this._applyTransform({ animate: true });
    card.classList.remove('is-pulsed');
    void card.offsetWidth;
    card.classList.add('is-pulsed');
    return true;
  }

  _activateNodeById(nodeId) {
    const node = findFlowTreeNode(this.controller.document, nodeId);
    if (!node) return;
    this._closeAddMenu();
    this.controller.commands.select({ kind: 'node', id: node.id });
    this.container.focus({ preventScroll: true });
    const runtimeState = this.mode === 'instance' ? this._runtimePresentation?.getNode?.(node.id) : null;
    this.onNodeClick?.(node, runtimeState);
    if (this.mode === 'instance' && runtimeState && (runtimeState.records?.length || runtimeState.actions?.length || runtimeState.status !== 'idle')) {
      this._openRuntimeDetails(node, runtimeState);
    }
  }

  getViewportState() {
    return { zoom: this.zoom, pan: { ...this.pan } };
  }

  setViewportState(state) {
    if (!state) return false;
    this.zoom = clamp(Number(state.zoom) || 1, ZOOM_MIN, ZOOM_MAX);
    this.pan = { x: Number(state.pan?.x || 0), y: Number(state.pan?.y || 0) };
    this._applyTransform();
    return true;
  }

  setMode(mode) {
    if (!['design', 'viewer', 'instance'].includes(mode)) return;
    this.mode = mode;
    this._closeAddMenu();
    this.closeRuntimeDetails();
    this.render();
  }

  setRuntime(runtime) {
    this.runtime = runtime;
    this.closeRuntimeDetails();
    this.render();
  }

  setTheme(theme) { return this.themeController.setTheme(theme); }
  setLocale(locale, messages) {
    if (!this._ownsI18n && this.controller?.setLocale) return this.controller.setLocale(locale, messages);
    return this.i18n.setLocale(locale, messages);
  }

  exportSvg(options = {}) {
    return exportFlowTreeSvg({
      document: this.controller.document,
      runtimePresentation: this.mode === 'instance' ? this._runtimePresentation : null,
      runtimeAppearance: this.runtimeAppearance,
      themeController: this.themeController,
      iconRegistry: this.iconRegistry,
      nodeRegistry: this.controller.nodeRegistry,
      nodeSummaryResolver: this.nodeSummaryResolver,
      i18n: this.i18n,
    }, options);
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

  _closeAddMenu() {
    if (this._addMenu) {
      this._addMenu.remove();
      this._addMenu = null;
    }
    this._addMenuAnchor = null;
  }

  closeRuntimeDetails() {
    this._detailsCleanup?.();
    this._detailsCleanup = null;
    this._detailsRoot = null;
  }

  _openRuntimeDetails(node, presentation) {
    this.closeRuntimeDetails();
    if (!presentation) return;
    const host = el('div', 'ft-runtime-details-wrap');
    this.overlayHost.appendChild(host);
    this._detailsRoot = host;
    const cleanup = renderDefaultRuntimeDetails({
      container: host,
      viewer: {
        i18n: this.i18n,
        runtimeAppearance: this.runtimeAppearance,
        formatRuntimeTime: this.formatRuntimeTime,
        runtimeTimeFormat: this.runtimeTimeFormat,
      },
      node,
      presentation,
      close: () => this.closeRuntimeDetails(),
      resolveAsset: this.runtimeAssetResolver,
      i18n: this.i18n,
      formatRuntimeTime: this.formatRuntimeTime,
      runtimeTimeFormat: this.runtimeTimeFormat,
    });
    this._detailsCleanup = () => {
      cleanup?.();
      host.remove();
    };
  }

  _openAddMenu(anchorButton, containerRef, index, hasTrailingSteps) {
    if (this._addMenu && this._addMenuAnchor === anchorButton) {
      this._closeAddMenu();
      return;
    }
    this._closeAddMenu();
    this._addMenuAnchor = anchorButton;
    const menu = el('div', 'ft-add-menu');
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', this._t('flowTree.addMenu.title'));

    const header = el('div', 'ft-add-menu-head');
    header.append(
      el('strong', '', this._t('flowTree.addMenu.title')),
      (() => {
        const closeBtn = el('button', 'ft-icon-btn');
        closeBtn.type = 'button';
        closeBtn.appendChild(icon('ui.close', 'nova-icon nova-icon-xs'));
        closeBtn.addEventListener('click', () => this._closeAddMenu());
        return closeBtn;
      })(),
    );
    menu.appendChild(header);

    let wrapFollowing = false;
    if (hasTrailingSteps) {
      const wrapLabel = el('label', 'ft-add-menu-wrap');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.addEventListener('change', () => { wrapFollowing = checkbox.checked; });
      wrapLabel.append(checkbox, el('span', '', this._t('flowTree.addMenu.wrapFollowing')));
      menu.appendChild(wrapLabel);
    }

    const insertable = this.controller.nodeRegistry
      .listInsertable()
      .filter((item) => (typeof this.controller.allowsNodeType === 'function' ? this.controller.allowsNodeType(item.type) : true));
    const groups = [
      { id: 'approval', title: this._t('flowTree.addMenu.groups.approval') },
      { id: 'routing', title: this._t('flowTree.addMenu.groups.routing') },
      { id: 'automation', title: this._t('flowTree.addMenu.groups.automation') },
      { id: 'custom', title: this._t('flowTree.addMenu.groups.custom') },
    ];

    for (const group of groups) {
      const items = insertable.filter((item) => (item.group || 'custom') === group.id);
      if (!items.length) continue;
      const section = el('div', 'ft-add-menu-group');
      section.appendChild(el('div', 'ft-add-menu-group-title', group.title));
      const grid = el('div', 'ft-add-menu-grid');
      for (const def of items) {
        const btn = el('button', `ft-add-menu-item tone-${def.tone || 'primary'}`);
        btn.type = 'button';
        const iconWrap = el('span', `ft-add-menu-icon tone-${def.tone || 'primary'}`);
        iconWrap.appendChild(icon(def.iconId || 'flowTree.trigger', 'nova-icon nova-icon-sm'));
        const copy = el('span', 'ft-add-menu-copy');
        const label = resolveFlowTreeTypeLabel(def.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry });
        const descKey = `flowTree.nodeDescriptions.${def.type}`;
        const desc = def.description || (this.i18n.t(descKey) !== descKey ? this.i18n.t(descKey) : '');
        if (desc) btn.title = desc;
        copy.append(el('strong', '', label));
        btn.append(iconWrap, copy);
        btn.addEventListener('click', () => {
          this._closeAddMenu();
          if (def.kind === 'route') {
            this.controller.commands.insertRoute(containerRef, index, def.type, { wrapFollowingSteps: wrapFollowing });
          } else {
            this.controller.commands.insertStep(containerRef, index, def.type);
          }
        });
        grid.appendChild(btn);
      }
      section.appendChild(grid);
      menu.appendChild(section);
    }

    this.overlayHost.appendChild(menu);
    hydrateIcons(menu, this.iconRegistry);

    const hostRect = this.container.getBoundingClientRect();
    const btnRect = anchorButton.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const bottomSafe = 54;
    let left = btnRect.left - hostRect.left + btnRect.width / 2 - menuRect.width / 2;
    let top = btnRect.bottom - hostRect.top + 8;
    left = clamp(left, 12, Math.max(12, hostRect.width - menuRect.width - 12));
    if (top + menuRect.height > hostRect.height - bottomSafe) {
      const aboveTop = btnRect.top - hostRect.top - menuRect.height - 8;
      top = aboveTop >= 12
        ? aboveTop
        : clamp(hostRect.height - menuRect.height - bottomSafe, 12, Math.max(12, hostRect.height - menuRect.height - 12));
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    this._addMenu = menu;
  }

  _dismissUndoToast() {
    if (this._undoToastTimer) {
      clearTimeout(this._undoToastTimer);
      this._undoToastTimer = null;
    }
    this._undoToast?.remove();
    this._undoToast = null;
  }

  _showUndoToast(message) {
    this._dismissUndoToast();
    const toast = el('div', 'ft-undo-toast');
    toast.setAttribute('role', 'status');
    const text = el('span', 'ft-undo-toast-text', message);
    const undoBtn = el('button', 'ft-undo-toast-btn', this._t('flowTree.canvas.undoAction'));
    undoBtn.type = 'button';
    undoBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this._dismissUndoToast();
      this.controller.commands.undo();
    });
    const closeBtn = el('button', 'ft-undo-toast-close');
    closeBtn.type = 'button';
    closeBtn.appendChild(icon('ui.close', 'nova-icon nova-icon-xs'));
    closeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this._dismissUndoToast();
    });
    toast.append(text, undoBtn, closeBtn);
    this.overlayHost.appendChild(toast);
    hydrateIcons(toast, this.iconRegistry);
    this._undoToast = toast;
    this._undoToastTimer = setTimeout(() => this._dismissUndoToast(), 5000);
  }

  _startInlineRename(titleEl, node) {
    if (this.mode !== 'design' || this._renamingNodeId) return;
    const parent = titleEl.parentElement;
    if (!parent) return;
    const fallbackLabel = resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry });
    const original = node.name || fallbackLabel;
    this._renamingNodeId = node.id;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ft-card-title-input';
    input.value = original;
    input.maxLength = 60;
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('dblclick', (e) => e.stopPropagation());

    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      this._renamingNodeId = null;
      const nextName = input.value.trim();
      if (commit && nextName && nextName !== node.name) {
        this.controller.commands.updateNode(node.id, { name: nextName });
      } else if (input.isConnected) {
        input.replaceWith(titleEl);
      }
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));

    titleEl.replaceWith(input);
    input.focus();
    input.select();
  }

  _buildNodeTags(node) {
    if (this.mode === 'instance') return [];
    const cfg = node.config || {};
    const tags = [];
    if (node.type === 'approver') {
      const mode = cfg.approvalMode || 'or';
      if (mode === 'and') tags.push(this._t('flowTree.summaries.approvalMode.and'));
      else if (mode === 'sequential') tags.push(this._t('flowTree.summaries.approvalMode.sequential'));
      else if (mode === 'percentage') tags.push(this._t('flowTree.summaries.approvalMode.percentage', { percent: cfg.passPercentage || 60 }));
      if (cfg.timeout?.enabled) tags.push(this._t('flowTree.canvas.tagTimeout'));
      if (cfg.sameAsInitiatorStrategy === 'autoPass') tags.push(this._t('flowTree.canvas.tagAutoPass'));
    } else if (node.type === 'handler') {
      if (cfg.completionMode === 'and') tags.push(this._t('flowTree.summaries.approvalMode.and'));
    } else if (node.type === 'cc') {
      if (cfg.allowStarterSelfSelect) tags.push(this._t('flowTree.canvas.tagSelfSelect'));
    }
    return tags.slice(0, 2);
  }

  _resolveBranchRuntimeStatus(branch) {
    if (this.mode !== 'instance' || !this._runtimePresentation) return 'idle';
    const direct = this._runtimePresentation.getNode?.(branch.id)?.status;
    if (direct && direct !== 'idle') return direct;
    const statuses = (branch.steps || []).map((step) => this._resolveStepRuntimeStatus(step));
    if (!statuses.length) return 'idle';
    if (statuses.some((s) => s === 'failed' || s === 'rejected')) return 'failed';
    if (statuses.some((s) => s === 'active')) return 'active';
    if (statuses.every((s) => s === 'completed')) return 'completed';
    if (statuses.some((s) => s === 'completed')) return 'active';
    if (statuses.every((s) => s === 'skipped' || s === 'cancelled')) return 'skipped';
    return 'idle';
  }

  _resolveRouteRuntimeSummary(route) {
    const branches = route.branches || [];
    if (this.mode !== 'instance' || !this._runtimePresentation) {
      return { status: 'idle', done: 0, total: branches.length, hasMatched: false };
    }
    const branchStatuses = branches.map((b) => this._resolveBranchRuntimeStatus(b));
    if (route.type === 'parallelRoute') {
      const done = branchStatuses.filter((s) => s === 'completed').length;
      const total = branches.length;
      let status = 'idle';
      if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
      else if (total > 0 && done === total) status = 'completed';
      else if (done > 0 || branchStatuses.some((s) => s === 'active')) status = 'active';
      else if (total > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
      return { status, done, total, hasMatched: done > 0 || status === 'active' };
    }
    if (route.type === 'inclusiveRoute') {
      const matched = branchStatuses.filter((s) => ['completed', 'active', 'failed'].includes(s));
      const done = branchStatuses.filter((s) => s === 'completed').length;
      const total = matched.length || branches.length;
      let status = 'idle';
      if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
      else if (matched.length > 0 && done === matched.length) status = 'completed';
      else if (matched.length > 0) status = 'active';
      else if (branchStatuses.length > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
      return { status, done, total, hasMatched: matched.length > 0 };
    }
    let status = 'idle';
    if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
    else if (branchStatuses.some((s) => s === 'active')) status = 'active';
    else if (branchStatuses.some((s) => s === 'completed')) status = 'completed';
    else if (branchStatuses.length > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
    return { status, done: status === 'completed' ? 1 : 0, total: 1, hasMatched: status !== 'idle' };
  }

  _resolveStepRuntimeStatus(step) {
    if (this.mode !== 'instance' || !this._runtimePresentation || !step) return 'idle';
    if (isRouteNode(step)) return this._resolveRouteRuntimeSummary(step).status;
    return this._runtimePresentation.getNode?.(step.id)?.status || 'idle';
  }

  _runtimeLineClass(status) {
    if (this.mode !== 'instance' || !status || status === 'idle') return '';
    if (status === 'rejected') return 'is-rt-failed';
    if (status === 'cancelled') return 'is-rt-skipped';
    return `is-rt-${status}`;
  }

  _buildAddSlot(containerRef, index, totalLength, runtimeStatus = 'idle') {
    const lineClass = this._runtimeLineClass(runtimeStatus);
    const slot = el('div', `ft-add-slot${lineClass ? ` ${lineClass}` : ''}`);
    slot.dataset.ftContainer = JSON.stringify(containerRef);
    slot.dataset.ftIndex = String(index);

    const lineTop = el('span', 'ft-spine-line');
    const lineBottom = el('span', 'ft-spine-line');

    if (this.mode === 'design') {
      const btn = el('button', 'ft-add-btn');
      btn.type = 'button';
      btn.title = this._t('flowTree.canvas.addNodeAria');
      btn.setAttribute('aria-label', this._t('flowTree.canvas.addNodeAria'));
      btn.appendChild(icon('ui.add', 'nova-icon nova-icon-xs'));
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        this._openAddMenu(btn, containerRef, index, index < totalLength);
      });

      // Drag-and-drop dropzone
      slot.addEventListener('dragover', (event) => {
        if (!this._draggingNodeId) return;
        if (!this.controller.commands.canMoveNode(this._draggingNodeId, containerRef)) return;
        event.preventDefault();
        slot.classList.add('is-drop-active');
      });
      slot.addEventListener('dragleave', (event) => {
        if (!slot.contains(event.relatedTarget)) slot.classList.remove('is-drop-active');
      });
      slot.addEventListener('drop', (event) => {
        event.preventDefault();
        slot.classList.remove('is-drop-active');
        const dragId = this._draggingNodeId || event.dataTransfer?.getData('text/plain');
        this._endDragVisuals();
        if (dragId) this.controller.commands.moveNode(dragId, containerRef, index);
      });

      const dropHint = el('span', 'ft-drop-hint', this._t('flowTree.canvas.dropHere'));
      slot.append(lineTop, btn, dropHint, lineBottom);
    } else {
      slot.classList.add('is-readonly');
      slot.append(lineTop);
    }
    return slot;
  }

  _endDragVisuals() {
    this._draggingNodeId = null;
    this.container.classList.remove('is-dragging-node');
    this.treeHost.querySelectorAll('.is-drop-eligible, .is-drop-active, .is-dragging').forEach((node) => {
      node.classList.remove('is-drop-eligible', 'is-drop-active', 'is-dragging');
    });
  }

  _buildNodeCard(node, { doc, selection, issuesByNode, routeContext = null, renderedNodeIds = null }) {
    const def = this.controller.nodeRegistry.resolve(node.type) || FLOW_TREE_NODE_DEFINITIONS[node.type] || { tone: 'primary', iconId: 'flowTree.trigger', deletable: true, draggable: true };
    const isSelected = selection?.kind === 'node' && selection.id === node.id;
    const nodeIssues = issuesByNode.get(node.id) || [];
    const hasError = nodeIssues.some((item) => item.level === 'error');
    const hasWarning = !hasError && nodeIssues.some((item) => item.level === 'warning');
    const runtimeState = this.mode === 'instance' ? this._runtimePresentation?.getNode?.(node.id) : null;

    const isBranch = Boolean(routeContext);
    const isEntering = this._hasRenderedOnce && !this._knownNodeIds.has(node.id);
    renderedNodeIds?.add(node.id);
    const card = el('article', [
      'ft-card',
      isBranch ? 'is-branch-card' : 'is-action-card',
      `type-${node.type}`,
      `tone-${def.tone || 'primary'}`,
      isSelected ? 'is-selected' : '',
      isEntering ? 'is-entering' : '',
      hasError ? 'has-error' : hasWarning ? 'has-warning' : '',
      runtimeState ? `runtime-${runtimeState.status}` : '',
      node.isDefault ? 'is-default-branch' : '',
    ].filter(Boolean).join(' '));
    card.dataset.ftNodeId = node.id;
    card.dataset.ftNodeType = node.type;

    if (runtimeState && runtimeState.status !== 'idle') {
      applyRuntimeTone(card, this.runtimeAppearance.resolveStatus(runtimeState.status));
    }

    if (this.mode === 'design' && def.draggable && !routeContext) {
      card.draggable = true;
      card.addEventListener('dragstart', (event) => {
        if (this._renamingNodeId === node.id || event.target?.closest?.('.ft-card-title-input')) {
          event.preventDefault();
          return;
        }
        this._draggingNodeId = node.id;
        card.classList.add('is-dragging');
        this.container.classList.add('is-dragging-node');
        event.dataTransfer?.setData('text/plain', node.id);
        this.treeHost.querySelectorAll('.ft-add-slot').forEach((slotEl) => {
          try {
            const ref = JSON.parse(slotEl.dataset.ftContainer || '{}');
            if (this.controller.commands.canMoveNode(node.id, ref)) slotEl.classList.add('is-drop-eligible');
          } catch {
            // ignore
          }
        });
      });
      card.addEventListener('dragend', () => this._endDragVisuals());
    }

    card.addEventListener('click', (event) => {
      if (event.target?.closest?.('.ft-card-action, .ft-branch-shift')) return;
      event.stopPropagation();
      if (this._pendingCardDown && this._pendingCardDown.nodeId === node.id) {
        this._pendingCardDown.handled = true;
      }
      this._activateNodeById(node.id);
    });

    // Custom card renderer hook
    if (typeof this.nodeCardRenderer === 'function') {
      const cleanup = this.nodeCardRenderer({
        container: card,
        node,
        document: doc,
        mode: this.mode,
        selected: isSelected,
        issues: nodeIssues,
        runtimeState,
        controller: this.controller,
        i18n: this.i18n,
      });
      if (typeof cleanup === 'function') this._cardCleanups.push(cleanup);
      return card;
    }

    // Classic DingTalk/Feishu left/right edge priority handles on condition/inclusive branches
    if (this.mode === 'design' && routeContext && !node.isDefault && routeContext.route.type !== 'parallelRoute') {
      const movableMax = routeContext.route.branches.filter((b) => !b.isDefault).length - 1;
      if (routeContext.branchIndex > 0) {
        const leftShift = el('button', 'ft-branch-shift is-left');
        leftShift.type = 'button';
        leftShift.title = this._t('flowTree.canvas.moveLeft');
        leftShift.setAttribute('aria-label', this._t('flowTree.canvas.moveLeft'));
        leftShift.appendChild(icon('flowTree.moveLeft', 'nova-icon nova-icon-xs'));
        leftShift.addEventListener('click', (e) => {
          e.stopPropagation();
          this.controller.commands.reorderBranch(routeContext.route.id, routeContext.branchIndex, routeContext.branchIndex - 1);
        });
        card.appendChild(leftShift);
      }
      if (routeContext.branchIndex < movableMax) {
        const rightShift = el('button', 'ft-branch-shift is-right');
        rightShift.type = 'button';
        rightShift.title = this._t('flowTree.canvas.moveRight');
        rightShift.setAttribute('aria-label', this._t('flowTree.canvas.moveRight'));
        rightShift.appendChild(icon('flowTree.moveRight', 'nova-icon nova-icon-xs'));
        rightShift.addEventListener('click', (e) => {
          e.stopPropagation();
          this.controller.commands.reorderBranch(routeContext.route.id, routeContext.branchIndex, routeContext.branchIndex + 1);
        });
        card.appendChild(rightShift);
      }
    }

    // Standard DingTalk / Feishu style FlowTree card
    const header = el('header', 'ft-card-head');
    const titleGroup = el('div', 'ft-card-title-group');
    const iconBadge = el('span', 'ft-card-icon');
    iconBadge.appendChild(icon(def.iconId || 'flowTree.trigger', 'nova-icon nova-icon-xs'));
    const title = el('strong', 'ft-card-title', node.name || resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry }));
    if (this.mode === 'design') {
      title.title = this._t('flowTree.canvas.renameTitleHint');
      title.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this._startInlineRename(title, node);
      });
    }
    titleGroup.append(iconBadge, title);
    header.appendChild(titleGroup);

    // Branch priority label or runtime status pill
    const badges = el('div', 'ft-card-head-right');
    if (routeContext) {
      if (node.isDefault) {
        badges.appendChild(el('span', 'ft-card-priority is-muted', this._t('flowTree.canvas.defaultBranchBadge')));
      } else if (routeContext.route.type !== 'parallelRoute') {
        badges.appendChild(el('span', 'ft-card-priority', this._t('flowTree.canvas.priorityBadge', { priority: node.priority })));
      }
    } else if (runtimeState && runtimeState.status !== 'idle') {
      badges.appendChild(el('span', 'ft-card-pill is-runtime', runtimeState.statusLabel));
    }

    if (this.mode === 'design') {
      const actions = el('div', 'ft-card-actions');
      if (routeContext) {
        const collapsed = this.controller.isBranchCollapsed(node.id);
        const collapseBtn = el('button', 'ft-card-action');
        collapseBtn.type = 'button';
        collapseBtn.title = this._t(collapsed ? 'flowTree.canvas.expandBranch' : 'flowTree.canvas.collapseBranch');
        collapseBtn.appendChild(icon(collapsed ? 'flowTree.expand' : 'flowTree.collapse', 'nova-icon nova-icon-xs'));
        collapseBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.controller.commands.toggleBranchCollapse(node.id);
        });
        actions.appendChild(collapseBtn);
      }

      if (def.deletable && !node.isDefault) {
        const dupBtn = el('button', 'ft-card-action');
        dupBtn.type = 'button';
        dupBtn.title = this._t('flowTree.canvas.duplicateNode');
        dupBtn.appendChild(icon('flowTree.copy', 'nova-icon nova-icon-xs'));
        dupBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.controller.commands.duplicateNode(node.id);
        });
        actions.appendChild(dupBtn);
      }

      const canDeleteBranch = !routeContext || !node.isDefault || routeContext.route.branches.length <= 2;
      if (def.deletable && canDeleteBranch) {
        const delBtn = el('button', 'ft-card-action is-danger');
        delBtn.type = 'button';
        delBtn.title = this._t('flowTree.canvas.deleteNode');
        delBtn.appendChild(icon('ui.close', 'nova-icon nova-icon-xs'));
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const nodeLabel = node.name || resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry });
          const nestedCount = routeContext ? countBranchSteps(node) : 0;
          if (this.controller.commands.removeNode(node.id)) {
            const msg = routeContext && nestedCount > 0
              ? this._t('flowTree.canvas.deletedBranchToast', { name: nodeLabel, count: nestedCount })
              : this._t('flowTree.canvas.deletedToast', { name: nodeLabel });
            this._showUndoToast(msg);
          }
        });
        actions.appendChild(delBtn);
      }

      if (actions.childNodes.length) badges.appendChild(actions);
    }

    header.appendChild(badges);
    card.appendChild(header);

    // Body summary
    const body = el('div', 'ft-card-body');
    const isRuntimeInstance = this.mode === 'instance' && Boolean(runtimeState);
    const summaryText = isRuntimeInstance && (runtimeState.summary || runtimeState.latestAction?.plainText || runtimeState.actionSummary)
      ? (runtimeState.summary || runtimeState.latestAction?.plainText || runtimeState.actionSummary)
      : formatFlowTreeNodeSummary(node, {
        i18n: this.i18n,
        nodeRegistry: this.controller.nodeRegistry,
        nodeSummaryResolver: this.nodeSummaryResolver,
        document: doc,
      });

    const runtimeNoteText = isRuntimeInstance
      ? (runtimeState.latestAction?.plainText || runtimeState.actionSummary || '')
      : '';
    const showRuntimeNote = Boolean(runtimeNoteText && runtimeNoteText !== summaryText);

    const isPlaceholder = !runtimeState && (
      summaryText === this._t('flowTree.canvas.unconfigured')
      || summaryText === this._t('flowTree.summaries.conditionUnconfigured')
      || summaryText === this._t('flowTree.summaries.ccUnconfigured')
      || summaryText === this._t('flowTree.summaries.delayUnconfigured')
      || summaryText === this._t('flowTree.summaries.triggerUnconfigured')
      || summaryText === this._t('flowTree.summaries.subFlowUnconfigured')
    );

    const copy = el('div', 'ft-card-copy');
    const summaryEl = el('div', `ft-card-summary${isPlaceholder ? ' is-placeholder' : ''}`, summaryText);
    copy.appendChild(summaryEl);
    if (showRuntimeNote) {
      const noteEl = el('div', 'ft-card-runtime-note', runtimeNoteText);
      noteEl.title = runtimeNoteText;
      copy.appendChild(noteEl);
    }
    const tags = this._buildNodeTags(node);
    if (tags.length) {
      const tagRow = el('div', 'ft-card-tags');
      tags.forEach((tagText) => tagRow.appendChild(el('span', 'ft-card-tag', tagText)));
      copy.appendChild(tagRow);
    }
    body.appendChild(copy);
    if (this.mode === 'design' || (isRuntimeInstance && runtimeState.hasDetails)) {
      body.appendChild(icon('flowTree.chevronRight', 'nova-icon nova-icon-xs ft-card-chevron'));
    }
    card.appendChild(body);

    // Issue micro-bar
    if (nodeIssues.length && this.mode === 'design') {
      const foot = el('div', `ft-card-issue is-${hasError ? 'error' : 'warning'}`);
      foot.append(icon('flowTree.warning', 'nova-icon nova-icon-xs'), el('span', '', nodeIssues[0].message));
      card.appendChild(foot);
    }

    return card;
  }

  _buildRouteBlock(route, ctx, depth = 0) {
    const isParallelLike = route.type === 'parallelRoute' || route.type === 'inclusiveRoute';
    const routeSummary = this._resolveRouteRuntimeSummary(route);
    const routeLineClass = this._runtimeLineClass(routeSummary.status);
    const block = el('div', [
      'ft-route-block',
      `type-${route.type}`,
      isParallelLike ? 'is-grouped' : '',
      depth > 0 ? 'is-nested' : '',
      routeLineClass,
    ].filter(Boolean).join(' '));
    block.dataset.ftRouteId = route.id;

    if (this.mode === 'design' || isParallelLike) {
      const topControls = el('div', 'ft-route-top-controls');
      if (isParallelLike) {
        const badgeText = this._t(route.type === 'parallelRoute' ? 'flowTree.canvas.routeTypeParallel' : 'flowTree.canvas.routeTypeInclusive');
        const kindPill = el('span', 'ft-route-kind-pill');
        kindPill.append(icon(route.type === 'parallelRoute' ? 'ui.parallelDiverging' : 'flowTree.inclusiveRoute', 'nova-icon nova-icon-xs'), el('span', '', badgeText));
        topControls.appendChild(kindPill);
      }
      if (this.mode === 'design') {
        const addLabelKey = route.type === 'parallelRoute'
          ? 'flowTree.canvas.addParallelBranch'
          : route.type === 'inclusiveRoute'
            ? 'flowTree.canvas.addInclusiveBranch'
            : 'flowTree.canvas.addConditionBranch';
        const addBranchBtn = el('button', 'ft-add-branch-btn');
        addBranchBtn.type = 'button';
        addBranchBtn.append(icon('ui.add', 'nova-icon nova-icon-xs'), el('span', '', this._t(addLabelKey)));
        addBranchBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.controller.commands.addBranch(route.id);
        });
        topControls.appendChild(addBranchBtn);
      }
      block.appendChild(topControls);
    }

    const row = el('div', 'ft-branch-row');
    (route.branches || []).forEach((branch, branchIndex) => {
      const branchStatus = this._resolveBranchRuntimeStatus(branch);
      const branchLineClass = this._runtimeLineClass(branchStatus);
      const col = el('div', `ft-branch-col${branchLineClass ? ` ${branchLineClass}` : ''}`);
      if (branchIndex === 0) col.classList.add('is-first');
      if (branchIndex === route.branches.length - 1) col.classList.add('is-last');

      const topStem = el('span', 'ft-branch-top-stem');
      const cardWrap = el('div', `ft-card-wrap${branchLineClass ? ` ${branchLineClass}` : ''}`);
      cardWrap.append(
        el('span', 'ft-entry-arrow'),
        this._buildNodeCard(branch, {
          ...ctx,
          routeContext: { route, branchIndex },
        }),
      );

      const collapsed = this.controller.isBranchCollapsed(branch.id);
      const inner = el('div', 'ft-branch-body');
      let tailStatus = branchStatus === 'completed' || branchStatus === 'active' || branchStatus === 'failed'
        ? branchStatus
        : 'idle';
      if (collapsed) {
        const count = countBranchSteps(branch);
        const pill = el('button', 'ft-branch-collapsed-pill', this._t('flowTree.canvas.collapsedCount', { count }));
        pill.type = 'button';
        pill.addEventListener('click', (event) => {
          event.stopPropagation();
          this.controller.commands.toggleBranchCollapse(branch.id);
        });
        inner.append(el('span', 'ft-spine-line'), pill, el('span', 'ft-spine-line'));
      } else {
        const branchRef = { kind: 'branch', branchId: branch.id, routeId: route.id };
        const entryLineStatus = branchStatus === 'completed' || branchStatus === 'active' || branchStatus === 'failed'
          ? (branchStatus === 'completed' ? 'completed' : branchStatus)
          : (branchStatus === 'skipped' ? 'skipped' : 'idle');
        inner.appendChild(this._buildAddSlot(branchRef, 0, branch.steps.length, entryLineStatus));
        branch.steps.forEach((childStep, childIndex) => {
          const stepStatus = this._resolveStepRuntimeStatus(childStep);
          const prevStatus = childIndex === 0 ? entryLineStatus : this._resolveStepRuntimeStatus(branch.steps[childIndex - 1]);
          const intoStepStatus = prevStatus === 'completed' ? 'completed' : (stepStatus === 'active' ? 'active' : stepStatus === 'failed' ? 'failed' : stepStatus === 'skipped' ? 'skipped' : 'idle');
          const afterStepStatus = stepStatus === 'completed' ? 'completed' : (stepStatus === 'skipped' ? 'skipped' : 'idle');
          inner.appendChild(this._buildStepElement(childStep, ctx, depth + 1, intoStepStatus));
          inner.appendChild(this._buildAddSlot(branchRef, childIndex + 1, branch.steps.length, afterStepStatus));
          tailStatus = afterStepStatus;
        });
        if (!branch.steps.length) tailStatus = entryLineStatus;
      }

      const fillerClass = this._runtimeLineClass(tailStatus);
      const bottomFiller = el('span', `ft-branch-bottom-filler${fillerClass ? ` ${fillerClass}` : ''}`);
      col.append(topStem, cardWrap, inner, bottomFiller);
      row.appendChild(col);
    });

    block.appendChild(row);

    if (isParallelLike) {
      let joinLabel = this._t(route.type === 'parallelRoute' ? 'flowTree.canvas.parallelJoinLabel' : 'flowTree.canvas.inclusiveJoinLabel');
      if (this.mode === 'instance' && this._runtimePresentation && routeSummary.status !== 'idle') {
        if (route.type === 'parallelRoute') {
          joinLabel = this._t(
            routeSummary.status === 'completed' ? 'flowTree.canvas.joinProgressDone' : 'flowTree.canvas.joinProgressWaiting',
            { done: routeSummary.done, total: routeSummary.total },
          );
        } else if (routeSummary.hasMatched) {
          joinLabel = this._t(
            routeSummary.status === 'completed' ? 'flowTree.canvas.inclusiveJoinProgressDone' : 'flowTree.canvas.inclusiveJoinProgressWaiting',
            { done: routeSummary.done, total: routeSummary.total },
          );
        }
      }
      const joinBadge = el('div', `ft-route-join-badge${routeLineClass ? ` ${routeLineClass}` : ''}`);
      joinBadge.append(icon('ui.parallelConverging', 'nova-icon nova-icon-xs'), el('span', '', joinLabel));
      block.appendChild(joinBadge);
    }

    return block;
  }

  _buildStepElement(step, ctx, depth = 0, entryRuntimeStatus = 'idle') {
    if (isRouteNode(step)) {
      return this._buildRouteBlock(step, ctx, depth);
    }
    const lineClass = this._runtimeLineClass(entryRuntimeStatus);
    const wrap = el('div', `ft-step-wrap${lineClass ? ` ${lineClass}` : ''}`);
    wrap.append(el('span', 'ft-entry-arrow'), this._buildNodeCard(step, ctx));
    return wrap;
  }

  render() {
    this._cardCleanups.splice(0).forEach((fn) => fn?.());
    const state = this.controller.getState();
    const doc = state.document;

    if (this.mode === 'instance' && this.runtime) {
      const compiledModel = compileFlowTreeToBpmn(doc, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry });
      this._runtimePresentation = createRuntimePresentation({
        model: compiledModel,
        runtime: this.runtime,
        appearance: this.runtimeAppearance,
        i18n: this.i18n,
      });
    } else {
      this._runtimePresentation = null;
    }

    const issuesByNode = new Map();
    for (const issue of state.validationIssues || []) {
      if (!issue.nodeId) continue;
      if (!issuesByNode.has(issue.nodeId)) issuesByNode.set(issue.nodeId, []);
      issuesByNode.get(issue.nodeId).push(issue);
    }

    const renderedNodeIds = new Set();
    const ctx = { doc, selection: state.selection, issuesByNode, renderedNodeIds };
    const tree = el('div', 'ft-tree');

    // Starter
    tree.appendChild(this._buildNodeCard(doc.starter, ctx));
    const starterStatus = this._resolveStepRuntimeStatus(doc.starter);
    const rootRef = { kind: 'root' };
    tree.appendChild(this._buildAddSlot(rootRef, 0, doc.steps.length, starterStatus === 'completed' ? 'completed' : 'idle'));

    // Main steps
    doc.steps.forEach((step, index) => {
      const prevStatus = index === 0 ? starterStatus : this._resolveStepRuntimeStatus(doc.steps[index - 1]);
      const stepStatus = this._resolveStepRuntimeStatus(step);
      const intoStepStatus = prevStatus === 'completed'
        ? 'completed'
        : (stepStatus === 'active' ? 'active' : stepStatus === 'failed' ? 'failed' : stepStatus === 'skipped' ? 'skipped' : 'idle');
      const afterStepStatus = stepStatus === 'completed' ? 'completed' : (stepStatus === 'skipped' ? 'skipped' : 'idle');
      tree.appendChild(this._buildStepElement(step, ctx, 0, intoStepStatus));
      tree.appendChild(this._buildAddSlot(rootRef, index + 1, doc.steps.length, afterStepStatus));
    });

    // End node (DingTalk / Feishu style end dot + caption)
    const endRuntime = this.mode === 'instance' ? this._runtimePresentation?.getNode?.(doc.end.id) : null;
    const endEntryClass = this._runtimeLineClass(endRuntime?.status || 'idle');
    const endWrap = el('div', [
      'ft-end-node',
      endEntryClass,
      state.selection?.kind === 'node' && state.selection.id === doc.end.id ? 'is-selected' : '',
      endRuntime && endRuntime.status !== 'idle' ? `runtime-${endRuntime.status}` : '',
    ].filter(Boolean).join(' '));
    endWrap.dataset.ftNodeId = doc.end.id;
    endWrap.append(
      el('span', 'ft-entry-arrow'),
      el('span', 'ft-end-dot'),
      el('span', 'ft-end-label', doc.end.name || this._t('flowTree.defaultEndName')),
    );
    endWrap.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this._pendingCardDown && this._pendingCardDown.nodeId === doc.end.id) {
        this._pendingCardDown.handled = true;
      }
      this._activateNodeById(doc.end.id);
    });
    tree.appendChild(endWrap);

    this.treeHost.replaceChildren(tree);
    this._knownNodeIds = renderedNodeIds;
    this._hasRenderedOnce = true;
    this.container.dataset.mode = this.mode;
    hydrateIcons(this.treeHost, this.iconRegistry);
    this._applyTransform({ animate: false });
  }

  destroy() {
    this._stopTransformAnimation();
    this._dismissUndoToast();
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._closeAddMenu();
    this.closeRuntimeDetails();
    this._svgExportPreview?.close?.({ immediate: true });
    this._cardCleanups.splice(0).forEach((fn) => fn?.());
    this._offController?.();
    this._offI18n?.();
    this.viewport?.removeEventListener('wheel', this._onWheel);
    this.viewport?.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    document.removeEventListener('pointerdown', this._onOutsidePointerDown, true);
    this.container.removeEventListener('keydown', this._onKeyDown);
    this.container.innerHTML = '';
    this.container.classList.remove('nova-ft-canvas', 'is-dragging-node');
    if (this._ownsThemeController) this.themeController.destroy();
  }
}
