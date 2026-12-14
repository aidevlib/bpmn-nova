import { compileFlowTreeToBpmn, exportFlowTreeBpmnXml } from './compiler.js';
import { decompileBpmnToFlowTree } from './decompiler.js';

export * from './expression.js';
export * from './compiler.js';
export * from './decompiler.js';

export function createFlowTreeBpmnCompiler(defaultOptions = {}) {
  return Object.freeze({
    compile: (doc, options = {}) => compileFlowTreeToBpmn(doc, { ...defaultOptions, ...options }),
    exportXml: (doc, engine, options = {}) => exportFlowTreeBpmnXml(doc, engine, { ...defaultOptions, ...options }),
    importXml: (xml, engine, options = {}) => decompileBpmnToFlowTree(xml, engine, { ...defaultOptions, ...options }),
  });
}
