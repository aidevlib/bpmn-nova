import type { I18nController, LocaleMessages, LocaleState } from '../../i18n/src/index.js';
import type { IconRegistry } from '../../icons/src/index.js';
import type { ThemeController, ThemeInput, ThemeState } from '../../theme/src/index.js';
import type { FlowTreeController, FlowTreeDocument, FlowTreeNodeBase } from '../../flow-tree/src/index.js';

export interface FlowTreeOptionItem {
  id: string;
  name: string;
}

export interface FlowTreeFormFieldSchema {
  key: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'select' | 'user' | 'department';
  options?: Array<{ value: string; label: string }>;
}

export interface FlowTreeDataProviders {
  users?: { search?: (query: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[]; list?: (query?: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[] };
  roles?: { search?: (query: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[]; list?: (query?: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[] };
  departments?: { search?: (query: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[]; list?: (query?: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[] };
  formFields?: { list?: () => Promise<FlowTreeFormFieldSchema[]> | FlowTreeFormFieldSchema[]; search?: () => Promise<FlowTreeFormFieldSchema[]> | FlowTreeFormFieldSchema[] };
  subProcesses?: { list?: (query?: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[]; search?: (query?: string) => Promise<FlowTreeOptionItem[]> | FlowTreeOptionItem[] };
}

export type FlowTreeNodePanelRenderer = (context: {
  container: HTMLElement;
  node: FlowTreeNodeBase;
  document: FlowTreeDocument;
  controller: FlowTreeController;
  dataProviders: FlowTreeDataProviders;
  i18n: I18nController;
}) => (() => void) | void;

export interface FlowTreePropertiesPanelOptions {
  container: HTMLElement;
  controller: FlowTreeController;
  dataProviders?: FlowTreeDataProviders;
  nodePanels?: Record<string, FlowTreeNodePanelRenderer>;
  onClose?: (() => void) | null;
  iconRegistry?: IconRegistry;
  themeController?: ThemeController | null;
  theme?: ThemeInput | null;
  onThemeChange?: ((state: ThemeState) => void) | null;
  i18n?: I18nController | null;
  locale?: string;
  messages?: LocaleMessages;
}

export class FlowTreePropertiesPanel {
  constructor(options: FlowTreePropertiesPanelOptions);
  setDataProviders(providers: FlowTreeDataProviders): void;
  setTheme(theme: ThemeInput): ThemeState;
  setLocale(locale?: string | null, messages?: LocaleMessages | null): LocaleState;
  render(): void;
  destroy(): void;
}
