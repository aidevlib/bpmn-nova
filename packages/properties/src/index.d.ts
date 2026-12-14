export * from '../../properties-core/src/index.js'
export * from '../../properties-bpmn/src/index.js'
export * from '../../properties-flowable/src/index.js'
export * from '../../properties-activiti/src/index.js'
export * from '../../properties-renderer/src/index.js'

import type { NovaI18nOptions } from '../../i18n/src/index.js'
import type {
  PropertiesProvider,
  PropertiesRegistry,
  PropertiesStudio,
  PropertyComponentRenderer,
} from '../../properties-core/src/index.js'

export function createDefaultPropertiesRegistry(options?: {
  studio?: PropertiesStudio | null
  designer?: PropertiesStudio | null
  components?: Record<string, PropertyComponentRenderer>
  dataProviders?: Record<string, unknown>
  providers?: PropertiesProvider[]
} & NovaI18nOptions): PropertiesRegistry
