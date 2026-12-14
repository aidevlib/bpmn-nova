import { createFlowTreeController as createRawFlowTreeController } from '../../flow-tree/src/index.js';
import { createFlowTreeBpmnCompiler } from '../../flow-tree-bpmn/src/index.js';

export * from '../../flow-tree/src/index.js';
export * from '../../flow-tree-bpmn/src/index.js';
export * from '../../properties-flow-tree/src/index.js';
export * from '../../flow-tree-renderer/src/index.js';

export function createFlowTreeController(options = {}) {
  return createRawFlowTreeController({
    ...options,
    compiler: options.compiler !== undefined ? options.compiler : createFlowTreeBpmnCompiler(options.compileOptions || {}),
  });
}
