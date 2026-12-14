import {
  CONDITION_OPERATORS,
  cloneFlowTree,
  createEmptyConditionGroup,
  createEmptyConditionRule,
} from '../../flow-tree/src/index.js';
import { compileConditionGroups } from '../../flow-tree-bpmn/src/index.js';

export function dom(tag, className = '', text = undefined) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function iconSpan(id, className = 'nova-icon nova-icon-sm') {
  const span = dom('span', className);
  span.dataset.icon = id;
  return span;
}

export function createSection(title, description = '', { action = null } = {}) {
  const section = dom('section', 'ft-prop-section');
  if (title || action) {
    const heading = dom('div', 'ft-prop-section-head');
    if (title) heading.appendChild(dom('strong', '', title));
    if (action) heading.appendChild(action);
    section.appendChild(heading);
  }
  if (description) section.appendChild(dom('p', 'ft-prop-section-desc', description));
  const body = dom('div', 'ft-prop-section-body');
  section.appendChild(body);
  return { section, body };
}

export function createField(label, control, { note = '', required = false } = {}) {
  const wrapper = dom('div', 'ft-prop-field');
  if (label) {
    const labelEl = dom('label', 'ft-prop-label');
    labelEl.appendChild(document.createTextNode(label));
    if (required) labelEl.appendChild(dom('span', 'ft-prop-required', ' *'));
    wrapper.appendChild(labelEl);
  }
  wrapper.appendChild(control);
  if (note) wrapper.appendChild(dom('div', 'ft-prop-note', note));
  return wrapper;
}

export function createTextInput({ value = '', placeholder = '', disabled = false, monospace = false, onChange }) {
  const input = dom('input', `ft-prop-input${monospace ? ' is-mono' : ''}`);
  input.type = 'text';
  input.value = value ?? '';
  if (placeholder) input.placeholder = placeholder;
  input.disabled = Boolean(disabled);
  input.addEventListener('change', () => onChange?.(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
  });
  return input;
}

export function createNumberInput({ value = 1, min = 0, max = undefined, step = 1, disabled = false, onChange }) {
  const input = dom('input', 'ft-prop-input');
  input.type = 'number';
  input.value = value ?? '';
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.step = String(step);
  input.disabled = Boolean(disabled);
  input.addEventListener('change', () => onChange?.(Number(input.value)));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
  });
  return input;
}

export function createTextarea({ value = '', rows = 3, placeholder = '', monospace = false, disabled = false, onChange }) {
  const area = dom('textarea', `ft-prop-textarea${monospace ? ' is-mono' : ''}`);
  area.rows = rows;
  area.value = value ?? '';
  if (placeholder) area.placeholder = placeholder;
  area.disabled = Boolean(disabled);
  area.addEventListener('change', () => onChange?.(area.value));
  return area;
}

export function createSelect({ value = '', options = [], disabled = false, onChange }) {
  const select = dom('select', 'ft-prop-select');
  select.disabled = Boolean(disabled);
  for (const option of options) {
    const opt = document.createElement('option');
    opt.value = String(option.value);
    opt.textContent = option.label;
    if (String(option.value) === String(value ?? '')) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => onChange?.(select.value));
  return select;
}

export function createSegmented({ value = '', options = [], compact = false, onChange }) {
  const group = dom('div', `ft-prop-segmented${compact ? ' is-compact' : ''}`);
  group.setAttribute('role', 'radiogroup');
  for (const option of options) {
    const isActive = String(option.value) === String(value ?? '');
    const btn = dom('button', `ft-prop-seg-btn${isActive ? ' is-active' : ''}`, option.label);
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
    btn.addEventListener('click', () => {
      if (!isActive) onChange?.(option.value);
    });
    group.appendChild(btn);
  }
  return group;
}

export function createSwitch({ checked = false, label = '', onChange }) {
  const button = dom('button', `ft-prop-switch${checked ? ' is-on' : ''}`);
  button.type = 'button';
  button.setAttribute('aria-pressed', checked ? 'true' : 'false');
  button.append(dom('span', 'ft-prop-switch-track'), dom('strong', '', label));
  button.addEventListener('click', () => onChange?.(!checked));
  return button;
}

