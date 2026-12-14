import type { BpmnEdge, BpmnNode, ProcessModel } from '../../core/src/index.js'
import type { I18nController, NovaI18nOptions } from '../../i18n/src/index.js'

export type RuntimeTimeSurface = 'details' | 'transition' | 'timeline' | 'svg'
export type RuntimeTimeField = 'start' | 'end' | 'occurred' | 'resolved'
export interface RuntimeTimeFormatContext {
  surface: RuntimeTimeSurface
  field: RuntimeTimeField
  locale: string
}
export type RuntimeTimeFormatter = (
  instant: RuntimeInstant,
  context: RuntimeTimeFormatContext,
) => string
export interface RuntimeTimeFormatOptions {
  timeZone?: string
  locale?: string
  dateStyle?: 'full' | 'long' | 'medium' | 'short'
  timeStyle?: 'full' | 'long' | 'medium' | 'short'
  hour12?: boolean
}
export interface FormatRuntimeInstantOptions {
  formatRuntimeTime?: RuntimeTimeFormatter | null
  runtimeTimeFormat?: RuntimeTimeFormatOptions | null
  surface?: RuntimeTimeSurface
  field?: RuntimeTimeField
  locale?: string
}

export type ActivityStatus = 'idle' | 'active' | 'completed' | 'failed' | 'cancelled' | 'skipped'
export interface RuntimeParticipant { id?: string; name: string; avatarUrl?: string }
export type RuntimeApprovalActionType =
  | 'submit' | 'approve' | 'reject' | 'return' | 'add-sign' | 'transfer' | 'delegate' | 'withdraw' | 'comment' | 'skip'
  | (string & {})
export interface RuntimeAssetRef {
  id: string
  name: string
  mediaType: string
  size?: number
  width?: number
  height?: number
}
export type RuntimeApprovalContentBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'image'; assetId: string; alt?: string }
  | { type: 'file'; assetId: string }
  | { type: string; [key: string]: unknown }
