import { createI18n, resolveI18n } from '../../i18n/src/index.js';
import { createDefaultIconRegistry, hydrateIcons } from '../../icons/src/index.js';
import { ThemeController } from '../../theme/src/index.js';
import {
  FLOW_TREE_NODE_DEFINITIONS,
  findFlowTreeNode,
  findFlowTreeNodeLocation,
  formatFlowTreeNodeSummary,
  resolveFlowTreeTypeLabel,
} from '../../flow-tree/src/index.js';
import { compileBranchCondition, compileDelayToTimer } from '../../flow-tree-bpmn/src/index.js';
import {
  createConditionBuilder,
  createEmbeddedStepsEditor,
  createField,
  createFormPermissionMatrix,
  createKeyValueTable,
  createNumberInput,
  createSection,
  createSegmented,
  createSelect,
  createSwitch,
  createTargetPicker,
  createTextInput,
  createTextarea,
  dom,
  iconSpan,
} from './widgets.js';

export class FlowTreePropertiesPanel {
  constructor(options = {}) {
    const {
      container,
      controller,
      dataProviders = {},
      nodePanels = {},
      onClose = null,
      iconRegistry = createDefaultIconRegistry(),
      themeController = null,
      theme = null,
      onThemeChange = null,
      i18n = null,
      locale,
      messages,
    } = options;
    if (!container) throw new Error('FlowTreePropertiesPanel requires a container.');
    if (!controller) throw new Error('FlowTreePropertiesPanel requires a FlowTreeController.');

    this.container = container;
    this.controller = controller;
    this.dataProviders = dataProviders || {};
    this.nodePanels = nodePanels || {};
    this.onClose = typeof onClose === 'function' ? onClose : null;
    this.iconRegistry = iconRegistry;

    if (i18n) {
      this.i18n = resolveI18n(i18n);
      this._ownsI18n = false;
    } else if (locale !== undefined || messages !== undefined) {
      this.i18n = createI18n({ locale, messages });
      this._ownsI18n = true;
    } else if (controller.i18n) {
      this.i18n = controller.i18n;
      this._ownsI18n = false;
    } else {
      this.i18n = createI18n();
      this._ownsI18n = true;
    }

    this.themeController = themeController || new ThemeController({ root: container, theme, onChange: onThemeChange });
    this._ownsThemeController = !themeController;
    this._activeTabByType = new Map();
    this._lastViewKey = '';
    this._formFields = [];
    this._formFieldsLoaded = false;
    this._subProcessOptions = [];
    this._customCleanups = [];

    this.container.classList.add('nova-ft-properties');
    this._offController = controller.subscribe((event) => {
      if (['selectionChanged', 'documentChanged', 'localeChanged'].includes(event.type)) {
        this.render();
      }
    });
    this._offI18n = this._ownsI18n ? this.i18n.subscribe(() => this.render()) : null;

    this._loadStaticProviders();
    this.render();
  }

  _t(key, params) {
    return this.i18n.t(key, params);
  }

  setDataProviders(nextProviders = {}) {
    this.dataProviders = nextProviders || {};
    this._formFieldsLoaded = false;
    this._loadStaticProviders();
    this.render();
  }

  setTheme(theme) { return this.themeController.setTheme(theme); }
  setLocale(locale, messages) {
    if (!this._ownsI18n && this.controller?.setLocale) return this.controller.setLocale(locale, messages);
    return this.i18n.setLocale(locale, messages);
  }

  async _loadStaticProviders() {
    const fieldsProvider = this.dataProviders?.formFields;
    if (fieldsProvider && typeof (fieldsProvider.list || fieldsProvider.search) === 'function') {
      try {
        const result = await (fieldsProvider.list || fieldsProvider.search).call(fieldsProvider);
        this._formFields = Array.isArray(result) ? result : [];
        this._formFieldsLoaded = true;
        this.render();
      } catch {
        this._formFields = [];
      }
    }
    const subProvider = this.dataProviders?.subProcesses;
    if (subProvider && typeof (subProvider.list || subProvider.search) === 'function') {
      try {
        const result = await (subProvider.list || subProvider.search).call(subProvider, '');
        this._subProcessOptions = Array.isArray(result) ? result : [];
        this.render();
      } catch {
        this._subProcessOptions = [];
      }
    }
  }

  _clearCustomCleanups() {
    this._customCleanups.splice(0).forEach((fn) => fn?.());
  }

  destroy() {
    this._clearCustomCleanups();
    this._offController?.();
    this._offI18n?.();
    this.container.innerHTML = '';
    this.container.classList.remove('nova-ft-properties');
    if (this._ownsThemeController) this.themeController.destroy();
  }

  _tabsForNode(node) {
    if (!node) return [];
    if (node.type === 'approver') {
      return [
        { id: 'basic', label: this._t('flowTree.properties.tabs.basic') },
        { id: 'rules', label: this._t('flowTree.properties.tabs.rules') },
        { id: 'buttons', label: this._t('flowTree.properties.tabs.buttons') },
        { id: 'form', label: this._t('flowTree.properties.tabs.form') },
      ];
    }
    if (node.type === 'handler') {
      return [
        { id: 'basic', label: this._t('flowTree.properties.tabs.basic') },
        { id: 'buttons', label: this._t('flowTree.properties.tabs.buttons') },
        { id: 'form', label: this._t('flowTree.properties.tabs.form') },
      ];
    }
    if (node.type === 'starter' || node.type === 'cc') {
      return [
        { id: 'basic', label: this._t('flowTree.properties.tabs.basic') },
        { id: 'form', label: this._t('flowTree.properties.tabs.form') },
      ];
    }
    return [];
  }