async function resolveProviderItems(provider, query = '') {
  if (!provider) return [];
  const fn = provider.search || provider.list;
  if (typeof fn !== 'function') return [];
  const raw = await fn.call(provider, query);
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === 'string') return { id: item, name: item };
    return {
      id: String(item.id ?? item.value ?? item.key ?? ''),
      name: String(item.name ?? item.label ?? item.id ?? ''),
    };
  }).filter((item) => item.id);
}

export function createTargetPicker({ value = [], provider = null, i18n, onChange }) {
  const t = (key, params) => i18n.t(key, params);
  const current = Array.isArray(value) ? value.map((item) => typeof item === 'string' ? { id: item, name: item } : { id: item.id, name: item.name || item.id }) : [];
  const root = dom('div', 'ft-picker');

  const chips = dom('div', 'ft-picker-chips');
  if (!current.length) {
    chips.appendChild(dom('span', 'ft-picker-empty', t('flowTree.properties.picker.emptyHint')));
  } else {
    for (const item of current) {
      const chip = dom('span', 'ft-picker-chip');
      chip.appendChild(dom('span', '', item.name));
      const remove = dom('button', 'ft-picker-chip-remove');
      remove.type = 'button';
      remove.setAttribute('aria-label', item.name);
      remove.appendChild(iconSpan('ui.close', 'nova-icon nova-icon-xs'));
      remove.addEventListener('click', () => {
        onChange?.(current.filter((candidate) => candidate.id !== item.id));
      });
      chip.appendChild(remove);
      chips.appendChild(chip);
    }
  }
  root.appendChild(chips);

  const controls = dom('div', 'ft-picker-controls');
  const input = dom('input', 'ft-prop-input');
  input.type = 'text';
  input.placeholder = t('flowTree.properties.picker.searchPlaceholder');
  const addBtn = dom('button', 'ft-prop-mini-btn', t('flowTree.properties.picker.addButton'));
  addBtn.type = 'button';
  controls.append(input, addBtn);
  root.appendChild(controls);

  const dropdown = dom('div', 'ft-picker-dropdown');
  dropdown.hidden = true;
  root.appendChild(dropdown);

  const addItem = (item) => {
    const id = String(item?.id || '').trim();
    if (!id || current.some((existing) => existing.id === id)) return;
    onChange?.([...current, { id, name: String(item?.name || id).trim() }]);
  };

  let queryToken = 0;
  const loadSuggestions = async (query) => {
    if (!provider) {
      dropdown.hidden = true;
      return;
    }
    const token = ++queryToken;
    dropdown.hidden = false;
    dropdown.replaceChildren(dom('div', 'ft-picker-status', t('flowTree.properties.picker.loading')));
    try {
      const list = await resolveProviderItems(provider, query);
      if (token !== queryToken) return;
      const available = list.filter((item) => !current.some((existing) => existing.id === item.id));
      dropdown.replaceChildren();
      if (!available.length) {
        dropdown.hidden = true;
        return;
      }
      for (const item of available.slice(0, 12)) {
        const opt = dom('button', 'ft-picker-option');
        opt.type = 'button';
        opt.append(dom('strong', '', item.name), dom('small', '', item.id));
        opt.addEventListener('mousedown', (event) => {
          event.preventDefault();
          addItem(item);
          dropdown.hidden = true;
        });
        dropdown.appendChild(opt);
      }
    } catch {
      if (token === queryToken) dropdown.hidden = true;
    }
  };

  input.addEventListener('focus', () => loadSuggestions(input.value));
  input.addEventListener('input', () => loadSuggestions(input.value));
  input.addEventListener('blur', () => {
    setTimeout(() => { dropdown.hidden = true; }, 120);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const raw = input.value.trim();
      if (raw) addItem({ id: raw, name: raw });
    }
  });
  addBtn.addEventListener('click', () => {
    const raw = input.value.trim();
    if (raw) addItem({ id: raw, name: raw });
  });

  return root;
}

function createNativeInput({ type = 'text', value = '', placeholder = '', onChange }) {
  const input = dom('input', 'ft-prop-input');
  input.type = type;
  input.value = value ?? '';
  if (placeholder) input.placeholder = placeholder;
  input.addEventListener('change', () => onChange?.(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
  });
  return input;
}

