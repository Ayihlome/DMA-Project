/**
 * Stock takes, the restaurant way: counted area by area, in packs plus loose, and every count
 * kept so a period can be valued. Any bundle with `stockTakes` / `storageAreas` uses this.
 *
 * The period report is the number small restaurants run on:
 *   used      = opening stock + purchases − closing stock   (in rand, at cost)
 *   cost %    = used ÷ sales                                (aim: roughly 28 to 35%)
 *   variance  = what was used − what the recipes and the waste log say was used, per item, in rand
 */
import { deductionsFor, stockItems } from '../../data/inventory'
import type { AppState, Product, StockTake } from '../../data/types'
import type { StorageArea } from '..'

const round3 = (n: number) => Math.round(n * 1000) / 1000
const round2 = (n: number) => Math.round(n * 100) / 100

/** The record a count leaves: each counted stock item, what the app expected, and its cost now. */
export function stockTakeFrom(s: AppState, counts: Record<string, number>, id: string, now: number): StockTake {
  const items = stockItems(s)
  const lines = items
    .filter((p) => counts[p.id] !== undefined && Number.isFinite(counts[p.id]))
    .map((p) => ({ productId: p.id, expected: p.stock, counted: Math.max(0, counts[p.id]), cost: p.cost }))
  return { id, at: now, full: lines.length === items.length, lines }
}

// ---------------------------------------------------------------------------
// Counting
// ---------------------------------------------------------------------------

export const NO_AREA = 'Not placed yet'

/** Where an item is kept: its own area, else the area its category lives in. */
export function areaOf(p: Product, areas: StorageArea[]): string {
  if (p.area) return p.area
  return areas.find((a) => a.categories.includes(p.category))?.name ?? NO_AREA
}

/**
 * The count sheet: stock items grouped by area, in the order the shelves are walked, A to Z
 * inside an area. Areas the owner named themselves come after the bundle's, then "Not placed yet".
 * No areas (a spaza) = one section with everything.
 */
export function countSections(s: AppState, areas: StorageArea[]): { area: string; items: Product[] }[] {
  const items = stockItems(s)
  if (!areas.length) return [{ area: '', items: [...items].sort((a, b) => a.name.localeCompare(b.name)) }]
  const byArea = new Map<string, Product[]>()
  for (const p of items) {
    const a = areaOf(p, areas)
    byArea.set(a, [...(byArea.get(a) ?? []), p])
  }
  const known = areas.map((a) => a.name)
  const rank = (a: string) => (a === NO_AREA ? Infinity : known.includes(a) ? known.indexOf(a) : known.length)
  return [...byArea]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([area, ps]) => ({ area, items: ps.sort((x, y) => x.name.localeCompare(y.name)) }))
}

/** "3 cases + 7 cans": a count typed as full packs plus loose units, in units. */
export const countFromParts = (p: Product, packs: number, loose: number) =>
  round3(Math.max(0, packs) * Math.max(1, p.packSize) + Math.max(0, loose))

/** The other way, to prefill the two fields: 79 cans in trays of 24 = 3 trays + 7. */
export function splitCount(p: Product, units: number): { packs: number; loose: number } {
  const size = Math.max(1, p.packSize)
  const n = Math.max(0, units)
  const packs = size > 1 ? Math.floor(n / size + 1e-9) : 0
  return { packs, loose: round3(n - packs * size) }
}

// ---------------------------------------------------------------------------
// The period report
// ---------------------------------------------------------------------------

export type VarianceLine = {
  product: Product
  opening: number
  received: number
  closing: number
  /** opening + received − closing */
  used: number
  /** What the sales' recipes took off (or the item itself, sold as is). */
  expected: number
  /** What the waste log took off. */
  wasted: number
  /** used − expected − wasted: over-portioning, theft, or a delivery nobody recorded. */
  unexplained: number
  /** unexplained × cost, rand. Positive = stock went missing. */
  value: number
}

export type StockTakeReport = {
  from: number
  to: number
  openingValue: number
  purchases: number
  closingValue: number
  /** opening + purchases − closing, rand. */
  used: number
  sales: number
  /** used ÷ sales × 100; null with no sales. */
  costPercent: number | null
  wasteValue: number
  /** Every item counted at both ends, biggest rand gap first. */
  lines: VarianceLine[]
}

/** The stock take before this one, which opens its period. */
export const previousTake = (s: AppState, take: StockTake) =>
  [...(s.stockTakes ?? [])].filter((t) => t.at < take.at).sort((a, b) => b.at - a.at)[0]

/**
 * The period from `opening` to `closing`. Only items counted at both ends are in it, so a
 * partial count gives a report on what it counted. Purchases are delivered stock received in the
 * period, at what was paid (or the item's cost when nothing was typed).
 */
export function stockTakeReport(s: AppState, closing: StockTake, opening: StockTake): StockTakeReport {
  const from = opening.at
  const to = closing.at
  const inPeriod = (at: number) => at > from && at <= to
  const open = new Map(opening.lines.map((l) => [l.productId, l]))

  const received = new Map<string, { qty: number; value: number }>()
  for (const po of s.purchases) {
    if (po.status !== 'delivered' || !inPeriod(po.receivedAt ?? po.at)) continue
    for (const l of po.lines) {
      const r = received.get(l.productId) ?? { qty: 0, value: 0 }
      const cost = l.unitPrice > 0 ? l.unitPrice : (closing.lines.find((c) => c.productId === l.productId)?.cost ?? 0)
      received.set(l.productId, { qty: r.qty + l.qty, value: r.value + l.qty * cost })
    }
  }

  const sales = s.sales.filter((x) => inPeriod(x.at))
  const expected = deductionsFor(s, sales.flatMap((x) => x.lines))
  const wasted = new Map<string, number>()
  let wasteValue = 0
  for (const w of s.waste ?? []) {
    if (!inPeriod(w.at)) continue
    wasteValue += w.value
    for (const l of w.lines) wasted.set(l.productId, (wasted.get(l.productId) ?? 0) + l.qty)
  }

  let openingValue = 0
  let purchases = 0
  let closingValue = 0
  const lines: VarianceLine[] = []
  for (const c of closing.lines) {
    const o = open.get(c.productId)
    const product = s.products.find((p) => p.id === c.productId)
    if (!o || !product) continue
    const r = received.get(c.productId) ?? { qty: 0, value: 0 }
    openingValue += o.counted * o.cost
    purchases += r.value
    closingValue += c.counted * c.cost
    const used = round3(o.counted + r.qty - c.counted)
    const exp = round3(expected.get(c.productId) ?? 0)
    const w = round3(wasted.get(c.productId) ?? 0)
    const unexplained = round3(used - exp - w)
    lines.push({ product, opening: o.counted, received: r.qty, closing: c.counted, used, expected: exp, wasted: w, unexplained, value: round2(unexplained * c.cost) })
  }

  const salesTotal = round2(sales.reduce((t, x) => t + x.total, 0))
  const used = round2(openingValue + purchases - closingValue)
  return {
    from,
    to,
    openingValue: round2(openingValue),
    purchases: round2(purchases),
    closingValue: round2(closingValue),
    used,
    sales: salesTotal,
    costPercent: salesTotal > 0 ? Math.round((used / salesTotal) * 1000) / 10 : null,
    wasteValue: round2(wasteValue),
    lines: lines.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)),
  }
}
