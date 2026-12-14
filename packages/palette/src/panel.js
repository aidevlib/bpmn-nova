import { isStarterTaskPreset } from '../../core/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { createDefaultIconRegistry, createIconElement, hydrateIcons } from '../../icons/src/index.js';
import { ThemeController } from '../../theme/src/index.js';

// Kept identical to the interaction protocol without importing Studio back into
// Palette; this prevents a Palette -> Studio -> Palette module cycle.
const CREATE_INTENT_MIME = 'application/x-bpmn-nova-create-intent+json';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class PalettePanel {
  constructor({ container, registry, studio, interactions, canvas = null, iconRegistry = createDefaultIconRegistry(), renderItem = null, renderSection = null, themeController = null, theme = null, onThemeChange = null, i18n = null, locale, messages } = {}) {
    if (!container || !registry || !studio || !interactions) throw new Error('PalettePanel requires container, registry, studio and interactions.');
    Object.assign(this, { container, registry, studio, interactions, canvas, iconRegistry, renderItem, renderSection });
    if (i18n) {
      this.i18n = resolveI18n(i18n);
      this._ownsI18n = false;
    } else if (locale !== undefined || messages !== undefined) {
      this.i18n = createI18n({ locale, messages });
      this._ownsI18n = true;
    } else if (studio?.i18n) {
      this.i18n = studio.i18n;
      this._ownsI18n = false;
    } else {
      this.i18n = createI18n();
      this._ownsI18n = true;
    }
    this.themeController = themeController || new ThemeController({ root: container, theme, onChange: onThemeChange });
    this._ownsThemeController = !themeController;
    this._cleanups = [];
    this._itemButtons = [];
    this._collapsedSections = new Map();
    // Node-limit and read-only availability change with controller state. Refresh
    // item state in place so section expansion and focus survive.
    this._offStudio = typeof studio.subscribe === 'function'
      ? studio.subscribe((event) => {
        if (event.type === 'scopeChanged' && this.studio.getState?.().starterTask?.paletteMode === 'bundled') {
          this.render();
          return;
        }
        if (event.type === 'modelChanged' || event.type === 'readOnlyChanged') this._refreshAvailability();
      })
      : null;
    this._offI18n = typeof this.i18n.subscribe === 'function'
      ? this.i18n.subscribe(() => this.render())
      : null;
    this.render();
  }

  setRegistry(registry) {
    if (!registry || this.registry === registry) return;
    this.registry = registry;
    this.render();
  }

  render() {
    this._cleanups.splice(0).forEach((cleanup) => cleanup?.());
    this._itemButtons = [];
    this.container.innerHTML = '';
    this.container.classList.add('nova-palette');
    const sections = this.registry.resolve({ studio: this.studio, model: this.studio.model, i18n: this.i18n });
    for (const section of sections) {
      if (this.renderSection) {
        const cleanup = this.renderSection({ container: this.container, section, panel: this });
        if (typeof cleanup === 'function') this._cleanups.push(cleanup);
        continue;
      }
      const collapsed = this._collapsedSections.has(section.id)
        ? this._collapsedSections.get(section.id)
        : Boolean(section.collapsed);
      const wrapper = element('section', `nova-palette-section${collapsed ? ' is-collapsed' : ''}`);
      wrapper.dataset.sectionId = section.id;
      const toggle = element('button', 'nova-palette-section-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      const chevron = element('span', 'nova-icon nova-icon-sm nova-palette-chevron');
      chevron.dataset.icon = 'ui.chevron';
      toggle.append(chevron, element('strong', '', section.label), element('small', '', String(section.items.length)));
      toggle.addEventListener('click', () => {
        wrapper.classList.toggle('is-collapsed');
        const nextCollapsed = wrapper.classList.contains('is-collapsed');
        this._collapsedSections.set(section.id, nextCollapsed);
        toggle.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
      });
      const items = element('div', 'nova-palette-items');
      for (const item of section.items) items.appendChild(this._item(item));
      wrapper.append(toggle, items);
      this.container.appendChild(wrapper);
    }
    hydrateIcons(this.container, this.iconRegistry);
  }

  _item(item) {
    const host = element('div', 'nova-palette-item-host');
    if (this.renderItem) {
      const cleanup = this.renderItem({ container: host, item, panel: this, beginCreate: () => this.interactions.beginCreate(item.create) });
      if (typeof cleanup === 'function') this._cleanups.push(cleanup);
      return host;
    }
    const button = element('button', 'nova-palette-item');
    button.type = 'button';
    if (item.role === 'starter' || isStarterTaskPreset(item.create?.nodeType, item.create?.preset)) {
      button.dataset.nodeRole = 'starter';
    }
    const record = { item, button };
    this._itemButtons.push(record);
    this._applyItemAvailability(record);
    const iconHost = element('span', 'nova-palette-item-icon');
    const icon = createIconElement(this.iconRegistry.resolve(item.iconId), { title: item.label });
    if (icon) iconHost.appendChild(icon);
    const text = element('span', 'nova-palette-item-copy');
    text.append(element('strong', '', item.label), element('small', '', item.description || ''));
    button.append(iconHost, text);
    button.addEventListener('dragstart', (event) => {
      const session = this.interactions.beginCreate(item.create);
      this.interactions.setActiveDragSession?.(session);
      const value = this.interactions.serialize(session);
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData(CREATE_INTENT_MIME, value);
      event.dataTransfer.setData('text/plain', value);
    });
    button.addEventListener('dragend', () => {
      this.interactions.clearActiveDragSession?.();
    });
    button.addEventListener('click', () => {
      if (!this.canvas || !item.create || this.studio?.readOnly) return;
      const point = this.canvas.getViewportCenterWorld();
      this.interactions.drop(this.interactions.beginCreate(item.create), { clientX: 0, clientY: 0 }, { clientToWorld: () => point });
    });
    host.appendChild(button);
    return host;
  }

  // Applies to default and custom provider items alike; custom renderers
  // (renderItem) own their DOM and can query studio.canAddNode themselves.
  _itemDisabledReason(item) {
    if (this.studio?.readOnly) {
      return this.i18n.t('palette.readOnlyUnavailable');
    }
    const create = item.create;
    if (create?.kind === 'node') {
      if (this.studio.canAddNode?.(create.nodeType, 1, create.preset) !== false) return null;
      return this.studio.nodeLimitReason?.(create.nodeType, 1, create.preset) || this.i18n.t('palette.itemUnavailable');
    }
    if (create?.kind === 'template') {
      // Templates are judged by their combined per-type counts; the interaction
      // controller owns that check so palette and drop stay in sync.
      return this.interactions?.createBlockedReason?.(create) || null;
    }
    return null;
  }

  _applyItemAvailability(record) {
    const { item, button } = record;
    const reason = this._itemDisabledReason(item);
    button.disabled = Boolean(reason);
    button.draggable = Boolean(item.create && item.create.kind !== 'action') && !reason;
    button.title = reason || item.description || item.label;
    if (reason) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  }

  _refreshAvailability() {
    for (const record of this._itemButtons) this._applyItemAvailability(record);
  }

  destroy() {
    this._offStudio?.();
    this._offStudio = null;
    this._offI18n?.();
    this._offI18n = null;
    this._cleanups.splice(0).forEach((cleanup) => cleanup?.());
    this._itemButtons = [];
    this.container.innerHTML = '';
    this.container.classList.remove('nova-palette');
    if (this._ownsThemeController) this.themeController.destroy();
  }

  setLocale(locale, messages) {
    if (!this._ownsI18n) {
      this._offI18n?.();
      this.i18n = createI18n({ locale: locale ?? this.i18n.locale, messages });
      this._ownsI18n = true;
      this._offI18n = this.i18n.subscribe(() => this.render());
      this.render();
      return this.i18n.getState();
    }
    return this.i18n.setLocale(locale, messages);
  }
  getLocale() { return this.i18n.locale; }

  setTheme(theme) { return this.themeController.setTheme(theme); }
  setThemeMode(mode) { return this.themeController.setMode(mode); }
  getThemeState() { return this.themeController.getState(); }
}
