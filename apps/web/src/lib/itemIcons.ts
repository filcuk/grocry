import { findIcon } from './iconCatalogue.js';

/**
 * Default outline icons for seed items, from OpenMoji (CC BY-SA 4.0).
 *
 * Keys are OpenMoji hex codes, matching `static/item-icons/<code>.svg`; values
 * are the seed item IDs that share the icon. Items without a good match are
 * left out on purpose and stay text-only. Users can override the default.
 */
export const iconItems: Readonly<Record<string, readonly string[]>> = {
  // Fruit & veg
  '1F34E': ['fruit-veg.fruit.apples'],
  '1F34C': ['fruit-veg.fruit.bananas'],
  '1F34A': ['fruit-veg.fruit.oranges', 'fruit-veg.fruit.easy-peelers'],
  '1F347': ['fruit-veg.fruit.grapes', 'snacks.cereal-bars.raisins'],
  '1F353': ['fruit-veg.fruit.strawberries'],
  '1FAD0': ['fruit-veg.fruit.blueberries', 'frozen.ice-desserts.frozen-berries'],
  '1F34B': ['fruit-veg.fruit.lemons'],
  E0C0: ['fruit-veg.fruit.limes'],
  '1F350': ['fruit-veg.fruit.pears'],
  '1F951': ['fruit-veg.fruit.avocados', 'chilled.dips-sides.guacamole'],
  '1F351': ['tins-jars.tinned-fruit.tinned-peaches'],
  '1F34D': ['tins-jars.tinned-fruit.pineapple'],
  '1F954': ['fruit-veg.vegetables.potatoes', 'frozen.frozen-veg.roast-potatoes'],
  '1F360': ['fruit-veg.vegetables.sweet-potatoes'],
  '1F9C5': ['fruit-veg.vegetables.onions', 'fruit-veg.vegetables.red-onions'],
  '1F9C4': ['fruit-veg.vegetables.garlic'],
  '1F955': ['fruit-veg.vegetables.carrots', 'frozen.frozen-veg.mixed-veg'],
  '1F966': ['fruit-veg.vegetables.broccoli'],
  '1F346': ['fruit-veg.vegetables.aubergine'],
  '1FAD1': ['fruit-veg.vegetables.peppers'],
  '1F344': ['fruit-veg.vegetables.mushrooms'],
  '1FADC': ['fruit-veg.vegetables.swede'],
  '1FADB': ['fruit-veg.vegetables.green-beans', 'frozen.frozen-veg.peas'],
  '1F957': ['fruit-veg.salad.salad-bag'],
  '1F345': [
    'fruit-veg.salad.tomatoes',
    'fruit-veg.salad.cherry-tomatoes',
    'tins-jars.tinned-veg.chopped-tomatoes',
    'tins-jars.cooking-sauces.passata',
    'tins-jars.cooking-sauces.tomato-puree',
  ],
  '1F952': ['fruit-veg.salad.cucumber'],
  '1F33F': [
    'fruit-veg.herbs.coriander',
    'fruit-veg.herbs.parsley',
    'fruit-veg.herbs.basil',
    'fruit-veg.herbs.mint',
    'cupboard.oils-spices.mixed-herbs',
  ],
  '1FADA': ['fruit-veg.herbs.ginger'],
  '1F336': ['fruit-veg.herbs.chillies', 'cupboard.world.sweet-chilli'],
  '1F33D': ['frozen.frozen-veg.sweetcorn', 'tins-jars.tinned-veg.tinned-sweetcorn'],
  '1FAD8': [
    'tins-jars.tinned-veg.baked-beans',
    'tins-jars.tinned-veg.kidney-beans',
    'tins-jars.tinned-veg.butter-beans',
  ],
  '1FAD2': ['chilled.dips-sides.olives', 'cupboard.oils-spices.olive-oil'],

  // Bakery
  '1F35E': ['bakery.bread.white-loaf', 'bakery.bread.brown-loaf', 'bakery.bread.seeded-loaf'],
  E0CA: ['bakery.bread.sourdough'],
  '1F956': ['bakery.bread.baguette'],
  '1FAD3': ['bakery.rolls-wraps.pitta', 'bakery.rolls-wraps.wraps', 'bakery.rolls-wraps.naan'],
  '1F96F': ['bakery.rolls-wraps.bagels'],
  '1F950': ['bakery.breakfast.croissants'],
  '1F369': ['bakery.pastry.doughnuts'],
  '1F36A': ['bakery.pastry.cookies', 'snacks.biscuits.chocolate-biscuits'],
  '1F9C1': ['bakery.pastry.muffins'],

  // Meat & fish
  '1F357': [
    'meat-fish.chicken.chicken-breasts',
    'meat-fish.chicken.chicken-thighs',
    'meat-fish.chicken.whole-chicken',
  ],
  '1F969': [
    'meat-fish.beef-lamb.steak',
    'meat-fish.beef-lamb.stewing-beef',
    'meat-fish.beef-lamb.lamb-chops',
    'meat-fish.pork.pork-chops',
  ],
  '1F356': ['meat-fish.pork.gammon'],
  '1F953': ['meat-fish.pork.bacon'],
  '1F41F': [
    'meat-fish.fish.salmon',
    'meat-fish.fish.cod',
    'meat-fish.fish.haddock',
    'meat-fish.fish.mackerel',
    'frozen.frozen-meat-fish.breaded-fish',
    'tins-jars.tinned-fish-meat.tuna',
    'tins-jars.tinned-fish-meat.sardines',
    'tins-jars.tinned-fish-meat.mackerel-tin',
  ],
  '1F990': ['meat-fish.fish.prawns', 'frozen.frozen-meat-fish.frozen-prawns'],

  // Dairy & eggs
  '1F95B': [
    'dairy-eggs.milk.semi-skimmed',
    'dairy-eggs.milk.whole-milk',
    'dairy-eggs.milk.skimmed',
    'dairy-eggs.milk.oat-drink',
  ],
  '1F9C0': [
    'dairy-eggs.cheese.cheddar',
    'dairy-eggs.cheese.mozzarella',
    'dairy-eggs.cheese.parmesan',
    'dairy-eggs.cheese.feta',
    'dairy-eggs.cheese.halloumi',
    'dairy-eggs.cheese.soft-cheese',
    'dairy-eggs.cheese.grated-cheese',
  ],
  '1F9C8': ['dairy-eggs.butter-eggs.butter', 'dairy-eggs.butter-eggs.spread'],
  '1F95A': ['dairy-eggs.butter-eggs.eggs'],

  // Meals
  '1F355': ['chilled.ready-meals.fresh-pizza', 'frozen.frozen-meals.frozen-pizza'],
  '1F372': [
    'chilled.ready-meals.fresh-soup',
    'tins-jars.soups.tomato-soup',
    'tins-jars.soups.chicken-soup',
    'tins-jars.soups.vegetable-soup',
  ],
  '1F96A': ['chilled.ready-meals.sandwiches'],
  '1F35F': ['frozen.frozen-veg.chips'],
  '1F354': ['frozen.frozen-meat-fish.burgers', 'bakery.rolls-wraps.burger-buns'],
  '1F35D': [
    'chilled.fresh-pasta.fresh-pasta',
    'cupboard.pasta-rice.spaghetti',
    'cupboard.pasta-rice.pasta',
    'tins-jars.cooking-sauces.pasta-sauce',
  ],
  '1F35C': ['cupboard.pasta-rice.noodles'],
  '1F35A': ['cupboard.pasta-rice.rice', 'cupboard.pasta-rice.risotto-rice'],
  '1F35B': ['tins-jars.cooking-sauces.curry-sauce', 'cupboard.world.curry-paste'],
  '1F32F': ['cupboard.world.tortillas-kit'],
  '1F963': [
    'cupboard.cereals.cereal',
    'cupboard.cereals.porridge-oats',
    'cupboard.cereals.muesli',
    'cupboard.cereals.granola',
  ],

  // Tins, jars & cupboard
  '1F96B': ['tins-jars.tinned-fish-meat.corned-beef'],
  '1F965': ['tins-jars.cooking-sauces.coconut-milk'],
  '1F36E': ['tins-jars.tinned-fruit.custard'],
  '1FAD9': [
    'tins-jars.cooking-sauces.pesto',
    'cupboard.spreads.jam',
    'cupboard.spreads.marmalade',
    'cupboard.spreads.chocolate-spread',
    'cupboard.spreads.yeast-extract',
    'cupboard.condiments.mustard',
    'cupboard.world.salsa',
  ],
  '1F36F': ['cupboard.spreads.honey'],
  '1F95C': ['cupboard.spreads.peanut-butter', 'snacks.crisps.nuts'],
  '1F33E': ['cupboard.baking.plain-flour', 'cupboard.baking.self-raising-flour'],
  E0CB: ['cupboard.oils-spices.vinegar'],

  // Snacks
  '1F37F': ['snacks.crisps.popcorn'],
  '1F36B': ['snacks.chocolate-sweets.chocolate-bar'],
  '1F36C': ['snacks.chocolate-sweets.sharing-bag'],
  '1F368': ['frozen.ice-desserts.ice-cream'],
  '1F9CA': ['frozen.ice-desserts.ice'],

  // Drinks
  '1FAD6': ['drinks.tea-coffee.tea-bags'],
  '1F375': ['drinks.tea-coffee.herbal-tea'],
  '2615': ['drinks.tea-coffee.instant-coffee', 'drinks.tea-coffee.hot-chocolate'],
  E0C6: ['drinks.tea-coffee.ground-coffee', 'drinks.tea-coffee.coffee-beans'],
  '1F9C3': ['drinks.juice.orange-juice', 'drinks.juice.apple-juice'],
  '1F964': ['drinks.juice.smoothie', 'drinks.soft-drinks.cola', 'drinks.soft-drinks.lemonade'],
  E0CC: [
    'drinks.soft-drinks.tonic',
    'drinks.soft-drinks.sparkling-water',
    'drinks.soft-drinks.still-water',
  ],
  '1F37A': [
    'alcohol.beer-cider.lager',
    'alcohol.beer-cider.ale',
    'alcohol.beer-cider.cider',
    'alcohol.beer-cider.alcohol-free-beer',
  ],
  '1F377': ['alcohol.wine.red-wine', 'alcohol.wine.white-wine', 'alcohol.wine.rose-wine'],
  '1F37E': ['alcohol.wine.sparkling-wine'],
  '1F378': ['alcohol.spirits.gin', 'alcohol.spirits.vodka'],
  '1F943': ['alcohol.spirits.whisky', 'alcohol.spirits.rum'],

  // Household
  '1F9FD': ['household.cleaning.sponges'],
  E0B1: ['household.cleaning.surface-spray'],
  '1F5D1': ['household.cleaning.bin-bags'],
  E1CF: ['household.laundry.washing-liquid', 'household.laundry.washing-capsules'],
  '1F9FB': ['household.paper.toilet-roll', 'household.paper.kitchen-roll'],
  '1F50B': ['household.home-misc.batteries'],
  '1F4A1': ['household.home-misc.light-bulbs'],

  // Health, baby & pets
  '1F6BF': ['health-beauty.bath-shower.shower-gel'],
  '1F9FC': ['health-beauty.bath-shower.soap'],
  '1F6C1': ['health-beauty.bath-shower.bubble-bath', 'baby.baby-toiletries.baby-bath'],
  '1F9F4': [
    'health-beauty.hair.shampoo',
    'health-beauty.hair.conditioner',
    'health-beauty.personal-care.sun-cream',
    'baby.baby-toiletries.baby-lotion',
  ],
  '1FAA5': ['health-beauty.dental.toothbrushes'],
  '1FA92': ['health-beauty.personal-care.razors'],
  '1F48A': [
    'health-beauty.medicine.paracetamol',
    'health-beauty.medicine.ibuprofen',
    'health-beauty.medicine.vitamins',
  ],
  '1FA79': ['health-beauty.medicine.plasters'],
  '1F37C': ['baby.baby-food.baby-milk'],
  '1F431': ['pets.cat.cat-food-wet', 'pets.cat.cat-food-dry', 'pets.cat.cat-treats'],
  '1F436': ['pets.dog.dog-food-wet', 'pets.dog.dog-food-dry', 'pets.dog.dog-treats'],
};

const iconByItem: ReadonlyMap<string, string> = new Map(
  Object.entries(iconItems).flatMap(([icon, ids]) => ids.map((id) => [id, icon] as const)),
);

/** Default icon of a seed item. */
export function defaultIcon(itemId: string): string | undefined {
  return iconByItem.get(itemId);
}

/**
 * Icon to show for an item: the user's choice, else the default. Undefined when
 * there is none, or when a newer version chose an icon this one doesn't have.
 */
export function itemIcon(item: { id: string; icon?: string }): string | undefined {
  const code = item.icon ?? defaultIcon(item.id);
  return code && findIcon(code) ? code : undefined;
}
