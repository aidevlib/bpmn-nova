# Changelog

## v0.1.0 — @aidevlib 组织迁移首版、内置发起人节点与纯净拓扑导出

发布日期：2026-12-14

1. 迁移至 `@aidevlib` npm 组织并统一发布 `0.1.0`（默认 `latest` 通道）：公开包调整为 `@aidevlib/bpmn-nova-studio`、`@aidevlib/bpmn-nova-react` 与 `@aidevlib/bpmn-nova-vue`（React / Vue 适配器精确依赖 `@aidevlib/bpmn-nova-studio@0.1.0`），同步更新全部公开文档、示例与随包 AI 上下文（`llms.txt` / `llms-full.txt`），并补齐仓库根目录与三个公开包的完整 Apache-2.0 `LICENSE` 正文。
2. 标准 BPMN 设计器内置默认「发起人 / Starter」节点语义与视觉：`STARTER_TASK_PRESET`、`createStarterTaskPreset()`、`isStarterTask()`、`findStarterTask()`、`findStarterTasks()` 与 `isStarterDirectlyAfterStart()`，基于标准 `userTask` 与 `nova:nodeKind="starter"` 并默认开启 `detectFromTopology` 拓扑兜底兼容存量纯净 BPMN XML；新增 `node.starterTask` / `node.starterStartBundle` 图标、明暗双主题 `--nova-tone-starter-task-*` 令牌、`data-node-role="starter"` / `.mb-node-role-starter` 视觉角色与默认副标题「发起人本人」/`Initiator`，同步保持 SVG 导出一致。
3. 调色板、控制器限额、组合起点模板与校验增强：新增 `config.modeling.starterTask`（支持 `enabled`、`max`、`detectFromTopology` 与 `paletteMode: 'separate' | 'bundled'`），在调色板、快捷添加、连线插点、复制粘贴及 XML 导入中统一执行发起人开关与上限置灰；开启 `paletteMode: 'bundled'` 后可在根流程「常用」分组一键成对拖出 `开始 → 发起人`（支持单步撤销、子流程自动退回独立 `startEvent`），并新增 `createApprovalStarterProcess()`、`STARTER_START_TEMPLATE_ID`、`createStarterStartTemplate()` 与 `createDefaultTemplateRegistry()`；内置校验自动跳过发起人节点缺少办理人告警，并在发起人未直连于开始事件之后时给出告警。
4. 标准 BPMN XML 导出增强与 `pureTopology` 透传：`BpmnStudioController`、`shell.actions`、`BpmnDesigner` 及 React / Vue 适配器 `exportXml(engine?, options?)` 统一支持 `{ pureTopology: true }` 剥离 `nova:*`、厂商命名空间与 `extensionElements`（含 `association` 与 `messageFlow`），输出纯净 BPMN 2.0 XML；常规导出检测到 `nova:*` 属性时自动补全 `xmlns:nova="urn:bpmn-nova:approval"`；同步补充 `BpmnStudio` 一键美化（`actions.beautify()` / `rerouteEdges()` / `LayoutOptions`）文档。

兼容与迁移：从历史 `@bpmn-nova/{studio,react,vue}` 迁移至 `@aidevlib/bpmn-nova-{studio,react,vue}` 时仅需替换依赖包名与导入路径（含样式路径），组件 API、事件与 BPMN XML 格式保持兼容；`starterTask` 默认 `paletteMode` 为 `'separate'`、`detectFromTopology` 为 `true`，若宿主不希望对无 `nova:nodeKind` 标记的纯 BPMN `startEvent → userTask` 进行拓扑发起人识别，可显式配置 `config.modeling.starterTask = { detectFromTopology: false }`。

## v0.4.1 — Structured Approval Tree Designer (FlowTree)

发布日期：2026-12-05

