<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bpmn-nova-logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/bpmn-nova-logo-light.svg">
  <img alt="BPMN Nova" src="assets/bpmn-nova-logo-light.svg" height="44">
</picture>

**English** · [简体中文](README.zh-CN.md)

BPMN 2.0 process design, structured approval-tree (FlowTree), read-only viewing, and approval-trace components for modern web applications. Built with an independent DOM / SVG renderer (zero `bpmn-js` dependency), with Flowable / Activiti XML profiles and Vanilla JavaScript, React 18+, and Vue 3.3+ integrations.

[Website & Docs](https://bpmn-nova.aidevlib.com) · [Getting Started](https://bpmn-nova.aidevlib.com/guide/getting-started) · [BPMN Playground](https://bpmn-nova.aidevlib.com/playground/) · [FlowTree Playground](https://bpmn-nova.aidevlib.com/playground/flow-tree/) · [Changelog](https://bpmn-nova.aidevlib.com/changelog)

![BPMN Nova process designer and properties panel](assets/bpmn-nova-designer.jpg)

- **Design**: palette, canvas, properties panel, built-in Starter task preset, XML import/export (including `pureTopology` export), undo/redo, and automatic layout.
- **Approval Tree (FlowTree)**: DingTalk/Feishu-style structured approval workflow designer (`FlowTreeStudio` / `@aidevlib/bpmn-nova-studio/flow-tree`) that compiles directly to Flowable / Activiti BPMN 2.0 XML.
- **View & Runtime Traces**: read-only BPMN, effective approval paths, mobile timelines, and full BPMN runtime overlays.
- **Embed and extend**: host layouts, business properties, node content, light/dark themes, i18n (`zh-CN` / `en-US`), and pure SVG export.

The current version is **`1.0.2`**. BPMN Nova handles modeling, visualization, and interaction; the host application owns execution, approval submissions, and permissions. See the [project overview](https://bpmn-nova.aidevlib.com/guide/overview) for capabilities and boundaries.

## Installation

Select one public package for your application's framework:

| Framework | Install | README & Guide |
| --- | --- | --- |
| JavaScript / TypeScript | `npm install @aidevlib/bpmn-nova-studio` | [Package](packages/studio/README.md) · [Guide](https://bpmn-nova.aidevlib.com/guide/studio) |
| React 18+ | `npm install @aidevlib/bpmn-nova-react` | [Package](packages/react/README.md) · [Guide](https://bpmn-nova.aidevlib.com/guide/react) |
| Vue 3.3+ | `npm install @aidevlib/bpmn-nova-vue` | [Package](packages/vue/README.md) · [Guide](https://bpmn-nova.aidevlib.com/guide/vue) |

All packages provide ESM and TypeScript declarations. React / Vue automatically depend on the matching Studio version. Import shared types from your chosen framework package without adding internal packages.

Studio also exposes subpaths: `/designer`, `/viewer`, `/runtime`, `/theme`, `/export-svg`, `/flowable`, `/activiti`, `/flow-tree`, and `/styles.css`.

## Minimal usage

For a browser JavaScript integration, provide a container with an explicit height and import the package stylesheet before mounting the component:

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

Call `dispose()` when the page unmounts. React / Vue components manage their own lifecycle; import `@aidevlib/bpmn-nova-react/styles.css` or `@aidevlib/bpmn-nova-vue/styles.css` respectively. In SSR applications, mount visual instances on the client only.

## Documentation & Examples

- [Documentation Home](https://bpmn-nova.aidevlib.com) · [Components](https://bpmn-nova.aidevlib.com/components/) · [Public API](https://bpmn-nova.aidevlib.com/api/)
- [FlowTree Designer](https://bpmn-nova.aidevlib.com/guide/flow-tree) · [Approval Trace Integration](https://bpmn-nova.aidevlib.com/guide/runtime)
- [Customization](https://bpmn-nova.aidevlib.com/customization/) · [Properties Panel Extensions](https://bpmn-nova.aidevlib.com/customization/properties-panel)
- [Live Examples](https://bpmn-nova.aidevlib.com/examples/) · [Repository Examples](examples/) · [Changelog](CHANGELOG.md)
- [AI Integration Guide](https://bpmn-nova.aidevlib.com/guide/ai): interactive prompt builder and copy-ready prompts backed by [`llms.txt`](llms.txt) and [`llms-full.txt`](llms-full.txt)
- [Issues](https://github.com/aidevlib/bpmn-nova/issues)

## Local builds and tests

```bash
npm run build:packages
npm test
npm run i18n:check
```

## License

[Apache-2.0](LICENSE)
