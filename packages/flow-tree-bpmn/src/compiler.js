import { resolveI18n } from '../../i18n/src/index.js';
import {
  autoLayout,
  createEdge,
  createEmptyProcess,
  createNode,
  getScopeGraph,
} from '../../core/src/index.js';
import { exportBpmn } from '../../bpmn-model/src/index.js';
import {
  cloneFlowTree,
  isRouteNode,
  normalizeFlowTreeDocument,
} from '../../flow-tree/src/index.js';
import { compileBranchCondition, compileDelayToTimer } from './expression.js';

export const NOVA_APPROVAL_PREFIX = 'nova';
export const NOVA_APPROVAL_NS = 'urn:bpmn-nova:approval';

function safeCdataJson(value) {
  return JSON.stringify(value).replaceAll(']]>', ']]]]><![CDATA[>');
}

export function encodeNovaNodeConfig(payload) {
  return `<${NOVA_APPROVAL_PREFIX}:nodeConfig><![CDATA[${safeCdataJson(payload)}]]></${NOVA_APPROVAL_PREFIX}:nodeConfig>`;
}

export function encodeNovaBranchConfig(payload) {
  return `<${NOVA_APPROVAL_PREFIX}:branchConfig><![CDATA[${safeCdataJson(payload)}]]></${NOVA_APPROVAL_PREFIX}:branchConfig>`;
}

export function computeTopologyFingerprint(doc) {
  const tokens = [];
  const walk = (steps) => {
    for (const step of steps || []) {
      if (isRouteNode(step)) {
        tokens.push(`R:${step.type}:${step.id}[`);
        for (const branch of step.branches || []) {
          tokens.push(`B:${branch.id}:${branch.isDefault ? 'D' : branch.priority}(`);
          walk(branch.steps);
          tokens.push(')');
        }
        tokens.push(']');
      } else {
        tokens.push(`N:${step.type}:${step.id}`);
        if (step.type === 'subFlow' && step.config?.subFlowMode === 'embedded') {
          tokens.push('{');
          walk(step.config.steps);
          tokens.push('}');
        }
      }
    }
  };
  tokens.push(`P:${doc.id}:S:${doc.starter?.id || ''}:${doc.settings?.starterCompileMode || 'startAndUserTask'}`);
  walk(doc.steps);
  tokens.push(`E:${doc.end?.id || ''}`);
  const str = tokens.join('|');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `ft1_${(hash >>> 0).toString(16)}`;
}

export function encodeNovaFlowTreeMeta(doc) {
  const topologyHash = computeTopologyFingerprint(doc);
  return `<${NOVA_APPROVAL_PREFIX}:flowTreeMeta schemaVersion="${doc.schemaVersion || 1}" topologyHash="${topologyHash}"><![CDATA[${safeCdataJson(doc)}]]></${NOVA_APPROVAL_PREFIX}:flowTreeMeta>`;
}

