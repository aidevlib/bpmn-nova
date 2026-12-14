# @aidevlib/bpmn-nova-vue

BPMN Nova 的 Vue 3.3+ Adapter，提供 Studio、FlowTree 审批树、Designer、Viewer、审批轨迹、Palette、Properties 和 Expose 实例方法。

> **English summary:** Vue 3.3+ components and exposed instance methods for BPMN Nova process design, FlowTree approval trees, viewing, approval traces, properties, themes, and SVG export.

> 当前版本为 `1.0.2`。Vue 由宿主工程提供，本包不会替应用选择或升级框架版本。

![BPMN Nova Vue 流程工作台](https://raw.githubusercontent.com/aidevlib/bpmn-nova/main/assets/bpmn-nova-designer.jpg)

## 安装

```bash
npm install @aidevlib/bpmn-nova-vue
```

只安装本包；匹配版本的 `@aidevlib/bpmn-nova-studio` 会作为依赖自动解析。公共 TypeScript 类型直接从 `@aidevlib/bpmn-nova-vue` 导入，不需要为类型额外添加 Studio 直依赖。

CSS 必须显式导入 `@aidevlib/bpmn-nova-vue/styles.css`；视觉容器及其父级需要具有可计算高度。

## 最小用法

```vue
<script setup>
import { ref } from 'vue'
import { BpmnStudio } from '@aidevlib/bpmn-nova-vue'
import '@aidevlib/bpmn-nova-vue/styles.css'

const props = defineProps({ initialXml: String })
const studioRef = ref(null)
const studioConfig = { ui: { controlSize: 'medium' } }

function handleChange(model, reason, nextXml) {
  console.log(reason, nextXml)
}
</script>

<template>
  <div style="height: 720px">
    <BpmnStudio
      ref="studioRef"
      :xml="props.initialXml"
      engine="flowable"
      :config="studioConfig"
      mode="design"
      :allowed-modes="['design']"
      theme="auto"
      @change="handleChange"
    />
  </div>
</template>
```

`initialXml` 由宿主提供。组件负责实例生命周期；SSR 应用只在客户端挂载。`xml` / `model` 用于外部替换输入，事件中的 XML 是草稿输出。

## 完整文档与相关链接

- [官网与在线文档（English / 中文）](https://bpmn-nova.aidevlib.com/zh/) · [在线 Playground](https://bpmn-nova.aidevlib.com/playground/?locale=zh-CN)
- [Vue 接入、宿主组合和完整示例](https://bpmn-nova.aidevlib.com/zh/guide/vue)
- [组件参数与事件](https://bpmn-nova.aidevlib.com/zh/components/)、[公开 API](https://bpmn-nova.aidevlib.com/zh/api/)
- [审批轨迹接入](https://bpmn-nova.aidevlib.com/zh/guide/runtime)、[自定义扩展](https://bpmn-nova.aidevlib.com/zh/customization/)
- [更新日志](https://bpmn-nova.aidevlib.com/zh/changelog) · [GitHub 仓库](https://github.com/aidevlib/bpmn-nova) · [Vue 示例](https://github.com/aidevlib/bpmn-nova/tree/main/examples) · [问题反馈](https://github.com/aidevlib/bpmn-nova/issues)

AI 接入从随包或官网的 `llms.txt` 开始；`llms-full.txt` 提供完整离线上下文（组件参数、公开 API、审批轨迹与定制扩展），两份文件都包含在 npm tarball 中。

## License

Apache-2.0. See [LICENSE](LICENSE).
