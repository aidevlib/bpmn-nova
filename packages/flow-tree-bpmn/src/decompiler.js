import { getScopeGraph, NODE_DEFINITIONS } from '../../core/src/index.js';
import { importBpmn } from '../../bpmn-model/src/index.js';
import {
  cloneFlowTree,
  createFlowTreeBranch,
  createFlowTreeNode,
  createFlowTreeRoute,
  normalizeFlowTreeDocument,
} from '../../flow-tree/src/index.js';
import { computeTopologyFingerprint } from './compiler.js';

function extractTaggedJson(rawList = [], tagLocalName) {
  for (const raw of rawList || []) {
    const text = String(raw || '');
    const regex = new RegExp(`<(?:[\\w-]+:)?${tagLocalName}\\b[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/(?:[\\w-]+:)?${tagLocalName}>`);
    const match = text.match(regex);
    if (!match) continue;
    try {
      const jsonText = match[1].replaceAll(']]]]><![CDATA[>', ']]>');
      return JSON.parse(jsonText);
    } catch {
      return null;
    }
  }
  return null;
}

function extractMetaTag(rawList = []) {
  for (const raw of rawList || []) {
    const text = String(raw || '');
    const match = text.match(/<(?:[\w-]+:)?flowTreeMeta\b([^>]*)>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:[\w-]+:)?flowTreeMeta>/);
    if (!match) continue;
    const attrs = match[1] || '';
    const hashMatch = attrs.match(/topologyHash="([^"]+)"/);
    try {
      const jsonText = match[2].replaceAll(']]]]><![CDATA[>', ']]>');
      return {
        topologyHash: hashMatch ? hashMatch[1] : '',
        document: JSON.parse(jsonText),
      };
    } catch {
      return null;
    }
  }
  return null;
}

function syncNamesFromModel(doc, bpmnModel) {
  const byId = new Map((bpmnModel.nodes || []).map((item) => [item.id, item]));
  const edgeByBranch = new Map();
  for (const edge of bpmnModel.edges || []) {
    const branchId = edge.properties?.extensionAttributes?.['nova:branchId'];
    if (branchId) edgeByBranch.set(branchId, edge);
  }
  doc.id = bpmnModel.id || doc.id;
  doc.name = bpmnModel.name || doc.name;
  doc.engine = bpmnModel.engine || doc.engine;
  if (byId.has(doc.starter.id)) doc.starter.name = byId.get(doc.starter.id).name || doc.starter.name;
  if (byId.has(doc.end.id)) doc.end.name = byId.get(doc.end.id).name || doc.end.name;

  const visit = (steps) => {
    for (const step of steps || []) {
      if (Array.isArray(step.branches)) {
        for (const branch of step.branches) {
          const edge = edgeByBranch.get(branch.id);
          if (edge?.name) branch.name = edge.name;
          visit(branch.steps);
        }
      } else if (byId.has(step.id)) {
        step.name = byId.get(step.id).name || step.name;
      }
    }
  };
  visit(doc.steps);
}

function isFlowNode(node) {
  const kind = NODE_DEFINITIONS[node?.type]?.kind;
  return ['event', 'task', 'container', 'gateway'].includes(kind);
}

