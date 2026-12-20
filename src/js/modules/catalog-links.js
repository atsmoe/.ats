// Before the page module arrives, native fragment links and :target already
// open the requested record. Enhance normal activations without taking over
// modified clicks (e.g. opening a record in another tab).
export function bindCatalogLink(link, activate, signal) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    activate();
  }, { signal });

  // Enter is native on a link. Keep the button's Space shortcut as well.
  link.addEventListener('keydown', event => {
    if (event.key !== ' ' || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (!event.repeat) activate();
  }, { signal });
}
