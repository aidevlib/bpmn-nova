import { zhCN, enUS } from '../packages/i18n/src/index.js';
import { EDGE_DEFINITIONS, NODE_DEFINITIONS, PALETTE_GROUPS } from '../packages/core/src/index.js';
import { DEFAULT_RUNTIME_APPEARANCE } from '../packages/theme/src/index.js';

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function collectLeaves(node, prefix = '', target = new Map()) {
  for (const [key, value] of Object.entries(node || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) collectLeaves(value, path, target);
    else target.set(path, value);
  }
  return target;
}

const zhLeaves = collectLeaves(zhCN);
const enLeaves = collectLeaves(enUS);
const errors = [];

for (const [key, value] of zhLeaves) {
  if (!enLeaves.has(key)) {
    errors.push(`Missing in en-US: ${key}`);
    continue;
  }
  const enValue = enLeaves.get(key);
  if (typeof value !== 'string' && typeof value !== 'function') {
    errors.push(`Invalid value type in zh-CN at ${key}: ${typeof value}`);
  }
  if (typeof enValue !== 'string' && typeof enValue !== 'function') {
    errors.push(`Invalid value type in en-US at ${key}: ${typeof enValue}`);
  }
  if (typeof value === 'string' && !value.trim()) {
    errors.push(`Empty string in zh-CN at ${key}`);
  }
  if (typeof enValue === 'string' && !enValue.trim()) {
    errors.push(`Empty string in en-US at ${key}`);
  }
  if (typeof enValue === 'string' && /[\u4e00-\u9fa5]/.test(enValue)) {
    errors.push(`Unexpected CJK characters in en-US at ${key}: ${enValue}`);
  }
}

for (const key of enLeaves.keys()) {
  if (!zhLeaves.has(key)) errors.push(`Extra key in en-US (missing in zh-CN): ${key}`);
}

for (const nodeType of Object.keys(NODE_DEFINITIONS)) {
  if (!zhLeaves.has(`elementTypes.${nodeType}`)) errors.push(`Missing elementTypes.${nodeType} in zh-CN`);
  if (!enLeaves.has(`elementTypes.${nodeType}`)) errors.push(`Missing elementTypes.${nodeType} in en-US`);
}
for (const edgeType of Object.keys(EDGE_DEFINITIONS)) {
  if (!zhLeaves.has(`edgeTypes.${edgeType}`)) errors.push(`Missing edgeTypes.${edgeType} in zh-CN`);
  if (!enLeaves.has(`edgeTypes.${edgeType}`)) errors.push(`Missing edgeTypes.${edgeType} in en-US`);
}
for (const group of PALETTE_GROUPS) {
  if (!zhLeaves.has(`palette.groups.${group.id}`)) errors.push(`Missing palette.groups.${group.id} in zh-CN`);
  if (!enLeaves.has(`palette.groups.${group.id}`)) errors.push(`Missing palette.groups.${group.id} in en-US`);
}
for (const actionType of Object.keys(DEFAULT_RUNTIME_APPEARANCE.actions)) {
  if (!zhLeaves.has(`actions.${actionType}`)) errors.push(`Missing actions.${actionType} in zh-CN`);
  if (!enLeaves.has(`actions.${actionType}`)) errors.push(`Missing actions.${actionType} in en-US`);
}

if (errors.length) {
  console.error(`i18n key check failed (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

console.log(`i18n key check passed: ${zhLeaves.size} keys aligned between zh-CN and en-US.`);
