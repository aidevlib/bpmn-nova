import type { ProcessModel } from '../../core/src/index.js';
import type {
  FlowTreeBranchNode,
  FlowTreeConditionGroup,
  FlowTreeConditionRule,
  FlowTreeDocument,
  FlowTreeEngine,
  FlowTreeNodeRegistry,
} from '../../flow-tree/src/index.js';

export const NOVA_APPROVAL_PREFIX: 'nova';
export const NOVA_APPROVAL_NS: 'urn:bpmn-nova:approval';

export interface FlowTreeCompileOptions {
  engine?: FlowTreeEngine;
  direction?: 'vertical' | 'horizontal';
  density?: 'compact' | 'balanced' | 'spacious';
  includeFlowTreeMeta?: boolean;
  /** Emit pure OMG BPMN 2.0 topology + BPMNDI without vendor namespaces, extensionElements, conditionExpressions, assignees, multiInstance, or timer expressions. */
  pureTopology?: boolean;
  nodeRegistry?: FlowTreeNodeRegistry | null;
  expressionCompiler?: (groups: FlowTreeConditionGroup[], options?: FlowTreeCompileOptions) => string;
  ruleCompiler?: (rule: FlowTreeConditionRule, options?: FlowTreeCompileOptions) => string;
  i18n?: any;
  locale?: string;
}

export interface FlowTreeDecompileDiagnostic {
  level: 'error' | 'warning';
  code: string;
  elementId: string | null;
  message: string;
}

export interface FlowTreeDecompileResult {
  document: FlowTreeDocument | null;
  compatible: boolean;
  restorationLevel?: 'L1-lossless' | 'L2-reduced' | 'incompatible';
  diagnostics: FlowTreeDecompileDiagnostic[];
  bpmnModel: ProcessModel | null;
}

export function compileConditionRule(rule: FlowTreeConditionRule, options?: FlowTreeCompileOptions): string;
export function compileConditionGroups(conditionGroups: FlowTreeConditionGroup[], options?: FlowTreeCompileOptions): string;
export function compileBranchCondition(branch: FlowTreeBranchNode, options?: FlowTreeCompileOptions): string;
export function compileDelayToTimer(config: Record<string, any>): { timerType: 'duration' | 'date' | 'cycle'; timerValue: string };
export function computeTopologyFingerprint(doc: FlowTreeDocument): string;
export function compileFlowTreeToBpmn(doc: FlowTreeDocument, options?: FlowTreeCompileOptions): ProcessModel;
export function exportFlowTreeBpmnXml(doc: FlowTreeDocument, engine?: FlowTreeEngine | null, options?: FlowTreeCompileOptions): string;
export function decompileBpmnToFlowTree(modelOrXml: ProcessModel | string, engineHint?: FlowTreeEngine | null, options?: FlowTreeCompileOptions): FlowTreeDecompileResult;
export function createFlowTreeBpmnCompiler(defaultOptions?: FlowTreeCompileOptions): {
  compile(doc: FlowTreeDocument, options?: FlowTreeCompileOptions): ProcessModel;
  exportXml(doc: FlowTreeDocument, engine?: FlowTreeEngine, options?: FlowTreeCompileOptions): string;
  importXml(xml: string, engine?: FlowTreeEngine, options?: FlowTreeCompileOptions): FlowTreeDecompileResult;
};
