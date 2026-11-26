// AI modified: reference-counted fullscreen scroll lock prevents unrelated table unmounts from unlocking an active fullscreen table.
const activeLocks = new Set<symbol>();

export function acquireFullscreenScrollLock(owner: symbol) {
  if (typeof document === 'undefined') return;
  activeLocks.add(owner);
  document.documentElement.classList.add('table-fullscreen-open');
}

export function releaseFullscreenScrollLock(owner: symbol) {
  if (typeof document === 'undefined') return;
  if (!activeLocks.delete(owner)) return;
  if (activeLocks.size === 0) {
    document.documentElement.classList.remove('table-fullscreen-open');
  }
}
