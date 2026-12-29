import type { RouteId } from '$app/types';

/**
 * Where each screen is, from left to right, as if they were all parts of one
 * stage. The shopping list is the front. Checked-off items leave it to the right,
 * where the completed screen is, and shared lists are beyond it. The catalogue is on the left, and the item form
 * further out. The catalogue levels are in order, but only their contents move.
 */
const positions: Readonly<Record<RouteId, number>> = {
  '/items/new': -4,
  '/items/[id]': -4,
  '/add/[category]/[sub]': -3,
  '/add/[category]': -2,
  '/add': -1,
  '/': 0,
  '/completed': 1,
  '/shares': 2,
};

/** Which way things move on the screen. */
export type Move = 'left' | 'right' | 'up' | 'down';

/**
 * How to move from one screen to another; null if they are in the same place.
 * Within the catalogue, contents move up when going a level deeper and down when
 * going back. Other screens move sideways, opposite to where the next one is.
 * The stage is round: between the catalogue and the completed screen the way leads
 * around the back, not across the shopping list.
 */
export function stageMove(
  from: RouteId | null | undefined,
  to: RouteId | null | undefined,
): Move | null {
  if (!from || !to) return null;
  const start = positions[from];
  const end = positions[to];
  if (start === end) return null;

  if (from.startsWith('/add') && to.startsWith('/add')) return end < start ? 'up' : 'down';

  const across = start * end < 0;
  return end > start !== across ? 'left' : 'right';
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
export function slideScreens(move: Move): () => void {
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
    if (move === 'up' || move === 'down') slideContents(copy, next, move === 'down' ? 1 : -1);
    else slideSideways(copy, next, move === 'right' ? 1 : -1);
    const leaving = copy.getAnimations({ subtree: true }).map((animation) => animation.finished);
    void Promise.allSettled(leaving).then(() => copy.remove());
  };
}

function slideSideways(copy: HTMLElement, next: HTMLElement, sign: 1 | -1) {
  next.animate({ transform: [`translateX(${sign * -100}vw)`, 'none'] }, SLIDE);
  copy.animate({ transform: ['none', `translateX(${sign * 100}vw)`] }, SLIDE);
}

/** Moves everything below the breadcrumb, which stays put and just shows the new level. */
function slideContents(copy: HTMLElement, next: HTMLElement, sign: 1 | -1) {
  const crumbs = next.querySelector(':scope > nav');
  const edge = Math.max(0, crumbs?.getBoundingClientRect().bottom ?? 0);
  const distance = sign * window.innerHeight;

  const slide = (screen: HTMLElement, from: number, to: number) => {
    for (const el of screen.querySelectorAll(':scope > :not(nav)')) {
      const { top, bottom } = el.getBoundingClientRect();
      // Shows only what is in the window when at rest, or the rest of a long level would
      // cover the other one. It must not change on the way: browsers may move the element
      // and update its clip out of step.
      const clipPath = `inset(${edge - top}px -12px ${bottom - window.innerHeight}px)`;
      const transform = [from, to].map((y) => `translateY(${y}px)`);
      el.animate({ transform, clipPath: [clipPath, clipPath] }, SLIDE);
    }
  };
  // The old breadcrumb keeps its space, but only the new one shows.
  const oldCrumbs = copy.querySelector<HTMLElement>(':scope > nav');
  if (oldCrumbs) oldCrumbs.style.visibility = 'hidden';
  slide(next, -distance, 0);
  slide(copy, 0, distance);

  // Contents coming from below must not make the page scrollable, but still need the
  // whole height of the window to be seen in.
  const minHeight = `${window.innerHeight - next.getBoundingClientRect().top - window.scrollY}px`;
  next.animate({ overflow: ['clip', 'clip'], minHeight: [minHeight, minHeight] }, SLIDE);
}
