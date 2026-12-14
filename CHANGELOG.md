# Changelog

## v1.0.2 — Starter vs. User Task Node-Type Selector, Flush-Left Accent Strip & Starter Usage Docs

Release Date: 2026-12-14

1. Distinguished `Starter` from `User Task` in the built-in properties panel: the **Node Type** dropdown now displays `Starter` separately ahead of `User Task` and supports switching between `Starter` and `User Task` (enforcing `config.modeling.starterTask.max` and clearing `nova:nodeKind="starter"` on conversion back to a standard `userTask` in both `BpmnStudioController` and standalone `BpmnDesigner`), while the readonly `BPMN Type` field continues to report standard `bpmn:UserTask`.
2. Restored the flush-left, right-rounded node accent strip (`left: -1px; border-radius: 0 5px 5px 0`) across both canvas rendering and pure SVG export while preserving all current semantic node-type color tokens (`--nova-tone-starter-task-strong`, `--nova-tone-user-task-strong`, etc.).
3. Added dedicated bilingual usage documentation for **Starter Node vs. User Task** in Getting Started, Studio Guide, and API Reference (covering `<bpmn:userTask>` compliance, `createApprovalStarterProcess()`, `paletteMode: 'bundled'`, and `{ pureTopology: true }` XML export); all three public packages are aligned on `1.0.2` (default `latest` dist-tag).

Compatibility: Fully backward-compatible with `1.0.1`; upgrading requires no changes to existing host integrations or BPMN XML.

## v1.0.1 — Mobile Timeline Headerless Spacing, `timeline.padding` Presets & Full English Website Support

Release Date: 2026-12-14

1. Optimized mobile timeline container spacing and headerless embedding: when both `timeline.title` and `timeline.description` are `null`, `<header class="mb-runtime-timeline-header">` and its bottom divider are omitted, `.mb-runtime-timeline` automatically switches to `.is-headerless` (`.has-header` when present), top list gap collapses cleanly, and empty-state padding shrinks to prevent excessive blank bands inside host tabs, drawers, and cards—while preserving vertical rail connector geometry.
2. Added `timeline.padding` (`'default' | 'compact' | 'none' | number | string`, or context callback) to `ViewerTimelineOptions` and `RuntimeTimelineRenderer` contexts (along with the new `ViewerTimelinePadding` TypeScript export), plus public CSS custom properties `--nova-timeline-padding`, `--nova-timeline-padding-top`, `--nova-timeline-padding-x`, `--nova-timeline-padding-bottom`, and `--nova-timeline-list-gap-top` so host layouts can customize spacing without `:deep()` overrides.
3. Added full English documentation and website i18n with English as the default root path (`/`) and Simplified Chinese under `/zh/`, bilingual interactive homepage/example demos, bilingual AI prompt builder, English `llms-full.txt` context, and `?locale=en-US` / `?locale=zh-CN` URL query support across both Playgrounds. All three public packages are aligned at `1.0.1` (default `latest` dist-tag).

Compatibility: Fully backward-compatible with `1.0.0`; upgrading requires no changes to existing component calls or BPMN XML.

## v1.0.0 — General Availability: New Brand Logo, Aligned Website Domain, and Polished Documentation

Release Date: 2026-12-14

1. All three public packages—`@aidevlib/bpmn-nova-studio`, `@aidevlib/bpmn-nova-react`, and `@aidevlib/bpmn-nova-vue`—are promoted to general availability `1.0.0` (default `latest` dist-tag). The React and Vue adapters pin an exact dependency on `@aidevlib/bpmn-nova-studio@1.0.0`, with updated `repository` and `bugs` metadata (`https://github.com/aidevlib/bpmn-nova`) and `homepage` (`https://bpmn-nova.aidevlib.com`).
2. Rolled out the new BPMN Nova visual identity: the default Studio header brand icon is now a pure inline vector SVG (adapting automatically to light/dark themes with zero external dependencies and no multi-instance ID collisions); the website navbar, browser favicon (including the BPMN and FlowTree playground pages), and GitHub `README.md` / `README.zh-CN.md` use a unified soft blue-violet stepped palette across light and dark modes.
3. Standardized public documentation and AI context: removed obsolete `0.3.x-preview`, `0.4.x`, and `0.5.0` version gates and legacy compatibility fallbacks, clarifying across the website and bundled `llms.txt` / `llms-full.txt` that all capabilities ship out of the box in `1.0.0`.

