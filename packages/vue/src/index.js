import { Fragment, Teleport, createApp, defineComponent, getCurrentInstance, h, onBeforeUnmount, onMounted, onUpdated, reactive, readonly, ref, shallowRef, watch } from 'vue';
import { BpmnDesigner as CoreDesigner } from '../../designer/src/index.js';
import { BpmnViewer as CoreViewer } from '../../viewer/src/index.js';
import { importBpmn, exportBpmn } from '../../bpmn-model/src/index.js';
import { cloneModel, createEmptyProcess } from '../../core/src/index.js';
import { BpmnCanvas as CoreCanvas, BpmnStudioShell as CoreStudioShell, createInteractionController, createStudioController, createTemplateRegistry } from '../../studio/src/index.js';
import { PalettePanel as CorePalettePanel, createDefaultPaletteRegistry as createCoreDefaultPaletteRegistry } from '../../palette/src/index.js';

export {
  activityState,
  createRuntimePresentation,
  formatRuntimeInstant,
  inspectRuntime,
  normalizeRuntime,
  parseRuntimeInstant,
} from '../../runtime/src/index.js';

export {
  DEFAULT_LOCALE,
  STARTER_START_TEMPLATE_ID,
  STARTER_TASK_PRESET,
  createApprovalStarterProcess,
  createContextMenuRegistry,
  createDefaultContextMenuRegistry,
  createDefaultIconRegistry,
  createDefaultPaletteRegistry,
  createDefaultPropertiesRegistry,
  createDefaultTemplateRegistry,
  createEmptyProcess,
  createI18n,
  createPaletteRegistry,
  createPropertiesRegistry,
  createStarterStartTemplate,
  createStarterTaskPreset,
  createStudioController,
  createTemplateRegistry,
  enUS,
  exportBpmn,
  findStarterTask,
  importBpmn,
  isStarterTask,
  propertyEntry,
  propertyGroup,
  registerActivitiProperties,
  registerBpmnProperties,
  registerFlowableProperties,
  resolveI18n,
  zhCN,
} from '../../studio/src/index.js';

export function createVueRuntimeDetailsComponent(Component) {
  return ({ container, ...context }) => {
    const app = createApp(Component, context);
    app.mount(container);
    return () => app.unmount();
  };
}

export function createVueRuntimeTransitionDetailsComponent(Component) {
  return createVueRuntimeDetailsComponent(Component);
}

export function createVueRuntimeTimelineComponent(Component) {
  return createVueRuntimeDetailsComponent(Component);
}

// XML import failures must not unmount the host tree. resolveModel therefore
// reports the failure instead of throwing, and every import site routes the
// error through the import-error event (or one console.error when unhandled).
function resolveModel(props) {
  const i18nOptions = props.locale !== undefined || props.messages !== undefined
    ? { locale: props.locale, messages: props.messages }
    : undefined;
  if (props.model) return { model: props.model, error: null };
  if (props.xml) {
    try {
      return { model: importBpmn(props.xml, props.engine, i18nOptions), error: null };
    } catch (error) {
      return { model: createEmptyProcess(props.engine || 'flowable', i18nOptions), error };
    }
  }
  return { model: createEmptyProcess(props.engine || 'flowable', i18nOptions), error: null };
}

function reportImportError(callback, error, xml) {
  if (typeof callback === 'function') callback(error, xml ?? '');
  else console.error('BPMN Nova XML import failed.', error);
}

// Creating the controller can also reject the parsed model, for example when
// config.modeling.allowedNodeTypes or nodeLimits excludes something the XML
// contains. That must not tear down the host tree either, so the failure is
// reported and an empty process is mounted instead.
function createInitialController(options) {
  const controllerOptions = {
    config: options.config,
    propertiesProfile: options.propertiesProfile,
    allowedNodeTypes: options.allowedNodeTypes,
    allowedEdgeTypes: options.allowedEdgeTypes,
    readOnly: options.readOnly,
    onDuplicateElements: options.onDuplicateElements,
    locale: options.locale,
    messages: options.messages,
  };
  const resolved = resolveModel(options);
  try {
    return { studio: createStudioController({ model: resolved.model, ...controllerOptions }), error: resolved.error };
  } catch (error) {
    const i18nOptions = options.locale !== undefined || options.messages !== undefined
      ? { locale: options.locale, messages: options.messages }
      : undefined;
    const fallback = createEmptyProcess(options.engine || 'flowable', i18nOptions);
    return { studio: createStudioController({ model: fallback, ...controllerOptions }), error: resolved.error || error };
  }
}

// Host events must never receive live internal objects. The studio bridge
// reuses the snapshot already cloned by controller events; the designer bridge
// clones at the boundary because the core designer has no state snapshot.
function snapshotValue(value) {
  return value == null ? value : cloneModel(value);
}

export function useBpmnStudio(options = {}) {
  const created = options.studio ? null : createInitialController(options);
  const studio = options.studio || created.studio;
  const state = reactive(studio.getState());
  const off = studio.subscribe((event) => Object.assign(state, event.state));
  onBeforeUnmount(() => { off(); if (!options.studio) studio.destroy(); });
  // Report initial import failures after mount so host callbacks never run
  // during setup.
  if (created?.error) {
    const failure = created.error;
    onMounted(() => reportImportError(options.onImportError, failure, options.xml));
  }
  return { studio, state, commands: studio.commands };
}

