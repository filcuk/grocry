import type { AnimationConfig } from 'svelte/animate';
import { cubicOut } from 'svelte/easing';

/**
 * Moves the remaining rows of a list whose rows slide out. Rows moving up are
 * filling a gap, so they wait until the leaving row is gone (`duration` is also
 * its slide time). Rows moving down make room for a new one, which is already
 * there: no wait.
 *
 * Unlike Svelte's `flip` it never scales: a group that loses a row gets shorter,
 * and scaling it back to its old height would distort the rows inside.
 */
export function closeGap(
  _node: Element,
  { from, to }: { from: DOMRect; to: DOMRect },
  { duration }: { duration: number },
): AnimationConfig {
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  if (dx === 0 && dy === 0) return { duration: 0 };
  return {
    delay: dy > 0 ? duration : 0,
    duration,
    easing: cubicOut,
    css: (_t, u) => `transform: translate(${u * dx}px, ${u * dy}px)`,
  };
}
