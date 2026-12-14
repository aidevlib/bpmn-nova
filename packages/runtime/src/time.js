const OFFSET_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const MAX_FORMATTER_CACHE_SIZE = 64;
const intlFormatterCache = new Map();
const warnedFormatErrors = new Set();

function warnTimeFormatOnce(key, message) {
  if (warnedFormatErrors.has(key)) return;
  warnedFormatErrors.add(key);
  console.warn(message);
}

function defaultFormatRuntimeInstant(parsed) {
  if (!parsed?.raw) return '';
  return String(parsed.raw).trim().replace('T', ' ');
}

function getCachedIntlFormatter(locale, config) {
  const targetLocale = config.locale || locale || undefined;
  const hasExplicitStyle = Boolean(config.dateStyle || config.timeStyle);
  const intlOptions = {};
  if (config.timeZone) intlOptions.timeZone = config.timeZone;
  if (hasExplicitStyle) {
    if (config.dateStyle) intlOptions.dateStyle = config.dateStyle;
    if (config.timeStyle) intlOptions.timeStyle = config.timeStyle;
    if (typeof config.hour12 === 'boolean') intlOptions.hour12 = config.hour12;
  } else {
    intlOptions.year = 'numeric';
    intlOptions.month = '2-digit';
    intlOptions.day = '2-digit';
    intlOptions.hour = '2-digit';
    intlOptions.minute = '2-digit';
    if (config.hour12 === true) intlOptions.hour12 = true;
    else intlOptions.hourCycle = 'h23';
  }
  const cacheKey = JSON.stringify([targetLocale || '', intlOptions]);
  let formatter = intlFormatterCache.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(targetLocale, intlOptions);
    if (intlFormatterCache.size >= MAX_FORMATTER_CACHE_SIZE) {
      const oldestKey = intlFormatterCache.keys().next().value;
      if (oldestKey !== undefined) intlFormatterCache.delete(oldestKey);
    }
    intlFormatterCache.set(cacheKey, formatter);
  }
  return formatter;
}

export function parseRuntimeInstant(value) {
  if (value == null || value === '') return { instant: null, raw: '', kind: 'missing' };
  const raw = String(value);
  const trimmed = raw.trim();
  if (!trimmed) return { instant: null, raw, kind: 'missing' };
  const hasOffset = OFFSET_PATTERN.test(trimmed);
  const normalized = !trimmed.includes('T') && trimmed.includes(' ') ? trimmed.replace(' ', 'T') : trimmed;
  const instant = Date.parse(normalized);
  if (!Number.isFinite(instant)) return { instant: null, raw, kind: 'invalid' };
  if (hasOffset) return { instant, raw, kind: /Z$/i.test(trimmed) ? 'z' : 'offset' };
  return { instant, raw, kind: 'naive' };
}

export function formatRuntimeInstant(value, options = null) {
  const parsed = value && typeof value === 'object' && 'raw' in value
    ? ('kind' in value && 'instant' in value ? value : parseRuntimeInstant(value.raw))
    : parseRuntimeInstant(value);
  if (!parsed || parsed.kind === 'missing' || !parsed.raw) return '';
  if (!options || typeof options !== 'object') return defaultFormatRuntimeInstant(parsed);

  const locale = options.locale || 'zh-CN';
  if (typeof options.formatRuntimeTime === 'function') {
    const instantArg = { instant: parsed.instant, raw: parsed.raw, kind: parsed.kind };
    const context = {
      surface: options.surface || 'details',
      field: options.field || 'occurred',
      locale,
    };
    try {
      const formatted = options.formatRuntimeTime(instantArg, context);
      if (typeof formatted === 'string') return formatted;
      if (formatted == null) return defaultFormatRuntimeInstant(parsed);
      return String(formatted);
    } catch (error) {
      warnTimeFormatOnce(
        'custom-formatter',
        `[BPMN Nova runtime] formatRuntimeTime threw an error; falling back to default formatting. ${error?.message || ''}`,
      );
      return defaultFormatRuntimeInstant(parsed);
    }
  }

  const formatConfig = options.runtimeTimeFormat;
  if (formatConfig && typeof formatConfig === 'object' && parsed.instant != null) {
    try {
      const formatter = getCachedIntlFormatter(locale, formatConfig);
      return formatter.format(new Date(parsed.instant));
    } catch (error) {
      warnTimeFormatOnce(
        `intl:${formatConfig.locale || locale || ''}:${formatConfig.timeZone || ''}:${formatConfig.dateStyle || ''}:${formatConfig.timeStyle || ''}`,
        `[BPMN Nova runtime] runtimeTimeFormat failed; falling back to default formatting. ${error?.message || ''}`,
      );
      return defaultFormatRuntimeInstant(parsed);
    }
  }

  return defaultFormatRuntimeInstant(parsed);
}

export function compareRuntimeOrder(left, right) {
  const a = normalizeOrderKey(left);
  const b = normalizeOrderKey(right);
  if (a.instant != null && b.instant != null && a.instant !== b.instant) return a.instant - b.instant;
  if (a.instant != null && b.instant == null) return -1;
  if (a.instant == null && b.instant != null) return 1;
  return (a.index || 0) - (b.index || 0);
}

export function runtimeInstant(value) {
  return parseRuntimeInstant(value).instant;
}

function normalizeOrderKey(value) {
  if (value && typeof value === 'object' && ('instant' in value || 'index' in value || 'kind' in value)) {
    return { instant: value.instant ?? null, index: Number.isFinite(value.index) ? value.index : 0, kind: value.kind };
  }
  const parsed = parseRuntimeInstant(value);
  return { instant: parsed.instant, index: 0, kind: parsed.kind };
}
