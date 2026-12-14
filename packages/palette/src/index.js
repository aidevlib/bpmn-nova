import { NODE_DEFINITIONS, PALETTE_GROUPS, PARALLEL_GATEWAY_PRESETS, STARTER_START_TEMPLATE_ID, STARTER_TASK_PRESET, createStarterTaskPreset } from '../../core/src/index.js';
import { resolveI18n } from '../../i18n/src/index.js';
import { resolveNodeVisual } from '../../icons/src/index.js';

function insert(records, record) {
  if (!record?.id) return records;
  const position = record.position || {};
  if (position.remove) return records.filter((item) => item.id !== position.remove && item.id !== record.id);
  const next = [...records];
  let index = next.length;
  const existing = next.findIndex((item) => item.id === record.id);
  if (existing >= 0) { index = existing; next.splice(existing, 1); }
  if (position.replace) {
    const target = next.findIndex((item) => item.id === position.replace);
    if (target >= 0) { index = target; next.splice(target, 1); }
  } else if (position.prepend) index = 0;
  else if (position.before) { const target = next.findIndex((item) => item.id === position.before); if (target >= 0) index = target; }
  else if (position.after) { const target = next.findIndex((item) => item.id === position.after); if (target >= 0) index = target + 1; }
  index = Math.max(0, Math.min(index, next.length));
  next.splice(index, 0, record);
  return next;
}

export class PaletteRegistry {
  constructor() { this._providers = []; }

  registerProvider(priority = 500, provider) {
    if (typeof priority === 'object') { provider = priority; priority = provider.priority ?? 500; }
    if (!provider?.id) throw new Error('Palette provider requires an id.');
    const record = { priority, provider, order: this._providers.length };
    this._providers.push(record);
    this._providers.sort((a, b) => b.priority - a.priority || a.order - b.order);
    return () => { this._providers = this._providers.filter((item) => item !== record); };
  }

  resolve(context = {}) {
    let sections = [];
    // Resolve low priority first so higher-priority providers can intentionally
    // replace or reposition default sections/items.
    for (const { provider } of [...this._providers].reverse()) {
      const output = typeof provider.getSections === 'function' ? provider.getSections(context) : provider.sections;
      for (const rawSection of output || []) {
        if (!rawSection || (typeof rawSection.visible === 'function' && !rawSection.visible(context))) continue;
        const previous = sections.find((section) => section.id === rawSection.id);
        let items = previous?.items || [];
        for (const item of rawSection.items || []) {
          if (!item || (typeof item.visible === 'function' && !item.visible(context))) continue;
          items = insert(items, item);
        }
        sections = insert(sections, { ...previous, ...rawSection, items });
      }
    }
    return sections;
  }
}

export const defaultBpmnPaletteProvider = {
  id: 'bpmn-default-palette',
  priority: 100,
  getSections(context = {}) {
    const i18n = resolveI18n(context.i18n || context.studio?.i18n || context);
    const starterConfig = context.studio?.getState?.().starterTask;
    const starterEnabled = starterConfig?.enabled !== false
      && context.studio?.allowsNodeType?.('userTask') !== false;
    const inRootScope = !context.studio || !context.studio.activeScopeId || context.studio.activeScopeId === context.studio.model?.id;
    const bundledInFavorites = context.surface !== 'quick-menu'
      && starterEnabled
      && starterConfig?.paletteMode === 'bundled'
      && inRootScope
      && context.studio?.allowsNodeType?.('startEvent') !== false
      && context.studio?.allowsEdgeType?.('sequenceFlow') !== false;
    return PALETTE_GROUPS.map((group) => {
      const items = [];
      for (const nodeType of group.types.filter((type) => context.studio?.allowsNodeType?.(type) !== false)) {
        if (nodeType === 'startEvent' && group.id === 'favorites' && bundledInFavorites) {
          const bundleLabel = i18n.t('palette.starterStartBundle');
          items.push({
            id: 'template-starterStart',
            role: 'starter',
            label: bundleLabel,
            description: i18n.t('palette.starterStartBundleDesc'),
            iconId: 'node.starterStartBundle',
            keywords: ['starterStart', 'startEvent', 'starter', 'initiator', bundleLabel],
            create: {
              kind: 'template',
              templateId: STARTER_START_TEMPLATE_ID,
            },
          });
          continue;
        }
        if (nodeType === 'userTask' && starterEnabled && (group.id === 'tasks' || (group.id === 'favorites' && !bundledInFavorites))) {
          const starterLabel = i18n.t('elementTypes.starterTask');
          items.push({
            id: 'node-starterTask',
            role: 'starter',
            label: starterLabel,
            description: i18n.t('palette.starterTaskDesc'),
            iconId: STARTER_TASK_PRESET.iconId,
            keywords: ['starterTask', 'starter', 'initiator', 'userTask', starterLabel],
            create: {
              kind: 'node',
              nodeType: STARTER_TASK_PRESET.nodeType,
              preset: createStarterTaskPreset({ i18n }),
            },
          });
        }
        if (nodeType === 'parallelGateway') {
          const divergingLabel = i18n.t('elementTypes.parallelDiverging');
          const convergingLabel = i18n.t('elementTypes.parallelConverging');
          items.push({
            id: 'node-parallelGateway',
            label: divergingLabel,
            description: i18n.t('palette.parallelDivergingDesc'),
            iconId: PARALLEL_GATEWAY_PRESETS.diverging.iconId,
            create: {
              kind: 'node',
              nodeType,
              preset: {
                ...PARALLEL_GATEWAY_PRESETS.diverging.preset,
                name: divergingLabel,
              },
            },
          }, {
            id: 'node-parallelGateway-converging',
            label: convergingLabel,
            description: i18n.t('palette.parallelConvergingDesc'),
            iconId: PARALLEL_GATEWAY_PRESETS.converging.iconId,
            create: {
              kind: 'node',
              nodeType,
              preset: {
                ...PARALLEL_GATEWAY_PRESETS.converging.preset,
                name: convergingLabel,
              },
            },
          });
          continue;
        }
        items.push({
          id: `node-${nodeType}`,
          label: i18n.elementTypeLabel(nodeType, NODE_DEFINITIONS[nodeType].label),
          description: NODE_DEFINITIONS[nodeType].bpmnType,
          iconId: resolveNodeVisual(nodeType, { surface: 'palette' }).iconId,
          create: { kind: 'node', nodeType },
        });
      }
      return { id: group.id, label: i18n.t(`palette.groups.${group.id}`), collapsed: group.id !== 'favorites', items };
    }).filter((section) => section.items.length);
  },
};

export function createPaletteRegistry() { return new PaletteRegistry(); }
export function createDefaultPaletteRegistry({ providers = [] } = {}) {
  const registry = createPaletteRegistry();
  registry.registerProvider(defaultBpmnPaletteProvider.priority, defaultBpmnPaletteProvider);
  for (const provider of providers) registry.registerProvider(provider.priority ?? 500, provider);
  return registry;
}
export * from './panel.js';
