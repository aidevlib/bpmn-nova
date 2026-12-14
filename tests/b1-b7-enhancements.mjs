import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  BOUNDARY_SNAP_MARGIN,
  BpmnCanvas,
  BpmnStudioShell,
  InteractionController,
  PalettePanel,
  PaletteRegistry,
  createDefaultContextMenuRegistry,
  createEmptyProcess,
  createI18n,
  createNode,
  createStudioController,
  exportBpmn,
  exportDiagramSvg,
  findBoundaryHostAt,
  isBoundaryEventNode,
  isBoundaryHostActivity,
  resolveEdgeLabel,
  resolveEdgeStartMarker,
  resolveMultiInstanceMode,
  resolveNodeDecorations,
  resolveNodeVisual,
  snapBoundaryNodeToHost,
  snapPointToNodePerimeter,
} from '../packages/studio/src/index.js';
import { LAYOUT_DENSITIES, PARALLEL_GATEWAY_PRESETS } from '../packages/core/src/index.js';
import { DEFAULT_RUNTIME_APPEARANCE } from '../packages/theme/src/index.js';
import { DiagramRenderer } from '../packages/renderer-svg/src/index.js';

const CJK_RE = /[\u3400-\u9fff]/;

// ---------------------------------------------------------------------------
// Minimal DOM shim for testing DiagramRenderer, PalettePanel, BpmnCanvas
// ---------------------------------------------------------------------------
function createClassList(owner) {
  const set = new Set();
  const sync = () => {
    if (owner) owner._className = [...set].join(' ');
  };
  return {
    add(...names) {
      names.forEach((n) => { if (n) set.add(n); });
      sync();
    },
    remove(...names) {
      names.forEach((n) => set.delete(n));
      sync();
    },
    toggle(name, force) {
      const next = force === undefined ? !set.has(name) : Boolean(force);
      if (next) set.add(name);
      else set.delete(name);
      sync();
      return next;
    },
    contains(name) { return set.has(name); },
    setFromString(value) {
      set.clear();
      String(value || '').split(/\s+/).filter(Boolean).forEach((n) => set.add(n));
      sync();
    },
  };
}

