/**
 * A small takeaway or café: kotas, burgers, chips and drinks made to order at one counter.
 *
 * Built on what a spaza's kitchen already has (recipes that take ingredients off stock on every
 * sale, portions, the kota builds and kitchen questions), plus the restaurant routine around it:
 * every count saved as a stock take (variance and food cost %), a waste log, and counting area by
 * area. Aimed at takeaways first; a sit-down restaurant also needs tables and tabs, which is a
 * POS and out of scope ("StockEvo for small restaurants", 23 Nov 2026).
 *
 * Every number is a starting default to be checked with the first test shop.
 */
import { buildStarterCatalogue, KOTA_BUILDS, PACKS, type StarterPack, type StarterSelection, type Template } from '../data/starterPacks'
import { FAMILIES } from '../data/types'
import type { Bundle } from '.'
import { withCapabilities } from './capabilities'

const ingredient = (t: Omit<Template, 'price' | 'sellable'>): Template => ({ ...t, price: 0, sellable: false })

/** Raw ingredients for what a takeaway makes beyond kotas: burgers, chicken, chips. */
const KITCHEN: Template[] = [
  ingredient({ id: 'kitchen-chicken', name: 'Chicken pieces', detail: 'Frozen, portioned', category: 'meat', unit: 'kg', unitPlural: 'kg', packSize: 10, packLabel: 'box of 10' }),
  ingredient({ id: 'kitchen-patty', name: 'Beef patties', detail: 'Frozen, 100 g', category: 'meat', unit: 'patty', unitPlural: 'patties', packSize: 24, packLabel: 'box of 24' }),
  ingredient({ id: 'kitchen-roll', name: 'Burger rolls', detail: 'Sesame', category: 'bakery', unit: 'roll', unitPlural: 'rolls', packSize: 6, packLabel: 'pack of 6' }),
  ingredient({ id: 'kitchen-oil', name: 'Frying oil', detail: 'For the fryer', category: 'pantry', unit: 'L', unitPlural: 'L', packSize: 20, packLabel: 'drum of 20' }),
  ingredient({ id: 'kitchen-sauce', name: 'Tomato sauce', detail: 'Catering bottle', category: 'pantry', unit: 'L', unitPlural: 'L', packSize: 5, packLabel: 'bottle of 5' }),
  ingredient({ id: 'kitchen-lettuce', name: 'Lettuce', detail: 'Whole heads', category: 'produce', unit: 'head', unitPlural: 'heads', packSize: 1, packLabel: 'single head' }),
  ingredient({ id: 'kitchen-tomato', name: 'Tomatoes', detail: 'Loose', category: 'produce', unit: 'kg', unitPlural: 'kg', packSize: 1, packLabel: 'single kg' }),
  ingredient({ id: 'kitchen-onion', name: 'Onions', detail: 'Pocket', category: 'produce', unit: 'kg', unitPlural: 'kg', packSize: 10, packLabel: 'bag of 10' }),
]

/** What every order goes out in. An ingredient like any other, so a recipe can take one per meal. */
const PACKAGING: Template[] = [
  ingredient({ id: 'pack-box', name: 'Takeaway boxes', detail: 'Clamshell', category: 'packaging', unit: 'box', unitPlural: 'boxes', packSize: 100, packLabel: 'sleeve of 100' }),
  ingredient({ id: 'pack-serviette', name: 'Serviettes', detail: 'Paper', category: 'packaging', unit: 'serviette', unitPlural: 'serviettes', packSize: 500, packLabel: 'pack of 500' }),
  ingredient({ id: 'pack-bag', name: 'Carry bags', detail: 'Plastic', category: 'packaging', unit: 'bag', unitPlural: 'bags', packSize: 100, packLabel: 'bundle of 100' }),
  ingredient({ id: 'pack-cup', name: 'Sauce cups', detail: 'With lids', category: 'packaging', unit: 'cup', unitPlural: 'cups', packSize: 100, packLabel: 'sleeve of 100' }),
]

const spazaPack = (key: string) => PACKS.find((p) => p.key === key)!

export const RESTAURANT_PACKS: StarterPack[] = [
  // The kota step and kitchen questions come with it, as for a spaza
  spazaPack('kotas'),
  { key: 'kitchen', label: 'Kitchen', blurb: 'Chicken, patties, rolls, oil, veg', icon: 'kitchen', products: KITCHEN },
  spazaPack('drinks'),
  { key: 'packaging', label: 'Packaging', blurb: 'Boxes, serviettes, bags, cups', icon: 'takeout_dining', products: PACKAGING },
]

/** Where the kota ingredients live, where their category alone would put them in the wrong place. */
const AREA_BY_TEMPLATE: Record<string, string> = {
  polony: 'Fridge',
  'cheese-slice': 'Fridge',
  'egg-single': 'Fridge',
  atchar: 'Fridge',
  russian: 'Freezer',
  vienna: 'Freezer',
  fries: 'Freezer',
  'kitchen-onion': 'Dry store',
}

/** The starter catalogue, each item in its storage area. The kota loaf is cut, not sold whole. */
export function restaurantCatalogue(sel: StarterSelection) {
  return buildStarterCatalogue(sel, RESTAURANT_PACKS).map((p) => {
    const area = p.template ? AREA_BY_TEMPLATE[p.template] : undefined
    return {
      ...p,
      ...(area ? { area } : {}),
      ...(p.template === 'bread' ? { sellable: false } : {}),
    }
  })
}

export const restaurant: Bundle = {
  key: 'restaurant',
  label: 'Takeaway and café',
  blurb: 'Kotas, burgers, chips and drinks, made to order',
  icon: 'restaurant',
  categories: [
    { key: 'hot', label: 'Made to order', icon: 'lunch_dining' },
    { key: 'meat', label: 'Meat & chicken', icon: 'set_meal' },
    { key: 'dairy', label: 'Dairy & eggs', icon: 'egg' },
    { key: 'produce', label: 'Fruit & veg', icon: 'nutrition' },
    { key: 'bakery', label: 'Bread & rolls', icon: 'bakery_dining' },
    { key: 'pantry', label: 'Dry store', icon: 'grain' },
    { key: 'ingredients', label: 'Other ingredients', icon: 'kitchen' },
    { key: 'beverages', label: 'Drinks', icon: 'local_bar' },
    { key: 'packaging', label: 'Packaging', icon: 'takeout_dining' },
    { key: 'other', label: 'Other', icon: 'sell' },
  ],
  families: FAMILIES.filter((f) => f.key === 'colddrink'),
  packs: RESTAURANT_PACKS,
  kotaBuilds: KOTA_BUILDS,
  catalogue: restaurantCatalogue,
  commonBrands: () => [],
  ...withCapabilities(['recipes', 'stockTakes', 'waste', 'storageAreas']),
  // Fresh food is bought two or three times a week, not for a whole week: a guess, to check
  stock: { lowDays: 2, restockDays: 4 },
  areas: [
    { name: 'Fridge', categories: ['dairy', 'produce'] },
    { name: 'Freezer', categories: ['meat'] },
    { name: 'Dry store', categories: ['pantry', 'bakery', 'ingredients'] },
    { name: 'Drinks fridge', categories: ['beverages'] },
    { name: 'Counter', categories: ['packaging', 'other'] },
  ],
}