Compatibility: Fully backward-compatible with `0.1.0`; upgrading requires no changes to host application code or BPMN XML.

## v0.1.0 — First Release Under @aidevlib Organization, Built-In Starter Node & Pure Topology Export

Release Date: 2026-12-14

1. Migrated to the `@aidevlib` npm organization and released `0.1.0` across all packages (default `latest` dist-tag): public packages are now `@aidevlib/bpmn-nova-studio`, `@aidevlib/bpmn-nova-react`, and `@aidevlib/bpmn-nova-vue` (with the React and Vue adapters pinned to `@aidevlib/bpmn-nova-studio@0.1.0`). Updated all public documentation, examples, and bundled AI context (`llms.txt` / `llms-full.txt`), and added the complete Apache-2.0 `LICENSE` text to the repository root and all three public packages.
2. Built-in default Starter node semantics and visuals for the standard BPMN designer: added `STARTER_TASK_PRESET`, `createStarterTaskPreset()`, `isStarterTask()`, `findStarterTask()`, `findStarterTasks()`, and `isStarterDirectlyAfterStart()`, built on standard `userTask` with `nova:nodeKind="starter"` and `detectFromTopology` enabled by default for existing plain BPMN XML compatibility; added `node.starterTask` / `node.starterStartBundle` icons, light/dark `--nova-tone-starter-task-*` tokens, `data-node-role="starter"` / `.mb-node-role-starter` visual role styling, and default subtitle `Initiator` (localized per locale), consistently preserved in SVG export.
3. Palette, controller limits, starter bundle template, and validation enhancements: added `config.modeling.starterTask` (supporting `enabled`, `max`, `detectFromTopology`, and `paletteMode: 'separate' | 'bundled'`), enforcing starter enablement and max count across the palette, quick-add, edge insertion, copy/paste, and XML import. With `paletteMode: 'bundled'`, the root process "Common" palette group lets users drag out a paired `Start → Starter` bundle (supporting single-step undo and falling back to a standalone `startEvent` inside subprocesses); added `createApprovalStarterProcess()`, `STARTER_START_TEMPLATE_ID`, `createStarterStartTemplate()`, and `createDefaultTemplateRegistry()`. Built-in validation automatically skips missing-assignee warnings on Starter nodes and warns when a Starter node is not directly connected after a start event.
4. Enhanced standard BPMN XML export and `pureTopology` passthrough: `BpmnStudioController`, `shell.actions`, `BpmnDesigner`, and React/Vue adapter `exportXml(engine?, options?)` all support `{ pureTopology: true }` to strip `nova:*` attributes, vendor namespaces, and `extensionElements` (including `association` and `messageFlow`), producing clean BPMN 2.0 XML. Standard export automatically adds `xmlns:nova="urn:bpmn-nova:approval"` when `nova:*` attributes are present. Added documentation for `BpmnStudio` one-click layout (`actions.beautify()`, `rerouteEdges()`, and `LayoutOptions`).

Compatibility & Migration: Migrating from legacy `@bpmn-nova/{studio,react,vue}` to `@aidevlib/bpmn-nova-{studio,react,vue}` only requires updating package names and import paths (including stylesheet imports); component APIs, events, and BPMN XML remain compatible. `starterTask` defaults `paletteMode` to `'separate'` and `detectFromTopology` to `true`; if your host does not want topology-based starter detection for plain BPMN `startEvent → userTask` diagrams without `nova:nodeKind`, explicitly set `config.modeling.starterTask = { detectFromTopology: false }`.

## v0.4.1 — Structured Approval Tree Designer (FlowTree)

Release Date: 2026-12-05

