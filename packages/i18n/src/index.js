import { zhCN } from './locales/zh-CN.js';
import { enUS } from './locales/en-US.js';

export { zhCN } from './locales/zh-CN.js';
export { enUS } from './locales/en-US.js';

export const DEFAULT_LOCALE = 'zh-CN';

export const BUILTIN_LOCALES = Object.freeze({
  'zh-CN': zhCN,
  'en-US': enUS,
});

const warnedKeys = new Set();

function isDevEnvironment() {
  try {
    if (typeof process !== 'undefined' && process?.env?.NODE_ENV === 'production') return false;
  } catch {
    // Ignore restricted process globals.
  }
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.PROD === true) return false;
  } catch {
    // Ignore missing import.meta.env.
  }
  return true;
}

function warnOnce(key, message) {
  if (!isDevEnvironment()) return;
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  console.warn(message);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function lookupPath(source, segments) {
  let current = source;
  for (const segment of segments) {
    if (!current || typeof current !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return undefined;
    current = current[segment];
  }
  return current;
}

function deepMergeMessages(base, overrides) {
  if (!isPlainObject(overrides)) return base;
  const output = isPlainObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) continue;
    if (isPlainObject(value) && isPlainObject(output[key])) {
      output[key] = deepMergeMessages(output[key], value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export function normalizeLocaleTag(locale) {
  if (typeof locale !== 'string') return DEFAULT_LOCALE;
  const cleaned = locale.trim().replace(/_/g, '-');
  if (!cleaned) return DEFAULT_LOCALE;
  const lower = cleaned.toLowerCase();
  if (lower === 'zh-cn' || lower === 'zh' || lower === 'zh-hans' || lower === 'zh-hans-cn') return 'zh-CN';
  if (lower === 'en-us') return 'en-US';
  return cleaned;
}

export function resolveBuiltinLocale(locale) {
  const normalized = normalizeLocaleTag(locale);
  if (Object.prototype.hasOwnProperty.call(BUILTIN_LOCALES, normalized)) return normalized;
  const lower = normalized.toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en-US';
  if (lower === 'zh' || lower.startsWith('zh-')) return 'zh-CN';
  return null;
}

export function getLocaleMessages(locale) {
  const builtin = resolveBuiltinLocale(locale);
  return builtin ? BUILTIN_LOCALES[builtin] : null;
}

export function formatMessage(entry, params = {}) {
  if (typeof entry === 'function') return String(entry(params || {}));
  if (typeof entry !== 'string') return '';
  if (!params || typeof params !== 'object') return entry;
  return entry.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null
      ? String(params[name])
      : match
  ));
}

export class I18nController {
  constructor({ locale = DEFAULT_LOCALE, messages = null } = {}) {
    this._locale = normalizeLocaleTag(locale);
    this._resolvedLocale = resolveBuiltinLocale(this._locale) || DEFAULT_LOCALE;
    this._overrides = isPlainObject(messages) ? messages : null;
    this._listeners = new Set();
  }

  get locale() { return this._locale; }
  get resolvedLocale() { return this._resolvedLocale; }
  get messages() {
    const base = getLocaleMessages(this._locale) || zhCN;
    return this._overrides ? deepMergeMessages(base, this._overrides) : base;
  }

  getState() {
    return Object.freeze({
      locale: this._locale,
      resolvedLocale: this._resolvedLocale,
    });
  }

  hasOverride(key) {
    if (!this._overrides || !key) return false;
    const value = lookupPath(this._overrides, String(key).split('.'));
    return value !== undefined;
  }

  isDefaultZh() {
    return this._locale === 'zh-CN' && !this._overrides;
  }

  setLocale(locale, messages) {
    let changed = false;
    if (locale !== undefined) {
      const nextLocale = locale === null ? DEFAULT_LOCALE : normalizeLocaleTag(locale);
      const nextResolved = resolveBuiltinLocale(nextLocale) || DEFAULT_LOCALE;
      if (nextLocale !== this._locale || nextResolved !== this._resolvedLocale) {
        this._locale = nextLocale;
        this._resolvedLocale = nextResolved;
        changed = true;
      }
    }
    if (messages !== undefined) {
      const nextOverrides = isPlainObject(messages) ? messages : null;
      if (nextOverrides !== this._overrides) {
        this._overrides = nextOverrides;
        changed = true;
      }
    }
    const state = this.getState();
    if (changed) {
      for (const listener of [...this._listeners]) {
        try {
          listener(state);
        } catch (error) {
          console.error('BPMN Nova i18n listener failed.', error);
        }
      }
    }
    return state;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  t(key, params) {
    const segments = String(key || '').split('.');
    if (this._overrides) {
      const override = lookupPath(this._overrides, segments);
      if (override !== undefined) {
        try {
          return formatMessage(override, params);
        } catch (error) {
          warnOnce(`override-error:${this._locale}:${key}`, `[BPMN Nova i18n] Message formatter for "${key}" failed; falling back to zh-CN. ${error?.message || ''}`);
        }
      }
    }
    const basePack = getLocaleMessages(this._locale);
    if (basePack) {
      const value = lookupPath(basePack, segments);
      if (value !== undefined) {
        try {
          return formatMessage(value, params);
        } catch (error) {
          warnOnce(`pack-error:${this._locale}:${key}`, `[BPMN Nova i18n] Message formatter for "${key}" in "${this._locale}" failed; falling back to zh-CN. ${error?.message || ''}`);
        }
      }
    }
    const fallback = lookupPath(zhCN, segments);
    if (fallback !== undefined) {
      if (this._locale !== DEFAULT_LOCALE) {
        warnOnce(`missing:${this._locale}:${key}`, `[BPMN Nova i18n] Missing translation key "${key}" for locale "${this._locale}"; falling back to ${DEFAULT_LOCALE}.`);
      }
      return formatMessage(fallback, params);
    }
    warnOnce(`unknown:${this._locale}:${key}`, `[BPMN Nova i18n] Unknown translation key "${key}".`);
    return String(key || '');
  }

  elementTypeLabel(nodeType, fallback = '') {
    if (!nodeType) return fallback || this.t('elementTypes.generic');
    const key = `elementTypes.${nodeType}`;
    if (this.hasOverride(key) || lookupPath(zhCN, ['elementTypes', nodeType]) !== undefined) {
      return this.t(key);
    }
    return fallback || String(nodeType);
  }

  edgeTypeLabel(edgeType, fallback = '') {
    const type = edgeType || 'sequenceFlow';
    const key = `edgeTypes.${type}`;
    if (this.hasOverride(key) || lookupPath(zhCN, ['edgeTypes', type]) !== undefined) {
      return this.t(key);
    }
    return fallback || String(type);
  }

  actionLabel(actionType, fallback = '') {
    if (actionType) {
      const key = `actions.${actionType}`;
      if (this.hasOverride(key) || lookupPath(zhCN, ['actions', actionType]) !== undefined) {
        return this.t(key);
      }
      return fallback || String(actionType);
    }
    return fallback || this.t('actions.default');
  }
}

export const DEFAULT_I18N = Object.freeze(new I18nController({ locale: DEFAULT_LOCALE }));

export function createI18n(options = {}) {
  return new I18nController(options);
}

export function resolveI18n(input) {
  if (!input) return DEFAULT_I18N;
  if (input instanceof I18nController) return input;
  if (input.i18n instanceof I18nController) return input.i18n;
  if (input.locale !== undefined || input.messages !== undefined) {
    return new I18nController({ locale: input.locale, messages: input.messages });
  }
  return DEFAULT_I18N;
}
