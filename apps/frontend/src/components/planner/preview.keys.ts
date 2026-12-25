export type PreviewAction = 'open' | 'close' | 'togglePlay' | 'prev' | 'next';

// What a key does, given whether the full-screen preview is open and whether it
// is showing a video. Space opens; on a photo it closes again, on a video it
// starts and stops it. Esc always closes.
export function previewAction(
  code: string,
  open: boolean,
  isVideo: boolean
): PreviewAction | null {
  if (!open) {
    return code === 'Space' ? 'open' : null;
  }
  switch (code) {
    case 'Space':
      return isVideo ? 'togglePlay' : 'close';
    case 'Escape':
      return 'close';
    case 'ArrowLeft':
      return 'prev';
    case 'ArrowRight':
      return 'next';
    default:
      return null;
  }
}

// Space must still type a space in the plan name, captions and search boxes.
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el?.tagName) {
    return false;
  }
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) ||
    !!el.isContentEditable
  );
}
