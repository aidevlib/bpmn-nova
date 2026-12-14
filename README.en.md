# BPMN Nova

[简体中文（默认）](README.md) · **English**

BPMN 2.0 process design, structured approval-tree (FlowTree), read-only viewing, and approval-trace components for modern web applications. Built with an independent DOM / SVG renderer (zero `bpmn-js` dependency), with Flowable / Activiti XML profiles and Vanilla JavaScript, React 18+, and Vue 3.3+ integrations.

[Examples](examples/) · [Changelog](CHANGELOG.md) · [AI guide (`llms.txt`)](llms.txt) · [Issues](https://github.com/aidevlib/bpmn-nova/issues)

![BPMN Nova process designer and properties panel](assets/bpmn-nova-designer.jpg)

- **Design**: palette, canvas, properties panel, built-in Starter task preset, XML import/export (including `pureTopology` export), undo/redo, and automatic layout.
- **Approval Tree (FlowTree)**: DingTalk/Feishu-style structured approval workflow designer (`FlowTreeStudio` / `@aidevlib/bpmn-nova-studio/flow-tree`) that compiles directly to Flowable / Activiti BPMN 2.0 XML.
- **View & Runtime Traces**: read-only BPMN, effective approval paths, mobile timelines, and full BPMN runtime overlays.
- **Embed and extend**: host layouts, business properties, node content, light/dark themes, i18n (`zh-CN` / `en-US`), and pure SVG export.

The current version is **`0.1.0`**. BPMN Nova handles modeling, visualization, and interaction; the host application owns execution, approval submissions, and permissions.

## Installation

Select one public package for your application's framework:

| Framework | Install | Package README |
| --- | --- | --- |
| JavaScript / TypeScript | `npm install @aidevlib/bpmn-nova-studio` | [Studio](packages/studio/README.md) |
| React 18+ | `npm install @aidevlib/bpmn-nova-react` | [React](packages/react/README.md) |
| Vue 3.3+ | `npm install @aidevlib/bpmn-nova-vue` | [Vue](packages/vue/README.md) |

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

## Examples & AI Context

- [React / Vue / Custom Properties Examples](examples/)
- [Changelog](CHANGELOG.md)
- AI integration: start with [`llms.txt`](llms.txt) (also included inside each npm tarball), then read [`llms-full.txt`](llms-full.txt) for complete API and customization context

## Local builds and tests

```bash
npm run build:packages
npm test
npm run i18n:check
```

## License

[Apache-2.0](LICENSE)