export const BpmnCanvas = defineComponent({
  name: 'BpmnNovaCanvas',
  props: {
    studio: { type: Object, required: true },
    interactions: Object,
    templates: Object,
    iconRegistry: Object,
    paletteRegistry: Object,
    quickMenuProvider: Function,
    readOnly: { type: Boolean, default: undefined },
    onDuplicateElements: Function,
    nodeRenderers: Object,
    nodeRenderer: Function,
    nodeSubtitleResolver: Function,
    edgeLabelResolver: Function,
    nodeDecorationResolver: Function,
    elementBadges: [Object, Map],
    svgExport: Object,
    theme: [Object, String],
    onThemeChange: Function,
    locale: String,
    messages: Object,
  },
  setup(props, { expose, attrs }) {
    const host = ref(null);
    let canvas = null;
    const nodeSubtitleResolver = (context) => props.nodeSubtitleResolver?.(context);
    const edgeLabelResolver = (edge, context) => props.edgeLabelResolver?.(edge, context);
    const nodeDecorationResolver = (context) => props.nodeDecorationResolver?.(context);
    const quickMenuProvider = (context) => props.quickMenuProvider?.(context);
    onMounted(() => {
      const interactions = props.interactions || createInteractionController({ studio: props.studio, templates: props.templates || createTemplateRegistry() });
      canvas = new CoreCanvas({
        container: host.value,
        studio: props.studio,
        interactions,
        paletteRegistry: props.paletteRegistry,
        quickMenuProvider: props.quickMenuProvider ? quickMenuProvider : null,
        readOnly: props.readOnly,
        onDuplicateElements: (idMap, detail) => props.onDuplicateElements?.(idMap, detail),
        theme: props.theme,
        onThemeChange: props.onThemeChange,
        locale: props.locale,
        messages: props.messages,
        nodeSubtitleResolver,
        edgeLabelResolver,
        nodeDecorationResolver,
        elementBadges: props.elementBadges,
        rendererOptions: { iconRegistry: props.iconRegistry, nodeRenderers: props.nodeRenderers, nodeRenderer: props.nodeRenderer, svgExport: props.svgExport },
      });
      requestAnimationFrame(() => canvas.fitView());
    });
    onBeforeUnmount(() => canvas?.destroy());
    watch(() => props.theme, (value) => { if (value !== undefined) canvas?.setTheme(value); });
    watch(() => props.paletteRegistry, (value) => { if (value !== undefined) canvas?.setPaletteRegistry(value); });
    watch(() => props.readOnly, (value) => { if (value !== undefined) canvas?.setReadOnly(Boolean(value)); });
    watch(() => props.quickMenuProvider, (value) => {
      if (canvas?.renderer) canvas.renderer.options.quickMenuProvider = value ? quickMenuProvider : null;
    });
    watch(() => props.elementBadges, (value) => { if (value !== undefined) canvas?.setElementBadges(value); }, { deep: true });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { canvas?.setLocale(locale, messages); }, { deep: true });
    watch(() => [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver], () => canvas?.refreshPresentation());
    expose({
      getCanvas: () => canvas,
      fitView: () => canvas?.fitView(),
      revealElement: (id, options) => canvas?.revealElement(id, options) ?? false,
      setViewportState: (state) => canvas?.setViewportState(state) ?? false,
      refreshPresentation: () => canvas?.refreshPresentation(),
      setPaletteRegistry: (registry) => canvas?.setPaletteRegistry(registry),
      setReadOnly: (readOnly) => canvas?.setReadOnly(readOnly),
      setElementBadges: (badges) => canvas?.setElementBadges(badges),
      openInsertNodeOnEdge: (edgeId) => canvas?.openInsertNodeOnEdge(edgeId) ?? false,
      setTheme: (value) => canvas?.setTheme(value),
      setLocale: (locale, messages) => canvas?.setLocale(locale, messages),
      getLocale: () => canvas?.getLocale(),
      exportSvg: (options) => canvas?.exportSvg(options),
      openSvgExportPreview: (options) => canvas?.openSvgExportPreview(options),
    });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '320px', ...(attrs.style || {}) } });
  },
});

