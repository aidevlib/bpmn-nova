import { NODE_DEFINITIONS } from '../../core/src/index.js';
import { createI18n, resolveI18n } from '../../i18n/src/index.js';

function isBlank(value) {
  if (value === undefined || value === null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

export function getPath(object, path, fallback) {
  if (!path) return object ?? fallback;
  const value = String(path).split('.').reduce((current, part) => current == null ? undefined : current[part], object);
  return value === undefined ? fallback : value;
}

export function setPath(object, path, value) {
  const parts = String(path).split('.');
  const root = { ...(object || {}) };
  let target = root;
  let source = object || {};
  parts.forEach((part, index) => {
    if (index === parts.length - 1) {
      target[part] = value;
      return;
    }
    const sourceValue = source?.[part];
    target[part] = Array.isArray(sourceValue) ? [...sourceValue] : { ...(sourceValue || {}) };
    target = target[part];
    source = sourceValue || {};
  });
  return root;
}

export function normalizeOptions(options = []) {
  return (options || []).map((option) => {
    if (Array.isArray(option)) return { value: option[0], label: option[1] };
    if (typeof option === 'string') return { value: option, label: option };
    return option;
  });
}

function matchList(value, list) {
  if (!list || !list.length) return true;
  return list.includes(value);
}

export function matchesAppliesTo(appliesTo, context) {
  if (!appliesTo) return true;
  if (typeof appliesTo === 'function') return !!appliesTo(context);
  const { selection, element, definition, model } = context;
  if (appliesTo.kind && appliesTo.kind !== context.kind) return false;
  if (appliesTo.kinds && !matchList(context.kind, appliesTo.kinds)) return false;
  if (appliesTo.engine && appliesTo.engine !== model.engine) return false;
  if (appliesTo.engines && !matchList(model.engine, appliesTo.engines)) return false;
  if (appliesTo.nodeType && element?.type !== appliesTo.nodeType) return false;
  if (appliesTo.nodeTypes && !matchList(element?.type, appliesTo.nodeTypes)) return false;
  if (appliesTo.bpmnType && element?.bpmnType !== appliesTo.bpmnType) return false;
  if (appliesTo.bpmnTypes && !matchList(element?.bpmnType, appliesTo.bpmnTypes)) return false;
  if (appliesTo.elementKind && definition?.kind !== appliesTo.elementKind) return false;
  if (appliesTo.elementKinds && !matchList(definition?.kind, appliesTo.elementKinds)) return false;
  if (appliesTo.eventDefinition && definition?.eventDefinition !== appliesTo.eventDefinition) return false;
  if (appliesTo.eventDefinitions && !matchList(definition?.eventDefinition, appliesTo.eventDefinitions)) return false;
  if (appliesTo.selectionKind && selection?.kind !== appliesTo.selectionKind) return false;
  return true;
}

function insertGroup(groups, group) {
  if (!group || !group.id) return groups;
  const position = group.position || {};
  if (position.remove) return groups.filter((item) => item.id !== position.remove && item.id !== group.id);

  let next = [...groups];
  let index = next.length;
  const existingIndex = next.findIndex((item) => item.id === group.id);
  if (existingIndex >= 0) {
    index = existingIndex;
    next.splice(existingIndex, 1);
  }

  if (position.replace) {
    const found = next.findIndex((item) => item.id === position.replace);
    if (found >= 0) {
      index = found;
      next.splice(found, 1);
    }
  } else if (position.prepend) index = 0;
  else if (position.before) {
    const found = next.findIndex((item) => item.id === position.before);
    if (found >= 0) index = found;
  } else if (position.after) {
    const found = next.findIndex((item) => item.id === position.after);
    if (found >= 0) index = found + 1;
  } else if (position.append) index = next.length;

  index = Math.max(0, Math.min(index, next.length));
  next.splice(index, 0, group);
  return next;
}

export function propertyEntry(config) {
  return {
    type: 'text',
    ...config,
  };
}

export function propertyGroup(config) {
  return {
    entries: [],
    collapsible: true,
    ...config,
  };
}

const DEVELOPER_GROUPS = new Set([
  'namespaces', 'extension-elements', 'extension-attributes', 'flowable-process-execution', 'activiti-process-execution',
  'engine-execution', 'execution-listeners', 'task-listeners', 'field-injection', 'edge-listeners',
]);

function profileAllows(item, profile) {
  const level = item.level || (DEVELOPER_GROUPS.has(item.id) ? 'developer' : 'business');
  if (profile === 'developer') return true;
  return level !== 'developer';
}

export class PropertiesRegistry {
  constructor({ studio = null, designer = null, components = {}, dataProviders = {}, i18n = null, locale, messages } = {}) {
    this.studio = studio || designer;
    this.designer = this.studio;
    this.i18n = i18n
      ? resolveI18n(i18n)
      : (locale !== undefined || messages !== undefined ? createI18n({ locale, messages }) : null);
    this._providers = [];
    this.components = new Map(Object.entries(components));
    this.dataProviders = new Map(Object.entries(dataProviders));
  }

  setI18n(i18n) {
    this.i18n = i18n ? resolveI18n(i18n) : null;
    return this;
  }

  setDesigner(designer) {
    this.studio = designer;
    this.designer = designer;
    return this;
  }

  setStudio(studio) {
    this.studio = studio;
    this.designer = studio;
    return this;
  }

  registerProvider(priority = 500, provider) {
    if (typeof priority === 'object' && provider === undefined) {
      provider = priority;
      priority = provider.priority ?? 500;
    }
    const record = { priority, provider, order: this._providers.length };
    this._providers.push(record);
    this._providers.sort((a, b) => b.priority - a.priority || a.order - b.order);
    return () => { this._providers = this._providers.filter((item) => item !== record); };
  }

  registerComponent(name, renderer) {
    this.components.set(name, renderer);
    return () => this.components.delete(name);
  }

  registerDataProvider(name, provider) {
    this.dataProviders.set(name, provider);
    return () => this.dataProviders.delete(name);
  }

  getDataProvider(name) {
    return this.dataProviders.get(name) || null;
  }

  createContext(selection, element, options = null) {
    const studio = this.studio;
    if (selection === undefined) selection = studio?.selection ?? null;
    if (element === undefined) element = selection ? studio?.getSelectedElement?.() : null;
    const designer = studio;
    const model = studio?.model || null;
    const translator = resolveI18n(options?.i18n || this.i18n || studio?.i18n || options);
    let kind = selection?.kind || 'none';
    if (kind !== 'process' && !element) kind = 'none';
    const definition = kind === 'node' ? (NODE_DEFINITIONS[element.type] || NODE_DEFINITIONS.generic) : null;
    const context = {
      registry: this,
      studio,
      designer,
      model,
      selection,
      element: kind === 'process' ? model : kind === 'none' ? null : element,
      kind,
      definition,
      engine: model?.engine,
      profile: studio?.propertiesProfile || 'business',
      i18n: translator,
      t: (key, params) => translator.t(key, params),
      is(value) {
        if (typeof value === 'function') return !!value(context);
        if (value === kind) return true;
        if (kind === 'node') return value === element?.type || value === element?.bpmnType || value === definition?.kind;
        return false;
      },
      get(path, fallback) {
        const root = kind === 'process' ? model : element;
        return getPath(root, path, fallback);
      },
      set(path, value) {
        if (!studio || !model || kind === 'none') return;
        const parts = String(path).split('.');
        if (kind === 'process') {
          if (path === 'id') { studio.commands?.changeElementId('process', model.id, value); return; }
          if (parts[0] === 'properties') {
            const next = setPath(model.properties || {}, parts.slice(1).join('.'), value);
            studio.commands?.updateProcess({ properties: next });
          } else if (parts[0] === 'settings') {
            const next = setPath(model.settings || {}, parts.slice(1).join('.'), value);
            studio.commands?.updateProcess({ settings: next });
          } else if (parts[0] === 'resources') {
            const next = setPath(model.resources || {}, parts.slice(1).join('.'), value);
            studio.commands?.updateProcess({ resources: next });
          } else {
            studio.commands?.updateProcess(setPath({}, path, value));
          }
          return;
        }
        if (kind === 'node') {
          if (path === 'id') studio.commands?.changeElementId('node', element.id, value);
          else if (parts[0] === 'properties') {
            const next = setPath(element.properties || {}, parts.slice(1).join('.'), value);
            studio.commands?.updateNode(element.id, { properties: next });
          } else studio.commands?.updateNode(element.id, setPath({}, path, value));
          return;
        }
        if (kind === 'edge') {
          if (path === 'id') studio.commands?.changeElementId('edge', element.id, value);
          else if (parts[0] === 'properties') {
            const next = setPath(element.properties || {}, parts.slice(1).join('.'), value);
            studio.commands?.updateEdge(element.id, { properties: next });
          } else studio.commands?.updateEdge(element.id, setPath({}, path, value));
        }
      },
      extensions: {
        get(name, fallback = '') {
          return getPath(kind === 'process' ? model?.properties?.extensionAttributes : element?.properties?.extensionAttributes, name, fallback);
        },
        set(name, value) {
          const current = kind === 'process' ? (model?.properties?.extensionAttributes || {}) : (element?.properties?.extensionAttributes || {});
          const next = { ...current, [name]: value };
          context.set('properties.extensionAttributes', next);
        },
      },
      data(name) { return context.registry.getDataProvider(name); },
    };
    return context;
  }

  getGroups(selection, element, options = null) {
    const context = this.createContext(selection, element, options);
    if (context.kind === 'none' || context.kind === 'multi') return { groups: [], context };
    let groups = [];
    for (const { provider } of this._providers) {
      if (!provider || !matchesAppliesTo(provider.appliesTo, context)) continue;
      let output;
      if (typeof provider.getGroups === 'function') output = provider.getGroups(context);
      else if (typeof provider.groups === 'function') output = provider.groups(context);
      else output = provider.groups;
      if (typeof output === 'function') {
        const result = output(groups, context);
        if (Array.isArray(result)) groups = result;
        continue;
      }
      const providerGroups = Array.isArray(output) ? output : output ? [output] : [];
      for (const group of providerGroups) {
        if (!group || !matchesAppliesTo(group.appliesTo, context) || !profileAllows(group, context.profile)) continue;
        const resolved = {
          ...group,
          entries: (group.entries || []).filter((entry) => entry && profileAllows(entry, context.profile) && matchesAppliesTo(entry.appliesTo, context) && (typeof entry.visible !== 'function' || entry.visible(context))),
        };
        if (!resolved.entries.length && !resolved.alwaysShow) continue;
        groups = insertGroup(groups, resolved);
      }
    }
    return { groups, context };
  }

  getValue(entry, context) {
    if (typeof entry.getValue === 'function') return entry.getValue(context);
    if (entry.path) return context.get(entry.path, entry.defaultValue);
    return entry.value ?? entry.defaultValue;
  }

  setValue(entry, value, context) {
    if (typeof entry.parse === 'function') value = entry.parse(value, context);
    if (typeof entry.setValue === 'function') return entry.setValue(context, value);
    if (entry.path) return context.set(entry.path, value);
  }

  validateEntry(entry, context) {
    if (typeof entry.validate !== 'function') return null;
    return entry.validate(this.getValue(entry, context), context);
  }

  configuredCount(group, context) {
    return (group.entries || []).reduce((count, entry) => {
      if (['readonly', 'action'].includes(entry.type)) return count;
      const value = this.getValue(entry, context);
      if (typeof entry.isConfigured === 'function') return count + (entry.isConfigured(value, context) ? 1 : 0);
      if (Object.prototype.hasOwnProperty.call(entry, 'defaultValue') && value === entry.defaultValue) return count;
      if (value === false || isBlank(value)) return count;
      return count + 1;
    }, 0);
  }
}

export function createPropertiesRegistry(options) {
  return new PropertiesRegistry(options);
}
