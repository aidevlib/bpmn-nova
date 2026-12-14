export type NovaLocale = 'zh-CN' | 'en-US' | (string & {})

export type NovaMessageFormatter<P = Record<string, any>> = (params: P) => string
export type NovaMessageValue<P = Record<string, any>> = string | NovaMessageFormatter<P>

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (...args: any[]) => any
    ? string | T[K]
    : T[K] extends Record<string, unknown>
      ? DeepPartial<T[K]>
      : T[K]
}

export interface NovaMessages {
  common: {
    listSeparator: string
    issueSeparator: string
  }
  elementTypes: {
    startEvent: string
    messageStartEvent: string
    timerStartEvent: string
    conditionalStartEvent: string
    signalStartEvent: string
    errorStartEvent: string
    escalationStartEvent: string
    compensationStartEvent: string
    intermediateCatchEvent: string
    messageIntermediateCatchEvent: string
    timerIntermediateCatchEvent: string
    conditionalIntermediateCatchEvent: string
    signalIntermediateCatchEvent: string
    linkIntermediateCatchEvent: string
    intermediateThrowEvent: string
    messageIntermediateThrowEvent: string
    escalationIntermediateThrowEvent: string
    signalIntermediateThrowEvent: string
    linkIntermediateThrowEvent: string
    compensationIntermediateThrowEvent: string
    timerBoundaryEvent: string
    messageBoundaryEvent: string
    errorBoundaryEvent: string
    escalationBoundaryEvent: string
    signalBoundaryEvent: string
    conditionalBoundaryEvent: string
    compensationBoundaryEvent: string
    endEvent: string
    messageEndEvent: string
    errorEndEvent: string
    escalationEndEvent: string
    cancelEndEvent: string
    compensationEndEvent: string
    signalEndEvent: string
    terminateEndEvent: string
    task: string
    userTask: string
    manualTask: string
    serviceTask: string
    scriptTask: string
    businessRuleTask: string
    sendTask: string
    receiveTask: string
    callActivity: string
    subProcess: string
    eventSubProcess: string
    transaction: string
    adHocSubProcess: string
    exclusiveGateway: string
    parallelGateway: string
    inclusiveGateway: string
    eventBasedGateway: string
    complexGateway: string
    dataObjectReference: string
    dataStoreReference: string
    textAnnotation: string
    group: string
    participant: string
    lane: string
    generic: string
    parallelDiverging: string
    parallelConverging: string
    starterTask: string
  }
  edgeTypes: {
    sequenceFlow: string
    messageFlow: string
    association: string
  }
  actions: {
    submit: string
    approve: string
    reject: string
    return: string
    'add-sign': string
    transfer: string
    delegate: string
    withdraw: string
    comment: string
    skip: string
    cancel: string
    default: string
  }
  shell: {
    modeAria: string
    modes: { design: string; viewer: string; instance: string }
    modeSwitchTo: NovaMessageValue<{ label: string }>
    projectionAria: string
    projections: { approval: string; standard: string; compact: string }
    tools: {
      undo: string
      redo: string
      beautify: string
      beautifyTitle: string
      beautifyStrategyTitle: string
      beautifyMenuTitle: string
      validate: string
      validateTitle: string
      import: string
      importTitle: string
      export: string
      exportTitle: string
      exportSvg: string
      exportSvgHint: string
      exportBpmn: string
      exportBpmnHint: string
    }
    density: { compact: string; balanced: string; spacious: string }
    beautifyActions: {
      horizontal: string
      horizontalHint: string
      vertical: string
      verticalHint: string
      routing: string
      routingHint: string
      smooth: string
      smoothHint: string
    }
    canvasHead: {
      editingMode: string
      readOnlyMode: string
      back: string
      backToParent: NovaMessageValue<{ name: string }>
      scopeNavAria: string
      backToScope: NovaMessageValue<{ name: string }>
    }
    viewport: {
      zoomOut: string
      zoomIn: string
      actualSize: string
      fitView: string
    }
    sidebar: {
      toggle: NovaMessageValue<{ collapsed: boolean; side: 'left' | 'right' }>
    }
    status: {
      ready: string
      graphSummary: NovaMessageValue<{ nodes: number; edges: number }>
      viewerReadonly: string
      traceTimeline: string
      traceStandard: string
      traceApproval: string
      importedBpmn: string
      importFailed: NovaMessageValue<{ message: string }>
      exportedBpmn: string
      exportedSvg: NovaMessageValue<{ filename: string }>
      validationPassed: string
      validationSummary: NovaMessageValue<{ summary: string }>
      errorCount: NovaMessageValue<{ count: number }>
      warningCount: NovaMessageValue<{ count: number }>
    }
    errors: {
      svgExportUnsupported: string
    }
    exportSvgPreviewTitle: NovaMessageValue<{ label: string }>
    readonlyDetails: {
      edgeFallbackTitle: string
      traceBadge: string
      readonlyBadge: string
      currentStatus: string
      participants: string
      round: string
      roundValue: NovaMessageValue<{ round: number }>
      latestAction: string
      elementType: string
      bpmnType: string
      name: string
      elementId: string
      source: string
      target: string
      condition: string
      processName: string
      engine: string
      nodeCount: string
      edgeCount: string
    }
  }
  palette: {
    groups: {
      favorites: string
      startEvents: string
      intermediateEvents: string
      boundaryEvents: string
      endEvents: string
      tasks: string
      activities: string
      gateways: string
      data: string
      artifacts: string
      collaboration: string
    }
    parallelDivergingDesc: string
    parallelConvergingDesc: string
    starterTaskDesc: string
    starterTaskDisabled: string
    starterStartBundle: string
    starterStartBundleDesc: string
    itemUnavailable: string
    readOnlyUnavailable: string
  }
  contextMenu: {
    ariaLabel: string
    groups: { align: string; distribute: string; pointer: string }
    actions: {
      canvasFit: string
      canvasBeautify: string
      canvasReroute: string
      pointerSelect: string
      pointerMarquee: string
      pointerPan: string
      nodeQuickAdd: string
      nodeConnect: string
      nodeDuplicate: string
      nodeEnterScope: string
      nodeUngroup: string
      nodeDelete: string
      edgeInsertNode: string
      edgeRename: string
      edgeResetRoute: string
      edgeLocateSource: string
      edgeLocateTarget: string
      edgeDelete: string
      alignLeft: string
      alignCenterX: string
      alignRight: string
      alignTop: string
      alignCenterY: string
      alignBottom: string
      selectionGroup: string
      distributeHorizontal: string
      distributeVertical: string
      selectionLayout: string
      selectionReroute: string
      selectionFit: string
      selectionDelete: string
    }
  }
  canvas: {
    pointerToolbarAria: string
    pointerModes: {
      select: string
      selectTitle: string
      marquee: string
      marqueeTitle: string
      pan: string
      panTitle: string
    }
    selectionToolbarAria: string
    selectionActions: {
      group: string
      align: string
      distribute: string
      layout: string
      reroute: string
      fit: string
    }
    emptySubProcessTitle: string
    emptySubProcessHint: string
    edgePlaceholder: string
    edgeInputPlaceholder: string
    edgeInsertNode: string
    activityMarkers: {
      loop: string
      multiInstanceParallel: string
      multiInstanceSequential: string
      compensation: string
      subProcess: string
      adHoc: string
    }
    ports: {
      connectToNode: string
      createConnection: string
      incomingPort: string
    }
    resizeLaneDivider: string
    nodeActions: {
      enterSubProcess: string
      quickAdd: string
      cancelConnect: string
      connectExisting: string
      ungroup: string
      deleteNode: string
    }
    connectHint: string
    quickMenu: {
      title: string
      subtitle: string
      insertTitle: string
      insertSubtitle: string
      close: string
      searchPlaceholder: string
    }
    gatewayRoleBadge: { diverging: string; converging: string; ambiguous: string }
    gatewayRoleStatus: { valid: string; incomplete: string; conflict: string; ambiguous: string }
    gatewayRoleTitle: NovaMessageValue<{ role: string; status: string }>
    runtimeTransitionAria: NovaMessageValue<{ label: string }>
    runtimeTransitionAriaWithOperator: NovaMessageValue<{ label: string; operator: string }>
    viewRuntimeDetailsAria: NovaMessageValue<{ name: string; status: string }>
    defaultAnnotationCaption: string
    defaultGroupCaption: string
    defaultSubtitles: {
      starterTask: string
      userTask: string
      serviceTask: string
      callActivity: string
      receiveTask: string
      manualTask: string
      subProcess: string
      eventSubProcess: string
      transaction: string
    }
  }
  modeling: {
    nodeLimitExceeded: NovaMessageValue<{ max: number; label: string; nodeType?: string }>
    nodeLimitReached: NovaMessageValue<{ label: string; nodeType?: string }>
    branchName: NovaMessageValue<{ index: number }>
    defaultGroupCategory: string
    defaultProcessName: string
    defaultAnnotationText: string
  }
  validation: {
    missingStartEvent: string
    missingEndEvent: string
    invalidSubProcessScope: string
    edgeMissingNode: string
    edgeCrossScope: string
    sequenceFlowSelfLoop: string
    serviceTaskMissingImpl: NovaMessageValue<{ name: string }>
    userTaskMissingAssignee: NovaMessageValue<{ name: string }>
    starterMissingStartConnection: NovaMessageValue<{ name: string }>
    boundaryMissingTarget: NovaMessageValue<{ name: string }>
    gatewayNeedsTwoOutgoing: NovaMessageValue<{ name: string }>
    gatewayBranchNeedsName: NovaMessageValue<{ name: string }>
    timerMissingExpression: NovaMessageValue<{ name: string }>
    nodeIssue: NovaMessageValue<{ name: string; message: string }>
    parallelGateway: {
      convergingMinIncoming: string
      convergingSingleOutgoing: string
      divergingSingleIncoming: string
      divergingMinOutgoing: string
      mixedNotAllowed: string
      ambiguousTopology: string
      noConditionAllowed: string
      noDefaultAllowed: string
    }
    import: {
      xmlParseFailed: NovaMessageValue<{ detail: string }>
      missingProcessElement: string
    }
  }
  properties: {
    empty: string
    profileAria: string
    profiles: { business: string; developer: string }
    header: {
      none: string
      multiSelected: NovaMessageValue<{ count: number }>
      process: string
      association: string
      sequenceFlow: string
      unnamedElement: string
    }
    multiSummary: {
      title: string
      description: string
      fitSelection: string
      kinds: { task: string; event: string; gateway: string; container: string; boundary: string; other: string }
    }
    controls: {
      selectLabel: string
      selectPlaceholder: string
      selectEmpty: string
      selectAria: NovaMessageValue<{ label: string; value: string }>
      switchOn: string
      switchOff: string
      defaultAction: string
      tagsHint: string
      smartSelectPlaceholder: string
      nodeFallbackType: string
      locateNodeAria: NovaMessageValue<{ label: string }>
      emptyNodeList: string
      unconnected: string
      emptyFlowList: string
      removeRow: string
      emptyTable: string
      addRow: NovaMessageValue<{ label: string }>
      defaultRowLabel: string
    }
    branchList: {
      title: NovaMessageValue<{ index: number }>
      locate: string
      nameLabel: string
      namePlaceholder: string
      conditionLabel: string
      defaultFlow: string
      targetLabel: string
      empty: string
    }
    validators: {
      idRequired: string
      idInvalid: string
      idDuplicate: string
    }
    bpmn: Record<string, NovaMessageValue<any>>
    engine: Record<string, string>
  }
  runtime: {
    status: {
      idle: string
      active: string
      completed: string
      failed: string
      cancelled: string
      skipped: string
      rejected: string
      returned: string
      reentry: string
      countersign: NovaMessageValue<{ completed: number; total: number }>
      sequentialCountersign: NovaMessageValue<{ completed: number; total: number }>
      orSign: NovaMessageValue<{ completed: number; total: number }>
      multiApproval: NovaMessageValue<{ completed: number; total: number }>
      activeVisits: NovaMessageValue<{ active: number }>
      activeVisitsOfTotal: NovaMessageValue<{ active: number; total: number }>
    }
    summary: {
      pendingAssignee: string
      pendingClaim: NovaMessageValue<{ value: string }>
      branchSkipped: string
      notVisited: string
      notReachedYet: string
      automatedActive: string
      automatedCompleted: string
      automatedFailed: string
      automatedWaiting: string
    }
    transitions: {
      reject: string
      return: string
      skip: string
      forward: string
      rejectPrefix: string
      returnPrefix: string
      skipPrefix: string
      forwardPrefix: string
      rejectTo: NovaMessageValue<{ target: string }>
      returnTo: NovaMessageValue<{ target: string }>
      skipTo: NovaMessageValue<{ target: string }>
      forwardTo: NovaMessageValue<{ target: string }>
    }
    action: {
      imageCount: NovaMessageValue<{ count: number }>
      fileCount: NovaMessageValue<{ count: number }>
    }
    diagnostics: {
      duplicateActivityId: string
      visitElementMismatch: string
      invalidTime: string
      naiveTime: string
      unknownElement: string
      duplicateActionId: string
      unknownActivity: string
      actionIdentityMismatch: string
      actionInvalidTime: string
      actionNaiveTime: string
      actionMissingTime: string
      duplicateTransitionId: string
      transitionUnknownActivity: string
      transitionUnknownAction: string
      transitionUnknownSource: string
      transitionUnknownTarget: string
      transitionInvalidTime: string
      transitionNaiveTime: string
      duplicateEdgeVisitId: string
      unknownEdge: string
      invalidationWorkItemId: string
      invalidationUnknownElement: string
      invalidationFieldConflict: string
      elementInvalidationConcurrentVisits: string
      unknownSupersededVisit: string
      concurrentVisits: string
      ambiguousVisitOrder: string
    }
    invalidationIssues: {
      missingEndpoints: string
      crossScope: string
      multipleCandidatePaths: string
      pathNotFound: string
    }
    trace: {
      predictedSummary: string
      parallelGroupDefault: string
      missingElementWarning: NovaMessageValue<{ elementId: string }>
    }
  }
  viewer: {
    outcomes: { approved: string; rejected: string; returned: string; submitted: string; pending: string }
    details: {
      ariaLabel: NovaMessageValue<{ name: string }>
      fallbackNodeName: string
      fallbackTitle: string
      roundLabel: NovaMessageValue<{ round: number }>
      roundHistorical: NovaMessageValue<{ round: number }>
      traceSubtitle: string
      closeLabel: string
      approvalModeAll: string
      approvalModeAllSequential: string
      approvalModeAny: string
      approvalModeMulti: string
      systemActor: string
      targets: NovaMessageValue<{ names: string }>
      targetElement: NovaMessageValue<{ id: string }>
      rejectedTo: NovaMessageValue<{ target: string }>
      returnedTo: NovaMessageValue<{ target: string }>
    }
    transitionDetails: {
      rejectRecord: string
      returnRecord: string
      rejectRecordAria: NovaMessageValue<{ source: string }>
      returnRecordAria: NovaMessageValue<{ source: string }>
      fallbackNodeName: string
      fallbackTitle: string
      rejectedBadge: string
      returnedBadge: string
      closeRejectDetails: string
      closeReturnDetails: string
      unknownOperator: string
      rejectedTo: NovaMessageValue<{ target: string }>
      returnedTo: NovaMessageValue<{ target: string }>
      locateSource: string
      locateTarget: string
    }
    assets: {
      unavailable: string
      imageLoading: string
      imagePreviewAria: NovaMessageValue<{ name: string }>
      closeImagePreview: string
      previewImageAria: NovaMessageValue<{ name: string }>
      imageUnavailable: string
      fileUnavailable: string
      downloadFileAria: NovaMessageValue<{ name: string }>
      preparingDownload: string
      download: string
      unsupportedContent: NovaMessageValue<{ type: string }>
    }
  }
  timeline: {
    defaultTitle: string
    defaultDescription: string
    ariaLabel: NovaMessageValue<{ title: string }>
    fallbackProcessName: string
    empty: string
    round: NovaMessageValue<{ round: number }>
    results: { approved: string; rejected: string; returned: string; submitted: string; pending: string }
    participantsToggle: NovaMessageValue<{ count: number }>
    earlierActions: NovaMessageValue<{ count: number }>
    targets: NovaMessageValue<{ names: string }>
    parallelCompleted: NovaMessageValue<{ completed: number; total: number }>
    parallelSvgHeader: NovaMessageValue<{ label: string; completed: number; total: number }>
    itemAria: NovaMessageValue<{ name: string; status: string; summary?: string; comment?: string }>
  }
  exportSvg: {
    defaultLabels: {
      design: string
      viewer: string
      instance: string
      timeline: string
      approval: string
      standard: string
    }
    preview: {
      defaultTitle: string
      subtitle: string
      closeAria: string
      themeGroupAria: string
      themeCurrent: string
      themeLight: string
      themeDark: string
      transparentBackground: string
      zoomOut: string
      zoomIn: string
      fitView: string
      actualSize: string
      viewportAria: string
      imageAlt: string
      generating: string
      preparingExport: string
      preparingFullContent: string
      failed: NovaMessageValue<{ message: string }>
      unknownError: string
      notGenerated: string
      cancel: string
      retry: string
      confirmDownload: string
      warningsHeading: NovaMessageValue<{ count: number }>
      warningsMore: NovaMessageValue<{ count: number }>
    }
    warnings: {
      customNodeRendererFailed: NovaMessageValue<{ name: string }>
      customNodeRendererFallback: NovaMessageValue<{ name: string }>
      customTimelineRendererFailed: string
      assetInvalid: string
      assetUnavailable: NovaMessageValue<{ name: string }>
      avatarUnavailable: string
    }
    fileUnavailable: string
  }
}