export const BpmnPalettePanel = defineComponent({
  name: 'BpmnNovaPalettePanel',
  props: {
    studio: { type: Object, required: true },
    interactions: Object,
    templates: Object,
    registry: Object,
    providers: Array,
    canvas: Object,
    iconRegistry: Object,
    renderItem: Function,
    renderSection: Function,
    theme: [Object, String],
    onThemeChange: Function,
    locale: String,
    messages: Object,
  },
  setup(props, { expose, attrs }) {
    const host = ref(null);
    let panel = null;

    const mountPanel = () => {
      if (!host.value || !props.studio) return;
      panel?.destroy();
      const interactions = props.interactions || createInteractionController({ studio: props.studio, templates: props.templates || createTemplateRegistry() });
      const registry = props.registry || createCoreDefaultPaletteRegistry({ providers: props.providers || [] });
      panel = new CorePalettePanel({
        container: host.value,
        registry,
        studio: props.studio,
        interactions,
        canvas: props.canvas || null,
        iconRegistry: props.iconRegistry,
        renderItem: props.renderItem,
        renderSection: props.renderSection,
        theme: props.theme,
        onThemeChange: props.onThemeChange,
        locale: props.locale,
        messages: props.messages,
      });
    };

    onMounted(mountPanel);
    watch(() => [props.studio, props.registry, props.interactions, props.templates, props.canvas, props.providers, props.iconRegistry, props.renderItem, props.renderSection], mountPanel);
    watch(() => props.theme, (value) => { if (value !== undefined) panel?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { panel?.setLocale(locale, messages); }, { deep: true });
    onBeforeUnmount(() => panel?.destroy());
    expose({ getPanel: () => panel, render: () => panel?.render(), setTheme: (value) => panel?.setTheme(value), setLocale: (locale, messages) => panel?.setLocale(locale, messages), getLocale: () => panel?.getLocale() });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', overflow: 'auto', ...(attrs.style || {}) } });
  },
});

export const BpmnStudio = defineComponent({
  name: 'BpmnNovaStudio',
  props: {
    studio: Object, model: Object, xml: String, engine: { type: String, default: 'flowable' }, config: Object, propertiesProfile: String, allowedNodeTypes: Array, allowedEdgeTypes: Array,
    iconRegistry: Object, paletteRegistry: Object, propertiesRegistry: Object, templateRegistry: Object, contextMenuRegistry: Object,
    nodeRenderers: Object, nodeRenderer: Function, nodeSubtitleResolver: Function, edgeLabelResolver: Function, nodeDecorationResolver: Function, elementBadges: [Object, Map], quickMenuProvider: Function,
    readOnly: { type: Boolean, default: undefined }, onDuplicateElements: Function,
    slotsConfig: Object, layout: Function, regions: Object, leftWidth: Number, rightWidth: Number,
    runtime: Object, runtimePresenter: Function, runtimeTraceProjector: Function, runtimeAssetResolver: Function, runtimeTimelineRenderer: Function, onRuntimeTraceItemClick: Function, runtimeDetailsRenderer: Function, onRuntimeDetailsOpen: Function,
    runtimeTransitionDetailsRenderer: Function, onRuntimeTransitionDetailsOpen: Function,
    timeline: Object, runtimeDetails: Object, runtimeTraceOptions: Object, formatRuntimeTime: Function, runtimeTimeFormat: Object, onTraceClick: Function, onElementClick: Function,
    mode: String, allowedModes: Array, projection: String, responsive: { type: Boolean, default: undefined }, projectionOptions: Array,
    theme: [Object, String], locale: String, messages: Object, runtimeAppearance: Object, svgExport: Object, onThemeChange: Function,
  },
  emits: ['change', 'selection-change', 'scope-change', 'element-click', 'trace-click', 'update:mode', 'mode-change', 'validation', 'sidebar-change', 'import-error', 'duplicate-elements'],
  setup(props, { emit, expose, attrs, slots }) {
    const host = ref(null);
    const headerTarget = ref(null);
    const headerStartTarget = ref(null);
    const headerActionsTarget = ref(null);
    const rightTarget = shallowRef(null);
    const headerContext = ref(null);
    const headerStartContext = ref(null);
    const headerActionsContext = ref(null);
    const rightContext = shallowRef(null);
    const owned = !props.studio;
    const created = owned ? createInitialController(props) : null;
    const studio = props.studio || created.studio;
    const componentInstance = getCurrentInstance();
    const notifyImportError = (error, xml) => {
      if (componentInstance?.vnode.props?.onImportError) emit('import-error', error, xml ?? '');
      else console.error('BPMN Nova XML import failed.', error);
    };
    const state = reactive(studio.getState());
    const actualMode = ref(props.mode || props.allowedModes?.[0] || 'design');
    const actualUi = reactive({ controlSize: 'medium', controlHeight: '32px' });
    const readonlyUi = readonly(actualUi);
    const panelSelection = shallowRef(Object.freeze({ selection: studio.selection, selectedElement: studio.getSelectedElement(), trace: null }));
    const nodeSubtitleResolver = (context) => props.nodeSubtitleResolver?.(context);
    const edgeLabelResolver = (edge, context) => props.edgeLabelResolver?.(edge, context);
    const nodeDecorationResolver = (context) => props.nodeDecorationResolver?.(context);
    const quickMenuProvider = (context) => props.quickMenuProvider?.(context);
    let shell = null;
    let off = null;
    let offMode = null;
    let offValidation = null;
    let offSidebar = null;
    let offPanelSelection = null;
    let mountedRightSlot = null;

    const createTeleportSlot = (target, contextRef) => (context) => {
      target.value = context.container;
      contextRef.value = context;
      return () => {
        if (target.value === context.container) target.value = null;
        if (contextRef.value === context) contextRef.value = null;
      };
    };
    const nativeRightSlot = createTeleportSlot(rightTarget, rightContext);
    const resolveRightSlot = () => slots.right ? nativeRightSlot : props.slotsConfig?.right;

    onMounted(() => {
      if (created?.error) notifyImportError(created.error, props.xml);
      const shellSlots = { ...(props.slotsConfig || {}) };
      if (slots.header) shellSlots.header = createTeleportSlot(headerTarget, headerContext);
      else if (!shellSlots.header) {
        if (slots['header-start']) shellSlots.headerStart = createTeleportSlot(headerStartTarget, headerStartContext);
        if (slots['header-actions']) shellSlots.headerActions = createTeleportSlot(headerActionsTarget, headerActionsContext);
      }
      mountedRightSlot = resolveRightSlot();
      shellSlots.right = mountedRightSlot;
      shell = new CoreStudioShell({ container: host.value, studio, config: props.config, iconRegistry: props.iconRegistry, paletteRegistry: props.paletteRegistry, propertiesRegistry: props.propertiesRegistry, templateRegistry: props.templateRegistry, contextMenuRegistry: props.contextMenuRegistry, readOnly: props.readOnly, onDuplicateElements: (idMap, detail) => { props.onDuplicateElements?.(idMap, detail); emit('duplicate-elements', idMap, detail); }, rendererOptions: { nodeRenderers: props.nodeRenderers, nodeRenderer: props.nodeRenderer, nodeSubtitleResolver, edgeLabelResolver, nodeDecorationResolver, elementBadges: props.elementBadges, quickMenuProvider: props.quickMenuProvider ? quickMenuProvider : null, runtimePresenter: props.runtimePresenter, runtimeTraceProjector: props.runtimeTraceProjector, runtimeAssetResolver: props.runtimeAssetResolver, runtimeTraceOptions: props.runtimeTraceOptions, runtimeTimelineRenderer: props.runtimeTimelineRenderer, timeline: props.timeline, runtimeDetails: props.runtimeDetails, formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat, onRuntimeTraceItemClick: (payload) => props.onRuntimeTraceItemClick?.(payload), runtimeDetailsRenderer: props.runtimeDetailsRenderer, onRuntimeDetailsOpen: (payload) => props.onRuntimeDetailsOpen?.(payload), runtimeTransitionDetailsRenderer: props.runtimeTransitionDetailsRenderer, onRuntimeTransitionDetailsOpen: (payload) => props.onRuntimeTransitionDetailsOpen?.(payload), onElementClick: (payload) => emit('element-click', payload), onTraceClick: (payload) => emit('trace-click', payload) }, slots: shellSlots, layout: props.layout, regions: props.regions, runtime: props.runtime, mode: props.mode, allowedModes: props.allowedModes, projection: props.projection, responsive: props.responsive, projectionOptions: props.projectionOptions, leftWidth: props.leftWidth, rightWidth: props.rightWidth, timeline: props.timeline, runtimeDetails: props.runtimeDetails, runtimeTraceOptions: props.runtimeTraceOptions, formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat, locale: props.locale, messages: props.messages, theme: props.theme, runtimeAppearance: props.runtimeAppearance, svgExport: props.svgExport, onThemeChange: props.onThemeChange });
      actualMode.value = shell.getMode();
      Object.assign(actualUi, shell.ui);
      offMode = shell.subscribeMode((event) => {
        actualMode.value = event.mode;
        emit('update:mode', event.mode);
        emit('mode-change', event);
      });
      offValidation = shell.subscribeValidation((event) => emit('validation', event));
      panelSelection.value = shell.getPanelSelection();
      offPanelSelection = shell.subscribePanelSelection((value) => { panelSelection.value = value; });
      offSidebar = shell.subscribeSidebarChange((event) => emit('sidebar-change', event));
      off = studio.subscribe((event) => {
        Object.assign(state, event.state);
        // event.state is the controller's freshly cloned snapshot; emitting it
        // keeps internal objects private and gives host state a new reference
        // on every change.
        if (event.type === 'modelChanged') emit('change', event.state.model, event.reason, studio.exportXml());
        if (event.type === 'selectionChanged') emit('selection-change', event.state.selection, event.state.selectedElement);
        if (event.type === 'scopeChanged') emit('scope-change', event.activeScopeId, event.scopePath, event.state);
      });
    });
    // Vue slot membership is not reactive. Reconcile it after a parent update,
    // keeping the same Teleport mount for ordinary slot-content changes.
    onUpdated(() => {
      const nextSlot = resolveRightSlot();
      if (!shell || nextSlot === mountedRightSlot) return;
      shell._setRightSlot(nextSlot);
      mountedRightSlot = nextSlot;
    });
    watch(() => props.model, (value) => {
      if (!value || value === studio.model) return;
      try { studio.setModel(value); } catch (error) { notifyImportError(error, props.xml); }
    });
    watch(() => props.xml, (value) => {
      if (!value || value === studio.exportXml(props.engine)) return;
      try { studio.importXml(value, props.engine); } catch (error) { notifyImportError(error, value); }
    });
    watch(() => props.runtime, (value) => { if (value !== undefined) shell?.setRuntime(value); });
    watch(() => [props.allowedModes, props.mode], ([allowedModes, mode]) => {
      if (!shell) return;
      if (allowedModes !== undefined) shell.setAllowedModes(allowedModes);
      if (mode) shell.setMode(mode);
    }, { deep: true });
    watch(() => props.projection, (value) => { if (value) shell?.setProjection(value); });
    watch(() => props.config, (value) => {
      if (!shell) return;
      shell.setConfig(value);
      Object.assign(actualUi, shell.ui);
    }, { deep: true });
    watch(() => props.regions, (value) => { if (value !== undefined) shell?.setRegions(value); }, { deep: true });
    watch(() => props.theme, (value) => { if (value !== undefined) shell?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { shell?.setLocale(locale, messages); }, { deep: true });
    watch(() => props.runtimeAppearance, (value) => { if (value !== undefined) shell?.setRuntimeAppearance(value); });
    watch(() => props.paletteRegistry, (value) => { if (value !== undefined) shell?.setPaletteRegistry(value); });
    watch(() => props.readOnly, (value) => { if (value !== undefined) shell?.setReadOnly(Boolean(value)); });
    watch(() => props.quickMenuProvider, (value) => {
      if (!shell) return;
      const provider = value ? quickMenuProvider : null;
      shell.rendererOptions.quickMenuProvider = provider;
      if (shell.canvas?.renderer) shell.canvas.renderer.options.quickMenuProvider = provider;
    });
    watch(() => props.elementBadges, (value) => { if (value !== undefined) shell?.setElementBadges(value); }, { deep: true });
    watch(() => [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver], () => shell?.refreshPresentation());
    watch(() => [props.timeline, props.runtimeDetails, props.runtimeTraceOptions], ([timeline, runtimeDetails, runtimeTraceOptions]) => {
      if (!shell) return;
      if (timeline === undefined && runtimeDetails === undefined && runtimeTraceOptions === undefined) return;
      shell.rendererOptions.timeline = timeline;
      shell.rendererOptions.runtimeDetails = runtimeDetails;
      shell.rendererOptions.runtimeTraceOptions = runtimeTraceOptions;
      shell.viewer?.setDisplayOptions({ timeline, runtimeDetails, runtimeTraceOptions });
    });
    watch(() => [props.formatRuntimeTime, props.runtimeTimeFormat], ([formatRuntimeTime, runtimeTimeFormat]) => {
      if (!shell) return;
      const nextFormatter = formatRuntimeTime ?? props.config?.viewer?.formatRuntimeTime;
      const nextFormat = runtimeTimeFormat ?? props.config?.viewer?.runtimeTimeFormat;
      if (shell._legacyConfig) {
        if (formatRuntimeTime !== undefined) shell._legacyConfig.formatRuntimeTime = formatRuntimeTime;
        else delete shell._legacyConfig.formatRuntimeTime;
        if (runtimeTimeFormat !== undefined) shell._legacyConfig.runtimeTimeFormat = runtimeTimeFormat;
        else delete shell._legacyConfig.runtimeTimeFormat;
      }
      shell.rendererOptions.formatRuntimeTime = nextFormatter;
      shell.rendererOptions.runtimeTimeFormat = nextFormat;
      shell.viewer?.setDisplayOptions({ formatRuntimeTime: nextFormatter ?? null, runtimeTimeFormat: nextFormat ?? null });
    }, { deep: true });
    onBeforeUnmount(() => { offMode?.(); offValidation?.(); offSidebar?.(); offPanelSelection?.(); off?.(); shell?.destroy(); if (owned) studio.destroy(); });
    expose({
      getStudio: () => studio,
      getShell: () => shell,
      getActions: () => shell?.actions || null,
      getConfig: () => shell?.getConfig(),
      setConfig: (value) => { const result = shell?.setConfig(value); if (shell) Object.assign(actualUi, shell.ui); return result; },
      getMode: () => shell?.getMode(),
      getAllowedModes: () => shell?.getAllowedModes() || [],
      setMode: (value) => shell?.setMode(value) || false,
      setAllowedModes: (value) => shell?.setAllowedModes(value) || [],
      setPaletteRegistry: (registry) => shell?.setPaletteRegistry(registry),
      setReadOnly: (readOnly) => shell?.setReadOnly(readOnly) ?? false,
      getReadOnly: () => shell?.getReadOnly() ?? Boolean(studio.readOnly),
      setElementBadges: (badges) => shell?.setElementBadges(badges),
      getSidebarState: () => shell?.getSidebarState(),
      setSidebarCollapsed: (side, collapsed) => shell?.setSidebarCollapsed(side, collapsed) || false,
      subscribeSidebarChange: (listener) => shell?.subscribeSidebarChange(listener) || (() => {}),
      getPanelSelection: () => shell?.getPanelSelection(),
      subscribePanelSelection: (listener) => shell?.subscribePanelSelection(listener) || (() => {}),
      refreshPresentation: () => shell?.refreshPresentation(),
      validate: () => shell?.validate() || [],
      exportXml: (engine, options) => studio.exportXml(engine, options),
      exportSvg: (options) => shell?.exportSvg(options),
      openSvgExportPreview: (options) => shell?.openSvgExportPreview(options),
      fitView: () => shell?.fitView(),
      revealElement: (id, options) => shell?.canvas?.revealElement(id, options) ?? false,
      setTheme: (value) => shell?.setTheme(value),
      setLocale: (locale, messages) => shell?.setLocale(locale, messages) || studio.setLocale(locale, messages),
      getLocale: () => shell?.getLocale() || studio.getLocale(),
    });
    const renderSlot = (name, target, contextRef) => {
      if (!slots[name] || !target.value || !contextRef.value) return null;
      return h(Teleport, { to: target.value }, slots[name]({
        studio: contextRef.value.studio,
        shell: contextRef.value.shell,
        i18n: contextRef.value.i18n,
        actions: contextRef.value.actions,
        state,
        mode: actualMode.value,
        ui: readonlyUi,
        panelSelection: panelSelection.value,
      }));
    };
    return () => h(Fragment, null, [
      h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '520px', ...(attrs.style || {}) } }),
      renderSlot('header', headerTarget, headerContext),
      renderSlot('header-start', headerStartTarget, headerStartContext),
      renderSlot('header-actions', headerActionsTarget, headerActionsContext),
      renderSlot('right', rightTarget, rightContext),
    ]);
  },
});