export function createConditionBuilder({ groups = [], formFields = [], dataProviders = {}, i18n, onChange }) {
  const t = (key, params) => i18n.t(key, params);
  const root = dom('div', 'ft-cond-builder');
  const persistedGroups = Array.isArray(groups) && groups.length ? cloneFlowTree(groups) : [];
  const isDraft = persistedGroups.length === 0;
  const renderGroups = isDraft
    ? [createEmptyConditionGroup({ logic: 'AND', rules: [createEmptyConditionRule()] })]
    : persistedGroups;

  const systemFields = [
    { key: 'initiator', label: t('flowTree.properties.condition.initiatorField'), type: 'user', _system: true },
    { key: 'initiatorDept', label: t('flowTree.properties.condition.initiatorDeptField'), type: 'department', _system: true },
  ].filter((sysField) => !formFields.some((ff) => ff.key === sysField.key));
  const allFields = [...systemFields, ...formFields];

  const emit = (next) => onChange?.(next);

  const hint = dom(
    'div',
    'ft-cond-hint',
    t(isDraft ? 'flowTree.properties.condition.draftHint' : 'flowTree.properties.condition.outerOrHint'),
  );
  root.appendChild(hint);

  renderGroups.forEach((group, groupIndex) => {
    if (groupIndex > 0) {
      root.appendChild(dom('div', 'ft-cond-or-divider', t('flowTree.properties.condition.orDivider')));
    }
    const card = dom('div', 'ft-cond-group');
    const head = dom('div', 'ft-cond-group-head');
    const groupTitle = dom('span', 'ft-cond-group-title', t('flowTree.properties.condition.groupTitle', { index: groupIndex + 1 }));
    const logicToggle = createSegmented({
      value: group.logic || 'AND',
      compact: true,
      options: [
        { value: 'AND', label: t('flowTree.properties.condition.logicAndShort') },
        { value: 'OR', label: t('flowTree.properties.condition.logicOrShort') },
      ],
      onChange: (nextLogic) => {
        const copy = cloneFlowTree(renderGroups);
        copy[groupIndex].logic = nextLogic;
        emit(copy);
      },
    });
    head.append(groupTitle, logicToggle);
    if (!isDraft) {
      const removeGroupBtn = dom('button', 'ft-icon-btn is-danger');
      removeGroupBtn.type = 'button';
      removeGroupBtn.title = t('flowTree.properties.condition.removeGroup');
      removeGroupBtn.appendChild(iconSpan('ui.delete', 'nova-icon nova-icon-xs'));
      removeGroupBtn.addEventListener('click', () => {
        const copy = cloneFlowTree(renderGroups);
        copy.splice(groupIndex, 1);
        emit(copy);
      });
      head.appendChild(removeGroupBtn);
    }
    card.appendChild(head);

    const rulesHost = dom('div', 'ft-cond-rules');
    (group.rules || []).forEach((rule, ruleIndex) => {
      if (ruleIndex > 0) {
        const joiner = dom('div', 'ft-cond-rule-joiner');
        joiner.appendChild(dom(
          'span',
          '',
          group.logic === 'OR'
            ? t('flowTree.properties.condition.logicOrShort')
            : t('flowTree.properties.condition.logicAndShort'),
        ));
        rulesHost.appendChild(joiner);
      }

      const ruleRow = dom('div', 'ft-cond-rule');
      const matchedSchema = allFields.find((f) => f.key === rule.field) || null;
      const fieldType = matchedSchema?.type || rule.fieldType || 'string';

      // Field selector (grouped system + form fields) or free input with system field suggestions
      let fieldControl;
      if (formFields.length) {
        const select = dom('select', 'ft-prop-select');
        const placeholderOpt = document.createElement('option');
        placeholderOpt.value = '';
        placeholderOpt.textContent = t('flowTree.properties.condition.fieldPlaceholder');
        select.appendChild(placeholderOpt);

        if (systemFields.length) {
          const sysGroup = document.createElement('optgroup');
          sysGroup.label = t('flowTree.properties.condition.systemFieldsGroup');
          for (const field of systemFields) {
            const opt = document.createElement('option');
            opt.value = field.key;
            opt.textContent = field.label;
            sysGroup.appendChild(opt);
          }
          select.appendChild(sysGroup);
        }

        const formGroup = document.createElement('optgroup');
        formGroup.label = t('flowTree.properties.condition.formFieldsGroup');
        for (const field of formFields) {
          const opt = document.createElement('option');
          opt.value = field.key;
          opt.textContent = `${field.label} (${field.key})`;
          formGroup.appendChild(opt);
        }
        select.appendChild(formGroup);

        if (rule.field && !matchedSchema) {
          const fallbackOpt = document.createElement('option');
          fallbackOpt.value = rule.field;
          fallbackOpt.textContent = rule.fieldLabel || rule.field;
          select.appendChild(fallbackOpt);
        }
        select.value = rule.field || '';
        select.addEventListener('change', () => {
          const nextKey = select.value;
          const copy = cloneFlowTree(renderGroups);
          const nextRule = copy[groupIndex].rules[ruleIndex];
          const schema = allFields.find((f) => f.key === nextKey);
          const nextType = schema?.type || 'string';
          nextRule.field = nextKey;
          nextRule.fieldLabel = schema?.label || nextKey;
          nextRule.fieldType = nextType;
          const nextOpList = CONDITION_OPERATORS.filter((op) => !schema || op.types.includes(nextType));
          if (!nextOpList.some((op) => op.value === nextRule.operator)) {
            nextRule.operator = nextOpList[0]?.value || 'eq';
          }
          const optionsChanged = Boolean(schema?.options?.length) !== Boolean(matchedSchema?.options?.length)
            || (schema?.options?.length && matchedSchema?.key !== schema?.key);
          if (nextType !== fieldType || optionsChanged) {
            nextRule.value = '';
            nextRule.valueMax = '';
            nextRule.valueLabel = '';
          }
          emit(copy);
        });
        fieldControl = select;
      } else {
        const listId = `ft-cond-fields-${groupIndex}-${ruleIndex}-${Math.random().toString(36).slice(2, 7)}`;
        const datalist = document.createElement('datalist');
        datalist.id = listId;
        for (const field of systemFields) {
          const opt = document.createElement('option');
          opt.value = field.key;
          opt.label = field.label;
          datalist.appendChild(opt);
        }
        const wrap = dom('div', 'ft-cond-field-free');
        const freeInput = createTextInput({
          value: rule.field || '',
          placeholder: t('flowTree.properties.condition.fieldPlaceholder'),
          onChange: (nextKey) => {
            const trimmed = nextKey.trim();
            const copy = cloneFlowTree(renderGroups);
            const nextRule = copy[groupIndex].rules[ruleIndex];
            const schema = systemFields.find((f) => f.key === trimmed);
            nextRule.field = trimmed;
            nextRule.fieldLabel = schema?.label || trimmed;
            nextRule.fieldType = schema?.type || 'string';
            if (schema) {
              const nextOpList = CONDITION_OPERATORS.filter((op) => op.types.includes(schema.type));
              if (!nextOpList.some((op) => op.value === nextRule.operator)) {
                nextRule.operator = nextOpList[0]?.value || 'eq';
              }
            }
            emit(copy);
          },
        });
        freeInput.setAttribute('list', listId);
        wrap.append(freeInput, datalist);
        fieldControl = wrap;
      }

      const opList = CONDITION_OPERATORS.filter((op) => !matchedSchema || op.types.includes(fieldType));
      const validOp = opList.some((op) => op.value === rule.operator) ? rule.operator : (opList[0]?.value || 'eq');
      const opMeta = CONDITION_OPERATORS.find((op) => op.value === validOp) || CONDITION_OPERATORS[0];

      const opSelect = createSelect({
        value: validOp,
        options: opList.map((op) => ({
          value: op.value,
          label: t(`flowTree.properties.condition.operators.${op.value}`),
        })),
        onChange: (nextOp) => {
          const copy = cloneFlowTree(renderGroups);
          const nextRule = copy[groupIndex].rules[ruleIndex];
          const nextOpMeta = CONDITION_OPERATORS.find((op) => op.value === nextOp) || CONDITION_OPERATORS[0];
          nextRule.operator = nextOp;
          if (nextOpMeta.unary) {
            nextRule.value = '';
            nextRule.valueMax = '';
            nextRule.valueLabel = '';
          } else if (opMeta.multi && !nextOpMeta.multi && String(nextRule.value || '').includes(',')) {
            nextRule.value = String(nextRule.value).split(',')[0].trim();
            nextRule.valueLabel = String(nextRule.valueLabel || '').split(/[、,]/)[0].trim();
          }
          emit(copy);
        },
      });

      const removeRuleBtn = dom('button', 'ft-icon-btn is-danger');
      removeRuleBtn.type = 'button';
      removeRuleBtn.title = t('flowTree.properties.condition.removeRule');
      removeRuleBtn.appendChild(iconSpan('ui.close', 'nova-icon nova-icon-xs'));
      removeRuleBtn.addEventListener('click', () => {
        if (isDraft) {
          emit([]);
          return;
        }
        const copy = cloneFlowTree(renderGroups);
        copy[groupIndex].rules.splice(ruleIndex, 1);
        if (!copy[groupIndex].rules.length) copy.splice(groupIndex, 1);
        emit(copy);
      });

      const topLine = dom('div', 'ft-cond-rule-top');
      topLine.append(fieldControl, opSelect, removeRuleBtn);
      ruleRow.appendChild(topLine);

      if (!opMeta.unary) {
        const valueRow = dom('div', 'ft-cond-rule-value');
        const targetProvider = validOp === 'belongsToDept' || fieldType === 'department'
          ? dataProviders?.departments
          : validOp === 'hasRole'
            ? dataProviders?.roles
            : fieldType === 'user'
              ? dataProviders?.users
              : null;

        if (targetProvider && !opMeta.range) {
          const rawIds = String(rule.value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
          const rawNames = String(rule.valueLabel ?? '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);
          const currentItems = rawIds.map((id, idx) => ({ id, name: rawNames[idx] || id }));
          const allowMultiple = opMeta.multi || validOp === 'belongsToDept' || validOp === 'hasRole';
          valueRow.appendChild(createTargetPicker({
            value: currentItems,
            provider: targetProvider,
            i18n,
            onChange: (nextItems) => {
              const selected = allowMultiple ? nextItems : nextItems.slice(-1);
              const copy = cloneFlowTree(renderGroups);
              const nextRule = copy[groupIndex].rules[ruleIndex];
              nextRule.value = selected.map((item) => item.id).join(',');
              nextRule.valueLabel = selected.map((item) => item.name).join('、');
              emit(copy);
            },
          }));
        } else if (opMeta.range) {
          const inputType = fieldType === 'date' ? 'date' : fieldType === 'number' ? 'number' : 'text';
          const minInput = createNativeInput({
            type: inputType,
            value: rule.value ?? '',
            placeholder: t('flowTree.properties.condition.minPlaceholder'),
            onChange: (nextVal) => {
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = '';
              emit(copy);
            },
          });
          const maxInput = createNativeInput({
            type: inputType,
            value: rule.valueMax ?? '',
            placeholder: t('flowTree.properties.condition.maxPlaceholder'),
            onChange: (nextVal) => {
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].valueMax = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = '';
              emit(copy);
            },
          });
          valueRow.classList.add('is-range');
          valueRow.append(minInput, dom('span', 'ft-cond-range-sep', '~'), maxInput);
        } else if (matchedSchema?.options?.length && opMeta.multi) {
          const selectedVals = new Set(
            String(rule.value ?? '').split(/[,，]/).map((s) => s.trim()).filter(Boolean),
          );
          const chipsWrap = dom('div', 'ft-cond-option-chips');
          chipsWrap.title = t('flowTree.properties.condition.selectOptionsHint');
          for (const item of matchedSchema.options) {
            const optVal = String(item.value ?? item.id ?? '');
            const optLabel = item.label ?? item.name ?? optVal;
            const chip = dom('button', `ft-cond-option-chip${selectedVals.has(optVal) ? ' is-active' : ''}`, optLabel);
            chip.type = 'button';
            chip.addEventListener('click', () => {
              const nextSet = new Set(selectedVals);
              if (nextSet.has(optVal)) nextSet.delete(optVal);
              else nextSet.add(optVal);
              const ordered = matchedSchema.options
                .map((opt) => ({
                  val: String(opt.value ?? opt.id ?? ''),
                  label: opt.label ?? opt.name ?? String(opt.value ?? opt.id ?? ''),
                }))
                .filter((opt) => nextSet.has(opt.val));
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = ordered.map((opt) => opt.val).join(',');
              copy[groupIndex].rules[ruleIndex].valueLabel = ordered.map((opt) => opt.label).join('、');
              emit(copy);
            });
            chipsWrap.appendChild(chip);
          }
          valueRow.appendChild(chipsWrap);
        } else if (matchedSchema?.options?.length) {
          const optionEntries = matchedSchema.options.map((item) => ({
            value: String(item.value ?? item.id ?? ''),
            label: item.label ?? item.name ?? String(item.value ?? item.id ?? ''),
          }));
          valueRow.appendChild(createSelect({
            value: rule.value ?? '',
            options: [
              { value: '', label: t('flowTree.properties.condition.valuePlaceholder') },
              ...optionEntries,
            ],
            onChange: (nextVal) => {
              const matchedOpt = optionEntries.find((opt) => opt.value === nextVal);
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = matchedOpt?.label || '';
              emit(copy);
            },
          }));
        } else if (fieldType === 'boolean') {
          const boolOptions = [
            { value: '', label: t('flowTree.properties.condition.valuePlaceholder') },
            { value: 'true', label: t('flowTree.properties.condition.boolTrue') },
            { value: 'false', label: t('flowTree.properties.condition.boolFalse') },
          ];
          valueRow.appendChild(createSelect({
            value: rule.value ?? '',
            options: boolOptions,
            onChange: (nextVal) => {
              const matchedBool = boolOptions.find((opt) => opt.value === nextVal);
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = nextVal ? (matchedBool?.label || nextVal) : '';
              emit(copy);
            },
          }));
        } else if (fieldType === 'number' || fieldType === 'date') {
          valueRow.appendChild(createNativeInput({
            type: fieldType,
            value: rule.value ?? '',
            placeholder: t('flowTree.properties.condition.valuePlaceholder'),
            onChange: (nextVal) => {
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = '';
              emit(copy);
            },
          }));
        } else {
          valueRow.appendChild(createTextInput({
            value: rule.value ?? '',
            placeholder: t('flowTree.properties.condition.valuePlaceholder'),
            onChange: (nextVal) => {
              const copy = cloneFlowTree(renderGroups);
              copy[groupIndex].rules[ruleIndex].value = nextVal;
              copy[groupIndex].rules[ruleIndex].valueLabel = '';
              emit(copy);
            },
          }));
        }
        ruleRow.appendChild(valueRow);
      }

      rulesHost.appendChild(ruleRow);
    });
    card.appendChild(rulesHost);

    const addRuleBtn = dom('button', 'ft-prop-dashed-btn');
    addRuleBtn.type = 'button';
    addRuleBtn.append(iconSpan('ui.add', 'nova-icon nova-icon-xs'), dom('span', '', t('flowTree.properties.condition.addRule')));
    addRuleBtn.addEventListener('click', () => {
      const copy = cloneFlowTree(renderGroups);
      const firstField = formFields[0];
      copy[groupIndex].rules.push(createEmptyConditionRule({
        field: firstField?.key || '',
        fieldLabel: firstField?.label || '',
        fieldType: firstField?.type || 'string',
      }));
      emit(copy);
    });
    card.appendChild(addRuleBtn);
    root.appendChild(card);
  });

  const addGroupBtn = dom('button', 'ft-prop-action-btn');
  addGroupBtn.type = 'button';
  addGroupBtn.append(iconSpan('ui.add', 'nova-icon nova-icon-xs'), dom('span', '', t('flowTree.properties.condition.addGroup')));
  addGroupBtn.addEventListener('click', () => {
    const firstField = formFields[0];
    const copy = cloneFlowTree(renderGroups);
    copy.push(createEmptyConditionGroup({
      rules: [createEmptyConditionRule({
        field: firstField?.key || '',
        fieldLabel: firstField?.label || '',
        fieldType: firstField?.type || 'string',
      })],
    }));
    emit(copy);
  });
  root.appendChild(addGroupBtn);

  // Live JUEL preview
  const compiled = compileConditionGroups(persistedGroups);
  const preview = dom('div', 'ft-cond-preview');
  preview.append(
    dom('small', '', t('flowTree.properties.sections.conditionPreview')),
    dom('code', '', compiled || t('flowTree.properties.condition.noExpressionYet')),
  );
  root.appendChild(preview);

  return root;
}

export function createFormPermissionMatrix({ permissions = {}, formFields = [], allowEditable = true, i18n, onChange }) {
  const t = (key, params) => i18n.t(key, params);
  const root = dom('div', 'ft-perm-matrix');
  const modes = allowEditable
    ? [
      { value: 'editable', label: t('flowTree.properties.options.permEditable') },
      { value: 'readonly', label: t('flowTree.properties.options.permReadonly') },
      { value: 'hidden', label: t('flowTree.properties.options.permHidden') },
    ]
    : [
      { value: 'readonly', label: t('flowTree.properties.options.permReadonly') },
      { value: 'hidden', label: t('flowTree.properties.options.permHidden') },
    ];
  const defaultMode = allowEditable ? 'readonly' : 'readonly';

  const currentPerms = { ...(permissions || {}) };
  const fieldMap = new Map();
  for (const field of formFields || []) {
    if (field?.key) fieldMap.set(field.key, { key: field.key, label: field.label || field.key });
  }
  for (const key of Object.keys(currentPerms)) {
    if (!fieldMap.has(key)) fieldMap.set(key, { key, label: key });
  }
  const rows = [...fieldMap.values()];

  if (rows.length) {
    const table = dom('div', `ft-perm-table cols-${modes.length}`);
    const head = dom('div', 'ft-perm-head');
    head.appendChild(dom('span', '', t('flowTree.properties.formMatrix.fieldColumn')));
    for (const mode of modes) {
      const colBtn = dom('button', 'ft-perm-col-btn');
      colBtn.type = 'button';
      colBtn.title = `${t('flowTree.properties.formMatrix.batchAll')} ${mode.label}`;
      colBtn.textContent = mode.label;
      colBtn.addEventListener('click', () => {
        const next = { ...currentPerms };
        for (const row of rows) next[row.key] = mode.value;
        onChange?.(next);
      });
      head.appendChild(colBtn);
    }
    table.appendChild(head);

    for (const row of rows) {
      const currentValue = currentPerms[row.key] || defaultMode;
      const line = dom('div', 'ft-perm-row');
      const nameCell = dom('div', 'ft-perm-field-name');
      nameCell.append(dom('strong', '', row.label), dom('small', '', row.key));
      line.appendChild(nameCell);
      for (const mode of modes) {
        const radioWrap = dom('label', 'ft-perm-cell');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `ft-perm-${row.key}-${Math.random().toString(36).slice(2, 6)}`;
        radio.checked = currentValue === mode.value;
        radio.addEventListener('change', () => {
          onChange?.({ ...currentPerms, [row.key]: mode.value });
        });
        radioWrap.appendChild(radio);
        line.appendChild(radioWrap);
      }
      table.appendChild(line);
    }
    root.appendChild(table);
  } else {
    root.appendChild(dom('div', 'ft-prop-empty-box', t('flowTree.properties.formMatrix.emptyFields')));
  }

  const addBar = dom('div', 'ft-picker-controls');
  const keyInput = dom('input', 'ft-prop-input');
  keyInput.type = 'text';
  keyInput.placeholder = t('flowTree.properties.formMatrix.addFieldPlaceholder');
  const addBtn = dom('button', 'ft-prop-mini-btn', t('flowTree.properties.formMatrix.addFieldButton'));
  addBtn.type = 'button';
  const commitField = () => {
    const key = keyInput.value.trim();
    if (!key) return;
    onChange?.({ ...currentPerms, [key]: currentPerms[key] || defaultMode });
  };
  addBtn.addEventListener('click', commitField);
  keyInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); commitField(); }
  });
  addBar.append(keyInput, addBtn);
  root.appendChild(addBar);

  return root;
}

