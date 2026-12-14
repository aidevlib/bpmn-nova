<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bpmn-nova-logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/bpmn-nova-logo-light.svg">
  <img alt="BPMN Nova" src="assets/bpmn-nova-logo-light.svg" height="44">
</picture>

[English](README.md) · **简体中文**

面向现代 Web 应用的 BPMN 2.0 流程设计、审批树（FlowTree）、只读展示与审批轨迹组件库。独立 DOM / SVG 渲染（零 `bpmn-js` 依赖），支持 Flowable / Activiti XML Profile，以及 Vanilla JavaScript、React 18+ 和 Vue 3.3+ 接入。

[官网与文档](https://bpmn-nova.aidevlib.com/zh/) · [快速开始](https://bpmn-nova.aidevlib.com/zh/guide/getting-started) · [BPMN Playground](https://bpmn-nova.aidevlib.com/playground/?locale=zh-CN) · [审批树 Playground](https://bpmn-nova.aidevlib.com/playground/flow-tree/?locale=zh-CN) · [更新日志](https://bpmn-nova.aidevlib.com/zh/changelog)

![BPMN Nova 流程设计器与属性面板](assets/bpmn-nova-designer.jpg)

- **流程设计**：Palette、自由画布、属性面板、内置「发起人 / Starter」节点、XML 导入导出（支持 `pureTopology` 纯净拓扑导出）、Undo / Redo 与自动布局。
- **审批树设计（FlowTree）**：钉钉 / 飞书风结构化审批流组件（`FlowTreeStudio` / `@aidevlib/bpmn-nova-studio/flow-tree`），支持可视化条件规则与字段权限矩阵并直接编译为 Flowable / Activiti BPMN 2.0 XML。
- **流程展示与审批轨迹**：只读 BPMN、实际审批路径、移动时间线和完整 BPMN 运行态叠加。
- **嵌入与扩展**：宿主布局、业务属性、节点内容、明暗主题、多语言（`zh-CN` / `en-US`）及纯 SVG 导出。

当前版本为 **`1.0.2`**。组件负责建模、展示和交互；流程执行、审批提交及权限由宿主业务系统负责。完整能力与边界见[项目介绍](https://bpmn-nova.aidevlib.com/zh/guide/overview)。

## 安装

按宿主技术栈只选择一个公开包：

| 技术栈 | 安装命令 | 包说明与接入指南 |
| --- | --- | --- |
| JavaScript / TypeScript | `npm install @aidevlib/bpmn-nova-studio` | [包说明](packages/studio/README.md) · [官网指南](https://bpmn-nova.aidevlib.com/zh/guide/studio) |
| React 18+ | `npm install @aidevlib/bpmn-nova-react` | [包说明](packages/react/README.md) · [官网指南](https://bpmn-nova.aidevlib.com/zh/guide/react) |
| Vue 3.3+ | `npm install @aidevlib/bpmn-nova-vue` | [包说明](packages/vue/README.md) · [官网指南](https://bpmn-nova.aidevlib.com/zh/guide/vue) |

所有包提供 ESM 与 TypeScript 声明。React / Vue 会自动依赖匹配版本的 Studio；公共类型也从所选框架包导入，无需额外安装内部包。

Studio 还提供以下子路径：`/designer`、`/viewer`、`/runtime`、`/theme`、`/export-svg`、`/flowable`、`/activiti`、`/flow-tree` 与 `/styles.css`。

## 最小用法

下面是浏览器端 JavaScript 示例。先提供具有明确高度的容器，再挂载组件；CSS 必须由宿主显式导入。

```html
<div id="studio" style="height: 720px"></div>
```

```js
import {
  createEmptyProcess,
  createStudioController,
  createStudioShell,
} from '@aidevlib/bpmn-nova-studio'
import '@aidevlib/bpmn-nova-studio/styles.css'

const studio = createStudioController({
  model: createEmptyProcess('flowable'),
})
const shell = createStudioShell({
  container: document.querySelector('#studio'),
  studio,
  mode: 'design',
  allowedModes: ['design'],
  theme: 'auto',
})

function dispose() {
  shell.destroy()
  studio.destroy()
}
```

在页面卸载时调用 `dispose()`。React / Vue 使用对应框架组件管理生命周期，并分别导入 `@aidevlib/bpmn-nova-react/styles.css` 或 `@aidevlib/bpmn-nova-vue/styles.css`。SSR 应用只在客户端挂载视觉实例。

## 文档与示例

- [官网文档首页](https://bpmn-nova.aidevlib.com/zh/) · [组件参数与事件](https://bpmn-nova.aidevlib.com/zh/components/) · [公开 API](https://bpmn-nova.aidevlib.com/zh/api/)
- [审批树设计器](https://bpmn-nova.aidevlib.com/zh/guide/flow-tree) · [审批轨迹接入](https://bpmn-nova.aidevlib.com/zh/guide/runtime)
- [定制指南](https://bpmn-nova.aidevlib.com/zh/customization/) · [属性面板扩展](https://bpmn-nova.aidevlib.com/zh/customization/properties-panel)
- [在线示例说明](https://bpmn-nova.aidevlib.com/zh/examples/) · [仓库示例代码](examples/) · [更新日志](CHANGELOG.md)
- [AI 辅助集成](https://bpmn-nova.aidevlib.com/zh/guide/ai)：交互式提示词生成器与场景化提示词模板，配合 [`llms.txt`](llms.txt) / [`llms-full.txt`](llms-full.txt) 驱动 AI 完成接入
- [Issues 问题反馈](https://github.com/aidevlib/bpmn-nova/issues)

## 本地构建与测试

```bash
npm run build:packages
npm test
npm run i18n:check
```

## License

[Apache-2.0](LICENSE)
