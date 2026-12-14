import { resolveI18n } from '../../i18n/src/index.js';
import {
  createEmptyConditionGroup,
  createEmptyConditionRule,
  createFlowTreeBranch,
  createFlowTreeNode,
  createFlowTreeRoute,
  normalizeFlowTreeDocument,
} from './schema.js';

export function createEmptyFlowTree(engine = 'flowable', options = null) {
  const i18n = resolveI18n(options);
  return normalizeFlowTreeDocument({
    id: 'Process_Approval_1',
    name: i18n.t('flowTree.defaultProcessName'),
    engine,
    starter: { id: 'Starter_1', name: i18n.t('flowTree.defaultStarterName') },
    steps: [],
    end: { id: 'End_1', name: i18n.t('flowTree.defaultEndName') },
  }, { ...options, i18n });
}

export function createSampleFlowTree(engine = 'flowable', options = null) {
  const i18n = resolveI18n(options);
  const isEn = i18n.resolvedLocale === 'en-US';
  const starter = createFlowTreeNode('starter', {
    id: 'Starter_Purchase',
    name: isEn ? 'Purchase Initiator' : '采购申请人',
    config: {
      starterScope: 'all',
      allowResubmit: true,
      formPermissions: {
        title: 'editable',
        amount: 'editable',
        department: 'editable',
        urgency: 'editable',
        vendorNote: 'editable',
        financeCode: 'hidden',
      },
    },
  }, { i18n });

  const deptManager = createFlowTreeNode('approver', {
    id: 'Approver_DeptManager',
    name: isEn ? 'Direct Manager' : '直属主管审批',
    config: {
      assigneeType: 'supervisor',
      supervisorLevel: 1,
      approvalMode: 'or',
      emptyStrategy: 'toAdmin',
      sameAsInitiatorStrategy: 'autoPass',
      buttons: {
        approve: true,
        reject: true,
        returnEnabled: true,
        returnMode: 'starter',
        transfer: true,
        addSign: true,
        delegate: false,
        commentRequiredOnReject: true,
      },
      formPermissions: {
        title: 'readonly',
        amount: 'readonly',
        department: 'readonly',
        urgency: 'readonly',
        vendorNote: 'editable',
        financeCode: 'hidden',
      },
    },
  }, { i18n });

  const vpApproval = createFlowTreeNode('approver', {
    id: 'Approver_VP',
    name: isEn ? 'VP Countersign' : '分管副总会签',
    config: {
      assigneeType: 'roles',
      targets: {
        users: [],
        roles: [{ id: 'role_vp', name: isEn ? 'Vice President' : '分管副总' }],
        departments: [],
      },
      approvalMode: 'and',
      emptyStrategy: 'toAdmin',
      timeout: { enabled: true, duration: 24, unit: 'hour', action: 'remind' },
      formPermissions: {
        title: 'readonly',
        amount: 'readonly',
        department: 'readonly',
        urgency: 'readonly',
        vendorNote: 'readonly',
        financeCode: 'readonly',
      },
    },
  }, { i18n });

  const legalReview = createFlowTreeNode('approver', {
    id: 'Approver_Legal',
    name: isEn ? 'Legal Review' : '法务合规审核',
    config: {
      assigneeType: 'users',
      targets: {
        users: [{ id: 'chen_legal', name: isEn ? 'Lin Chen' : '陈琳（法务）' }],
        roles: [],
        departments: [],
      },
      approvalMode: 'or',
    },
  }, { i18n });

  const financeHandler = createFlowTreeNode('handler', {
    id: 'Handler_FinanceCode',
    name: isEn ? 'Finance Cost Coding' : '财务填写预算编码',
    config: {
      assigneeType: 'roles',
      targets: {
        users: [],
        roles: [{ id: 'role_finance', name: isEn ? 'Finance Ops' : '财务专员' }],
        departments: [],
      },
      completionMode: 'or',
      formPermissions: {
        title: 'readonly',
        amount: 'readonly',
        department: 'readonly',
        urgency: 'readonly',
        vendorNote: 'readonly',
        financeCode: 'editable',
      },
    },
  }, { i18n });

  const parallelReview = createFlowTreeRoute('parallelRoute', {
    id: 'ParallelRoute_HighValue',
    name: isEn ? 'Compliance & Finance Parallel' : '法务与财务并行复核',
    branches: [
      createFlowTreeBranch('parallelRoute', {
        id: 'ParallelBranch_Legal',
        name: isEn ? 'Legal Track' : '法务审核线',
        priority: 1,
        steps: [legalReview],
      }, { i18n }),
      createFlowTreeBranch('parallelRoute', {
        id: 'ParallelBranch_Finance',
        name: isEn ? 'Finance Track' : '财务核价线',
        priority: 2,
        steps: [financeHandler],
      }, { i18n }),
    ],
  }, { i18n });

  const financeApprover = createFlowTreeNode('approver', {
    id: 'Approver_FinanceLead',
    name: isEn ? 'Finance Lead' : '财务负责人审批',
    config: {
      assigneeType: 'users',
      targets: {
        users: [{ id: 'zhou_fin', name: isEn ? 'Min Zhou' : '周敏（财务）' }],
        roles: [],
        departments: [],
      },
      approvalMode: 'or',
    },
  }, { i18n });

  const amountCondition = createFlowTreeRoute('conditionRoute', {
    id: 'ConditionRoute_Amount',
    name: isEn ? 'Amount Routing' : '采购金额分流',
    branches: [
      createFlowTreeBranch('conditionRoute', {
        id: 'Branch_HighAmount',
        name: isEn ? 'Amount >= 50,000' : '金额 ≥ 50,000',
        priority: 1,
        isDefault: false,
        config: {
          mode: 'visual',
          conditionGroups: [
            createEmptyConditionGroup({
              id: 'Group_HighAmount',
              logic: 'AND',
              rules: [
                createEmptyConditionRule({
                  id: 'Rule_HighAmount',
                  field: 'amount',
                  fieldLabel: isEn ? 'Amount' : '采购金额',
                  fieldType: 'number',
                  operator: 'gte',
                  value: '50000',
                }),
              ],
            }),
          ],
          expression: '',
        },
        steps: [vpApproval, parallelReview],
      }, { i18n }),
      createFlowTreeBranch('conditionRoute', {
        id: 'Branch_MediumAmount',
        name: isEn ? '10,000 - 50,000' : '10,000 ≤ 金额 < 50,000',
        priority: 2,
        isDefault: false,
        config: {
          mode: 'visual',
          conditionGroups: [
            createEmptyConditionGroup({
              id: 'Group_MediumAmount',
              logic: 'AND',
              rules: [
                createEmptyConditionRule({
                  id: 'Rule_MediumAmount',
                  field: 'amount',
                  fieldLabel: isEn ? 'Amount' : '采购金额',
                  fieldType: 'number',
                  operator: 'between',
                  value: '10000',
                  valueMax: '49999',
                }),
              ],
            }),
          ],
          expression: '',
        },
        steps: [financeApprover],
      }, { i18n }),
      createFlowTreeBranch('conditionRoute', {
        id: 'Branch_Default',
        name: isEn ? 'Other (< 10,000)' : '其他情况（< 10,000）',
        priority: 3,
        isDefault: true,
        steps: [],
      }, { i18n }),
    ],
  }, { i18n });

  const ccProcurement = createFlowTreeNode('cc', {
    id: 'Cc_Procurement',
    name: isEn ? 'CC Procurement' : '抄送采购归档组',
    config: {
      assigneeType: 'users',
      targets: {
        users: [
          { id: 'wang_ops', name: isEn ? 'Lei Wang' : '王磊（采购）' },
          { id: 'li_admin', name: isEn ? 'Fang Li' : '李芳（行政）' },
        ],
        roles: [],
        departments: [],
      },
      allowStarterSelfSelect: true,
      delegateExpression: '${novaCcDelegate}',
    },
  }, { i18n });

  const erpTrigger = createFlowTreeNode('trigger', {
    id: 'Trigger_ErpSync',
    name: isEn ? 'Sync ERP Order' : '同步 ERP 生成采购单',
    config: {
      triggerType: 'webhook',
      method: 'POST',
      url: 'https://erp.example.com/api/purchase-orders',
      resultVariable: 'erpOrderId',
      async: true,
      retryCycle: 'R3/PT5M',
    },
  }, { i18n });

  return normalizeFlowTreeDocument({
    id: 'Process_PurchaseFlowTree',
    name: isEn ? 'Enterprise Purchase Approval' : '企业采购审批流程',
    engine,
    description: isEn
      ? 'Structured DingTalk/Feishu-style approval workflow compiled to executable BPMN 2.0 XML.'
      : '钉钉 / 飞书风格结构化审批流，可直接编译为 Flowable / Activiti 可执行 BPMN 2.0 XML。',
    starter,
    steps: [deptManager, amountCondition, ccProcurement, erpTrigger],
    end: { id: 'End_Purchase', name: i18n.t('flowTree.defaultEndName') },
  }, { i18n });
}

