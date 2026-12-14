import type { I18nController, LocaleMessages, LocaleState } from '../../i18n/src/index.js';
import type { IconRegistry } from '../../icons/src/index.js';
import type { RuntimeSnapshot } from '../../runtime/src/index.js';
import type { RuntimeAppearanceOptions, ThemeController, ThemeInput, ThemeState } from '../../theme/src/index.js';
import type { FlowTreeController, FlowTreeDocument, FlowTreeEngine, FlowTreeNodeBase, FlowTreeSelection, FlowTreeValidationIssue, FlowTreeValidator } from '../../flow-tree/src/index.js';
import type { FlowTreeCompileOptions, FlowTreeDecompileResult } from '../../flow-tree-bpmn/src/index.js';
import type { FlowTreeDataProviders, FlowTreeNodePanelRenderer } from '../../properties-flow-tree/src/index.js';

export type FlowTreeShellMode = 'design' | 'viewer' | 'instance';
export type FlowTreeShellView = 'tree' | 'bpmn' | 'timeline';

export interface FlowTreeCanvasOptions {
  container: HTMLElement;
  controller: FlowTreeController;
  mode?: FlowTreeShellMode;
  runtime?: RuntimeSnapshot | null;
  runtimeAppearance?: RuntimeAppearanceOptions | null;
  runtimeAssetResolver?: any;
  formatRuntimeTime?: any;
  runtimeTimeFormat?: any;
  nodeSummaryResolver?: (context: { node: FlowTreeNodeBase; defaultSummary: string; document: FlowTreeDocument }) => string | null | undefined;
  nodeCardRenderer?: (context: any) => (() => void) | void;
  iconRegistry?: IconRegistry;
  themeController?: ThemeController | null;
  theme?: ThemeInput | null;
  onThemeChange?: ((state: ThemeState) => void) | null;
  onNodeClick?: ((node: FlowTreeNodeBase, runtimeState: any) => void) | null;
  onViewportChange?: ((viewport: { zoom: number; pan: { x: number; y: number } }) => void) | null;
  i18n?: I18nController | null;
  locale?: string;
  messages?: LocaleMessages;
}

export class FlowTreeCanvas {
  constructor(options: FlowTreeCanvasOptions);
  zoomIn(): void;
  zoomOut(): void;
  actualSize(): void;
  fitView(padding?: number): void;
  revealNode(nodeId: string): boolean;
  getViewportState(): { zoom: number; pan: { x: number; y: number } };
  setViewportState(state: { zoom: number; pan: { x: number; y: number } }): boolean;
  setMode(mode: FlowTreeShellMode): void;
  setRuntime(runtime: RuntimeSnapshot | null): void;
  setTheme(theme: ThemeInput): ThemeState;
  setLocale(locale?: string | null, messages?: LocaleMessages | null): LocaleState;
  exportSvg(options?: Record<string, any>): { svg: string; width: number; height: number; fileName: string; warnings: string[]; theme: string };
  openSvgExportPreview(options?: Record<string, any>): any;
  render(): void;
  destroy(): void;
}

export interface FlowTreeValidationResult {
  source: string;
  issues: FlowTreeValidationIssue[];
  errorCount: number;
  warningCount: number;
  valid: boolean;
}

