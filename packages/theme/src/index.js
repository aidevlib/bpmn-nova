import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';

const THEME_MODES = new Set(['light', 'dark', 'auto']);
const TONE_NAME = /^[a-z][a-z0-9-]{0,47}$/;

const COLOR_VARIABLES = Object.freeze({
  canvas: '--nova-color-canvas',
  surface: '--nova-color-surface',
  surfaceRaised: '--nova-color-surface-raised',
  surfaceSubtle: '--nova-color-surface-subtle',
  surfaceMuted: '--nova-color-surface-muted',
  text: '--nova-color-text',
  textSecondary: '--nova-color-text-secondary',
  textMuted: '--nova-color-text-muted',
  textInverse: '--nova-color-text-inverse',
  border: '--nova-color-border',
  borderStrong: '--nova-color-border-strong',
  divider: '--nova-color-divider',
  primary: '--nova-color-primary',
  primaryHover: '--nova-color-primary-hover',
  primarySoft: '--nova-color-primary-soft',
  focusRing: '--nova-color-focus-ring',
  edge: '--nova-color-edge',
  gridDot: '--nova-color-grid-dot',
  backdrop: '--nova-color-backdrop',
});

const SHADOW_VARIABLES = Object.freeze({
  sm: '--nova-shadow-sm',
  md: '--nova-shadow-md',
  lg: '--nova-shadow-lg',
});

const TONE_FIELDS = Object.freeze({
  foreground: 'foreground',
  background: 'background',
  border: 'border',
  strong: 'strong',
});

const SNAPSHOT_TONES = Object.freeze([
  'primary', 'success', 'danger', 'warning', 'info', 'neutral',
  'starter-task', 'user-task', 'service-task', 'script-task', 'rule-task', 'message-task', 'manual-task',
]);

const DEFAULT_ACTIONS = Object.freeze({
  submit: Object.freeze({ labelKey: 'actions.submit', label: DEFAULT_I18N.t('actions.submit'), iconId: 'ui.statusCompleted', tone: 'success' }),
  approve: Object.freeze({ labelKey: 'actions.approve', label: DEFAULT_I18N.t('actions.approve'), iconId: 'ui.statusCompleted', tone: 'success' }),
  reject: Object.freeze({ labelKey: 'actions.reject', label: DEFAULT_I18N.t('actions.reject'), iconId: 'ui.statusFailed', tone: 'danger' }),
  return: Object.freeze({ labelKey: 'actions.return', label: DEFAULT_I18N.t('actions.return'), iconId: 'ui.statusRejected', tone: 'warning' }),
  'add-sign': Object.freeze({ labelKey: 'actions.add-sign', label: DEFAULT_I18N.t('actions.add-sign'), iconId: 'ui.add', tone: 'info' }),
  transfer: Object.freeze({ labelKey: 'actions.transfer', label: DEFAULT_I18N.t('actions.transfer'), iconId: 'ui.locateTarget', tone: 'info' }),
  delegate: Object.freeze({ labelKey: 'actions.delegate', label: DEFAULT_I18N.t('actions.delegate'), iconId: 'node.userTask', tone: 'info' }),
  withdraw: Object.freeze({ labelKey: 'actions.withdraw', label: DEFAULT_I18N.t('actions.withdraw'), iconId: 'ui.statusRejected', tone: 'warning' }),
  comment: Object.freeze({ labelKey: 'actions.comment', label: DEFAULT_I18N.t('actions.comment'), iconId: 'ui.edit', tone: 'neutral' }),
  skip: Object.freeze({ labelKey: 'actions.skip', label: DEFAULT_I18N.t('actions.skip'), iconId: 'ui.statusSkipped', tone: 'neutral' }),
  cancel: Object.freeze({ labelKey: 'actions.cancel', label: DEFAULT_I18N.t('actions.cancel'), iconId: 'ui.statusSkipped', tone: 'neutral' }),
});

const DEFAULT_STATUSES = Object.freeze({
  idle: 'neutral',
  active: 'primary',
  completed: 'success',
  failed: 'danger',
  rejected: 'danger',
  cancelled: 'neutral',
  skipped: 'neutral',
  superseded: 'neutral',
  effective: 'success',
  resolved: 'neutral',
});