export function createKeyValueTable({ rows = [], columns = [], addLabel = 'Add', onChange }) {
  const current = Array.isArray(rows) ? cloneFlowTree(rows) : [];
  const root = dom('div', 'ft-kv-table');

  if (current.length) {
    const head = dom('div', 'ft-kv-head');
    head.style.setProperty('--ft-kv-cols', String(columns.length));
    for (const col of columns) head.appendChild(dom('span', '', col.label));
    head.appendChild(dom('span', '', ''));
    root.appendChild(head);

    current.forEach((row, rowIndex) => {
      const line = dom('div', 'ft-kv-row');
      line.style.setProperty('--ft-kv-cols', String(columns.length));
      for (const col of columns) {
        const input = dom('input', 'ft-prop-input is-compact');
        input.type = 'text';
        input.value = row?.[col.key] ?? '';
        input.placeholder = col.placeholder || '';
        input.addEventListener('change', () => {
          const copy = cloneFlowTree(current);
          copy[rowIndex][col.key] = input.value;
          onChange?.(copy);
        });
        line.appendChild(input);
      }
      const removeBtn = dom('button', 'ft-icon-btn is-danger');
      removeBtn.type = 'button';
      removeBtn.appendChild(iconSpan('ui.delete', 'nova-icon nova-icon-xs'));
      removeBtn.addEventListener('click', () => {
        const copy = cloneFlowTree(current);
        copy.splice(rowIndex, 1);
        onChange?.(copy);
      });
      line.appendChild(removeBtn);
      root.appendChild(line);
    });
  }

  const addBtn = dom('button', 'ft-prop-dashed-btn');
  addBtn.type = 'button';
  addBtn.append(iconSpan('ui.add', 'nova-icon nova-icon-xs'), dom('span', '', addLabel));
  addBtn.addEventListener('click', () => {
    const blank = Object.fromEntries(columns.map((col) => [col.key, col.defaultValue ?? '']));
    onChange?.([...current, blank]);
  });
  root.appendChild(addBtn);
  return root;
}

