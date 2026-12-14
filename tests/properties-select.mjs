import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const renderer = await readFile(new URL('../packages/properties-renderer/src/index.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../packages/properties-renderer/src/styles.css', import.meta.url), 'utf8');

assert.doesNotMatch(renderer, /<select class="property-control"/, 'property selects must not use the operating-system popup');
assert.doesNotMatch(renderer, /<select class="property-table-input"/, 'table selects must share the custom listbox');

for (const contract of [
  'data-property-select-trigger',
  'data-property-select-native',
  'aria-haspopup="listbox"',
  'role="listbox"',
  'role="option"',
  'aria-selected=',
]) {
  assert.match(renderer, new RegExp(contract), `custom select must expose ${contract}`);
}

for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', 'Escape']) {
  assert.match(renderer, new RegExp(`['\"]${key}['\"]`), `custom select must handle ${key}`);
}

for (const selector of [
  '.property-select-trigger',
  '.property-select-popover',
  '.property-select-option.is-selected',
  '.property-select-option.is-active',
]) {
  assert.ok(styles.includes(selector), `custom select styles must include ${selector}`);
}

assert.match(styles, /\.property-select-popover[\s\S]*max-height:\s*240px/, 'long option lists must have a bounded height');
assert.match(styles, /\.property-select-popover[\s\S]*overflow-y:\s*auto/, 'long option lists must scroll inside the popup');
assert.match(styles, /\.property-select-popover[\s\S]*box-shadow:/, 'popup must have visual elevation');

console.log('properties select tests passed');