const DEFAULT_TRANSITIONS = Object.freeze({
  reject: Object.freeze({ tone: 'danger' }),
  return: Object.freeze({ tone: 'warning' }),
  skip: Object.freeze({ tone: 'neutral' }),
  forward: Object.freeze({ tone: 'success' }),
});

function normalizeMode(mode, fallback = 'light') {
  return THEME_MODES.has(mode) ? mode : fallback;
}

function normalizeTone(tone, fallback = 'neutral') {
  const value = String(tone || '').trim().toLowerCase();
  return TONE_NAME.test(value) ? value : fallback;
}

function supports(ownerWindow, property, value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const css = ownerWindow?.CSS || globalThis.CSS;
  if (typeof css?.supports === 'function') return css.supports(property, value.trim());
  const style = ownerWindow?.document?.createElement?.('span')?.style;
  if (style) {
    style.setProperty(property, value.trim());
    return Boolean(style.getPropertyValue(property));
  }
  if (property === 'color') return !/[;{}]/.test(value) && /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color|color-mix|var)\(.+\))$/i.test(value.trim());
  return property === 'box-shadow' && !/[;}]/.test(value);
}

function compilePalette(palette, ownerWindow) {
  if (!palette || typeof palette !== 'object') return new Map();
  const variables = new Map();
  for (const [key, variable] of Object.entries(COLOR_VARIABLES)) {
    const value = palette.colors?.[key];
    if (supports(ownerWindow, 'color', value)) variables.set(variable, value.trim());
  }
  for (const [key, variable] of Object.entries(SHADOW_VARIABLES)) {
    const value = palette.shadows?.[key];
    if (supports(ownerWindow, 'box-shadow', value)) variables.set(variable, value.trim());
  }
  for (const [rawName, tone] of Object.entries(palette.tones || {})) {
    const name = normalizeTone(rawName, '');
    if (!name || !tone || typeof tone !== 'object') continue;
    for (const [key, suffix] of Object.entries(TONE_FIELDS)) {
      const value = tone[key];
      if (supports(ownerWindow, 'color', value)) variables.set(`--nova-tone-${name}-${suffix}`, value.trim());
    }
  }
  return variables;
}

function normalizeThemeInput(input, current = null) {
  if (typeof input === 'string') return { ...(current || {}), mode: normalizeMode(input, current?.mode || 'light') };
  if (!input || typeof input !== 'object') return { mode: 'light', light: null, dark: null };
  return {
    mode: normalizeMode(input.mode, current?.mode || 'light'),
    light: input.light === undefined ? (current?.light || null) : input.light,
    dark: input.dark === undefined ? (current?.dark || null) : input.dark,
  };
}

function mediaListener(media, handler, add) {
  if (!media) return;
  if (typeof media[add ? 'addEventListener' : 'removeEventListener'] === 'function') {
    media[add ? 'addEventListener' : 'removeEventListener']('change', handler);
  } else if (typeof media[add ? 'addListener' : 'removeListener'] === 'function') {
    media[add ? 'addListener' : 'removeListener'](handler);
  }
}

function readAttribute(root, name) {
  return typeof root?.getAttribute === 'function' ? root.getAttribute(name) : null;
}

function writeAttribute(root, name, value) {
  if (typeof root?.setAttribute === 'function') root.setAttribute(name, value);
  else if (root?.dataset) root.dataset[name === 'data-nova-theme' ? 'novaTheme' : 'novaThemeMode'] = value;
}

function removeAttribute(root, name) {
  if (typeof root?.removeAttribute === 'function') root.removeAttribute(name);
  else if (root?.dataset) delete root.dataset[name === 'data-nova-theme' ? 'novaTheme' : 'novaThemeMode'];
}

function readStyle(root, name) {
  return root?.style?.getPropertyValue?.(name) || '';
}

function writeStyle(root, name, value) {
  root?.style?.setProperty?.(name, value);
}

function removeStyle(root, name) {
  root?.style?.removeProperty?.(name);
}

