/**
 * The playback clock ticks on every frame. Figures that a person reads don't
 * need sixty updates a second, and on a phone those updates cost most of the
 * processor, so readers of the clock pace themselves with these two.
 */

export interface Paced {
  (): void;
  /** Drop a run that is waiting. */
  cancel(): void;
}

/**
 * Runs `fn` straight away, then at most once every `ms`. A call that comes too
 * soon is not lost: it runs when the time is up, so after the last tick the
 * figures shown are the ones the clock stopped on.
 */
export function atMostEvery(ms: number, fn: () => void): Paced {
  let last = Number.NEGATIVE_INFINITY;
  let waiting: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    waiting = null;
    last = performance.now();
    fn();
  };
  const paced = () => {
    if (waiting !== null) return;
    const left = last + ms - performance.now();
    if (left <= 0) run();
    else waiting = setTimeout(run, left);
  };
  paced.cancel = () => {
    if (waiting !== null) clearTimeout(waiting);
    waiting = null;
  };
  return paced;
}

/**
 * Calls `onChange(true | false)` as `el` comes on screen and leaves it. Where
 * the browser can't tell, it counts as on screen. Returns a stop function.
 */
export function watchOnScreen(el: Element, onChange: (onScreen: boolean) => void): () => void {
  if (typeof IntersectionObserver !== "function") {
    onChange(true);
    return () => {};
  }
  // The margin has a panel up to date just before it scrolls into view.
  const io = new IntersectionObserver(
    (entries) => onChange(entries[entries.length - 1].isIntersecting),
    { rootMargin: "120px 0px" },
  );
  io.observe(el);
  return () => io.disconnect();
}
