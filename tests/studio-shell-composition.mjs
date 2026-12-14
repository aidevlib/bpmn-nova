import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  BpmnStudioShell,
  createEmptyProcess,
  createStudioController,
} from '../packages/studio/src/index.js';

function createClassList() {
  const values = new Set();
  return {
    add(...names) { names.forEach((name) => values.add(name)); },
    remove(...names) { names.forEach((name) => values.delete(name)); },
    toggle(name, force) {
      const enabled = force === undefined ? !values.has(name) : Boolean(force);
      if (enabled) values.add(name);
      else values.delete(name);
      return enabled;
    },
    contains(name) { return values.has(name); },
  };
}

function createStyle() {
  const values = new Map();
  return {
    colorScheme: '',
    setProperty(name, value) { values.set(name, String(value)); },
    getPropertyValue(name) { return values.get(name) || ''; },
    removeProperty(name) { values.delete(name); },
  };
}

function createRoot() {
  const attributes = new Map();
  return {
    classList: createClassList(),
    dataset: {},
    style: createStyle(),
    innerHTML: '',
    getAttribute(name) { return attributes.get(name) ?? null; },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    removeAttribute(name) { attributes.delete(name); },
  };
}

const originalAnimationFrame = globalThis.requestAnimationFrame;
globalThis.requestAnimationFrame = (callback) => { callback(); return 1; };

try {
  const studio = createStudioController({ model: createEmptyProcess('flowable') });
  const root = createRoot();
  let layoutContext = null;
  const shell = new BpmnStudioShell({
    container: root,
    studio,
    layout(context) { layoutContext = context; },
  });

  assert.equal(layoutContext.shell, shell);
  assert.equal(layoutContext.actions, shell.actions);
  assert.deepEqual(layoutContext.getState().model, studio.model);
  assert.ok(Object.isFrozen(shell.actions), 'the toolbar Interface must be stable and immutable');
  assert.deepEqual(shell.actions.validate(), studio.validate());

  studio.createNode({ nodeType: 'userTask', point: { x: 120, y: 120 } });
  assert.equal(shell.actions.undo(), true);
  assert.equal(studio.model.nodes.length, 0);
  assert.equal(shell.actions.redo(), true);
  assert.equal(studio.model.nodes.length, 1);
  const xml = shell.actions.exportXml('flowable');
  assert.match(xml, /<bpmn:definitions/);
  assert.throws(() => shell.actions.importXml(xml, 'flowable'), /DOMParser/, 'import errors must retain the Controller semantics');
  assert.throws(() => shell.setRegions({ right: 'hidden' }), /custom layout/);

  shell.destroy();
  studio.destroy();

  const invalidStudio = createStudioController({ model: createEmptyProcess('flowable') });
  assert.throws(() => new BpmnStudioShell({
    container: createRoot(),
    studio: invalidStudio,
    layout() {},
    regions: {},
  }), /layout.*regions/);
  invalidStudio.destroy();

  let fitCount = 0;
  const regionShell = Object.assign(Object.create(BpmnStudioShell.prototype), {
    container: createRoot(),
    mode: 'design',
    _usesCustomLayout: false,
    _regions: { header: 'default', left: 'default', right: 'default', footer: 'default' },
    _header: { hidden: false },
    _left: { hidden: false },
    _right: { hidden: false },
    _footer: { hidden: false },
    _body: { classList: createClassList() },
    _canvasColumn: { classList: createClassList() },
    _fitActive() { fitCount += 1; },
  });

  const hidden = regionShell.setRegions({ header: 'hidden', right: 'hidden', footer: 'hidden' });
  assert.ok(Object.isFrozen(hidden));
  assert.equal(regionShell._header.hidden, true);
  assert.equal(regionShell._right.hidden, true);
  assert.equal(regionShell._footer.hidden, true);
  assert.equal(regionShell._left.hidden, false);
  assert.equal(regionShell.container.classList.contains('is-header-hidden'), true);
  assert.equal(regionShell._body.classList.contains('is-right-hidden'), true);
  assert.equal(regionShell._canvasColumn.classList.contains('is-footer-hidden'), true);
  assert.equal(fitCount, 0);

  regionShell.setRegions({ header: 'default', left: 'hidden', right: 'default', footer: 'default' });
  assert.equal(regionShell._header.hidden, false);
  assert.equal(regionShell._left.hidden, true);
  assert.equal(regionShell._right.hidden, false);
  assert.equal(regionShell._footer.hidden, false);
  assert.throws(() => regionShell.setRegions({ right: 'collapsed' }), /right.*default.*hidden/);
  assert.throws(() => regionShell.setRegions({ sidebar: 'hidden' }), /Unknown Studio Shell region/);

  const [shellSource, studioTypes, styles, vueSource, vueTypes, reactSource, reactTypes] = await Promise.all([
    readFile(new URL('../packages/studio/src/shell.js', import.meta.url), 'utf8'),
    readFile(new URL('../packages/studio/src/index.d.ts', import.meta.url), 'utf8'),
    readFile(new URL('../packages/studio/src/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../packages/vue/src/index.js', import.meta.url), 'utf8'),
    readFile(new URL('../packages/vue/src/index.d.ts', import.meta.url), 'utf8'),
    readFile(new URL('../packages/react/src/index.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../packages/react/src/index.d.ts', import.meta.url), 'utf8'),
  ]);

  assert.match(shellSource, /else if \(this\.slots\.headerStart\)/);
  assert.match(shellSource, /undo: \(\) => this\.studio\.undo\(\)/);
  assert.match(studioTypes, /readonly actions: StudioShellActions/);
  assert.match(studioTypes, /validate\(\): StudioValidationIssue\[\]/);
  assert.match(styles, /\.nova-studio-body\.is-left-hidden\.is-right-hidden\s*\{[^}]*grid-template-columns:\s*minmax\(320px, 1fr\)/s);
  assert.match(styles, /\.nova-studio-shell\.is-header-hidden\s*\{[^}]*grid-template-rows:\s*minmax\(0, 1fr\)/s);
  assert.match(vueSource, /\bTeleport\b/);
  assert.match(vueSource, /export const BpmnPalettePanel/);
  assert.match(vueTypes, /'header-start'\?\(context: BpmnStudioSlotContext\)/);
  assert.match(reactSource, /createPortal\(/);
  assert.match(reactTypes, /headerStart\?: BpmnStudioRenderSlot/);
} finally {
  globalThis.requestAnimationFrame = originalAnimationFrame;
}

console.log('✓ Studio Shell composition tests passed');
