import { resolveI18n } from '../../i18n/src/index.js';

const SIDES = ['left', 'right'];
let sidebarId = 0;

/** Default-Shell layout only. No model, history, routing or viewport mutations. */
export class StudioSidebars {
  constructor(shell, elements) {
    this.shell = shell;
    this.elements = elements;
    this.width = shell.container.getBoundingClientRect().width;
    this.band = this.width <= 720 ? 'narrow' : 'wide';
    this.collapsed = {
      wide: Object.fromEntries(SIDES.map((side) => [side, this.config(side).collapsible && this.config(side).defaultCollapsed])),
      narrow: Object.fromEntries(SIDES.map((side) => [side, this.config(side).collapsible])),
    };
    this.buttons = {};
    this.inactive = {};
    this.scrollPositions = {};
    this.listeners = new Set();
    this.destroyed = false;
    this.motion = shell.container.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.onMotionChange = () => { if (this.motion.matches) this.finishMotion(); };
    this.motion?.addEventListener('change', this.onMotionChange);
    elements.body.classList.add('is-managed-sidebars');
    for (const side of SIDES) {
      const panel = elements[side];
      panel.id ||= `nova-sidebar-${++sidebarId}`;
      const button = shell.container.ownerDocument.createElement('button');
      button.type = 'button';
      button.className = `nova-studio-sidebar-toggle is-${side}`;
      button.dataset.sidebar = side;
      button.setAttribute('aria-controls', panel.id);
      button.addEventListener('click', () => this.setCollapsed(side, !this.getState()[side].collapsed, 'button'));
      elements.body.appendChild(button);
      this.buttons[side] = button;
    }
    this.onTransitionEnd = (event) => {
      if (event.target === elements.body && event.propertyName === 'grid-template-columns') this.finishMotion();
    };
    elements.body.addEventListener('transitionend', this.onTransitionEnd);
    this.apply({ animate: false });
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width ?? shell.container.getBoundingClientRect().width;
      if (this.destroyed || Math.abs(nextWidth - this.width) < 0.01) return;
      const previous = this.getState();
      this.width = nextWidth;
      this.band = nextWidth <= 720 ? 'narrow' : 'wide';
      this.apply({ animate: false });
      this.notifyChanges(previous, 'responsive');
    }) : null;
    this.observer?.observe(shell.container);
  }

  config(side) { return this.shell._config.ui[`${side}Panel`]; }

  getState() {
    return Object.freeze(Object.fromEntries(SIDES.map((side) => [side, Object.freeze({
      collapsed: this.config(side).collapsible && this.collapsed[this.band][side],
      hidden: this.shell._isSidebarHidden(side),
      collapsible: this.config(side).collapsible,
    })])));
  }

  subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('subscribeSidebarChange() requires a listener function.');
    if (this.destroyed) return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setCollapsed(side, collapsed, source = 'api') {
    if (!SIDES.includes(side)) throw new TypeError('Sidebar side must be left or right.');
    if (typeof collapsed !== 'boolean') throw new TypeError('Sidebar collapsed must be a boolean.');
    if (this.destroyed || this.shell._destroyed) return false;
    const previous = this.getState();
    const state = previous[side];
    if (state.hidden || !state.collapsible || state.collapsed === collapsed) return false;
    this.collapsed[this.band][side] = collapsed;
    this.apply();
    this.notifyChanges(previous, source);
    return true;
  }

  updateConfig(previous) {
    for (const side of SIDES) {
      if (!this.config(side).collapsible) {
        this.collapsed.wide[side] = false;
        this.collapsed.narrow[side] = false;
      }
    }
    this.apply();
    this.notifyChanges(previous, 'config');
  }

  notifyChanges(previous, source) {
    const next = this.getState();
    for (const side of SIDES) {
      if (next[side].collapsed === previous[side].collapsed) continue;
      const event = Object.freeze({ side, collapsed: next[side].collapsed, previousCollapsed: previous[side].collapsed, mode: this.shell.mode, source });
      for (const listener of [...this.listeners]) {
        try { listener(event); } catch (error) { console.error('BpmnStudioShell sidebar listener failed.', error); }
      }
    }
  }

  finishMotion({ resume = true } = {}) {
    clearTimeout(this.motionTimeout);
    this.motionTimeout = null;
    if (resume) this.motionViewer?._setSidebarTransitionActive(false);
    this.motionViewer = null;
  }

  apply({ animate = true } = {}) {
    if (this.destroyed) return;
    const { body } = this.elements;
    const state = this.getState();
    const desired = Object.fromEntries(SIDES.map((side) => [side,
      state[side].hidden || state[side].collapsed ? 0 : this.shell._config.ui.sidebarWidth[side],
    ]));
    const total = desired.left + desired.right;
    const available = Math.max(0, this.width - Math.min(96, this.width));
    const scale = total > available ? available / total : 1;
    const widths = { left: desired.left * scale, right: desired.right * scale };
    const changed = !this.appliedWidths || SIDES.some((side) => widths[side] !== this.appliedWidths[side]);
    const moving = animate && !this.motion?.matches
      && (changed ? Boolean(this.appliedWidths) : Boolean(this.motionTimeout));
    if (moving && changed) {
      clearTimeout(this.motionTimeout);
      if (this.motionViewer !== this.shell.viewer) this.finishMotion();
      this.motionViewer = this.shell.viewer;
      this.motionViewer?._setSidebarTransitionActive(true);
      // Fallback also covers transition cancellation, reduced motion and detached hosts.
      this.motionTimeout = setTimeout(() => this.finishMotion(), 240);
    }
    body.classList.toggle('is-sidebar-animated', Boolean(moving));
    body.classList.toggle('is-sidebar-narrow', this.band === 'narrow');
    for (const side of SIDES) {
      const panel = this.elements[side];
      const content = this.elements[`${side}Content`];
      const button = this.buttons[side];
      const inactive = state[side].hidden || state[side].collapsed;
      const buttonHidden = state[side].hidden || !state[side].collapsible;
      if (inactive && this.inactive[side] === false) {
        this.scrollPositions[side] = [content, ...content.querySelectorAll('*')]
          .filter((element) => element.scrollTop || element.scrollLeft)
          .map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }));
      }
      const activeElement = panel.ownerDocument.activeElement;
      if ((inactive && panel.contains(activeElement)) || (buttonHidden && activeElement === button)) {
        if (!buttonHidden) {
          button.hidden = false;
          button.focus({ preventScroll: true });
        }
        else {
          this.shell._canvasHost?.setAttribute('tabindex', '-1');
          this.shell._canvasHost?.focus({ preventScroll: true });
        }
      }
      panel.inert = inactive;
      panel.setAttribute('aria-hidden', String(inactive));
      panel.hidden = state[side].hidden;
      button.hidden = buttonHidden;
      button.setAttribute('aria-expanded', String(!state[side].collapsed));
      const label = this.shell._t
        ? this.shell._t('shell.sidebar.toggle', { collapsed: state[side].collapsed, side })
        : resolveI18n(this.shell?.i18n).t('shell.sidebar.toggle', { collapsed: state[side].collapsed, side });
      button.setAttribute('aria-label', label);
      button.title = label;
      button.textContent = (side === 'left') !== state[side].collapsed ? '‹' : '›';
      body.classList.toggle(`is-${side}-collapsed`, state[side].collapsed);
      body.style.setProperty(`--nova-sidebar-${side}-track`, `${widths[side]}px`);
      if (!inactive || !content.style.width) content.style.width = `${inactive ? this.shell._config.ui.sidebarWidth[side] : widths[side]}px`;
      if (!inactive && this.inactive[side]) {
        for (const { element, top, left } of this.scrollPositions[side] || []) {
          if (!content.contains(element) && element !== content) continue;
          element.scrollTop = top;
          element.scrollLeft = left;
        }
        delete this.scrollPositions[side];
      }
      this.inactive[side] = inactive;
    }
    this.elements.rightContent.dataset.layout = this.config('right').layout;
    this.appliedWidths = widths;
    // Resolve auto projection against the final layout, not an intermediate width.
    if (!moving) this.finishMotion();
  }

  destroy() {
    this.destroyed = true;
    this.observer?.disconnect();
    this.motion?.removeEventListener('change', this.onMotionChange);
    this.elements.body.removeEventListener('transitionend', this.onTransitionEnd);
    this.listeners.clear();
    clearTimeout(this.motionTimeout);
    this.motionViewer = null;
  }
}