1. 新增钉钉 / 飞书风格的结构化审批树设计器独立组件：通过 `@bpmn-nova/studio/flow-tree` 子路径以及 `@bpmn-nova/react`、`@bpmn-nova/vue` 根入口导出 `FlowTreeStudio`、`FlowTreeCanvas`、`FlowTreePropertiesPanel` 与 `useFlowTree` / `createFlowTreeController`，支持完整 11 类业务节点（发起人、审批人、抄送人、办理人、条件分支、并行分支、包容分支、延迟等待、触发器、外部/内嵌子流程、结束）与宿主自定义节点注册，提供彩色卡片头、圆角分支连线、分支折叠、边缘优先级切换、拖拽重排、节点复制、自动解包及撤销/重做交互。
2. 内置 Flowable / Activiti BPMN 2.0 编译器与双层反编译器（`compileFlowTreeToBpmn`、`exportFlowTreeBpmnXml`、`decompileBpmnToFlowTree`）：支持将审批树直接编译为带自动 DI 布局与 `xmlns:nova="urn:bpmn-nova:approval"` 扩展的可执行 BPMN 2.0 XML（默认“开始事件 + 发起人任务”模式支持退回重提，覆盖会签/或签/依次审批/百分比通过、抄送 `ServiceTask`、条件优先级与默认分支、ISO-8601 定时器、Webhook / Delegate 触发器及外部/内嵌子流程），并支持 L1 无损还原与 L2 结构化图反编译。
3. 内置完整审批业务属性面板与扩展机制：涵盖 9 种选人模式与异步 `dataProviders` 选人器、空审批人/与发起人相同/自动去重/超时与按钮操作权限配置、可视化多组 `AND/OR` 条件构建器（含实时 JUEL 预览与高级表达式模式）、表单字段权限矩阵（支持列级批量设值与自定义字段）及内嵌子流程步骤编辑；支持 `nodePanels`、`nodeCardRenderer`、`nodeSummaryResolver` 及 React/Vue 原生 `header` / `right` 插槽替换。
4. 支持 `流程设计`、`流程预览`（审批树 / BPMN 图）与 `审批轨迹`（审批树 + 节点审批详情浮层 / BPMN 图 / 垂直时间轴）三种运行模式、实时校验定位、BPMN XML 预览模态框、纯矢量 SVG 导出预览（浅色 / 深色 / 透明背景）、`zh-CN` / `en-US` 双语同步及 `prefers-reduced-motion` 动效适配；`BpmnViewer` 审批投影同步保留 `nova:nodeKind="cc"` 抄送节点。
5. 公共包统一发布为正式版 `0.4.1`（默认 `latest` 通道），React / Vue Adapter 精确依赖同版本 `@bpmn-nova/studio@0.4.1`。

兼容：FlowTree 作为独立组件与子路径提供，不改变既有自由画布 `BpmnStudio`、`BpmnDesigner`、`BpmnViewer` 与 `PropertiesPanel` 的默认 API、样式及行为；从 `0.4.0` 升级无需任何代码迁移。

## v0.4.0 — I18n, Runtime Time Formatting & Timeline Overlay Fix

发布日期：2026-12-04

1. 内置零第三方依赖多语言（i18n）：默认提供 `zh-CN` 与 `en-US` 两套完整词典，支持初始化传入 `locale` / `messages` 局部覆盖任意词条键，以及通过 `setLocale(locale?, messages?)` 或 React/Vue 响应式 Prop 在运行中原地切换语言，不重建控制器或画布，保留撤销栈、选中项、视口、子流程作用域与已有节点名称。Studio、React、Vue 根入口同步导出 `zhCN`、`enUS`、`createI18n`、`resolveI18n`、`DEFAULT_LOCALE` 及相关 TypeScript 类型。
2. 新增运行态时间格式化配置：支持通过 `formatRuntimeTime` 自定义回调或基于 `Intl.DateTimeFormat` 的 `runtimeTimeFormat` 选项（`timeZone`、`locale`、`dateStyle`、`timeStyle`、`hour12`）统一覆盖节点详情（`details`）、驳回/退回记录（`transition`）、移动时间线（`timeline`）与 SVG 导出（`svg`）四个运行态展示面，不影响时间排序、访问归并与失效推断；`BpmnViewer.refreshPresentation()` 在 `instance` 模式下也支持按最新配置原地刷新并保留视口、滚动位置与已打开详情。
3. 修复移动时间线（`compact`）滚动后浮层错位问题：将外层 `.mb-runtime-timeline-host` 固定为 `overflow: hidden` 的可视区定位容器，新增内层 `.mb-runtime-timeline-scroll` 承载纵向滚动与滚动位置保存/恢复，并补齐 `popover` 详情浮层上下可视区边界钳制；向下滚动后打开底部详情抽屉、附件大图预览与 SVG 导出预览均完整覆盖可视区且不再偏移。
4. 公共包统一提升为正式版 `0.4.0`（默认 `latest` 通道），Adapter 精确依赖同版本 `@bpmn-nova/studio`。

