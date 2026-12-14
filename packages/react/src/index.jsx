import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BpmnDesigner as CoreDesigner } from '../../designer/src/index.js';
import { BpmnViewer as CoreViewer } from '../../viewer/src/index.js';
import { importBpmn, exportBpmn } from '../../bpmn-model/src/index.js';
import { cloneModel, createEmptyProcess } from '../../core/src/index.js';
import { BpmnCanvas as CoreCanvas, BpmnStudioShell as CoreStudioShell, createInteractionController, createStudioController, createTemplateRegistry } from '../../studio/src/index.js';
import { createDefaultPaletteRegistry, PalettePanel as CorePalettePanel } from '../../palette/src/index.js';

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

export function createReactRuntimeDetailsComponent(Component) {
  return ({ container, ...context }) => {
    const root = createRoot(container);
    root.render(React.createElement(Component, context));
    return () => root.unmount();
  };
}

export function createReactRuntimeTransitionDetailsComponent(Component) {
  return createReactRuntimeDetailsComponent(Component);
}

export function createReactRuntimeTimelineComponent(Component) {
  return createReactRuntimeDetailsComponent(Component);
}

// XML import failures must not unmount the host tree. resolveModel therefore
// reports the failure instead of throwing, and every import site routes the
// error through reportImportError (host callback, or one console.error).
function resolveModel({ model, xml, engine = 'flowable', locale, messages }) {
  const i18nOptions = locale !== undefined || messages !== undefined ? { locale, messages } : undefined;
  if (model) return { model, error: null };
  if (xml) {
    try {
      return { model: importBpmn(xml, engine, i18nOptions), error: null };
    } catch (error) {
      return { model: createEmptyProcess(engine, i18nOptions), error };
    }
  }
  return { model: createEmptyProcess(engine, i18nOptions), error: null };
}

function reportImportError(callback, error, xml) {
  if (typeof callback === 'function') callback(error, xml ?? '');
  else console.error('BPMN Nova XML import failed.', error);
}

// React 18 StrictMode mounts, unmounts and remounts every effect in
// development, so an import failure would otherwise be reported twice. Each
// component keeps the xml it already reported: the same value is never
// reported again, while a different xml (a later revision) reports normally.
function reportImportErrorOnce(failedXmlRef, callback, error, xml) {
  const key = xml ?? '';
  if (failedXmlRef.current === key) return false;
  failedXmlRef.current = key;
  reportImportError(callback, error, xml);
  return true;
}

// Creating the controller can also reject the parsed model, for example when
// config.modeling.allowedNodeTypes or nodeLimits excludes something the XML
// contains. That must not unmount the host tree either, so the failure is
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

// Host callbacks must never receive live internal objects. The studio bridge
// reuses the snapshot already cloned by controller events; the designer bridge
// clones at the boundary because the core designer has no state snapshot.
function snapshotValue(value) {
  return value == null ? value : cloneModel(value);
}

export function useBpmnStudio(options = {}) {
  const ownedRef = useRef(null);
  const importFailureRef = useRef(null);
  const onImportErrorRef = useRef(options.onImportError);
  onImportErrorRef.current = options.onImportError;
  if (!options.studio && !ownedRef.current) {
    const created = createInitialController(options);
    if (created.error) importFailureRef.current = { error: created.error, xml: options.xml };
    ownedRef.current = created.studio;
  }
  const studio = options.studio || ownedRef.current;
  const localeSyncRef = useRef({ locale: options.locale, messages: options.messages });
  const [state, setState] = useState(() => studio.getState());
  useEffect(() => studio.subscribe((event) => setState(event.state)), [studio]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (Object.is(prev.locale, options.locale) && Object.is(prev.messages, options.messages)) return;
    localeSyncRef.current = { locale: options.locale, messages: options.messages };
    if (!options.studio || options.locale !== undefined || options.messages !== undefined) {
      studio.setLocale(options.locale, options.messages);
    }
  }, [studio, options.studio, options.locale, options.messages]);
  useEffect(() => {
    if (options.readOnly !== undefined) studio.setReadOnly?.(Boolean(options.readOnly));
  }, [studio, options.readOnly]);
  useEffect(() => {
    if (options.onDuplicateElements !== undefined) studio.setOnDuplicateElements?.(options.onDuplicateElements);
  }, [studio, options.onDuplicateElements]);
  useEffect(() => () => { if (!options.studio) ownedRef.current?.destroy(); }, [studio]);
  // Report initial import failures after mount so host callbacks never run
  // during render.
  useEffect(() => {
    const failure = importFailureRef.current;
    if (!failure) return;
    importFailureRef.current = null;
    reportImportError(onImportErrorRef.current, failure.error, failure.xml);
  }, []);
  return { studio, state, commands: studio.commands };
}