function convertBpmnNodeToFlowTreeStep(node, scopeModel, fullModel, options, diagnostics) {
  const extConfig = extractTaggedJson(node.extensionElements, 'nodeConfig');
  const nodeKind = node.properties?.extensionAttributes?.['nova:nodeKind'] || '';

  if (extConfig?.type && !['starter', 'end'].includes(extConfig.type)) {
    return createFlowTreeNode(extConfig.type, {
      id: node.id,
      name: node.name,
      config: extConfig.config || {},
    }, options);
  }

  if (nodeKind === 'cc') {
    return createFlowTreeNode('cc', {
      id: node.id,
      name: node.name,
      config: {
        delegateExpression: node.properties?.implementation || '${novaCcDelegate}',
      },
    }, options);
  }

  if (node.type === 'userTask') {
    const p = node.properties || {};
    const targetType = nodeKind === 'handler' ? 'handler' : 'approver';
    let assigneeType = 'users';
    const targets = { users: [], roles: [], departments: [] };
    let expression = '';
    if (p.candidateGroups) {
      assigneeType = 'roles';
      targets.roles = String(p.candidateGroups).split(',').map((s) => s.trim()).filter(Boolean).map((id) => ({ id, name: id }));
    } else if (p.candidateUsers) {
      assigneeType = 'users';
      targets.users = String(p.candidateUsers).split(',').map((s) => s.trim()).filter(Boolean).map((id) => ({ id, name: id }));
    } else if (p.assignee) {
      if (p.assignee.includes('${')) {
        assigneeType = 'expression';
        expression = p.assignee;
      } else {
        assigneeType = 'users';
        targets.users = [{ id: p.assignee, name: p.assignee }];
      }
    }
    const mode = p.loopType === 'sequential'
      ? 'sequential'
      : p.loopType === 'parallel'
        ? (String(p.completionCondition || '').includes('>= 1') ? 'or' : 'and')
        : 'or';

    return createFlowTreeNode(targetType, {
      id: node.id,
      name: node.name,
      config: {
        assigneeType,
        targets,
        expression,
        ...(targetType === 'handler' ? { completionMode: mode } : { approvalMode: mode }),
      },
    }, options);
  }

  if (node.type === 'timerIntermediateCatchEvent') {
    const p = node.properties || {};
    const config = {};
    if (p.timerType === 'date') {
      config.delayType = 'fixedDate';
      config.fixedDate = p.timerValue || '';
    } else if (p.timerType === 'cycle') {
      config.delayType = 'cron';
      config.cronExpression = p.timerValue || '';
    } else {
      config.delayType = 'duration';
      const match = String(p.timerValue || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/i);
      if (match?.[1]) { config.duration = Number(match[1]); config.unit = 'day'; }
      else if (match?.[2]) { config.duration = Number(match[2]); config.unit = 'hour'; }
      else if (match?.[3]) { config.duration = Number(match[3]); config.unit = 'minute'; }
      else { config.duration = 1; config.unit = 'hour'; }
    }
    return createFlowTreeNode('delay', { id: node.id, name: node.name, config }, options);
  }

  if (node.type === 'serviceTask' || node.type === 'sendTask' || node.type === 'scriptTask' || node.type === 'businessRuleTask') {
    const p = node.properties || {};
    const triggerType = p.implementationType === 'class'
      ? 'serviceClass'
      : p.implementationType === 'expression'
        ? 'expression'
        : 'delegateExpression';
    return createFlowTreeNode('trigger', {
      id: node.id,
      name: node.name,
      config: {
        triggerType,
        implementation: p.implementation || '',
        resultVariable: p.resultVariable || '',
        async: Boolean(p.async),
        retryCycle: p.failedJobRetryTimeCycle || '',
        fields: cloneFlowTree(p.fields || []),
      },
    }, options);
  }

  if (node.type === 'callActivity') {
    const p = node.properties || {};
    return createFlowTreeNode('subFlow', {
      id: node.id,
      name: node.name,
      config: {
        subFlowMode: 'callActivity',
        calledElement: p.calledElement || '',
        inheritBusinessKey: p.inheritBusinessKey !== false,
        inheritVariables: p.inheritVariables !== false,
        inParameters: cloneFlowTree(p.inParameters || []),
        outParameters: cloneFlowTree(p.outParameters || []),
      },
    }, options);
  }

  if (node.type === 'subProcess') {
    const inner = reduceScopeToSteps(fullModel, node.id, options, diagnostics);
    return createFlowTreeNode('subFlow', {
      id: node.id,
      name: node.name,
      config: {
        subFlowMode: 'embedded',
        steps: inner.steps,
      },
    }, options);
  }

  diagnostics.push({
    level: 'warning',
    code: 'unsupported-node-type',
    elementId: node.id,
    message: `BPMN element "${node.name || node.id}" (${node.type}) was mapped as a generic trigger node.`,
  });
  return createFlowTreeNode('trigger', {
    id: node.id,
    name: node.name || node.id,
    config: { triggerType: 'delegateExpression', implementation: '' },
  }, options);
}