1. Added a standalone DingTalk/Lark-style structured approval tree designer: exports `FlowTreeStudio`, `FlowTreeCanvas`, `FlowTreePropertiesPanel`, and `useFlowTree` / `createFlowTreeController` via `@bpmn-nova/studio/flow-tree` and the root entries of `@bpmn-nova/react` and `@bpmn-nova/vue`. Supports all 11 business node types (Starter, Approver, CC, Handler, Condition Branch, Parallel Branch, Inclusive Branch, Delay Wait, Trigger, External/Embedded Subprocess, and End) plus custom host node registration, featuring colored card headers, rounded branch connectors, collapsible branches, edge priority swapping, drag-and-drop reordering, node duplication, automatic unwrapping, and undo/redo.
2. Built-in Flowable / Activiti BPMN 2.0 compiler and two-tier decompiler (`compileFlowTreeToBpmn`, `exportFlowTreeBpmnXml`, `decompileBpmnToFlowTree`): compiles approval trees directly into executable BPMN 2.0 XML with auto-calculated DI layout and `xmlns:nova="urn:bpmn-nova:approval"` extensions (defaulting to a "Start Event + Starter Task" pattern supporting return-and-resubmit, covering sequential/parallel/percentage multi-instance approvals, CC `ServiceTask`, condition priorities and default flows, ISO-8601 timers, Webhook/Delegate triggers, and external/embedded subprocesses), and supports lossless L1 restoration as well as L2 structured graph decompilation.
3. Built-in approval business properties panel and extension hooks: includes 9 assignee selection modes with async `dataProviders`, empty-approver/same-as-starter/auto-dedup/timeout/action permission settings, a visual multi-group `AND/OR` condition builder (with live JUEL preview and advanced expression mode), a form field permissions matrix (with column-level batch assignment and custom fields), and embedded subprocess step editing; supports `nodePanels`, `nodeCardRenderer`, `nodeSummaryResolver`, and native React/Vue `header` / `right` slots.
4. Supports three runtime modes—Design, Preview (Approval Tree / BPMN Diagram), and Approval Runtime (Approval Tree + node detail popover / BPMN Diagram / Vertical Timeline)—with live validation navigation, a BPMN XML preview modal, pure vector SVG export preview (light / dark / transparent backgrounds), `zh-CN` / `en-US` bilingual sync, and `prefers-reduced-motion` support; `BpmnViewer` runtime projection preserves `nova:nodeKind="cc"` CC nodes.
5. Public packages unified on stable release `0.4.1` (default `latest` dist-tag), with React/Vue adapters pinning `@bpmn-nova/studio@0.4.1`.

Compatibility: FlowTree is shipped as a standalone component and subpath without changing the default APIs, styles, or behavior of the free-form canvas components `BpmnStudio`, `BpmnDesigner`, `BpmnViewer`, and `PropertiesPanel`; upgrading from `0.4.0` requires no migration.

## v0.4.0 — I18n, Runtime Time Formatting & Timeline Overlay Fix

Release Date: 2026-12-04

1. Built-in zero-dependency internationalization (i18n): ships complete `zh-CN` and `en-US` dictionaries, supports passing `locale` / `messages` at initialization to override any key, and supports switching languages in place at runtime via `setLocale(locale?, messages?)` or reactive React/Vue props without recreating the controller or canvas—preserving the undo stack, selection, viewport, subprocess scope, and existing node labels. Studio, React, and Vue root entries re-export `zhCN`, `enUS`, `createI18n`, `resolveI18n`, `DEFAULT_LOCALE`, and related TypeScript types.
2. Added runtime timestamp formatting options: customize timestamps uniformly across node details (`details`), rejection/return records (`transition`), mobile timeline (`timeline`), and SVG export (`svg`) via the `formatRuntimeTime` callback or `Intl.DateTimeFormat`-based `runtimeTimeFormat` (`timeZone`, `locale`, `dateStyle`, `timeStyle`, `hour12`), without affecting chronological sorting, visit grouping, or invalidation inference. `BpmnViewer.refreshPresentation()` in `instance` mode also refreshes in place with the latest formatting config while preserving viewport, scroll position, and open details.
3. Fixed mobile timeline (`compact`) overlay offset after scrolling: made the outer `.mb-runtime-timeline-host` an `overflow: hidden` viewport anchor container, introduced an inner `.mb-runtime-timeline-scroll` container for vertical scrolling and scroll position preservation, and clamped `popover` detail overlays within the vertical viewport bounds so bottom detail drawers, image lightbox previews, and SVG export previews stay aligned after scrolling down.
4. Public packages promoted to stable release `0.4.0` (default `latest` dist-tag), with adapters pinning the matching `@bpmn-nova/studio` version.

