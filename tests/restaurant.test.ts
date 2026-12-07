/**
 * The takeaway / small restaurant bundle: its catalogue, counting by area in packs plus loose,
 * saved stock takes with the period report, and the waste log.
 */
// Loaded first on purpose: the starter packs once came in half-built when nothing else had
// loaded the bundles yet (starterPacks → inventory → bundles → starterPacks)
import { PACKS } from '../src/data/starterPacks'
import { describe, expect, it, vi } from 'vitest'
import { bundleFor } from '../src/bundles'
import { countFromParts, countSections, NO_AREA, previousTake, splitCount, stockTakeReport } from '../src/bundles/capabilities/stockTakes'
import { WASTE_REASONS, wasteTotals } from '../src/bundles/capabilities/waste'
import { restaurantCatalogue } from '../src/bundles/restaurant'
import { logWaste, recordSale, setStockCounts, undoWaste } from '../src/data/actions'
import { recipeSuggestions } from '../src/data/recipeCheck'
import { productMeta } from '../src/data/sqlitePersist'
import type { AppState, Product } from '../src/data/types'
import { createLoadShopUseCase } from '../src/backend/useCases/loadShop'
import { createSaveStockTakesUseCase, createSaveWasteUseCase } from '../src/backend/useCases/settings'

// Hoisted above the imports by vitest.
// settings.js reads its keys from the repo module, which opens the native database
vi.mock('../src/backend/Repositories/DeviceSettingsRepo', () => ({
  SETTINGS_KEYS: { stockTakes: 'stockTakes', waste: 'waste' },
  DEFAULT_SELL_GRID: {},
}))

const NOW = Date.UTC(2026, 10, 24, 22)
const DAY = 86_400_000
const takeaway = bundleFor({ business: 'restaurant' })

function shop(products: Product[], extra: Partial<AppState> = {}): AppState {
  return {
    version: 1, business: 'restaurant', products, suppliers: [], prices: [], sales: [], purchases: [], preferred: {}, budget: 0,
    profile: { ownerName: 'T', storeName: 'T', role: 'Owner', memberSince: 0 }, queue: [], lastSyncedAt: 0, onboardedAt: 0,
    ...extra,
  }
}

const item = (id: string, extra: Partial<Product> = {}): Product => ({
  id, name: id, detail: '', category: 'ingredients', icon: 'kitchen', sellable: false, price: 0, cost: 1,
  unit: 'slice', unitPlural: 'slices', stock: 0, packSize: 1, packLabel: 'single', ...extra,
})

// A cheese kota: 2 slices of cheese and a quarter loaf
const cheese = item('cheese', { cost: 1.5, stock: 100, packSize: 24, packLabel: 'pack of 24', category: 'dairy' })
const bread = item('bread', { cost: 18, stock: 10, unit: 'loaf', unitPlural: 'loaves', category: 'bakery' })
const kota = item('kota', {
  sellable: true, price: 25, composite: true, category: 'hot', unit: 'kota', unitPlural: 'kotas', cost: 7.5, menu: 'Kota',
  recipe: [{ productId: 'cheese', qty: 2 }, { productId: 'bread', qty: 0.25 }],
})
const sellKotas = (s: AppState, n: number, at: number) => recordSale(s, [{ productId: 'kota', qty: n }], {}, at).state!

describe('the bundle', () => {
  it('has recipes, stock takes, waste and areas, with fresh-food stock windows', () => {
    expect(['recipes', 'stockTakes', 'waste', 'storageAreas'].every((c) => takeaway.has(c as never))).toBe(true)
    expect(takeaway.stock).toEqual({ lowDays: 2, restockDays: 4 })
    expect(takeaway.areas.map((a) => a.name)).toEqual(['Fridge', 'Freezer', 'Dry store', 'Drinks fridge', 'Counter'])
    // A spaza is unchanged: none of this
    const spaza = bundleFor({})
    expect([spaza.has('stockTakes'), spaza.has('waste'), spaza.areas.length]).toEqual([false, false, 0])
    expect(spaza.packs).toBe(PACKS)
  })

  it('seeds kotas with their recipes, the kitchen and packaging, each item in a storage area', () => {
    const ps = restaurantCatalogue({ packs: ['kotas', 'kitchen', 'drinks', 'packaging'], kotas: ['kota-cheese'] })
    const keys = new Set(takeaway.categories.map((c) => c.key))
    expect(ps.every((p) => keys.has(p.category))).toBe(true)
    expect(ps.find((p) => p.id === 'kota-cheese')).toMatchObject({ composite: true, menu: 'Kota' })
    // The kota loaf is cut, not sold whole
    expect(ps.find((p) => p.id === 'bread')).toMatchObject({ sellable: false })
    expect(ps.find((p) => p.id === 'cheese-slice')?.area).toBe('Fridge')
    const sections = countSections(shop(ps), takeaway.areas)
    expect(sections.map((x) => x.area)).toEqual(['Fridge', 'Freezer', 'Dry store', 'Drinks fridge', 'Counter'])
    expect(sections.find((x) => x.area === 'Freezer')!.items.map((p) => p.name)).toContain('Beef patties')
  })
})

