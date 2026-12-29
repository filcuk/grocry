/**
 * Inline style for the `.tinted` class: one colour, or two for a gradient.
 * Colours come from trusted seed data (hex), never from user input.
 */
export function tint(colors: readonly string[]): string | undefined {
  const [first, second] = colors;
  if (!first) return undefined;
  return `--c1: ${first}; --c2: ${second ?? first}`;
}
