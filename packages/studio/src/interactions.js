import {
  LAYOUT_DENSITIES,
  NODE_DEFINITIONS,
  STARTER_START_TEMPLATE_ID,
  STARTER_TASK_PRESET,
  createStarterTaskPreset,
  findBoundaryHostAt,
  isBoundaryEventNode,
  isStarterTaskPreset,
  snapBoundaryNodeToHost,
} from '../../core/src/index.js';
import { resolveI18n } from '../../i18n/src/index.js';

export const CREATE_INTENT_MIME = 'application/x-bpmn-nova-create-intent+json';

export function createStarterStartTemplate() {
  return {
    id: STARTER_START_TEMPLATE_ID,
    create({ studio }) {
      const i18n = resolveI18n(studio?.i18n);
      const direction = studio?.model?.settings?.direction === 'vertical' ? 'vertical' : 'horizontal';
      const density = LAYOUT_DENSITIES[studio?.model?.settings?.layoutDensity || 'balanced'] || LAYOUT_DENSITIES.balanced;
      const startDef = NODE_DEFINITIONS.startEvent;
      const taskDef = NODE_DEFINITIONS.userTask;
      const startOffset = { x: -Math.round(startDef.width / 2), y: -Math.round(startDef.height / 2) };
      const starterOffset = direction === 'vertical'
        ? { x: -Math.round(taskDef.width / 2), y: startOffset.y + startDef.height + density.rankGap }
        : { x: startOffset.x + startDef.width + density.rankGap, y: -Math.round(taskDef.height / 2) };
      return {
        nodes: [
          { key: 'start', nodeType: 'startEvent', offset: startOffset },
          { key: 'starter', nodeType: 'userTask', offset: starterOffset, preset: createStarterTaskPreset({ i18n }) },
        ],
        edges: [{ source: 'start', target: 'starter' }],
      };
    },
  };
}

export class TemplateRegistry {
  constructor(templates = []) { this._templates = new Map(); for (const template of templates) this.register(template); }
  register(template) {
    if (!template?.id || typeof template.create !== 'function') throw new Error('Template requires id and create().');
    this._templates.set(template.id, template);
    return () => this._templates.delete(template.id);
  }
  resolve(id) { return this._templates.get(id) || null; }
  list() { return [...this._templates.values()]; }
}

export class InteractionController {
  constructor({ studio, templates = new TemplateRegistry() } = {}) {
    if (!studio) throw new Error('InteractionController requires a studio controller.');
    this.studio = studio;
    this.templates = templates;
    this._activeDragSession = null;
  }

  setActiveDragSession(session) { this._activeDragSession = session || null; }
  getActiveDragSession() { return this._activeDragSession; }
  clearActiveDragSession() { this._activeDragSession = null; }

  beginCreate(intent) {
    if (!intent || !['node', 'template', 'action'].includes(intent.kind)) throw new Error('Unsupported create intent.');
    const copy = intent.kind === 'action' ? { ...intent } : JSON.parse(JSON.stringify(intent));
    return Object.freeze({ intent: copy, startedAt: Date.now() });
  }

  serialize(session) {
    if (session?.intent?.kind === 'action') throw new Error('Action intents are click-only and cannot be serialized for drag and drop.');
    return JSON.stringify(session.intent);
  }
  deserialize(value) { return this.beginCreate(JSON.parse(value)); }

  /**
   * Node-limit gate shared by drop() and palette availability. Returns a
   * readable reason when creating this intent would exceed
   * config.modeling.nodeLimits, otherwise null. Templates are judged by their
   * combined per-type counts, matching createTemplate().
   */
  createBlockedReason(intent, point = null) {
    if (!intent || typeof this.studio?.canAddNode !== 'function') return null;
    if (intent.kind === 'node') {
      return this.studio.canAddNode(intent.nodeType, 1, intent.preset)
        ? null
        : this._nodeLimitReason(intent.nodeType, 1, intent.preset);
    }
    if (intent.kind !== 'template') return null;
    const template = this._resolveTemplate(intent.templateId);
    if (!template) return null;
    let definition;
    try {
      definition = template.create({ studio: this.studio, point: point || { x: 0, y: 0 }, intent });
    } catch {
      // A host template that cannot be built without a real drop point keeps
      // its current behaviour instead of being silently disabled.
      return null;
    }
    return this.templateLimitReason(definition);
  }

