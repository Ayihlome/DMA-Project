export type CategoryKey =
  | 'bakery' | 'dairy' | 'pantry' | 'hot' | 'beverages' | 'ingredients' | 'other'
  // fabric shop
  | 'fabric' | 'lining' | 'notions' | 'trims' | 'offcuts'
  // takeaway / small restaurant
  | 'meat' | 'produce' | 'packaging'

/** The kind of business, which picks its bundle (src/bundles). */
export type BusinessKey = 'spaza' | 'fabric' | 'restaurant'

export type RecipeLine = { productId: string; qty: number }

/** "1 potato = 5 chips": `{ name: 'chip', plural: 'chips', perUnit: 5 }`. */
export type Portion = { name: string; plural: string; perUnit: number }

export type Product = {
  id: string
  name: string
  detail: string
  category: CategoryKey
  icon: string
  /** Default catalogue photo; the owner can override it per device. */
  image?: string
  sellable: boolean
  /** Selling price (sellable products only). */
  price: number
  /** Average unit cost, used for stock value. */
  cost: number
  unit: string
  unitPlural: string
  /** Quantity on hand. Ignored for composite products (derived from their recipe). */
  stock: number
  packSize: number
  packLabel: string
  composite?: boolean
  /** `null` on a composite product means the recipe has not been configured yet. */
  recipe?: RecipeLine[] | null
  /**
   * Built-in Sell-grid group with its own picker: bread → brand, cold drink →
   * brand → size, airtime → network → amount. Absent = not in one.
   */
  family?: Family
  /**
   * A group the owner names themselves — "Kota", "Burgers", "Menu". Every
   * product with the same name shares one tile on the Sell grid. Mostly for
   * made-to-order food, whose recipe is what deducts the ingredients.
   */
  menu?: string
  /** First picker level: the brand, network or kota name, e.g. "Albany", "Vodacom". */
  variant?: string
  /** Second picker level, cold drinks only: "can", "500ml", "2L". */
  size?: string
  /**
   * Airtime: the amounts on offer. The amount picked at the counter becomes
   * that sale line's price, so one product per network covers every amount.
   */
  priceOptions?: number[]
  /**
   * Sold, but not stock you count — airtime and other vouchers. Never deducted,
   * never shown as low, never in a count or a restock list.
   */
  untracked?: boolean
  /**
   * How the kitchen measures this ingredient, when that is not how it is counted:
   * potatoes are counted whole but served as chips, polony is counted by the kilo
   * but served in slices. `perUnit` portions come out of one stock unit.
   *
   * Recipes are still stored in stock units, so nothing that deducts stock has to
   * know about portions; the menu editor shows and takes portions instead.
   */
  portion?: Portion
  /**
   * How many times this composite has been sold while it had no recipe. Those
   * sales deducted no ingredients, so its ingredient stock is off by that much.
   * Shown to the owner in Count stock; cleared when the item is saved with a recipe.
   */
  soldWithoutRecipe?: number
  /**
   * The starter catalogue item this came from ("kota-special", "fries"). Ids
   * differ per store (the SQLite store gives every product a uuid), so this is
   * how setup answers given later, like the kitchen questions, find it.
   */
  template?: string
  /**
   * Recipe status, shown in Menu and never used in a calculation: false = the
   * app's standard recipe, not checked by the owner yet; true = saved by the
   * owner; absent = no status (made before this existed).
   */
  recipeChecked?: boolean
  /**
   * Barcodes that scan as this product, in the form normalizeBarcode gives
   * (src/data/barcodes.ts). `pack`: the code is on a pack (a crate of 24), so one
   * scan is `packSize` units. One code belongs to one product per shop.
   */
  barcodes?: Barcode[]
  /**
   * 'length': cut and sold by the metre (fabric, trims). The sale line's qty is the length, and
   * `variant` is the material, `size` the colour. Absent = sold by the piece.
   */
  soldBy?: 'each' | 'length'
  /** Length only: the smallest cut in metres (0.5). Below it the counter warns, never refuses. */
  minCut?: number
  /** Length only: what the length pad steps in (0.1 m = one decimal). */
  cutStep?: number
  /** Fabric width in cm, shown on the tile. */
  widthCm?: number
  /**
   * Where it is kept ("Fridge", "Dry store"), for shops whose bundle counts by storage area.
   * Absent = the bundle's default for its category.
   */
  area?: string
}

