import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, css] = await Promise.all([
  readFile(new URL('../packages/properties-renderer/src/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../packages/properties-renderer/src/styles.css', import.meta.url), 'utf8'),
]);

const rule = (selector) => css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] || '';

for (const className of ['property-branch-card', 'property-branch-head', 'property-branch-locate', 'property-branch-condition', 'property-branch-foot', 'property-branch-default']) {
  assert.match(renderer, new RegExp(className), `gateway branch markup must expose ${className}`);
}

assert.match(rule('.property-branch-card'), /border-radius:\s*(?:1[0-9]|[2-9][0-9])px/, 'each gateway branch needs a clearly rounded card surface');
assert.match(rule('.property-branch-card'), /padding:/, 'each gateway branch needs internal spacing');
assert.match(rule('.property-branch-head'), /display:\s*flex/, 'branch title and locate action need a dedicated header row');
assert.match(rule('.property-branch-locate'), /border-radius:/, 'locate must use a styled compact action button');
assert.match(rule('.property-branch-condition'), /display:\s*grid/, 'name and expression need their own condition editing region');
assert.match(rule('.property-branch-foot'), /display:\s*flex/, 'default route and target need a dedicated footer row');
assert.match(rule('.property-branch-default'), /border-radius:/, 'default route needs a deliberate selected control rather than a browser-default radio row');

console.log('✓ properties visual regression tests passed');
