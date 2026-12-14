// Snapshot only public data. Never freeze the Controller, Viewer, or their source models.
function immutableCopy(value, seen = new WeakMap()) {
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  const copy = Array.isArray(value) ? [] : {};
  seen.set(value, copy);
  for (const key of Object.keys(value)) {
    Object.defineProperty(copy, key, {
      value: immutableCopy(value[key], seen),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return Object.freeze(copy);
}

const EMPTY_SELECTION = Object.freeze({ selection: null, selectedElement: null, trace: null });

/** Resolve current facts rather than retaining a clicked node or an old Runtime snapshot. */
export function createPanelSelection(studio, viewer, previousTrace = null) {
  if (!viewer) {
    const selection = studio.selection;
    const selectedElement = studio.getSelectedElement();
    if (!selection || !selectedElement) return EMPTY_SELECTION;
    return immutableCopy({ selection, selectedElement, trace: null });
  }

  // An explicit clear must stay cleared across refreshes, even when the Viewer still
  // has an older visual selection (for example after a selected visit disappears).
  if (!previousTrace) return EMPTY_SELECTION;
  const current = viewer._resolveTraceClick(previousTrace);
  if (!current) return EMPTY_SELECTION;
  const { viewer: liveViewer, originalEvent: _originalEvent, ...traceData } = current;
  const selection = current.element
    ? { kind: current.targetType === 'edge' ? 'edge' : 'node', id: current.element.id }
    : null;
  const snapshot = immutableCopy({ selection, selectedElement: current.element || null, trace: traceData });
  return Object.freeze({
    ...snapshot,
    trace: Object.freeze({ ...snapshot.trace, viewer: liveViewer }),
  });
}

/** Ignore fresh object identity so refreshes and paired timeline callbacks notify only once. */
export function samePanelSelection(previous, next) {
  const pairs = new WeakMap();
  const same = (left, right) => {
    if (Object.is(left, right)) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    if (pairs.has(left)) return pairs.get(left) === right;
    pairs.set(left, right);
    const keys = Object.keys(left);
    if (keys.length !== Object.keys(right).length) return false;
    return keys.every((key) => Object.hasOwn(right, key) && (key === 'viewer'
      ? left[key] === right[key]
      : same(left[key], right[key])));
  };
  return same(previous, next);
}