/** One item in a saved stock take: what the app expected, what was counted, and its cost then. */
export type StockTakeLine = { productId: string; expected: number; counted: number; cost: number }

/**
 * A saved count, kept for the variance and food cost report. `full` = every stock item was
 * counted. Only shops whose bundle has the `stockTakes` capability keep them.
 */
export type StockTake = { id: string; at: number; full: boolean; lines: StockTakeLine[] }

export type WasteReason = 'spoiled' | 'burnt' | 'dropped' | 'returned' | 'expired' | 'staff' | 'comp'

/**
 * Something thrown away, eaten by staff or given free. `lines` is what came off stock (a burnt
 * kota's ingredients, or the item itself), and `value` what that cost.
 */
export type WasteEntry = {
  id: string
  at: number
  productId: string
  qty: number
  reason: WasteReason
  lines: { productId: string; qty: number }[]
  value: number
}

/**
 * "Make offcut": metres moved off a fabric into the Offcuts item. `value` is what those metres
 * cost the shop (metres × the fabric's cost then), which Profit shows as written down.
 */
export type Offcut = { id: string; at: number; fabricId: string; offcutId: string; metres: number; pieces: number; value: number }

export type Barcode = { code: string; pack: boolean }

/** A code sold with "Sell without saving", kept until the owner links or dismisses it. `at` = last sold. */
export type UnlinkedBarcode = { code: string; at: number }

/**
 * The built-in groups. Made-to-order food is deliberately not one of them: a
 * shop may sell kotas, burgers, both, or call it all "Menu", so those groups
 * are named by the owner (`Product.menu`), not by the app.
 */
export type Family = 'bread' | 'airtime' | 'colddrink' | 'fabric' | 'trims'

/**
 * A Sell group's definition. `levels` is how many steps its picker has: bread is brand only (1);
 * cold drink is brand → size, airtime network → amount, fabric material → colour (2).
 */
export type FamilyDef = { key: Family; label: string; icon: string; levels: 1 | 2 }

/** A spaza's Sell groups (src/bundles/spaza.ts). Screens ask `bundleFor(state).families`. */
export const FAMILIES: FamilyDef[] = [
  { key: 'bread', label: 'Bread', icon: 'bakery_dining', levels: 1 },
  { key: 'airtime', label: 'Airtime', icon: 'sell', levels: 2 },
  { key: 'colddrink', label: 'Cold drink', icon: 'local_drink', levels: 2 },
]

export type Supplier = { id: string; name: string; location?: string; contact?: string }

export type SupplierPrice = {
  id: string
  supplierId: string
  productId: string
  unitPrice: number
  minOrder?: number
  updatedAt: number
  history: { at: number; price: number }[]
}

export type SaleLine = {
  productId: string
  qty: number
  price: number
  /** Only for lines with no product behind them — the quick-amount "Other R15". */
  label?: string
}

export type PaymentMethod = 'Cash' | 'Card'

export type Sale = {
  id: string
  at: number
  lines: SaleLine[]
  total: number
  /** Optional: sales saved before payment was recorded don't have it. */
  payment?: PaymentMethod
  /** Cash handed over, when paid in cash. Change = cashGiven - total. */
  cashGiven?: number
}

/**
 * The quick-amount keypad's line. Not a product: it deducts no stock and is
 * skipped wherever a product is looked up.
 */
export const QUICK_AMOUNT_ID = 'quick-amount'

/**
 * The owner's Sell grid, per shop. Lives in the shop state, so it is saved on
 * the phone first and travels in the Supabase backup with everything else.
 *
 * Tile ids: a product id for a single tile, `family:<key>` for a family tile,
 * or QUICK_AMOUNT_ID.
 */
export type SellGridSettings = {
  /** `null` until the owner reorders — the grid then follows best sellers. */
  order: string[] | null
  hidden: string[]
  /**
   * Product id last sold from each group tile, keyed by tile id
   * (`family:bread`, `menu:Burgers`). Shown first in that tile's picker.
   */
  lastUsed: Record<string, string>
  /** Last airtime amount sold per airtime product, so the picker can lead with it. */
  lastAmount?: Record<string, number>
  /** The one-time "Add common brands?" card on Home: answered, so it doesn't come back. */
  brandsOffer?: 'added' | 'dismissed'
}