export const BpmnCanvas = forwardRef(function BpmnCanvas(props, ref) {
  const hostRef = useRef(null);
  const instanceRef = useRef(null);
  const localeSyncRef = useRef(null);
  const subtitleResolverRef = useRef(props.nodeSubtitleResolver);
  subtitleResolverRef.current = props.nodeSubtitleResolver;
  const stableSubtitleResolverRef = useRef((context) => subtitleResolverRef.current?.(context));
  const edgeLabelResolverRef = useRef(props.edgeLabelResolver);
  edgeLabelResolverRef.current = props.edgeLabelResolver;
  const stableEdgeLabelResolverRef = useRef((edge, context) => edgeLabelResolverRef.current?.(edge, context));
  const decorationResolverRef = useRef(props.nodeDecorationResolver);
  decorationResolverRef.current = props.nodeDecorationResolver;
  const stableDecorationResolverRef = useRef((context) => decorationResolverRef.current?.(context));
  const quickMenuProviderRef = useRef(props.quickMenuProvider);
  quickMenuProviderRef.current = props.quickMenuProvider;
  const stableQuickMenuProviderRef = useRef((context) => quickMenuProviderRef.current?.(context));
  const onDuplicateRef = useRef(props.onDuplicateElements);
  onDuplicateRef.current = props.onDuplicateElements;
  useImperativeHandle(ref, () => ({
    get instance() { return instanceRef.current; },
    fitView(padding, options) { instanceRef.current?.fitView(padding, options); },
    revealElement(id, options) { return instanceRef.current?.revealElement(id, options) ?? false; },
    setViewportState(state) { return instanceRef.current?.setViewportState(state) ?? false; },
    refreshPresentation() { instanceRef.current?.refreshPresentation(); },
    setPaletteRegistry(registry) { instanceRef.current?.setPaletteRegistry(registry); },
    setReadOnly(readOnly) { instanceRef.current?.setReadOnly(readOnly); },
    setElementBadges(badges) { instanceRef.current?.setElementBadges(badges); },
    openInsertNodeOnEdge(edgeId) { return instanceRef.current?.openInsertNodeOnEdge(edgeId) ?? false; },
    clientToWorld(x, y) { return instanceRef.current?.clientToWorld(x, y); },
    setTheme(theme) { return instanceRef.current?.setTheme(theme); },
    setLocale(locale, messages) { return instanceRef.current?.setLocale(locale, messages); },
    getLocale() { return instanceRef.current?.getLocale(); },
    exportSvg(options) { return instanceRef.current?.exportSvg(options); },
    openSvgExportPreview(options) { return instanceRef.current?.openSvgExportPreview(options); },
  }), []);
  useEffect(() => {
    if (!hostRef.current || !props.studio) return undefined;
    const interactions = props.interactions || createInteractionController({ studio: props.studio, templates: props.templates || createTemplateRegistry() });
    const instance = new CoreCanvas({
      container: hostRef.current,
      studio: props.studio,
      interactions,
      paletteRegistry: props.paletteRegistry,
      quickMenuProvider: props.quickMenuProvider ? stableQuickMenuProviderRef.current : null,
      readOnly: props.readOnly,
      onDuplicateElements: (idMap, detail) => onDuplicateRef.current?.(idMap, detail),
      theme: props.theme,
      onThemeChange: props.onThemeChange,
      locale: props.locale,
      messages: props.messages,
      nodeSubtitleResolver: stableSubtitleResolverRef.current,
      edgeLabelResolver: stableEdgeLabelResolverRef.current,
      nodeDecorationResolver: stableDecorationResolverRef.current,
      elementBadges: props.elementBadges,
      rendererOptions: { iconRegistry: props.iconRegistry, nodeRenderers: props.nodeRenderers, nodeRenderer: props.nodeRenderer, svgExport: props.svgExport },
    });
    instanceRef.current = instance;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    requestAnimationFrame(() => instance.fitView());
    return () => { instance.destroy(); instanceRef.current = null; };
  }, [props.studio]);
  useEffect(() => { if (props.theme !== undefined) instanceRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => { if (props.paletteRegistry !== undefined) instanceRef.current?.setPaletteRegistry(props.paletteRegistry); }, [props.paletteRegistry]);
  useEffect(() => { if (props.readOnly !== undefined) instanceRef.current?.setReadOnly(Boolean(props.readOnly)); }, [props.readOnly]);
  useEffect(() => {
    if (!instanceRef.current) return;
    instanceRef.current.renderer.options.quickMenuProvider = props.quickMenuProvider ? stableQuickMenuProviderRef.current : null;
  }, [props.quickMenuProvider]);
  useEffect(() => { if (props.elementBadges !== undefined) instanceRef.current?.setElementBadges(props.elementBadges); }, [props.elementBadges]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!instanceRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    instanceRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);
  useEffect(() => { instanceRef.current?.refreshPresentation(); }, [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver]);
  return React.createElement('div', { ref: hostRef, className: props.className, style: { width: '100%', height: '100%', minHeight: 320, ...props.style } });
});

export const BpmnPalettePanel = forwardRef(function BpmnPalettePanel(props, ref) {
  const hostRef = useRef(null);
  const panelRef = useRef(null);
  const localeSyncRef = useRef(null);
  useImperativeHandle(ref, () => ({ get panel() { return panelRef.current; }, render() { panelRef.current?.render(); }, setTheme(theme) { return panelRef.current?.setTheme(theme); }, setLocale(locale, messages) { return panelRef.current?.setLocale(locale, messages); }, getLocale() { return panelRef.current?.getLocale(); } }), []);
  useEffect(() => {
    if (!hostRef.current || !props.studio) return undefined;
    const interactions = props.interactions || createInteractionController({ studio: props.studio, templates: props.templates || createTemplateRegistry() });
    const registry = props.registry || createDefaultPaletteRegistry({ providers: props.providers || [] });
    const panel = new CorePalettePanel({ container: hostRef.current, registry, studio: props.studio, interactions, canvas: props.canvas, iconRegistry: props.iconRegistry, renderItem: props.renderItem, renderSection: props.renderSection, theme: props.theme, onThemeChange: props.onThemeChange, locale: props.locale, messages: props.messages });
    panelRef.current = panel;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    return () => { panel.destroy(); panelRef.current = null; };
  }, [props.studio, props.registry, props.interactions, props.templates, props.canvas, props.providers, props.iconRegistry, props.renderItem, props.renderSection, props.onThemeChange]);
  useEffect(() => { if (props.theme !== undefined) panelRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!panelRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    panelRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);
  return React.createElement('div', { ref: hostRef, className: props.className, style: { width: '100%', height: '100%', overflow: 'auto', ...props.style } });
});

export const BpmnStudio = forwardRef(function BpmnStudio(props, ref) {
  const hostRef = useRef(null);
  const ownedStudioRef = useRef(null);
  const shellRef = useRef(null);
  const mountedModelSyncRef = useRef(false);
  const localeSyncRef = useRef(null);
  const timeFormatSyncRef = useRef(null);
  const [headerPortal, setHeaderPortal] = useState(null);
  const [headerStartPortal, setHeaderStartPortal] = useState(null);
  const [headerActionsPortal, setHeaderActionsPortal] = useState(null);
  const [rightPortal, setRightPortal] = useState(null);
  const nativeRightSlotRef = useRef(null);
  if (!nativeRightSlotRef.current) nativeRightSlotRef.current = (context) => {
    const portal = { target: context.container, context };
    setRightPortal(portal);
    return () => setRightPortal((current) => current === portal ? null : current);
  };
  const callbacksRef = useRef({});
  callbacksRef.current = props;
  const importFailureRef = useRef(null);
  const failedXmlRef = useRef(null);
  if (!props.studio && !ownedStudioRef.current) {
    const created = createInitialController(props);
    if (created.error) {
      importFailureRef.current = { error: created.error, xml: props.xml };
      // Seed the guard so the model-sync effect does not retry (and re-report)
      // the very xml that just failed.
      failedXmlRef.current = props.xml ?? '';
    }
    ownedStudioRef.current = created.studio;
  }
  const studio = props.studio || ownedStudioRef.current;
  const [studioState, setStudioState] = useState(() => studio.getState());
  const [actualMode, setActualMode] = useState(() => props.mode || props.allowedModes?.[0] || 'design');
  const [actualUi, setActualUi] = useState(() => Object.freeze({ controlSize: 'medium', controlHeight: '32px' }));
  const [panelSelection, setPanelSelection] = useState(() => Object.freeze({ selection: studio.selection, selectedElement: studio.getSelectedElement(), trace: null }));
  const subtitleResolverRef = useRef(props.nodeSubtitleResolver);
  subtitleResolverRef.current = props.nodeSubtitleResolver;
  const stableSubtitleResolverRef = useRef((context) => subtitleResolverRef.current?.(context));
  const edgeLabelResolverRef = useRef(props.edgeLabelResolver);
  edgeLabelResolverRef.current = props.edgeLabelResolver;
  const stableEdgeLabelResolverRef = useRef((edge, context) => edgeLabelResolverRef.current?.(edge, context));
  const decorationResolverRef = useRef(props.nodeDecorationResolver);
  decorationResolverRef.current = props.nodeDecorationResolver;
  const stableDecorationResolverRef = useRef((context) => decorationResolverRef.current?.(context));
  const quickMenuProviderRef = useRef(props.quickMenuProvider);
  quickMenuProviderRef.current = props.quickMenuProvider;
  const stableQuickMenuProviderRef = useRef((context) => quickMenuProviderRef.current?.(context));
  useImperativeHandle(ref, () => ({
    studio,
    get shell() { return shellRef.current; },
    get actions() { return shellRef.current?.actions || null; },
    getConfig: () => shellRef.current?.getConfig(),
    setConfig: (config) => {
      const result = shellRef.current?.setConfig(config);
      if (shellRef.current) setActualUi(Object.freeze({ ...shellRef.current.ui }));
      return result;
    },
    get mode() { return shellRef.current?.getMode(); },
    getMode: () => shellRef.current?.getMode(),
    getAllowedModes: () => shellRef.current?.getAllowedModes() || [],
    setMode: (mode) => shellRef.current?.setMode(mode) || false,
    setAllowedModes: (modes) => shellRef.current?.setAllowedModes(modes) || [],
    setPaletteRegistry: (registry) => shellRef.current?.setPaletteRegistry(registry),
    setReadOnly: (readOnly) => shellRef.current?.setReadOnly(readOnly) ?? false,
    getReadOnly: () => shellRef.current?.getReadOnly() ?? Boolean(studio.readOnly),
    setElementBadges: (badges) => shellRef.current?.setElementBadges(badges),
    getSidebarState: () => shellRef.current?.getSidebarState(),
    setSidebarCollapsed: (side, collapsed) => shellRef.current?.setSidebarCollapsed(side, collapsed) || false,
    subscribeSidebarChange: (listener) => shellRef.current?.subscribeSidebarChange(listener) || (() => {}),
    getPanelSelection: () => shellRef.current?.getPanelSelection(),
    subscribePanelSelection: (listener) => shellRef.current?.subscribePanelSelection(listener) || (() => {}),
    refreshPresentation: () => shellRef.current?.refreshPresentation(),
    validate: () => shellRef.current?.validate() || [],
    exportXml: (engine, options) => studio.exportXml(engine, options),
    exportSvg: (options) => shellRef.current?.exportSvg(options),
    openSvgExportPreview: (options) => shellRef.current?.openSvgExportPreview(options),
    fitView: () => shellRef.current?.fitView(),
    revealElement: (id, options) => shellRef.current?.canvas?.revealElement(id, options) ?? false,
    setTheme: (theme) => shellRef.current?.setTheme(theme),
    setLocale: (locale, messages) => shellRef.current?.setLocale(locale, messages) || studio.setLocale(locale, messages),
    getLocale: () => shellRef.current?.getLocale() || studio.getLocale(),
  }), [studio]);
  const hasNativeHeader = props.header !== undefined && props.header !== null;
  const hasNativeHeaderStart = props.headerStart !== undefined && props.headerStart !== null;
  const hasNativeHeaderActions = props.headerActions !== undefined && props.headerActions !== null;
  const hasNativeRight = props.right !== undefined && props.right !== null;
  useEffect(() => {
    if (!hostRef.current) return undefined;
    setStudioState(studio.getState());
    const createPortalSlot = (setPortal) => (context) => {
      const portal = { target: context.container, context };
      setPortal(portal);
      return () => setPortal((current) => current?.target === context.container ? null : current);
    };
    const shellSlots = { ...(props.slots || {}) };
    if (hasNativeHeader) shellSlots.header = createPortalSlot(setHeaderPortal);
    else if (!shellSlots.header) {
      if (hasNativeHeaderStart) shellSlots.headerStart = createPortalSlot(setHeaderStartPortal);
      if (hasNativeHeaderActions) shellSlots.headerActions = createPortalSlot(setHeaderActionsPortal);
    }
    if (hasNativeRight) shellSlots.right = nativeRightSlotRef.current;
    const shell = new CoreStudioShell({
      container: hostRef.current,
      studio,
      config: props.config,
      iconRegistry: props.iconRegistry,
      paletteRegistry: props.paletteRegistry,
      propertiesRegistry: props.propertiesRegistry,
      templateRegistry: props.templateRegistry,
      contextMenuRegistry: props.contextMenuRegistry,
      rendererOptions: {
        nodeRenderers: props.nodeRenderers,
        nodeRenderer: props.nodeRenderer,
        nodeSubtitleResolver: stableSubtitleResolverRef.current,
        edgeLabelResolver: stableEdgeLabelResolverRef.current,
        nodeDecorationResolver: stableDecorationResolverRef.current,
        elementBadges: props.elementBadges,
        quickMenuProvider: props.quickMenuProvider ? stableQuickMenuProviderRef.current : null,
        runtimePresenter: props.runtimePresenter,
        runtimeTraceProjector: props.runtimeTraceProjector,
        runtimeAssetResolver: props.runtimeAssetResolver,
        runtimeTraceOptions: props.runtimeTraceOptions,
        runtimeTimelineRenderer: props.runtimeTimelineRenderer,
        timeline: props.timeline,
        runtimeDetails: props.runtimeDetails,
        formatRuntimeTime: props.formatRuntimeTime,
        runtimeTimeFormat: props.runtimeTimeFormat,
        onRuntimeTraceItemClick: (payload) => callbacksRef.current.onRuntimeTraceItemClick?.(payload),
        runtimeDetailsRenderer: props.runtimeDetailsRenderer,
        onRuntimeDetailsOpen: (payload) => callbacksRef.current.onRuntimeDetailsOpen?.(payload),
        runtimeTransitionDetailsRenderer: props.runtimeTransitionDetailsRenderer,
        onRuntimeTransitionDetailsOpen: (payload) => callbacksRef.current.onRuntimeTransitionDetailsOpen?.(payload),
        onElementClick: (payload) => callbacksRef.current.onElementClick?.(payload),
        onTraceClick: (payload) => callbacksRef.current.onTraceClick?.(payload),
      },
      slots: shellSlots,
      layout: props.layout,
      regions: props.regions,
      runtime: props.runtime,
      mode: props.mode,
      allowedModes: props.allowedModes,
      projection: props.projection,
      responsive: props.responsive,
      projectionOptions: props.projectionOptions,
      leftWidth: props.leftWidth,
      rightWidth: props.rightWidth,
      timeline: props.timeline,
      runtimeDetails: props.runtimeDetails,
      runtimeTraceOptions: props.runtimeTraceOptions,
      formatRuntimeTime: props.formatRuntimeTime,
      runtimeTimeFormat: props.runtimeTimeFormat,
      locale: props.locale,
      messages: props.messages,
      theme: props.theme,
      readOnly: props.readOnly,
      onDuplicateElements: (idMap, detail) => callbacksRef.current.onDuplicateElements?.(idMap, detail),
      runtimeAppearance: props.runtimeAppearance,
      svgExport: props.svgExport,
      onThemeChange: (state) => callbacksRef.current.onThemeChange?.(state),
    });
    shellRef.current = shell;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    timeFormatSyncRef.current = { formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat };
    setActualMode(shell.getMode());
    setActualUi(Object.freeze({ ...shell.ui }));
    const offMode = shell.subscribeMode((event) => {
      setActualMode(event.mode);
      callbacksRef.current.onModeChange?.(event);
    });
    const offValidation = shell.subscribeValidation((event) => callbacksRef.current.onValidation?.(event));
    setPanelSelection(shell.getPanelSelection());
    const offPanelSelection = shell.subscribePanelSelection(setPanelSelection);
    const offSidebar = shell.subscribeSidebarChange((event) => callbacksRef.current.onSidebarChange?.(event));
    const off = studio.subscribe((event) => {
      setStudioState(event.state);
      // event.state is the controller's freshly cloned snapshot; handing it to
      // the host keeps internal objects private and gives React state a new
      // reference on every change.
      if (event.type === 'modelChanged') callbacksRef.current.onChange?.(event.state.model, event.reason, studio.exportXml());
      if (event.type === 'selectionChanged') callbacksRef.current.onSelectionChange?.(event.state.selection, event.state.selectedElement);
      if (event.type === 'scopeChanged') callbacksRef.current.onScopeChange?.(event.activeScopeId, event.scopePath, event.state);
    });
    return () => { offMode(); offValidation(); offPanelSelection(); offSidebar(); off(); shell.destroy(); shellRef.current = null; };
  }, [studio, hasNativeHeader, hasNativeHeaderStart, hasNativeHeaderActions]);
  // The content render function may change each render; only slot ownership
  // changes replace the right mount. Neither case reconstructs the Shell.
  useEffect(() => {
    shellRef.current?._setRightSlot(hasNativeRight ? nativeRightSlotRef.current : props.slots?.right);
  }, [studio, hasNativeRight, props.slots?.right, hasNativeHeader, hasNativeHeaderStart, hasNativeHeaderActions]);
  useEffect(() => () => {
    if (!props.studio && ownedStudioRef.current === studio) {
      studio.destroy();
      ownedStudioRef.current = null;
    }
  }, [studio, Boolean(props.studio)]);
  // Report initial import failures after mount so host callbacks never run
  // during render.
  useEffect(() => {
    const failure = importFailureRef.current;
    if (!failure) return;
    importFailureRef.current = null;
    reportImportError(callbacksRef.current.onImportError, failure.error, failure.xml);
  }, []);
  useEffect(() => {
    if (!mountedModelSyncRef.current) {
      mountedModelSyncRef.current = true;
      if (!props.studio) return;
    }
    try {
      if (props.model && props.model !== studio.model) {
        studio.setModel(props.model);
        failedXmlRef.current = null;
      } else if (props.xml) {
        // The mount pass already reported this exact xml; retrying it would
        // only duplicate the error (StrictMode remounts every effect).
        if (props.xml === failedXmlRef.current) return;
        if (props.xml !== studio.exportXml(props.engine)) studio.importXml(props.xml, props.engine);
        failedXmlRef.current = null;
      }
    } catch (error) {
      // Keep the current model; surface the failure through the host callback.
      reportImportErrorOnce(failedXmlRef, callbacksRef.current.onImportError, error, props.xml);
    }
  }, [studio, props.model, props.xml, props.engine]);
  useEffect(() => { if (props.runtime !== undefined) shellRef.current?.setRuntime(props.runtime); }, [props.runtime]);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (props.allowedModes !== undefined) shell.setAllowedModes(props.allowedModes);
    if (props.mode) shell.setMode(props.mode);
  }, [props.allowedModes, props.mode]);
  useEffect(() => { if (props.projection) shellRef.current?.setProjection(props.projection); }, [props.projection]);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    shell.setConfig(props.config);
    setActualUi(Object.freeze({ ...shell.ui }));
  }, [props.config]);
  useEffect(() => { if (props.regions !== undefined) shellRef.current?.setRegions(props.regions); }, [props.regions]);
  useEffect(() => { if (props.theme !== undefined) shellRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!shellRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    shellRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);
  useEffect(() => { if (props.runtimeAppearance !== undefined) shellRef.current?.setRuntimeAppearance(props.runtimeAppearance); }, [props.runtimeAppearance]);
  useEffect(() => { if (props.paletteRegistry !== undefined) shellRef.current?.setPaletteRegistry(props.paletteRegistry); }, [props.paletteRegistry]);
  useEffect(() => { if (props.readOnly !== undefined) shellRef.current?.setReadOnly(Boolean(props.readOnly)); }, [props.readOnly]);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const provider = props.quickMenuProvider ? stableQuickMenuProviderRef.current : null;
    shell.rendererOptions.quickMenuProvider = provider;
    if (shell.canvas?.renderer) shell.canvas.renderer.options.quickMenuProvider = provider;
  }, [props.quickMenuProvider]);
  useEffect(() => { if (props.elementBadges !== undefined) shellRef.current?.setElementBadges(props.elementBadges); }, [props.elementBadges]);
  useEffect(() => { shellRef.current?.refreshPresentation(); }, [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver]);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (props.timeline === undefined && props.runtimeDetails === undefined && props.runtimeTraceOptions === undefined) return;
    shell.rendererOptions.timeline = props.timeline;
    shell.rendererOptions.runtimeDetails = props.runtimeDetails;
    shell.rendererOptions.runtimeTraceOptions = props.runtimeTraceOptions;
    shell.viewer?.setDisplayOptions({ timeline: props.timeline, runtimeDetails: props.runtimeDetails, runtimeTraceOptions: props.runtimeTraceOptions });
  }, [props.timeline, props.runtimeDetails, props.runtimeTraceOptions]);
  useEffect(() => {
    const prev = timeFormatSyncRef.current;
    const shell = shellRef.current;
    if (!shell || (prev && Object.is(prev.formatRuntimeTime, props.formatRuntimeTime) && Object.is(prev.runtimeTimeFormat, props.runtimeTimeFormat))) return;
    timeFormatSyncRef.current = { formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat };
    const nextFormatter = props.formatRuntimeTime ?? props.config?.viewer?.formatRuntimeTime;
    const nextFormat = props.runtimeTimeFormat ?? props.config?.viewer?.runtimeTimeFormat;
    if (shell._legacyConfig) {
      if (props.formatRuntimeTime !== undefined) shell._legacyConfig.formatRuntimeTime = props.formatRuntimeTime;
      else delete shell._legacyConfig.formatRuntimeTime;
      if (props.runtimeTimeFormat !== undefined) shell._legacyConfig.runtimeTimeFormat = props.runtimeTimeFormat;
      else delete shell._legacyConfig.runtimeTimeFormat;
    }
    shell.rendererOptions.formatRuntimeTime = nextFormatter;
    shell.rendererOptions.runtimeTimeFormat = nextFormat;
    shell.viewer?.setDisplayOptions({ formatRuntimeTime: nextFormatter ?? null, runtimeTimeFormat: nextFormat ?? null });
  }, [props.formatRuntimeTime, props.runtimeTimeFormat]);
  const renderSlot = (slot, portal, key) => {
    if (slot === undefined || slot === null || !portal) return null;
    const context = {
      studio: portal.context.studio,
      shell: portal.context.shell,
      i18n: portal.context.i18n,
      actions: portal.context.actions,
      state: studioState,
      mode: actualMode,
      ui: actualUi,
      panelSelection,
    };
    return createPortal(typeof slot === 'function' ? slot(context) : slot, portal.target, key);
  };
  return React.createElement(React.Fragment, null,
    React.createElement('div', { ref: hostRef, className: props.className, style: { width: '100%', height: '100%', minHeight: 520, ...props.style } }),
    renderSlot(props.header, headerPortal, 'bpmn-nova-header'),
    renderSlot(props.headerStart, headerStartPortal, 'bpmn-nova-header-start'),
    renderSlot(props.headerActions, headerActionsPortal, 'bpmn-nova-header-actions'),
    renderSlot(props.right, rightPortal, 'bpmn-nova-right'),
  );
});

