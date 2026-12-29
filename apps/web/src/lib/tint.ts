/**
 * Inline style for the `.tinted` class: one colour, or two for a gradient.
 * Colours are hex values from the seed or from validated events.
 */
export function tint(colors: readonly string[]): string | undefined {
  const [first, second] = colors;
  if (!first) return undefined;
  return `--c1: ${first}; --c2: ${second ?? first}`;
}
