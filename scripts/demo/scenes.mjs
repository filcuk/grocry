// The demo's storyboard. Edit this file when features or labels change, then run `pnpm demo`.
//
// Elements are found by role and accessible name, as a screen reader would. A string must
// match the whole name; use a regular expression if the name varies (e.g. has a count).
// If something can't be found the recording fails, so a stale demo is never saved.
//
// `a` is the left phone (light), `b` the right one (dark). Both share one list.

/** Runs before the recording starts. */
export async function prepare({ a, b }) {
  await a.open('/add/fruit-veg/fruit');
  await a.tap('button', 'Bananas');
  await a.open('/add/bakery/bread');
  await a.tap('button', 'Sourdough');
  await a.open('/');
  await b.see('button', 'Check off Bananas');
  await b.see('button', 'Check off Sourdough');
}

export const scenes = [
  {
    caption: 'Add items with a tap',
    async run({ a, b, pause }) {
      await pause(700);
      await a.tap('link', 'Add');
      await a.tap('link', 'Dairy & Eggs');
      await a.tap('link', 'Milk');
      await a.tap('button', /^Whole milk/);
      await a.tap('button', /^Oat drink/);
      await b.see('button', 'Check off Oat drink');
      await pause(400);
    },
  },
  {
    caption: 'Search, or create your own',
    async run({ a, b, pause }) {
      await a.tap('link', 'All categories');
      await a.tap('searchbox', 'Search items');
      await a.type('Mango');
      await a.tap('link', /^Create “Mango”/);
      await pause(500);
      await a.tap('button', 'Create and add to list');
      await b.see('button', 'Check off Mango');
      await pause(400);
    },
  },
  {
    caption: 'Just this once? Add a one-off',
    async run({ a, b, pause }) {
      await a.tap('link', 'All categories');
      await a.tap('button', /^One off/);
      await a.type('Birthday candles');
      await a.tap('button', 'Add');
      await b.see('button', 'Check off Birthday candles');
      await a.tap('link', 'Done');
      await pause(400);
    },
  },
  {
    caption: 'Check off, with time to undo',
    async run({ b, pause }) {
      await b.tap('button', 'Check off Bananas');
      await b.tap('button', 'Check off Sourdough');
      await pause(500);
      await b.tap('button', 'Undo: put Sourdough back');
      await pause(500);
    },
  },
  {
    caption: 'Works offline, syncs later',
    async run({ a, b, pause }) {
      await b.goOffline();
      await pause(600);
      await b.tap('button', 'Check off Whole milk');
      await pause(1300);
      await b.goOnline();
      await a.gone('button', 'Check off Whole milk');
      await pause(700);
    },
  },
  {
    caption: 'Bring back past items',
    async run({ a, b, pause }) {
      await a.tap('link', /^Completed/);
      await a.tap('button', 'Add Bananas back to the list');
      await pause(300);
      await a.tap('link', 'Done');
      await b.see('button', 'Check off Bananas');
      await pause(2200); // The last part fades back to the start.
    },
  },
];