function applyAssigneeAndMultiInstance(bpmnProps, node, modeField) {
  const config = node.config || {};
  const assigneeType = config.assigneeType || 'users';
  const mode = config[modeField] || 'or';
  const users = (config.targets?.users || []).map((item) => item.id).filter(Boolean);
  const roles = (config.targets?.roles || []).map((item) => item.id).filter(Boolean);
  const departments = (config.targets?.departments || []).map((item) => item.id).filter(Boolean);

  let needsMultiInstance = mode === 'and' || mode === 'sequential' || mode === 'percentage';
  const dynamicCollectionVar = `nova_assignees_${node.id}`;

  if (assigneeType === 'users') {
    if (users.length === 1 && mode === 'or') {
      bpmnProps.assignee = users[0];
    } else if (users.length > 1 && mode === 'or') {
      bpmnProps.candidateUsers = users.join(',');
    } else if (users.length >= 1) {
      needsMultiInstance = true;
      bpmnProps.candidateUsers = users.join(',');
      bpmnProps.assignee = '${assignee}';
      bpmnProps.collection = `\${${dynamicCollectionVar}}`;
      bpmnProps.elementVariable = 'assignee';
    }
  } else if (assigneeType === 'roles') {
    if (roles.length) bpmnProps.candidateGroups = roles.join(',');
    if (needsMultiInstance) {
      bpmnProps.assignee = '${assignee}';
      bpmnProps.collection = `\${${dynamicCollectionVar}}`;
      bpmnProps.elementVariable = 'assignee';
    }
  } else if (assigneeType === 'departments') {
    if (departments.length) bpmnProps.candidateGroups = departments.map((id) => `dept:${id}`).join(',');
    if (needsMultiInstance) {
      bpmnProps.assignee = '${assignee}';
      bpmnProps.collection = `\${${dynamicCollectionVar}}`;
      bpmnProps.elementVariable = 'assignee';
    }
  } else if (assigneeType === 'initiatorSelf') {
    bpmnProps.assignee = '${initiator}';
    needsMultiInstance = false;
  } else if (assigneeType === 'expression') {
    bpmnProps.assignee = String(config.expression || '').trim();
    if (needsMultiInstance) {
      bpmnProps.collection = bpmnProps.assignee || `\${${dynamicCollectionVar}}`;
      bpmnProps.elementVariable = 'assignee';
      bpmnProps.assignee = '${assignee}';
    }
  } else {
    // supervisor, multiLevelSupervisor, selfSelect, formUser -> resolved dynamically at runtime via backend TaskListener
    bpmnProps.assignee = needsMultiInstance ? '${assignee}' : `\${nova_assignee_${node.id}}`;
    if (needsMultiInstance || assigneeType === 'multiLevelSupervisor' || (assigneeType === 'selfSelect' && config.selfSelectMultiple)) {
      needsMultiInstance = true;
      bpmnProps.assignee = '${assignee}';
      bpmnProps.collection = `\${${dynamicCollectionVar}}`;
      bpmnProps.elementVariable = 'assignee';
    }
  }

  if (needsMultiInstance) {
    bpmnProps.loopType = mode === 'sequential' ? 'sequential' : 'parallel';
    if (mode === 'and' || mode === 'sequential') {
      bpmnProps.completionCondition = '${nrOfCompletedInstances == nrOfInstances}';
    } else if (mode === 'percentage') {
      const percent = Math.max(1, Math.min(100, Number(config.passPercentage) || 60));
      bpmnProps.completionCondition = `\${(nrOfCompletedInstances * 100 / nrOfInstances) >= ${percent}}`;
    } else {
      bpmnProps.completionCondition = '${nrOfCompletedInstances >= 1}';
    }
  }
}

