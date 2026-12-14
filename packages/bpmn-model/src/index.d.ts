import type { EngineId, ProcessModel } from '../../core/src/index.js'
import type { NovaI18nOptions } from '../../i18n/src/index.js'
import type { FlowableEngineProfile } from '../../engine-flowable/src/index.js'
import type { ActivitiEngineProfile } from '../../engine-activiti/src/index.js'

export const engineProfiles: {
  flowable: FlowableEngineProfile
  activiti: ActivitiEngineProfile
}
export function detectEngineFromXml(xml: string): EngineId
export function importBpmn(xml: string, engineHint?: EngineId, options?: NovaI18nOptions | null): ProcessModel
export interface ExportBpmnOptions {
  /** Emit pure OMG BPMN 2.0 topology + BPMNDI without vendor namespaces, extensionElements, conditions, or engine attributes. */
  pureTopology?: boolean
}
export function exportBpmn(model: ProcessModel, engineOverride?: EngineId, options?: ExportBpmnOptions): string