兼容：默认语言保持 `zh-CN`，未传 `locale`、`messages`、`formatRuntimeTime` 或 `runtimeTimeFormat` 时默认文案与运行态时间展示与 `0.3.9-preview` 一致；安装命令无需再附加 `@preview` 标签。

## v0.3.9 Preview — Canvas Head & Header Fit

发布日期：2026-11-15

1. 新增 `config.ui.canvasHead`：`editingMode: false` 隐藏画布左上角的“编辑模式”徽标，`scopePath: 'nested'` 只在子流程等嵌套作用域显示作用域路径；没有可显示内容时浮动头部不留空白与点击区域。`setConfig()` 更新后立即生效，非法取值抛 `TypeError`。类型 `StudioCanvasHeadConfig` 从 Studio、React、Vue 根声明入口导出。
2. `allowedModes` 只有一种时，默认 Header 不再显示无法切换的模式切换；运行时 `setAllowedModes()` 增减模式时随之出现或消失。
3. 修复容器宽度不超过 1120px 时 Header 换成两行、撤销、一键美化与 `headerActions` 内容被遮挡无法点击的问题；实例模式的审批轨迹视图切换仍显示在中间。
4. 公共包统一提升为 `0.3.9-preview`，Adapter 精确依赖同版本 Studio。

兼容：不传 `canvasHead` 时浮动头部与 `0.3.8-preview` 一致。只允许一种模式时不再显示模式切换属于默认行为变化；需要该控件的宿主请至少允许两种模式。

## v0.3.8 Preview — Node Limits, Element Reveal & Import Errors

发布日期：2026-11-14

1. 新增 `config.modeling.nodeLimits`，按节点类型限制数量（例如只允许一个开始事件）。上限按整个模型统计、包含全部子流程作用域，与 `allowedNodeTypes` 一样只在创建 Controller 时生效。
2. 控制器新增 `canAddNode()`、`canChangeNodeType()`、`nodeLimitReason()`；创建节点、创建模板、快捷新增、节点类型转换和 XML 导入五条路径共用同一判断。失败沿用各自既有约定：`createNode()` / `createTemplate()` / 导入抛错，`quickAdd()` 返回 `null`，`changeNodeType()` 返回 `false`，均不提交、不写入撤销栈。
3. 界面同步生效：调色板项（含宿主注册的自定义项）在超限时禁用、不可拖拽并显示原因，模型变化后自动恢复；快捷添加菜单与属性面板“节点类型”下拉过滤超限类型；节点与包含超限类型的**模板**在拖放时静默返回 `null`，不再把异常抛进浏览器事件回调。
4. `BpmnCanvas` 新增 `revealElement(id, options?)` 与 `setViewportState()`。节点、连线（含自动布线的连线）都能定位；`zoom` 支持保持缩放、按 `fitSelection()` 的算法拟合，或指定目标缩放。元素在子流程中时先切换作用域再定位，编号不存在返回 `false` 且不改变视口与选择。React Ref 与 Vue Expose 同步提供。
5. React、Vue 根声明入口补齐签名中用到的全部公开类型，宿主在 pnpm 严格模式下无需 `@bpmn-nova/studio` 直依赖即可 `import type`。
6. 新增 `onImportError`（React）与 `import-error`（Vue）：`xml` 解析失败，或被 `allowedNodeTypes` / `edgeTypes` / `nodeLimits` 拒绝时，首次失败挂载空流程、更新失败保留当前模型，组件不再因导入异常而卸载；未提供回调时改为 `console.error` 输出一次。
7. `BpmnStudio`、`BpmnDesigner`、`BpmnViewer` 与 `useBpmnStudio` 的回调改为传出不可变快照：`onChange` / `change`、`onSelectionChange` / `selection-change`、`onScopeChange` / `scope-change` 的参数都是事件里已克隆的副本，宿主直接放进框架状态即可获得新引用并正常重新渲染。
8. 公共包统一提升为 `0.3.8-preview`，Adapter 精确依赖同版本 Studio。

兼容：不配置 `nodeLimits` 时行为与 `0.3.7-preview` 一致。`revealElement()` 不影响 `getSelectionBounds()` / `fitSelection()` 的既有语义，选中工具栏与右键菜单定位不变。回调参数从内部引用变为快照属于行为修正：依赖“改写回调参数可影响画布”的写法不再生效，依赖引用恒定的实现需要改为读取新快照。`error.message` 仍面向开发者，解析失败时会拼接浏览器解析器原文，展示给终端用户的文案由宿主决定。