describe('counting', () => {
  it('walks areas in shelf order, then areas the owner named, then items not placed yet', () => {
    const s = shop([
      item('b', { name: 'Butter', category: 'dairy' }),
      item('a', { name: 'Apples', category: 'produce' }),
      item('x', { name: 'Gas', category: 'other', area: 'Back yard' }),
      item('y', { name: 'Mystery', category: 'fabric' }),
      item('m', { name: 'Mince', category: 'meat' }),
    ])
    expect(countSections(s, takeaway.areas).map((x) => [x.area, x.items.map((p) => p.name)])).toEqual([
      ['Fridge', ['Apples', 'Butter']],
      ['Freezer', ['Mince']],
      ['Back yard', ['Gas']],
      [NO_AREA, ['Mystery']],
    ])
    expect(countSections(s, []).map((x) => x.items.length)).toEqual([5])
  })

  it('takes "3 trays + 7 cans" and splits a number back into packs and loose', () => {
    const cans = item('can', { packSize: 24 })
    expect(countFromParts(cans, 3, 7)).toBe(79)
    expect(splitCount(cans, 79)).toEqual({ packs: 3, loose: 7 })
    expect(splitCount(item('oil', { packSize: 1, unit: 'L' }), 2.5)).toEqual({ packs: 0, loose: 2.5 })
  })
})

describe('stock takes', () => {
  it('saves each count with what was expected and its cost, for a restaurant only', () => {
    const s = setStockCounts(shop([cheese, bread, kota]), { cheese: 90, bread: 9 }, NOW)
    expect(s.stockTakes).toEqual([
      expect.objectContaining({ at: NOW, full: true, lines: [
        { productId: 'cheese', expected: 100, counted: 90, cost: 1.5 },
        { productId: 'bread', expected: 10, counted: 9, cost: 18 },
      ] }),
    ])
    expect(setStockCounts(shop([cheese, bread]), { cheese: 90 }, NOW).stockTakes![0].full).toBe(false)
    expect(setStockCounts(shop([cheese, bread], { business: undefined }), { cheese: 90 }, NOW).stockTakes).toBeUndefined()
  })

  it('reports the period: used at cost, food cost %, waste, and where stock went missing in rand', () => {
    let s = setStockCounts(shop([cheese, bread, kota]), { cheese: 100, bread: 10 }, NOW - 7 * DAY)
    // 24 slices delivered at R1.50
    s = { ...s, purchases: [{ id: 'po', at: NOW - 5 * DAY, receivedAt: NOW - 5 * DAY, supplierId: 'x', payment: 'Cash', status: 'delivered', lines: [{ productId: 'cheese', qty: 24, unitPrice: 1.5 }] }] }
    // 20 kotas: the recipes take 40 slices and 5 loaves
    s = sellKotas(s, 20, NOW - 3 * DAY)
    s = logWaste(s, { productId: 'cheese', qty: 4, reason: 'dropped' }, NOW - 2 * DAY).state!
    // On the shelf: 100 + 24 − 40 − 4 = 80 expected, 70 counted; bread as expected
    s = setStockCounts(s, { cheese: 70, bread: 5 }, NOW)
    const close = s.stockTakes!.at(-1)!
    const r = stockTakeReport(s, close, previousTake(s, close))
    expect(r).toMatchObject({ openingValue: 330, purchases: 36, closingValue: 195, used: 171, sales: 500, costPercent: 34.2, wasteValue: 6 })
    expect(r.lines[0]).toMatchObject({ product: { id: 'cheese' }, opening: 100, received: 24, closing: 70, used: 54, expected: 40, wasted: 4, unexplained: 10, value: 15 })
    expect(r.lines[1]).toMatchObject({ product: { id: 'bread' }, unexplained: 0, value: 0 })
  })
})