export const BpmnDesigner = defineComponent({
  name: 'ModernBpmnDesigner',
  props: {
    xml: String,
    model: Object,
    engine: { type: String, default: 'flowable' },
    theme: [Object, String],
    locale: String,
    messages: Object,
    svgExport: Object,
    onThemeChange: Function,
  },
  emits: ['change', 'selection-change', 'import-error'],
  setup(props, { emit, expose, attrs }) {
    const host = ref(null);
    let instance = null;
    const componentInstance = getCurrentInstance();
    const notifyImportError = (error, xml) => {
      if (componentInstance?.vnode.props?.onImportError) emit('import-error', error, xml ?? '');
      else console.error('BPMN Nova XML import failed.', error);
    };

    onMounted(() => {
      const resolved = resolveModel(props);
      instance = new CoreDesigner({
        container: host.value,
        model: resolved.model,
        onChange(model, reason) { emit('change', snapshotValue(model), reason, exportBpmn(model, model.engine)); },
        onSelectionChange(selection, element) { emit('selection-change', snapshotValue(selection), snapshotValue(element)); },
        theme: props.theme,
        locale: props.locale,
        messages: props.messages,
        svgExport: props.svgExport,
        onThemeChange: props.onThemeChange,
      });
      if (resolved.error) notifyImportError(resolved.error, props.xml);
      requestAnimationFrame(() => instance.renderer.fitView());
    });
    onBeforeUnmount(() => instance?.destroy());

    watch(() => props.engine, (value) => {
      if (instance && value && value !== instance.model.engine) instance.setEngine(value);
    });
    watch(() => props.model, (value) => {
      if (!instance || !value || value === instance.model) return;
      try { instance.setModel(value); } catch (error) { notifyImportError(error, props.xml); }
    });
    watch(() => props.xml, (value) => {
      if (!instance || !value) return;
      try { instance.setModel(importBpmn(value, props.engine)); } catch (error) { notifyImportError(error, value); }
    });
    watch(() => props.theme, (value) => { if (value !== undefined) instance?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { instance?.setLocale(locale, messages); }, { deep: true });

    expose({
      getInstance: () => instance,
      exportXml: (engine, options) => instance?.exportXml(engine, options) || '',
      fitView: () => instance?.renderer.fitView(),
      beautify: (options) => instance?.beautify(options),
      rerouteEdges: (options) => instance?.rerouteEdges(options),
      validate: () => instance?.validate() || [],
      setTheme: (value) => instance?.setTheme(value),
      setLocale: (locale, messages) => instance?.setLocale(locale, messages),
      getLocale: () => instance?.getLocale(),
      exportSvg: (options) => instance?.exportSvg(options),
      openSvgExportPreview: (options) => instance?.openSvgExportPreview(options),
    });

    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '320px', ...(attrs.style || {}) } });
  },
});

