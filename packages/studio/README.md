# @aidevlib/bpmn-nova-studio

BPMN Nova 的 Vanilla JavaScript / TypeScript 完整入口，提供流程设计、审批树（FlowTree）、只读展示、审批轨迹、主题、属性面板和纯 SVG 导出。

> **English summary:** The complete framework-neutral BPMN Nova package for process design, FlowTree approval trees, viewing, approval traces, themes, properties, and pure SVG export.

> 当前版本为 `1.0.2`。在生产接入前请验证目标 BPMN XML 与引擎扩展。

![BPMN Nova 流程设计器](https://raw.githubusercontent.com/aidevlib/bpmn-nova/main/assets/bpmn-nova-designer.jpg)

## 安装

```bash
npm install @aidevlib/bpmn-nova-studio
```

Vanilla JavaScript / TypeScript 项目选择本包；React 18+ 和 Vue 3.3+ 项目分别选择 `@aidevlib/bpmn-nova-react` 或 `@aidevlib/bpmn-nova-vue`。

CSS 必须显式导入 `@aidevlib/bpmn-nova-studio/styles.css`；视觉容器及其父级需要具有可计算高度。

受支持子路径：`/designer`、`/viewer`、`/runtime`、`/theme`、`/export-svg`、`/flowable`、`/activiti`、`/flow-tree` 与 `/styles.css`。

## 最小用法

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

在页面卸载时调用 `dispose()`；SSR 应用只在客户端创建视觉实例。

## 完整文档与相关链接

- [官网与在线文档（English / 中文）](https://bpmn-nova.aidevlib.com/zh/) · [在线 Playground](https://bpmn-nova.aidevlib.com/playground/?locale=zh-CN)
- [Studio 接入、宿主组合和完整示例](https://bpmn-nova.aidevlib.com/zh/guide/studio)
- [组件参数与事件](https://bpmn-nova.aidevlib.com/zh/components/)、[公开 API](https://bpmn-nova.aidevlib.com/zh/api/)
- [审批轨迹接入](https://bpmn-nova.aidevlib.com/zh/guide/runtime)、[自定义扩展](https://bpmn-nova.aidevlib.com/zh/customization/)
- [更新日志](https://bpmn-nova.aidevlib.com/zh/changelog) · [GitHub 仓库](https://github.com/aidevlib/bpmn-nova) · [使用示例](https://github.com/aidevlib/bpmn-nova/tree/main/examples) · [问题反馈](https://github.com/aidevlib/bpmn-nova/issues)

AI 接入从随包或官网的 `llms.txt` 开始；`llms-full.txt` 提供完整离线上下文（组件参数、公开 API、审批轨迹与定制扩展），两份文件都包含在 npm tarball 中。

## License

Apache-2.0. See [LICENSE](LICENSE).