export type NovaMessagesOverride = DeepPartial<NovaMessages>

export interface NovaI18nOptions {
  locale?: NovaLocale
  messages?: NovaMessagesOverride | null
}

export interface NovaI18nState {
  readonly locale: string
  readonly resolvedLocale: string
}

export class I18nController {
  constructor(options?: NovaI18nOptions)
  readonly locale: string
  readonly resolvedLocale: string
  readonly messages: NovaMessages
  getState(): NovaI18nState
  hasOverride(key: string): boolean
  isDefaultZh(): boolean
  setLocale(locale?: NovaLocale | null, messages?: NovaMessagesOverride | null): NovaI18nState
  subscribe(listener: (state: NovaI18nState) => void): () => void
  t(key: string, params?: Record<string, unknown>): string
  elementTypeLabel(nodeType?: string | null, fallback?: string): string
  edgeTypeLabel(edgeType?: string | null, fallback?: string): string
  actionLabel(actionType?: string | null, fallback?: string): string
}

export type NovaI18n = I18nController

export const DEFAULT_LOCALE: 'zh-CN'
export const zhCN: Readonly<NovaMessages>
export const enUS: Readonly<NovaMessages>
export const BUILTIN_LOCALES: Readonly<{ 'zh-CN': Readonly<NovaMessages>; 'en-US': Readonly<NovaMessages> }>
export const DEFAULT_I18N: Readonly<I18nController>

export function normalizeLocaleTag(locale?: string | null): string
export function resolveBuiltinLocale(locale?: string | null): 'zh-CN' | 'en-US' | null
export function getLocaleMessages(locale?: string | null): Readonly<NovaMessages> | null
export function formatMessage(entry: NovaMessageValue<any>, params?: Record<string, unknown>): string
export function createI18n(options?: NovaI18nOptions): I18nController
export function resolveI18n(input?: I18nController | (NovaI18nOptions & { i18n?: I18nController | null }) | null): I18nController
