import assert from 'node:assert/strict';
import {
  createDefaultIconRegistry,
  hydrateIcons,
  createDefaultPaletteRegistry,
  createInteractionController,
  createStudioController,
  createTemplateRegistry,
  createEmptyProcess,
} from '../packages/studio/src/index.js';
import { createDefaultPropertiesRegistry } from '../packages/properties/src/index.js';
import { propertyEntry, propertyGroup } from '../packages/properties-core/src/index.js';

const model = createEmptyProcess('flowable');
const studio = createStudioController({ model });

// Icons use stable ids and SVG geometry instead of font-dependent Unicode glyphs.
const icons = createDefaultIconRegistry();
const userTaskIcon = icons.resolve('node.userTask');
assert.equal(userTaskIcon.id, 'node.userTask');
assert.equal(userTaskIcon.viewBox, '0 0 24 24');
assert.ok(userTaskIcon.paths.length > 0);
icons.register({ id: 'company.approval', viewBox: '0 0 24 24', paths: [{ d: 'M4 12h16' }] });
assert.equal(icons.resolve('company.approval').id, 'company.approval');

const uiIconIds = [
  'ui.chevron', 'ui.check', 'ui.undo', 'ui.redo', 'ui.magic', 'ui.layoutHorizontal', 'ui.layoutVertical',
  'ui.routeRounded', 'ui.routeSmooth', 'ui.zoomIn', 'ui.zoomOut', 'ui.fitView', 'ui.locate',
  'ui.add', 'ui.connect', 'ui.close', 'ui.delete', 'ui.design', 'ui.preview', 'ui.trace',
  'ui.alignLeft', 'ui.alignCenterHorizontal', 'ui.alignRight', 'ui.alignTop', 'ui.alignCenterVertical', 'ui.alignBottom',
  'ui.distributeHorizontal', 'ui.distributeVertical', 'ui.layoutSelection', 'ui.rerouteSelection', 'ui.fitSelection',
  'ui.pointer', 'ui.marquee', 'ui.hand',
];
for (const id of uiIconIds) {
  const descriptor = icons.resolve(id, null);
  assert.equal(descriptor?.id, id, `${id} must be part of the default SVG registry`);
  assert.equal(descriptor?.viewBox, '0 0 24 24');
}

const customChevron = { id: 'ui.chevron', viewBox: '0 0 24 24', paths: [{ d: 'M4 8l8 8 8-8' }] };
const overriddenIcons = createDefaultIconRegistry([customChevron]);
assert.equal(overriddenIcons.resolve('ui.chevron', null).paths[0].d, customChevron.paths[0].d, 'custom UI icons must override defaults by stable id');

const previousDocument = globalThis.document;
const makeSvgNode = (namespaceURI, tagName) => ({
  namespaceURI,
  tagName,
  attributes: {},
  children: [],
  style: {},
  setAttribute(name, value) { this.attributes[name] = String(value); },
  appendChild(child) { this.children.push(child); },
});
globalThis.document = { createElementNS: makeSvgNode };
const iconHost = {
  dataset: { icon: 'ui.chevron' },
  children: [],
  querySelector(selector) { return selector === 'svg' ? this.children.find((child) => child.tagName === 'svg') || null : null; },
  replaceChildren(...children) { this.children = children; },
  appendChild(child) { this.children.push(child); },
};
hydrateIcons({ querySelectorAll: () => [iconHost] }, icons);
const hydratedSvg = iconHost.children[0];
assert.equal(hydratedSvg.tagName, 'svg');
assert.equal(hydratedSvg.attributes['aria-hidden'], 'true');
hydrateIcons({ querySelectorAll: () => [iconHost] }, icons);
assert.equal(iconHost.children[0], hydratedSvg, 'hydration must be idempotent');
const missingIconHost = {
  dataset: { icon: 'ui.notRegistered' },
  children: [],
  querySelector() { return null; },
  replaceChildren(...children) { this.children = children; },
  appendChild(child) { this.children.push(child); },
};
hydrateIcons({ querySelectorAll: () => [missingIconHost] }, icons);
assert.equal(missingIconHost.children.length, 0, 'missing UI icons must not fall back to a BPMN node glyph');
assert.equal(missingIconHost.dataset.iconMissing, 'true');
globalThis.document = previousDocument;

// Palette providers are composable and can insert/replace/remove sections and items.
const palette = createDefaultPaletteRegistry();
palette.registerProvider(900, {
  id: 'company-palette',
  getSections() {
    return [{
      id: 'company',
      label: '公司组件',
      position: { before: 'favorites' },
      items: [{
        id: 'department-approval',
        label: '部门审批',
        iconId: 'company.approval',
        create: { kind: 'node', nodeType: 'userTask', preset: { name: '部门审批' } },
      }],
    }];
  },
});
const sections = palette.resolve({ studio });
assert.equal(sections[0].id, 'company');
assert.equal(sections[0].items[0].create.preset.name, '部门审批');
assert.ok(sections.find((section) => section.id === 'tasks'));

