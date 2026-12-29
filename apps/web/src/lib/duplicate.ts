import type { CatalogueItem } from '@grocry/shared';
import { defaultIcon } from './itemIcons.js';

const SUFFIX = ' (copy)';
const MAX_TITLE = 100;

/** Form values for a copy of an item. The suffix keeps the two apart if the name isn't changed. */
export function duplicateOf(item: CatalogueItem) {
  return {
    title: item.title.slice(0, MAX_TITLE - SUFFIX.length).trimEnd() + SUFFIX,
    hint: item.hint,
    path: [item.path[0], item.path[1]] as [string, string],
    colors: [...item.colors],
    // A copy has a new id, so a built-in default must be copied explicitly.
    icon: item.icon ?? defaultIcon(item.id) ?? '',
  };
}