describe('waste', () => {
  it('a burnt kota takes its recipe off stock, valued at cost, and Undo puts it back', () => {
    const s = shop([cheese, bread, kota])
    const r = logWaste(s, { productId: 'kota', qty: 2, reason: 'burnt' }, NOW)
    expect(r).toMatchObject({ ok: true, message: 'Logged 2 kotas of kota as burnt.' })
    expect(r.entry).toMatchObject({ lines: [{ productId: 'cheese', qty: 4 }, { productId: 'bread', qty: 0.5 }], value: 15 })
    expect(r.state!.products.map((p) => p.stock)).toEqual([96, 9.5, 0])
    const back = undoWaste(r.state!, r.entry!.id)
    expect(back.products.map((p) => p.stock)).toEqual([100, 10, 0])
    expect(back.waste).toEqual([])
  })

  it('refuses no amount, no reason, or a made item with no recipe', () => {
    const s = shop([cheese, item('new', { composite: true, recipe: [] })])
    expect(logWaste(s, { productId: 'cheese', qty: 0, reason: 'spoiled' }).ok).toBe(false)
    expect(logWaste(s, { productId: 'cheese', qty: 1, reason: 'lost' as never }).ok).toBe(false)
    expect(logWaste(s, { productId: 'new', qty: 1, reason: 'burnt' }).ok).toBe(false)
  })

  it('totals by reason, biggest first', () => {
    let s = shop([cheese, bread, kota])
    s = logWaste(s, { productId: 'kota', qty: 1, reason: 'staff' }, NOW).state!
    s = logWaste(s, { productId: 'cheese', qty: 2, reason: 'spoiled' }, NOW).state!
    expect(wasteTotals(s, NOW - DAY, NOW + DAY)).toEqual({
      value: 10.5,
      byReason: [{ reason: 'staff', label: 'Staff meal', value: 7.5 }, { reason: 'spoiled', label: 'Spoiled', value: 3 }],
    })
    expect(WASTE_REASONS).toHaveLength(7)
  })

  it('logged waste is no longer read as a bigger portion at the next count', () => {
    // 20 cheese kotas sold use 40 slices; 10 more were thrown away; 50 left on the shelf
    const sold = sellKotas(shop([cheese, bread, kota], { lastCountAt: NOW - 7 * DAY }), 20, NOW - DAY)
    expect(recipeSuggestions(sold, { cheese: 50, bread: 5 }).map((x) => x.ingredient.id)).toEqual(['cheese'])
    const logged = logWaste(sold, { productId: 'cheese', qty: 10, reason: 'expired' }, NOW - DAY).state!
    expect(recipeSuggestions(logged, { cheese: 50, bread: 5 })).toEqual([])
  })
})

describe('what the SQLite store keeps', () => {
  it('the area travels in product meta; loadShop reads it, the stock takes and the waste log back', async () => {
    const p = { ...cheese, area: 'Fridge' }
    expect(productMeta(p)).toMatchObject({ area: 'Fridge' })
    const take = { id: 't1', at: NOW, full: true, lines: [{ productId: p.id, expected: 100, counted: 90, cost: 1.5 }] }
    const waste = { id: 'w1', at: NOW, productId: p.id, qty: 2, reason: 'spoiled', lines: [{ productId: p.id, qty: 2 }], value: 3 }
    const empty = async () => []
    const loaded = await createLoadShopUseCase({
      shopReadRepository: {
        products: async () => [{
          id: p.id, name: p.name, unit: p.unit, category: p.category, selling_price: 0, pack_size: 24, quantity_on_hand: 90,
          is_composite: 0, sold_without_recipe: 0, meta: JSON.stringify(productMeta(p)), created_at: new Date(NOW).toISOString(),
        }],
        recipeComponents: empty, suppliers: empty, supplierPrices: empty, sales: empty, voidedSales: empty, saleLines: empty,
        unsyncedOps: empty, lastSyncedAt: async () => null,
        settings: async () => ({ business: JSON.stringify('restaurant'), stockTakes: JSON.stringify([take]), waste: JSON.stringify([waste]) }),
      },
      purchaseOrderRepository: { all: async () => ({ orders: [], lines: [] }) },
    })()
    expect(loaded).toMatchObject({ business: 'restaurant', stockTakes: [take], waste: [waste], products: [{ area: 'Fridge' }] })
  })

  it('the use cases save only well-formed lists', async () => {
    const repo = { deviceSettingsRepository: { setJSON: vi.fn(async () => {}) } }
    const take = { id: 't1', at: NOW, full: true, lines: [{ productId: 'c', expected: 1, counted: 1, cost: 1 }] }
    expect(await createSaveStockTakesUseCase(repo)({ list: [take] })).toMatchObject({ success: true })
    expect(await createSaveStockTakesUseCase(repo)({ list: [{ ...take, full: 'yes' }] })).toMatchObject({ success: false })
    const waste = { id: 'w', at: NOW, productId: 'c', qty: 1, reason: 'burnt', lines: [{ productId: 'c', qty: 1 }], value: 1 }
    expect(await createSaveWasteUseCase(repo)({ list: [waste] })).toMatchObject({ success: true })
    expect(await createSaveWasteUseCase(repo)({ list: [{ ...waste, reason: 'lost' }] })).toMatchObject({ success: false })
  })
})

