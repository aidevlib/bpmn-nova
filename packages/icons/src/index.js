import { NODE_DEFINITIONS, isStarterTask, isStarterTaskPreset } from '../../core/src/index.js';

const icon = (id, d, options = {}) => ({
  id,
  viewBox: '0 0 24 24',
  paths: (Array.isArray(d) ? d : [d]).map((path) => typeof path === 'string' ? { d: path } : path),
  ...options,
});

const uiIcon = (id, d) => ({
  id,
  viewBox: '0 0 24 24',
  paths: (Array.isArray(d) ? d : [d]).map((path) => ({
    d: path,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  })),
});

export const DEFAULT_ICONS = Object.freeze([
  uiIcon('ui.chevron', 'm7 9.5 5 5 5-5'),
  uiIcon('ui.check', 'm5.5 12.5 4 4 9-9'),
  uiIcon('ui.undo', ['M9 7H5v4', 'M5.5 10.5c2.2-3.4 5.1-5.1 8.6-4.5 3.1.5 5.4 3 5.4 6.2 0 3.4-2.8 6.3-6.3 6.3H9.5']),
  uiIcon('ui.redo', ['M15 7h4v4', 'M18.5 10.5c-2.2-3.4-5.1-5.1-8.6-4.5-3.1.5-5.4 3-5.4 6.2 0 3.4 2.8 6.3 6.3 6.3h3.7']),
  uiIcon('ui.magic', ['m12 3 1.1 3.3L16.5 7.5l-3.4 1.2L12 12l-1.1-3.3-3.4-1.2 3.4-1.2z', 'm18.5 13 .7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7z', 'M5 14v5M2.5 16.5h5']),
  uiIcon('ui.layoutHorizontal', ['M4 7h5v5H4zM15 12h5v5h-5z', 'M9 9.5h4a4 4 0 0 1 4 4v.5', 'm14 11 3 3 3-3']),
  uiIcon('ui.layoutVertical', ['M7 4h5v5H7zM12 15h5v5h-5z', 'M9.5 9v2a4 4 0 0 0 4 4h.5', 'm11 12 3 3-3 3']),
  uiIcon('ui.parallelDiverging', ['M2 12h6', 'm8 12 4-4 4 4-4 4z', 'M10 12h4M12 10v4', 'M16 12h1c3 0 3-4 5-4', 'M16 12h1c3 0 3 4 5 4', 'm20 6 2 2-2 2', 'm20 14 2 2-2 2']),
  uiIcon('ui.parallelConverging', ['M2 8c3 0 3 4 6 4M2 16c3 0 3-4 6-4', 'm2 6-2 2 2 2M2 14l-2 2 2 2', 'm8 12 4-4 4 4-4 4z', 'M10 12h4M12 10v4', 'M16 12h6', 'm20 10 2 2-2 2']),
  uiIcon('ui.routeRounded', ['M4 7h8a5 5 0 0 1 5 5v5h3', 'm17 14 3 3-3 3']),
  uiIcon('ui.routeSmooth', ['M4 17c4.5 0 4.5-10 9-10s4.5 10 7 10', 'm17 14 3 3-3 3']),
  uiIcon('ui.zoomIn', ['M10.5 5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z', 'm15 15 4 4M10.5 8v5M8 10.5h5']),
  uiIcon('ui.zoomOut', ['M10.5 5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z', 'm15 15 4 4M8 10.5h5']),
  uiIcon('ui.fitView', ['M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5']),
  uiIcon('ui.alignLeft', ['M5 4v16', 'M8 7h10M8 12h7M8 17h11']),
  uiIcon('ui.alignCenterHorizontal', ['M12 4v16', 'M7 7h10M8.5 12h7M6.5 17h11']),
  uiIcon('ui.alignRight', ['M19 4v16', 'M6 7h10M9 12h7M5 17h11']),
  uiIcon('ui.alignTop', ['M4 5h16', 'M7 8v10M12 8v7M17 8v11']),
  uiIcon('ui.alignCenterVertical', ['M4 12h16', 'M7 7v10M12 8.5v7M17 6.5v11']),
  uiIcon('ui.alignBottom', ['M4 19h16', 'M7 6v10M12 9v7M17 5v11']),
  uiIcon('ui.distributeHorizontal', ['M4 5v14M20 5v14', 'M8 8h3v8H8zM14 8h3v8h-3z']),
  uiIcon('ui.distributeVertical', ['M5 4h14M5 20h14', 'M8 8h8v3H8zM8 14h8v3H8z']),
  uiIcon('ui.layoutSelection', ['M4 5h6v5H4zM14 5h6v5h-6zM4 14h6v5H4zM14 14h6v5h-6z', 'm11 7.5 2 0M11 16.5h2M7 11v2M17 11v2']),
  uiIcon('ui.rerouteSelection', ['M4 7h7a3 3 0 0 1 3 3v4a3 3 0 0 0 3 3h3', 'm17 14 3 3-3 3']),
  uiIcon('ui.fitSelection', ['M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4', 'M8 9h8v6H8z']),
  uiIcon('ui.pointer', ['M6 3.5 18 12l-5.6 1.2-2.6 5.3z']),
  uiIcon('ui.marquee', ['M5 4h4M15 4h4v4M19 14v5h-4M9 19H5v-5M5 9V4', 'm9 9 6 6M15 9v6H9']),
  uiIcon('ui.hand', ['M7.5 11V7.5a1.5 1.5 0 0 1 3 0V10 6a1.5 1.5 0 0 1 3 0v4-3a1.5 1.5 0 0 1 3 0v3-1.8a1.5 1.5 0 0 1 3 0v4.3c0 4-2.5 6.5-6.5 6.5h-1.2c-2.3 0-3.8-1.1-5.1-3L4 14.8a1.6 1.6 0 0 1 2.4-2z']),
  uiIcon('ui.locate', ['M8 16 17 7M10 7h7v7']),
  uiIcon('ui.edit', ['M5 19h4L19 9l-4-4L5 15z', 'm13.5 6.5 4 4']),
  uiIcon('ui.locateSource', ['M19 12H6', 'm10 8-4 4 4 4', 'M5 7v10']),
  uiIcon('ui.locateTarget', ['M5 12h13', 'm14 8 4 4-4 4', 'M19 7v10']),
  uiIcon('ui.add', ['M12 5v14M5 12h14']),
  uiIcon('ui.connect', ['M5 12h14', 'm15 8 4 4-4 4']),
  uiIcon('ui.enterScope', ['M5 5h6v2H7v10h4v2H5z', 'M10 12h9', 'm15 8 4 4-4 4']),
  uiIcon('ui.leaveScope', ['M19 12H5', 'm9 8-4 4 4 4']),
  uiIcon('ui.close', ['M7 7l10 10M17 7 7 17']),
  uiIcon('ui.delete', ['M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13M10 10v6M14 10v6']),
  uiIcon('ui.design', ['m12 3 1.1 3.3L16.5 7.5l-3.4 1.2L12 12l-1.1-3.3-3.4-1.2 3.4-1.2z', 'M5 15v4M3 17h4M18 14v5M15.5 16.5h5']),
  uiIcon('ui.preview', ['M3.5 12s3.2-5 8.5-5 8.5 5 8.5 5-3.2 5-8.5 5-8.5-5-8.5-5Z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z']),
  uiIcon('ui.trace', ['M6 6h.01M18 18h.01', 'M6 6c7 0 1 12 12 12', 'm15 15 3 3-3 3']),
  icon('ui.statusCompleted', { d: 'm5.5 12.5 4.2 4.2 8.8-9.2', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  icon('ui.statusActive', { d: 'M7 12h.01M12 12h.01M17 12h.01', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  icon('ui.statusFailed', { d: 'm7.5 7.5 9 9M16.5 7.5l-9 9', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  icon('ui.statusRejected', [
    { d: 'M8 8H4v4', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    { d: 'M4.5 11.5C6.2 7.8 9 6 12.5 6a6 6 0 1 1-5.2 9', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    { d: 'm5 15 2.5.2L7.2 18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  ]),
  icon('ui.statusSkipped', { d: 'M7 12h10', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  icon('ui.statusIdle', { d: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  uiIcon('flowTree.starter', ['M12 4.5a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4Z', 'M5.5 19.5c.6-3.7 2.8-5.7 6.5-5.7s5.9 2 6.5 5.7']),
  uiIcon('flowTree.approver', ['M12 3.5 5.5 6.2v5.3c0 4.3 2.8 7.5 6.5 9 3.7-1.5 6.5-4.7 6.5-9V6.2L12 3.5Z', 'm9 12 2.1 2.1 4.1-4.3']),
  uiIcon('flowTree.cc', ['M20.5 4.5 3.5 11.2l6.4 2.5 2.5 6.4 8.1-15.6Z', 'm9.9 13.7 4.8-4.8']),
  uiIcon('flowTree.handler', ['M5 19h4.2L18.8 9.4l-4.2-4.2L5 14.8V19Z', 'm12.8 7 4.2 4.2']),
  uiIcon('flowTree.conditionRoute', ['M12 4v5', 'M12 9 6 14v6', 'M12 9l6 5v6', 'm4 18 2 2 2-2', 'm16 18 2 2 2-2']),
  uiIcon('flowTree.parallelRoute', ['M12 3.5v4.5', 'M6 8h12', 'M6 8v11.5', 'M18 8v11.5', 'M12 8v11.5']),
  uiIcon('flowTree.inclusiveRoute', ['M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', 'M10 9.5 6 14v6', 'M14 9.5 18 14v6', 'M12 10v10']),
  uiIcon('flowTree.delay', ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'M12 8v4.2l3 1.8']),
  uiIcon('flowTree.trigger', ['M13.2 3.5 5.8 13h5.4l-1 7.5 8-9.8h-5.3l.3-7.2Z']),
  uiIcon('flowTree.subFlow', ['M4.5 5.5h15v13h-15Z', 'M8.5 12h7', 'M12 8.5v7']),
  uiIcon('flowTree.end', ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'M9.2 9.2h5.6v5.6H9.2Z']),
  uiIcon('flowTree.copy', ['M9 9h10v10H9Z', 'M15 9V5H5v10h4']),
  uiIcon('flowTree.collapse', ['M5 12h14']),
  uiIcon('flowTree.expand', ['M12 5v14', 'M5 12h14']),
  uiIcon('flowTree.moveLeft', ['M15 6 9 12l6 6']),
  uiIcon('flowTree.moveRight', ['M9 6l6 6-6 6']),
  uiIcon('flowTree.drag', ['M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01']),
  uiIcon('flowTree.warning', ['M12 4 3.5 19h17L12 4Z', 'M12 10v4', 'M12 16.5h.01']),
  uiIcon('flowTree.xml', ['m8.5 7.5-4.5 4.5 4.5 4.5', 'm15.5 7.5 4.5 4.5-4.5 4.5', 'm13.5 5.5-3 13']),
  uiIcon('flowTree.tree', ['M12 4v4', 'M6 12h12', 'M6 12v4', 'M18 12v4', 'M9.5 4h5v3.5h-5Z', 'M3.5 16h5v3.5h-5Z', 'M15.5 16h5v3.5h-5Z']),
  uiIcon('flowTree.chevronRight', ['m9.5 7 5 5-5 5']),
  uiIcon('flowTree.download', ['M12 4v11', 'm7.5 10.5 4.5 4.5 4.5-4.5', 'M5 19.5h14']),
  uiIcon('flowTree.upload', ['M12 15V4', 'm7.5 8.5 4.5-4.5 4.5 4.5', 'M5 19.5h14']),
  icon('node.generic', 'M5 5h14v14H5z'),
  icon('node.task', 'M4 5.5h16v13H4z'),
  icon('node.userTask', ['M12 4.2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z', 'M6.5 19.5c.4-4 2.2-6.1 5.5-6.1s5.1 2.1 5.5 6.1']),
  icon('node.starterTask', ['M9.5 4.8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z', 'M4 19.2c.5-3.4 2.4-5.2 5.5-5.2 2.2 0 3.9 1 4.8 2.8', 'M16.5 10.5l4 2.5-4 2.5v-5Z']),
  icon('node.starterStartBundle', ['M5.5 12a3 3 0 1 1 0 .01Z', 'M8.5 12h3.5', 'm10.5 10 2 2-2 2', 'M17.5 7.2a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z', 'M13.8 17.5c.4-2.5 1.7-3.9 3.7-3.9s3.3 1.4 3.7 3.9']),
  icon('node.manualTask', ['M5.2 12.4c1.1-1 2.1-.5 2.8.1V7.2c0-1.4 2-1.4 2 0v3.2-4.6c0-1.4 2-1.4 2 0v4.4-3.7c0-1.4 2-1.4 2 0v4-2.8c0-1.4 2-1.4 2 0v5.8c0 4.2-2 6.2-5.5 6.2-2.8 0-4.1-1.7-5.7-4.4-.6-1-.5-2.1.4-2.9Z']),
  icon('node.serviceTask', ['M10.2 6.2a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6Z', 'M10.2 3v1.5M10.2 17.9v1.5M2.7 10.5h1.5M16.2 10.5h1.5M4.9 5.2 6 6.3M14.5 14.6l1.1 1.1M15.6 5.2l-1.1 1.1M6 14.6l-1.1 1.1', 'M17.2 13.7a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z', 'M17.2 11.6v.9M17.2 19.2v.9M13.4 15.4h.9M20.1 15.4h.9']),
  icon('node.scriptTask', ['M6 4.5h9.5l2.5 2.7v12.3H6z', 'M15.5 4.5v3h2.5', 'M8.5 10h7M8.5 13h7M8.5 16h4.5']),
  icon('node.businessRuleTask', ['M4 5h16v14H4z', 'M4 10h16M10 5v14M14 10v9']),
  icon('node.sendTask', [
    { d: 'M3.5 6.5h17v11h-17z', fill: 'currentColor', stroke: 'none' },
    { d: 'm4.5 7.8 7.5 5.5 7.5-5.5', fill: 'none', stroke: '#fff', 'stroke-width': '1.6' },
  ]),
  icon('node.receiveTask', ['M3.5 6.5h17v11h-17z', 'm4.5 7.8 7.5 5.5 7.5-5.5']),
  icon('node.receiveTask.instantiate', ['M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 0 0 0-18.4Z', 'M6 8.2h12v7.6H6z', 'm6.5 9 5.5 4 5.5-4']),
  icon('node.subProcess', ['M5 5h14v14H5z', 'M8 12h8M12 8v8']),
  icon('node.eventSubProcess', [
    { d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', dash: '2 2' },
    'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  ]),
  icon('node.callActivity', { d: 'M4 5.5h16v13H4z', 'stroke-width': '3' }),
  icon('node.gateway.exclusive', ['M5 5l14 14M19 5 5 19']),
  icon('node.gateway.parallel', ['M12 4v16M4 12h16']),
  icon('node.gateway.inclusive', 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z'),
  icon('node.gateway.eventBased', ['M12 4.5 18.5 9v7L12 19.5 5.5 16V9z', 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z']),
  icon('node.gateway.eventBased.exclusive', ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z', 'm12 8 3.8 2.8-1.4 4.4h-4.8l-1.4-4.4z']),
  icon('node.gateway.eventBased.exclusiveInstantiate', ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'm12 8 3.8 2.8-1.4 4.4h-4.8l-1.4-4.4z']),
  icon('node.gateway.eventBased.parallelInstantiate', ['M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'M12 8v8M8 12h8']),
  icon('node.gateway.complex', ['M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7']),
  icon('event.none', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z'),
  icon('event.none.catch', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z'),
  icon('event.none.throw', { d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 'stroke-width': '3' }),
  icon('event.message', ['M5 7h14v10H5z', 'm5 8 7 5 7-5']),
  icon('event.message.catch', ['M5 7h14v10H5z', 'm5 8 7 5 7-5']),
  icon('event.message.throw', [
    { d: 'M5 7h14v10H5z', fill: 'currentColor', stroke: 'none' },
    { d: 'm5.7 8 6.3 4.7L18.3 8', fill: 'none', stroke: '#fff', 'stroke-width': '1.5' },
  ]),
  icon('event.timer', ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M12 8v4l3 2']),
  icon('event.timer.catch', ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M12 8v4l3 2']),
  icon('event.conditional', ['M7 6h10v12H7z', 'M9 9h6M9 12h6M9 15h4']),
  icon('event.conditional.catch', ['M7 6h10v12H7z', 'M9 9h6M9 12h6M9 15h4']),
  icon('event.signal', 'M12 5 19 18H5z'),
  icon('event.signal.catch', 'M12 5 19 18H5z'),
  icon('event.signal.throw', { d: 'M12 5 19 18H5z', fill: 'currentColor', stroke: 'none' }),
  icon('event.error', 'm13 4-7 9h5l-1 7 8-10h-5z'),
  icon('event.error.catch', 'm13 4-7 9h5l-1 7 8-10h-5z'),
  icon('event.error.throw', { d: 'm13 4-7 9h5l-1 7 8-10h-5z', fill: 'currentColor', stroke: 'none' }),
  icon('event.escalation', 'm12 5 6 13-6-5-6 5z'),
  icon('event.escalation.catch', 'm12 5 6 13-6-5-6 5z'),
  icon('event.escalation.throw', { d: 'm12 5 6 13-6-5-6 5z', fill: 'currentColor', stroke: 'none' }),
  icon('event.compensate', ['M12 7 6 12l6 5z', 'm18 7-6 5 6 5z']),
  icon('event.compensate.catch', ['M12 7 6 12l6 5z', 'm18 7-6 5 6 5z']),
  icon('event.compensate.throw', [
    { d: 'M12 7 6 12l6 5z', fill: 'currentColor', stroke: 'none' },
    { d: 'm18 7-6 5 6 5z', fill: 'currentColor', stroke: 'none' },
  ]),
  icon('event.link', ['M5 12h13', 'm14 8 4 4-4 4']),
  icon('event.link.catch', ['M19 12H6', 'm10 8-4 4 4 4']),
  icon('event.link.throw', [{ d: 'M5 10h9V7l5 5-5 5v-3H5z', fill: 'currentColor', stroke: 'none' }]),
  icon('event.cancel', ['M7 7l10 10M17 7 7 17']),
  icon('event.cancel.throw', ['M7 7l10 10M17 7 7 17']),
  icon('event.terminate', 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z', { fill: 'currentColor' }),
  icon('event.terminate.throw', { d: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z', fill: 'currentColor', stroke: 'none' }),
  icon('marker.loop', ['M17.5 8.5A6.5 6.5 0 1 0 18 15', 'm17.5 4v4.5H13']),
  icon('marker.multiInstance.parallel', ['M7 5v14M12 5v14M17 5v14']),
  icon('marker.multiInstance.sequential', ['M5 7h14M5 12h14M5 17h14']),
  icon('marker.compensation', ['M12 6 5 12l7 6z', 'm19 6-7 6 7 6z']),
  icon('marker.subProcess', ['M5 5h14v14H5z', 'M8 12h8M12 8v8']),
  icon('marker.adHoc', 'M5 13c2-5 4 5 7 0s5 5 7 0'),
  icon('node.data', ['M6 4h9l3 3v13H6z', 'M15 4v4h4']),
  icon('node.dataStore', ['M5 6c0-2 14-2 14 0v12c0 2-14 2-14 0z', 'M5 6c0 2 14 2 14 0M5 12c0 2 14 2 14 0']),
  icon('node.annotation', ['M7 5H4v14h3M9 8h11M9 12h9M9 16h7']),
  icon('node.group', ['M5 5h14v14H5z'], { dash: '3 2' }),
  icon('node.participant', ['M3 5h18v14H3z', 'M7 5v14']),
  icon('node.lane', ['M3 7h18v10H3z', 'M8 7v10']),
]);

export function resolveMultiInstanceMode(input) {
  const properties = typeof input === 'string' ? {} : (input?.properties || input || {});
  if (properties.loopType === 'parallel') return 'parallel';
  if (properties.loopType === 'sequential') return 'sequential';
  const mi = properties.multiInstanceLoopCharacteristics;
  if (mi) {
    if (mi === 'sequential') return 'sequential';
    if (mi === 'parallel') return 'parallel';
    if (typeof mi === 'object') {
      return mi.isSequential === true || mi.isSequential === 'true' ? 'sequential' : 'parallel';
    }
    return 'parallel';
  }
  if (properties.multiInstance === 'sequential') return 'sequential';
  if (properties.multiInstance === true || properties.multiInstance === 'parallel') return 'parallel';
  return null;
}

function isStarterInput(input, { model = null, detectFromTopology = true, starterEnabled = true } = {}) {
  if (!input || typeof input !== 'object' || starterEnabled === false) return false;
  if (isStarterTask(input, model, { detectFromTopology, enabled: starterEnabled })) return true;
  return isStarterTaskPreset(input.nodeType || input.type, input.preset || input);
}

export function resolveNodeVisual(input, { surface = 'canvas', model = null, detectFromTopology = true, starterEnabled = true } = {}) {
  const type = typeof input === 'string' ? input : (input?.nodeType || input?.type);
  const properties = typeof input === 'string' ? {} : (input?.properties || input?.preset?.properties || {});
  const activityMarkerIds = [];
  if (properties.loopType === 'standard') activityMarkerIds.push('marker.loop');
  const multiInstanceMode = resolveMultiInstanceMode(properties);
  if (multiInstanceMode === 'parallel') activityMarkerIds.push('marker.multiInstance.parallel');
  if (multiInstanceMode === 'sequential') activityMarkerIds.push('marker.multiInstance.sequential');
  if (properties.isForCompensation) activityMarkerIds.push('marker.compensation');
  if (['subProcess', 'eventSubProcess', 'transaction', 'adHocSubProcess'].includes(type)) activityMarkerIds.push('marker.subProcess');
  if (type === 'adHocSubProcess') activityMarkerIds.push('marker.adHoc');
  if (isStarterInput(input, { model, detectFromTopology, starterEnabled })) {
    return { iconId: 'node.starterTask', activityMarkerIds, role: 'starter' };
  }
  const taskIds = {
    userTask: 'node.userTask',
    manualTask: 'node.manualTask',
    serviceTask: 'node.serviceTask',
    scriptTask: 'node.scriptTask',
    businessRuleTask: 'node.businessRuleTask',
    sendTask: 'node.sendTask',
    receiveTask: properties.instantiate ? 'node.receiveTask.instantiate' : 'node.receiveTask',
  };
  if (type === 'task') return { iconId: surface === 'palette' ? 'node.task' : null, activityMarkerIds };
  if (type === 'callActivity') return { iconId: surface === 'palette' ? 'node.callActivity' : null, activityMarkerIds };
  if (taskIds[type]) return { iconId: taskIds[type], activityMarkerIds };
  if (type === 'eventSubProcess') {
    const startEvent = model?.nodes?.find((node) => node.scopeId === input?.id && NODE_DEFINITIONS[node.type]?.eventStage === 'start');
    const startVisual = startEvent ? resolveNodeVisual(startEvent, { surface, model }) : null;
    return { iconId: startVisual?.iconId || 'node.eventSubProcess', activityMarkerIds };
  }
  const definition = NODE_DEFINITIONS[type];
  if (definition?.eventDefinition || definition?.kind === 'event' || definition?.kind === 'boundary') {
    const role = definition.eventRole || (definition.eventStage === 'end' ? 'throw' : 'catch');
    if (!definition.eventDefinition) return { iconId: surface === 'palette' ? `event.none.${role}` : null, activityMarkerIds };
    return { iconId: `event.${definition.eventDefinition}.${role}`, activityMarkerIds };
  }
  if (type === 'eventBasedGateway') {
    const variant = properties.instantiate
      ? (properties.eventGatewayType === 'Parallel' ? 'parallelInstantiate' : 'exclusiveInstantiate')
      : 'exclusive';
    return { iconId: `node.gateway.eventBased.${variant}`, activityMarkerIds };
  }
  return { iconId: iconIdForNode(type), activityMarkerIds };
}

export function iconIdForNode(input, definitionOrOptions) {
  if (input && typeof input === 'object') {
    const opts = definitionOrOptions && ('model' in definitionOrOptions || 'surface' in definitionOrOptions || 'detectFromTopology' in definitionOrOptions || 'starterEnabled' in definitionOrOptions)
      ? definitionOrOptions
      : {};
    if (isStarterInput(input, opts)) return 'node.starterTask';
    const nodeType = input.nodeType || input.type;
    return iconIdForNode(nodeType, NODE_DEFINITIONS[nodeType]);
  }
  const type = input;
  const definition = definitionOrOptions && ('eventDefinition' in definitionOrOptions || 'kind' in definitionOrOptions)
    ? definitionOrOptions
    : NODE_DEFINITIONS[type];
  if (definition?.eventDefinition) return `event.${definition.eventDefinition}`;
  if (definition?.kind === 'event' || definition?.kind === 'boundary') return 'event.none';
  const ids = {
    task: 'node.task', userTask: 'node.userTask', manualTask: 'node.manualTask', serviceTask: 'node.serviceTask',
    scriptTask: 'node.scriptTask', businessRuleTask: 'node.businessRuleTask', sendTask: 'node.sendTask', receiveTask: 'node.receiveTask',
    subProcess: 'node.subProcess', eventSubProcess: 'node.subProcess', transaction: 'node.subProcess', adHocSubProcess: 'node.subProcess', callActivity: 'node.callActivity',
    exclusiveGateway: 'node.gateway.exclusive', parallelGateway: 'node.gateway.parallel', inclusiveGateway: 'node.gateway.inclusive',
    eventBasedGateway: 'node.gateway.eventBased', complexGateway: 'node.gateway.complex', dataObjectReference: 'node.data', dataStoreReference: 'node.dataStore',
    textAnnotation: 'node.annotation', group: 'node.group', participant: 'node.participant', lane: 'node.lane',
  };
  return ids[type] || 'node.generic';
}

export class IconRegistry {
  constructor(icons = []) {
    this._icons = new Map();
    for (const descriptor of icons) this.register(descriptor);
  }

  register(descriptor) {
    if (!descriptor?.id || !descriptor?.viewBox || !Array.isArray(descriptor.paths)) throw new Error('Icon descriptor requires id, viewBox and paths.');
    this._icons.set(descriptor.id, Object.freeze({ ...descriptor, paths: descriptor.paths.map((path) => Object.freeze({ ...path })) }));
    return () => this._icons.delete(descriptor.id);
  }

  resolve(id, fallback = 'node.generic') { return this._icons.get(id) || this._icons.get(fallback) || null; }
  has(id) { return this._icons.has(id); }
}

export function createIconElement(descriptor, { className = '', title = '' } = {}) {
  if (!descriptor || typeof document === 'undefined') return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', descriptor.viewBox);
  svg.setAttribute('aria-hidden', title ? 'false' : 'true');
  svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', className);
  if (title) {
    const titleNode = document.createElementNS(svg.namespaceURI, 'title');
    titleNode.textContent = title;
    svg.appendChild(titleNode);
  }
  for (const path of descriptor.paths) {
    const node = document.createElementNS(svg.namespaceURI, 'path');
    for (const [key, value] of Object.entries(path)) {
      const attribute = key === 'dash' ? 'stroke-dasharray' : key;
      node.setAttribute(attribute, String(value));
    }
    svg.appendChild(node);
  }
  if (descriptor.fill) svg.style.fill = descriptor.fill;
  return svg;
}

export function hydrateIcons(root, registry) {
  if (!root?.querySelectorAll || !registry || typeof document === 'undefined') return;
  for (const host of root.querySelectorAll('[data-icon]')) {
    const id = host.dataset.icon;
    if (!id) continue;
    if (host.dataset.iconHydrated === id && host.querySelector?.('svg')) continue;
    host.replaceChildren?.();
    const descriptor = registry.resolve(id, null);
    if (!descriptor) {
      host.dataset.iconMissing = 'true';
      delete host.dataset.iconHydrated;
      continue;
    }
    delete host.dataset.iconMissing;
    const svg = createIconElement(descriptor, { className: 'nova-icon-svg', title: host.dataset.iconTitle || '' });
    if (!svg) continue;
    host.appendChild(svg);
    host.dataset.iconHydrated = id;
  }
}

export function createDefaultIconRegistry(extraIcons = []) { return new IconRegistry([...DEFAULT_ICONS, ...extraIcons]); }