Compatibility: Default locale remains `zh-CN`; when `locale`, `messages`, `formatRuntimeTime`, and `runtimeTimeFormat` are omitted, default copy and runtime timestamp formatting match `0.3.9-preview`. Installation commands no longer require `@preview`.

## v0.3.9 Preview — Canvas Head & Header Fit

Release Date: 2026-11-15

1. Added `config.ui.canvasHead`: `editingMode: false` hides the "Editing mode" badge in the top-left of the canvas, and `scopePath: 'nested'` shows the scope breadcrumb only inside nested scopes such as subprocesses; when nothing is visible, the floating head leaves no blank space or hit area. `setConfig()` applies updates immediately, and invalid values throw `TypeError`. `StudioCanvasHeadConfig` is exported from Studio, React, and Vue root type entry points.
2. When `allowedModes` contains only a single mode, the default Header no longer renders a non-interactive mode switcher; adding or removing modes via `setAllowedModes()` at runtime toggles its visibility dynamically.
3. Fixed an issue where container widths of 1120px or narrower caused the Header to wrap onto two lines and obscured undo, beautify, and `headerActions` buttons; the instance-mode approval runtime view toggle remains centered.
4. Public packages updated to `0.3.9-preview`, with adapters pinning the matching Studio version.

Compatibility: Omitting `canvasHead` preserves the `0.3.8-preview` floating head behavior. Hiding the mode switcher when only one mode is allowed is a default behavior change; hosts that want the switcher visible must allow at least two modes.

## v0.3.8 Preview — Node Limits, Element Reveal & Import Errors

Release Date: 2026-11-14

1. Added `config.modeling.nodeLimits` to enforce per-type node count limits (for example, allowing at most one start event). Counts are evaluated across the entire model including all subprocess scopes and, like `allowedNodeTypes`, apply at controller creation time.
2. Added `canAddNode()`, `canChangeNodeType()`, and `nodeLimitReason()` to the controller; node creation, template creation, quick-add, node type conversion, and XML import all share the same limit checks. Failures follow each path's existing convention: `createNode()`, `createTemplate()`, and import throw, `quickAdd()` returns `null`, and `changeNodeType()` returns `false`, without committing or recording undo history.
3. Synchronized UI enforcement: palette items (including host-registered custom items) are disabled, non-draggable, and display the reason when limits are reached, recovering automatically as the model changes; the quick-add menu and the properties panel "Node Type" dropdown filter out limit-exceeded types; dropping nodes or **templates** containing limit-exceeded types silently returns `null` instead of throwing into browser event handlers.
4. Added `revealElement(id, options?)` and `setViewportState()` to `BpmnCanvas`. Works on both nodes and edges (including auto-routed edges); `zoom` supports preserving current zoom, fitting with `fitSelection()`, or zooming to a target scale. If the element is inside a subprocess, the scope switches before revealing; nonexistent IDs return `false` without changing the viewport or selection. Also exposed on React Ref and Vue Expose.
5. React and Vue root type entries now re-export all public types used in their signatures so hosts under strict pnpm isolation can `import type` without a direct dependency on `@bpmn-nova/studio`.
6. Added `onImportError` (React) and `import-error` (Vue): when `xml` parsing fails or is rejected by `allowedNodeTypes` / `edgeTypes` / `nodeLimits`, initial failures mount an empty process and update failures retain the current model instead of unmounting the component; when no callback is provided, the error is logged once via `console.error`.
7. Callbacks on `BpmnStudio`, `BpmnDesigner`, `BpmnViewer`, and `useBpmnStudio` now emit immutable snapshots: arguments to `onChange` / `change`, `onSelectionChange` / `selection-change`, and `onScopeChange` / `scope-change` are pre-cloned copies so hosts can store them directly in framework state and trigger re-renders reliably.
8. Public packages updated to `0.3.8-preview`, with adapters pinning the matching Studio version.

Compatibility: Without `nodeLimits`, behavior matches `0.3.7-preview`. `revealElement()` does not alter `getSelectionBounds()` / `fitSelection()` semantics, selection toolbar positioning, or context menu placement. Emitting snapshots instead of internal references is a bug fix: code that relied on mutating callback arguments to affect the canvas will no longer work, and implementations relying on reference equality should read the new snapshot. `error.message` remains developer-oriented and appends the browser XML parser message on parse errors; hosts decide what message to display to end users.

## v0.3.7 Preview — Compact Timeline Avatars

