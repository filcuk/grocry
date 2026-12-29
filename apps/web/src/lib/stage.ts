import type { RouteId } from '$app/types';

/**
 * Where each screen is, from left to right, as if they were all parts of one
 * stage. The shopping list is the front. Checked-off items leave it to the right,
 * where the completed screen is. The catalogue is on the left, each level further
 * out, so going back towards the list is always a move to the right.
 */
const positions: Readonly<Record<RouteId, number>> = {
  '/items/new': -4,
  '/items/[id]': -4,
  '/add/[category]/[sub]': -3,
  '/add/[category]': -2,
  '/add': -1,
  '/': 0,
  '/completed': 1,
};

/** 1 for a move to the right, -1 to the left. */
export type Direction = 1 | -1;

/**
 * Which way to move from one screen to another; null if they are in the same place.
 * The stage is round: between the catalogue and the completed screen the way leads
 * around the back, not across the shopping list.
 */
export function stageDirection(
  from: RouteId | null | undefined,
  to: RouteId | null | undefined,
): Direction | null {
  if (!from || !to) return null;
  const start = positions[from];
  const end = positions[to];
  if (start === end) return null;
  const across = start * end < 0;
  return end > start !== across ? 1 : -1;
}

const SLIDE: KeyframeAnimationOptions = { duration: 250, easing: 'ease-out' };

/**
 * Slides from the current screen to the next one. Call it before the screen
 * changes, and the function it returns right after.
 *
 * Only a lifeless copy of the old screen stays behind; the new one is live while
 * it moves, so taps are never held up. That is why this doesn't use the View
 * Transitions API: whatever takes part in one ignores taps until it ends.
 */
export function slideScreens(direction: Direction): () => void {
  document.querySelector('.leaving-screen')?.remove();
  const old = document.querySelector('main');
  if (!old) return () => {};

  const { top, left, width } = old.getBoundingClientRect();
  const copy = old.cloneNode(true) as HTMLElement;
  copy.classList.add('leaving-screen');
  // Also lets taps through to what is behind it.
  copy.inert = true;
  copy.ariaHidden = 'true';
  Object.assign(copy.style, {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
    margin: '0',
  });

  return () => {
    const next = document.querySelector('main');
    if (!next) return;
    // Before the header and button bar, so it passes behind them.
    document.body.prepend(copy);
    next.animate({ transform: [`translateX(${direction * 100}vw)`, 'none'] }, SLIDE);
    const leaving = copy.animate(
      { transform: ['none', `translateX(${direction * -100}vw)`] },
      SLIDE,
    );
    leaving.onfinish = () => copy.remove();
  };
}