export interface RuntimeApprovalContent {
  plainText?: string
  blocks?: RuntimeApprovalContentBlock[]
  assets?: RuntimeAssetRef[]
}
export interface RuntimeApprovalAction {
  id: string
  type: RuntimeApprovalActionType
  label?: string
  elementId: string
  visitId: string
  activityId?: string
  actor?: RuntimeParticipant
  occurredAt: string
  targets?: RuntimeParticipant[]
  targetElementId?: string
  content?: RuntimeApprovalContent
  metadata?: Record<string, unknown>
}
export interface RuntimeApprovalActionPresentation extends Omit<RuntimeApprovalAction, 'content'> {
  explicitLabel: string | null
  label: string
  iconId?: string
  tone?: string
  content: Required<RuntimeApprovalContent>
  plainText: string
  images: RuntimeAssetRef[]
  files: RuntimeAssetRef[]
  imageCount: number
  fileCount: number
  assetCount: number
  order: number
}
export interface RuntimeDiagnostic {
  code: string
  level: 'error' | 'warning' | 'info'
  message: string
  fieldPath?: string
  elementId?: string
  activityId?: string
  visitId?: string
  actionId?: string
  transitionId?: string
  edgeId?: string
}
export interface RuntimeInstant {
  instant: number | null
  raw: string
  kind: 'offset' | 'z' | 'naive' | 'invalid' | 'missing'
}
export interface RuntimeApprovalActionSummary {
  actions: RuntimeApprovalActionPresentation[]
  latestAction: RuntimeApprovalActionPresentation | null
  latestNonEmptyComment: RuntimeApprovalActionPresentation | null
  actionText: string
  actionSummary: string
  imageCount: number
  fileCount: number
  assetCount: number
}
export interface ActivityInstance {
  id: string
  elementId: string
  status: Exclude<ActivityStatus, 'idle'>
  startTime?: string
  endTime?: string
  assignee?: string
  assigneeId?: string
  participant?: RuntimeParticipant
  visitId?: string
  supersedesVisitId?: string
  multiInstanceId?: string
  approvalMode?: 'single' | 'all' | 'any'
  multiInstanceMode?: 'parallel' | 'sequential'
  totalInstances?: number
  requiredInstances?: number
  outcome?: string
  comment?: string
}
export interface RuntimeTransition {
  id: string
  type: 'forward' | 'reject' | 'return' | 'skip'
  sourceActivityId?: string
  sourceElementId: string
  targetElementId?: string
  operator?: string
  occurredAt?: string
  time?: string
  comment?: string
  actionId?: string
  state?: 'active' | 'resolved'
  resolvedAt?: string
  resolvedByActivityId?: string
  invalidatedElementIds?: string[]
  invalidatedActivityIds?: string[]
  invalidatedEdgeIds?: string[]
}
export interface RuntimeEdgeVisit {
  id: string
  edgeId: string
  visitId?: string
  occurredAt?: string
  time?: string
  status?: 'effective' | 'superseded'
}
export interface ProcessInstanceSnapshot {
  processInstanceId: string
  status: 'running' | 'completed' | 'suspended' | 'terminated'
  activities: ActivityInstance[]
  actions?: RuntimeApprovalAction[]
  visitedEdges: string[]
  transitions?: RuntimeTransition[]
  edgeVisits?: RuntimeEdgeVisit[]
}
export interface RuntimeTransitionPresentation extends RuntimeTransition {
  state: 'active' | 'resolved'
  visible: boolean
  sourceName: string
  targetName: string
  label: string
  latest: boolean
  issues: string[]
  invalidatedElementIds: string[]
  invalidatedActivityIds: string[]
  invalidatedEdgeIds: string[]
  action: RuntimeApprovalActionPresentation | null
}
export interface ActivityVisitState {
  status: ActivityStatus
  records: ActivityInstance[]
  latestRecords: ActivityInstance[]
  visits: Array<{ id: string; round: number; records: ActivityInstance[]; effective?: boolean; superseded?: boolean }>
  effectiveVisits: Array<{ id: string; round: number; records: ActivityInstance[]; effective?: boolean; superseded?: boolean }>
}
export interface NodeRuntimePresentation extends RuntimeApprovalActionSummary {
  elementId: string
  status: ActivityStatus | 'rejected'
  pathStatus: ActivityStatus
  superseded: boolean
  statusLabel: string
  summary: string
  fullSummary: string
  participants: RuntimeParticipant[]
  approvalMode: 'single' | 'all' | 'any' | null
  multiInstanceMode: 'parallel' | 'sequential' | null
  completed: number
  total: number
  required: number
  round: number
  records: ActivityInstance[]
  latestRecords: ActivityInstance[]
  visits: Array<{ id: string; round: number; records: ActivityInstance[]; effective: boolean; superseded: boolean } & RuntimeApprovalActionSummary>
  effectiveVisits: Array<{ id: string; round: number; records: ActivityInstance[]; effective: boolean; superseded: boolean } & RuntimeApprovalActionSummary>
  transitions: RuntimeTransitionPresentation[]
  isReentry: boolean
  hasDetails: boolean
}
export interface RuntimePresentation {
  runtime: ProcessInstanceSnapshot
  diagnostics: readonly RuntimeDiagnostic[]
  getNode(elementId: string): NodeRuntimePresentation
  getEdge(edgeId: string): { edgeId: string; status: ActivityStatus; visited: boolean; historicallyVisited: boolean; superseded: boolean }
  getAction(actionId: string): RuntimeApprovalActionPresentation | null
  getActions(elementId?: string | null): RuntimeApprovalActionPresentation[]
  getTransition(transitionId: string): RuntimeTransitionPresentation | null
  getTransitions(): RuntimeTransitionPresentation[]
}
export interface RuntimeAppearanceLike {
  i18n?: I18nController
  resolveStatus(status: string): string
  resolveAction(action?: { type?: string; explicitLabel?: string; label?: string }): { label: string; iconId: string; tone: string }
  resolveTransition(transition?: { type?: string }): { tone: string }
}

export function parseRuntimeInstant(value?: string | null): RuntimeInstant
export function formatRuntimeInstant(value?: string | RuntimeInstant | null, options?: FormatRuntimeInstantOptions | null): string
export function compareRuntimeOrder(left: { instant?: number | null; index?: number } | string | null | undefined, right: { instant?: number | null; index?: number } | string | null | undefined): number
export function normalizeRuntime(snapshot?: Partial<ProcessInstanceSnapshot> | null, options?: { diagnostics?: RuntimeDiagnostic[]; model?: ProcessModel | null } & NovaI18nOptions): ProcessInstanceSnapshot
export function activityState(runtime: ProcessInstanceSnapshot | null | undefined, elementId: string, options?: { diagnostics?: RuntimeDiagnostic[] } & NovaI18nOptions): ActivityVisitState
export function inspectRuntime(snapshot?: Partial<ProcessInstanceSnapshot> | null, options?: { model?: ProcessModel | null; appearance?: RuntimeAppearanceLike | null } & NovaI18nOptions): { runtime: ProcessInstanceSnapshot; diagnostics: readonly RuntimeDiagnostic[] }
export function createRuntimePresentation(context: { model: ProcessModel; runtime?: ProcessInstanceSnapshot | null; appearance?: RuntimeAppearanceLike | null; diagnostics?: RuntimeDiagnostic[] } & NovaI18nOptions): RuntimePresentation
export function demoRuntime(): ProcessInstanceSnapshot

export type RuntimeElement = BpmnNode | BpmnEdge
