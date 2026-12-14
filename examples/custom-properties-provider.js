import {
  createDefaultPropertiesRegistry,
  propertyEntry,
  propertyGroup,
} from '@aidevlib/bpmn-nova-studio';

// Example: inject company-specific approval configuration without changing
// BPMN Nova core. The values are persisted as namespaced XML attributes.
export function createCompanyPropertiesRegistry(designer) {
  designer.model.namespaceDeclarations ||= {};
  designer.model.namespaceDeclarations['xmlns:company'] ||= 'urn:company:bpmn-extension';

  const registry = createDefaultPropertiesRegistry({
    designer,
    dataProviders: {
      identity: {
        searchUsers(keyword = '') {
          return [
            { value: '${initiator}', label: '流程发起人' },
            { value: '${manager}', label: '直属主管' },
          ].filter((item) => !keyword || item.label.includes(keyword));
        },
      },
      forms: {
        listForms() {
          return [
            { value: 'expense-form', label: '报销表单' },
            { value: 'approval-form', label: '审批表单' },
          ];
        },
      },
    },
  });

  registry.registerProvider(450, {
    id: 'company-approval-properties',
    appliesTo: { kind: 'node', nodeType: 'userTask' },
    getGroups() {
      return [propertyGroup({
        id: 'company-approval',
        label: '公司审批配置',
        position: { after: 'task-config' },
        entries: [
          propertyEntry({
            id: 'approval-mode',
            type: 'select',
            label: '审批策略',
            getValue: (ctx) => ctx.extensions.get('company:approvalMode', 'single'),
            setValue: (ctx, value) => ctx.extensions.set('company:approvalMode', value),
            options: [
              ['single', '单人审批'],
              ['all', '会签'],
              ['any', '或签'],
            ],
          }),
          propertyEntry({
            id: 'button-permissions',
            type: 'company:button-permissions',
            label: '可用操作',
            getValue: (ctx) => String(ctx.extensions.get('company:buttons', 'approve,reject')).split(',').filter(Boolean),
            setValue: (ctx, value) => ctx.extensions.set('company:buttons', value.join(',')),
          }),
        ],
      })];
    },
  });

  // Framework-independent custom field renderer. React/Vue applications may
  // register framework components through createReactPropertyComponent /
  // createVuePropertyComponent instead.
  registry.registerComponent('company:button-permissions', ({ container, value, commit }) => {
    const options = [['approve', '同意'], ['reject', '驳回'], ['return', '退回']];
    container.innerHTML = options.map(([key, label]) => `
      <label style="display:inline-flex;gap:6px;margin-right:10px">
        <input type="checkbox" value="${key}" ${(value || []).includes(key) ? 'checked' : ''}/>${label}
      </label>`).join('');
    const onChange = () => commit(Array.from(container.querySelectorAll('input:checked')).map((input) => input.value));
    container.addEventListener('change', onChange);
    return () => container.removeEventListener('change', onChange);
  });

  return registry;
}
