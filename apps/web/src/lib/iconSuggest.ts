import { seedItems } from '@grocry/shared';
import { iconGroups } from './iconCatalogue.js';
import { defaultIcon } from './itemIcons.js';

const singular = (word: string) =>
  word.length > 4 && word.endsWith('ies')
    ? `${word.slice(0, -3)}y`
    : /(oes|ches|shes|sses|xes)$/.test(word)
      ? word.slice(0, -2)
      : word.length > 3 && /[^s]s$/.test(word)
        ? word.slice(0, -1)
        : word;

const words = (text: string) =>
  (
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? []
  ).map(singular);

interface Phrase {
  words: string[];
  code: string;
}

/** Icon names and keywords first, then titles of seed items that have an icon. */
const phrases: readonly Phrase[] = [
  ...iconGroups.flatMap((g) =>
    g.icons.flatMap((i) => [i.name, ...i.keywords].map((text) => ({ text, code: i.code }))),
  ),
  ...seedItems.flatMap((s) => {
    const code = defaultIcon(s.id);
    return code ? [{ text: s.title, code }] : [];
  }),
].map(({ text, code }) => ({ words: words(text), code }));

export interface IconSuggestions {
  /** Best first. */
  codes: string[];
  /** Safe to apply without asking: matches the end of the name, which says what the item is. */
  best: string | undefined;
}

/** Icons matching an item name, ignoring case, accents and simple plurals. */
export function suggestIcons(title: string, limit = 6): IconSuggestions {
  const name = words(title);
  const last = name.at(-1);
  if (!last) return { codes: [], best: undefined };

  const matches: { code: string; score: number; atEnd: boolean }[] = [];
  for (const phrase of phrases) {
    const length = phrase.words.length;
    for (let start = name.length - length; start >= 0; start--) {
      if (!phrase.words.every((w, i) => name[start + i] === w)) continue;
      const atEnd = start + length === name.length;
      matches.push({ code: phrase.code, atEnd, score: (atEnd ? 1000 : 100) + length * 10 + start });
      break;
    }
    // Still typing: "ban" suggests the banana.
    if (last.length >= 3 && phrase.words[0] !== last && phrase.words[0]!.startsWith(last)) {
      matches.push({ code: phrase.code, atEnd: false, score: 1 });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return {
    codes: [...new Set(matches.map((m) => m.code))].slice(0, limit),
    best: matches[0]?.atEnd ? matches[0].code : undefined,
  };
}