export const BpmnViewer = defineComponent({
  name: 'ModernBpmnViewer',
  props: {
    xml: String,
    model: Object,
    engine: { type: String, default: 'flowable' },
    runtime: Object,
    iconRegistry: Object,
    nodeRenderers: Object,
    nodeRenderer: Function,
    nodeSubtitleResolver: Function,
    edgeLabelResolver: Function,
    nodeDecorationResolver: Function,
    elementBadges: [Object, Map],
    timeline: Object,
    runtimeDetails: Object,
    formatRuntimeTime: Function,
    runtimeTimeFormat: Object,
    runtimePresenter: Function,
    runtimeTraceProjector: Function,
    runtimeAssetResolver: Function,
    runtimeTraceOptions: Object,
    runtimeTimelineRenderer: Function,
    onRuntimeTraceItemClick: Function,
    onProjectionChange: Function,
    runtimeDetailsRenderer: Function,
    onRuntimeDetailsOpen: Function,
    runtimeTransitionDetailsRenderer: Function,
    onRuntimeTransitionDetailsOpen: Function,
    onTraceClick: Function,
    responsive: { type: Boolean, default: false },
    projection: { type: String, default: undefined },
    theme: [Object, String],
    locale: String,
    messages: Object,
    runtimeAppearance: Object,
    svgExport: Object,
    onThemeChange: Function,
  },
  emits: ['element-click', 'trace-click', 'import-error'],
  setup(props, { emit, expose, attrs }) {
    const host = ref(null);
    let instance = null;
    const componentInstance = getCurrentInstance();
    const notifyImportError = (error, xml) => {
      if (componentInstance?.vnode.props?.onImportError) emit('import-error', error, xml ?? '');
      else console.error('BPMN Nova XML import failed.', error);
    };
    const nodeSubtitleResolver = (context) => props.nodeSubtitleResolver?.(context);
    const edgeLabelResolver = (edge, context) => props.edgeLabelResolver?.(edge, context);
    const nodeDecorationResolver = (context) => props.nodeDecorationResolver?.(context);
    onMounted(() => {
      const resolved = resolveModel(props);
      instance = new CoreViewer({
        container: host.value,
        model: resolved.model,
        runtime: props.runtime,
        iconRegistry: props.iconRegistry,
        nodeRenderers: props.nodeRenderers,
        nodeRenderer: props.nodeRenderer,
        nodeSubtitleResolver,
        edgeLabelResolver,
        nodeDecorationResolver,
        elementBadges: props.elementBadges,
        timeline: props.timeline,
        runtimeDetails: props.runtimeDetails,
        formatRuntimeTime: props.formatRuntimeTime,
        runtimeTimeFormat: props.runtimeTimeFormat,
        runtimePresenter: props.runtimePresenter,
        runtimeTraceProjector: props.runtimeTraceProjector,
        runtimeAssetResolver: props.runtimeAssetResolver,
        runtimeTraceOptions: props.runtimeTraceOptions,
        runtimeTimelineRenderer: props.runtimeTimelineRenderer,
        onRuntimeTraceItemClick: (payload) => props.onRuntimeTraceItemClick?.(payload),
        onProjectionChange: (payload) => props.onProjectionChange?.(payload),
        runtimeDetailsRenderer: props.runtimeDetailsRenderer,
        onRuntimeDetailsOpen: (payload) => props.onRuntimeDetailsOpen?.(payload),
        runtimeTransitionDetailsRenderer: props.runtimeTransitionDetailsRenderer,
        onRuntimeTransitionDetailsOpen: (payload) => props.onRuntimeTransitionDetailsOpen?.(payload),
        projection: props.projection,
        responsive: props.responsive,
        onElementClick(payload) { emit('element-click', payload); },
        onTraceClick(payload) { emit('trace-click', payload); },
        theme: props.theme,
        locale: props.locale,
        messages: props.messages,
        runtimeAppearance: props.runtimeAppearance,
        svgExport: props.svgExport,
        onThemeChange: props.onThemeChange,
      });
      if (resolved.error) notifyImportError(resolved.error, props.xml);
      requestAnimationFrame(() => instance.fitView());
    });
    onBeforeUnmount(() => instance?.destroy());
    watch(() => props.runtime, (value) => instance?.setRuntime(value));
    watch(() => props.projection, (value) => instance?.setProjection(value));
    watch(() => props.theme, (value) => { if (value !== undefined) instance?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { instance?.setLocale(locale, messages); }, { deep: true });
    watch(() => props.runtimeAppearance, (value) => { if (value !== undefined) instance?.setRuntimeAppearance(value); });
    watch(() => props.elementBadges, (value) => { if (value !== undefined) instance?.setElementBadges(value); }, { deep: true });
    watch(() => [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver], () => instance?.refreshPresentation());
    watch(() => [props.timeline, props.runtimeDetails, props.runtimeTraceOptions, props.runtimeAssetResolver], ([timeline, runtimeDetails, runtimeTraceOptions, runtimeAssetResolver]) => instance?.setDisplayOptions({ timeline, runtimeDetails, runtimeTraceOptions, runtimeAssetResolver }));
    watch(() => [props.formatRuntimeTime, props.runtimeTimeFormat], ([formatRuntimeTime, runtimeTimeFormat]) => instance?.setDisplayOptions({ formatRuntimeTime: formatRuntimeTime ?? null, runtimeTimeFormat: runtimeTimeFormat ?? null }), { deep: true });
    watch(() => props.model, (value) => {
      if (!instance || !value) return;
      try { instance.setModel(value); } catch (error) { notifyImportError(error, props.xml); }
    });
    watch(() => props.xml, (value) => {
      if (!instance || !value) return;
      try { instance.setModel(importBpmn(value, props.engine)); } catch (error) { notifyImportError(error, value); }
    });
    expose({ getInstance: () => instance, fitView: () => instance?.fitView(), refreshPresentation: () => instance?.refreshPresentation(), setElementBadges: (badges) => instance?.setElementBadges(badges), setProjection: (p) => instance?.setProjection(p), setDisplayOptions: (value) => instance?.setDisplayOptions(value), setTheme: (value) => instance?.setTheme(value), setLocale: (locale, messages) => instance?.setLocale(locale, messages), getLocale: () => instance?.getLocale(), exportSvg: (options) => instance?.exportSvg(options), openSvgExportPreview: (options) => instance?.openSvgExportPreview(options) });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '260px', ...(attrs.style || {}) } });
  },
});