export const BpmnDesigner = forwardRef(function BpmnDesigner(props, ref) {
  const hostRef = useRef(null);
  const instanceRef = useRef(null);
  const failedXmlRef = useRef(null);
  const localeSyncRef = useRef(null);

  useImperativeHandle(ref, () => ({
    get instance() { return instanceRef.current; },
    get model() { return instanceRef.current?.model; },
    exportXml(engine, options) { return instanceRef.current?.exportXml(engine, options) || ''; },
    fitView() { instanceRef.current?.renderer.fitView(); },
    beautify(options) { instanceRef.current?.beautify(options); },
    rerouteEdges(options) { instanceRef.current?.rerouteEdges(options); },
    validate() { return instanceRef.current?.validate() || []; },
    setTheme(theme) { return instanceRef.current?.setTheme(theme); },
    setLocale(locale, messages) { return instanceRef.current?.setLocale(locale, messages); },
    getLocale() { return instanceRef.current?.getLocale(); },
    exportSvg(options) { return instanceRef.current?.exportSvg(options); },
    openSvgExportPreview(options) { return instanceRef.current?.openSvgExportPreview(options); },
  }), []);

  useEffect(() => {
    if (!hostRef.current) return undefined;
    const resolved = resolveModel(props);
    const instance = new CoreDesigner({
      container: hostRef.current,
      model: resolved.model,
      onChange: (model, reason) => props.onChange?.(snapshotValue(model), reason, exportBpmn(model, model.engine)),
      onSelectionChange: (selection, element) => props.onSelectionChange?.(snapshotValue(selection), snapshotValue(element)),
      theme: props.theme,
      locale: props.locale,
      messages: props.messages,
      svgExport: props.svgExport,
      onThemeChange: props.onThemeChange,
    });
    instanceRef.current = instance;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    if (resolved.error) reportImportErrorOnce(failedXmlRef, props.onImportError, resolved.error, props.xml);
    requestAnimationFrame(() => instance.renderer.fitView());
    return () => {
      instance.destroy();
      instanceRef.current = null;
    };
  }, []);
  useEffect(() => { if (props.theme !== undefined) instanceRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!instanceRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    instanceRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    try {
      if (props.model && props.model !== instance.model) {
        instance.setModel(props.model);
        failedXmlRef.current = null;
      } else if (props.xml) {
        // The mount pass already reported this exact xml; retrying it would
        // only duplicate the error (StrictMode remounts every effect).
        if (props.xml === failedXmlRef.current) return;
        instance.setModel(importBpmn(props.xml, props.engine));
        failedXmlRef.current = null;
      }
    } catch (error) {
      // Keep the current model; surface the failure through the host callback.
      reportImportErrorOnce(failedXmlRef, props.onImportError, error, props.xml);
    }
  }, [props.model, props.xml]);

  useEffect(() => {
    if (props.engine && instanceRef.current && props.engine !== instanceRef.current.model.engine) {
      instanceRef.current.setEngine(props.engine);
    }
  }, [props.engine]);

  return React.createElement('div', {
    ref: hostRef,
    className: props.className,
    style: { width: '100%', height: '100%', minHeight: 320, ...props.style },
  });
});

