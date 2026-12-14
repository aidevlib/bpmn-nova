import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [shell, styles] = await Promise.all([
  readFile(new URL('../packages/studio/src/shell.js', import.meta.url), 'utf8'),
  readFile(new URL('../packages/studio/src/styles.css', import.meta.url), 'utf8'),
]);

const cssRule = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return styles.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 's'))?.[1] || '';
};
const sharedFloatingShadow = /box-shadow:\s*0 5px 16px rgba\(37,45,72,\.10\)/;

assert.match(shell, /iconNode\('ui\.leaveScope'/, 'the return action should use the shared SVG icon registry');
assert.match(shell, /scopeBack\.addEventListener\('click',\s*\(\)\s*=>\s*this\.studio\.leaveScope\(\)\)/, 'the return action should leave exactly one scope');
assert.match(shell, /this\._scopeBack\.hidden\s*=\s*!parent/, 'the return action should only appear below the root process');
assert.match(shell, /const backLabel = this\._t\('shell\.canvasHead\.backToParent',\s*\{\s*name:\s*parent\.name\s*\}\);[\s\S]*?this\._scopeBack\.setAttribute\('aria-label',\s*backLabel\)/, 'the return action should announce its target scope');
assert.match(shell, /current\.setAttribute\('aria-current',\s*'page'\)/, 'the current scope should be exposed as the current page');
assert.match(shell, /this\.studio\.navigateToScope\(item\.id\)/, 'ancestor breadcrumb items should navigate directly to their scope');
assert.match(shell, /iconNode\('ui\.chevron',\s*'nova-icon nova-icon-xs nova-studio-scope-separator'\)/, 'breadcrumb separators should use SVG icons');
assert.doesNotMatch(shell, /nova-studio-scope-separator',\s*'\/'/, 'breadcrumb separators must not fall back to slash text');
assert.match(shell, /hydrateIcons\(this\._scopeNav,\s*this\.iconRegistry\)/, 'dynamically rendered breadcrumb icons should be hydrated');

assert.match(cssRule('.nova-studio-canvas-floating-head'), /top:\s*10px/);
assert.match(cssRule('.nova-studio-editing-mode'), /height:\s*36px/);
assert.match(cssRule('.nova-studio-editing-mode'), /border-radius:\s*10px/);
assert.match(cssRule('.nova-studio-editing-mode'), sharedFloatingShadow);
assert.match(cssRule('.nova-studio-editing-mode'), /font-size:\s*var\(--nova-font-size-sm\)/);
assert.match(cssRule('.nova-studio-scope-back'), /height:\s*36px/);
assert.match(cssRule('.nova-studio-scope-back'), /border-radius:\s*10px/);
assert.match(cssRule('.nova-studio-scope-back'), sharedFloatingShadow);
assert.match(cssRule('.nova-studio-scope-back'), /flex:\s*none/);
assert.match(cssRule('.nova-studio-scope-nav'), /height:\s*36px/);
assert.match(cssRule('.nova-studio-scope-nav'), /border-radius:\s*10px/);
assert.match(cssRule('.nova-studio-scope-nav'), sharedFloatingShadow);
assert.match(cssRule('.nova-studio-scope-nav button'), /height:\s*28px/);
assert.match(cssRule('.nova-studio-scope-nav button'), /border-radius:\s*7px/);
assert.match(cssRule('.nova-studio-scope-nav button'), /font-size:\s*var\(--nova-font-size-sm\)/);
assert.match(cssRule('.nova-studio-scope-nav button'), /min-width:\s*0/);
assert.match(cssRule('.nova-studio-scope-current'), /font-size:\s*var\(--nova-font-size-sm\)/);
assert.match(cssRule('.nova-studio-scope-current'), /font-weight:\s*var\(--nova-font-weight-semibold\)/);
assert.match(cssRule('.nova-studio-scope-current'), /text-overflow:\s*ellipsis/);
assert.match(cssRule('.nova-studio-scope-separator'), /rotate\(-90deg\)/);
assert.match(styles, /nova-studio-scope-back:focus-visible/);
assert.match(styles, /nova-studio-scope-nav button:focus-visible/);

console.log('scope navigation tests passed');