export function createSampleFlowTreeRuntime(doc = null, options = null) {
  const i18n = resolveI18n(options);
  const isEn = i18n.resolvedLocale === 'en-US';
  const starterId = doc?.starter?.id || 'Starter_Purchase';
  return {
    instanceId: 'INST-2026-08421',
    processKey: doc?.id || 'Process_PurchaseFlowTree',
    status: 'running',
    startTime: '2026-12-05T09:12:00+08:00',
    activities: [
      {
        id: 'act_starter_1',
        elementId: starterId,
        status: 'completed',
        outcome: 'submitted',
        participant: { id: 'zhang_req', name: isEn ? 'Wei Zhang' : '张伟' },
        startTime: '2026-12-05T09:12:00+08:00',
        endTime: '2026-12-05T09:12:18+08:00',
        comment: isEn ? 'Submitted server cluster procurement request (¥86,000).' : '提交服务器集群采购申请（预算 ¥86,000）。',
      },
      {
        id: 'act_dept_1',
        elementId: 'Approver_DeptManager',
        status: 'completed',
        outcome: 'approved',
        participant: { id: 'liu_mgr', name: isEn ? 'Yang Liu' : '刘洋' },
        startTime: '2026-12-05T09:12:20+08:00',
        endTime: '2026-12-05T09:28:40+08:00',
        comment: isEn ? 'Budget confirmed for Q4 capacity expansion.' : '同意，已纳入 Q4 扩容预算。',
      },
      {
        id: 'act_vp_1',
        elementId: 'Approver_VP',
        visitId: 'visit_vp_1',
        multiInstanceId: 'mi_vp_1',
        approvalMode: 'all',
        status: 'completed',
        outcome: 'approved',
        participant: { id: 'zhao_vp', name: isEn ? 'Jun Zhao' : '赵军（副总）' },
        startTime: '2026-12-05T09:29:00+08:00',
        endTime: '2026-12-05T10:05:12+08:00',
        comment: isEn ? 'Approved. Ensure legal review covers SLA clause.' : '同意采购，请法务重点核查维保 SLA 条款。',
      },
      {
        id: 'act_legal_1',
        elementId: 'Approver_Legal',
        status: 'completed',
        outcome: 'approved',
        participant: { id: 'chen_legal', name: isEn ? 'Lin Chen' : '陈琳（法务）' },
        startTime: '2026-12-05T10:05:20+08:00',
        endTime: '2026-12-05T10:18:45+08:00',
        comment: isEn ? 'Contract template reviewed without risk.' : '合同条款审核通过，无合规风险。',
      },
      {
        id: 'act_finance_1',
        elementId: 'Handler_FinanceCode',
        status: 'active',
        outcome: 'pending',
        participant: { id: 'zhou_fin', name: isEn ? 'Min Zhou' : '周敏（财务）' },
        startTime: '2026-12-05T10:05:20+08:00',
      },
    ],
    actions: [
      {
        id: 'action_1',
        type: 'submit',
        elementId: starterId,
        activityId: 'act_starter_1',
        actor: { id: 'zhang_req', name: isEn ? 'Wei Zhang' : '张伟' },
        occurredAt: '2026-12-05T09:12:18+08:00',
        content: { plainText: isEn ? 'Submitted server cluster procurement request (¥86,000).' : '提交服务器集群采购申请（预算 ¥86,000）。' },
      },
      {
        id: 'action_2',
        type: 'approve',
        elementId: 'Approver_DeptManager',
        activityId: 'act_dept_1',
        actor: { id: 'liu_mgr', name: isEn ? 'Yang Liu' : '刘洋' },
        occurredAt: '2026-12-05T09:28:40+08:00',
        content: { plainText: isEn ? 'Budget confirmed for Q4 capacity expansion.' : '同意，已纳入 Q4 扩容预算。' },
      },
      {
        id: 'action_3',
        type: 'approve',
        elementId: 'Approver_VP',
        activityId: 'act_vp_1',
        visitId: 'visit_vp_1',
        actor: { id: 'zhao_vp', name: isEn ? 'Jun Zhao' : '赵军（副总）' },
        occurredAt: '2026-12-05T10:05:12+08:00',
        content: { plainText: isEn ? 'Approved. Ensure legal review covers SLA clause.' : '同意采购，请法务重点核查维保 SLA 条款。' },
      },
      {
        id: 'action_4',
        type: 'approve',
        elementId: 'Approver_Legal',
        activityId: 'act_legal_1',
        actor: { id: 'chen_legal', name: isEn ? 'Lin Chen' : '陈琳（法务）' },
        occurredAt: '2026-12-05T10:18:45+08:00',
        content: { plainText: isEn ? 'Contract template reviewed without risk.' : '合同条款审核通过，无合规风险。' },
      },
    ],
    activeElements: ['Handler_FinanceCode'],
    completedElements: [starterId, 'Approver_DeptManager', 'Approver_VP', 'Approver_Legal'],
    skippedElements: ['Approver_FinanceLead'],
  };
}

