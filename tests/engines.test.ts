/**
 * Backend engines: out-of-stock items get restocked, new products aren't averaged over 30 days,
 * and decimal recipe quantities don't fail the stock check on float noise.
 */
import { describe, expect, it } from 'vitest'
import KPICalculator from '../src/backend/engines/KPICalculator'
import RecipeEngine from '../src/backend/engines/RecipeEngine'
import RestockEngine from '../src/backend/engines/RestockEngine'

const DAY = 86400000

describe('RestockEngine urgency', () => {
  const engine = new RestockEngine(null, null)
  const snap = (days: number | null) => ({ daysOfStockRemaining: days })

  it('treats an empty shelf with no recent sales as Critical, not OK', () => {
    expect(engine.calcUrgency(snap(null), 0)).toBe('Critical')
    expect(engine.calcUrgency(snap(null), -2)).toBe('Critical')
    expect(engine.calcUrgency(snap(null), 5)).toBe('OK')
  })

  it('tiers by days remaining', () => {
    expect(engine.calcUrgency(snap(1.5), 3)).toBe('Critical')
    expect(engine.calcUrgency(snap(5), 10)).toBe('Low Stock')
    expect(engine.calcUrgency(snap(20), 40)).toBe('OK')
  })

  it('ranks out-of-stock first', () => {
    const ranked = engine.rankByUrgency([
      { product: { id: 'low', stock: 5 }, kpiSnapshot: snap(5) },
      { product: { id: 'empty', stock: 0 }, kpiSnapshot: snap(null) },
      { product: { id: 'crit', stock: 2 }, kpiSnapshot: snap(1) },
    ])
    expect(ranked.map((r: any) => r.product.id)).toEqual(['empty', 'crit', 'low'])
  })

  it('explains an out-of-stock item without printing null', () => {
    const cheapest = { supplierName: 'A', unitPrice: 10 }
    const rec = engine.generateRecommendation(
      { id: 'x', stock: 0 }, snap(null),
      { cheapest, comparisons: [{ supplier: cheapest, priceDifference: 0, isCheapest: true }] },
      1, [], 100,
    )
    expect(rec.urgency).toBe('Critical')
    expect(rec.explanation).toMatch(/^Out of stock\./)
  })
})

describe('KPICalculator sales velocity', () => {
  const calc = (firstAt: string | null, sold: number) =>
    new KPICalculator(
      { },
      { getTotalDeducted: async () => sold, getFirstMovementAt: async () => firstAt },
      { },
    ).calcSalesVelocity('p')

  it('averages a 3-day-old product over 3 days, not 30', async () => {
    expect(await calc(new Date(Date.now() - 3 * DAY).toISOString(), 30)).toBeCloseTo(10, 3)
  })
  it('caps at the 30-day window', async () => {
    expect(await calc(new Date(Date.now() - 90 * DAY).toISOString(), 30)).toBeCloseTo(1, 6)
  })
  it('never divides by less than one day', async () => {
    expect(await calc(new Date(Date.now() - 60000).toISOString(), 4)).toBe(4)
  })
  it('falls back to the window with no movements', async () => {
    expect(await calc(null, 0)).toBe(0)
  })
})

describe('RecipeEngine decimal quantities', () => {
  it('sells 3 x 0.1kg when exactly 0.3kg is on hand', async () => {
    const engine = new RecipeEngine(
      { getComponentsByParentProductId: async () => [{ componentProductID: 'mince', quantityRequired: 0.1 }] },
      { getStockByProductId: async () => ({ quantityOnHand: 0.3 }) },
    )
    const res = await engine.previewDeductions({ productID: 'burger', quantitySold: 3 })
    expect(res.success).toBe(true)
    expect(res.deductions).toEqual([{ productID: 'mince', quantity: 0.3 }])
  })
})