export interface FlowTreeShellOptions {
  container: HTMLElement;
  controller: FlowTreeController;
  mode?: FlowTreeShellMode;
  allowedModes?: FlowTreeShellMode[] | null;
  allowedNodeTypes?: readonly string[] | null;
  compileOptions?: FlowTreeCompileOptions | null;
  validator?: FlowTreeValidator | null;
  view?: FlowTreeShellView;
  runtime?: RuntimeSnapshot | null;
  runtimeAppearance?: RuntimeAppearanceOptions | null;
  runtimeAssetResolver?: any;
  formatRuntimeTime?: any;
  runtimeTimeFormat?: any;
  dataProviders?: FlowTreeDataProviders;
  nodePanels?: Record<string, FlowTreeNodePanelRenderer>;
  nodeSummaryResolver?: FlowTreeCanvasOptions['nodeSummaryResolver'];
  nodeCardRenderer?: FlowTreeCanvasOptions['nodeCardRenderer'];
  slots?: {
    header?: HTMLElement | ((context: any) => (() => void) | void);
    headerStart?: HTMLElement | ((context: any) => (() => void) | void);
    headerActions?: HTMLElement | ((context: any) => (() => void) | void);
    right?: HTMLElement | ((context: any) => (() => void) | void);
  };
  regions?: {
    header?: 'default' | 'hidden';
    right?: 'default' | 'hidden';
    footer?: 'default' | 'hidden';
  };
  rightWidth?: number;
  rightCollapsed?: boolean;
  autoCollapseRight?: boolean;
  iconRegistry?: IconRegistry;
  theme?: ThemeInput | null;
  onThemeChange?: ((state: ThemeState) => void) | null;
  onModeChange?: ((event: { mode: FlowTreeShellMode; view: FlowTreeShellView }) => void) | null;
  onValidation?: ((result: FlowTreeValidationResult) => void) | null;
  onImportError?: ((error: Error, raw: string) => void) | null;
  i18n?: I18nController | null;
  locale?: string;
  messages?: LocaleMessages;
}

export class FlowTreeShell {
  readonly controller: FlowTreeController;
  readonly actions: {
    undo(): boolean;
    redo(): boolean;
    validate(): FlowTreeValidationResult;
    fitView(): void;
    exportXml(engine?: FlowTreeEngine): string;
    importXml(xml: string, engine?: FlowTreeEngine): FlowTreeDecompileResult;
    exportJson(): FlowTreeDocument;
    importJson(json: string | Partial<FlowTreeDocument>): FlowTreeDocument;
    exportSvg(options?: Record<string, any>): any;
    openSvgExportPreview(options?: Record<string, any>): any;
    openXmlPreview(): void;
  };
  constructor(options: FlowTreeShellOptions);
  getMode(): FlowTreeShellMode;
  setMode(mode: FlowTreeShellMode): boolean;
  getView(): FlowTreeShellView;
  setView(view: FlowTreeShellView): boolean;
  setRuntime(runtime: RuntimeSnapshot | null): void;
  setDataProviders(providers: FlowTreeDataProviders): void;
  setSidebarCollapsed(collapsed: boolean): boolean;
  getSidebarState(): { rightCollapsed: boolean };
  subscribeSidebarChange(listener: (state: { rightCollapsed: boolean }) => void): () => void;
  getPanelSelection(): { selection: FlowTreeSelection | null; selectedNode: any };
  subscribePanelSelection(listener: (snapshot: { selection: FlowTreeSelection | null; selectedNode: any }) => void): () => void;
  subscribeMode(listener: (event: { mode: FlowTreeShellMode; view: FlowTreeShellView }) => void): () => void;
  subscribeValidation(listener: (result: FlowTreeValidationResult) => void): () => void;
  validate(source?: string): FlowTreeValidationResult;
  exportXml(engine?: FlowTreeEngine, options?: FlowTreeCompileOptions): string;
  importXml(xml: string, engine?: FlowTreeEngine | null, options?: Record<string, any>): FlowTreeDecompileResult;
  refresh(): void;
  exportSvg(options?: Record<string, any>): any;
  openSvgExportPreview(options?: Record<string, any>): any;
  openXmlPreview(): void;
  fitView(): void;
  revealNode(nodeId: string): boolean;
  setTheme(theme: ThemeInput): ThemeState;
  setLocale(locale?: string | null, messages?: LocaleMessages | null): LocaleState;
  getLocale(): LocaleState;
  destroy(): void;
}

export function exportFlowTreeSvg(context: Record<string, any>, options?: Record<string, any>): { svg: string; width: number; height: number; fileName: string; warnings: string[]; theme: string };