// Properties Panel -----------------------------------------------------------
import { createDefaultPropertiesRegistry, PropertiesPanel as CorePropertiesPanel } from '../../properties/src/index.js';

export function createVuePropertyComponent(Component) {
  return ({ container, entry, context, value, commit }) => {
    const app = createApp(Component, { entry, context, value, onChange: commit });
    app.mount(container);
    return () => app.unmount();
  };
}

export const BpmnPropertiesPanel = defineComponent({
  name: 'BpmnNovaPropertiesPanel',
  props: {
    studio: Object,
    designer: Object,
    registry: Object,
    providers: Array,
    dataProviders: Object,
    components: Object,
    theme: [Object, String],
    locale: String,
    messages: Object,
    onThemeChange: Function,
  },
  setup(props, { expose, attrs }) {
    const host = ref(null);
    let panel = null;
    let registry = null;
    let offSelection = null;
    let offChange = null;

    const mountPanel = () => {
      const studio = props.studio || props.designer;
      if (!host.value || !studio) return;
      panel?.destroy();
      offSelection?.();
      offChange?.();
      registry = props.registry || createDefaultPropertiesRegistry({ studio, dataProviders: props.dataProviders || {} });
      for (const provider of props.providers || []) registry.registerProvider(provider.priority ?? 500, provider);
      for (const [name, Component] of Object.entries(props.components || {})) registry.registerComponent(name, createVuePropertyComponent(Component));
      panel = new CorePropertiesPanel({ container: host.value, registry, studio, theme: props.theme, locale: props.locale, messages: props.messages, onThemeChange: props.onThemeChange });
      panel.render();
    };

    onMounted(mountPanel);
    watch(() => props.designer, mountPanel);
    watch(() => props.studio, mountPanel);
    watch(() => props.theme, (value) => { if (value !== undefined) panel?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => { panel?.setLocale(locale, messages); }, { deep: true });
    onBeforeUnmount(() => { offSelection?.(); offChange?.(); panel?.destroy(); });
    expose({ getPanel: () => panel, getRegistry: () => registry, render: () => panel?.render(), setTheme: (value) => panel?.setTheme(value), setLocale: (locale, messages) => panel?.setLocale(locale, messages), getLocale: () => panel?.getLocale() });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', overflow: 'auto', ...(attrs.style || {}) } });
  },
});

// FlowTree (DingTalk / Feishu style structured approval designer) ------------
import {
  createDefaultFlowTreeNodeRegistry,
  createEmptyFlowTree,
  createFlowTreeController as createCoreFlowTreeController,
  createSampleFlowTree,
  createSampleFlowTreeDataProviders,
  createSampleFlowTreeRuntime,
  formatFlowTreeNodeSummary,
  normalizeFlowTreeDocument,
  validateFlowTree,
} from '../../flow-tree/src/index.js';
import {
  compileBranchCondition,
  compileConditionGroups,
  compileFlowTreeToBpmn,
  createFlowTreeBpmnCompiler,
  decompileBpmnToFlowTree,
  exportFlowTreeBpmnXml,
} from '../../flow-tree-bpmn/src/index.js';
import { FlowTreePropertiesPanel as CoreFlowTreePropertiesPanel } from '../../properties-flow-tree/src/index.js';
import {
  FlowTreeCanvas as CoreFlowTreeCanvas,
  FlowTreeShell as CoreFlowTreeShell,
  exportFlowTreeSvg,
} from '../../flow-tree-renderer/src/index.js';

export {
  compileBranchCondition,
  compileConditionGroups,
  compileFlowTreeToBpmn,
  createDefaultFlowTreeNodeRegistry,
  createEmptyFlowTree,
  createFlowTreeBpmnCompiler,
  createSampleFlowTree,
  createSampleFlowTreeDataProviders,
  createSampleFlowTreeRuntime,
  decompileBpmnToFlowTree,
  exportFlowTreeBpmnXml,
  exportFlowTreeSvg,
  formatFlowTreeNodeSummary,
  normalizeFlowTreeDocument,
  validateFlowTree,
};

export function createFlowTreeController(options = {}) {
  return createCoreFlowTreeController({
    ...options,
    compiler: options.compiler !== undefined ? options.compiler : createFlowTreeBpmnCompiler(options.compileOptions || {}),
  });
}

function createInitialFlowTreeController(options = {}) {
  const compiler = options.compiler !== undefined ? options.compiler : createFlowTreeBpmnCompiler(options.compileOptions || {});
  let initialDoc = options.document || null;
  let error = null;
  if (!initialDoc && options.xml) {
    try {
      const res = decompileBpmnToFlowTree(options.xml, options.engine, { locale: options.locale, messages: options.messages });
      if (res.compatible && res.document) initialDoc = res.document;
      else {
        error = new Error('BPMN XML is not compatible with structured FlowTree.');
        error.diagnostics = res.diagnostics;
      }
    } catch (err) {
      error = err;
    }
  }
  const controller = createCoreFlowTreeController({
    document: initialDoc,
    engine: options.engine || 'flowable',
    customNodes: options.customNodes,
    nodeRegistry: options.nodeRegistry,
    allowedNodeTypes: options.allowedNodeTypes,
    compileOptions: options.compileOptions,
    validator: options.validator,
    compiler,
    locale: options.locale,
    messages: options.messages,
  });
  return { controller, error };
}

export function useFlowTree(options = {}) {
  const created = options.controller ? null : createInitialFlowTreeController(options);
  const controller = options.controller || created.controller;
  const state = reactive(controller.getState());
  const off = controller.subscribe((event) => Object.assign(state, event.state));
  onBeforeUnmount(() => { off(); if (!options.controller) controller.destroy(); });
  if (created?.error) {
    onMounted(() => reportImportError(options.onImportError, created.error, options.xml));
  }
  return { controller, state, commands: controller.commands };
}

export const FlowTreeCanvas = defineComponent({
  name: 'BpmnNovaFlowTreeCanvas',
  props: {
    controller: { type: Object, required: true },
    mode: { type: String, default: 'design' },
    runtime: Object,
    runtimeAppearance: Object,
    runtimeAssetResolver: Function,
    formatRuntimeTime: Function,
    runtimeTimeFormat: Object,
    nodeSummaryResolver: Function,
    nodeCardRenderer: Function,
    iconRegistry: Object,
    theme: [Object, String],
    onThemeChange: Function,
    onNodeClick: Function,
    onViewportChange: Function,
    locale: String,
    messages: Object,
  },
  setup(props, { expose, attrs }) {
    const host = ref(null);
    let canvas = null;
    const summaryResolver = (context) => props.nodeSummaryResolver?.(context);
    onMounted(() => {
      canvas = new CoreFlowTreeCanvas({
        container: host.value,
        controller: props.controller,
        mode: props.mode,
        runtime: props.runtime,
        runtimeAppearance: props.runtimeAppearance,
        runtimeAssetResolver: props.runtimeAssetResolver,
        formatRuntimeTime: props.formatRuntimeTime,
        runtimeTimeFormat: props.runtimeTimeFormat,
        nodeSummaryResolver: props.nodeSummaryResolver ? summaryResolver : null,
        nodeCardRenderer: props.nodeCardRenderer,
        iconRegistry: props.iconRegistry,
        theme: props.theme,
        onThemeChange: props.onThemeChange,
        onNodeClick: props.onNodeClick,
        onViewportChange: props.onViewportChange,
        locale: props.locale,
        messages: props.messages,
      });
    });
    onBeforeUnmount(() => canvas?.destroy());
    watch(() => props.mode, (value) => value && canvas?.setMode(value));
    watch(() => props.runtime, (value) => canvas?.setRuntime(value));
    watch(() => props.nodeSummaryResolver, (value) => {
      if (!canvas) return;
      canvas.nodeSummaryResolver = value ? summaryResolver : null;
      canvas.render();
    });
    watch(() => props.theme, (value) => { if (value !== undefined) canvas?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => canvas?.setLocale(locale, messages), { deep: true });
    expose({
      getCanvas: () => canvas,
      fitView: (padding) => canvas?.fitView(padding),
      actualSize: () => canvas?.actualSize(),
      zoomIn: () => canvas?.zoomIn(),
      zoomOut: () => canvas?.zoomOut(),
      revealNode: (id) => canvas?.revealNode(id) ?? false,
      render: () => canvas?.render(),
      setTheme: (value) => canvas?.setTheme(value),
      setLocale: (locale, messages) => canvas?.setLocale(locale, messages),
      exportSvg: (options) => canvas?.exportSvg(options),
      openSvgExportPreview: (options) => canvas?.openSvgExportPreview(options),
    });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '360px', ...(attrs.style || {}) } });
  },
});