Release Date: 2026-09-08

1. Human task cards in the Compact mobile timeline now display the assignee avatar to the left of the title—rendering `participant.avatarUrl` when present, or the initial letter of the name otherwise, matching default node details.
2. Multi-instance approval stacks up to two avatars and indicates remaining participants with `+N`; predicted nodes, automated tasks, and rejection/return bars do not render avatars.
3. Mobile timeline SVG export and confirmation preview share the same assignee avatar rendering: images are embedded as Data URLs, falling back to name initials on load failure or when absent.
4. Public packages updated to `0.3.7-preview`, with adapters pinning the matching Studio version.

Compatibility: Adds no new runtime fields or resolvers; legacy snapshots specifying only an `assignee` name still render initials. Diagram nodes and action rows are unchanged in this release.

## v0.3.6 Preview — Runtime Semantics & Viewport Preservation

Release Date: 2026-09-07

1. Updating `runtime` on an existing instance now preserves canvas zoom, pan, and still-valid selection; Compact Timeline preserves scroll position. Hidden or zero-sized containers no longer compute fit bounds from an empty rect.
2. `setRegions()` only updates region layout and no longer triggers automatic fit; explicit `fitView()` and footer fit actions remain unchanged.
3. Shared runtime contracts clearly separate Element, Work Item, and Visit IDs, add `invalidatedElementIds`, and provide `inspectRuntime()` for diagnostics.
4. Separated timestamp comparison from display formatting: `parseRuntimeInstant()` and `formatRuntimeInstant()` are shared across details, Timeline, and SVG export without fabricating milliseconds or treating array indices as timestamps.
5. Aggregated rework, parallel/any-of multi-instance approvals, and concurrent executions by active Visit; current summaries use `latestAction`, while historical non-empty comments stay in `latestNonEmptyComment`.
6. Vue and React root entries export the runtime helpers and types above; both `activityState()` declarations and implementations return visit state objects.
7. Public packages updated to `0.3.6-preview`, with adapters pinning the matching Studio version.

Compatibility: Legacy `invalidatedActivityIds` continues to represent BPMN element IDs; timezone-naive timestamps remain parseable with ambiguity diagnostics; presentation calculations never mutate Model, XML, History, or raw Runtime records.

## v0.3.5 Preview — Sidebar Composition, Geometry Compatibility & Runtime Integration

### Added

- Native Vue `#right` slot and React `right` render prop reusing Core `slots.right` to replace right-sidebar content inside the host application tree; Header and Right contexts share reactive `panelSelection`, and Core provides `getPanelSelection()` / `subscribePanelSelection()`.
- Independent collapsible state for `config.ui.leftPanel` and `config.ui.rightPanel`, with default Flex layout and full Scroll layout options on the right; Shell and framework Handle/Expose provide collapse getters, setters, and subscriptions, while Vue `sidebar-change` / React `onSidebarChange` emit read-only events.
- Persistent collapse buttons centered on the left and right splitter dividers with 200ms reversible transitions, `prefers-reduced-motion` support, and keyboard semantics; wide and narrow viewports remember collapse state independently, collapsing on first load in narrow containers and resizing the canvas rather than overlaying as a drawer.
- Dedicated Approval Runtime integration guide covering XML-to-Snapshot matching, Flowable/Activiti field mappings and version boundaries, pure host transformers, single-approver/waiting/parallel/any-of/rejection-reentry scenarios, Vue/React/Core refresh and interaction, resource resolvers, and verification troubleshooting.
- Vue and React root type entries explicitly re-export 14 runtime data, click event, and resource resolver types; older releases can infer types from props without a direct Studio dependency.
- Integrated the runtime guide into AI documentation generation so `llms-full.txt` at the repo root and inside all three public packages provides complete offline context.

### Changed

- Studio Instance mode hides the right sidebar by default; set `regions.right: 'default'` to show it, or `'hidden'` to remove both the region and collapse button. Config preserves unconfigured intent, and slots never override `'hidden'`.
- In default Flex layout on the right sidebar, the built-in header stays pinned while content scrolls; custom form state and scroll positions survive collapsing and hiding without recreating the Canvas or triggering automatic fit.
- Documentation expanded with content replacement, hidden vs. collapsed semantics, Flex vs. Scroll layout, framework examples, events, and reactive selection; the Playground adds no extra demo controls.
- Root and Studio/React/Vue package versions unified to `0.3.5-preview` with exact `@bpmn-nova/studio` pinning; see the release docs for unified versioning and full-suite publishing rules.

