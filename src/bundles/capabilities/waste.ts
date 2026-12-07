/**
 * The waste log: what was thrown away, eaten by staff or given free, and why. Any bundle with the
 * `waste` capability uses this; the state change is logWaste in actions.ts.
 *
 * Logged waste comes off stock straight away, so the next count's recipe suggestions (recipeCheck)
 * no longer read it as a bigger portion, and the stock take report shows it on its own line.
 */
import type { AppState, WasteReason } from '../../data/types'

export const WASTE_REASONS: { key: WasteReason; label: string }[] = [
  { key: 'spoiled', label: 'Spoiled' },
  { key: 'burnt', label: 'Burnt' },
  { key: 'dropped', label: 'Dropped' },
  { key: 'returned', label: 'Sent back' },
  { key: 'expired', label: 'Expired' },
  { key: 'staff', label: 'Staff meal' },
  { key: 'comp', label: 'Given free' },
]

export const isWasteReason = (r: string): r is WasteReason => WASTE_REASONS.some((x) => x.key === r)

/** Waste in [from, to): the rand total, and per reason, biggest first. */
export function wasteTotals(s: Pick<AppState, 'waste'>, from: number, to: number) {
  const byReason = new Map<WasteReason, number>()
  let value = 0
  for (const w of s.waste ?? []) {
    if (w.at < from || w.at >= to) continue
    value += w.value
    byReason.set(w.reason, (byReason.get(w.reason) ?? 0) + w.value)
  }
  return {
    value: Math.round(value * 100) / 100,
    byReason: [...byReason]
      .map(([reason, v]) => ({ reason, label: WASTE_REASONS.find((r) => r.key === reason)!.label, value: Math.round(v * 100) / 100 }))
      .sort((a, b) => b.value - a.value),
  }
}
