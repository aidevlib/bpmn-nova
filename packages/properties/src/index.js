export * from '../../properties-core/src/index.js';
export * from '../../properties-bpmn/src/index.js';
export * from '../../properties-flowable/src/index.js';
export * from '../../properties-activiti/src/index.js';
export * from '../../properties-renderer/src/index.js';

import { createPropertiesRegistry } from '../../properties-core/src/index.js';
import { registerBpmnProperties } from '../../properties-bpmn/src/index.js';
import { registerFlowableProperties } from '../../properties-flowable/src/index.js';
import { registerActivitiProperties } from '../../properties-activiti/src/index.js';

export function createDefaultPropertiesRegistry({ studio = null, designer = null, components = {}, dataProviders = {}, providers = [], i18n = null, locale, messages } = {}) {
  const registry = createPropertiesRegistry({ studio: studio || designer, components, dataProviders, i18n, locale, messages });
  registerBpmnProperties(registry);
  registerFlowableProperties(registry);
  registerActivitiProperties(registry);
  for (const provider of providers) registry.registerProvider(provider.priority ?? 500, provider);
  return registry;
}