  /** Readable reason when a template definition would exceed node limits. */
  templateLimitReason(definition) {
    if (typeof this.studio?.canAddNode !== 'function') return null;
    const counts = new Map();
    let starterCount = 0;
    for (const spec of definition?.nodes || []) {
      if (!spec?.nodeType) continue;
      counts.set(spec.nodeType, (counts.get(spec.nodeType) || 0) + 1);
      if (isStarterTaskPreset(spec.nodeType, spec.preset)) starterCount += 1;
    }
    for (const [nodeType, count] of counts) {
      if (!this.studio.canAddNode(nodeType, count)) return this._nodeLimitReason(nodeType, count);
    }
    if (starterCount > 0 && !this.studio.canAddNode('userTask', starterCount, STARTER_TASK_PRESET.preset)) {
      return this._nodeLimitReason('userTask', starterCount, STARTER_TASK_PRESET.preset);
    }
    return null;
  }

  _resolveTemplate(templateId) {
    return this.templates.resolve(templateId) || (templateId === STARTER_START_TEMPLATE_ID ? createStarterStartTemplate() : null);
  }

  _nodeLimitReason(nodeType, count = 1, preset = null) {
    const reason = this.studio.nodeLimitReason?.(nodeType, count, preset);
    if (reason) return reason;
    const i18n = resolveI18n(this.studio?.i18n);
    const label = isStarterTaskPreset(nodeType, preset)
      ? i18n.t('elementTypes.starterTask')
      : i18n.elementTypeLabel(nodeType, NODE_DEFINITIONS[nodeType]?.label);
    return i18n.t('modeling.nodeLimitReached', {
      label,
      nodeType,
    });
  }

  drop(session, pointer, canvas) {
    this.clearActiveDragSession();
    if (this.studio?.readOnly) return null;
    if (!session?.intent || !canvas?.clientToWorld) throw new Error('Drop requires a create session and canvas coordinate adapter.');
    const point = canvas.clientToWorld(pointer.clientX, pointer.clientY);
    const intent = session.intent;
    if (intent.kind === 'node') {
      // UI drops must not throw into DOM event callbacks when the type is
      // disallowed or its node limit is already reached.
      if (this.createBlockedReason(intent)) return null;
      const definition = NODE_DEFINITIONS[intent.nodeType];
      if (definition && isBoundaryEventNode({ type: intent.nodeType }) && !intent.preset?.properties?.attachedToRef) {
        const host = findBoundaryHostAt(this.studio.model, point, { scopeId: this.studio.activeScopeId });
        if (host) {
          const snapped = snapBoundaryNodeToHost({ width: definition.width, height: definition.height }, host, point);
          const preset = {
            ...(intent.preset || {}),
            properties: { ...(intent.preset?.properties || {}), attachedToRef: host.id },
          };
          return this.studio.commands.createNode({
            nodeType: intent.nodeType,
            point: { x: snapped.x, y: snapped.y },
            preset,
          });
        }
      }
      const centered = definition ? { x: point.x - definition.width / 2, y: point.y - definition.height / 2 } : point;
      return this.studio.commands.createNode({ nodeType: intent.nodeType, point: centered, preset: intent.preset });
    }
    if (intent.kind === 'template') {
      const template = this._resolveTemplate(intent.templateId);
      if (!template) throw new Error(`Unknown template: ${intent.templateId}`);
      const definition = template.create({ studio: this.studio, point, intent });
      // Same guard as nodes: a template that would exceed a node limit returns
      // null instead of throwing into the drop event, and commits nothing.
      if (this.templateLimitReason(definition)) return null;
      return this.studio.commands.createTemplate(definition, point);
    }
    return intent.run?.({ studio: this.studio, point }) || null;
  }
}

export function createTemplateRegistry(templates) { return new TemplateRegistry(templates); }
export function createDefaultTemplateRegistry(templates = []) {
  return new TemplateRegistry([createStarterStartTemplate(), ...(templates || [])]);
}
export function createInteractionController(options) { return new InteractionController(options); }