## v0.3.7 Preview — Compact Timeline Avatars

发布日期：2026-09-08

1. Compact 移动时间线的人工任务卡在标题左侧展示处理人头像；有 `participant.avatarUrl` 时出图，否则用名字首字，与默认节点详情一致。
2. 会签多人叠放最多两个头像，其余以 `+N` 表示；预测节点、自动任务和驳回/退回条不画头像。
3. 移动时间线的 SVG 导出与确认预览使用同一套处理人头像：有图则嵌入 Data URL，失败或未提供时回退姓名首字。
4. 公共包统一提升为 `0.3.7-preview`，Adapter 精确依赖同版本 Studio。

兼容：不新增 Runtime 字段或 Resolver；只写 `assignee` 名字的旧 Snapshot 仍显示首字。路径图节点和操作行本轮不变。

## v0.3.6 Preview — Runtime Semantics & Viewport Preservation

发布日期：2026-09-07

1. 同一实例更新 Runtime 时保留画布缩放、平移和仍有效的选择；Compact Timeline 保留滚动。隐藏或零尺寸容器不会用空矩形计算 Fit。
2. `setRegions()` 只调整区域布局，不再自动 Fit；主动 `fitView()` 与底部最佳视图保持不变。
3. 共享 Runtime 明确 Element / 工作项 / Visit 三套 ID，新增 `invalidatedElementIds`，并提供 `inspectRuntime()` 诊断入口。
4. 时间比较与展示分离：`parseRuntimeInstant()` / `formatRuntimeInstant()` 供详情、Timeline 和 SVG 共用，不再补毫秒或把数组下标当成时间。
5. 按有效 Visit 聚合重办、会签/或签和并发独立执行；当前摘要使用 `latestAction`，历史非空意见留在 `latestNonEmptyComment`。
6. Vue/React 根入口导出上述 Runtime 函数与类型；`activityState()` 声明与实现均为访问状态对象。
7. 公共包统一提升为 `0.3.6-preview`，Adapter 精确依赖同版本 Studio。

兼容：旧 `invalidatedActivityIds` 仍表示 BPMN 元素 ID；无时区旧时间可解析并诊断歧义；展示计算不改写 Model、XML、History 和 Runtime 原始记录。

## v0.3.5 Preview — Sidebar Composition, Geometry Compatibility & Runtime Integration

### Added

- Vue 原生 `#right` 与 React `right` Render Prop，复用 Core `slots.right`，在宿主应用树内替换右侧内容；Header/Right Context 共用响应式 `panelSelection`，Core 提供 `getPanelSelection()` / `subscribePanelSelection()`。
- `config.ui.leftPanel/rightPanel` 配置独立折叠，右侧支持默认 Flex 与整体 Scroll；Shell 和框架 Handle/Expose 提供折叠状态、设置与订阅方法，Vue `sidebar-change` / React `onSidebarChange` 同步发送只读事件。
- 左右分隔线中点常驻折叠按钮，200ms 可反向过渡、减少动态效果支持及键盘语义；宽窄屏独立记忆状态，窄容器首次收起、展开挤压画布而非抽屉。
- 独立审批轨迹接入指南：匹配 XML 与 Snapshot、Flowable/Activiti 字段映射及版本边界、宿主纯转换器、单人/等待/会签/或签/驳回重入场景、Vue/React/Core 刷新与交互、资源解析及验收排错。
- Vue/React 根声明入口显式重导出 14 个 Runtime 数据、点击事件与资源 Resolver 类型；旧发布版可通过 Props 推导类型，不需要 Studio 直依赖。
- 指南纳入 AI 文档生成来源，随根及三个公共包的 `llms-full.txt` 提供完整离线上下文。

### Changed

- Studio Instance 默认隐藏右侧；显式 `regions.right: 'default'` 可开启，`hidden` 移除整个区域和按钮。Config 保留未配置意图，插槽不覆盖隐藏规则。
- 右侧默认 Flex 下内置标题固定、内容滚动；自定义内容的表单和滚动状态在收起/隐藏后保留，不重建 Canvas 或自动 Fit。
- 使用文档补齐内容替换、隐藏/收起区别、Flex/Scroll、框架示例、事件与响应式选择；Playground 不新增演示控件。
- 根版本及 Studio、React、Vue 统一为 `0.3.5-preview`，React/Vue 精确依赖同版本 Studio；全局统一版本与三个公共包全量发布规则见发布文档。

