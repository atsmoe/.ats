// Only move the directory's own scroll port. Scrolling its ancestors would
// displace the prose and could overwrite a deep link with a nearby record.
export function createChapterIndicator(viewport, signal, activeClass = 'is-current') {
  let current;

  function reveal() {
    if (!current?.getClientRects().length || !viewport.clientWidth || !viewport.clientHeight) return;
    const box = viewport.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    const x = item.left - box.left - viewport.clientLeft;
    const y = item.top - box.top - viewport.clientTop;
    if (viewport.scrollWidth > viewport.clientWidth && (x < 0 || x + item.width > viewport.clientWidth)) {
      viewport.scrollLeft += x - (viewport.clientWidth - item.width) / 2;
    }
    if (viewport.scrollHeight > viewport.clientHeight && (y < 0 || y + item.height > viewport.clientHeight)) {
      viewport.scrollTop += y - (viewport.clientHeight - item.height) / 2;
    }
  }

  function select(item) {
    if (item === current) return;
    current?.classList.remove(activeClass);
    current?.removeAttribute('aria-current');
    current = item;
    current?.classList.add(activeClass);
    current?.setAttribute('aria-current', 'location');
    reveal();
  }

  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(reveal);
    observer.observe(viewport);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  } else {
    window.addEventListener('resize', reveal, { signal });
  }

  return { select, reveal };
}