export function createEmbeddedStepsEditor({ node, controller, i18n }) {
  const t = (key, params) => i18n.t(key, params);
  const steps = Array.isArray(node.config?.steps) ? node.config.steps : [];
  const root = dom('div', 'ft-embedded-editor');

  if (!steps.length) {
    root.appendChild(dom('div', 'ft-prop-empty-box', t('flowTree.properties.embeddedSteps.empty')));
  } else {
    const list = dom('div', 'ft-embedded-list');
    steps.forEach((step, index) => {
      const row = dom('div', 'ft-embedded-row');
      const info = dom('button', 'ft-embedded-select');
      info.type = 'button';
      info.append(
        dom('span', 'ft-embedded-idx', String(index + 1)),
        dom('strong', '', step.name || step.id),
        dom('small', '', i18n.t(`flowTree.nodeTypes.${step.type}`)),
      );
      info.addEventListener('click', () => controller.commands.select({ kind: 'node', id: step.id }));
      const del = dom('button', 'ft-icon-btn is-danger');
      del.type = 'button';
      del.appendChild(iconSpan('ui.delete', 'nova-icon nova-icon-xs'));
      del.addEventListener('click', () => controller.commands.removeNode(step.id));
      row.append(info, del);
      list.appendChild(row);
    });
    root.appendChild(list);
  }

  const actions = dom('div', 'ft-embedded-actions');
  for (const item of [
    { type: 'approver', labelKey: 'flowTree.properties.embeddedSteps.addApprover' },
    { type: 'cc', labelKey: 'flowTree.properties.embeddedSteps.addCc' },
    { type: 'handler', labelKey: 'flowTree.properties.embeddedSteps.addHandler' },
    { type: 'trigger', labelKey: 'flowTree.properties.embeddedSteps.addTrigger' },
  ]) {
    const btn = dom('button', 'ft-prop-mini-btn', t(item.labelKey));
    btn.type = 'button';
    btn.addEventListener('click', () => {
      controller.commands.insertStep({ kind: 'embedded', subFlowId: node.id }, steps.length, item.type);
    });
    actions.appendChild(btn);
  }
  root.appendChild(actions);
  return root;
}
