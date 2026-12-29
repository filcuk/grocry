export interface Swatch {
  name: string;
  hex: string;
}

const swatch = (name: string, hex: string): Swatch => ({ name, hex });

/** Colours offered by the picker, by hue and then light to dark. Includes every seed colour. */
export const palette: readonly Swatch[] = [
  swatch('Blush', '#f6c6c0'),
  swatch('Dusty pink', '#e8a3a0'),
  swatch('Salmon', '#f08a6c'),
  swatch('Coral', '#e8625a'),
  swatch('Red', '#d93a2b'),
  swatch('Crimson', '#b3261e'),
  swatch('Burgundy', '#8e1f2a'),
  swatch('Pale pink', '#f9d3df'),
  swatch('Pink', '#f29bb2'),
  swatch('Hot pink', '#e0588a'),
  swatch('Raspberry', '#b0305f'),
  swatch('Orchid', '#c77fc4'),
  swatch('Plum', '#5a2a5c'),
  swatch('Pale lilac', '#e2d8f5'),
  swatch('Lavender', '#b9a3e3'),
  swatch('Violet', '#9370c9'),
  swatch('Purple', '#6b3fa0'),
  swatch('Indigo', '#3f2468'),
  swatch('Peach', '#fbd9b5'),
  swatch('Apricot', '#f5a65b'),
  swatch('Orange', '#f08a24'),
  swatch('Burnt orange', '#c25a14'),
  swatch('Pale yellow', '#faf0a8'),
  swatch('Lemon', '#f5e04a'),
  swatch('Yellow', '#f2c230'),
  swatch('Gold', '#d8a531'),
  swatch('Mustard', '#a67c1a'),
  swatch('Pale green', '#cfe8b0'),
  swatch('Lime', '#9ccf5a'),
  swatch('Grass green', '#6fb54a'),
  swatch('Green', '#3f9a3f'),
  swatch('Emerald', '#1f7a4d'),
  swatch('Dark green', '#2f5d34'),
  swatch('Olive', '#7d8a3a'),
  swatch('Mint', '#8fd9b6'),
  swatch('Pale teal', '#b5e3de'),
  swatch('Turquoise', '#5cc2b8'),
  swatch('Teal', '#2a9d8f'),
  swatch('Dark teal', '#17605a'),
  swatch('Pale blue', '#cfe3f7'),
  swatch('Sky blue', '#8cc4ea'),
  swatch('Azure', '#5b9fe6'),
  swatch('Blue', '#3b7dd8'),
  swatch('Royal blue', '#1f55a5'),
  swatch('Navy', '#22406e'),
  swatch('Cream', '#efe3c2'),
  swatch('Beige', '#e6d3b3'),
  swatch('Sand', '#d9b98a'),
  swatch('Tan', '#c79a63'),
  swatch('Brown', '#8a5a33'),
  swatch('Dark brown', '#4e2f1c'),
  swatch('Off-white', '#f4f1ea'),
  swatch('Silver', '#c0c4c8'),
  swatch('Grey', '#9a9a96'),
  swatch('Dark grey', '#5c5c58'),
  swatch('Black', '#2b2b2b'),
];

export function colorName(hex: string): string {
  return palette.find((s) => s.hex === hex)?.name ?? hex;
}
