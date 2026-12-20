// These two indexes use only their printed HTML. They must remain usable
// offline, without opening any story or fetching the full world timeline.
let controller;

function initStories(signal) {
  const files = [...document.querySelectorAll('.story-dossier')].map(section => {
    const link = document.querySelector(`.story-directory a[href="#${section.id}"]`);
    const details = section.querySelector('.story-spoiler');
    const rail = section.querySelector('.story-waypoints');
    const stops = [...rail.children].map(button => {
      const node = document.getElementById(button.getAttribute('aria-controls'));
      button.addEventListener('click', () => {
        node.focus({ preventScroll: true });
        node.scrollIntoView({ block: 'start' });
      }, { signal });
      return { button, node };
    });
    rail.hidden = false;
    details.addEventListener('toggle', schedule, { signal });
    section.querySelectorAll('.story-evidence').forEach(item => item.addEventListener('toggle', schedule, { signal }));
    return { link, section, details, rail, stops };
  });

  function mark(item, active) {
    if (active) {
      if (!item.hasAttribute('aria-current')) item.setAttribute('aria-current', 'location');
    } else item.removeAttribute('aria-current');
  }

  let pending;
  function update() {
    pending = null;
    const line = window.innerHeight * .35;
    const current = files.filter(item => item.section.getBoundingClientRect().top <= line).at(-1) || files[0];
    for (const file of files) {
      mark(file.link, file === current);
      if (!file.details.open) continue;
      const boundary = file.rail.getBoundingClientRect().bottom + 60;
      const stop = file.stops.filter(item => item.node.getBoundingClientRect().top <= boundary).at(-1) || file.stops[0];
      for (const item of file.stops) {
        mark(item.button, item === stop);
        item.node.classList.toggle('is-current', item === stop);
      }
    }
  }
  function schedule() {
    if (pending == null) pending = requestAnimationFrame(update);
  }
  window.addEventListener('scroll', schedule, { signal, passive: true });
  window.addEventListener('resize', schedule, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(pending), { once: true });
  schedule();
}

function initExhibit(signal) {
  const desk = document.querySelector('.is-console');
  const controls = desk.querySelector('.is-controls');
  const channels = [...desk.querySelectorAll('[data-channel]')];
  const modes = [...desk.querySelectorAll('[data-view-mode]')];
  const cards = [...desk.querySelectorAll('.is-index-card')];
  const saved = history.state?.exhibit;
  let selected = channels.find(button => button.dataset.channel === saved?.topic) || channels[0];

  function show(mode) {
    const list = mode === 'list';
    desk.dataset.mode = mode;
    desk.querySelector('.is-channels').hidden = list;
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.viewMode === mode));
    for (const button of channels) button.setAttribute('aria-pressed', String(button === selected));
    for (const card of cards) {
      card.hidden = !list && card.dataset.theme !== selected.dataset.channel;
      card.querySelector('img').sizes = list ? '20vw' : '(max-width: 870px) 94vw, 64vw';
    }
    history.replaceState({ ...history.state, exhibit: { mode, topic: selected.dataset.channel } }, '');
  }

  for (const button of modes) button.addEventListener('click', () => show(button.dataset.viewMode), { signal });
  channels.forEach((button, index) => {
    button.addEventListener('click', () => {
      selected = button;
      show('exhibit');
    }, { signal });
    button.addEventListener('keydown', event => {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!delta || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const next = channels[(index + delta + channels.length) % channels.length];
      next.focus();
      next.click();
    }, { signal });
  });
  controls.hidden = false;
  desk.querySelector('[data-is-index]').setAttribute('aria-live', 'polite');
  show(saved?.mode === 'list' ? 'list' : 'exhibit');
}

export function initFieldIndex(pageType) {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  if (pageType === 'arknights-stories') initStories(signal);
  else initExhibit(signal);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) controller.abort();
  }, { signal });
}