export const BpmnViewer = forwardRef(function BpmnViewer(props, ref) {
  const hostRef = useRef(null);
  const instanceRef = useRef(null);
  const failedXmlRef = useRef(null);
  const localeSyncRef = useRef(null);
  const timeFormatSyncRef = useRef(null);
  const callbacksRef = useRef({});
  const subtitleResolverRef = useRef(props.nodeSubtitleResolver);
  subtitleResolverRef.current = props.nodeSubtitleResolver;
  const stableSubtitleResolverRef = useRef((context) => subtitleResolverRef.current?.(context));
  const edgeLabelResolverRef = useRef(props.edgeLabelResolver);
  edgeLabelResolverRef.current = props.edgeLabelResolver;
  const stableEdgeLabelResolverRef = useRef((edge, context) => edgeLabelResolverRef.current?.(edge, context));
  const decorationResolverRef = useRef(props.nodeDecorationResolver);
  decorationResolverRef.current = props.nodeDecorationResolver;
  const stableDecorationResolverRef = useRef((context) => decorationResolverRef.current?.(context));
  callbacksRef.current = {
    onTraceClick: props.onTraceClick,
    onElementClick: props.onElementClick,
    onRuntimeTraceItemClick: props.onRuntimeTraceItemClick,
    onProjectionChange: props.onProjectionChange,
    onRuntimeDetailsOpen: props.onRuntimeDetailsOpen,
    onRuntimeTransitionDetailsOpen: props.onRuntimeTransitionDetailsOpen,
    onThemeChange: props.onThemeChange,
    onImportError: props.onImportError,
  };

  useImperativeHandle(ref, () => ({
    get instance() { return instanceRef.current; },
    fitView() { instanceRef.current?.fitView(); },
    refreshPresentation() { instanceRef.current?.refreshPresentation(); },
    setElementBadges(badges) { instanceRef.current?.setElementBadges(badges); },
    setProjection(value) { instanceRef.current?.setProjection(value); },
    setRuntime(value) { instanceRef.current?.setRuntime(value); },
    setDisplayOptions(value) { instanceRef.current?.setDisplayOptions(value); },
    setTheme(value) { return instanceRef.current?.setTheme(value); },
    setLocale(locale, messages) { return instanceRef.current?.setLocale(locale, messages); },
    getLocale() { return instanceRef.current?.getLocale(); },
    exportSvg(options) { return instanceRef.current?.exportSvg(options); },
    openSvgExportPreview(options) { return instanceRef.current?.openSvgExportPreview(options); },
  }), []);

  useEffect(() => {
    if (!hostRef.current) return undefined;
    const resolved = resolveModel(props);
    const instance = new CoreViewer({
      container: hostRef.current,
      model: resolved.model,
      runtime: props.runtime,
      projection: props.projection,
      responsive: props.responsive,
      runtimeTraceOptions: props.runtimeTraceOptions,
      timeline: props.timeline,
      runtimeDetails: props.runtimeDetails,
      formatRuntimeTime: props.formatRuntimeTime,
      runtimeTimeFormat: props.runtimeTimeFormat,
      iconRegistry: props.iconRegistry,
      nodeRenderers: props.nodeRenderers,
      nodeRenderer: props.nodeRenderer,
      nodeSubtitleResolver: stableSubtitleResolverRef.current,
      edgeLabelResolver: stableEdgeLabelResolverRef.current,
      nodeDecorationResolver: stableDecorationResolverRef.current,
      elementBadges: props.elementBadges,
      runtimePresenter: props.runtimePresenter,
      runtimeTraceProjector: props.runtimeTraceProjector,
      runtimeAssetResolver: props.runtimeAssetResolver,
      runtimeTimelineRenderer: props.runtimeTimelineRenderer,
      onRuntimeTraceItemClick: (payload) => callbacksRef.current.onRuntimeTraceItemClick?.(payload),
      onProjectionChange: (payload) => callbacksRef.current.onProjectionChange?.(payload),
      runtimeDetailsRenderer: props.runtimeDetailsRenderer,
      onRuntimeDetailsOpen: (payload) => callbacksRef.current.onRuntimeDetailsOpen?.(payload),
      runtimeTransitionDetailsRenderer: props.runtimeTransitionDetailsRenderer,
      onRuntimeTransitionDetailsOpen: (payload) => callbacksRef.current.onRuntimeTransitionDetailsOpen?.(payload),
      onElementClick: (payload) => callbacksRef.current.onElementClick?.(payload),
      onTraceClick: (payload) => callbacksRef.current.onTraceClick?.(payload),
      theme: props.theme,
      locale: props.locale,
      messages: props.messages,
      runtimeAppearance: props.runtimeAppearance,
      svgExport: props.svgExport,
      onThemeChange: (state) => callbacksRef.current.onThemeChange?.(state),
    });
    instanceRef.current = instance;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    timeFormatSyncRef.current = { formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat };
    if (resolved.error) reportImportErrorOnce(failedXmlRef, callbacksRef.current.onImportError, resolved.error, props.xml);
    requestAnimationFrame(() => instance.fitView());
    return () => {
      instance.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => { if (instanceRef.current && props.runtime !== undefined) instanceRef.current.setRuntime(props.runtime); }, [props.runtime]);
  useEffect(() => { if (instanceRef.current && props.projection) instanceRef.current.setProjection(props.projection); }, [props.projection]);
  useEffect(() => { if (props.theme !== undefined) instanceRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!instanceRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    instanceRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);
  useEffect(() => { if (props.runtimeAppearance !== undefined) instanceRef.current?.setRuntimeAppearance(props.runtimeAppearance); }, [props.runtimeAppearance]);
  useEffect(() => { if (props.elementBadges !== undefined) instanceRef.current?.setElementBadges(props.elementBadges); }, [props.elementBadges]);
  useEffect(() => { instanceRef.current?.refreshPresentation(); }, [props.nodeSubtitleResolver, props.edgeLabelResolver, props.nodeDecorationResolver]);
  useEffect(() => { instanceRef.current?.setDisplayOptions({ timeline: props.timeline, runtimeDetails: props.runtimeDetails, runtimeTraceOptions: props.runtimeTraceOptions, runtimeAssetResolver: props.runtimeAssetResolver }); }, [props.timeline, props.runtimeDetails, props.runtimeTraceOptions, props.runtimeAssetResolver]);
  useEffect(() => {
    const prev = timeFormatSyncRef.current;
    if (!instanceRef.current || (prev && Object.is(prev.formatRuntimeTime, props.formatRuntimeTime) && Object.is(prev.runtimeTimeFormat, props.runtimeTimeFormat))) return;
    timeFormatSyncRef.current = { formatRuntimeTime: props.formatRuntimeTime, runtimeTimeFormat: props.runtimeTimeFormat };
    instanceRef.current.setDisplayOptions({
      formatRuntimeTime: props.formatRuntimeTime ?? null,
      runtimeTimeFormat: props.runtimeTimeFormat ?? null,
    });
  }, [props.formatRuntimeTime, props.runtimeTimeFormat]);
  useEffect(() => {
    if (!instanceRef.current) return;
    try {
      if (props.model) {
        instanceRef.current.setModel(props.model);
        failedXmlRef.current = null;
      } else if (props.xml) {
        // The mount pass already reported this exact xml; retrying it would
        // only duplicate the error (StrictMode remounts every effect).
        if (props.xml === failedXmlRef.current) return;
        instanceRef.current.setModel(importBpmn(props.xml, props.engine));
        failedXmlRef.current = null;
      }
    } catch (error) {
      // Keep the current model; surface the failure through the host callback.
      reportImportErrorOnce(failedXmlRef, callbacksRef.current.onImportError, error, props.xml);
    }
  }, [props.model, props.xml]);

  return React.createElement('div', {
    ref: hostRef,
    className: props.className,
    style: { width: '100%', height: '100%', minHeight: 260, ...props.style },
  });
});

// Properties Panel -----------------------------------------------------------
import { createRoot } from 'react-dom/client';
import { createDefaultPropertiesRegistry, PropertiesPanel as CorePropertiesPanel } from '../../properties/src/index.js';

export function createReactPropertyComponent(Component) {
  return ({ container, entry, context, value, commit }) => {
    const root = createRoot(container);
    root.render(React.createElement(Component, { entry, context, value, onChange: commit }));
    return () => root.unmount();
  };
}

export const BpmnPropertiesPanel = forwardRef(function BpmnPropertiesPanel(props, ref) {
  const hostRef = useRef(null);
  const panelRef = useRef(null);
  const registryRef = useRef(null);
  const localeSyncRef = useRef(null);

  useImperativeHandle(ref, () => ({
    get panel() { return panelRef.current; },
    get registry() { return registryRef.current; },
    render() { panelRef.current?.render(); },
    setTheme(theme) { return panelRef.current?.setTheme(theme); },
    setLocale(locale, messages) { return panelRef.current?.setLocale(locale, messages); },
    getLocale() { return panelRef.current?.getLocale(); },
  }), []);

  useEffect(() => {
    const designer = props.studio || props.designer;
    if (!hostRef.current || !designer) return undefined;
    const registry = props.registry || createDefaultPropertiesRegistry({
      studio: designer,
      dataProviders: props.dataProviders || {},
    });
    for (const provider of props.providers || []) registry.registerProvider(provider.priority ?? 500, provider);
    for (const [name, Component] of Object.entries(props.components || {})) registry.registerComponent(name, createReactPropertyComponent(Component));
    const panel = new CorePropertiesPanel({ container: hostRef.current, registry, studio: designer, theme: props.theme, onThemeChange: props.onThemeChange, locale: props.locale, messages: props.messages });
    registryRef.current = registry;
    panelRef.current = panel;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    panel.render();
    return () => {
      panel.destroy();
      panelRef.current = null;
      registryRef.current = null;
    };
  }, [props.studio, props.designer, props.registry]);
  useEffect(() => { if (props.theme !== undefined) panelRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => {
    const prev = localeSyncRef.current;
    if (!panelRef.current || (prev && Object.is(prev.locale, props.locale) && Object.is(prev.messages, props.messages))) return;
    localeSyncRef.current = { locale: props.locale, messages: props.messages };
    panelRef.current.setLocale(props.locale, props.messages);
  }, [props.locale, props.messages]);

  return React.createElement('div', {
    ref: hostRef,
    className: props.className,
    style: { width: '100%', height: '100%', overflow: 'auto', ...props.style },
  });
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
  const ownedRef = useRef(null);
  const failureRef = useRef(null);
  const onImportErrorRef = useRef(options.onImportError);
  onImportErrorRef.current = options.onImportError;
  if (!options.controller && !ownedRef.current) {
    const created = createInitialFlowTreeController(options);
    ownedRef.current = created.controller;
    if (created.error) failureRef.current = { error: created.error, xml: options.xml };
  }
  const controller = options.controller || ownedRef.current;
  const [state, setState] = useState(() => controller.getState());
  useEffect(() => controller.subscribe((event) => setState(event.state)), [controller]);
  useEffect(() => () => { if (!options.controller) ownedRef.current?.destroy(); }, [controller]);
  useEffect(() => {
    if (!failureRef.current) return;
    const { error, xml } = failureRef.current;
    failureRef.current = null;
    reportImportError(onImportErrorRef.current, error, xml);
  }, []);
  return { controller, state, commands: controller.commands };
}

export const FlowTreeCanvas = forwardRef(function FlowTreeCanvas(props, ref) {
  const hostRef = useRef(null);
  const instanceRef = useRef(null);
  const summaryResolverRef = useRef(props.nodeSummaryResolver);
  summaryResolverRef.current = props.nodeSummaryResolver;
  const stableSummaryResolverRef = useRef((context) => summaryResolverRef.current?.(context));
  useImperativeHandle(ref, () => ({
    get instance() { return instanceRef.current; },
    fitView(padding) { instanceRef.current?.fitView(padding); },
    actualSize() { instanceRef.current?.actualSize(); },
    zoomIn() { instanceRef.current?.zoomIn(); },
    zoomOut() { instanceRef.current?.zoomOut(); },
    revealNode(id) { return instanceRef.current?.revealNode(id) ?? false; },
    render() { instanceRef.current?.render(); },
    setTheme(theme) { return instanceRef.current?.setTheme(theme); },
    setLocale(locale, messages) { return instanceRef.current?.setLocale(locale, messages); },
    exportSvg(options) { return instanceRef.current?.exportSvg(options); },
    openSvgExportPreview(options) { return instanceRef.current?.openSvgExportPreview(options); },
  }), []);

  useEffect(() => {
    if (!hostRef.current || !props.controller) return undefined;
    const instance = new CoreFlowTreeCanvas({
      container: hostRef.current,
      controller: props.controller,
      mode: props.mode,
      runtime: props.runtime,
      runtimeAppearance: props.runtimeAppearance,
      runtimeAssetResolver: props.runtimeAssetResolver,
      formatRuntimeTime: props.formatRuntimeTime,
      runtimeTimeFormat: props.runtimeTimeFormat,
      nodeSummaryResolver: props.nodeSummaryResolver ? stableSummaryResolverRef.current : null,
      nodeCardRenderer: props.nodeCardRenderer,
      iconRegistry: props.iconRegistry,
      theme: props.theme,
      onThemeChange: props.onThemeChange,
      onNodeClick: props.onNodeClick,
      onViewportChange: props.onViewportChange,
      locale: props.locale,
      messages: props.messages,
    });
    instanceRef.current = instance;
    return () => { instance.destroy(); instanceRef.current = null; };
  }, [props.controller]);

  useEffect(() => { if (props.mode !== undefined) instanceRef.current?.setMode(props.mode); }, [props.mode]);
  useEffect(() => { if (props.runtime !== undefined) instanceRef.current?.setRuntime(props.runtime); }, [props.runtime]);
  useEffect(() => {
    if (!instanceRef.current) return;
    instanceRef.current.nodeSummaryResolver = props.nodeSummaryResolver ? stableSummaryResolverRef.current : null;
    instanceRef.current.render();
  }, [props.nodeSummaryResolver]);
  useEffect(() => { if (props.theme !== undefined) instanceRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => { if (props.locale !== undefined || props.messages !== undefined) instanceRef.current?.setLocale(props.locale, props.messages); }, [props.locale, props.messages]);

  return React.createElement('div', {
    ref: hostRef,
    className: props.className,
    style: { width: '100%', height: '100%', minHeight: 360, ...props.style },
  });
});

export const FlowTreePropertiesPanel = forwardRef(function FlowTreePropertiesPanel(props, ref) {
  const hostRef = useRef(null);
  const panelRef = useRef(null);
  useImperativeHandle(ref, () => ({
    get panel() { return panelRef.current; },
    render() { panelRef.current?.render(); },
    setDataProviders(providers) { panelRef.current?.setDataProviders(providers); },
    setTheme(theme) { return panelRef.current?.setTheme(theme); },
    setLocale(locale, messages) { return panelRef.current?.setLocale(locale, messages); },
  }), []);

  useEffect(() => {
    if (!hostRef.current || !props.controller) return undefined;
    const panel = new CoreFlowTreePropertiesPanel({
      container: hostRef.current,
      controller: props.controller,
      dataProviders: props.dataProviders,
      nodePanels: props.nodePanels,
      iconRegistry: props.iconRegistry,
      theme: props.theme,
      onThemeChange: props.onThemeChange,
      locale: props.locale,
      messages: props.messages,
    });
    panelRef.current = panel;
    return () => { panel.destroy(); panelRef.current = null; };
  }, [props.controller]);

  useEffect(() => { if (props.dataProviders !== undefined) panelRef.current?.setDataProviders(props.dataProviders); }, [props.dataProviders]);
  useEffect(() => { if (props.theme !== undefined) panelRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => { if (props.locale !== undefined || props.messages !== undefined) panelRef.current?.setLocale(props.locale, props.messages); }, [props.locale, props.messages]);

  return React.createElement('div', {
    ref: hostRef,
    className: props.className,
    style: { width: '100%', height: '100%', overflow: 'auto', ...props.style },
  });
});

export const FlowTreeStudio = forwardRef(function FlowTreeStudio(props, ref) {
  const hostRef = useRef(null);
  const ownedRef = useRef(null);
  const shellRef = useRef(null);
  const callbacksRef = useRef(props);
  callbacksRef.current = props;
  const summaryResolverRef = useRef(props.nodeSummaryResolver);
  summaryResolverRef.current = props.nodeSummaryResolver;
  const stableSummaryResolverRef = useRef((context) => summaryResolverRef.current?.(context));
  const [headerPortal, setHeaderPortal] = useState(null);
  const [headerStartPortal, setHeaderStartPortal] = useState(null);
  const [headerActionsPortal, setHeaderActionsPortal] = useState(null);
  const [rightPortal, setRightPortal] = useState(null);

  if (!props.controller && !ownedRef.current) {
    ownedRef.current = createInitialFlowTreeController(props).controller;
  }
  const controller = props.controller || ownedRef.current;
  const [state, setState] = useState(() => controller.getState());
  const [panelSelection, setPanelSelection] = useState(() => ({ selection: controller.selection, selectedNode: controller.getSelectedNode() }));

  useImperativeHandle(ref, () => ({
    controller,
    get shell() { return shellRef.current; },
    get actions() { return shellRef.current?.actions || null; },
    getMode: () => shellRef.current?.getMode(),
    setMode: (mode) => shellRef.current?.setMode(mode) || false,
    getView: () => shellRef.current?.getView(),
    setView: (view) => shellRef.current?.setView(view) || false,
    validate: () => shellRef.current?.validate() || null,
    compileToBpmn: (options) => controller.compileToBpmn(options),
    exportXml: (engine, options) => shellRef.current?.exportXml(engine, options) ?? controller.exportXml(engine, options),
    importXml: (xml, engine, options) => shellRef.current?.importXml(xml, engine, options),
    exportJson: () => controller.toJSON(),
    importJson: (json) => controller.fromJSON(json),
    exportSvg: (options) => shellRef.current?.exportSvg(options),
    openSvgExportPreview: (options) => shellRef.current?.openSvgExportPreview(options),
    openXmlPreview: () => shellRef.current?.openXmlPreview(),
    fitView: () => shellRef.current?.fitView(),
    revealNode: (id) => shellRef.current?.revealNode(id) ?? false,
    refresh: () => shellRef.current?.refresh(),
    setSidebarCollapsed: (collapsed) => shellRef.current?.setSidebarCollapsed(collapsed) ?? false,
    setTheme: (theme) => shellRef.current?.setTheme(theme),
    setLocale: (locale, messages) => shellRef.current?.setLocale(locale, messages) || controller.setLocale(locale, messages),
    getLocale: () => shellRef.current?.getLocale() || controller.getLocale(),
  }), [controller]);

  const hasHeader = props.header !== undefined && props.header !== null;
  const hasHeaderStart = props.headerStart !== undefined && props.headerStart !== null;
  const hasHeaderActions = props.headerActions !== undefined && props.headerActions !== null;
  const hasRight = props.right !== undefined && props.right !== null;

  useEffect(() => {
    if (!hostRef.current) return undefined;
    const makeSlot = (setter) => (context) => {
      const portal = { target: context.container, context };
      setter(portal);
      return () => setter((cur) => cur === portal ? null : cur);
    };
    const slots = {
      ...(props.slots || {}),
      ...(hasHeader ? { header: makeSlot(setHeaderPortal) } : {}),
      ...(hasHeaderStart ? { headerStart: makeSlot(setHeaderStartPortal) } : {}),
      ...(hasHeaderActions ? { headerActions: makeSlot(setHeaderActionsPortal) } : {}),
      ...(hasRight ? { right: makeSlot(setRightPortal) } : {}),
    };
    const shell = new CoreFlowTreeShell({
      container: hostRef.current,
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
      nodeSummaryResolver: props.nodeSummaryResolver ? stableSummaryResolverRef.current : null,
      nodeCardRenderer: props.nodeCardRenderer,
      slots,
      regions: props.regions,
      rightWidth: props.rightWidth,
      rightCollapsed: props.rightCollapsed,
      iconRegistry: props.iconRegistry,
      theme: props.theme,
      onThemeChange: (s) => callbacksRef.current.onThemeChange?.(s),
      onModeChange: (e) => callbacksRef.current.onModeChange?.(e),
      onValidation: (r) => callbacksRef.current.onValidation?.(r),
      onImportError: (err, raw) => callbacksRef.current.onImportError?.(err, raw),
      locale: props.locale,
      messages: props.messages,
    });
    shellRef.current = shell;
    const offSub = controller.subscribe((event) => {
      setState(event.state);
      if (event.type === 'documentChanged') {
        callbacksRef.current.onChange?.({
          document: event.state.document,
          reason: event.reason,
          exportXml: (engine, options) => shell.exportXml(engine, options),
        });
      }
      if (event.type === 'selectionChanged') {
        callbacksRef.current.onSelectionChange?.(event.state.selection, event.state.selectedNode);
      }
    });
    const offPanelSel = shell.subscribePanelSelection((snap) => setPanelSelection(snap));
    return () => {
      offPanelSel();
      offSub();
      shell.destroy();
      shellRef.current = null;
    };
  }, [controller, hasHeader, hasHeaderStart, hasHeaderActions, hasRight]);

  useEffect(() => () => { if (!props.controller) ownedRef.current?.destroy(); }, [controller]);
  useEffect(() => { if (props.mode !== undefined) shellRef.current?.setMode(props.mode); }, [props.mode]);
  useEffect(() => { if (props.view !== undefined) shellRef.current?.setView(props.view); }, [props.view]);
  useEffect(() => { if (props.runtime !== undefined) shellRef.current?.setRuntime(props.runtime); }, [props.runtime]);
  useEffect(() => { if (props.dataProviders !== undefined) shellRef.current?.setDataProviders(props.dataProviders); }, [props.dataProviders]);
  useEffect(() => { if (props.allowedNodeTypes !== undefined) controller.setAllowedNodeTypes(props.allowedNodeTypes); }, [controller, props.allowedNodeTypes]);
  useEffect(() => {
    if (props.compileOptions === undefined) return;
    controller.setCompileOptions(props.compileOptions);
    if (shellRef.current) {
      shellRef.current.compileOptions = props.compileOptions && typeof props.compileOptions === 'object' ? { ...props.compileOptions } : null;
    }
  }, [controller, props.compileOptions]);
  useEffect(() => { if (props.validator !== undefined) controller.setValidator(props.validator); }, [controller, props.validator]);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const nextResolver = props.nodeSummaryResolver ? stableSummaryResolverRef.current : null;
    shell.nodeSummaryResolver = nextResolver;
    if (shell._canvas) shell._canvas.nodeSummaryResolver = nextResolver;
    shell.refresh();
  }, [props.nodeSummaryResolver]);
  useEffect(() => { if (props.theme !== undefined) shellRef.current?.setTheme(props.theme); }, [props.theme]);
  useEffect(() => { if (props.locale !== undefined || props.messages !== undefined) shellRef.current?.setLocale(props.locale, props.messages); }, [props.locale, props.messages]);

  const renderSlot = (prop, portal) => {
    if (!portal?.target) return null;
    const slotContext = { ...portal.context, state, panelSelection };
    const content = typeof prop === 'function' ? prop(slotContext) : prop;
    return createPortal(content, portal.target);
  };

  return React.createElement(
    React.Fragment,
    null,
    React.createElement('div', {
      ref: hostRef,
      className: props.className,
      style: { width: '100%', height: '100%', minHeight: 540, ...props.style },
    }),
    renderSlot(props.header, headerPortal),
    renderSlot(props.headerStart, headerStartPortal),
    renderSlot(props.headerActions, headerActionsPortal),
    renderSlot(props.right, rightPortal),
  );
});
