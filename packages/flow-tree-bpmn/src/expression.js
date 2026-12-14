function escapeJuelString(value = '') {
  return String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

function isNumericLiteral(value, fieldType) {
  if (fieldType === 'number') return value !== '' && Number.isFinite(Number(value));
  return /^-?\d+(?:\.\d+)?$/.test(String(value ?? '').trim());
}

function formatJuelLiteral(value, fieldType) {
  const raw = String(value ?? '').trim();
  if (fieldType === 'boolean' || raw === 'true' || raw === 'false') return raw === 'true' ? 'true' : 'false';
  if (isNumericLiteral(raw, fieldType)) return String(Number(raw));
  return `'${escapeJuelString(raw)}'`;
}

function splitListValues(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value ?? '')
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeFieldIdentifier(field = '') {
  return String(field || '').trim();
}

export function compileConditionRule(rule, options = {}) {
  if (!rule) return '';
  if (typeof options.ruleCompiler === 'function') {
    const custom = options.ruleCompiler(rule, options);
    if (typeof custom === 'string') return custom;
  }
  const field = sanitizeFieldIdentifier(rule.field);
  if (!field) return '';
  const op = rule.operator || 'eq';
  const fieldType = rule.fieldType || 'string';

  if (op === 'isEmpty') return `(${field} == null || ${field} == '')`;
  if (op === 'isNotEmpty') return `(${field} != null && ${field} != '')`;

  if (op === 'between') {
    const min = String(rule.value ?? '').trim();
    const max = String(rule.valueMax ?? '').trim();
    const parts = [];
    if (min !== '') parts.push(`${field} >= ${formatJuelLiteral(min, fieldType)}`);
    if (max !== '') parts.push(`${field} <= ${formatJuelLiteral(max, fieldType)}`);
    return parts.length ? `(${parts.join(' && ')})` : '';
  }

  if (op === 'in' || op === 'notIn') {
    const values = splitListValues(rule.value);
    if (!values.length) return '';
    const clauses = values.map((item) => `${field} == ${formatJuelLiteral(item, fieldType)}`);
    const expr = clauses.length === 1 ? clauses[0] : `(${clauses.join(' || ')})`;
    return op === 'notIn' ? `!(${expr})` : expr;
  }

  if (op === 'belongsToDept') {
    const values = splitListValues(rule.value);
    if (!values.length) return '';
    const encoded = escapeJuelString(values.join(','));
    return `nova.belongsToDept(${field}, '${encoded}')`;
  }

  if (op === 'hasRole') {
    const values = splitListValues(rule.value);
    if (!values.length) return '';
    const encoded = escapeJuelString(values.join(','));
    return `nova.hasRole(${field}, '${encoded}')`;
  }

  const rawValue = String(rule.value ?? '').trim();
  if (rawValue === '') return '';
  const literal = formatJuelLiteral(rawValue, fieldType);

  if (op === 'eq') return `${field} == ${literal}`;
  if (op === 'neq') return `${field} != ${literal}`;
  if (op === 'gt') return `${field} > ${literal}`;
  if (op === 'gte') return `${field} >= ${literal}`;
  if (op === 'lt') return `${field} < ${literal}`;
  if (op === 'lte') return `${field} <= ${literal}`;
  if (op === 'contains') return `(${field} != null && ${field}.contains(${literal}))`;
  if (op === 'notContains') return `(${field} == null || !${field}.contains(${literal}))`;
  return `${field} == ${literal}`;
}

export function compileConditionGroups(conditionGroups = [], options = {}) {
  if (typeof options.expressionCompiler === 'function') {
    const custom = options.expressionCompiler(conditionGroups, options);
    if (typeof custom === 'string') return custom;
  }
  const groupExprs = [];
  for (const group of conditionGroups || []) {
    const joiner = group?.logic === 'OR' ? ' || ' : ' && ';
    const ruleExprs = (group?.rules || [])
      .map((rule) => compileConditionRule(rule, options))
      .filter(Boolean);
    if (!ruleExprs.length) continue;
    groupExprs.push(ruleExprs.length === 1 ? ruleExprs[0] : `(${ruleExprs.join(joiner)})`);
  }
  if (!groupExprs.length) return '';
  const body = groupExprs.length === 1 ? groupExprs[0] : groupExprs.join(' || ');
  return `\${${body}}`;
}

export function compileBranchCondition(branch, options = {}) {
  if (!branch || branch.isDefault) return '';
  const config = branch.config || {};
  if (config.mode === 'expression') {
    const raw = String(config.expression || '').trim();
    if (!raw) return '';
    return raw.startsWith('${') && raw.endsWith('}') ? raw : `\${${raw}}`;
  }
  return compileConditionGroups(config.conditionGroups || [], options);
}

export function compileDelayToTimer(config = {}) {
  const delayType = config.delayType || 'duration';
  if (delayType === 'fixedDate') {
    return { timerType: 'date', timerValue: String(config.fixedDate || '').trim() };
  }
  if (delayType === 'cron') {
    return { timerType: 'cycle', timerValue: String(config.cronExpression || '').trim() };
  }
  const amount = Math.max(1, Number(config.duration) || 1);
  const unit = config.unit || 'hour';
  const timerValue = unit === 'minute'
    ? `PT${amount}M`
    : unit === 'day'
      ? `P${amount}D`
      : `PT${amount}H`;
  return { timerType: 'duration', timerValue };
}