### Fixed

- Internal shapes for all five gateway types, data objects, and data stores now scale proportionally and center cleanly within actual container bounds, fixing overflow, label overlap, and edge misalignment on small BPMN DI bounds while preserving default sizing and event fixes.
- DOM and pure SVG share `node-geometry` for scaling, rounded outlines, icon bounds, label placement, and display endpoint intersection so visible edges match hit areas and edge-snapped arrows no longer pierce shapes (including runtime paths).
- Custom SVG renderers run before display path preparation and are invoked once per node; successful custom rendering skips standard geometry and endpoint adjustment while preserving existing fallback behavior.

### Compatibility

- Legacy top-level options keep explicit precedence. Custom full layouts and standalone Designer/Viewer components do not adopt default sidebar features; host persistence responsibilities remain unchanged.
- Geometry fixes do not alter model IDs, DI bounds, raw waypoints, XML rounding/serialization, History, or Runtime facts, and introduce no new size APIs or options. Non-intersecting, degenerate paths and invalid dimensions fall back conservatively.
- The runtime integration guide and type facade do not change runtime algorithms or add engine connectors/backend APIs; engine mapping examples do not imply live engine integration testing.

## v0.3.4 Preview — Adapter Facade & Host UI Configuration

### Added

- `BpmnStudioConfig` consolidates modeling constraints, Shell UI, Viewer presentation, and SVG export defaults under `config.modeling`, `config.ui`, `config.viewer`, and `config.export`.
- `config.ui.controlSize` supports `small`, `medium`, `large`, and custom `24px–48px` pixel heights; Core, Vue, and React Header contexts expose read-only `ui` along with CSS variables inheritable by host controls.
- `BpmnStudioShell.getConfig()` / `setConfig()` and matching Vue/React Handle methods update UI, Viewer, and Export configuration without recreating the Canvas.

### Changed

- Legacy top-level modeling, region, sidebar width, Viewer, and SVG Export options remain supported and marked deprecated; when both old and new options are passed, explicit legacy top-level values take precedence.
- Header control sizing is now config-driven; the default `medium` preserves the existing 32px controls and 58px Header, leaving the bottom zoom bar, floating canvas tools, Palette, and Properties unaffected.

### Fixed

- React and Vue public type entries explicitly re-export common Core model, selection, element, and layout types so hosts installing only their chosen adapter can import `ProcessModel`, `ElementSelection`, `NodeType`, `EdgeType`, `BpmnNode`, and related types directly.

## v0.3.3 Preview — Embeddable Studio & Renderer Compatibility

### Added

- Multi-select Group creation/ungrouping, Category Value titles, and standard BPMN XML round-tripping.
- 8-handle resizing for Group, Participant, and standalone Lane elements; attached Lanes support divider drag resizing.
- Single-process Participant / Lane containment, Lane attach/reorder/detach, membership tracking, and container move sync.
- Lane-partitioned auto-layout and `resolveContainment()` / `applyContainmentOperation()` Core APIs.
- Left-vertical and top-horizontal header layouts for Participants and standalone Lanes, with attached Lanes inheriting Pool orientation automatically.
- `BpmnStudioShell.regions` and runtime `getRegions()` / `setRegions()`, omitting layout grid tracks for hidden regions.
- Shared `StudioShellActions` across default and custom Headers, plus complete Controller `validate()` typing.
- Native composition entry points: Core `slots.headerStart`, Vue `#header-start` / `#header`, and React `headerStart` / `header`.
- Core `slots.headerActions`, Vue `#header-actions`, and React `headerActions` to replace default Header actions with host Validate / Save / Publish controls.
- `BpmnStudioShell.validate()` / `subscribeValidation()`, Vue `validation`, and React `onValidation`; Nova updates internal state first and then emits a read-only result containing source, validity, and error/warning counts.
- Standalone Vue `BpmnPalettePanel`, reaching parity with the React adapter.
- Observable, runtime-controllable Studio Mode interface: `getMode()`, `getAllowedModes()`, `setMode()`, `setAllowedModes()`, and `subscribeMode()`, synced with Vue `v-model:mode` / `mode-change` and React `onModeChange`.
- `NodeSubtitleResolver` and `refreshPresentation()` to project standard Design/Viewer node subtitles without runtime history; shared across Canvas, Viewer, Shell, Vue, React, and SVG Export.