/**
 * Owns theme state for one top-level BPMN Nova root. Nested modules inherit the
 * root tokens and share this controller instead of creating duplicate media listeners.
 */
export class ThemeController {
  constructor({ root, theme = null, onChange = null } = {}) {
    if (!root) throw new Error('ThemeController requires a root element.');
    this.root = root;
    this.ownerWindow = root.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
    this.options = normalizeThemeInput(theme);
    this.onChange = typeof onChange === 'function' ? onChange : null;
    this.listeners = new Set();
    this.media = null;
    this._managedVariables = new Set();
    this._originalVariables = new Map();
    this._originalTheme = readAttribute(root, 'data-nova-theme');
    this._originalMode = readAttribute(root, 'data-nova-theme-mode');
    this._originalColorScheme = root.style?.colorScheme || '';
    this._mediaChange = () => this._apply(true);
    this.state = Object.freeze({ mode: this.options.mode, resolvedTheme: 'light' });
    this._syncMedia();
    this._apply(false);
  }

  _resolve() {
    if (this.options.mode !== 'auto') return this.options.mode;
    return this.media?.matches ? 'dark' : 'light';
  }

  _syncMedia() {
    const needsMedia = this.options.mode === 'auto';
    if (!needsMedia && this.media) {
      mediaListener(this.media, this._mediaChange, false);
      this.media = null;
      return;
    }
    if (needsMedia && !this.media && typeof this.ownerWindow?.matchMedia === 'function') {
      this.media = this.ownerWindow.matchMedia('(prefers-color-scheme: dark)');
      mediaListener(this.media, this._mediaChange, true);
    }
  }

  _apply(notify = true) {
    const resolvedTheme = this._resolve();
    const variables = compilePalette(this.options[resolvedTheme], this.ownerWindow);
    for (const name of this._managedVariables) {
      if (variables.has(name)) continue;
      const original = this._originalVariables.get(name) || '';
      if (original) writeStyle(this.root, name, original);
      else removeStyle(this.root, name);
    }
    for (const [name, value] of variables) {
      if (!this._originalVariables.has(name)) this._originalVariables.set(name, readStyle(this.root, name));
      writeStyle(this.root, name, value);
    }
    this._managedVariables = new Set(variables.keys());
    writeAttribute(this.root, 'data-nova-theme', resolvedTheme);
    writeAttribute(this.root, 'data-nova-theme-mode', this.options.mode);
    if (this.root.style) this.root.style.colorScheme = resolvedTheme;
    this.state = Object.freeze({ mode: this.options.mode, resolvedTheme });
    if (!notify) return;
    this.onChange?.(this.state);
    this.listeners.forEach((listener) => listener(this.state));
  }

  setTheme(theme) {
    this.options = normalizeThemeInput(theme, this.options);
    this._syncMedia();
    this._apply(true);
    return this.state;
  }

  setMode(mode) {
    this.options = { ...this.options, mode: normalizeMode(mode, this.options.mode) };
    this._syncMedia();
    this._apply(true);
    return this.state;
  }

  getState() { return this.state; }