  render() {
    this._clearCustomCleanups();
    const state = this.controller.getState();
    const doc = state.document;
    const selection = state.selection;
    const node = selection?.kind === 'node' ? this.controller.getSelectedNode() : null;
    const issues = node
      ? state.validationIssues.filter((item) => item.nodeId === node.id)
      : state.validationIssues;

    const tabs = this._tabsForNode(node);
    let activeTab = 'basic';
    if (tabs.length) {
      const saved = this._activeTabByType.get(node.type);
      activeTab = tabs.some((item) => item.id === saved) ? saved : tabs[0].id;
    }

    const viewKey = `${node?.id || '__process__'}:${activeTab}`;
    const sameView = this._lastViewKey === viewKey;
    const scrollHost = this.container.parentElement || this.container;
    const prevScrollTop = sameView ? scrollHost.scrollTop : 0;
    this._lastViewKey = viewKey;

    const root = dom('div', 'ft-prop-root');

    // Sticky Header
    const head = dom('header', 'ft-prop-head');
    const headTop = dom('div', 'ft-prop-head-top');
    const def = node ? (this.controller.nodeRegistry.resolve(node.type) || FLOW_TREE_NODE_DEFINITIONS[node.type]) : null;
    const badge = dom('span', `ft-prop-type-badge tone-${def?.tone || 'primary'}`);
    badge.appendChild(iconSpan(def?.iconId || 'flowTree.tree', 'nova-icon nova-icon-sm'));
    const titleCopy = dom('div', 'ft-prop-head-copy');
    titleCopy.append(
      dom('strong', '', node ? (node.name || resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry })) : doc.name),
      dom('small', '', node ? `${resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry })} · ${node.id}` : `${doc.id} · ${doc.engine.toUpperCase()}`),
    );
    headTop.append(badge, titleCopy);
    if (this.onClose) {
      const closeBtn = dom('button', 'ft-prop-close-btn');
      closeBtn.type = 'button';
      closeBtn.title = this._t('flowTree.properties.closePanel');
      closeBtn.setAttribute('aria-label', this._t('flowTree.properties.closePanel'));
      closeBtn.appendChild(iconSpan('ui.close', 'nova-icon nova-icon-xs'));
      closeBtn.addEventListener('click', () => this.onClose?.());
      headTop.appendChild(closeBtn);
    }
    head.appendChild(headTop);

    // Embedded subflow breadcrumb back-link
    const nodeLoc = node ? findFlowTreeNodeLocation(doc, node.id) : null;
    if (nodeLoc?.container?.kind === 'embedded') {
      const parentSubFlow = findFlowTreeNode(doc, nodeLoc.container.subFlowId);
      if (parentSubFlow) {
        const backBtn = dom('button', 'ft-prop-breadcrumb');
        backBtn.type = 'button';
        backBtn.append(
          iconSpan('flowTree.moveLeft', 'nova-icon nova-icon-xs'),
          dom('span', '', this._t('flowTree.properties.embeddedSteps.backToSubFlow', { name: parentSubFlow.name || parentSubFlow.id })),
        );
        backBtn.addEventListener('click', () => {
          this.controller.commands.select({ kind: 'node', id: parentSubFlow.id });
        });
        head.appendChild(backBtn);
      }
    }

    // Optional Tabs
    if (tabs.length) {
      const tabBar = dom('div', 'ft-prop-tabs');
      tabBar.setAttribute('role', 'tablist');
      for (const tab of tabs) {
        const btn = dom('button', `ft-prop-tab${tab.id === activeTab ? ' is-active' : ''}`, tab.label);
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', tab.id === activeTab ? 'true' : 'false');
        const switchTab = () => {
          if (document.activeElement && this.container.contains(document.activeElement) && document.activeElement !== btn) {
            document.activeElement.blur?.();
          }
          if (this._activeTabByType.get(node.type) === tab.id) return;
          this._activeTabByType.set(node.type, tab.id);
          this.render();
        };
        btn.addEventListener('pointerdown', (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          switchTab();
        });
        btn.addEventListener('click', () => switchTab());
        tabBar.appendChild(btn);
      }
      head.appendChild(tabBar);
    }
    root.appendChild(head);

    const body = dom('div', 'ft-prop-body');

    // Validation alert banner for selected node
    if (node && issues.length) {
      const alert = dom('div', `ft-prop-alert is-${issues.some((i) => i.level === 'error') ? 'error' : 'warning'}`);
      for (const issue of issues) {
        const line = dom('div', 'ft-prop-alert-item');
        line.append(iconSpan('flowTree.warning', 'nova-icon nova-icon-xs'), dom('span', '', issue.message));
        alert.appendChild(line);
      }
      body.appendChild(alert);
    }

    // Custom host override per node type
    if (node && typeof this.nodePanels?.[node.type] === 'function') {
      const customHost = dom('div', 'ft-prop-custom-host');
      const cleanup = this.nodePanels[node.type]({
        container: customHost,
        node,
        document: doc,
        controller: this.controller,
        dataProviders: this.dataProviders,
        i18n: this.i18n,
      });
      if (typeof cleanup === 'function') this._customCleanups.push(cleanup);
      body.appendChild(customHost);
    } else if (!node) {
      this._renderProcessSettings(body, doc);
    } else if (node.type === 'starter') {
      this._renderStarter(body, node, activeTab);
    } else if (node.type === 'approver') {
      this._renderApprover(body, node, activeTab);
    } else if (node.type === 'cc') {
      this._renderCc(body, node, activeTab);
    } else if (node.type === 'handler') {
      this._renderHandler(body, node, activeTab);
    } else if (node.type === 'conditionBranch' || node.type === 'inclusiveBranch') {
      this._renderConditionBranch(body, node, doc);
    } else if (node.type === 'parallelBranch') {
      this._renderParallelBranch(body, node, doc);
    } else if (node.type === 'delay') {
      this._renderDelay(body, node);
    } else if (node.type === 'trigger') {
      this._renderTrigger(body, node);
    } else if (node.type === 'subFlow') {
      this._renderSubFlow(body, node);
    } else if (node.type === 'end') {
      this._renderEnd(body, node);
    } else {
      this._renderGenericCustomNode(body, node);
    }

    root.appendChild(body);
    this.container.replaceChildren(root);
    hydrateIcons(this.container, this.iconRegistry);
    scrollHost.scrollTop = prevScrollTop;
  }

  _renderProcessSettings(body, doc) {
    const info = createSection(this._t('flowTree.properties.sections.processInfo'));
    info.body.append(
      createField(this._t('flowTree.properties.fields.processId'), createTextInput({
        value: doc.id,
        monospace: true,
        onChange: (value) => value.trim() && this.controller.commands.updateDocument({ id: value.trim() }),
      })),
      createField(this._t('flowTree.properties.fields.processName'), createTextInput({
        value: doc.name,
        onChange: (value) => this.controller.commands.updateDocument({ name: value }),
      })),
      createField(this._t('flowTree.properties.fields.engine'), createSelect({
        value: doc.engine,
        options: [
          { value: 'flowable', label: 'Flowable (flowable:*)' },
          { value: 'activiti', label: 'Activiti (activiti:*)' },
        ],
        onChange: (value) => this.controller.commands.setEngine(value),
      })),
      createField(this._t('flowTree.properties.fields.documentation'), createTextarea({
        value: doc.description || '',
        rows: 2,
        onChange: (value) => this.controller.commands.updateDocument({ description: value }),
      })),
    );
    body.appendChild(info.section);

    const compile = createSection(this._t('flowTree.properties.sections.compileOptions'));
    compile.body.append(
      createField(this._t('flowTree.properties.fields.starterCompileMode'), createSelect({
        value: doc.settings?.starterCompileMode || 'startAndUserTask',
        options: [
          { value: 'startAndUserTask', label: this._t('flowTree.properties.options.starterCompileStartAndTask') },
          { value: 'startEvent', label: this._t('flowTree.properties.options.starterCompileStartEvent') },
        ],
        onChange: (value) => this.controller.commands.updateDocument({ settings: { starterCompileMode: value } }),
      })),
      createField(this._t('flowTree.properties.fields.ccCompileMode'), createSelect({
        value: doc.settings?.ccCompileMode || 'serviceTask',
        options: [
          { value: 'serviceTask', label: this._t('flowTree.properties.options.ccCompileServiceTask') },
          { value: 'executionListener', label: this._t('flowTree.properties.options.ccCompileListener') },
        ],
        onChange: (value) => this.controller.commands.updateDocument({ settings: { ccCompileMode: value } }),
      })),
      createField(this._t('flowTree.properties.fields.globalDedup'), createSelect({
        value: doc.settings?.autoDeduplicateApprovers || 'none',
        options: [
          { value: 'none', label: this._t('flowTree.properties.options.dedupNone') },
          { value: 'consecutive', label: this._t('flowTree.properties.options.dedupConsecutive') },
          { value: 'all', label: this._t('flowTree.properties.options.dedupAll') },
        ],
        onChange: (value) => this.controller.commands.updateDocument({ settings: { autoDeduplicateApprovers: value } }),
      })),
      createField('', createSwitch({
        checked: doc.settings?.allowWithdraw !== false,
        label: this._t('flowTree.properties.fields.allowWithdraw'),
        onChange: (checked) => this.controller.commands.updateDocument({ settings: { allowWithdraw: checked } }),
      })),
    );
    body.appendChild(compile.section);
  }

  _renderStarter(body, node, tab) {
    const config = node.config || {};
    if (tab === 'form') {
      const sec = createSection(this._t('flowTree.properties.sections.formPermissions'));
      sec.body.appendChild(createFormPermissionMatrix({
        permissions: config.formPermissions,
        formFields: this._formFields,
        allowEditable: true,
        i18n: this.i18n,
        onChange: (next) => this.controller.commands.updateNodeConfig(node.id, { formPermissions: next }),
      }));
      body.appendChild(sec.section);
      return;
    }

    const sec = createSection(this._t('flowTree.properties.sections.starterScope'));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField(this._t('flowTree.properties.fields.starterScopeType'), createSelect({
        value: config.starterScope || 'all',
        options: [
          { value: 'all', label: this._t('flowTree.properties.options.starterScopeAll') },
          { value: 'specified', label: this._t('flowTree.properties.options.starterScopeSpecified') },
        ],
        onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { starterScope: value }),
      })),
    );

    if (config.starterScope === 'specified') {
      sec.body.append(
        createField(this._t('flowTree.properties.fields.selectedUsers'), createTargetPicker({
          value: config.targets?.users || [],
          provider: this.dataProviders?.users,
          i18n: this.i18n,
          onChange: (users) => this.controller.commands.updateNodeConfig(node.id, { targets: { users } }),
        })),
        createField(this._t('flowTree.properties.fields.selectedDepartments'), createTargetPicker({
          value: config.targets?.departments || [],
          provider: this.dataProviders?.departments,
          i18n: this.i18n,
          onChange: (departments) => this.controller.commands.updateNodeConfig(node.id, { targets: { departments } }),
        })),
        createField(this._t('flowTree.properties.fields.selectedRoles'), createTargetPicker({
          value: config.targets?.roles || [],
          provider: this.dataProviders?.roles,
          i18n: this.i18n,
          onChange: (roles) => this.controller.commands.updateNodeConfig(node.id, { targets: { roles } }),
        })),
      );
    }

    sec.body.appendChild(createField('', createSwitch({
      checked: config.allowResubmit !== false,
      label: this._t('flowTree.properties.fields.allowResubmit'),
      onChange: (checked) => this.controller.commands.updateNodeConfig(node.id, { allowResubmit: checked }),
    })));
    body.appendChild(sec.section);
  }

  _appendAssigneeFields(container, node, { includeMultiSupervisor = true, includeSelfSelect = true, includeInitiatorSelf = true, includeExpression = true } = {}) {
    const config = node.config || {};
    const options = [
      { value: 'users', label: this._t('flowTree.properties.options.assigneeUsers') },
      { value: 'roles', label: this._t('flowTree.properties.options.assigneeRoles') },
      { value: 'departments', label: this._t('flowTree.properties.options.assigneeDepartments') },
      { value: 'supervisor', label: this._t('flowTree.properties.options.assigneeSupervisor') },
      ...(includeMultiSupervisor ? [{ value: 'multiLevelSupervisor', label: this._t('flowTree.properties.options.assigneeMultiSupervisor') }] : []),
      ...(includeSelfSelect ? [{ value: 'selfSelect', label: this._t('flowTree.properties.options.assigneeSelfSelect') }] : []),
      { value: 'formUser', label: this._t('flowTree.properties.options.assigneeFormUser') },
      ...(includeInitiatorSelf ? [{ value: 'initiatorSelf', label: this._t('flowTree.properties.options.assigneeInitiatorSelf') }] : []),
      ...(includeExpression ? [{ value: 'expression', label: this._t('flowTree.properties.options.assigneeExpression') }] : []),
    ];

    container.appendChild(createField(this._t('flowTree.properties.fields.assigneeType'), createSelect({
      value: config.assigneeType || 'users',
      options,
      onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { assigneeType: value }),
    })));

    const type = config.assigneeType || 'users';
    if (type === 'users') {
      container.appendChild(createField(this._t('flowTree.properties.fields.selectedUsers'), createTargetPicker({
        value: config.targets?.users || [],
        provider: this.dataProviders?.users,
        i18n: this.i18n,
        onChange: (users) => this.controller.commands.updateNodeConfig(node.id, { targets: { users } }),
      }), { required: true }));
    } else if (type === 'roles') {
      container.appendChild(createField(this._t('flowTree.properties.fields.selectedRoles'), createTargetPicker({
        value: config.targets?.roles || [],
        provider: this.dataProviders?.roles,
        i18n: this.i18n,
        onChange: (roles) => this.controller.commands.updateNodeConfig(node.id, { targets: { roles } }),
      }), { required: true }));
    } else if (type === 'departments') {
      container.appendChild(createField(this._t('flowTree.properties.fields.selectedDepartments'), createTargetPicker({
        value: config.targets?.departments || [],
        provider: this.dataProviders?.departments,
        i18n: this.i18n,
        onChange: (departments) => this.controller.commands.updateNodeConfig(node.id, { targets: { departments } }),
      }), { required: true }));
    } else if (type === 'supervisor') {
      container.appendChild(createField(this._t('flowTree.properties.fields.supervisorLevel'), createNumberInput({
        value: config.supervisorLevel || 1,
        min: 1,
        max: 10,
        onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { supervisorLevel: Math.max(1, value || 1) }),
      })));
    } else if (type === 'multiLevelSupervisor') {
      container.appendChild(createField(this._t('flowTree.properties.fields.supervisorEndLevel'), createNumberInput({
        value: config.supervisorEndLevel || 2,
        min: 1,
        max: 10,
        onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { supervisorEndLevel: Math.max(1, value || 2) }),
      })));
    } else if (type === 'selfSelect') {
      container.appendChild(createField('', createSwitch({
        checked: Boolean(config.selfSelectMultiple),
        label: this._t('flowTree.properties.fields.selfSelectMultiple'),
        onChange: (checked) => this.controller.commands.updateNodeConfig(node.id, { selfSelectMultiple: checked }),
      })));
    } else if (type === 'formUser') {
      const userFields = this._formFields.filter((f) => ['user', 'string'].includes(f.type));
      const control = userFields.length
        ? createSelect({
          value: config.formUserField || '',
          options: [{ value: '', label: '—' }, ...userFields.map((f) => ({ value: f.key, label: `${f.label} (${f.key})` }))],
          onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { formUserField: value }),
        })
        : createTextInput({
          value: config.formUserField || '',
          placeholder: 'ownerUserId',
          onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { formUserField: value.trim() }),
        });
      container.appendChild(createField(this._t('flowTree.properties.fields.formUserField'), control, { required: true }));
    } else if (type === 'expression') {
      container.appendChild(createField(this._t('flowTree.properties.fields.assigneeExpression'), createTextInput({
        value: config.expression || '',
        placeholder: '${deptManager}',
        monospace: true,
        onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { expression: value }),
      }), { required: true }));
    }
  }

  _renderApprover(body, node, tab) {
    const config = node.config || {};
    if (tab === 'form') {
      const sec = createSection(this._t('flowTree.properties.sections.formPermissions'));
      sec.body.appendChild(createFormPermissionMatrix({
        permissions: config.formPermissions,
        formFields: this._formFields,
        allowEditable: true,
        i18n: this.i18n,
        onChange: (next) => this.controller.commands.updateNodeConfig(node.id, { formPermissions: next }),
      }));
      body.appendChild(sec.section);
      return;
    }

    if (tab === 'buttons') {
      const buttons = config.buttons || {};
      const sec = createSection(this._t('flowTree.properties.sections.buttons'));
      for (const key of ['approve', 'reject', 'returnEnabled', 'transfer', 'addSign', 'delegate']) {
        sec.body.appendChild(createField('', createSwitch({
          checked: Boolean(buttons[key]),
          label: this._t(`flowTree.properties.buttons.${key}`),
          onChange: (checked) => this.controller.commands.updateNodeConfig(node.id, { buttons: { [key]: checked } }),
        })));
      }
      if (buttons.returnEnabled) {
        sec.body.appendChild(createField(this._t('flowTree.properties.fields.returnMode'), createSelect({
          value: buttons.returnMode || 'previous',
          options: [
            { value: 'previous', label: this._t('flowTree.properties.options.returnPrevious') },
            { value: 'starter', label: this._t('flowTree.properties.options.returnStarter') },
            { value: 'anyPrevious', label: this._t('flowTree.properties.options.returnAnyPrevious') },
            { value: 'specified', label: this._t('flowTree.properties.options.returnSpecified') },
          ],
          onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { buttons: { returnMode: value } }),
        })));
      }
      sec.body.appendChild(createField('', createSwitch({
        checked: buttons.commentRequiredOnReject !== false,
        label: this._t('flowTree.properties.fields.commentRequiredOnReject'),
        onChange: (checked) => this.controller.commands.updateNodeConfig(node.id, { buttons: { commentRequiredOnReject: checked } }),
      })));
      body.appendChild(sec.section);
      return;
    }

    if (tab === 'rules') {
      const emptySec = createSection(this._t('flowTree.properties.sections.emptyStrategy'));
      emptySec.body.appendChild(createField(this._t('flowTree.properties.fields.emptyStrategy'), createSelect({
        value: config.emptyStrategy || 'autoPass',
        options: [
          { value: 'autoPass', label: this._t('flowTree.properties.options.emptyAutoPass') },
          { value: 'toAdmin', label: this._t('flowTree.properties.options.emptyToAdmin') },
          { value: 'toSpecified', label: this._t('flowTree.properties.options.emptyToSpecified') },
          { value: 'reject', label: this._t('flowTree.properties.options.emptyReject') },
        ],
        onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { emptyStrategy: value }),
      })));
      if (config.emptyStrategy === 'toSpecified') {
        emptySec.body.appendChild(createField(this._t('flowTree.properties.fields.fallbackUsers'), createTargetPicker({
          value: config.fallbackUsers || [],
          provider: this.dataProviders?.users,
          i18n: this.i18n,
          onChange: (fallbackUsers) => this.controller.commands.updateNodeConfig(node.id, { fallbackUsers }),
        })));
      }
      body.appendChild(emptySec.section);

      const dedupSec = createSection(this._t('flowTree.properties.sections.sameAsInitiator'));
      dedupSec.body.append(
        createField(this._t('flowTree.properties.fields.sameAsInitiator'), createSelect({
          value: config.sameAsInitiatorStrategy || 'default',
          options: [
            { value: 'default', label: this._t('flowTree.properties.options.sameDefault') },
            { value: 'autoPass', label: this._t('flowTree.properties.options.sameAutoPass') },
            { value: 'toSupervisor', label: this._t('flowTree.properties.options.sameToSupervisor') },
            { value: 'toAdmin', label: this._t('flowTree.properties.options.sameToAdmin') },
          ],
          onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { sameAsInitiatorStrategy: value }),
        })),
        createField(this._t('flowTree.properties.fields.dedupStrategy'), createSelect({
          value: config.dedupStrategy || 'inherit',
          options: [
            { value: 'inherit', label: this._t('flowTree.properties.options.dedupInherit') },
            { value: 'none', label: this._t('flowTree.properties.options.dedupNone') },
            { value: 'consecutive', label: this._t('flowTree.properties.options.dedupConsecutive') },
            { value: 'all', label: this._t('flowTree.properties.options.dedupAll') },
          ],
          onChange: (value) => this.controller.commands.updateNodeConfig(node.id, { dedupStrategy: value }),
        })),
      );
      body.appendChild(dedupSec.section);

      const timeout = config.timeout || {};
      const timeoutSec = createSection(this._t('flowTree.properties.sections.timeout'));
      timeoutSec.body.appendChild(createField('', createSwitch({
        checked: Boolean(timeout.enabled),
        label: this._t('flowTree.properties.fields.timeoutEnabled'),
        onChange: (enabled) => this.controller.commands.updateNodeConfig(node.id, { timeout: { enabled } }),
      })));
      if (timeout.enabled) {
        const inline = dom('div', 'ft-prop-inline-2');
        inline.append(
          createField(this._t('flowTree.properties.fields.timeoutDuration'), createNumberInput({
            value: timeout.duration || 24,
            min: 1,
            onChange: (duration) => this.controller.commands.updateNodeConfig(node.id, { timeout: { duration: Math.max(1, duration || 1) } }),
          })),
          createField(this._t('flowTree.properties.fields.timeoutUnit'), createSelect({
            value: timeout.unit || 'hour',
            options: [
              { value: 'minute', label: this._t('flowTree.properties.options.unitMinute') },
              { value: 'hour', label: this._t('flowTree.properties.options.unitHour') },
              { value: 'day', label: this._t('flowTree.properties.options.unitDay') },
            ],
            onChange: (unit) => this.controller.commands.updateNodeConfig(node.id, { timeout: { unit } }),
          })),
        );
        timeoutSec.body.append(
          inline,
          createField(this._t('flowTree.properties.fields.timeoutAction'), createSelect({
            value: timeout.action || 'remind',
            options: [
              { value: 'remind', label: this._t('flowTree.properties.options.timeoutRemind') },
              { value: 'autoPass', label: this._t('flowTree.properties.options.timeoutAutoPass') },
              { value: 'autoReject', label: this._t('flowTree.properties.options.timeoutAutoReject') },
              { value: 'transfer', label: this._t('flowTree.properties.options.timeoutTransfer') },
            ],
            onChange: (action) => this.controller.commands.updateNodeConfig(node.id, { timeout: { action } }),
          })),
        );
      }
      body.appendChild(timeoutSec.section);
      return;
    }

    // Basic tab
    const basicSec = createSection(this._t('flowTree.properties.sections.assignee'));
    basicSec.body.appendChild(createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
      value: node.name,
      onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
    })));
    this._appendAssigneeFields(basicSec.body, node);
    body.appendChild(basicSec.section);

    const modeSec = createSection(this._t('flowTree.properties.sections.approvalMode'));
    modeSec.body.appendChild(createField(this._t('flowTree.properties.fields.approvalMode'), createSelect({
      value: config.approvalMode || 'or',
      options: [
        { value: 'or', label: this._t('flowTree.properties.options.modeOr') },
        { value: 'and', label: this._t('flowTree.properties.options.modeAnd') },
        { value: 'sequential', label: this._t('flowTree.properties.options.modeSequential') },
        { value: 'percentage', label: this._t('flowTree.properties.options.modePercentage') },
      ],
      onChange: (approvalMode) => this.controller.commands.updateNodeConfig(node.id, { approvalMode }),
    })));
    if (config.approvalMode === 'percentage') {
      modeSec.body.appendChild(createField(this._t('flowTree.properties.fields.passPercentage'), createNumberInput({
        value: config.passPercentage ?? 60,
        min: 1,
        max: 100,
        onChange: (passPercentage) => this.controller.commands.updateNodeConfig(node.id, { passPercentage: Math.max(1, Math.min(100, passPercentage || 60)) }),
      })));
    }
    body.appendChild(modeSec.section);
  }

  _renderCc(body, node, tab) {
    const config = node.config || {};
    if (tab === 'form') {
      const sec = createSection(this._t('flowTree.properties.sections.formPermissions'));
      sec.body.appendChild(createFormPermissionMatrix({
        permissions: config.formPermissions,
        formFields: this._formFields,
        allowEditable: false,
        i18n: this.i18n,
        onChange: (next) => this.controller.commands.updateNodeConfig(node.id, { formPermissions: next }),
      }));
      body.appendChild(sec.section);
      return;
    }

    const sec = createSection(this._t('flowTree.properties.sections.ccTargets'));
    sec.body.appendChild(createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
      value: node.name,
      onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
    })));
    this._appendAssigneeFields(sec.body, node, {
      includeMultiSupervisor: false,
      includeSelfSelect: false,
      includeInitiatorSelf: false,
      includeExpression: false,
    });
    sec.body.append(
      createField('', createSwitch({
        checked: Boolean(config.allowStarterSelfSelect),
        label: this._t('flowTree.properties.fields.allowStarterSelfSelectCc'),
        onChange: (allowStarterSelfSelect) => this.controller.commands.updateNodeConfig(node.id, { allowStarterSelfSelect }),
      })),
      createField(this._t('flowTree.properties.fields.ccTiming'), createSelect({
        value: config.ccTiming || 'onArrive',
        options: [
          { value: 'onArrive', label: this._t('flowTree.properties.options.ccOnArrive') },
          { value: 'onProcessEnd', label: this._t('flowTree.properties.options.ccOnProcessEnd') },
        ],
        onChange: (ccTiming) => this.controller.commands.updateNodeConfig(node.id, { ccTiming }),
      })),
      createField(this._t('flowTree.properties.fields.ccDelegateExpression'), createTextInput({
        value: config.delegateExpression || '${novaCcDelegate}',
        monospace: true,
        onChange: (delegateExpression) => this.controller.commands.updateNodeConfig(node.id, { delegateExpression }),
      })),
    );
    body.appendChild(sec.section);
  }

  _renderHandler(body, node, tab) {
    const config = node.config || {};
    if (tab === 'form') {
      const sec = createSection(this._t('flowTree.properties.sections.formPermissions'));
      sec.body.appendChild(createFormPermissionMatrix({
        permissions: config.formPermissions,
        formFields: this._formFields,
        allowEditable: true,
        i18n: this.i18n,
        onChange: (next) => this.controller.commands.updateNodeConfig(node.id, { formPermissions: next }),
      }));
      body.appendChild(sec.section);
      return;
    }

    if (tab === 'buttons') {
      const buttons = config.buttons || {};
      const sec = createSection(this._t('flowTree.properties.sections.buttons'));
      for (const key of ['complete', 'transfer', 'returnEnabled']) {
        sec.body.appendChild(createField('', createSwitch({
          checked: Boolean(buttons[key]),
          label: this._t(`flowTree.properties.buttons.${key}`),
          onChange: (checked) => this.controller.commands.updateNodeConfig(node.id, { buttons: { [key]: checked } }),
        })));
      }
      body.appendChild(sec.section);
      return;
    }

    const sec = createSection(this._t('flowTree.properties.sections.handlerAssignee'));
    sec.body.appendChild(createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
      value: node.name,
      onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
    })));
    this._appendAssigneeFields(sec.body, node, { includeMultiSupervisor: false });
    sec.body.appendChild(createField(this._t('flowTree.properties.sections.handlerMode'), createSelect({
      value: config.completionMode || 'or',
      options: [
        { value: 'or', label: this._t('flowTree.properties.options.modeOr') },
        { value: 'and', label: this._t('flowTree.properties.options.modeAnd') },
        { value: 'sequential', label: this._t('flowTree.properties.options.modeSequential') },
      ],
      onChange: (completionMode) => this.controller.commands.updateNodeConfig(node.id, { completionMode }),
    })));
    body.appendChild(sec.section);
  }

  _renderConditionBranch(body, node, doc) {
    const config = node.config || {};
    const loc = findFlowTreeNodeLocation(doc, node.id);
    const route = loc?.route;
    const sec = createSection(this._t('flowTree.properties.sections.conditionMode'));

    sec.body.appendChild(createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
      value: node.name,
      onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
    })));

    if (route && !node.isDefault) {
      const movableCount = Math.max(1, route.branches.filter((b) => !b.isDefault).length);
      const priorityOptions = Array.from({ length: movableCount }, (_, index) => ({
        value: String(index),
        label: this._t('flowTree.canvas.priorityBadge', { priority: index + 1 }),
      }));
      sec.body.appendChild(createField(this._t('flowTree.properties.fields.priority'), createSelect({
        value: String(loc.branchIndex),
        options: priorityOptions,
        onChange: (targetIndex) => this.controller.commands.reorderBranch(route.id, loc.branchIndex, Number(targetIndex)),
      })));
    }

    if (node.isDefault) {
      sec.body.appendChild(dom('div', 'ft-prop-empty-box', this._t('flowTree.canvas.defaultBranchSummary')));
      body.appendChild(sec.section);

      const siblings = (route?.branches || []).filter((item) => !item.isDefault);
      if (siblings.length) {
        const siblingSec = createSection(this._t('flowTree.properties.condition.siblingOverview'));
        const list = dom('div', 'ft-cond-sibling-list');
        for (const sibling of siblings) {
          const summary = formatFlowTreeNodeSummary(sibling, {
            i18n: this.i18n,
            nodeRegistry: this.controller.nodeRegistry,
            document: doc,
          });
          const itemBtn = dom('button', 'ft-cond-sibling-item');
          itemBtn.type = 'button';
          itemBtn.append(
            dom('span', 'ft-cond-sibling-badge', this._t('flowTree.canvas.priorityBadge', { priority: sibling.priority })),
            dom('span', 'ft-cond-sibling-name', sibling.name || sibling.id),
            dom('small', 'ft-cond-sibling-summary', summary || this._t('flowTree.properties.condition.siblingEmpty')),
          );
          itemBtn.addEventListener('click', () => {
            this.controller.commands.select({ kind: 'node', id: sibling.id });
          });
          list.appendChild(itemBtn);
        }
        siblingSec.body.appendChild(list);
        body.appendChild(siblingSec.section);
      }
      return;
    }

    sec.body.appendChild(createField(this._t('flowTree.properties.fields.branchConditionMode'), createSegmented({
      value: config.mode || 'visual',
      options: [
        { value: 'visual', label: this._t('flowTree.properties.condition.visualModeShort') },
        { value: 'expression', label: this._t('flowTree.properties.condition.expressionModeShort') },
      ],
      onChange: (mode) => this.controller.commands.updateNodeConfig(node.id, { mode }),
    })));
    body.appendChild(sec.section);

    if ((config.mode || 'visual') === 'expression') {
      const exprSec = createSection(this._t('flowTree.properties.sections.conditionExpression'));
      const varPool = [
        { key: 'initiator', label: this._t('flowTree.properties.condition.initiatorField') },
        { key: 'initiatorDept', label: this._t('flowTree.properties.condition.initiatorDeptField') },
        ...this._formFields.filter((f) => f.key !== 'initiator' && f.key !== 'initiatorDept'),
      ];
      const textarea = createTextarea({
        value: config.expression || '',
        rows: 4,
        monospace: true,
        placeholder: '${amount >= 50000 && department == \'RD\'}',
        onChange: (expression) => this.controller.commands.updateNodeConfig(node.id, { expression }),
      });

      const varBarWrap = dom('div', 'ft-prop-field');
      varBarWrap.appendChild(dom('label', 'ft-prop-label', this._t('flowTree.properties.condition.insertVariable')));
      const varBar = dom('div', 'ft-cond-var-chips');
      for (const field of varPool) {
        const chip = dom('button', 'ft-cond-var-chip', `${field.label} (${field.key})`);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          const current = textarea.value || '';
          const trimmed = current.trim();
          let nextValue;
          if (!trimmed) {
            nextValue = `\${${field.key} == ''}`;
          } else {
            const start = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : current.length;
            const end = Number.isInteger(textarea.selectionEnd) ? textarea.selectionEnd : current.length;
            nextValue = `${current.slice(0, start)}${field.key}${current.slice(end)}`;
          }
          textarea.value = nextValue;
          this.controller.commands.updateNodeConfig(node.id, { expression: nextValue });
        });
        varBar.appendChild(chip);
      }
      varBarWrap.appendChild(varBar);
      exprSec.body.appendChild(varBarWrap);

      exprSec.body.appendChild(createField('', textarea));
      const compiled = compileBranchCondition(node);
      const preview = dom('div', 'ft-cond-preview');
      preview.append(
        dom('small', '', this._t('flowTree.properties.sections.conditionPreview')),
        dom('code', '', compiled || this._t('flowTree.properties.condition.noExpressionYet')),
      );
      exprSec.body.appendChild(preview);
      body.appendChild(exprSec.section);
    } else {
      const hasRules = Array.isArray(config.conditionGroups) && config.conditionGroups.length > 0;
      let clearBtn = null;
      if (hasRules) {
        clearBtn = dom('button', 'ft-prop-link-btn', this._t('flowTree.properties.condition.clearAll'));
        clearBtn.type = 'button';
        clearBtn.addEventListener('click', () => {
          this.controller.commands.updateNodeConfig(node.id, { conditionGroups: [] });
        });
      }
      const builderSec = createSection(this._t('flowTree.properties.sections.conditionBuilder'), '', { action: clearBtn });
      builderSec.body.appendChild(createConditionBuilder({
        groups: config.conditionGroups || [],
        formFields: this._formFields,
        dataProviders: this.dataProviders,
        i18n: this.i18n,
        onChange: (conditionGroups) => this.controller.commands.updateNodeConfig(node.id, { conditionGroups }),
      }));
      body.appendChild(builderSec.section);
    }
  }

  _renderParallelBranch(body, node, doc) {
    const loc = findFlowTreeNodeLocation(doc, node.id);
    const route = loc?.route;
    const sec = createSection(this._t('flowTree.nodeTypes.parallelBranch'), this._t('flowTree.canvas.parallelBranchSummary'));
    sec.body.appendChild(createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
      value: node.name,
      onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
    })));
    sec.body.appendChild(dom('div', 'ft-cond-tip-box', this._t('flowTree.properties.condition.parallelTip')));
    body.appendChild(sec.section);

    if (route?.branches?.length > 1) {
      const siblingSec = createSection(this._t('flowTree.properties.condition.parallelSiblings'));
      const list = dom('div', 'ft-cond-sibling-list');
      for (const sibling of route.branches) {
        const isCurrent = sibling.id === node.id;
        const itemBtn = dom('button', `ft-cond-sibling-item${isCurrent ? ' is-current' : ''}`);
        itemBtn.type = 'button';
        itemBtn.append(
          dom('span', 'ft-cond-sibling-name', sibling.name || sibling.id),
          dom('small', 'ft-cond-sibling-summary', `${sibling.steps?.length || 0}`),
        );
        itemBtn.addEventListener('click', () => {
          if (!isCurrent) this.controller.commands.select({ kind: 'node', id: sibling.id });
        });
        list.appendChild(itemBtn);
      }
      siblingSec.body.appendChild(list);
      body.appendChild(siblingSec.section);
    }
  }

  _renderDelay(body, node) {
    const config = node.config || {};
    const sec = createSection(this._t('flowTree.properties.sections.delayConfig'));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField(this._t('flowTree.properties.fields.delayType'), createSelect({
        value: config.delayType || 'duration',
        options: [
          { value: 'duration', label: this._t('flowTree.properties.options.delayDuration') },
          { value: 'fixedDate', label: this._t('flowTree.properties.options.delayFixedDate') },
          { value: 'cron', label: this._t('flowTree.properties.options.delayCron') },
        ],
        onChange: (delayType) => this.controller.commands.updateNodeConfig(node.id, { delayType }),
      })),
    );

    if ((config.delayType || 'duration') === 'duration') {
      const inline = dom('div', 'ft-prop-inline-2');
      inline.append(
        createField(this._t('flowTree.properties.fields.delayValue'), createNumberInput({
          value: config.duration || 1,
          min: 1,
          onChange: (duration) => this.controller.commands.updateNodeConfig(node.id, { duration: Math.max(1, duration || 1) }),
        })),
        createField(this._t('flowTree.properties.fields.delayUnit'), createSelect({
          value: config.unit || 'hour',
          options: [
            { value: 'minute', label: this._t('flowTree.properties.options.unitMinute') },
            { value: 'hour', label: this._t('flowTree.properties.options.unitHour') },
            { value: 'day', label: this._t('flowTree.properties.options.unitDay') },
          ],
          onChange: (unit) => this.controller.commands.updateNodeConfig(node.id, { unit }),
        })),
      );
      sec.body.appendChild(inline);
    } else if (config.delayType === 'fixedDate') {
      sec.body.appendChild(createField(this._t('flowTree.properties.fields.delayDate'), createTextInput({
        value: config.fixedDate || '',
        placeholder: '2026-12-31T09:00:00+08:00 or ${dueDate}',
        monospace: true,
        onChange: (fixedDate) => this.controller.commands.updateNodeConfig(node.id, { fixedDate }),
      })));
    } else {
      sec.body.appendChild(createField(this._t('flowTree.properties.fields.delayCron'), createTextInput({
        value: config.cronExpression || '',
        placeholder: 'R3/PT1H or 0 0 9 * * ?',
        monospace: true,
        onChange: (cronExpression) => this.controller.commands.updateNodeConfig(node.id, { cronExpression }),
      })));
    }

    const compiled = compileDelayToTimer(config);
    const preview = dom('div', 'ft-cond-preview');
    preview.append(dom('small', '', `BPMN timer (${compiled.timerType})`), dom('code', '', compiled.timerValue || '—'));
    sec.body.appendChild(preview);
    body.appendChild(sec.section);
  }

  _renderTrigger(body, node) {
    const config = node.config || {};
    const sec = createSection(this._t('flowTree.properties.sections.triggerConfig'));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField(this._t('flowTree.properties.fields.triggerType'), createSelect({
        value: config.triggerType || 'webhook',
        options: [
          { value: 'webhook', label: this._t('flowTree.properties.options.triggerWebhook') },
          { value: 'serviceClass', label: this._t('flowTree.properties.options.triggerClass') },
          { value: 'delegateExpression', label: this._t('flowTree.properties.options.triggerDelegateExpression') },
          { value: 'expression', label: this._t('flowTree.properties.options.triggerExpression') },
        ],
        onChange: (triggerType) => this.controller.commands.updateNodeConfig(node.id, { triggerType }),
      })),
    );

    if ((config.triggerType || 'webhook') === 'webhook') {
      sec.body.append(
        createField(this._t('flowTree.properties.fields.webhookMethod'), createSelect({
          value: config.method || 'POST',
          options: ['POST', 'PUT', 'GET', 'PATCH', 'DELETE'].map((m) => ({ value: m, label: m })),
          onChange: (method) => this.controller.commands.updateNodeConfig(node.id, { method }),
        })),
        createField(this._t('flowTree.properties.fields.webhookUrl'), createTextInput({
          value: config.url || '',
          placeholder: 'https://api.example.com/webhook',
          monospace: true,
          onChange: (url) => this.controller.commands.updateNodeConfig(node.id, { url }),
        }), { required: true }),
        createField(this._t('flowTree.properties.fields.webhookHeaders'), createKeyValueTable({
          rows: config.headers || [],
          columns: [
            { key: 'key', label: this._t('flowTree.properties.params.headerKey'), placeholder: 'Authorization' },
            { key: 'value', label: this._t('flowTree.properties.params.headerValue'), placeholder: 'Bearer ...' },
          ],
          addLabel: this._t('flowTree.properties.params.addRow'),
          onChange: (headers) => this.controller.commands.updateNodeConfig(node.id, { headers }),
        })),
        createField(this._t('flowTree.properties.fields.webhookBody'), createTextarea({
          value: config.bodyTemplate || '',
          rows: 4,
          monospace: true,
          onChange: (bodyTemplate) => this.controller.commands.updateNodeConfig(node.id, { bodyTemplate }),
        })),
      );
    } else {
      sec.body.append(
        createField(this._t('flowTree.properties.fields.implementation'), createTextInput({
          value: config.implementation || '',
          placeholder: config.triggerType === 'serviceClass' ? 'com.example.workflow.OrderDelegate' : '${orderDelegate}',
          monospace: true,
          onChange: (implementation) => this.controller.commands.updateNodeConfig(node.id, { implementation }),
        }), { required: true }),
        createField(this._t('flowTree.properties.fields.fieldsInjection'), createKeyValueTable({
          rows: config.fields || [],
          columns: [
            { key: 'name', label: this._t('flowTree.properties.params.fieldName'), placeholder: 'topic' },
            { key: 'value', label: this._t('flowTree.properties.params.fieldValue'), placeholder: 'order.created' },
          ],
          addLabel: this._t('flowTree.properties.params.addRow'),
          onChange: (fields) => this.controller.commands.updateNodeConfig(node.id, { fields: fields.map((f) => ({ type: 'string', ...f })) }),
        })),
      );
    }

    sec.body.append(
      createField(this._t('flowTree.properties.fields.resultVariable'), createTextInput({
        value: config.resultVariable || '',
        monospace: true,
        placeholder: 'webhookResult',
        onChange: (resultVariable) => this.controller.commands.updateNodeConfig(node.id, { resultVariable }),
      })),
      createField('', createSwitch({
        checked: Boolean(config.async),
        label: this._t('flowTree.properties.fields.asyncExecution'),
        onChange: (asyncFlag) => this.controller.commands.updateNodeConfig(node.id, { async: asyncFlag }),
      })),
    );
    if (config.async) {
      sec.body.appendChild(createField(this._t('flowTree.properties.fields.retryCycle'), createTextInput({
        value: config.retryCycle || '',
        monospace: true,
        placeholder: 'R3/PT5M',
        onChange: (retryCycle) => this.controller.commands.updateNodeConfig(node.id, { retryCycle }),
      })));
    }
    body.appendChild(sec.section);
  }

  _renderSubFlow(body, node) {
    const config = node.config || {};
    const sec = createSection(this._t('flowTree.properties.sections.subFlowConfig'));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField(this._t('flowTree.properties.fields.subFlowMode'), createSelect({
        value: config.subFlowMode || 'callActivity',
        options: [
          { value: 'callActivity', label: this._t('flowTree.properties.options.subFlowCallActivity') },
          { value: 'embedded', label: this._t('flowTree.properties.options.subFlowEmbedded') },
        ],
        onChange: (subFlowMode) => this.controller.commands.updateNodeConfig(node.id, { subFlowMode }),
      })),
    );

    if ((config.subFlowMode || 'callActivity') === 'callActivity') {
      const targetControl = this._subProcessOptions.length
        ? createSelect({
          value: config.calledElement || '',
          options: [
            { value: '', label: '—' },
            ...this._subProcessOptions.map((item) => ({ value: item.id, label: `${item.name} (${item.id})` })),
            ...(config.calledElement && !this._subProcessOptions.some((o) => o.id === config.calledElement)
              ? [{ value: config.calledElement, label: config.calledElement }]
              : []),
          ],
          onChange: (calledElement) => this.controller.commands.updateNodeConfig(node.id, { calledElement }),
        })
        : createTextInput({
          value: config.calledElement || '',
          monospace: true,
          placeholder: 'Process_SubApproval',
          onChange: (calledElement) => this.controller.commands.updateNodeConfig(node.id, { calledElement }),
        });

      sec.body.append(
        createField(this._t('flowTree.properties.fields.calledElement'), targetControl, { required: true }),
        createField('', createSwitch({
          checked: config.inheritBusinessKey !== false,
          label: this._t('flowTree.properties.fields.inheritBusinessKey'),
          onChange: (inheritBusinessKey) => this.controller.commands.updateNodeConfig(node.id, { inheritBusinessKey }),
        })),
        createField('', createSwitch({
          checked: config.inheritVariables !== false,
          label: this._t('flowTree.properties.fields.inheritVariables'),
          onChange: (inheritVariables) => this.controller.commands.updateNodeConfig(node.id, { inheritVariables }),
        })),
        createField(this._t('flowTree.properties.fields.inParameters'), createKeyValueTable({
          rows: config.inParameters || [],
          columns: [
            { key: 'source', label: this._t('flowTree.properties.params.source'), placeholder: 'amount' },
            { key: 'target', label: this._t('flowTree.properties.params.target'), placeholder: 'subAmount' },
          ],
          addLabel: this._t('flowTree.properties.params.addRow'),
          onChange: (inParameters) => this.controller.commands.updateNodeConfig(node.id, { inParameters }),
        })),
        createField(this._t('flowTree.properties.fields.outParameters'), createKeyValueTable({
          rows: config.outParameters || [],
          columns: [
            { key: 'source', label: this._t('flowTree.properties.params.target'), placeholder: 'subResult' },
            { key: 'target', label: this._t('flowTree.properties.params.source'), placeholder: 'approvedResult' },
          ],
          addLabel: this._t('flowTree.properties.params.addRow'),
          onChange: (outParameters) => this.controller.commands.updateNodeConfig(node.id, { outParameters }),
        })),
      );
    } else {
      sec.body.append(
        dom('p', 'ft-prop-section-desc', this._t('flowTree.properties.fields.embeddedStepsHint')),
        createEmbeddedStepsEditor({ node, controller: this.controller, i18n: this.i18n }),
      );
    }

    body.appendChild(sec.section);
  }

  _renderEnd(body, node) {
    const sec = createSection(this._t('flowTree.properties.sections.endConfig'), this._t('flowTree.canvas.endSummary'));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField(this._t('flowTree.properties.fields.documentation'), createTextarea({
        value: node.config?.documentation || '',
        rows: 3,
        onChange: (documentation) => this.controller.commands.updateNodeConfig(node.id, { documentation }),
      })),
    );
    body.appendChild(sec.section);
  }

  _renderGenericCustomNode(body, node) {
    const sec = createSection(resolveFlowTreeTypeLabel(node.type, { i18n: this.i18n, nodeRegistry: this.controller.nodeRegistry }));
    sec.body.append(
      createField(this._t('flowTree.properties.fields.nodeName'), createTextInput({
        value: node.name,
        onChange: (value) => this.controller.commands.updateNode(node.id, { name: value }),
      })),
      createField('JSON Config', createTextarea({
        value: JSON.stringify(node.config || {}, null, 2),
        rows: 6,
        monospace: true,
        onChange: (raw) => {
          try {
            const parsed = JSON.parse(raw);
            this.controller.commands.updateNode(node.id, { config: parsed });
          } catch {
            // Keep editing until valid JSON
          }
        },
      })),
    );
    body.appendChild(sec.section);
  }
}