### Changed

- Unified swimlane titles using rotated horizontal text, fixing mirrored orientation for Chinese and English labels.
- Header orientation factored into Pool/Lane containment, resizing, member safe zones, and auto-layout geometry.
- Separated `BpmnNode.containerId` from `scopeId`; XML serialization writes no proprietary Nova containment attributes.
- Unified public packages on `0.3.3-preview` with exact `@bpmn-nova/studio` dependency pinning and prepack version-consistency and AI-docs checks.
- Consolidated default definition-time subtitles in DOM and SVG Export into the internal `node-presentation` module; custom renderers retain priority and Instance Runtime Presentation is unaffected.
- Removed the duplicate "Fit View" button from the default Header; the bottom zoom control and `fitView()` API remain unchanged.

### Fixed

- Constrained and centered event circles inside actual node bounds in the renderer, improving compatibility with imported BPMN 36×36 Start/End/Intermediate Events and smaller Boundary Events while preserving original BPMN DI and edge waypoints.

## v0.3.0 Preview — Properties Panel 2.0

### Added

- Modular `properties-core / properties-bpmn / properties-flowable / properties-activiti / properties-renderer / properties` packages.
- `PropertiesRegistry.registerProvider(priority, provider)`, `appliesTo`, group positioning, and entry validation.
- Process / Node / Edge Properties Context with unified `context.get/set/extensions/data`.
- Composable right-side properties panel covering all 59 BPMN node types.
- Flowable / Activiti UserTask, ServiceTask, CallActivity, Async/Retry, Execution/Task/Take Listener, and Field Injection properties.
- Gateway outgoing Branch Editor for centralized editing of names, conditions, and default flows.
- Global Message / Signal / Error / Escalation Registry.
- Namespace editor, Extension Attributes, and Raw Extension Elements.
- Send/Receive Task Message Ref / Operation Ref / Instantiate.
- Standard Loop Condition / Test Before / Loop Maximum.
- Properties panel and Documentation editing for Sequence Flow / Message Flow / Association.
- `registerDataProvider()` with default identity/forms/processes data provider interfaces.
- `registerComponent()` for framework-neutral custom property controls.
- React `BpmnPropertiesPanel` / `createReactPropertyComponent()`.
- Vue `BpmnPropertiesPanel` / `createVuePropertyComponent()`.
- Playground enterprise approval provider and custom field examples.
- Properties API regression tests and expanded Flowable XML serialization tests.

### Changed

- Removed the legacy hardcoded `renderInspector()` form in design mode; the Playground is now driven entirely by the Properties Registry.
- Added `on/off` events, `updateProcess`, `updateEdges`, and `changeElementId` to Designer so property edits share the unified undo History.
- Upgraded Element ID validation to enforce global uniqueness across Process, Node, and Edge elements.
- Expanded BPMN Model default properties and Flowable / Activiti import/export support for listeners, fields, retries, CallActivity mappings, and global resources.
- Clicking blank canvas space displays Process-level properties instead of an empty panel.

### Compatibility boundary

This release establishes the extensible Properties architecture and covers high-frequency Flowable/Activiti properties rather than a 100% attribute matrix across all historical BPMN 2.0 and engine versions. Complex Moddle Descriptors, SubProcess containment, full IO/Data Associations, and live engine deployment CI are planned for future releases.

## v0.2.6 Preview — Infinite Canvas

- Logical infinite coordinates, negative coordinates, and infinite pan.
- Dynamic Scene Bounds in the renderer, removing the fixed World Size limit.
- BPMN DI preserves negative coordinates.

## v0.2.5 Preview — Connect Existing UX

- Active `→` state, four-directional target ports, and reverse connection to existing nodes.

## v0.2.4 Preview — Compact Layout / Stable Routing

- Tighter default spacing and adaptive orthogonal routing, fixing close-range U-turn artifacts.

## v0.2.3 Preview — Density / Label Tokens

- Fixed label padding with `max-width` automatic line wrapping.
- Compact / Standard / Relaxed spacing presets for Beautify.
