function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function participantInitial(participant) {
  const name = String(participant?.name || '').trim();
  return name.slice(0, 1) || '?';
}

export function renderRuntimeAvatar(participant, className = 'mb-runtime-details-avatar') {
  const initial = participantInitial(participant);
  const avatar = element('span', className, initial);
  avatar.setAttribute('aria-hidden', 'true');
  const url = String(participant?.avatarUrl || '').trim();
  if (!url) return avatar;
  const image = document.createElement('img');
  image.src = url;
  image.alt = '';
  image.addEventListener('error', () => {
    image.remove();
    if (!avatar.textContent) avatar.textContent = initial;
  }, { once: true });
  avatar.textContent = '';
  avatar.appendChild(image);
  return avatar;
}

export function renderRuntimeAvatarStack(participants = [], { visibleLimit = 2 } = {}) {
  const people = (participants || []).filter((item) => String(item?.name || '').trim());
  if (!people.length) return null;
  const stack = element('span', 'mb-runtime-timeline-avatars');
  stack.setAttribute('aria-hidden', 'true');
  people.slice(0, visibleLimit).forEach((participant) => {
    stack.appendChild(renderRuntimeAvatar(participant));
  });
  const overflow = people.length - visibleLimit;
  if (overflow > 0) {
    stack.appendChild(element('span', 'mb-runtime-details-avatar mb-runtime-timeline-avatar-more', `+${overflow}`));
  }
  return stack;
}

export function shouldRenderTimelineAvatars(item) {
  if (!item || item.predicted || item.automated) return false;
  return (item.participants || []).some((participant) => String(participant?.name || '').trim());
}