function reduceScopeToSteps(fullModel, scopeId, options, diagnostics) {
  const scope = getScopeGraph(fullModel, scopeId);
  const flowNodes = scope.nodes.filter(isFlowNode);
  const byId = new Map(flowNodes.map((n) => [n.id, n]));
  const unsupportedNodes = scope.nodes.filter((n) => ['boundary', 'participant', 'lane'].includes(NODE_DEFINITIONS[n.type]?.kind));
  for (const item of unsupportedNodes) {
    diagnostics.push({
      level: 'error',
      code: 'unsupported-topology-element',
      elementId: item.id,
      message: `Element "${item.name || item.id}" (${item.type}) is not supported in structured FlowTree mode.`,
    });
  }

  const outgoing = new Map(flowNodes.map((n) => [n.id, []]));
  const incoming = new Map(flowNodes.map((n) => [n.id, []]));
  for (const edge of scope.edges) {
    if ((edge.type || 'sequenceFlow') !== 'sequenceFlow') continue;
    if (!byId.has(edge.source) || !byId.has(edge.target)) continue;
    outgoing.get(edge.source).push(edge);
    incoming.get(edge.target).push(edge);
  }

  const starts = flowNodes.filter((n) => NODE_DEFINITIONS[n.type]?.eventStage === 'start');
  const ends = flowNodes.filter((n) => NODE_DEFINITIONS[n.type]?.eventStage === 'end');
  if (starts.length !== 1) {
    diagnostics.push({
      level: 'error',
      code: 'invalid-start-count',
      elementId: starts[0]?.id || null,
      message: `Expected exactly 1 startEvent in scope "${scopeId}", found ${starts.length}.`,
    });
    return { starter: null, steps: [], end: null, compatible: false };
  }
  if (ends.length !== 1) {
    diagnostics.push({
      level: 'error',
      code: 'invalid-end-count',
      elementId: ends[0]?.id || null,
      message: `Expected exactly 1 endEvent in scope "${scopeId}", found ${ends.length}.`,
    });
    return { starter: null, steps: [], end: null, compatible: false };
  }

  // Compute reachable sets from every node to locate immediate join gateways cleanly
  const reachableFrom = (startId) => {
    const visited = new Set();
    const queue = [startId];
    while (queue.length) {
      const id = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);
      for (const edge of outgoing.get(id) || []) queue.push(edge.target);
    }
    return visited;
  };

  const findJoinGateway = (splitId, stopId) => {
    const outEdges = outgoing.get(splitId) || [];
    if (outEdges.length < 2) return null;
    const branchReachSets = outEdges.map((edge) => reachableFrom(edge.target));
    const common = [...branchReachSets[0]].filter((id) => id !== splitId && branchReachSets.every((set) => set.has(id)));
    if (!common.length) return null;
    // Choose the earliest common node (minimum distance along branch 0) that has incoming >= 2
    const dist = new Map();
    const queue = [[outEdges[0].target, 0]];
    while (queue.length) {
      const [id, d] = queue.shift();
      if (dist.has(id)) continue;
      dist.set(id, d);
      if (id === stopId) continue;
      for (const edge of outgoing.get(id) || []) queue.push([edge.target, d + 1]);
    }
    const candidates = common
      .filter((id) => (incoming.get(id) || []).length >= 2)
      .sort((a, b) => (dist.get(a) ?? 999999) - (dist.get(b) ?? 999999));
    return candidates[0] || null;
  };

  const visitedGlobal = new Set();

  const reduceChain = (startNodeId, stopNodeId, activeStack = new Set()) => {
    const steps = [];
    let currentId = startNodeId;
    while (currentId && currentId !== stopNodeId) {
      if (activeStack.has(currentId)) {
        diagnostics.push({
          level: 'error',
          code: 'cycle-detected',
          elementId: currentId,
          message: `Cycle detected at "${currentId}". Structured FlowTree does not support arbitrary graph loops.`,
        });
        return steps;
      }
      if (visitedGlobal.has(currentId)) {
        diagnostics.push({
          level: 'error',
          code: 'cross-branch-merge',
          elementId: currentId,
          message: `Non-structured cross-branch merge detected at "${currentId}".`,
        });
        return steps;
      }
      const node = byId.get(currentId);
      if (!node) break;
      activeStack.add(currentId);
      visitedGlobal.add(currentId);

      const outs = outgoing.get(currentId) || [];
      const def = NODE_DEFINITIONS[node.type];
      if (def?.kind === 'gateway' && outs.length >= 2) {
        const joinId = findJoinGateway(currentId, stopNodeId);
        if (!joinId) {
          diagnostics.push({
            level: 'error',
            code: 'unpaired-gateway',
            elementId: currentId,
            message: `Gateway "${node.name || node.id}" does not reconverge at a single join node.`,
          });
          return steps;
        }
        const routeType = node.type === 'parallelGateway'
          ? 'parallelRoute'
          : node.type === 'inclusiveGateway'
            ? 'inclusiveRoute'
            : 'conditionRoute';
        const routeId = node.properties?.extensionAttributes?.['nova:routeId'] || node.id.replace(/__split$/, '');
        const branches = outs.map((edge, idx) => {
          const branchMeta = extractTaggedJson(edge.extensionElements, 'branchConfig');
          const isDefault = Boolean(edge.isDefault || node.defaultFlowId === edge.id);
          const branchSteps = edge.target === joinId
            ? []
            : reduceChain(edge.target, joinId, new Set(activeStack));
          return createFlowTreeBranch(routeType, {
            id: branchMeta?.id || edge.properties?.extensionAttributes?.['nova:branchId'] || edge.id,
            name: branchMeta?.name || edge.name || undefined,
            priority: branchMeta?.priority || idx + 1,
            isDefault: routeType === 'parallelRoute' ? false : isDefault,
            config: branchMeta?.config || (edge.condition ? { mode: 'expression', expression: edge.condition, conditionGroups: [] } : {}),
            steps: branchSteps,
          }, options);
        });
        const route = createFlowTreeRoute(routeType, {
          id: routeId,
          name: node.name || undefined,
          branches,
        }, options);
        steps.push(route);

        // Advance past join gateway
        if (joinId === stopNodeId) break;
        const joinNode = byId.get(joinId);
        const joinOuts = outgoing.get(joinId) || [];
        if (NODE_DEFINITIONS[joinNode?.type]?.kind === 'gateway') {
          visitedGlobal.add(joinId);
          currentId = joinOuts[0]?.target || null;
        } else {
          // Implicit join directly on a task/end node: continue from joinId itself
          currentId = joinId;
        }
        continue;
      }

      steps.push(convertBpmnNodeToFlowTreeStep(node, scope, fullModel, options, diagnostics));
      if (outs.length > 1) {
        diagnostics.push({
          level: 'error',
          code: 'multiple-outgoing-without-gateway',
          elementId: currentId,
          message: `Node "${node.name || node.id}" has multiple outgoing sequence flows without a gateway.`,
        });
        return steps;
      }
      currentId = outs[0]?.target || null;
    }
    return steps;
  };

  const startNode = starts[0];
  const endNode = ends[0];
  visitedGlobal.add(startNode.id);
  const startOuts = outgoing.get(startNode.id) || [];
  let starter = createFlowTreeNode('starter', {
    id: startNode.id,
    name: startNode.name || undefined,
  }, options);
  let starterCompileMode = 'startEvent';
  let firstStepId = startOuts[0]?.target || null;

  // Detect StartEvent -> UserTask(starter) pattern
  if (firstStepId) {
    const firstNode = byId.get(firstStepId);
    const isMarkedStarter = firstNode?.properties?.extensionAttributes?.['nova:nodeKind'] === 'starter'
      || startNode.properties?.extensionAttributes?.['nova:starterEventFor'] === firstStepId;
    if (firstNode?.type === 'userTask' && isMarkedStarter) {
      const starterMeta = extractTaggedJson(firstNode.extensionElements, 'nodeConfig');
      starter = createFlowTreeNode('starter', {
        id: firstNode.id,
        name: firstNode.name || undefined,
        config: starterMeta?.config || {},
      }, options);
      starterCompileMode = 'startAndUserTask';
      visitedGlobal.add(firstNode.id);
      firstStepId = (outgoing.get(firstNode.id) || [])[0]?.target || null;
    }
  }

  const steps = firstStepId ? reduceChain(firstStepId, endNode.id) : [];
  visitedGlobal.add(endNode.id);

  // Check for unvisited / disconnected nodes
  for (const node of flowNodes) {
    if (!visitedGlobal.has(node.id)) {
      diagnostics.push({
        level: 'error',
        code: 'disconnected-or-unreduced-node',
        elementId: node.id,
        message: `Element "${node.name || node.id}" is disconnected or outside a structured FlowTree block.`,
      });
    }
  }

  const end = createFlowTreeNode('end', {
    id: endNode.id,
    name: endNode.name || undefined,
    config: { documentation: endNode.properties?.documentation || '' },
  }, options);

  return {
    starter,
    starterCompileMode,
    steps,
    end,
    compatible: !diagnostics.some((item) => item.level === 'error'),
  };
}

