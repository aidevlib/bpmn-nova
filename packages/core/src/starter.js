import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';
import { LAYOUT_DENSITIES } from './layout.js';
import { createEdge, createEmptyProcess, createNode, NODE_DEFINITIONS } from './model.js';

export const NOVA_NODE_KIND_ATTR = 'nova:nodeKind';
export const STARTER_NODE_KIND = 'starter';
export const STARTER_START_TEMPLATE_ID = 'nova.starterStart';

/** Read explicit nova:nodeKind marker from a node or preset object. */
export function readExplicitNodeKind(target) {
  if (!target || typeof target !== 'object') return '';
  const fromProps = target.properties?.extensionAttributes?.[NOVA_NODE_KIND_ATTR];
  if (typeof fromProps === 'string' && fromProps.trim()) return fromProps.trim();
  const fromAttrs = Array.isArray(target.unknownAttributes)
    ? target.unknownAttributes.find((attr) => attr?.name === NOVA_NODE_KIND_ATTR)?.value
    : '';
  return typeof fromAttrs === 'string' && fromAttrs.trim() ? fromAttrs.trim() : '';
}

/** Check whether a create-preset or node payload represents a Starter task. */
export function isStarterTaskPreset(nodeType, preset = null) {
  if (nodeType !== 'userTask') return false;
  return readExplicitNodeKind(preset) === STARTER_NODE_KIND;
}

export const STARTER_TASK_PRESET = Object.freeze({
  id: 'starterTask',
  labelKey: 'elementTypes.starterTask',
  get label() {
    return DEFAULT_I18N.t('elementTypes.starterTask');
  },
  iconId: 'node.starterTask',
  nodeType: 'userTask',
  preset: Object.freeze({
    properties: Object.freeze({
      extensionAttributes: Object.freeze({
        [NOVA_NODE_KIND_ATTR]: STARTER_NODE_KIND,
      }),
    }),
  }),
});

/** Build a localized starter node preset payload for createNode/quickAdd/palette. */
export function createStarterTaskPreset(options = null) {
  const i18n = resolveI18n(options);
  return {
    name: i18n.t('elementTypes.starterTask'),
    properties: {
      extensionAttributes: {
        [NOVA_NODE_KIND_ATTR]: STARTER_NODE_KIND,
      },
    },
  };
}

function isStartEventNode(node) {
  return Boolean(node && (node.type === 'startEvent' || NODE_DEFINITIONS[node.type]?.eventStage === 'start'));
}

function resolveTopologyStarterTask(model) {
  if (!model || !Array.isArray(model.nodes) || !Array.isArray(model.edges)) return null;
  const nodeById = new Map(model.nodes.map((node) => [node.id, node]));
  const rootId = model.id;
  const startNodes = model.nodes.filter(isStartEventNode).sort((a, b) => {
    const aPlainStart = a.type === 'startEvent' ? 0 : 1;
    const bPlainStart = b.type === 'startEvent' ? 0 : 1;
    if (aPlainStart !== bPlainStart) return aPlainStart - bPlainStart;
    const aRoot = (a.scopeId || rootId) === rootId ? 0 : 1;
    const bRoot = (b.scopeId || rootId) === rootId ? 0 : 1;
    return aRoot - bRoot;
  });

  for (const startNode of startNodes) {
    for (const edge of model.edges) {
      if ((edge.type || 'sequenceFlow') !== 'sequenceFlow' || edge.source !== startNode.id) continue;
      const target = nodeById.get(edge.target);
      // Skip userTasks with another explicit role (e.g. FlowTree startEvent-only first approver).
      if (target?.type === 'userTask' && !readExplicitNodeKind(target)) {
        return target;
      }
    }
  }
  return null;
}

/** Find all effective Starter userTask nodes in the process model. */
export function findStarterTasks(model, options = {}) {
  if (options?.enabled === false || !model || !Array.isArray(model.nodes)) return [];
  const explicit = model.nodes.filter(
    (node) => node?.type === 'userTask' && readExplicitNodeKind(node) === STARTER_NODE_KIND,
  );
  if (explicit.length > 0) return explicit;
  if (options?.detectFromTopology === false) return [];
  const inferred = resolveTopologyStarterTask(model);
  return inferred ? [inferred] : [];
}

/** Find the primary Starter userTask node in the process model, or null. */
export function findStarterTask(model, options = {}) {
  return findStarterTasks(model, options)[0] || null;
}

/** Determine whether a BPMN node acts as a Starter task. */
export function isStarterTask(node, model = null, options = {}) {
  if (options?.enabled === false || !node || node.type !== 'userTask') return false;
  const explicitKind = readExplicitNodeKind(node);
  if (explicitKind === STARTER_NODE_KIND) return true;
  if (explicitKind) return false;
  if (options?.detectFromTopology === false || !model || !Array.isArray(model.nodes)) return false;
  const found = findStarterTask(model, { detectFromTopology: true, enabled: true });
  return Boolean(found && found.id === node.id);
}

/** Check whether a Starter node has at least one direct incoming sequenceFlow from a start event. */
export function isStarterDirectlyAfterStart(node, model) {
  if (!node || !model || !Array.isArray(model.nodes) || !Array.isArray(model.edges)) return false;
  const nodeById = new Map(model.nodes.map((item) => [item.id, item]));
  return model.edges.some((edge) => {
    if ((edge.type || 'sequenceFlow') !== 'sequenceFlow' || edge.target !== node.id) return false;
    return isStartEventNode(nodeById.get(edge.source));
  });
}

/** Create an initial BPMN process model pre-seeded with StartEvent -> Starter UserTask. */
export function createApprovalStarterProcess(engine = 'flowable', options = null) {
  const model = createEmptyProcess(engine, options);
  const i18n = resolveI18n(options);
  const direction = options?.direction === 'vertical' ? 'vertical' : 'horizontal';
  const startDef = NODE_DEFINITIONS.startEvent;
  const taskDef = NODE_DEFINITIONS.userTask;
  const gap = LAYOUT_DENSITIES.balanced.rankGap;
  const startNode = direction === 'vertical'
    ? createNode('startEvent', 220, 100, { id: 'StartEvent_1' }, { i18n })
    : createNode('startEvent', 120, 180, { id: 'StartEvent_1' }, { i18n });
  const starterX = direction === 'vertical'
    ? Math.round(startNode.x + (startDef.width - taskDef.width) / 2)
    : startNode.x + startDef.width + gap;
  const starterY = direction === 'vertical'
    ? startNode.y + startDef.height + gap
    : Math.round(startNode.y + (startDef.height - taskDef.height) / 2);
  const starterNode = createNode('userTask', starterX, starterY, {
    id: 'UserTask_Starter',
    ...createStarterTaskPreset({ i18n }),
  }, { i18n });
  model.nodes.push(startNode, starterNode);
  model.edges.push(createEdge(startNode.id, starterNode.id, { id: 'Flow_Start' }));
  if (options?.direction) model.settings.direction = direction;
  return model;
}