export function createSampleFlowTreeDataProviders(options = null) {
  const i18n = resolveI18n(options);
  const isEn = i18n.resolvedLocale === 'en-US';
  const users = [
    { id: 'liu_mgr', name: isEn ? 'Yang Liu (Engineering)' : '刘洋（研发部）' },
    { id: 'zhao_vp', name: isEn ? 'Jun Zhao (VP)' : '赵军（副总）' },
    { id: 'chen_legal', name: isEn ? 'Lin Chen (Legal)' : '陈琳（法务）' },
    { id: 'zhou_fin', name: isEn ? 'Min Zhou (Finance)' : '周敏（财务）' },
    { id: 'wang_ops', name: isEn ? 'Lei Wang (Procurement)' : '王磊（采购）' },
    { id: 'li_admin', name: isEn ? 'Fang Li (Admin)' : '李芳（行政）' },
  ];
  const roles = [
    { id: 'role_dept_head', name: isEn ? 'Department Head' : '部门负责人' },
    { id: 'role_vp', name: isEn ? 'Vice President' : '分管副总' },
    { id: 'role_finance', name: isEn ? 'Finance Ops' : '财务专员' },
    { id: 'role_cfo', name: isEn ? 'CFO' : '财务总监' },
    { id: 'role_legal', name: isEn ? 'Legal Counsel' : '法务合规' },
  ];
  const departments = [
    { id: 'dept_rd', name: isEn ? 'R&D Center' : '研发中心' },
    { id: 'dept_fin', name: isEn ? 'Finance Dept' : '财务部' },
    { id: 'dept_ops', name: isEn ? 'Procurement & Ops' : '采购行政部' },
    { id: 'dept_sales', name: isEn ? 'Enterprise Sales' : '企业销售部' },
  ];
  const formFields = [
    { key: 'title', label: isEn ? 'Request Title' : '采购主题', type: 'string' },
    { key: 'amount', label: isEn ? 'Amount' : '采购金额', type: 'number' },
    { key: 'department', label: isEn ? 'Department' : '申请部门', type: 'department' },
    {
      key: 'urgency',
      label: isEn ? 'Priority' : '紧急程度',
      type: 'select',
      options: [
        { value: 'normal', label: isEn ? 'Normal' : '普通' },
        { value: 'urgent', label: isEn ? 'Urgent' : '紧急' },
      ],
    },
    { key: 'vendorNote', label: isEn ? 'Vendor Note' : '供应商说明', type: 'string' },
    { key: 'financeCode', label: isEn ? 'Budget Code' : '预算科目编码', type: 'string' },
  ];
  const subProcesses = [
    { id: 'Process_VendorOnboarding', name: isEn ? 'Vendor Onboarding' : '供应商准入子流程' },
    { id: 'Process_ContractSeal', name: isEn ? 'Contract Seal Approval' : '合同用印子流程' },
    { id: 'Process_PaymentSettlement', name: isEn ? 'Payment Settlement' : '付款结算子流程' },
  ];

  const filterList = (list, query = '') => {
    const keyword = String(query || '').trim().toLowerCase();
    if (!keyword) return list;
    return list.filter((item) => item.name.toLowerCase().includes(keyword) || item.id.toLowerCase().includes(keyword));
  };

  return {
    users: { search: (query) => filterList(users, query) },
    roles: { list: (query) => filterList(roles, query) },
    departments: { list: (query) => filterList(departments, query) },
    formFields: { list: () => formFields },
    subProcesses: { list: (query) => filterList(subProcesses, query) },
  };
}
