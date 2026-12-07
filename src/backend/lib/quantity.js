// Decimal quantities (grams, metres) pick up float noise: 0.1 * 3 = 0.30000000000000004.
export const STOCK_EPSILON = 1e-9;
export const roundQty = (q) => Math.round(q * 1e6) / 1e6;
