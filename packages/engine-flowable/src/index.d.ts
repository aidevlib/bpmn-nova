import type { BpmnEdge, BpmnNode, ProcessModel } from '../../core/src/index.js'

export interface FlowableEngineProfile {
  id: 'flowable'
  label: 'Flowable'
  prefix: 'flowable'
  namespace: 'http://flowable.org/bpmn'
  parseProcess(element: Element): Record<string, unknown>
  processAttributes(model: ProcessModel): Record<string, unknown>
  parseNode(element: Element): Record<string, unknown>
  nodeAttributes(node: BpmnNode): Record<string, unknown>
  processExtensionElements(model: ProcessModel): string[]
  nodeExtensionElements(node: BpmnNode): string[]
  nodeChildElements(node: BpmnNode): string[]
  parseEdge(element: Element): Record<string, unknown>
  edgeExtensionElements(edge: BpmnEdge): string[]
}

export const flowableProfile: FlowableEngineProfile