export type PurchaseStatus = 'planned' | 'in_transit' | 'delivered' | 'cancelled'
export type PurchaseLine = {
  productId: string
  qty: number
  unitPrice: number
  /**
   * The product's cost just before this line was received, so Undo can put it
   * back. Screen state only: it is not saved, and Undo only ever follows a
   * purchase made a moment ago.
   */
  costBefore?: number
}
export type Purchase = {
  id: string
  at: number
  supplierId: string
  payment: 'Cash' | 'EFT' | 'Card'
  status: PurchaseStatus
  lines: PurchaseLine[]
  receivedAt?: number
}

export type SyncOp = {
  id: string
  entity: 'sale' | 'stock' | 'purchase' | 'supplier_price' | 'profile' | 'product'
  op: 'create' | 'update'
  at: number
  status: 'pending' | 'synced'
  retries: number
}

export type Profile = { ownerName: string; storeName: string; role: string; memberSince: number }

export type AppState = {
  version: 1
  /** What kind of shop this is, which picks its bundle. Absent = spaza (every shop before the choice existed). */
  business?: BusinessKey
  products: Product[]
  suppliers: Supplier[]
  prices: SupplierPrice[]
  sales: Sale[]
  purchases: Purchase[]
  /** Supplier the owner chose on the Supply screen, per product. */
  preferred: Record<string, string>
  budget: number
  profile: Profile
  queue: SyncOp[]
  lastSyncedAt: number
  /**
   * When onboarding was finished or skipped.
   *
   * `null` means it has not run yet and the owner goes to the onboarding
   * screen. The field being *absent* means something different: the state was
   * saved before onboarding existed, and `adoptOnboardingFlag` decides what to
   * do with it. The two cases cannot be collapsed — a brand-new account is
   * seeded with demo data, so "has sales" alone would mark it as set up.
   */
  onboardedAt?: number | null
  /**
   * When the owner last saved a stock count. The next count compares the shelf
   * with what the recipes took off since then. Absent = since setup.
   */
  lastCountAt?: number
  /**
   * When the owner last saved a count of only some items, if that was after
   * `lastCountAt`. Those items' stock was reset without moving the shop-wide date,
   * so recipe suggestions are held back until the next full count has been
   * saved. Goes once each item has its own count date (Stage 6).
   */
  partialCountAt?: number
  /** Absent on shops saved before the Sell grid existed; treated as defaults. */
  sellGrid?: SellGridSettings
  /** Day the owner goes shopping, 0 = Sunday … 6 = Saturday. Absent = Thursday. */
  restockDay?: number
  /**
   * Sales taken back with Void. Moved out of `sales` rather than flagged in
   * place, so every total, best-seller order and restock suggestion simply
   * stops counting them — nothing that reads `sales` has to know about voids.
   * Kept here so there's a record of what was voided and when.
   */
  voidedSales?: VoidedSale[]
  /** Scanned codes sold with no product behind them, newest first. Absent = none. */
  unlinkedBarcodes?: UnlinkedBarcode[]
  /** Offcuts made, oldest first (fabric shops). Absent = none. */
  offcuts?: Offcut[]
  /** Saved counts, oldest first (bundles with `stockTakes`). Absent = none. */
  stockTakes?: StockTake[]
  /** The waste log, oldest first (bundles with `waste`). Absent = none. */
  waste?: WasteEntry[]
}

export type VoidedSale = Sale & { voidedAt: number }

/** A spaza's categories (src/bundles/spaza.ts). Screens ask `bundleFor(state).categories`. */
export const CATEGORIES: { key: CategoryKey; label: string; icon: string }[] = [
  { key: 'bakery', label: 'Bakery', icon: 'bakery_dining' },
  { key: 'dairy', label: 'Dairy & Eggs', icon: 'egg' },
  { key: 'pantry', label: 'Pantry & Grains', icon: 'grain' },
  // Kotas, burgers, plates — anything made from ingredients when it's ordered
  { key: 'hot', label: 'Made to order', icon: 'lunch_dining' },
  { key: 'beverages', label: 'Beverages', icon: 'local_bar' },
  { key: 'ingredients', label: 'Ingredients', icon: 'kitchen' },
  // Airtime vouchers and anything else that is sold but is not food
  { key: 'other', label: 'Airtime & Other', icon: 'sell' },
]
