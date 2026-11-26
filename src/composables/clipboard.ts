// AI modified: report clipboard outcome so callers never claim success after a rejected or unavailable write.
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
  if (!clipboard?.writeText) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
