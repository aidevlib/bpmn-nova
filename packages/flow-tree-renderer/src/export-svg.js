import { resolveI18n } from '../../i18n/src/index.js';
import { sanitizeSvgFilename } from '../../export-svg/src/index.js';
import {
  FLOW_TREE_NODE_DEFINITIONS,
  formatFlowTreeNodeSummary,
  isBranchNode,
  isRouteNode,
  resolveFlowTreeTypeLabel,
} from '../../flow-tree/src/index.js';

const CARD_W = 224;
const CARD_H = 78;
const END_H = 38;
const GAP_Y = 38;
const GAP_X = 36;
const ROUTE_TOP_PAD = 32;
const ROUTE_BOTTOM_PAD = 24;
const CORNER_R = 12;

const LIGHT_HEADER_COLORS = Object.freeze({
  starter: '#52648c',
  approver: '#eb7e24',
  cc: '#3370ff',
  handler: '#109e82',
  delay: '#cf8317',
  trigger: '#5b5ce6',
  subFlow: '#7657f0',
});

const DARK_HEADER_COLORS = Object.freeze({
  starter: '#3c4f78',
  approver: '#bd661c',
  cc: '#2b5cc7',
  handler: '#0f7d67',
  delay: '#a66a14',
  trigger: '#4c4dc2',
  subFlow: '#6247c9',
});

const LIGHT_BRANCH_ACCENTS = Object.freeze({
  conditionBranch: '#12966c',
  parallelBranch: '#6652d6',
  inclusiveBranch: '#8a4fd6',
});

const DARK_BRANCH_ACCENTS = Object.freeze({
  conditionBranch: '#52c99c',
  parallelBranch: '#a899ff',
  inclusiveBranch: '#c39bff',
});

function escapeXml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncateText(text = '', maxChars = 24) {
  const chars = Array.from(String(text || ''));
  return chars.length > maxChars ? `${chars.slice(0, maxChars - 1).join('')}…` : chars.join('');
}

function measureSteps(steps) {
  let width = CARD_W;
  let height = 0;
  const items = [];
  for (const step of steps || []) {
    const measured = measureStep(step);
    width = Math.max(width, measured.width);
    if (height > 0) height += GAP_Y;
    items.push({ step, measured, offsetY: height });
    height += measured.height;
  }
  return { width, height, items };
}

function measureStep(step) {
  if (!isRouteNode(step)) {
    return { kind: 'card', width: CARD_W, height: CARD_H };
  }
  const branches = (step.branches || []).map((branch) => {
    const body = measureSteps(branch.steps || []);
    const colW = Math.max(CARD_W, body.width);
    const colH = CARD_H + (body.height > 0 ? GAP_Y + body.height : 12);
    return { branch, body, width: colW, height: colH };
  });
  const totalW = branches.reduce((sum, item, idx) => sum + item.width + (idx ? GAP_X : 0), 0);
  const maxBranchH = Math.max(CARD_H, ...branches.map((item) => item.height));
  return {
    kind: 'route',
    width: Math.max(CARD_W, totalW),
    height: ROUTE_TOP_PAD + maxBranchH + ROUTE_BOTTOM_PAD,
    branches,
    maxBranchH,
  };
}

