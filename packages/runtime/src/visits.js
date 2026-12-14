import { resolveI18n } from '../../i18n/src/index.js';
import { parseRuntimeInstant, compareRuntimeOrder, runtimeInstant } from './time.js';
import { pushDiagnostic } from './diagnostics.js';

const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'skipped']);

export function resolveVisitStatus(records = []) {
  if (!records.length) return 'idle';
  if (records.some((item) => item.status === 'failed')) return 'failed';
  if (records.some((item) => item.status === 'active')) return 'active';
  if (records.every((item) => item.status === 'skipped')) return 'skipped';
  if (records.some((item) => item.status === 'cancelled') && !records.some((item) => item.status === 'completed')) return 'cancelled';
  return 'completed';
}

export function resolveEffectiveStatus(visits = []) {
  const records = visits.flatMap((visit) => visit.records || []);
  if (!records.length) return 'idle';
  if (records.some((item) => item.status === 'active')) return 'active';
  if (records.some((item) => item.status === 'failed')) return 'failed';
  if (records.some((item) => item.status === 'completed')) return 'completed';
  if (records.some((item) => item.status === 'cancelled') && !records.some((item) => item.status === 'completed')) return 'cancelled';
  if (records.every((item) => item.status === 'skipped')) return 'skipped';
  return resolveVisitStatus(records);
}

export function groupVisits(records = []) {
  const groups = new Map();
  records.forEach((record, index) => {
    const key = record.visitId
      ? `visit:${record.visitId}`
      : record.multiInstanceId
        ? `multi:${record.multiInstanceId}`
        : `record:${record.id || index}`;
    if (!groups.has(key)) {
      groups.set(key, {
        id: record.visitId || record.multiInstanceId || record.id || String(index),
        records: [],
        index,
      });
    }
    groups.get(key).records.push(record);
  });
  return [...groups.values()]
    .sort((left, right) => compareRuntimeOrder(visitOrderKey(left), visitOrderKey(right)))
    .map((visit, index) => ({ id: visit.id, records: visit.records, round: index + 1, index: visit.index }));
}

export function markEffectiveVisits(visits = [], { elementId, transitions = [], diagnostics = null, i18n = null, locale, messages } = {}) {
  const translator = resolveI18n({ i18n, locale, messages });
  if (visits.length <= 1) {
    return visits.map((visit) => ({ ...visit, effective: true, superseded: false }));
  }
  const ranges = visits.map((visit, index) => ({ visit, index, ...visitRange(visit) }));
  const superseded = new Set();

  for (const visit of visits) {
    for (const record of visit.records) {
      const target = record.supersedesVisitId;
      if (!target) continue;
      if (visits.some((candidate) => candidate.id === target)) superseded.add(target);
      else {
        pushDiagnostic(diagnostics, {
          code: 'unknown-superseded-visit',
          level: 'warning',
          message: translator.t('runtime.diagnostics.unknownSupersededVisit'),
          fieldPath: `activities.supersedesVisitId`,
          elementId,
          activityId: record.id,
          visitId: visit.id,
        });
      }
    }
  }

  const inbound = transitions.filter((transition) => ['reject', 'return'].includes(transition.type) && transition.targetElementId === elementId);
  const timed = ranges.some((range) => range.start != null || range.end != null);

  for (let earlierIndex = 0; earlierIndex < ranges.length; earlierIndex += 1) {
    for (let laterIndex = earlierIndex + 1; laterIndex < ranges.length; laterIndex += 1) {
      const earlier = ranges[earlierIndex];
      const later = ranges[laterIndex];
      if (superseded.has(later.visit.id)) continue;
      const sequential = isSequentialReplacement(earlier, later, inbound);
      const overlapping = isOverlappingOpen(earlier, later);
      if (overlapping && !sequential) {
        pushDiagnostic(diagnostics, {
          code: 'concurrent-visits',
          level: 'info',
          message: translator.t('runtime.diagnostics.concurrentVisits'),
          fieldPath: 'activities.visitId',
          elementId,
          visitId: earlier.visit.id,
        });
        continue;
      }
      if (sequential) superseded.add(earlier.visit.id);
    }
  }

  if (!timed) {
    const activeCount = ranges.filter((range) => range.status === 'active').length;
    if (activeCount <= 1) {
      visits.slice(0, -1).forEach((visit) => superseded.add(visit.id));
    } else {
      pushDiagnostic(diagnostics, {
        code: 'ambiguous-visit-order',
        level: 'warning',
        message: translator.t('runtime.diagnostics.ambiguousVisitOrder'),
        fieldPath: 'activities.startTime',
        elementId,
      });
    }
  }

  return visits.map((visit) => {
    const isSuperseded = superseded.has(visit.id);
    return { ...visit, effective: !isSuperseded, superseded: isSuperseded };
  });
}

function visitOrderKey(visit) {
  let instant = null;
  visit.records.forEach((record) => {
    const start = runtimeInstant(record.startTime);
    const end = runtimeInstant(record.endTime);
    const candidate = start ?? end;
    if (candidate == null) return;
    instant = instant == null ? candidate : Math.min(instant, candidate);
  });
  return { instant, index: visit.index || 0 };
}

function visitRange(visit) {
  let start = null;
  let end = null;
  let open = false;
  for (const record of visit.records) {
    const started = parseRuntimeInstant(record.startTime).instant;
    const ended = parseRuntimeInstant(record.endTime).instant;
    if (started != null) start = start == null ? started : Math.min(start, started);
    if (ended != null) end = end == null ? ended : Math.max(end, ended);
    if (record.status === 'active' && ended == null) open = true;
  }
  const status = resolveVisitStatus(visit.records);
  if (status === 'active') open = true;
  return { start, end, open, status };
}

function isOverlappingOpen(earlier, later) {
  if (!earlier.open) return false;
  if (later.start == null) return earlier.open && later.open;
  if (earlier.end == null) return true;
  return later.start < earlier.end;
}

function isSequentialReplacement(earlier, later, inbound) {
  if (!TERMINAL.has(earlier.status) && !earlier.open) return false;
  if (earlier.open && !TERMINAL.has(earlier.status)) return false;
  if (earlier.end != null && later.start != null && later.start >= earlier.end) return true;
  if (TERMINAL.has(earlier.status) && !earlier.open && later.start != null && earlier.start != null && later.start > earlier.start) return true;
  const laterInstant = later.start ?? later.end;
  return inbound.some((transition) => {
    const at = runtimeInstant(transition.occurredAt || transition.time);
    if (at == null || laterInstant == null) return inbound.length > 0 && TERMINAL.has(earlier.status);
    const afterEarlier = earlier.end == null || at >= earlier.end || (earlier.start != null && at >= earlier.start);
    return afterEarlier && at <= laterInstant;
  });
}