### Fixed

- 五类网关、数据对象和数据存储的标准内部图形按实际容器等比缩小并明确居中，修复小尺寸 BPMN DI 下的溢出、标签重叠和连接错位；保留默认尺寸外观与既有事件修复。
- DOM 与纯 SVG 通过内部 `node-geometry` 共用缩放、圆角外轮廓、图标区域、标签定位及显示端点求交；可见连线和命中区域一致，已贴边箭头不继续穿入图形，Runtime 路径同样适用。
- SVG 自定义 Renderer 先于显示路径准备且每节点仅调用一次，成功接管跳过标准几何与端点校正；原有失败/显式降级行为保持。

### Compatibility

- 旧顶层配置保持显式优先。自定义完整 Layout 与独立 Designer/Viewer 不接管默认侧栏功能，业务持久化职责不变。
- 几何修复不改变模型 ID、DI Bounds、原始 waypoint、XML 取整与序列化、History 和 Runtime 事实，不新增尺寸 API 或配置。无法求交、退化路径及无效尺寸保守回退。
- Runtime 接入指南及类型门面不调整 Runtime 算法，也不新增引擎连接器或后端接口；引擎映射参考不等于真实引擎联调完成。

## v0.3.4 Preview — Adapter Facade & Host UI Configuration

### Added

- `BpmnStudioConfig` 将建模约束、Shell UI、Viewer 展示和 SVG Export 默认选项收敛到 `config.modeling`、`config.ui`、`config.viewer` 与 `config.export`。
- `config.ui.controlSize` 提供 `small`、`medium`、`large` 和 24px–48px 自定义像素高度；Core/Vue/React Header Context 同步公开只读 `ui`，并提供宿主控件可继承的 CSS Variables。
- `BpmnStudioShell.getConfig()` / `setConfig()` 及 Vue/React Handle 对应方法，支持在不重建 Canvas 的情况下更新 UI、Viewer 和 Export 配置。

### Changed

- 原顶层建模、区域、侧栏宽度、Viewer 与 SVG Export 配置继续兼容并标记 Deprecated；新旧同时出现时保留旧顶层显式值的优先级。
- Header 控件固定尺寸改为 Config 驱动；默认 `medium` 保持既有 32px 普通控件与 58px Header，底部缩放区、画布浮动工具、Palette 和 Properties 不受影响。

### Fixed

- React/Vue 公共声明入口显式重导出常用 Core 模型、选区、图元与布局类型，使宿主只安装所选 Adapter 时也能直接使用 `ProcessModel`、`ElementSelection`、`NodeType`、`EdgeType`、`BpmnNode` 等类型。

## v0.3.3 Preview — Embeddable Studio & Renderer Compatibility

### Added

- Group 多选创建/取消、Category Value 标题与标准 BPMN XML 往返。
- Group、Participant 与独立 Lane 八向缩放；挂载 Lane 支持相邻分隔线调整。
- 单流程 Participant / Lane containment、Lane 挂载/重排/拖出、成员归属和容器移动联动。
- 按 Lane 分区的自动布局，以及 `resolveContainment()` / `applyContainmentOperation()` Core API。
- Participant 与独立 Lane 的左侧竖排 / 上方横排标题布局；挂载 Lane 自动继承 Pool。
- `BpmnStudioShell.regions` 与运行时 `getRegions()` / `setRegions()`，隐藏区域不保留布局轨道。
- 默认与自定义 Header 共用的 `StudioShellActions`，并补齐 Controller `validate()` 类型。
- Core `slots.headerStart`、Vue `#header-start` / `#header` 与 React `headerStart` / `header` 原生组合入口。
- Core `slots.headerActions`、Vue `#header-actions` 与 React `headerActions`，用于以宿主“校验 / 保存 / 发布”替换默认 Header 动作组。
- `BpmnStudioShell.validate()` / `subscribeValidation()`、Vue `validation` 与 React `onValidation`；Nova 内部状态先更新，再发送包含来源、有效性和错误/警告数量的只读结果。
- Vue 独立 `BpmnPalettePanel`，与 React Adapter 对齐。
- 可观察且可运行时控制的 Studio Mode Interface：`getMode()`、`getAllowedModes()`、`setMode()`、`setAllowedModes()` 与 `subscribeMode()`，并同步 Vue `v-model:mode` / `mode-change` 和 React `onModeChange`。
- `NodeSubtitleResolver` 与 `refreshPresentation()`，用于无历史地投影 Design/Viewer 标准节点副标题；Canvas、Viewer、Shell、Vue、React 和 SVG Export 使用同一接口。