export function decompileBpmnToFlowTree(modelOrXml, engineHint = null, options = {}) {
  const bpmnModel = typeof modelOrXml === 'string'
    ? importBpmn(modelOrXml, engineHint, options)
    : modelOrXml;
  if (!bpmnModel) {
    return { document: null, compatible: false, diagnostics: [{ level: 'error', code: 'empty-model', elementId: null, message: 'No BPMN model provided.' }], bpmnModel: null };
  }

  // L1 lossless restoration path via embedded <nova:flowTreeMeta>
  const meta = extractMetaTag(bpmnModel.extensionElements);
  if (meta?.document) {
    const restored = normalizeFlowTreeDocument(meta.document, options);
    const expectedHash = computeTopologyFingerprint(restored);
    const nodeIds = new Set((bpmnModel.nodes || []).map((item) => item.id));
    const starterPresent = nodeIds.has(restored.starter.id);
    const endPresent = nodeIds.has(restored.end.id);
    if ((!meta.topologyHash || meta.topologyHash === expectedHash) && starterPresent && endPresent) {
      syncNamesFromModel(restored, bpmnModel);
      return {
        document: restored,
        compatible: true,
        restorationLevel: 'L1-lossless',
        diagnostics: [],
        bpmnModel,
      };
    }
  }

  // L2 general SP-Graph structural decompilation
  const diagnostics = [];
  const reduced = reduceScopeToSteps(bpmnModel, bpmnModel.id, options, diagnostics);
  if (!reduced.compatible || !reduced.starter || !reduced.end) {
    return {
      document: null,
      compatible: false,
      restorationLevel: 'incompatible',
      diagnostics,
      bpmnModel,
    };
  }

  const document = normalizeFlowTreeDocument({
    id: bpmnModel.id,
    name: bpmnModel.name,
    engine: bpmnModel.engine || engineHint || 'flowable',
    description: bpmnModel.properties?.documentation || '',
    starter: reduced.starter,
    steps: reduced.steps,
    end: reduced.end,
    settings: {
      direction: bpmnModel.settings?.direction === 'horizontal' ? 'horizontal' : 'vertical',
      starterCompileMode: reduced.starterCompileMode || 'startAndUserTask',
    },
  }, options);

  return {
    document,
    compatible: true,
    restorationLevel: 'L2-reduced',
    diagnostics,
    bpmnModel,
  };
}