export function compileFlowTreeToBpmn(inputDoc, options = {}) {
  const i18n = resolveI18n(options);
  const doc = normalizeFlowTreeDocument(inputDoc, options);
  const engine = options.engine || doc.engine || 'flowable';
  const enginePrefix = engine === 'activiti' ? 'activiti' : 'flowable';
  const pureTopology = Boolean(options.pureTopology);
  const registry = options.nodeRegistry || null;
  const model = createEmptyProcess(engine, options);

  model.id = doc.id;
  model.name = doc.name;
  model.properties.documentation = doc.description || doc.properties?.documentation || '';
  model.properties.extensionAttributes = pureTopology
    ? {}
    : { ...(doc.properties?.extensionAttributes || {}) };
  if (!pureTopology) {
    model.namespaceDeclarations = {
      ...model.namespaceDeclarations,
      [`xmlns:${NOVA_APPROVAL_PREFIX}`]: NOVA_APPROVAL_NS,
    };
  }
  model.settings = {
    ...model.settings,
    direction: doc.settings?.direction === 'horizontal' ? 'horizontal' : 'vertical',
    layoutDensity: 'balanced',
  };

  if (!pureTopology && options.includeFlowTreeMeta !== false) {
    model.extensionElements.push(encodeNovaFlowTreeMeta(doc));
  }

  let flowSeed = 0;
  const nextFlowId = (prefix = 'Flow') => {
    flowSeed += 1;
    return `${prefix}_${flowSeed}`;
  };

  const addEdge = (sourceId, targetId, scopeId, overrides = {}) => {
    const edge = createEdge(sourceId, targetId, {
      id: overrides.id || nextFlowId('Flow'),
      scopeId,
      ...overrides,
    });
    model.edges.push(edge);
    return edge;
  };

  const compileStep = (step, scopeId) => {
    if (isRouteNode(step)) {
      const gatewayType = step.type === 'parallelRoute'
        ? 'parallelGateway'
        : step.type === 'inclusiveRoute'
          ? 'inclusiveGateway'
          : 'exclusiveGateway';
      const splitId = `${step.id}__split`;
      const joinId = `${step.id}__join`;

      const splitNode = createNode(gatewayType, 0, 0, {
        id: splitId,
        name: step.name || '',
        scopeId,
        properties: {
          gatewayDirection: 'Diverging',
          ...(pureTopology ? {} : {
            extensionAttributes: {
              [`${NOVA_APPROVAL_PREFIX}:routeId`]: step.id,
              [`${NOVA_APPROVAL_PREFIX}:routeKind`]: step.type,
              [`${NOVA_APPROVAL_PREFIX}:gatewayRole`]: 'split',
            },
          }),
        },
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, name: step.name })],
        }),
      }, options);

      const joinNode = createNode(gatewayType, 0, 0, {
        id: joinId,
        name: step.type === 'parallelRoute' ? i18n.t('elementTypes.parallelConverging') : '',
        scopeId,
        properties: {
          gatewayDirection: 'Converging',
          ...(pureTopology ? {} : {
            extensionAttributes: {
              [`${NOVA_APPROVAL_PREFIX}:routeId`]: step.id,
              [`${NOVA_APPROVAL_PREFIX}:routeKind`]: step.type,
              [`${NOVA_APPROVAL_PREFIX}:gatewayRole`]: 'join',
            },
          }),
        },
      }, options);

      model.nodes.push(splitNode);

      const orderedBranches = [...(step.branches || [])].sort((a, b) => (a.priority || 0) - (b.priority || 0));
      for (const branch of orderedBranches) {
        const isConditionAware = step.type === 'conditionRoute' || step.type === 'inclusiveRoute';
        const isDefault = isConditionAware && Boolean(branch.isDefault);
        const condition = !pureTopology && isConditionAware && !isDefault ? compileBranchCondition(branch, options) : '';
        const branchFlowId = `Flow_${branch.id}`;
        if (isDefault) splitNode.defaultFlowId = branchFlowId;

        const branchEdgeOverrides = pureTopology
          ? {
            id: branchFlowId,
            name: branch.name || '',
            condition: '',
            isDefault,
          }
          : {
            id: branchFlowId,
            name: branch.name || '',
            condition,
            isDefault,
            properties: {
              extensionAttributes: {
                [`${NOVA_APPROVAL_PREFIX}:branchId`]: branch.id,
                [`${NOVA_APPROVAL_PREFIX}:branchPriority`]: String(branch.priority || 1),
              },
            },
            extensionElements: [encodeNovaBranchConfig({
              id: branch.id,
              type: branch.type,
              name: branch.name,
              priority: branch.priority,
              isDefault,
              config: branch.config || {},
            })],
          };

        if (!branch.steps?.length) {
          addEdge(splitId, joinId, scopeId, branchEdgeOverrides);
        } else {
          const chain = compileSequence(branch.steps, scopeId);
          addEdge(splitId, chain.entryId, scopeId, branchEdgeOverrides);
          addEdge(chain.exitId, joinId, scopeId);
        }
      }

      model.nodes.push(joinNode);
      return { entryId: splitId, exitId: joinId };
    }

    if (step.type === 'approver') {
      const props = pureTopology
        ? {}
        : { extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'approver' } };
      if (!pureTopology) applyAssigneeAndMultiInstance(props, step, 'approvalMode');
      const node = createNode('userTask', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: props,
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config: step.config })],
        }),
      }, options);
      model.nodes.push(node);
      return { entryId: node.id, exitId: node.id };
    }

    if (step.type === 'handler') {
      const props = pureTopology
        ? {}
        : { extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'handler' } };
      if (!pureTopology) applyAssigneeAndMultiInstance(props, step, 'completionMode');
      const node = createNode('userTask', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: props,
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config: step.config })],
        }),
      }, options);
      model.nodes.push(node);
      return { entryId: node.id, exitId: node.id };
    }

    if (step.type === 'cc') {
      const config = step.config || {};
      const node = createNode('serviceTask', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: pureTopology
          ? {}
          : {
            implementationType: 'delegateExpression',
            implementation: config.delegateExpression || '${novaCcDelegate}',
            extensionAttributes: {
              [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'cc',
              ...(doc.settings?.ccCompileMode === 'executionListener'
                ? { [`${NOVA_APPROVAL_PREFIX}:ccCompileMode`]: 'executionListener' }
                : {}),
            },
          },
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config })],
        }),
      }, options);
      model.nodes.push(node);
      return { entryId: node.id, exitId: node.id };
    }

    if (step.type === 'delay') {
      const timer = compileDelayToTimer(step.config || {});
      const node = createNode('timerIntermediateCatchEvent', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: pureTopology
          ? {}
          : {
            timerType: timer.timerType,
            timerValue: timer.timerValue,
            extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'delay' },
          },
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config: step.config })],
        }),
      }, options);
      model.nodes.push(node);
      return { entryId: node.id, exitId: node.id };
    }

    if (step.type === 'trigger') {
      const config = step.config || {};
      const isWebhook = (config.triggerType || 'webhook') === 'webhook';
      const implementationType = isWebhook
        ? 'delegateExpression'
        : config.triggerType === 'serviceClass'
          ? 'class'
          : config.triggerType === 'expression'
            ? 'expression'
            : 'delegateExpression';
      const implementation = isWebhook
        ? '${novaWebhookDelegate}'
        : String(config.implementation || '').trim();
      const fields = isWebhook
        ? [
          { name: 'method', type: 'string', value: config.method || 'POST' },
          { name: 'url', type: 'string', value: config.url || '' },
          ...(config.bodyTemplate ? [{ name: 'body', type: 'string', value: config.bodyTemplate }] : []),
        ]
        : (config.fields || []).filter((item) => item?.name);

      const node = createNode('serviceTask', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: pureTopology
          ? {}
          : {
            implementationType,
            implementation,
            resultVariable: config.resultVariable || '',
            async: Boolean(config.async),
            failedJobRetryTimeCycle: config.async ? (config.retryCycle || '') : '',
            fields,
            extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'trigger' },
          },
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config })],
        }),
      }, options);
      model.nodes.push(node);
      return { entryId: node.id, exitId: node.id };
    }

    if (step.type === 'subFlow') {
      const config = step.config || {};
      if (config.subFlowMode === 'embedded') {
        const subNode = createNode('subProcess', 0, 0, {
          id: step.id,
          name: step.name,
          scopeId,
          properties: pureTopology
            ? {}
            : { extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'subFlow' } },
          ...(pureTopology ? {} : {
            extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config })],
          }),
        }, options);
        model.nodes.push(subNode);

        const subStart = createNode('startEvent', 0, 0, {
          id: `${step.id}__start`,
          name: '',
          scopeId: subNode.id,
        }, options);
        const subEnd = createNode('endEvent', 0, 0, {
          id: `${step.id}__end`,
          name: '',
          scopeId: subNode.id,
        }, options);
        model.nodes.push(subStart);
        if (config.steps?.length) {
          const inner = compileSequence(config.steps, subNode.id);
          addEdge(subStart.id, inner.entryId, subNode.id);
          addEdge(inner.exitId, subEnd.id, subNode.id);
        } else {
          addEdge(subStart.id, subEnd.id, subNode.id);
        }
        model.nodes.push(subEnd);
        return { entryId: subNode.id, exitId: subNode.id };
      }

      const callNode = createNode('callActivity', 0, 0, {
        id: step.id,
        name: step.name,
        scopeId,
        properties: pureTopology
          ? {}
          : {
            calledElement: config.calledElement || '',
            inheritBusinessKey: config.inheritBusinessKey !== false,
            inheritVariables: config.inheritVariables !== false,
            inParameters: cloneFlowTree(config.inParameters || []),
            outParameters: cloneFlowTree(config.outParameters || []),
            extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'subFlow' },
          },
        ...(pureTopology ? {} : {
          extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config })],
        }),
      }, options);
      model.nodes.push(callNode);
      return { entryId: callNode.id, exitId: callNode.id };
    }

    // Custom node registered by host
    const customDef = registry?.resolve?.(step.type);
    if (typeof customDef?.compileToBpmn === 'function') {
      const customResult = customDef.compileToBpmn(step, { model, scopeId, createNode, createEdge, addEdge, engine, pureTopology });
      if (customResult?.entryId && customResult?.exitId) return customResult;
    }

    const fallback = createNode('serviceTask', 0, 0, {
      id: step.id,
      name: step.name,
      scopeId,
      properties: pureTopology
        ? {}
        : {
          implementationType: 'delegateExpression',
          implementation: `\${novaCustom_${step.type}Delegate}`,
          extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: `custom:${step.type}` },
        },
      ...(pureTopology ? {} : {
        extensionElements: [encodeNovaNodeConfig({ id: step.id, type: step.type, config: step.config || {} })],
      }),
    }, options);
    model.nodes.push(fallback);
    return { entryId: fallback.id, exitId: fallback.id };
  };

  const compileSequence = (steps, scopeId) => {
    let entryId = null;
    let prevExitId = null;
    for (const step of steps || []) {
      const compiled = compileStep(step, scopeId);
      if (!entryId) entryId = compiled.entryId;
      if (prevExitId) addEdge(prevExitId, compiled.entryId, scopeId);
      prevExitId = compiled.exitId;
    }
    return { entryId, exitId: prevExitId };
  };

  // Starter compilation (startAndUserTask vs startEvent)
  const starterMode = doc.settings?.starterCompileMode || 'startAndUserTask';
  let cursorId = null;
  if (starterMode === 'startAndUserTask') {
    const startEvent = createNode('startEvent', 0, 0, {
      id: `StartEvent_${doc.starter.id}`,
      name: '',
      scopeId: model.id,
      ...(pureTopology ? {} : {
        properties: {
          extensionAttributes: {
            [`${enginePrefix}:initiator`]: 'initiator',
            [`${NOVA_APPROVAL_PREFIX}:starterEventFor`]: doc.starter.id,
          },
        },
      }),
    }, options);
    const starterTask = createNode('userTask', 0, 0, {
      id: doc.starter.id,
      name: doc.starter.name,
      scopeId: model.id,
      properties: pureTopology
        ? {}
        : {
          assignee: '${initiator}',
          extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'starter' },
        },
      ...(pureTopology ? {} : {
        extensionElements: [encodeNovaNodeConfig({ id: doc.starter.id, type: 'starter', config: doc.starter.config })],
      }),
    }, options);
    model.nodes.push(startEvent, starterTask);
    addEdge(startEvent.id, starterTask.id, model.id);
    cursorId = starterTask.id;
  } else {
    const startEvent = createNode('startEvent', 0, 0, {
      id: doc.starter.id,
      name: doc.starter.name,
      scopeId: model.id,
      ...(pureTopology ? {} : {
        properties: {
          extensionAttributes: {
            [`${enginePrefix}:initiator`]: 'initiator',
            [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'starter',
          },
        },
        extensionElements: [encodeNovaNodeConfig({ id: doc.starter.id, type: 'starter', config: doc.starter.config })],
      }),
    }, options);
    model.nodes.push(startEvent);
    cursorId = startEvent.id;
  }

  // Main steps
  if (doc.steps.length) {
    const compiled = compileSequence(doc.steps, model.id);
    if (compiled.entryId) {
      addEdge(cursorId, compiled.entryId, model.id);
      cursorId = compiled.exitId;
    }
  }

  // End node
  const endNode = createNode('endEvent', 0, 0, {
    id: doc.end.id,
    name: doc.end.name,
    scopeId: model.id,
    properties: {
      documentation: doc.end.config?.documentation || '',
      ...(pureTopology ? {} : {
        extensionAttributes: { [`${NOVA_APPROVAL_PREFIX}:nodeKind`]: 'end' },
      }),
    },
  }, options);
  model.nodes.push(endNode);
  addEdge(cursorId, endNode.id, model.id);

  // Auto-layout root scope and every embedded subProcess scope for clean BPMN DI
  const direction = options.direction || doc.settings?.direction || 'vertical';
  autoLayout(getScopeGraph(model, model.id), { direction, density: options.density || 'balanced' });
  for (const sub of model.nodes.filter((item) => item.type === 'subProcess')) {
    autoLayout(getScopeGraph(model, sub.id), { direction: 'horizontal', density: 'balanced' });
  }

  return model;
}

export function exportFlowTreeBpmnXml(doc, engine = null, options = {}) {
  const targetEngine = engine || doc?.engine || 'flowable';
  const model = compileFlowTreeToBpmn(doc, { ...options, engine: targetEngine });
  return exportBpmn(model, targetEngine, { pureTopology: Boolean(options?.pureTopology) });
}
