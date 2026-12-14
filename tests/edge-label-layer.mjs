import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { edgeLabelMetrics, edgeLabelPlacement } from '../packages/renderer-svg/src/index.js';

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const shortLabelMetrics = edgeLabelMetrics('金额 ≥ 50,000');
const sourceBounds = { left: -216, right: 0, top: -36, bottom: 36 };
const targetBounds = { left: 92, right: 308, top: -36, bottom: 36 };
const shortPlacement = edgeLabelPlacement(
  [{ x: 0, y: 0 }, { x: 92, y: 0 }],
  shortLabelMetrics,
  { obstacles: [sourceBounds, targetBounds], endClearance: 16 },
);
assert.equal(shortPlacement.strategy, 'offset', 'a label that cannot leave room for the target arrow must move off the connector');
assert.equal(overlaps(shortPlacement.bounds, sourceBounds), false, 'an offset edge label must not cover its source node');
assert.equal(overlaps(shortPlacement.bounds, targetBounds), false, 'an offset edge label must not cover its target node');
assert.equal(overlaps(shortPlacement.bounds, { left: 76, right: 94, top: -8, bottom: 8 }), false, 'an offset edge label must preserve the target arrow corridor');

const longPlacement = edgeLabelPlacement(
  [{ x: 0, y: 0 }, { x: 180, y: 0 }],
  shortLabelMetrics,
  { obstacles: [{ left: -216, right: 0, top: -36, bottom: 36 }, { left: 180, right: 396, top: -36, bottom: 36 }], endClearance: 16 },
);
assert.equal(longPlacement.strategy, 'inline', 'a label should remain inline when the connector has sufficient room');
assert.ok(longPlacement.bounds.right <= 164, 'an inline label must stop before the target arrow safety area');

const verticalPlacement = edgeLabelPlacement(
  [{ x: 0, y: 0 }, { x: 0, y: 92 }],
  shortLabelMetrics,
  { obstacles: [{ left: -108, right: 108, top: -72, bottom: 0 }, { left: -108, right: 108, top: 92, bottom: 164 }], endClearance: 16 },
);
assert.equal(verticalPlacement.strategy, 'inline', 'horizontal text may remain inline on a vertical connector when its height leaves arrow clearance');
assert.ok(verticalPlacement.bounds.bottom <= 76, 'vertical labels must preserve the target arrow safety area');

const renderer = await readFile(new URL('../packages/renderer-svg/src/index.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../packages/renderer-svg/src/styles.css', import.meta.url), 'utf8');

assert.match(renderer, /mb-edge-label-layer/, 'edge descriptions must render in a layer independent from connector paths');

const zIndex = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = styles.match(new RegExp(`${escaped}\\s*\\{[^}]*z-index:\\s*(\\d+)`, 's'));
  return match ? Number(match[1]) : null;
};

const edgeZ = zIndex('.mb-edge-layer');
const nodeZ = zIndex('.mb-node-layer');
const labelZ = zIndex('.mb-edge-label-layer');

assert.ok(edgeZ !== null && nodeZ !== null && labelZ !== null, 'canvas layers must declare explicit z-index values');
assert.ok(edgeZ < nodeZ, 'connector paths should remain behind nodes');
assert.ok(labelZ > nodeZ, 'edge descriptions must paint above nodes and node selection borders');
assert.match(styles, /\.mb-edge-label-layer\s*\{[^}]*pointer-events:\s*none/s, 'the visual label layer must not intercept canvas interactions');

console.log('edge label layer tests passed');