### Changed

- 泳道标题统一为普通横排文本整体旋转，修复中英文镜像方向。
- 标题栏方向纳入 Pool/Lane containment、缩放、成员安全区和自动布局几何。
- `BpmnNode.containerId` 与 `scopeId` 分离；XML 不写入 Nova 私有 containment 属性。
- 公共包统一提升为 `0.3.3-preview`，Adapter 精确依赖同版本 Studio，并在打包前执行版本一致性与 AI 文档检查。
- DOM 与 SVG Export 的定义态默认副标题收敛到内部 `node-presentation` Module；自定义 Renderer 继续优先，Instance Runtime Presentation 不受影响。
- 默认 Header 移除与底部缩放区重复的“最佳视图”按钮；底部入口和 `fitView()` Interface 保持不变。

### Fixed

- Renderer 按实际节点 Bounds 约束并居中事件圆，兼容导入 BPMN 中常见的 36×36 Start/End/Intermediate Event 及更小 Boundary Event，同时保留原始 BPMN DI 与连线 waypoint。

## v0.3.0 Preview — Properties Panel 2.0

### Added

- 独立 `properties-core / properties-bpmn / properties-flowable / properties-activiti / properties-renderer / properties` 包。
- `PropertiesRegistry.registerProvider(priority, provider)`、`appliesTo`、Group positioning、Entry validation。
- Process / Node / Edge Properties Context 与统一 `context.get/set/extensions/data`。
- 59 个 BPMN Node Type 的组合式右侧属性面板。
- Flowable / Activiti UserTask、ServiceTask、CallActivity、Async/Retry、Execution/Task/Take Listener、Field Injection 属性。
- Gateway outgoing Branch Editor：名称 / Condition / Default Flow 集中编辑。
- 全局 Message / Signal / Error / Escalation Registry。
- Namespace 编辑、Extension Attribute、Raw Extension Element。
- Send/Receive Task Message Ref / Operation Ref / Instantiate。
- 标准 Loop Condition / Test Before / Loop Maximum。
- Sequence Flow / Message Flow / Association 的属性面板与 Documentation。
- `registerDataProvider()` 与默认 identity/forms/processes 数据源接口。
- `registerComponent()` framework-neutral 自定义属性控件。
- React `BpmnPropertiesPanel` / `createReactPropertyComponent()`。
- Vue `BpmnPropertiesPanel` / `createVuePropertyComponent()`。
- Playground 自带企业审批 Provider + 自定义字段示例。
- Properties API 回归测试与更丰富的 Flowable XML 序列化测试。

### Changed

- 删除设计模式中旧的硬编码 `renderInspector()` 属性表单；Playground 完全由 Properties Registry 驱动。
- Designer 新增 `on/off` 事件接口、`updateProcess`、`updateEdges`、`changeElementId`，属性变更进入同一 History。
- Element ID 校验提升为 Process / Node / Edge 全局唯一。
- BPMN Model 默认属性扩展，Flowable / Activiti Import/Export 支持 Listener、Field、Retry、CallActivity Mapping、Global Resource 等更多配置。
- Process 点击空白后显示流程级 Properties，而不是空面板。

### Compatibility boundary

本版本建立的是完整 Properties 扩展架构与高频 Flowable/Activiti 属性覆盖，不等同于 BPMN 2.0 / 两个引擎所有历史版本的 100% 属性矩阵。复杂 Moddle Descriptor、SubProcess containment、完整 IO/Data Association 和真实引擎部署 CI 继续在后续版本推进。

## v0.2.6 Preview — Infinite Canvas

- 逻辑无限坐标、负坐标、无限 Pan。
- Renderer 动态 Scene Bounds，移除固定 World Size。
- BPMN DI 保留负坐标。

## v0.2.5 Preview — Connect Existing UX

- `→` 激活态、四向目标 Port、反方向已有节点连接。

## v0.2.4 Preview — Compact Layout / Stable Routing

- 默认间距收紧、自适应正交路由，修复近距离 U 型异常。

## v0.2.3 Preview — Density / Label Tokens

- 标签固定 padding + max width 自动换行。
- Beautify 紧凑/标准/舒展。
