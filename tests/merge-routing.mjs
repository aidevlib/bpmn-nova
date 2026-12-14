import assert from 'node:assert/strict';
import { createEdge, createEmptyProcess, createNode, edgeWaypoints } from '../packages/core/src/index.js';

const model = createEmptyProcess();
const upper = createNode('userTask', 40, 40, { id: 'Upper' });
const lower = createNode('userTask', 40, 260, { id: 'Lower' });
const target = createNode('serviceTask', 500, 150, { id: 'Target' });
const upperEdge = createEdge(upper.id, target.id, { id: 'Upper_Target' });
const lowerEdge = createEdge(lower.id, target.id, { id: 'Lower_Target' });
model.nodes.push(upper, lower, target);
model.edges.push(upperEdge, lowerEdge);

const upperRoute = edgeWaypoints(model, upperEdge);
const lowerRoute = edgeWaypoints(model, lowerEdge);
const expectedTarget = { x: target.x, y: target.y + target.height / 2 };

assert.deepEqual(upperRoute.at(-1), expectedTarget, 'upper branch must enter the target at its center port');
assert.deepEqual(lowerRoute.at(-1), expectedTarget, 'lower branch must enter the target at its center port');
assert.deepEqual(upperRoute.slice(-2), lowerRoute.slice(-2), 'incoming branches must converge before one shared final trunk and arrow');

console.log('merge routing tests passed');