// A multi-node template is created in one history transaction and one drop conversion.
const templates = createTemplateRegistry();
templates.register({
  id: 'approval-chain',
  label: '两级审批',
  create() {
    return {
      nodes: [
        { key: 'first', nodeType: 'userTask', offset: { x: 0, y: 0 }, preset: { name: '部门审批' } },
        { key: 'second', nodeType: 'userTask', offset: { x: 340, y: 0 }, preset: { name: '财务审批' } },
      ],
      edges: [{ source: 'first', target: 'second' }],
    };
  },
});
const interactions = createInteractionController({ studio, templates });
let actionPoint = null;
interactions.drop(interactions.beginCreate({ kind: 'action', run: ({ point }) => { actionPoint = point; } }), { clientX: 5, clientY: 8 }, { clientToWorld: (x, y) => ({ x, y }) });
assert.deepEqual(actionPoint, { x: 5, y: 8 });
const session = interactions.beginCreate({ kind: 'template', templateId: 'approval-chain' });
const result = interactions.drop(session, { clientX: 400, clientY: 300 }, {
  clientToWorld(x, y) { return { x: x - 100, y: y - 50 }; },
});
assert.equal(result.nodes.length, 2);
assert.equal(result.edges.length, 1);
assert.equal(studio.model.nodes.length, 2);
assert.ok(Array.isArray(studio.validate()));
assert.equal(studio.getState().selection.kind, 'multi');
studio.undo();
assert.equal(studio.model.nodes.length, 0, 'template creation must undo as one transaction');
studio.redo();
assert.equal(studio.model.nodes.length, 2);

// No selection is distinct from the process selection; profile filtering is explicit.
const properties = createDefaultPropertiesRegistry({ studio });
studio.select(null);
assert.equal(properties.getGroups().context.kind, 'none');
assert.equal(properties.getGroups().groups.length, 0);
studio.select({ kind: 'process', id: studio.model.id });
const business = properties.getGroups();
assert.equal(business.context.kind, 'process');
assert.ok(!business.groups.some((group) => group.id === 'extension-elements'));
const canvasDisplay = business.groups.find((group) => group.id === 'canvas-display');
assert.equal(canvasDisplay?.label, '画布显示');
assert.deepEqual(canvasDisplay?.entries.map((entry) => entry.id), ['show-grid', 'grid-size', 'snap-to-grid', 'alignment-guides']);
assert.equal(business.groups.find((group) => group.id === 'nova-layout')?.label, '布局与连线');
assert.ok(business.groups.some((group) => group.id === 'global-resources'));

const engineEntry = business.groups.find((group) => group.id === 'basic')?.entries.find((entry) => entry.id === 'engine');
assert.equal(engineEntry?.type, 'select', 'the process engine must be editable from process properties');
assert.deepEqual(engineEntry?.options, [
  { value: 'flowable', label: 'Flowable' },
  { value: 'activiti', label: 'Activiti' },
]);
properties.setValue(engineEntry, 'activiti', business.context);
assert.equal(studio.model.engine, 'activiti');
studio.undo();
assert.equal(studio.model.engine, 'flowable', 'engine changes from properties must participate in history');

const showGridEntry = canvasDisplay.entries.find((entry) => entry.id === 'show-grid');
properties.setValue(showGridEntry, false, business.context);
assert.equal(studio.model.settings.showGrid, false, 'canvas settings must update through the process command boundary');
studio.undo();
assert.equal(studio.model.settings.showGrid, true, 'canvas setting changes must participate in undo');
studio.redo();
assert.equal(studio.model.settings.showGrid, false, 'canvas setting changes must participate in redo');

const selectedNode = studio.model.nodes[0];
studio.select({ kind: 'node', id: selectedNode.id });
const nodeGroups = properties.getGroups().groups.map((group) => group.id);
for (const processOnlyGroup of ['canvas-display', 'nova-layout', 'global-resources']) {
  assert.ok(!nodeGroups.includes(processOnlyGroup), `${processOnlyGroup} must not leak into node properties`);
}

studio.select({ kind: 'process', id: studio.model.id });
studio.setPropertiesProfile('developer');
const developer = properties.getGroups();
assert.ok(developer.groups.some((group) => group.id === 'extension-elements'));
assert.ok(developer.groups.some((group) => group.id === 'flowable-process-execution'), 'developer process properties must retain Flowable execution listeners');

const unregisterCanvasOverride = properties.registerProvider(100, {
  id: 'company-canvas-properties',
  appliesTo: { kind: 'process' },
  getGroups() {
    return [
      propertyGroup({ id: 'remove-default-canvas', label: '移除默认画布', alwaysShow: true, position: { remove: 'canvas-display' } }),
      propertyGroup({ id: 'company-layout', label: '企业布局', position: { replace: 'nova-layout' }, entries: [propertyEntry({ id: 'company-spacing', label: '企业间距', path: 'settings.gridSize' })] }),
    ];
  },
});
const customizedProcessGroups = properties.getGroups().groups;
assert.ok(!customizedProcessGroups.some((group) => group.id === 'canvas-display'), 'custom providers must be able to remove the default canvas group');
assert.ok(!customizedProcessGroups.some((group) => group.id === 'nova-layout'), 'custom providers must be able to replace the default layout group');
assert.ok(customizedProcessGroups.some((group) => group.id === 'company-layout'), 'replacement canvas groups must be rendered');
unregisterCanvasOverride();

studio.destroy();
console.log('✓ customization protocol tests passed');