export function exportFlowTreeSvg(context = {}, options = {}) {
  const {
    document: doc,
    runtimePresentation = null,
    themeController = null,
    nodeRegistry = null,
    nodeSummaryResolver = null,
    i18n = null,
  } = context;

  const translator = resolveI18n(i18n);
  const requestedTheme = options.theme || 'current';
  const snapshot = themeController?.getSnapshot?.(requestedTheme) || {
    resolvedTheme: requestedTheme === 'dark' ? 'dark' : 'light',
    colors: {
      canvas: requestedTheme === 'dark' ? '#10131a' : '#f5f6f9',
      surface: requestedTheme === 'dark' ? '#171b24' : '#ffffff',
      text: requestedTheme === 'dark' ? '#edf1f7' : '#1f2430',
      textSecondary: requestedTheme === 'dark' ? '#bdc6d5' : '#596477',
      textMuted: requestedTheme === 'dark' ? '#8f9aad' : '#7d8798',
      border: requestedTheme === 'dark' ? '#303847' : '#e2e6ef',
      primary: requestedTheme === 'dark' ? '#918cff' : '#635bff',
    },
    tones: {},
  };

  const isDark = snapshot.resolvedTheme === 'dark';
  const c = snapshot.colors || {};
  const lineColor = isDark ? '#3f4a5e' : '#c2cad6';
  const arrowColor = isDark ? '#55627a' : '#aeb8c7';
  const headerPalette = isDark ? DARK_HEADER_COLORS : LIGHT_HEADER_COLORS;
  const branchPalette = isDark ? DARK_BRANCH_ACCENTS : LIGHT_BRANCH_ACCENTS;

  const bodyMeasure = measureSteps(doc?.steps || []);
  const pad = 48;
  const contentW = Math.max(CARD_W, bodyMeasure.width);
  const totalW = Math.ceil(contentW + pad * 2);
  const starterY = pad;
  const stepsStartY = starterY + CARD_H + GAP_Y;
  const endY = stepsStartY + (bodyMeasure.height > 0 ? bodyMeasure.height + GAP_Y : 0);
  const totalH = Math.ceil(endY + END_H + pad);
  const centerX = totalW / 2;

  const lines = [];
  const cards = [];

  const pushPath = (d, stroke = lineColor) => {
    lines.push(`<path d="${d}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`);
  };

  const pushLine = (x1, y1, x2, y2, stroke = lineColor) => {
    lines.push(`<line x1="${Math.round(x1)}" y1="${Math.round(y1)}" x2="${Math.round(x2)}" y2="${Math.round(y2)}" stroke="${escapeXml(stroke)}" stroke-width="1.8" stroke-linecap="round" />`);
  };

  const pushArrow = (cx, tipY, fill = arrowColor) => {
    const x = Math.round(cx);
    const y = Math.round(tipY);
    lines.push(`<polygon points="${x - 5},${y - 6} ${x + 5},${y - 6} ${x},${y}" fill="${escapeXml(fill)}" />`);
  };

  const resolveBranchRuntimeStatus = (branch) => {
    if (!runtimePresentation) return 'idle';
    const direct = runtimePresentation.getNode?.(branch.id)?.status;
    if (direct && direct !== 'idle') return direct;
    const statuses = (branch.steps || []).map((step) => resolveStepRuntimeStatus(step));
    if (!statuses.length) return 'idle';
    if (statuses.some((s) => s === 'failed' || s === 'rejected')) return 'failed';
    if (statuses.some((s) => s === 'active')) return 'active';
    if (statuses.every((s) => s === 'completed')) return 'completed';
    if (statuses.some((s) => s === 'completed')) return 'active';
    if (statuses.every((s) => s === 'skipped' || s === 'cancelled')) return 'skipped';
    return 'idle';
  };

  const resolveRouteRuntimeSummary = (route) => {
    const branches = route.branches || [];
    if (!runtimePresentation) return { status: 'idle', done: 0, total: branches.length, hasMatched: false };
    const branchStatuses = branches.map((b) => resolveBranchRuntimeStatus(b));
    if (route.type === 'parallelRoute') {
      const done = branchStatuses.filter((s) => s === 'completed').length;
      const total = branches.length;
      let status = 'idle';
      if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
      else if (total > 0 && done === total) status = 'completed';
      else if (done > 0 || branchStatuses.some((s) => s === 'active')) status = 'active';
      else if (total > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
      return { status, done, total, hasMatched: done > 0 || status === 'active' };
    }
    if (route.type === 'inclusiveRoute') {
      const matched = branchStatuses.filter((s) => ['completed', 'active', 'failed'].includes(s));
      const done = branchStatuses.filter((s) => s === 'completed').length;
      const total = matched.length || branches.length;
      let status = 'idle';
      if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
      else if (matched.length > 0 && done === matched.length) status = 'completed';
      else if (matched.length > 0) status = 'active';
      else if (branchStatuses.length > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
      return { status, done, total, hasMatched: matched.length > 0 };
    }
    let status = 'idle';
    if (branchStatuses.some((s) => s === 'failed')) status = 'failed';
    else if (branchStatuses.some((s) => s === 'active')) status = 'active';
    else if (branchStatuses.some((s) => s === 'completed')) status = 'completed';
    else if (branchStatuses.length > 0 && branchStatuses.every((s) => s === 'skipped')) status = 'skipped';
    return { status, done: status === 'completed' ? 1 : 0, total: 1, hasMatched: status !== 'idle' };
  };

  const resolveStepRuntimeStatus = (step) => {
    if (!runtimePresentation || !step) return 'idle';
    if (isRouteNode(step)) return resolveRouteRuntimeSummary(step).status;
    return runtimePresentation.getNode?.(step.id)?.status || 'idle';
  };

  const statusLineStroke = (status) => {
    if (status === 'completed') return '#22a06b';
    if (status === 'active') return c.primary || '#635bff';
    if (status === 'failed' || status === 'rejected') return '#df4b55';
    return lineColor;
  };

  const statusArrowFill = (status) => {
    if (status === 'completed') return '#22a06b';
    if (status === 'active') return c.primary || '#635bff';
    if (status === 'failed' || status === 'rejected') return '#df4b55';
    return arrowColor;
  };

  const pushCard = (node, cx, y, { badgeText = '', withArrow = true, arrowFill = arrowColor } = {}) => {
    const def = nodeRegistry?.resolve?.(node.type) || FLOW_TREE_NODE_DEFINITIONS[node.type] || { tone: 'primary' };
    const rt = runtimePresentation?.getNode?.(node.id);
    const branchCard = isBranchNode(node);
    const x = Math.round(cx - CARD_W / 2);
    const top = Math.round(y);
    const title = truncateText(node.name || resolveFlowTreeTypeLabel(node.type, { i18n: translator, nodeRegistry }), 18);
    const defaultSummary = formatFlowTreeNodeSummary(node, {
      i18n: translator,
      nodeRegistry,
      nodeSummaryResolver,
      document: doc,
    });
    const rawSummary = rt && (rt.summary || rt.latestAction?.plainText || rt.actionSummary)
      ? (rt.summary || rt.latestAction?.plainText || rt.actionSummary)
      : defaultSummary;
    const rawNote = rt ? (rt.latestAction?.plainText || rt.actionSummary || '') : '';
    const summary = truncateText(rawSummary, 28);
    const note = rawNote && rawNote !== rawSummary ? truncateText(rawNote, 30) : '';

    if (withArrow) pushArrow(cx, top, arrowFill);

    if (branchCard) {
      const titleColor = node.isDefault
        ? (c.textSecondary || '#596477')
        : (branchPalette[node.type] || '#12966c');
      cards.push(`
        <g>
          <rect x="${x}" y="${top}" width="${CARD_W}" height="${CARD_H}" rx="10" fill="${escapeXml(c.surface || '#ffffff')}" stroke="${escapeXml(c.border || '#e2e6ef')}" stroke-width="1.2" />
          <path d="M ${x + 10} ${top} L ${x + CARD_W - 10} ${top} Q ${x + CARD_W} ${top} ${x + CARD_W - 2} ${top + 2.5} L ${x + 2} ${top + 2.5} Q ${x} ${top} ${x + 10} ${top} Z" fill="${escapeXml(titleColor)}" />
          <text x="${x + 12}" y="${top + 25}" font-size="12.5" font-weight="600" fill="${escapeXml(titleColor)}">${escapeXml(title)}</text>
          ${badgeText ? `<text x="${x + CARD_W - 12}" y="${top + 24}" text-anchor="end" font-size="11" fill="${escapeXml(c.textMuted || '#7d8798')}">${escapeXml(badgeText)}</text>` : ''}
          <text x="${x + 12}" y="${top + 53}" font-size="12" fill="${escapeXml(c.text || '#1f2430')}">${escapeXml(summary)}</text>
        </g>
      `);
      return;
    }

    const headerFill = headerPalette[node.type] || c.primary || '#52648c';
    let cardBorder = c.border || '#e2e6ef';
    let strokeW = '1.2';
    let pillDot = isDark ? '#8f9aad' : '#8791a3';
    let pillFg = isDark ? '#aeb8c8' : '#667186';
    if (rt && rt.status === 'completed') {
      cardBorder = isDark ? '#2b6550' : '#9fd8be';
      pillDot = isDark ? '#42bd88' : '#22a06b';
      pillFg = isDark ? '#71d6ab' : '#19875b';
    } else if (rt && rt.status === 'active') {
      cardBorder = c.primary || '#635bff';
      strokeW = '2';
      pillDot = c.primary || '#635bff';
      pillFg = isDark ? '#b6b3ff' : '#5149e8';
    } else if (rt && (rt.status === 'rejected' || rt.status === 'failed')) {
      cardBorder = '#df4b55';
      strokeW = '1.8';
      pillDot = isDark ? '#f06c78' : '#df4b55';
      pillFg = isDark ? '#ff9aa3' : '#c93f4b';
    }
    const rtBadge = rt && rt.status !== 'idle' && rt.statusLabel ? truncateText(rt.statusLabel, 8) : '';
    const pillW = rtBadge ? Math.max(44, Array.from(rtBadge).length * 10 + 22) : 0;
    const pillX = x + CARD_W - pillW - 10;
    const pillY = top + 7;
    const summaryY = note ? top + 51 : top + 58;

    cards.push(`
      <g${rt?.status === 'skipped' ? ' opacity="0.56"' : ''}>
        <rect x="${x}" y="${top}" width="${CARD_W}" height="${CARD_H}" rx="10" fill="${escapeXml(c.surface || '#ffffff')}" stroke="${escapeXml(cardBorder)}" stroke-width="${strokeW}" />
        <path d="M ${x + 10} ${top} L ${x + CARD_W - 10} ${top} Q ${x + CARD_W} ${top} ${x + CARD_W} ${top + 10} L ${x + CARD_W} ${top + 32} L ${x} ${top + 32} L ${x} ${top + 10} Q ${x} ${top} ${x + 10} ${top} Z" fill="${escapeXml(headerFill)}" />
        <text x="${x + 12}" y="${top + 21}" font-size="12.5" font-weight="600" fill="#ffffff">${escapeXml(title)}</text>
        ${rtBadge ? `
          <rect x="${pillX}" y="${pillY}" width="${pillW}" height="18" rx="9" fill="${escapeXml(c.surface || '#ffffff')}" fill-opacity="0.94" />
          <circle cx="${pillX + 9}" cy="${pillY + 9}" r="3" fill="${escapeXml(pillDot)}" />
          <text x="${pillX + 16}" y="${pillY + 12.5}" font-size="10" font-weight="600" fill="${escapeXml(pillFg)}">${escapeXml(rtBadge)}</text>
        ` : ''}
        <text x="${x + 12}" y="${summaryY}" font-size="12" font-weight="500" fill="${escapeXml(c.text || '#1f2430')}">${escapeXml(summary)}</text>
        ${note ? `<text x="${x + 12}" y="${top + 68}" font-size="11" fill="${escapeXml(c.textMuted || '#7d8798')}">${escapeXml(note)}</text>` : ''}
      </g>
    `);
  };

  const renderSteps = (measured, cx, startY, entryStatus = 'idle') => {
    let prevBottom = null;
    let prevStepStatus = entryStatus;
    for (let idx = 0; idx < measured.items.length; idx += 1) {
      const entry = measured.items[idx];
      const y = startY + entry.offsetY;
      const stepStatus = resolveStepRuntimeStatus(entry.step);
      const intoStatus = prevStepStatus === 'completed'
        ? 'completed'
        : (stepStatus === 'active' ? 'active' : stepStatus === 'failed' ? 'failed' : 'idle');
      if (prevBottom !== null) pushLine(cx, prevBottom, cx, y, statusLineStroke(intoStatus));
      if (entry.measured.kind === 'card') {
        pushCard(entry.step, cx, y, { withArrow: true, arrowFill: statusArrowFill(intoStatus) });
        prevBottom = y + CARD_H;
      } else {
        const route = entry.step;
        const m = entry.measured;
        const railTopY = y;
        const branchStartY = y + ROUTE_TOP_PAD;
        const railBottomY = y + m.height;
        const isParallelLike = route.type === 'parallelRoute' || route.type === 'inclusiveRoute';
        const routeSummary = resolveRouteRuntimeSummary(route);

        if (isParallelLike) {
          const boxX = Math.round(cx - m.width / 2 - 12);
          const boxY = Math.round(railTopY - 8);
          const boxW = Math.round(m.width + 24);
          const boxH = Math.round(m.height + 16);
          lines.push(`<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="14" fill="none" stroke="${escapeXml(isDark ? '#3a4354' : '#cbd2dd')}" stroke-width="1" stroke-dasharray="5 4" />`);
        }

        let cursorX = cx - m.width / 2;
        const branchCenters = m.branches.map((b) => {
          const bCx = cursorX + b.width / 2;
          cursorX += b.width + GAP_X;
          return { b, bCx };
        });

        const firstX = branchCenters[0]?.bCx ?? cx;
        const lastX = branchCenters.at(-1)?.bCx ?? cx;
        const r = Math.min(CORNER_R, (lastX - firstX) / 4);

        // Rounded outer top bracket
        if (branchCenters.length >= 2) {
          const firstStatus = resolveBranchRuntimeStatus(branchCenters[0].b.branch);
          const lastStatus = resolveBranchRuntimeStatus(branchCenters.at(-1).b.branch);
          pushPath(`M ${Math.round(firstX)} ${Math.round(branchStartY)} L ${Math.round(firstX)} ${Math.round(railTopY + r)} Q ${Math.round(firstX)} ${Math.round(railTopY)} ${Math.round(firstX + r)} ${Math.round(railTopY)} L ${Math.round(cx)} ${Math.round(railTopY)}`, statusLineStroke(firstStatus));
          pushPath(`M ${Math.round(cx)} ${Math.round(railTopY)} L ${Math.round(lastX - r)} ${Math.round(railTopY)} Q ${Math.round(lastX)} ${Math.round(railTopY)} ${Math.round(lastX)} ${Math.round(railTopY + r)} L ${Math.round(lastX)} ${Math.round(branchStartY)}`, statusLineStroke(lastStatus));
        }

        branchCenters.forEach(({ b, bCx }, bIdx) => {
          const branchStatus = resolveBranchRuntimeStatus(b.branch);
          const isOuter = bIdx === 0 || bIdx === branchCenters.length - 1;
          if (!isOuter) pushLine(bCx, railTopY, bCx, branchStartY, statusLineStroke(branchStatus));
          const badge = b.branch.isDefault
            ? translator.t('flowTree.canvas.defaultBranchBadge')
            : (route.type !== 'parallelRoute' ? translator.t('flowTree.canvas.priorityBadge', { priority: b.branch.priority }) : '');
          pushCard(b.branch, bCx, branchStartY, { badgeText: badge, withArrow: true, arrowFill: statusArrowFill(branchStatus) });

          let branchBottom = branchStartY + CARD_H;
          let tailStatus = ['completed', 'active', 'failed'].includes(branchStatus) ? branchStatus : 'idle';
          if (b.body.items.length) {
            const innerY = branchStartY + CARD_H + GAP_Y;
            pushLine(bCx, branchBottom, bCx, innerY, statusLineStroke(tailStatus));
            branchBottom = renderSteps(b.body, bCx, innerY, tailStatus);
            const lastChildStatus = resolveStepRuntimeStatus(b.body.items.at(-1).step);
            tailStatus = lastChildStatus === 'completed' ? 'completed' : 'idle';
          }

          if (bIdx === 0 && branchCenters.length >= 2) {
            pushPath(`M ${Math.round(bCx)} ${Math.round(branchBottom)} L ${Math.round(bCx)} ${Math.round(railBottomY - r)} Q ${Math.round(bCx)} ${Math.round(railBottomY)} ${Math.round(bCx + r)} ${Math.round(railBottomY)} L ${Math.round(cx)} ${Math.round(railBottomY)}`, statusLineStroke(tailStatus));
          } else if (bIdx === branchCenters.length - 1 && branchCenters.length >= 2) {
            pushPath(`M ${Math.round(cx)} ${Math.round(railBottomY)} L ${Math.round(lastX - r)} ${Math.round(railBottomY)} Q ${Math.round(lastX)} ${Math.round(railBottomY)} ${Math.round(lastX)} ${Math.round(railBottomY - r)} L ${Math.round(bCx)} ${Math.round(branchBottom)}`, statusLineStroke(tailStatus));
          } else {
            pushLine(bCx, branchBottom, bCx, railBottomY, statusLineStroke(tailStatus));
          }
        });

        if (isParallelLike) {
          let joinText = translator.t(route.type === 'parallelRoute' ? 'flowTree.canvas.parallelJoinLabel' : 'flowTree.canvas.inclusiveJoinLabel');
          if (runtimePresentation && routeSummary.status !== 'idle') {
            if (route.type === 'parallelRoute') {
              joinText = translator.t(
                routeSummary.status === 'completed' ? 'flowTree.canvas.joinProgressDone' : 'flowTree.canvas.joinProgressWaiting',
                { done: routeSummary.done, total: routeSummary.total },
              );
            } else if (routeSummary.hasMatched) {
              joinText = translator.t(
                routeSummary.status === 'completed' ? 'flowTree.canvas.inclusiveJoinProgressDone' : 'flowTree.canvas.inclusiveJoinProgressWaiting',
                { done: routeSummary.done, total: routeSummary.total },
              );
            }
          }
          const pillBg = routeSummary.status === 'completed'
            ? (isDark ? '#17382d' : '#eaf8f1')
            : routeSummary.status === 'active'
              ? (isDark ? '#2a2852' : '#f0efff')
              : (c.surface || '#ffffff');
          const pillBorder = routeSummary.status === 'completed'
            ? (isDark ? '#2b6550' : '#9fd8be')
            : routeSummary.status === 'active'
              ? (isDark ? '#555097' : '#b8b4ff')
              : (c.border || '#e2e6ef');
          const pillText = routeSummary.status === 'completed'
            ? (isDark ? '#71d6ab' : '#19875b')
            : routeSummary.status === 'active'
              ? (isDark ? '#b6b3ff' : '#5149e8')
              : (c.textSecondary || '#596477');
          const pillWidth = Math.max(136, Array.from(joinText).length * 10.5 + 24);
          const pillLeft = Math.round(cx - pillWidth / 2);
          const pillTop = Math.round(railBottomY - 12);
          cards.push(`
            <g>
              <rect x="${pillLeft}" y="${pillTop}" width="${Math.round(pillWidth)}" height="24" rx="12" fill="${escapeXml(pillBg)}" stroke="${escapeXml(pillBorder)}" stroke-width="1" />
              <text x="${Math.round(cx)}" y="${pillTop + 15.5}" text-anchor="middle" font-size="11" font-weight="600" fill="${escapeXml(pillText)}">${escapeXml(joinText)}</text>
            </g>
          `);
        }
        prevBottom = railBottomY;
      }
      prevStepStatus = stepStatus;
    }
    return prevBottom ?? startY;
  };

  // Starter -> Steps -> End
  const starterStatus = resolveStepRuntimeStatus(doc.starter);
  const endRt = runtimePresentation?.getNode?.(doc?.end?.id);
  const endDotFill = endRt?.status === 'completed' ? '#22a06b' : arrowColor;
  pushCard(doc.starter, centerX, starterY, { withArrow: false });
  if (bodyMeasure.items.length) {
    pushLine(centerX, starterY + CARD_H, centerX, stepsStartY, statusLineStroke(starterStatus === 'completed' ? 'completed' : 'idle'));
    const lastBottom = renderSteps(bodyMeasure, centerX, stepsStartY, starterStatus === 'completed' ? 'completed' : 'idle');
    const lastStepStatus = resolveStepRuntimeStatus(bodyMeasure.items.at(-1).step);
    const intoEndStatus = lastStepStatus === 'completed' ? 'completed' : 'idle';
    pushLine(centerX, lastBottom, centerX, endY, statusLineStroke(intoEndStatus));
    pushArrow(centerX, endY, statusArrowFill(intoEndStatus));
  } else {
    const intoEndStatus = starterStatus === 'completed' ? 'completed' : 'idle';
    pushLine(centerX, starterY + CARD_H, centerX, endY, statusLineStroke(intoEndStatus));
    pushArrow(centerX, endY, statusArrowFill(intoEndStatus));
  }

  // Minimal dot + caption End node
  cards.push(`
    <g>
      <circle cx="${Math.round(centerX)}" cy="${Math.round(endY + 8)}" r="6" fill="${escapeXml(endDotFill)}" stroke="${escapeXml(c.surface || '#ffffff')}" stroke-width="2" />
      <text x="${Math.round(centerX)}" y="${Math.round(endY + 30)}" text-anchor="middle" font-size="12" font-weight="500" fill="${escapeXml(c.textMuted || '#7d8798')}">${escapeXml(doc.end?.name || translator.t('flowTree.defaultEndName'))}</text>
    </g>
  `);

  const transparent = options.transparentBackground === true || options.background === 'transparent';
  const title = escapeXml(options.title || doc?.name || doc?.id || 'BPMN Nova FlowTree');
  const svgBody = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" data-nova-svg-export="true" data-nova-theme="${escapeXml(snapshot.resolvedTheme)}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif">`,
    `  <title>${title}</title>`,
    ...(transparent ? [] : [`  <rect width="${totalW}" height="${totalH}" fill="${escapeXml(c.canvas || '#f5f6f9')}" />`]),
    `  <g>${lines.join('')}</g>`,
    `  <g>${cards.join('')}</g>`,
    '</svg>',
  ].join('\n');
  const source = `<?xml version="1.0" encoding="UTF-8"?>\n${svgBody}`;
  const blob = typeof Blob !== 'undefined' ? new Blob([source], { type: 'image/svg+xml;charset=utf-8' }) : null;
  const filename = sanitizeSvgFilename(options.filename || `${doc?.name || doc?.id || 'approval-flow'}`);

  return Object.freeze({
    svg: source,
    blob,
    filename,
    fileName: filename,
    mimeType: 'image/svg+xml',
    width: totalW,
    height: totalH,
    viewBox: { x: 0, y: 0, width: totalW, height: totalH },
    warnings: Object.freeze([]),
    theme: snapshot.resolvedTheme,
  });
}