function createMockElement(tagName = 'div', ns = null) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const styleMap = new Map();
  const style = new Proxy({
    setProperty(k, v) { styleMap.set(k, String(v)); },
    getPropertyValue(k) { return styleMap.get(k) || ''; },
    removeProperty(k) { styleMap.delete(k); },
  }, {
    set(target, prop, value) {
      if (prop in target) target[prop] = value;
      else styleMap.set(String(prop), String(value));
      return true;
    },
    get(target, prop) {
      if (prop in target) return target[prop];
      return styleMap.get(String(prop)) || '';
    },
  });

  const dataset = new Proxy({}, {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      const attrName = `data-${prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      return attrs.has(attrName) ? attrs.get(attrName) : undefined;
    },
    set(_target, prop, value) {
      const attrName = `data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      attrs.set(attrName, String(value));
      return true;
    },
    deleteProperty(_target, prop) {
      const attrName = `data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      attrs.delete(attrName);
      return true;
    },
  });

  const el = {
    tagName: String(tagName),
    namespaceURI: ns,
    _attrs: attrs,
    parentNode: null,
    children,
    childNodes: children,
    dataset,
    style,
    hidden: false,
    disabled: false,
    draggable: false,
    title: '',
    type: '',
    value: '',
    isContentEditable: false,
    _textContent: '',
    _innerHTML: '',
    _className: '',
    clientWidth: 1200,
    clientHeight: 800,
    scrollLeft: 0,
    scrollTop: 0,
    get className() { return this._className; },
    set className(val) { this.classList.setFromString(val); },
    get textContent() {
      if (this._textContent) return this._textContent;
      return children.map((c) => c.textContent || '').join('');
    },
    set textContent(val) {
      this._textContent = String(val ?? '');
      children.length = 0;
    },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(val) {
      this._innerHTML = String(val ?? '');
      if (val === '') children.length = 0;
    },
    get firstChild() { return children[0] || null; },
    setAttribute(name, value) {
      const str = String(value);
      attrs.set(name, str);
      if (name === 'class') this.classList.setFromString(str);
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[key] = str;
      }
    },
    getAttribute(name) {
      if (name === 'class') return this._className || attrs.get('class') || null;
      return attrs.has(name) ? attrs.get(name) : null;
    },
    hasAttribute(name) { return attrs.has(name); },
    removeAttribute(name) { attrs.delete(name); },
    appendChild(child) {
      if (child.parentNode && child.parentNode !== this) child.parentNode.removeChild(child);
      child.parentNode = this;
      children.push(child);
      return child;
    },
    append(...nodes) {
      nodes.forEach((n) => {
        if (typeof n === 'string') {
          this._textContent += n;
        } else if (n) {
          this.appendChild(n);
        }
      });
    },
    insertBefore(child, ref) {
      if (child.parentNode && child.parentNode !== this) child.parentNode.removeChild(child);
      child.parentNode = this;
      const idx = ref ? children.indexOf(ref) : -1;
      if (idx >= 0) children.splice(idx, 0, child);
      else children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) {
        children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    },
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    },
    replaceChildren(...nodes) {
      children.forEach((c) => { c.parentNode = null; });
      children.length = 0;
      this._textContent = '';
      this.append(...nodes);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      const list = listeners.get(event.type);
      if (list) list.forEach((fn) => fn(event));
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: this.clientWidth || 1200, height: this.clientHeight || 800, right: 1200, bottom: 800 };
    },
    matches(selector) {
      return matchSimpleSelector(this, selector);
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches?.(selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const result = [];
      const walk = (node) => {
        for (const child of node.children || []) {
          if (child.matches?.(selector)) result.push(child);
          walk(child);
        }
      };
      walk(this);
      return result;
    },
    focus() {},
  };
  el.classList = createClassList(el);
  return el;
}

function matchSimpleSelector(el, selector) {
  return String(selector).split(',').some((part) => {
    const trimmed = part.trim();
    if (!trimmed) return false;
    // Support chained descendant selectors by testing rightmost token on el and ancestors on rest
    const tokens = trimmed.split(/\s+/);
    const matchSingle = (node, token) => {
      let rest = token;
      // [attr="val"] or [attr]
      const attrMatches = [...rest.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
      rest = rest.replace(/\[[^\]]+\]/g, '');
      for (const [, attrName, attrVal] of attrMatches) {
        const actual = node.getAttribute(attrName);
        if (attrVal === undefined) {
          if (actual === null && !node.hasAttribute(attrName)) return false;
        } else if (actual !== attrVal) {
          return false;
        }
      }
      // .class
      const classMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
      rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, '');
      for (const [, cls] of classMatches) {
        if (!node.classList.contains(cls)) return false;
      }
      // #id
      const idMatches = [...rest.matchAll(/#([a-zA-Z0-9_-]+)/g)];
      rest = rest.replace(/#[a-zA-Z0-9_-]+/g, '');
      for (const [, id] of idMatches) {
        if (node.getAttribute('id') !== id) return false;
      }
      // tag
      if (rest && rest !== '*') {
        if (node.tagName.toLowerCase() !== rest.toLowerCase()) return false;
      }
      return true;
    };
    if (!matchSingle(el, tokens[tokens.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = tokens.length - 2; i >= 0; i -= 1) {
      let found = false;
      while (cur) {
        if (matchSingle(cur, tokens[i])) {
          found = true;
          cur = cur.parentNode;
          break;
        }
        cur = cur.parentNode;
      }
      if (!found) return false;
    }
    return true;
  });
}

function escapeXmlText(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlAttr(val) {
  return escapeXmlText(val).replace(/"/g, '&quot;');
}

function serializeMockNode(node) {
  if (!node) return '';
  if (node.nodeType === 3) return escapeXmlText(node.textContent);
  const tag = node.tagName;
  const attrs = [];
  if (node._attrs) {
    for (const [k, v] of node._attrs.entries()) attrs.push(`${k}="${escapeXmlAttr(v)}"`);
  }
  const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
  const body = (node.children?.length ? node.children.map(serializeMockNode).join('') : '')
    + (node._textContent ? escapeXmlText(node._textContent) : '');
  return body ? `<${tag}${attrStr}>${body}</${tag}>` : `<${tag}${attrStr}/>`;
}

function installDomGlobals() {
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    XMLSerializer: globalThis.XMLSerializer,
    HTMLElement: globalThis.HTMLElement,
    Element: globalThis.Element,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    ResizeObserver: globalThis.ResizeObserver,
  };
  const docListeners = new Map();
  const winListeners = new Map();
  globalThis.XMLSerializer = class {
    serializeToString(node) { return serializeMockNode(node); }
  };
  globalThis.document = {
    createElement(tag) { return createMockElement(tag, null); },
    createElementNS(ns, tag) { return createMockElement(tag, ns); },
    createTextNode(text) { return { nodeType: 3, textContent: String(text) }; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    body: createMockElement('body'),
    activeElement: null,
  };
  globalThis.window = {
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    getComputedStyle() { return { getPropertyValue() { return ''; } }; },
  };
  globalThis.requestAnimationFrame = (cb) => { cb(); return 1; };
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  return () => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.XMLSerializer = prev.XMLSerializer;
    globalThis.HTMLElement = prev.HTMLElement;
    globalThis.Element = prev.Element;
    globalThis.requestAnimationFrame = prev.requestAnimationFrame;
    globalThis.ResizeObserver = prev.ResizeObserver;
  };
}

// ===========================================================================
// B1: Boundary Event Drag/Drop Attachment & Perimeter Snapping
// ===========================================================================
{
  assert.equal(BOUNDARY_SNAP_MARGIN, 22);
  assert.equal(isBoundaryEventNode('timerBoundaryEvent'), true);
  assert.equal(isBoundaryEventNode('errorBoundaryEvent'), true);
  assert.equal(isBoundaryEventNode('userTask'), false);
  assert.equal(isBoundaryHostActivity('userTask'), true);
  assert.equal(isBoundaryHostActivity('callActivity'), true);
  assert.equal(isBoundaryHostActivity('subProcess'), true);
  assert.equal(isBoundaryHostActivity('serviceTask'), true);
  assert.equal(isBoundaryHostActivity('startEvent'), false);
  assert.equal(isBoundaryHostActivity('exclusiveGateway'), false);

  const studio = createStudioController({ model: createEmptyProcess('flowable') });
  const task = studio.commands.createNode({ nodeType: 'userTask', point: { x: 200, y: 120 }, preset: { name: '部门审批' } });
  const callAct = studio.commands.createNode({ nodeType: 'callActivity', point: { x: 520, y: 120 }, preset: { name: '财务子流程' } });

  // Perimeter snapping places point on host's nearest edge
  const snapped = snapPointToNodePerimeter(
    task,
    { x: task.x + task.width / 2, y: task.y + task.height + 10 },
  );
  assert.equal(snapped.side, 'bottom');
  assert.equal(Math.round(snapped.y), task.y + task.height);

  // findBoundaryHostAt detects host within margin and ignores distant points
  const foundNear = findBoundaryHostAt(studio.model, { x: task.x + 40, y: task.y + task.height + 8 }, { scopeId: studio.activeScopeId });
  assert.equal(foundNear?.id, task.id);
  const foundFar = findBoundaryHostAt(studio.model, { x: 10, y: 10 }, { scopeId: studio.activeScopeId });
  assert.equal(foundFar, null);

  // Palette drop onto host auto-attaches boundary event and snaps to perimeter
  const interactions = new InteractionController({ studio });
  const worldCanvas = { clientToWorld: (x, y) => ({ x, y }) };
  const dropped = interactions.drop(
    { intent: { kind: 'node', nodeType: 'timerBoundaryEvent', preset: { properties: { cancelActivity: false } } } },
    { clientX: task.x + task.width / 2, clientY: task.y + task.height + 6 },
    worldCanvas,
  );
  assert.ok(dropped, 'boundary event should be created on drop');
  assert.equal(dropped.properties.attachedToRef, task.id);
  assert.equal(dropped.properties.cancelActivity, false);
  assert.equal(Math.round(dropped.y + dropped.height / 2), task.y + task.height, 'dropped boundary center should snap onto host bottom perimeter');

  // BPMN XML export syncs attachedToRef and cancelActivity
  const xml = exportBpmn(studio.model, 'flowable');
  assert.match(xml, new RegExp(`<bpmn:boundaryEvent[^>]*id="${dropped.id}"[^>]*attachedToRef="${task.id}"[^>]*cancelActivity="false"`));

  // Undo & redo of palette drop attachment
  assert.equal(studio.undo(), true);
  assert.equal(studio.model.nodes.find((n) => n.id === dropped.id), undefined);
  assert.equal(studio.redo(), true);
  assert.equal(studio.model.nodes.find((n) => n.id === dropped.id)?.properties.attachedToRef, task.id);

  // Re-attach boundary to callActivity via command, then detach, verifying undo/redo
  assert.equal(studio.commands.attachBoundary(dropped.id, callAct.id, { x: callAct.x + callAct.width + 5, y: callAct.y + callAct.height / 2 }), true);
  const reattached = studio.model.nodes.find((n) => n.id === dropped.id);
  assert.equal(reattached.properties.attachedToRef, callAct.id);
  assert.equal(Math.round(reattached.x + reattached.width / 2), callAct.x + callAct.width);

  assert.equal(studio.commands.detachBoundary(dropped.id), true);
  assert.equal(studio.model.nodes.find((n) => n.id === dropped.id)?.properties.attachedToRef || '', '');
  assert.equal(studio.undo(), true);
  assert.equal(studio.model.nodes.find((n) => n.id === dropped.id)?.properties.attachedToRef, callAct.id);

  // Deleting host clears dangling attachedToRef
  studio.commands.remove({ kind: 'node', id: callAct.id });
  assert.equal(studio.model.nodes.find((n) => n.id === dropped.id)?.properties.attachedToRef || '', '');

  // Dropping boundary in empty space creates unattached node
  const freeBoundary = interactions.drop(
    { intent: { kind: 'node', nodeType: 'timerBoundaryEvent' } },
    { clientX: 950, clientY: 450 },
    worldCanvas,
  );
  assert.equal(freeBoundary.properties.attachedToRef || '', '');

  // Helper snapBoundaryNodeToHost returns clean geometry
  const snapBox = snapBoundaryNodeToHost(freeBoundary, task, { x: task.x + 10, y: task.y });
  assert.equal(snapBox.side, 'top');
  assert.equal(Math.round(snapBox.y + freeBoundary.height / 2), task.y);

  studio.destroy();
  console.log('✓ B1 boundary event attachment & perimeter snapping passed');
}

// ===========================================================================
// B2: Standard BPMN 2.0 Edge Markers (/ & ◇) + edgeLabelResolver
// ===========================================================================
{
  const model = createEmptyProcess('flowable');
  const task = createNode('userTask', 100, 100, { name: '提交审批' });
  const gw = createNode('exclusiveGateway', 380, 110, { name: '金额分支' });
  const approve = createNode('userTask', 600, 60, { name: '高管审批' });
  const fallback = createNode('userTask', 600, 200, { name: '自动通过' });
  model.nodes.push(task, gw, approve, fallback);

  const plainEdge = { id: 'Flow_Plain', type: 'sequenceFlow', source: task.id, target: gw.id, name: '送审', waypoints: [], properties: {} };
  const condEdge = { id: 'Flow_Cond', type: 'sequenceFlow', source: gw.id, target: approve.id, name: '高金额', condition: '${amount > 10000}', waypoints: [], properties: {} };
  const defaultEdge = { id: 'Flow_Def', type: 'sequenceFlow', source: gw.id, target: fallback.id, name: '默认分支', isDefault: true, condition: '${fallback}', waypoints: [], properties: {} };
  const taskCondEdge = { id: 'Flow_TaskCond', type: 'sequenceFlow', source: task.id, target: approve.id, name: '直通', condition: '${urgent == true}', waypoints: [], properties: {} };
  model.edges.push(plainEdge, condEdge, defaultEdge, taskCondEdge);

  // Marker classification
  assert.equal(resolveEdgeStartMarker(plainEdge, model), null);
  assert.equal(resolveEdgeStartMarker(condEdge, model), 'condition');
  assert.equal(resolveEdgeStartMarker(defaultEdge, model), 'default', 'isDefault must take precedence over condition');
  assert.equal(resolveEdgeStartMarker(taskCondEdge, model), 'condition', 'conditional flow from activity must show diamond');

  // edgeLabelResolver semantics
  assert.equal(resolveEdgeLabel({ edge: condEdge, model, mode: 'design', surface: 'canvas', resolver: () => '金额 > 1万' }), '金额 > 1万');
  assert.equal(resolveEdgeLabel({ edge: condEdge, model, mode: 'design', surface: 'canvas', resolver: () => null }), null);
  assert.equal(resolveEdgeLabel({ edge: condEdge, model, mode: 'design', surface: 'canvas', resolver: () => undefined }), '高金额');
  assert.throws(() => resolveEdgeLabel({ edge: condEdge, model, mode: 'design', surface: 'canvas', resolver: () => { throw new Error('boom'); } }), /Edge label resolver failed/);
  assert.throws(() => resolveEdgeLabel({ edge: condEdge, model, mode: 'design', surface: 'canvas', resolver: () => Promise.resolve('x') }), /Promise results are not supported/);

  // SVG Export AND Canvas DiagramRenderer emit markers + edgeLabelResolver + refreshPresentation()
  const dynamicLabels = new Map([[condEdge.id, '金额 > 10,000'], [plainEdge.id, null]]);
  const edgeLabelResolver = (edge) => (dynamicLabels.has(edge.id) ? dynamicLabels.get(edge.id) : undefined);

  const restoreDom = installDomGlobals();
  try {
    const svgArtifact = await exportDiagramSvg({ model, edgeLabelResolver });
    assert.match(svgArtifact.svg, /id="nova-start-default-[^"]+"/);
    assert.match(svgArtifact.svg, /id="nova-start-condition-[^"]+"/);
    assert.match(svgArtifact.svg, /data-edge-marker="default"/);
    assert.match(svgArtifact.svg, /data-edge-marker="condition"/);
    assert.match(svgArtifact.svg, /marker-start="url\(#nova-start-default-[^"]+\)"/);
    assert.match(svgArtifact.svg, /marker-start="url\(#nova-start-condition-[^"]+\)"/);
    assert.match(svgArtifact.svg, /金额 &gt; 10,000/);
    assert.doesNotMatch(svgArtifact.svg, />送审</);

    const container = createMockElement('div');
    const renderer = new DiagramRenderer(container, { edgeLabelResolver });
    renderer.setModel(model);

    assert.ok(container.querySelector('#edge-start-default'), 'canvas SVG defs should include default slash marker');
    assert.ok(container.querySelector('#edge-start-condition'), 'canvas SVG defs should include condition diamond marker');
    const condPath = container.querySelector(`g[data-edge-id="${condEdge.id}"] path[data-edge-marker="condition"]`);
    assert.ok(condPath, 'conditional flow path should carry data-edge-marker="condition"');
    assert.equal(condPath.getAttribute('marker-start'), 'url(#edge-start-condition)');
    const defPath = container.querySelector(`g[data-edge-id="${defaultEdge.id}"] path[data-edge-marker="default"]`);
    assert.ok(defPath, 'default flow path should carry data-edge-marker="default"');
    assert.equal(defPath.getAttribute('marker-start'), 'url(#edge-start-default)');

    const condLabelBefore = container.querySelector(`.mb-edge-label-group[data-edge-id="${condEdge.id}"]`);
    assert.equal(condLabelBefore?.textContent, '金额 > 10,000');

    // Mutate external map and call refreshPresentation() without mutating model
    const xmlBefore = exportBpmn(model, 'flowable');
    dynamicLabels.set(condEdge.id, '金额 > 50,000');
    renderer.refreshPresentation();
    const condLabelAfter = container.querySelector(`.mb-edge-label-group[data-edge-id="${condEdge.id}"]`);
    assert.equal(condLabelAfter?.textContent, '金额 > 50,000');
    assert.equal(exportBpmn(model, 'flowable'), xmlBefore, 'refreshPresentation must not mutate BPMN XML');

    renderer.destroy();
  } finally {
    restoreDom();
  }
  console.log('✓ B2 standard BPMN edge markers & edgeLabelResolver passed');
}

// ===========================================================================
// B3: Multi-Instance Markers (||| / ≡) + Node Decorations / Validation Badges
// ===========================================================================
{
  // resolveMultiInstanceMode covers loopType, multiInstanceLoopCharacteristics, and multiInstance
  assert.equal(resolveMultiInstanceMode({ properties: { loopType: 'parallel' } }), 'parallel');
  assert.equal(resolveMultiInstanceMode({ properties: { loopType: 'sequential' } }), 'sequential');
  assert.equal(resolveMultiInstanceMode({ properties: { multiInstanceLoopCharacteristics: { isSequential: false } } }), 'parallel');
  assert.equal(resolveMultiInstanceMode({ properties: { multiInstanceLoopCharacteristics: { isSequential: true } } }), 'sequential');
  assert.equal(resolveMultiInstanceMode({ properties: { multiInstanceLoopCharacteristics: 'sequential' } }), 'sequential');
  assert.equal(resolveMultiInstanceMode({ properties: { multiInstance: true } }), 'parallel');
  assert.equal(resolveMultiInstanceMode({ properties: {} }), null);

  const model = createEmptyProcess('flowable');
  const parallelTask = createNode('userTask', 120, 120, {
    name: '并行会签',
    properties: { multiInstanceLoopCharacteristics: { isSequential: false, collection: '${approvers}', elementVariable: 'approver' } },
  });
  const seqCall = createNode('callActivity', 420, 120, {
    name: '顺序子流程',
    properties: { multiInstanceLoopCharacteristics: { isSequential: true } },
  });
  model.nodes.push(parallelTask, seqCall);

  // resolveNodeVisual includes MI markers
  assert.ok(resolveNodeVisual(parallelTask).activityMarkerIds.includes('marker.multiInstance.parallel'));
  assert.ok(resolveNodeVisual(seqCall).activityMarkerIds.includes('marker.multiInstance.sequential'));

  // BPMN XML exports multiInstanceLoopCharacteristics properly
  const xml = exportBpmn(model, 'flowable');
  assert.match(xml, /<bpmn:multiInstanceLoopCharacteristics isSequential="false"[^>]*collection="\$\{approvers\}"/);
  assert.match(xml, /<bpmn:multiInstanceLoopCharacteristics isSequential="true"/);

  // resolveNodeDecorations merges elementBadges + nodeDecorationResolver
  const badgeMap = new Map([
    [parallelTask.id, { status: 'error', count: 2, title: '缺少审批人', ringTone: 'danger' }],
  ]);
  const nodeDecorationResolver = ({ node }) => {
    if (node.id === seqCall.id) {
      return {
        status: 'warning',
        count: 1,
        badges: [{ id: 'sla', text: '24h', tone: 'info', placement: 'top-left' }],
      };
    }
    return null;
  };
  const dec1 = resolveNodeDecorations({ node: parallelTask, model, mode: 'design', surface: 'canvas', elementBadges: badgeMap, resolver: nodeDecorationResolver });
  assert.equal(dec1.ringTone, 'danger');
  assert.equal(dec1.badges.length, 1);
  assert.equal(dec1.badges[0].tone, 'danger');
  assert.equal(dec1.badges[0].text, '2');

  const dec2 = resolveNodeDecorations({ node: seqCall, model, mode: 'design', surface: 'canvas', elementBadges: badgeMap, resolver: nodeDecorationResolver });
  assert.equal(dec2.badges.length, 2);

  // SVG Export AND Canvas DiagramRenderer render MI markers + decorations
  const restoreDom = installDomGlobals();
  try {
    const svgOut = await exportDiagramSvg({ model, elementBadges: badgeMap, nodeDecorationResolver });
    assert.match(svgOut.svg, /data-activity-markers="true"/);
    assert.match(svgOut.svg, /data-marker-id="marker\.multiInstance\.parallel"/);
    assert.match(svgOut.svg, /data-marker-id="marker\.multiInstance\.sequential"/);
    assert.match(svgOut.svg, /data-node-decorations="true"/);
    assert.match(svgOut.svg, /data-badge-tone="danger"/);
    assert.match(svgOut.svg, />24h</);

    const container = createMockElement('div');
    let errCount = 2;
    const renderer = new DiagramRenderer(container, {
      nodeDecorationResolver: ({ node }) => (node.id === parallelTask.id
        ? { status: 'error', count: errCount, ringTone: 'danger' }
        : null),
    });
    renderer.setModel(model);

    assert.ok(container.querySelector(`[data-marker-id="marker.multiInstance.parallel"]`));
    assert.ok(container.querySelector(`[data-marker-id="marker.multiInstance.sequential"]`));
    const taskEl = container.querySelector(`.mb-node[data-node-id="${parallelTask.id}"]`);
    assert.equal(taskEl.getAttribute('data-decoration-ring-tone'), 'danger');
    assert.equal(taskEl.querySelector('.mb-node-badge')?.textContent, '2');

    // Update decoration in closure and refreshPresentation()
    errCount = 5;
    renderer.refreshPresentation();
    assert.equal(taskEl.querySelector('.mb-node-badge')?.textContent, '5');

    // Update via setElementBadges()
    renderer.setElementBadges({ [seqCall.id]: [{ id: 'tag', label: 'OA', tone: 'primary' }] });
    const callEl = container.querySelector(`.mb-node[data-node-id="${seqCall.id}"]`);
    assert.equal(callEl.querySelector('.mb-node-badge')?.textContent, 'OA');

    renderer.destroy();
  } finally {
    restoreDom();
  }
  console.log('✓ B3 multi-instance markers & node decorations/badges passed');
}

// ===========================================================================
// B4: Reactive paletteRegistry, Quick-Add Customization & Insert-Node-on-Edge
// ===========================================================================
{
  const studio = createStudioController({ model: createEmptyProcess('flowable') });
  const a = studio.commands.createNode({ nodeType: 'userTask', point: { x: 100, y: 120 }, preset: { name: '申请人' } });
  const b = studio.commands.createNode({ nodeType: 'userTask', point: { x: 520, y: 120 }, preset: { name: '财务审核' } });
  const edge = studio.commands.connect(a.id, b.id, {
    name: '通过分支',
    condition: '${approved}',
    isDefault: true,
    properties: { priority: 1 },
  });

  // insertNodeOnEdge splits edge atomically preserving incoming edge metadata
  const inserted = studio.commands.insertNodeOnEdge(edge.id, 'userTask', { name: '法务会签' });
  assert.ok(inserted);
  assert.equal(inserted.node.name, '法务会签');
  assert.equal(inserted.incomingEdge.id, edge.id);
  assert.equal(inserted.incomingEdge.source, a.id);
  assert.equal(inserted.incomingEdge.target, inserted.node.id);
  assert.equal(inserted.incomingEdge.name, '通过分支');
  assert.equal(inserted.incomingEdge.condition, '${approved}');
  assert.equal(inserted.incomingEdge.isDefault, true);
  assert.equal(inserted.outgoingEdge.source, inserted.node.id);
  assert.equal(inserted.outgoingEdge.target, b.id);
  assert.equal(studio.model.nodes.length, 3);
  assert.equal(studio.model.edges.length, 2);

  // Undo restores exact single edge; redo restores split
  assert.equal(studio.undo(), true);
  assert.equal(studio.model.nodes.length, 2);
  assert.equal(studio.model.edges.length, 1);
  assert.equal(studio.model.edges[0].id, edge.id);
  assert.equal(studio.model.edges[0].target, b.id);
  assert.equal(studio.redo(), true);
  assert.equal(studio.model.nodes.length, 3);
  assert.equal(studio.model.edges.length, 2);

  // Reactive paletteRegistry + Quick-Add menu + midpoint '+' button
  const restoreDom = installDomGlobals();
  try {
    const regZh = new PaletteRegistry();
    regZh.registerProvider(10, {
      id: 'oa-zh',
      getSections() {
        return [{
          id: 'oa',
          title: 'OA 节点',
          items: [
            { id: 'oa.start', label: '发起节点', iconId: 'node.startEvent', create: { kind: 'node', nodeType: 'startEvent' } },
            { id: 'oa.approve', label: '审批人', iconId: 'node.userTask', create: { kind: 'node', nodeType: 'userTask', preset: { name: '审批人' } } },
            { id: 'oa.cc', label: '抄送人', iconId: 'node.serviceTask', create: { kind: 'node', nodeType: 'serviceTask', preset: { name: '抄送人' } } },
            { id: 'oa.end', label: '结束节点', iconId: 'node.endEvent', create: { kind: 'node', nodeType: 'endEvent' } },
          ],
        }];
      },
    });
    const regEn = new PaletteRegistry();
    regEn.registerProvider(10, {
      id: 'oa-en',
      getSections() {
        return [{
          id: 'oa',
          title: 'OA Nodes',
          items: [
            { id: 'oa.approve', label: 'Approver', iconId: 'node.userTask', create: { kind: 'node', nodeType: 'userTask', preset: { name: 'Approver' } } },
          ],
        }];
      },
    });

    const paletteContainer = createMockElement('div');
    const interactions = new InteractionController({ studio });
    const panel = new PalettePanel({ container: paletteContainer, registry: regZh, studio, interactions });
    assert.ok(paletteContainer.querySelectorAll('.nova-palette-item').some((btn) => btn.textContent.includes('审批人')));

    // Live swap via setRegistry without remounting
    panel.setRegistry(regEn);
    assert.ok(paletteContainer.querySelectorAll('.nova-palette-item').some((btn) => btn.textContent.includes('Approver')));
    assert.ok(!paletteContainer.querySelectorAll('.nova-palette-item').some((btn) => btn.textContent.includes('审批人')));

    // DiagramRenderer quick-add honors paletteRegistry and filters out startEvent when inserting on edge
    const canvasContainer = createMockElement('div');
    const renderer = new DiagramRenderer(canvasContainer, {
      paletteRegistry: regZh,
      onInsertNodeOnEdge: (edgeId, type, preset) => studio.commands.insertNodeOnEdge(edgeId, type, preset),
    });
    renderer.setModel(studio.model);

    // Midpoint '+' button rendered for sequence flows in design mode
    const insertBtns = canvasContainer.querySelectorAll('.mb-edge-insert-btn');
    assert.equal(insertBtns.length, 2, 'each sequence flow should render a midpoint + insert button');

    const insertSections = renderer._resolveQuickMenuSections({ edge: studio.model.edges[0] });
    const insertLabels = insertSections.flatMap((s) => s.items.map((i) => i.label));
    assert.deepEqual(insertLabels, ['审批人', '抄送人'], 'insert-on-edge quick menu should honor paletteRegistry and exclude startEvent/endEvent');

    // Quick-add from node keeps endEvent while still excluding startEvent
    const nodeQuickLabels = renderer._resolveQuickMenuSections({ source: a }).flatMap((s) => s.items.map((i) => i.label));
    assert.deepEqual(nodeQuickLabels, ['审批人', '抄送人', '结束节点']);

    // Live update via renderer.setPaletteRegistry
    renderer.setPaletteRegistry(regEn);
    const updatedLabels = renderer._resolveQuickMenuSections({ edge: studio.model.edges[0] }).flatMap((s) => s.items.map((i) => i.label));
    assert.deepEqual(updatedLabels, ['Approver']);

    // Custom quickMenuProvider overrides paletteRegistry
    renderer.options.quickMenuProvider = () => [{ id: 'custom', label: 'Custom', items: [{ id: 'c1', nodeType: 'exclusiveGateway', label: '条件网关' }] }];
    const customLabels = renderer._resolveQuickMenuSections({ source: a }).flatMap((s) => s.items.map((i) => i.label));
    assert.deepEqual(customLabels, ['条件网关']);

    // In readOnly mode, midpoint '+' buttons are not rendered
    renderer.setReadOnly(true);
    assert.equal(canvasContainer.querySelectorAll('.mb-edge-insert-btn').length, 0);

    renderer.destroy();
    panel.destroy();
  } finally {
    restoreDom();
  }
  studio.destroy();
  console.log('✓ B4 reactive paletteRegistry, quick-add & insert-node-on-edge passed');
}

// ===========================================================================
// B5: Canvas Keyboard Productivity & onDuplicateElements Callback
// ===========================================================================
{
  const duplicateCalls = [];
  const studio = createStudioController({
    model: createEmptyProcess('flowable'),
    config: { modeling: { nodeLimits: { startEvent: { max: 1 } } } },
    onDuplicateElements: (idMap, detail) => duplicateCalls.push({ idMap, detail }),
  });

  const start = studio.commands.createNode({ nodeType: 'startEvent', point: { x: 80, y: 120 }, preset: { name: '发起' } });
  const task1 = studio.commands.createNode({ nodeType: 'userTask', point: { x: 240, y: 100 }, preset: { name: '初审' } });
  const task2 = studio.commands.createNode({ nodeType: 'userTask', point: { x: 480, y: 100 }, preset: { name: '复审' } });
  const boundary = studio.commands.createNode({
    nodeType: 'timerBoundaryEvent',
    point: { x: task1.x + 20, y: task1.y + task1.height - 20 },
    preset: { properties: { attachedToRef: task1.id } },
  });
  const flow12 = studio.commands.connect(task1.id, task2.id, { name: '流转' });

  // selectAll selects all marquee-selectable nodes in active scope
  const allSel = studio.selectAll();
  assert.equal(allSel.kind, 'multi');
  assert.equal(allSel.items.length, 3);

  // duplicateSelection on task1 + task2 + boundary clones them, remaps internal edge & attachedToRef, and calls onDuplicateElements
  studio.select({ kind: 'multi', items: [{ kind: 'node', id: task1.id }, { kind: 'node', id: task2.id }] });
  const dupResult = studio.duplicateSelection();
  assert.ok(dupResult);
  assert.equal(duplicateCalls.length, 1);
  assert.equal(duplicateCalls[0].detail.reason, 'duplicate');
  const { idMap } = duplicateCalls[0];
  assert.ok(idMap[task1.id] && idMap[task1.id] !== task1.id);
  assert.ok(idMap[task2.id] && idMap[task2.id] !== task2.id);
  assert.ok(idMap[boundary.id] && idMap[boundary.id] !== boundary.id, 'attached boundary event should be cloned with host');
  assert.ok(idMap[flow12.id] && idMap[flow12.id] !== flow12.id, 'internal edge between cloned nodes should be cloned');

  const clonedBoundary = studio.model.nodes.find((n) => n.id === idMap[boundary.id]);
  assert.equal(clonedBoundary.properties.attachedToRef, idMap[task1.id], 'cloned boundary must attach to cloned host');
  const clonedEdge = studio.model.edges.find((e) => e.id === idMap[flow12.id]);
  assert.equal(clonedEdge.source, idMap[task1.id]);
  assert.equal(clonedEdge.target, idMap[task2.id]);

  // Respects nodeLimits: cannot duplicate startEvent when max: 1
  studio.select({ kind: 'node', id: start.id });
  assert.equal(studio.duplicateSelection(), null);

  // copySelection + pasteClipboard triggers onDuplicateElements with source: 'paste' and cascades offset
  studio.select({ kind: 'node', id: task2.id });
  const copied = studio.copySelection();
  assert.equal(copied.nodes.length, 1);
  const paste1 = studio.pasteClipboard();
  const paste2 = studio.pasteClipboard();
  assert.ok(paste1 && paste2);
  assert.equal(duplicateCalls.at(-1).detail.reason, 'paste');
  assert.ok(paste2.nodes[0].x > paste1.nodes[0].x, 'repeated pastes should cascade offset');

  // nudgeSelection shifts coordinates atomically with undo
  studio.select({ kind: 'node', id: task1.id });
  const beforeX = studio.model.nodes.find((n) => n.id === task1.id).x;
  assert.equal(studio.nudgeSelection(10, 0), true);
  assert.equal(studio.model.nodes.find((n) => n.id === task1.id).x, beforeX + 10);
  assert.equal(studio.undo(), true);
  assert.equal(studio.model.nodes.find((n) => n.id === task1.id).x, beforeX);

  // BpmnCanvas._handleKeyDown keyboard dispatch + input/textarea/contenteditable guard
  const restoreDom = installDomGlobals();
  try {
    const canvasContainer = createMockElement('div');
    const canvas = new BpmnCanvas({ container: canvasContainer, studio });

    const fireKey = (opts) => {
      let prevented = false;
      const ev = {
        key: opts.key,
        ctrlKey: Boolean(opts.ctrlKey),
        metaKey: Boolean(opts.metaKey),
        shiftKey: Boolean(opts.shiftKey),
        altKey: Boolean(opts.altKey),
        target: opts.target || canvasContainer,
        preventDefault() { prevented = true; },
      };
      canvas._handleKeyDown(ev);
      return prevented;
    };

    // Guard: ignore shortcuts when focused inside input, textarea, or contenteditable
    const inputEl = createMockElement('input');
    const textareaEl = createMockElement('textarea');
    const editableEl = createMockElement('div');
    editableEl.isContentEditable = true;
    const countBefore = studio.model.nodes.length;
    assert.equal(fireKey({ key: 'd', metaKey: true, target: inputEl }), false);
    assert.equal(fireKey({ key: 'a', ctrlKey: true, target: textareaEl }), false);
    assert.equal(fireKey({ key: 'ArrowRight', target: editableEl }), false);
    assert.equal(studio.model.nodes.length, countBefore);

    // Arrow nudge with Shift = 10px, without Shift = 1px
    studio.select({ kind: 'node', id: task1.id });
    const x0 = studio.model.nodes.find((n) => n.id === task1.id).x;
    assert.equal(fireKey({ key: 'ArrowRight' }), true);
    assert.equal(studio.model.nodes.find((n) => n.id === task1.id).x, x0 + 1);
    assert.equal(fireKey({ key: 'ArrowRight', shiftKey: true }), true);
    assert.equal(studio.model.nodes.find((n) => n.id === task1.id).x, x0 + 11);

    // Ctrl/Cmd+C, Ctrl/Cmd+V, Ctrl/Cmd+D, Ctrl/Cmd+A
    const beforeDup = studio.model.nodes.length;
    assert.equal(fireKey({ key: 'c', ctrlKey: true }), true);
    assert.equal(fireKey({ key: 'v', ctrlKey: true }), true);
    assert.ok(studio.model.nodes.length > beforeDup);

    const beforeCmdD = studio.model.nodes.length;
    studio.select({ kind: 'node', id: task2.id });
    assert.equal(fireKey({ key: 'd', metaKey: true }), true);
    assert.equal(studio.model.nodes.length, beforeCmdD + 1);

    assert.equal(fireKey({ key: 'a', ctrlKey: true }), true);
    assert.equal(studio.selection.kind, 'multi');

    canvas.destroy();
  } finally {
    restoreDom();
  }
  studio.destroy();
  console.log('✓ B5 canvas keyboard productivity & onDuplicateElements passed');
}

// ===========================================================================
// B6: First-Class readOnly Design Mode
// ===========================================================================
{
  const studio = createStudioController({ model: createEmptyProcess('flowable') });
  const a = studio.commands.createNode({ nodeType: 'userTask', point: { x: 100, y: 120 }, preset: { name: '节点A' } });
  const b = studio.commands.createNode({ nodeType: 'userTask', point: { x: 400, y: 120 }, preset: { name: '节点B' } });
  const edge = studio.commands.connect(a.id, b.id);
  assert.equal(studio.getState().canUndo, true);

  let readOnlyEvents = 0;
  studio.subscribe((ev) => { if (ev.type === 'readOnlyChanged') readOnlyEvents += 1; });

  studio.setReadOnly(true);
  assert.equal(studio.readOnly, true);
  assert.equal(studio.getState().readOnly, true);
  assert.equal(readOnlyEvents, 1);
  assert.equal(studio.getState().canUndo, false);
  assert.equal(studio.getState().canRedo, false);

  // All mutating commands are frozen
  assert.equal(studio.createNode({ nodeType: 'serviceTask', point: { x: 200, y: 200 } }), null);
  assert.equal(studio.updateNode(a.id, { name: '已修改' }), false);
  assert.equal(studio.updateEdge(edge.id, { name: '已修改' }), false);
  assert.equal(studio.connect(b.id, a.id), null);
  assert.equal(studio.commands.quickAdd(a.id, 'serviceTask'), null);
  assert.equal(studio.commands.insertNodeOnEdge(edge.id, 'serviceTask'), null);
  assert.equal(studio.commands.remove({ kind: 'node', id: a.id }), false);
  assert.equal(studio.duplicateSelection(), null);
  assert.equal(studio.nudgeSelection(10, 0), false);
  assert.equal(studio.undo(), false);
  assert.equal(studio.redo(), false);
  assert.equal(studio.model.nodes.length, 2);
  assert.equal(studio.model.nodes.find((n) => n.id === a.id).name, '节点A');

  // Drop blocked in readOnly
  const interactions = new InteractionController({ studio });
  const worldCanvas = { clientToWorld: (x, y) => ({ x, y }) };
  assert.equal(interactions.drop({ intent: { kind: 'node', nodeType: 'userTask' } }, { clientX: 300, clientY: 300 }, worldCanvas), null);

  // Selection, copy, and validation still work in readOnly
  studio.select({ kind: 'node', id: a.id });
  assert.equal(studio.selection.id, a.id);
  assert.equal(studio.selectAll().kind, 'multi');
  assert.ok(studio.copySelection().nodes.length === 2);
  assert.equal(studio.pasteClipboard(), null, 'paste is blocked in readOnly');
  assert.ok(Array.isArray(studio.validate()));

  // Context menu disables mutating actions while keeping read-only ones enabled
  const menuRegistry = createDefaultContextMenuRegistry();
  const nodeMenu = menuRegistry.resolve({
    studio,
    canvas: { fitView() {}, fitSelection() {}, startConnect() {}, openQuickAdd() {}, setPointerMode() {}, openInsertNodeOnEdge() {} },
    target: { kind: 'node', id: a.id },
    selection: { kind: 'node', id: a.id },
  });
  assert.equal(nodeMenu.find((item) => item.id === 'node.quickAdd')?.disabled, true);
  assert.equal(nodeMenu.find((item) => item.id === 'node.duplicate')?.disabled, true);
  assert.equal(nodeMenu.find((item) => item.id === 'selection.delete')?.disabled, true);
  const canvasMenu = menuRegistry.resolve({
    studio,
    canvas: { fitView() {}, setPointerMode() {} },
    target: { kind: 'canvas', id: studio.model.id },
    selection: { kind: 'process', id: studio.model.id },
  });
  assert.equal(canvasMenu.find((item) => item.id === 'canvas.fit')?.disabled, false);
  assert.equal(canvasMenu.find((item) => item.id === 'canvas.beautify')?.disabled, true);

  // Canvas keyboard ignores mutations in readOnly but allows Ctrl+A
  const restoreDom = installDomGlobals();
  try {
    const canvasContainer = createMockElement('div');
    const canvas = new BpmnCanvas({ container: canvasContainer, studio });
    studio.select({ kind: 'node', id: a.id });
    canvas._handleKeyDown({ key: 'Delete', target: canvasContainer, preventDefault() {} });
    canvas._handleKeyDown({ key: 'ArrowRight', target: canvasContainer, preventDefault() {} });
    canvas._handleKeyDown({ key: 'd', ctrlKey: true, target: canvasContainer, preventDefault() {} });
    assert.equal(studio.model.nodes.length, 2);
    assert.equal(studio.model.nodes.find((n) => n.id === a.id).x, 100);

    canvas._handleKeyDown({ key: 'a', ctrlKey: true, target: canvasContainer, preventDefault() {} });
    assert.equal(studio.selection.kind, 'multi');

    // Shell preserves design layout with is-design-readonly class and toggles via setReadOnly()
    const shellContainer = createMockElement('div');
    const shell = new BpmnStudioShell({ container: shellContainer, studio, readOnly: true, layout() {} });
    assert.equal(shell.getReadOnly(), true);
    assert.equal(shellContainer.classList.contains('is-design-readonly'), true);
    shell.setReadOnly(false);
    assert.equal(shell.getReadOnly(), false);
    assert.equal(shellContainer.classList.contains('is-design-readonly'), false);
    assert.equal(studio.getState().canUndo, true);

    shell.destroy();
    canvas.destroy();
  } finally {
    restoreDom();
  }
  studio.destroy();
  console.log('✓ B6 first-class readOnly design mode passed');
}

// ===========================================================================
// B7: Clean Residual Hardcoded CJK Fallbacks + Adapter API Parity
// ===========================================================================
{
  const enI18n = createI18n({ locale: 'en-US' });
  const enModel = createEmptyProcess('flowable', { i18n: enI18n });
  assert.ok(!CJK_RE.test(enModel.name), `en-US empty process name must not contain CJK: ${enModel.name}`);

  for (const type of ['startEvent', 'userTask', 'serviceTask', 'exclusiveGateway', 'timerBoundaryEvent', 'textAnnotation', 'endEvent']) {
    const n = createNode(type, 100, 100, {}, { i18n: enI18n });
    assert.ok(!CJK_RE.test(n.name || ''), `en-US ${type} default name must not contain CJK: ${n.name}`);
    if (n.properties?.text) {
      assert.ok(!CJK_RE.test(n.properties.text), `en-US ${type} default text must not contain CJK: ${n.properties.text}`);
    }
  }

  for (const [key, density] of Object.entries(LAYOUT_DENSITIES)) {
    assert.ok(density.labelKey, `LAYOUT_DENSITIES.${key} should have labelKey`);
    const label = enI18n.t(density.labelKey);
    assert.ok(label && !CJK_RE.test(label), `en-US layout density label must not contain CJK: ${label}`);
  }
  for (const [key, preset] of Object.entries(PARALLEL_GATEWAY_PRESETS)) {
    assert.ok(preset.labelKey, `PARALLEL_GATEWAY_PRESETS.${key} should have labelKey`);
    const label = enI18n.t(preset.labelKey);
    assert.ok(label && !CJK_RE.test(label), `en-US gateway preset label must not contain CJK: ${label}`);
  }
  for (const [actionKey, action] of Object.entries(DEFAULT_RUNTIME_APPEARANCE.actions)) {
    assert.ok(action.labelKey, `DEFAULT_RUNTIME_APPEARANCE.actions.${actionKey} should have labelKey`);
    const label = enI18n.t(action.labelKey);
    assert.ok(label && !CJK_RE.test(label), `en-US runtime action label must not contain CJK: ${label}`);
  }

  // Static audit of cleaned files for residual CJK literals
  for (const rel of [
    '../packages/core/src/layout.js',
    '../packages/core/src/gateway.js',
    '../packages/theme/src/index.js',
    '../packages/studio/src/sidebars.js',
    '../packages/properties-renderer/src/index.js',
  ]) {
    const src = await readFile(new URL(rel, import.meta.url), 'utf8');
    // Strip comments before checking for CJK strings
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!CJK_RE.test(codeOnly), `${rel} should not contain hardcoded CJK runtime literals`);
  }

  // Verify React, Vue, and Studio declarations expose all 0.5.0 public APIs
  const requiredSymbols = [
    'edgeLabelResolver',
    'nodeDecorationResolver',
    'elementBadges',
    'quickMenuProvider',
    'readOnly',
    'onDuplicateElements',
    'setPaletteRegistry',
    'setReadOnly',
    'getReadOnly',
    'setElementBadges',
  ];
  for (const rel of [
    '../packages/studio/src/index.d.ts',
    '../packages/react/src/index.d.ts',
    '../packages/react/src/index.jsx',
    '../packages/vue/src/index.d.ts',
    '../packages/vue/src/index.js',
  ]) {
    const src = await readFile(new URL(rel, import.meta.url), 'utf8');
    for (const sym of requiredSymbols) {
      assert.ok(src.includes(sym), `${rel} must expose/wire ${sym}`);
    }
  }
  console.log('✓ B7 CJK fallback cleanup & React/Vue/Studio API parity passed');
}