export const FlowTreePropertiesPanel = defineComponent({
  name: 'BpmnNovaFlowTreePropertiesPanel',
  props: {
    controller: { type: Object, required: true },
    dataProviders: Object,
    nodePanels: Object,
    iconRegistry: Object,
    theme: [Object, String],
    onThemeChange: Function,
    locale: String,
    messages: Object,
  },
  setup(props, { expose, attrs }) {
    const host = ref(null);
    let panel = null;
    onMounted(() => {
      panel = new CoreFlowTreePropertiesPanel({
        container: host.value,
        controller: props.controller,
        dataProviders: props.dataProviders,
        nodePanels: props.nodePanels,
        iconRegistry: props.iconRegistry,
        theme: props.theme,
        onThemeChange: props.onThemeChange,
        locale: props.locale,
        messages: props.messages,
      });
    });
    onBeforeUnmount(() => panel?.destroy());
    watch(() => props.dataProviders, (value) => panel?.setDataProviders(value));
    watch(() => props.theme, (value) => { if (value !== undefined) panel?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => panel?.setLocale(locale, messages), { deep: true });
    expose({
      getPanel: () => panel,
      render: () => panel?.render(),
      setDataProviders: (providers) => panel?.setDataProviders(providers),
      setTheme: (value) => panel?.setTheme(value),
      setLocale: (locale, messages) => panel?.setLocale(locale, messages),
    });
    return () => h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', overflow: 'auto', ...(attrs.style || {}) } });
  },
});

export const FlowTreeStudio = defineComponent({
  name: 'BpmnNovaFlowTreeStudio',
  props: {
    controller: Object,
    document: Object,
    xml: String,
    engine: { type: String, default: 'flowable' },
    customNodes: Array,
    nodeRegistry: Object,
    allowedNodeTypes: Array,
    compileOptions: Object,
    validator: Function,
    mode: { type: String, default: 'design' },
    allowedModes: Array,
    view: { type: String, default: 'tree' },
    runtime: Object,
    runtimeAppearance: Object,
    runtimeAssetResolver: Function,
    formatRuntimeTime: Function,
    runtimeTimeFormat: Object,
    dataProviders: Object,
    nodePanels: Object,
    nodeSummaryResolver: Function,
    nodeCardRenderer: Function,
    slotsConfig: Object,
    regions: Object,
    rightWidth: Number,
    rightCollapsed: Boolean,
    iconRegistry: Object,
    theme: [Object, String],
    onThemeChange: Function,
    locale: String,
    messages: Object,
  },
  emits: ['change', 'selection-change', 'mode-change', 'update:mode', 'validation', 'import-error'],
  setup(props, { emit, expose, slots, attrs }) {
    const host = ref(null);
    const created = props.controller ? null : createInitialFlowTreeController(props);
    const controller = props.controller || created.controller;
    const state = reactive(controller.getState());
    const panelSelection = shallowRef({ selection: controller.selection, selectedNode: controller.getSelectedNode() });
    const headerPortal = shallowRef(null);
    const headerStartPortal = shallowRef(null);
    const headerActionsPortal = shallowRef(null);
    const rightPortal = shallowRef(null);
    let shell = null;
    let offSub = null;
    let offPanelSel = null;

    const makeSlot = (portalRef) => (context) => {
      const portal = { target: context.container, context };
      portalRef.value = portal;
      return () => { if (portalRef.value === portal) portalRef.value = null; };
    };

    const summaryResolver = (context) => props.nodeSummaryResolver?.(context);

    onMounted(() => {
      const mergedSlots = {
        ...(props.slotsConfig || {}),
        ...(slots.header ? { header: makeSlot(headerPortal) } : {}),
        ...(slots['header-start'] ? { headerStart: makeSlot(headerStartPortal) } : {}),
        ...(slots['header-actions'] ? { headerActions: makeSlot(headerActionsPortal) } : {}),
        ...(slots.right ? { right: makeSlot(rightPortal) } : {}),
      };
      shell = new CoreFlowTreeShell({
        container: host.value,
        controller,
        mode: props.mode,
        allowedModes: props.allowedModes,
        allowedNodeTypes: props.allowedNodeTypes,
        compileOptions: props.compileOptions,
        validator: props.validator,
        view: props.view,
        runtime: props.runtime,
        runtimeAppearance: props.runtimeAppearance,
        runtimeAssetResolver: props.runtimeAssetResolver,
        formatRuntimeTime: props.formatRuntimeTime,
        runtimeTimeFormat: props.runtimeTimeFormat,
        dataProviders: props.dataProviders,
        nodePanels: props.nodePanels,
        nodeSummaryResolver: props.nodeSummaryResolver ? summaryResolver : null,
        nodeCardRenderer: props.nodeCardRenderer,
        slots: mergedSlots,
        regions: props.regions,
        rightWidth: props.rightWidth,
        rightCollapsed: props.rightCollapsed,
        iconRegistry: props.iconRegistry,
        theme: props.theme,
        onThemeChange: props.onThemeChange,
        onModeChange: (e) => { emit('mode-change', e); emit('update:mode', e.mode); },
        onValidation: (r) => emit('validation', r),
        onImportError: (err, raw) => emit('import-error', err, raw),
        locale: props.locale,
        messages: props.messages,
      });
      offSub = controller.subscribe((event) => {
        Object.assign(state, event.state);
        if (event.type === 'documentChanged') {
          emit('change', {
            document: event.state.document,
            reason: event.reason,
            exportXml: (engine, options) => shell.exportXml(engine, options),
          });
        }
        if (event.type === 'selectionChanged') {
          emit('selection-change', event.state.selection, event.state.selectedNode);
        }
      });
      offPanelSel = shell.subscribePanelSelection((snap) => { panelSelection.value = snap; });
      if (created?.error) emit('import-error', created.error, props.xml || '');
    });

    onBeforeUnmount(() => {
      offPanelSel?.();
      offSub?.();
      shell?.destroy();
      if (!props.controller) controller.destroy();
    });

    watch(() => props.mode, (value) => value && shell?.setMode(value));
    watch(() => props.view, (value) => value && shell?.setView(value));
    watch(() => props.runtime, (value) => shell?.setRuntime(value));
    watch(() => props.dataProviders, (value) => shell?.setDataProviders(value));
    watch(() => props.allowedNodeTypes, (value) => { if (value !== undefined) controller.setAllowedNodeTypes(value); }, { deep: true });
    watch(() => props.compileOptions, (value) => {
      if (value === undefined) return;
      controller.setCompileOptions(value);
      if (shell) shell.compileOptions = value && typeof value === 'object' ? { ...value } : null;
    }, { deep: true });
    watch(() => props.validator, (value) => { if (value !== undefined) controller.setValidator(value); });
    watch(() => props.nodeSummaryResolver, (value) => {
      if (!shell) return;
      const nextResolver = value ? summaryResolver : null;
      shell.nodeSummaryResolver = nextResolver;
      if (shell._canvas) shell._canvas.nodeSummaryResolver = nextResolver;
      shell.refresh();
    });
    watch(() => props.theme, (value) => { if (value !== undefined) shell?.setTheme(value); });
    watch(() => [props.locale, props.messages], ([locale, messages]) => shell?.setLocale(locale, messages), { deep: true });

    expose({
      controller,
      getShell: () => shell,
      getActions: () => shell?.actions || null,
      getMode: () => shell?.getMode(),
      setMode: (mode) => shell?.setMode(mode) || false,
      getView: () => shell?.getView(),
      setView: (view) => shell?.setView(view) || false,
      validate: () => shell?.validate() || null,
      compileToBpmn: (options) => controller.compileToBpmn(options),
      exportXml: (engine, options) => shell?.exportXml(engine, options) ?? controller.exportXml(engine, options),
      importXml: (xml, engine, options) => shell?.importXml(xml, engine, options),
      exportJson: () => controller.toJSON(),
      importJson: (json) => controller.fromJSON(json),
      exportSvg: (options) => shell?.exportSvg(options),
      openSvgExportPreview: (options) => shell?.openSvgExportPreview(options),
      openXmlPreview: () => shell?.openXmlPreview(),
      fitView: () => shell?.fitView(),
      revealNode: (id) => shell?.revealNode(id) ?? false,
      refresh: () => shell?.refresh(),
      setSidebarCollapsed: (collapsed) => shell?.setSidebarCollapsed(collapsed) ?? false,
      setTheme: (value) => shell?.setTheme(value),
      setLocale: (locale, messages) => shell?.setLocale(locale, messages) || controller.setLocale(locale, messages),
      getLocale: () => shell?.getLocale() || controller.getLocale(),
    });

    const teleportSlot = (name, portalRef) => {
      if (!slots[name] || !portalRef.value?.target) return null;
      return h(Teleport, { to: portalRef.value.target }, slots[name]({
        ...portalRef.value.context,
        state: readonly(state),
        panelSelection: panelSelection.value,
      }));
    };

    return () => h(Fragment, null, [
      h('div', { ...attrs, ref: host, style: { width: '100%', height: '100%', minHeight: '540px', ...(attrs.style || {}) } }),
      teleportSlot('header', headerPortal),
      teleportSlot('header-start', headerStartPortal),
      teleportSlot('header-actions', headerActionsPortal),
      teleportSlot('right', rightPortal),
    ]);
  },
});
