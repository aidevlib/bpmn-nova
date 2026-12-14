import { DEFAULT_I18N, resolveI18n } from '../../i18n/src/index.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function formatRuntimeAssetSize(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 1024 * 10240 ? 1 : 0)} MB`;
}

function assetMeta(asset) {
  return [asset.mediaType, formatRuntimeAssetSize(asset.size)].filter(Boolean).join(' · ');
}

function unavailable(target, i18n = DEFAULT_I18N, label = null) {
  target.classList.add('is-unavailable');
  target.setAttribute('aria-disabled', 'true');
  const state = target.querySelector('.mb-runtime-asset-state');
  if (state) state.textContent = label || i18n.t('viewer.assets.unavailable');
}

function renderImage({ host, asset, action, resolveAsset, onPreview, compact, alt, i18n = DEFAULT_I18N }) {
  const button = element('button', 'mb-runtime-asset-image is-loading');
  button.type = 'button';
  button.setAttribute('aria-label', i18n.t('viewer.assets.previewImageAria', { name: alt || asset.name }));
  const state = element('span', 'mb-runtime-asset-state', i18n.t('viewer.assets.imageLoading'));
  button.appendChild(state);
  host.appendChild(button);
  Promise.resolve(resolveAsset?.(asset, 'thumbnail', action)).then((url) => {
    if (!button.isConnected) return;
    if (!url) { unavailable(button, i18n); return; }
    const image = document.createElement('img');
    image.alt = alt || asset.name;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      if (!button.isConnected) return;
      button.replaceChildren(element('span', 'mb-runtime-asset-state', i18n.t('viewer.assets.unavailable')));
      unavailable(button, i18n);
    }, { once: true });
    image.src = url;
    button.replaceChildren(image);
    button.classList.remove('is-loading');
    button.addEventListener('click', () => onPreview?.(asset, action));
  }).catch(() => { if (button.isConnected) unavailable(button, i18n); });
  if (!compact) button.title = assetMeta(asset);
}

function renderFile({ host, asset, action, resolveAsset, i18n = DEFAULT_I18N }) {
  const link = element('a', 'mb-runtime-asset-file is-loading');
  link.setAttribute('aria-label', i18n.t('viewer.assets.downloadFileAria', { name: asset.name }));
  const copy = element('span', 'mb-runtime-asset-file-copy');
  copy.append(element('strong', '', asset.name), element('small', '', assetMeta(asset)));
  link.append(copy, element('span', 'mb-runtime-asset-state', i18n.t('viewer.assets.preparingDownload')));
  host.appendChild(link);
  Promise.resolve(resolveAsset?.(asset, 'download', action)).then((url) => {
    if (!link.isConnected) return;
    if (!url) { unavailable(link, i18n); return; }
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.download = asset.name;
    link.classList.remove('is-loading');
    link.querySelector('.mb-runtime-asset-state').textContent = i18n.t('viewer.assets.download');
  }).catch(() => { if (link.isConnected) unavailable(link, i18n); });
}

export function renderRuntimeApprovalContent({
  container,
  action,
  resolveAsset,
  onPreview,
  compact = false,
  imageLimit = compact ? 3 : Number.POSITIVE_INFINITY,
  i18n = null,
  locale,
  messages,
}) {
  const translator = resolveI18n({ i18n, locale, messages });
  const content = action?.content || { plainText: '', blocks: [], assets: [] };
  const assets = new Map((content.assets || []).map((asset) => [asset.id, asset]));
  const root = element('div', `mb-runtime-action-content${compact ? ' is-compact' : ''}`);
  const media = element('div', 'mb-runtime-action-media');
  let imageCount = 0;
  let rendered = 0;

  (content.blocks || []).forEach((block) => {
    if (block.type === 'paragraph') {
      if (block.text) { root.appendChild(element('p', 'mb-runtime-action-paragraph', block.text)); rendered += 1; }
      return;
    }
    if (block.type === 'image') {
      imageCount += 1;
      if (imageCount > imageLimit) return;
      const asset = assets.get(block.assetId);
      if (!asset || !asset.mediaType.startsWith('image/')) {
        media.appendChild(element('span', 'mb-runtime-asset-unsupported', translator.t('viewer.assets.imageUnavailable')));
      } else {
        renderImage({ host: media, asset, action, resolveAsset, onPreview, compact, alt: block.alt, i18n: translator });
      }
      rendered += 1;
      return;
    }
    if (block.type === 'file') {
      const asset = assets.get(block.assetId);
      if (!asset) media.appendChild(element('span', 'mb-runtime-asset-unsupported', translator.t('viewer.assets.fileUnavailable')));
      else renderFile({ host: media, asset, action, resolveAsset, i18n: translator });
      rendered += 1;
      return;
    }
    root.appendChild(element('p', 'mb-runtime-asset-unsupported', translator.t('viewer.assets.unsupportedContent', { type: block.type || 'unknown' })));
    rendered += 1;
  });

  if (!content.blocks?.length && content.plainText) {
    root.appendChild(element('p', 'mb-runtime-action-paragraph', content.plainText));
    rendered += 1;
  }
  if (imageCount > imageLimit) media.appendChild(element('span', 'mb-runtime-asset-more', `+${imageCount - imageLimit}`));
  if (media.childNodes.length) root.appendChild(media);
  if (rendered || media.childNodes.length) container.appendChild(root);
  return () => root.remove();
}
