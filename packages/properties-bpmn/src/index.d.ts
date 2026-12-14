import type { PropertiesProvider, PropertiesRegistry } from '../../properties-core/src/index.js'
export const bpmnPropertiesProviders: PropertiesProvider[]
export function registerBpmnProperties(registry: PropertiesRegistry): () => void
