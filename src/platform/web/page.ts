type PageHooks = Readonly<{
  resize: () => void;
  pause: (hidden: boolean) => void;
  unlock: () => void;
  save: () => void;
  detach: () => void;
  close: () => void;
}>;

/** A persisted page may resume in place. Only an actual close ends its ownership scope. */
export function bindWebPage(hooks: PageHooks, touch: boolean) {
  const events = new AbortController();
  const options = { signal: events.signal };
  let orientation: number | undefined;
  function dispose() {
    events.abort();
    if (orientation !== undefined) window.clearTimeout(orientation);
    orientation = undefined;
  }
  function visibility() {
    hooks.pause(document.hidden);
    if (document.hidden) hooks.save();
  }
  window.addEventListener(
    'pagehide',
    (event) => {
      hooks.pause(true);
      hooks.detach();
      hooks.save();
      if (!event.persisted) {
        dispose();
        hooks.close();
      }
    },
    options,
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (!event.persisted) return;
      hooks.pause(document.hidden);
      hooks.resize();
    },
    options,
  );
  window.addEventListener('beforeunload', hooks.save, options);
  document.addEventListener('visibilitychange', visibility, options);
  window.addEventListener('resize', hooks.resize, options);
  window.visualViewport?.addEventListener('resize', hooks.resize, options);
  window.addEventListener(
    'orientationchange',
    () => {
      if (orientation !== undefined) window.clearTimeout(orientation);
      orientation = window.setTimeout(hooks.resize, 120);
    },
    options,
  );
  document.addEventListener('fullscreenchange', hooks.resize, options);
  if (touch) document.addEventListener('contextmenu', (event) => event.preventDefault(), options);
  window.addEventListener('keydown', hooks.unlock, options);
  window.addEventListener('pointerdown', hooks.unlock, options);
  return dispose;
}
