import assert from 'node:assert/strict';
import {
  createEdge,
  createEmptyProcess,
  createNode,
  routeRuntimeTransition,
} from '../packages/core/src/index.js';

function segmentHitsRect(a, b, rect) {
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;
  if (Math.abs(a.x - b.x) < 0.01) {
    return a.x > left && a.x < right && Math.max(Math.min(a.y, b.y), top) < Math.min(Math.max(a.y, b.y), bottom);
  }
  if (Math.abs(a.y - b.y) < 0.01) {
    return a.y > top && a.y < bottom && Math.max(Math.min(a.x, b.x), left) < Math.min(Math.max(a.x, b.x), right);
  }
  return false;
}

function routeHitsRect(points, rect) {
  return points.slice(0, -1).some((point, index) => segmentHitsRect(point, points[index + 1], rect));
}


function labelHitsRect(point, size, rect) {
  const label = { x: point.x - size.width / 2, y: point.y - size.height / 2, width: size.width, height: size.height };
  return label.x < rect.x + rect.width && label.x + label.width > rect.x && label.y < rect.y + rect.height && label.y + label.height > rect.y;
}

const vertical = createEmptyProcess('flowable');
vertical.settings = { ...(vertical.settings || {}), direction: 'vertical', edgeStyle: 'rounded', cornerRadius: 16 };
vertical.nodes.push(
  createNode('userTask', 280, 240, { id: 'Manager', name: '部门负责人审批' }),
  createNode('exclusiveGateway', 360, 390, { id: 'Gateway', name: '金额判断' }),
  createNode('userTask', 160, 520, { id: 'Director', name: '总经理审批' }),
  createNode('userTask', 392, 520, { id: 'Finance', name: '财务复核' }),
);
vertical.edges.push(
  createEdge('Manager', 'Gateway', { id: 'Flow_Manager_Gateway', waypoints: [{ x: 388, y: 312 }, { x: 388, y: 390 }] }),
  createEdge('Gateway', 'Director', { id: 'Flow_Gateway_Director', waypoints: [{ x: 388, y: 446 }, { x: 388, y: 480 }, { x: 268, y: 480 }, { x: 268, y: 520 }] }),
);

const runtimeLabelSize = { width: 176, height: 28 };
const verticalRoute = routeRuntimeTransition(vertical, {
  id: 'Reject_Director_Manager',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
  occurredAt: '2026-08-27 10:30',
}, { labelSize: runtimeLabelSize });

assert.equal(verticalRoute.direction, 'vertical');
assert.equal(verticalRoute.laneSide, 'left', 'the less occupied outer lane should be preferred deterministically');
assert.equal(verticalRoute.sourceSide, 'left');
assert.equal(verticalRoute.targetSide, 'left');
assert.equal(verticalRoute.anchorStrategy, 'outer-same-side');
assert.deepEqual(verticalRoute.points[0], { x: 160, y: 556 }, 'a left-side vertical rejection must leave from the source left center');
assert.deepEqual(verticalRoute.points.at(-1), { x: 280, y: 276 }, 'a left-side vertical rejection must enter the target left center');
assert.ok(verticalRoute.points.at(-2).x < verticalRoute.points.at(-1).x, 'the final segment must point right into the rejection target');
assert.ok(verticalRoute.points.some((point) => point.x < 144), 'the route must use an outer lane rather than the occupied process axis');
assert.equal(routeHitsRect(verticalRoute.points, { x: 344, y: 374, width: 88, height: 88 }), false, 'the route must not cross the gateway safety envelope');
assert.equal(verticalRoute.overlapLength, 0, 'the runtime transition must not share a segment with the normal process path');
assert.equal(labelHitsRect(verticalRoute.labelPoint, runtimeLabelSize, vertical.nodes.find((node) => node.id === 'Manager')), false, 'the label must not overlap the rejection target');
assert.equal(labelHitsRect(verticalRoute.labelPoint, runtimeLabelSize, vertical.nodes.find((node) => node.id === 'Director')), false, 'the label must not overlap the rejection source');

const rightBranchRoute = routeRuntimeTransition(vertical, {
  id: 'Reject_Finance_Manager',
  type: 'reject',
  sourceElementId: 'Finance',
  targetElementId: 'Manager',
});
assert.equal(rightBranchRoute.laneSide, 'right');
assert.equal(rightBranchRoute.sourceSide, 'right');
assert.equal(rightBranchRoute.targetSide, 'right');
assert.equal(rightBranchRoute.anchorStrategy, 'outer-same-side');
assert.deepEqual(rightBranchRoute.points[0], { x: 608, y: 556 });
assert.deepEqual(rightBranchRoute.points.at(-1), { x: 496, y: 276 });
assert.ok(rightBranchRoute.points.at(-2).x > rightBranchRoute.points.at(-1).x, 'the mirrored final segment must point left into the target');

const horizontal = createEmptyProcess('flowable');
horizontal.settings = { ...(horizontal.settings || {}), direction: 'horizontal', edgeStyle: 'smooth', cornerRadius: 18 };
horizontal.nodes.push(
  createNode('userTask', 180, 240, { id: 'Requester', name: '提交采购申请' }),
  createNode('exclusiveGateway', 420, 248, { id: 'Decision', name: '金额判断' }),
  createNode('userTask', 620, 240, { id: 'Director', name: '总经理审批' }),
);
horizontal.edges.push(
  createEdge('Requester', 'Decision', { id: 'Flow_Requester_Decision' }),
  createEdge('Decision', 'Director', { id: 'Flow_Decision_Director' }),
);