  /**
   * Resolves the concrete color tokens used by standalone visual artifacts.
   * A short-lived probe inherits the shipped theme stylesheet and receives the
   * requested palette overrides without changing this controller's root state.
   */
  getSnapshot(theme = 'current') {
    const resolvedTheme = theme === 'current' || !['light', 'dark'].includes(theme)
      ? this.state.resolvedTheme
      : theme;
    const document = this.root.ownerDocument;
    const ownerWindow = document?.defaultView || this.ownerWindow;
    if (!document?.createElement || typeof ownerWindow?.getComputedStyle !== 'function') {
      return Object.freeze({ resolvedTheme, colors: Object.freeze({}), tones: Object.freeze({}), fontFamily: 'sans-serif' });
    }
    const probe = document.createElement('span');
    probe.setAttribute('data-nova-theme', resolvedTheme);
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, {
      position: 'fixed',
      left: '-100000px',
      top: '-100000px',
      width: '1px',
      height: '1px',
      visibility: 'hidden',
      pointerEvents: 'none',
    });
    for (const [name, value] of compilePalette(this.options[resolvedTheme], ownerWindow)) probe.style.setProperty(name, value);
    this.root.appendChild(probe);
    const resolveColor = (variable, fallback = 'rgba(0, 0, 0, 0)') => {
      probe.style.color = `var(${variable}, ${fallback})`;
      return ownerWindow.getComputedStyle(probe).color || fallback;
    };
    const colors = {};
    for (const [key, variable] of Object.entries(COLOR_VARIABLES)) colors[key] = resolveColor(variable);
    const customToneNames = Object.keys(this.options[resolvedTheme]?.tones || {}).map((name) => normalizeTone(name, '')).filter(Boolean);
    const tones = {};
    for (const name of new Set([...SNAPSHOT_TONES, ...customToneNames])) {
      tones[name] = {};
      for (const suffix of Object.values(TONE_FIELDS)) tones[name][suffix] = resolveColor(`--nova-tone-${name}-${suffix}`);
      tones[name] = Object.freeze(tones[name]);
    }
    probe.style.removeProperty('color');
    const inherited = ownerWindow.getComputedStyle(this.root);
    const fontFamily = inherited.fontFamily || '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    probe.remove();
    return Object.freeze({
      resolvedTheme,
      colors: Object.freeze(colors),
      tones: Object.freeze(tones),
      fontFamily,
    });
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  destroy() {
    if (this.media) mediaListener(this.media, this._mediaChange, false);
    this.media = null;
    this.listeners.clear();
    for (const name of this._managedVariables) {
      const original = this._originalVariables.get(name) || '';
      if (original) writeStyle(this.root, name, original);
      else removeStyle(this.root, name);
    }
    if (this._originalTheme == null) removeAttribute(this.root, 'data-nova-theme');
    else writeAttribute(this.root, 'data-nova-theme', this._originalTheme);
    if (this._originalMode == null) removeAttribute(this.root, 'data-nova-theme-mode');
    else writeAttribute(this.root, 'data-nova-theme-mode', this._originalMode);
    if (this.root.style) this.root.style.colorScheme = this._originalColorScheme;
  }
}

export function createThemeController(options) { return new ThemeController(options); }

export function createRuntimeAppearance(options = {}, extra = null) {
  const i18n = resolveI18n(extra || options);
  const statuses = { ...DEFAULT_STATUSES, ...(options.statuses || {}) };
  const customActions = options.actions || {};
  const transitions = { ...DEFAULT_TRANSITIONS, ...(options.transitions || {}) };
  return Object.freeze({
    i18n,
    resolveStatus(status) { return normalizeTone(statuses[status], DEFAULT_STATUSES[status] || 'neutral'); },
    resolveAction(action = {}) {
      const configured = customActions[action.type] || {};
      const fallback = DEFAULT_ACTIONS[action.type] || {};
      return Object.freeze({
        label: action.explicitLabel || configured.label || action.label || i18n.actionLabel(action.type, fallback.label),
        iconId: configured.iconId || fallback.iconId || 'ui.edit',
        tone: normalizeTone(configured.tone || fallback.tone, 'neutral'),
      });
    },
    resolveTransition(transition = {}) {
      const configured = transitions[transition.type] || {};
      const fallback = DEFAULT_TRANSITIONS[transition.type] || {};
      return Object.freeze({ tone: normalizeTone(configured.tone || fallback.tone, 'neutral') });
    },
  });
}

export function applyRuntimeTone(element, tone) {
  if (!element?.style) return 'neutral';
  const name = normalizeTone(tone, 'neutral');
  element.dataset.tone = name;
  for (const suffix of Object.values(TONE_FIELDS)) {
    element.style.setProperty(
      `--nova-runtime-tone-${suffix}`,
      `var(--nova-tone-${name}-${suffix}, var(--nova-tone-neutral-${suffix}))`,
    );
  }
  return name;
}

export const DEFAULT_RUNTIME_APPEARANCE = Object.freeze({
  statuses: DEFAULT_STATUSES,
  actions: DEFAULT_ACTIONS,
  transitions: DEFAULT_TRANSITIONS,
});

export const NOVA_THEME_MODES = Object.freeze([...THEME_MODES]);
