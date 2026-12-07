/**
 * Input: none
 * Output: AppState (see src/data/types.ts)
 *
 * Not wrapped in withLogging: it runs on every refresh and returns every row.
 */
import { QUICK_AMOUNT_ID } from "./recordSale";

const json = (text, fallback) => {
  try {
    return text == null ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
};
const ms = (iso) => (iso ? Date.parse(iso) || 0 : 0);

const ENTITY = {
  sales: "sale",
  sale_line_items: "sale",
  stock_movements: "stock",
  purchases: "purchase",
  supplier_prices: "supplier_price",
  profiles: "profile",
  sale_voids: "sale",
};

export function createLoadShopUseCase({
  shopReadRepository: repo,
  purchaseOrderRepository,
}) {
  return async function loadShop() {
    const [
      products,
      parts,
      suppliers,
      prices,
      sales,
      voided,
      lines,
      settings,
      ops,
      syncedAt,
      purchaseData,
    ] = await Promise.all([
      repo.products(),
      repo.recipeComponents(),
      repo.suppliers(),
      repo.supplierPrices(),
      repo.sales(),
      repo.voidedSales(),
      repo.saleLines(),
      repo.settings(),
      repo.unsyncedOps(),
      repo.lastSyncedAt(),
      purchaseOrderRepository.all(),
    ]);

    const recipes = new Map();
    for (const c of parts) {
      const list = recipes.get(c.parent_product_id) ?? [];
      list.push({
        productId: c.component_product_id,
        qty: Number(c.quantity_required),
      });
      recipes.set(c.parent_product_id, list);
    }

    const linesBySale = new Map();
    for (const l of lines) {
      const list = linesBySale.get(l.sale_id) ?? [];
      list.push({
        productId: l.product_id ?? QUICK_AMOUNT_ID,
        qty: Number(l.quantity_sold),
        price: Number(l.price_at_sale),
        ...(l.product_id ? {} : { label: l.label ?? "Other" }),
      });
      linesBySale.set(l.sale_id, list);
    }
    const toSale = (s) => ({
      id: s.id,
      at: ms(s.timestamp),
      lines: linesBySale.get(s.id) ?? [],
      total: Number(s.total_amount),
      ...(s.payment ? { payment: s.payment } : {}),
      ...(s.cash_given != null ? { cashGiven: Number(s.cash_given) } : {}),
    });

    const linesByOrder = new Map();
    for (const l of purchaseData.lines) {
      const list = linesByOrder.get(l.purchase_order_id) ?? [];
      list.push({
        productId: l.product_id,
        qty: Number(l.quantity),
        unitPrice: Number(l.unit_price),
      });
      linesByOrder.set(l.purchase_order_id, list);
    }

    return {
      version: 1,
      products: products.map((row) => {
        const m = json(row.meta, {});
        const price = Number(row.selling_price) || 0;
        const packSize = Number(row.pack_size) || 1;
        return {
          id: row.id,
          name: row.name,
          detail: m.detail ?? "",
          category: row.category ?? "other",
          icon: m.icon ?? "inventory_2",
          ...(m.image ? { image: m.image } : {}),
          sellable: m.sellable ?? price > 0,
          price,
          cost: Number(m.cost) || 0,
          unit: row.unit,
          unitPlural: m.unitPlural ?? row.unit,
          stock: Number(row.quantity_on_hand) || 0,
          packSize,
          packLabel: m.packLabel ?? `pack of ${packSize}`,
          ...(row.is_composite
            ? { composite: true, recipe: recipes.get(row.id) ?? [] }
            : {}),
          ...(m.family ? { family: m.family } : {}),
          ...(m.menu ? { menu: m.menu } : {}),
          ...(m.variant ? { variant: m.variant } : {}),
          ...(m.size ? { size: m.size } : {}),
          ...(m.priceOptions ? { priceOptions: m.priceOptions } : {}),
          ...(m.untracked ? { untracked: true } : {}),
          // How the kitchen measures it (see Product.portion); recipes stay in stock units
          ...(m.portion ? { portion: m.portion } : {}),
          // Setup's starter item, and the recipe status (see Product in src/data/types.ts)
          ...(m.template ? { template: m.template } : {}),
          ...(typeof m.recipeChecked === "boolean" ? { recipeChecked: m.recipeChecked } : {}),
          // [{ code, pack }], see Product.barcodes
          ...(Array.isArray(m.barcodes) && m.barcodes.length ? { barcodes: m.barcodes } : {}),
          // Sold by the metre (fabric): see Product.soldBy
          ...(m.soldBy ? { soldBy: m.soldBy } : {}),
          ...(Number.isFinite(m.minCut) ? { minCut: m.minCut } : {}),
          ...(Number.isFinite(m.cutStep) ? { cutStep: m.cutStep } : {}),
          ...(Number.isFinite(m.widthCm) ? { widthCm: m.widthCm } : {}),
          // Storage area, for counting area by area
          ...(typeof m.area === "string" && m.area ? { area: m.area } : {}),
          ...(row.sold_without_recipe > 0
            ? { soldWithoutRecipe: Number(row.sold_without_recipe) }
            : {}),
        };
      }),
      suppliers: suppliers.map((s) => ({
        id: s.id,
        name: s.name ?? "",
        ...(s.location ? { location: s.location } : {}),
        ...(s.contact ? { contact: s.contact } : {}),
      })),
      prices: prices.map((p) => ({
        id: p.id,
        supplierId: p.supplier_id,
        productId: p.product_id,
        unitPrice: Number(p.unit_price),
        ...(p.minimum_order != null
          ? { minOrder: Number(p.minimum_order) }
          : {}),
        updatedAt: ms(p.updated_at),
        // no price history table yet: one point, so "vs last month" stays empty
        history: [{ at: ms(p.updated_at), price: Number(p.unit_price) }],
      })),
      sales: sales.map(toSale),
      voidedSales: voided.map((s) => ({
        ...toSale(s),
        voidedAt: ms(s.voided_at),
      })),
      purchases: purchaseData.orders.map((o) => ({
        id: o.id,
        at: ms(o.created_at),
        supplierId: o.supplier_id ?? "",
        payment: o.payment ?? "Cash",
        status: o.status,
        lines: linesByOrder.get(o.id) ?? [],
        ...(o.received_at ? { receivedAt: ms(o.received_at) } : {}),
      })),
      preferred: json(settings.preferred, {}),
      budget: Number(settings.budget) || 0,
      profile: {
        ownerName: "",
        storeName: "",
        role: "Owner",
        // not saved yet: the shop is as old as its first product
        memberSince: ms(products[0]?.created_at) || Date.now(),
        ...json(settings.profile, {}),
      },
      queue: ops.map((o) => ({
        id: o.id,
        entity: ENTITY[o.entity_type] ?? "product",
        op: o.operation === "insert" ? "create" : "update",
        at: ms(o.created_at),
        status: "pending",
        retries: Number(o.retry_count) || 0,
      })),
      lastSyncedAt: ms(syncedAt),
      // A shop that already has products (set up before onboarding was saved here) is not sent back through it
      onboardedAt:
        json(settings.onboardedAt, null) ??
        (products.length ? Date.now() : null),
      ...(settings.restockDay != null
        ? { restockDay: json(settings.restockDay, undefined) }
        : {}),
      ...(settings.lastCountAt != null
        ? { lastCountAt: json(settings.lastCountAt, undefined) }
        : {}),
      // Cleared to null by a full count
      ...(Number.isFinite(json(settings.partialCountAt, null))
        ? { partialCountAt: json(settings.partialCountAt, null) }
        : {}),
      ...(settings.sellGrid
        ? { sellGrid: json(settings.sellGrid, undefined) }
        : {}),
      // Absent = spaza, like a shop saved before the choice existed
      ...(typeof json(settings.business, null) === "string"
        ? { business: json(settings.business, null) }
        : {}),
      ...(Array.isArray(json(settings.offcuts, null)) &&
      json(settings.offcuts, []).length
        ? { offcuts: json(settings.offcuts, []) }
        : {}),
      ...(Array.isArray(json(settings.stockTakes, null)) &&
      json(settings.stockTakes, []).length
        ? { stockTakes: json(settings.stockTakes, []) }
        : {}),
      ...(Array.isArray(json(settings.waste, null)) &&
      json(settings.waste, []).length
        ? { waste: json(settings.waste, []) }
        : {}),
      ...(Array.isArray(json(settings.unlinkedBarcodes, null)) &&
      json(settings.unlinkedBarcodes, []).length
        ? { unlinkedBarcodes: json(settings.unlinkedBarcodes, []) }
        : {}),
    };
  };
}