const horizontalTransition = {
  id: 'Reject_Director_Requester',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Requester',
  occurredAt: '2026-08-27 11:00',
};
const horizontalRoute = routeRuntimeTransition(horizontal, horizontalTransition);
assert.equal(horizontalRoute.direction, 'horizontal');
assert.equal(horizontalRoute.laneSide, 'top', 'horizontal backflow should prefer the stable upper lane when both sides are clear');
assert.equal(horizontalRoute.sourceSide, 'top');
assert.equal(horizontalRoute.targetSide, 'top');
assert.equal(horizontalRoute.anchorStrategy, 'outer-same-side');
assert.deepEqual(horizontalRoute.points[0], { x: 728, y: 240 }, 'an upper horizontal rejection must leave from the source top center');
assert.deepEqual(horizontalRoute.points.at(-1), { x: 288, y: 240 }, 'an upper horizontal rejection must enter the target top center');
assert.ok(horizontalRoute.points.at(-2).y < horizontalRoute.points.at(-1).y, 'the final segment must point down into the rejection target');
assert.equal(routeHitsRect(horizontalRoute.points, { x: 404, y: 232, width: 88, height: 88 }), false, 'the route must stay outside the decision gateway safety envelope');
assert.equal(horizontalRoute.overlapLength, 0, 'horizontal rejection must not run along the normal process line');

const bottomHorizontalRoute = routeRuntimeTransition(horizontal, {
  ...horizontalTransition,
  id: 'Reject_Director_Requester_Bottom',
}, {
  obstacles: [{ x: 80, y: 188, width: 920, height: 48 }],
});
assert.equal(bottomHorizontalRoute.laneSide, 'bottom');
assert.equal(bottomHorizontalRoute.sourceSide, 'bottom');
assert.equal(bottomHorizontalRoute.targetSide, 'bottom');
assert.deepEqual(bottomHorizontalRoute.points[0], { x: 728, y: 312 });
assert.deepEqual(bottomHorizontalRoute.points.at(-1), { x: 288, y: 312 });
assert.ok(bottomHorizontalRoute.points.at(-2).y > bottomHorizontalRoute.points.at(-1).y, 'the lower final segment must point up into the target');

const secondHorizontalRoute = routeRuntimeTransition(horizontal, {
  ...horizontalTransition,
  id: 'Return_Director_Requester',
  type: 'return',
  occurredAt: '2026-08-27 11:01',
}, {
  occupiedRoutes: [horizontalRoute.points],
});
assert.notDeepEqual(secondHorizontalRoute.points, horizontalRoute.points, 'a later runtime transition must reserve a different lane');
assert.equal(secondHorizontalRoute.overlapLength, 0, 'multiple active runtime transitions must not share a long segment');

const obstacleAwareRoute = routeRuntimeTransition(vertical, {
  id: 'Reject_Director_Manager_With_Obstacle',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
}, {
  obstacles: [{ x: 48, y: 300, width: 116, height: 260 }],
  labelSize: { width: 152, height: 28 },
});
assert.equal(obstacleAwareRoute.laneSide, 'right', 'an occupied outer lane must make the router choose the clear side');
assert.equal(obstacleAwareRoute.nodeHits, 0, 'extra obstacles are treated as hard route blockers when a safe candidate exists');
assert.equal(obstacleAwareRoute.labelConflicts, 0, 'the transition label must be placed on a safe route segment');

const portOccupied = structuredClone(vertical);
portOccupied.nodes = portOccupied.nodes.filter((node) => node.id !== 'Finance');
portOccupied.edges.push(createEdge('Manager', 'Director', {
  id: 'Flow_Uses_Director_Left_Port',
  waypoints: [{ x: 140, y: 556 }, { x: 160, y: 556 }],
}));
const portAwareRoute = routeRuntimeTransition(portOccupied, {
  id: 'Reject_Director_Manager_Port_Aware',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
});
assert.equal(portAwareRoute.laneSide, 'right', 'an occupied source port must make the router prefer the clear outer side');
assert.equal(portAwareRoute.sourceSide, 'right');
assert.equal(portAwareRoute.targetSide, 'right');
assert.equal(portAwareRoute.portConflicts, 0);

const fallbackRoute = routeRuntimeTransition(vertical, {
  id: 'Reject_Director_Manager_Fallback',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
}, {
  obstacles: [
    { x: 124, y: 544, width: 36, height: 24 },
    { x: 244, y: 264, width: 36, height: 24 },
    { x: 376, y: 544, width: 36, height: 24 },
    { x: 496, y: 264, width: 36, height: 24 },
  ],
});
assert.equal(fallbackRoute.anchorStrategy, 'flow-axis-fallback', 'the flow-axis strategy is only used when both same-side exits are blocked');
assert.equal(fallbackRoute.sourceSide, 'top');
assert.equal(fallbackRoute.targetSide, 'bottom');
assert.deepEqual(fallbackRoute.points[0], { x: 268, y: 520 });
assert.deepEqual(fallbackRoute.points.at(-1), { x: 388, y: 312 });

const inferredVertical = structuredClone(vertical);
delete inferredVertical.settings.direction;
assert.equal(routeRuntimeTransition(inferredVertical, {
  id: 'Return_Director_Manager_Inferred',
  type: 'return',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
}).direction, 'vertical', 'direction falls back to the dominant center-point delta');

const crossScope = structuredClone(vertical);
crossScope.nodes.find((node) => node.id === 'Manager').scopeId = 'SubProcess_Other';
assert.equal(routeRuntimeTransition(crossScope, {
  id: 'Reject_Cross_Scope',
  type: 'reject',
  sourceElementId: 'Director',
  targetElementId: 'Manager',
}), null, 'runtime transitions must not route across BPMN scopes');

console.log('runtime transition routing tests passed');
