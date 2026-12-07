// Imports all engines and repos so that they can be called  by the frontendthrough a 'useCases' import

//data syncing
import { processSyncQueue, retryFailedSync } from "../data/local/syncqueue";

//logging
import "../../polyfills";
import { runMigration } from "../data/local/db";
import { withLogging } from "../Logging/withLogging";
import { logger } from "../Logging/Logger";

// Repositories
import KPISnapshotRepo from "../Repositories/KPISnapshotRepo";
import ProductRepository from "../Repositories/ProductRepo";
import RecipeRepository from "../Repositories/RecipeRepo";
import SaleRepository from "../Repositories/SaleRepo";
import StockRepository from "../Repositories/StockRepo";
import SupplierPriceRepository from "../Repositories/SupplierPriceRepository";
import SupplierRepository from "../Repositories/SupplierRepository";
import ShopReadRepository from "../Repositories/ShopReadRepo";
import DeviceRepository from "../Repositories/DeviceRepo";
import DeviceSettingsRepository from "../Repositories/DeviceSettingsRepo";
import PurchaseOrderRepository from "../Repositories/PurchaseOrderRepo";
import SupplierProductMapRepository from "../Repositories/SupplierProductMapRepository";

//Engines
import KPICalculator from "../engines/KPICalculator";
import RecipeEngine from "../engines/RecipeEngine";
import RestockEngine from "../engines/RestockEngine";

//Use cases
import { createGetDashboardKpiUseCase } from "./DashboardKPIs";
import { createRecordSaleUseCase } from "./recordSale";
import { createGenerateRestockPlanUseCase } from "./generateRestockPlan";

import { createPreviewSaleDeductionUseCase } from "./previewSellableProducts";
import { createCreateProductUseCase } from "./createProduct";
import { createCreateSupplierUseCase } from "./createSupplier";
import { createSetRecipeComponentsUseCase } from "./setRecipeComponents";
import {
  createReceiveStockUseCase,
  createSetOpeningStockUseCase,
} from "./stock";
import { createSetSupplierPriceUseCase } from "./setSupplierPrice";
import { createGetSellableProductsUseCase } from "./getSellableProducts";
import { createGetSupplierPricesUseCase } from "./getSupplierPrices";
import { createSaveSupplierPriceUseCase } from "./saveSupplierPrice";
import { createUpdateProductUseCase } from "./updateProduct";
import { createGetRecipeUseCase } from "./getRecipe";
import { createGetDashboardSummaryUseCase } from "./getDashboardSummary";
import { createLoadShopUseCase } from "./loadShop";
import { createClaimDeviceUseCase } from "./claimDevice";
import { createSetStockCountsUseCase } from "./setStockCounts";
import { createAdjustStockUseCase } from "./adjustStock";
import { createSetPreferredSupplierUseCase } from "./setPreferredSupplier";
import { createUpdateProfileUseCase } from "./updateProfile";
import { addIngredient } from "./addIngredient";
import { saveMenuItem } from "./saveMenuItem";
import { removeMenuItem } from "./removeMenuItem";
import { applyStarterPacks } from "./applyStarterPacks";
import { createVoidSaleUseCase } from "./voidSale";
import {
  createSetBudgetUseCase,
  createSaveSellGridUseCase,
  createSetRestockDayUseCase,
  createMarkOnboardedUseCase,
  createSaveUnlinkedBarcodesUseCase,
  createSetBusinessUseCase,
  createSaveOffcutsUseCase,
  createSaveStockTakesUseCase,
  createSaveWasteUseCase,
} from "./settings";
import {
  createSavePurchaseOrdersUseCase,
  createReceivePurchaseOrderUseCase,
  createCancelPurchaseOrderUseCase,
  createUndoPurchaseOrdersUseCase,
} from "./purchaseOrders";
import { createSuggestSupplierMatchesUseCase } from "./suggestSupplierMatches";
import {
  createSaveSupplierMatchUseCase,
  createGetSupplierMatchesUseCase,
} from "./supplierMatches";

// create the repos once then the get used everywhere else
const recipeRepository = new RecipeRepository();
const stockRepository = new StockRepository();
const saleRepository = new SaleRepository();
const productRepository = new ProductRepository();
const kpiSnapshotRepository = new KPISnapshotRepo();
const supplierPriceRepository = new SupplierPriceRepository();
const supplierRepository = new SupplierRepository();
const shopReadRepository = new ShopReadRepository();
const deviceRepository = new DeviceRepository();
const deviceSettingsRepository = new DeviceSettingsRepository();
const purchaseOrderRepository = new PurchaseOrderRepository(stockRepository);
const supplierProductMapRepository = new SupplierProductMapRepository();
const recipeEngine = new RecipeEngine(recipeRepository, stockRepository);
const restockEngine = new RestockEngine(
  kpiSnapshotRepository,
  supplierPriceRepository,
);
const kpiCalculator = new KPICalculator(
  saleRepository,
  stockRepository,
  kpiSnapshotRepository,
);

// Use cases that other use cases are built from
const createSupplier = createCreateSupplierUseCase({ supplierRepository });
const setSupplierPrice = createSetSupplierPriceUseCase({
  supplierPriceRepository,
});
const generateRestockPlan = createGenerateRestockPlanUseCase({
  kpiCalculator,
  restockEngine,
  kpiSnapshotRepository,
  supplierPriceRepository,
  productRepository,
  stockRepository,
});

const rawUseCases = {
  recordSale: createRecordSaleUseCase({
    recipeEngine,
    saleRepository,
    productRepository,
  }),
  getDashboardKpis: createGetDashboardKpiUseCase({
    kpiCalculator,
    productRepository,
  }),
  generateRestockPlan,
  getRecipe: createGetRecipeUseCase({ recipeRepository, productRepository }),
  previewSaleDeductions: createPreviewSaleDeductionUseCase({
    recipeEngine,
    productRepository,
  }),
  adjustStock: createAdjustStockUseCase({ stockRepository }),
  setStockCounts: createSetStockCountsUseCase({
    productRepository,
    stockRepository,
    deviceSettingsRepository,
  }),
  createProduct: createCreateProductUseCase({ productRepository }),
  createSupplier,
  setRecipeComponents: createSetRecipeComponentsUseCase({
    recipeRepository,
    productRepository,
  }),
  receiveStock: createReceiveStockUseCase({ stockRepository }),
  setOpeningStock: createSetOpeningStockUseCase({ stockRepository }),
  setSupplierPrice,
  updateProduct: createUpdateProductUseCase({
    productRepository,
    stockRepository,
  }),
  getDashboardSummary: createGetDashboardSummaryUseCase({
    kpiCalculator,
    productRepository,
    stockRepository,
    saleRepository,
    supplierPriceRepository,
    generateRestockPlan,
  }),
  getSellableProducts: createGetSellableProductsUseCase({
    productRepository,
    stockRepository,
    recipeRepository,
  }),
  getSupplierPrices: createGetSupplierPricesUseCase({
    supplierPriceRepository,
    supplierRepository,
  }),
  saveSupplierPrice: createSaveSupplierPriceUseCase({
    supplierRepository,
    createSupplier,
    setSupplierPrice,
  }),
  setPreferredSupplier: createSetPreferredSupplierUseCase({
    deviceSettingsRepository,
  }),
  updateProfile: createUpdateProfileUseCase({
    deviceSettingsRepository,
  }),
  voidSale: createVoidSaleUseCase({
    saleRepository,
    productRepository,
    recipeRepository,
  }),
  setBudget: createSetBudgetUseCase({ deviceSettingsRepository }),
  saveSellGrid: createSaveSellGridUseCase({ deviceSettingsRepository }),
  setRestockDay: createSetRestockDayUseCase({ deviceSettingsRepository }),
  markOnboarded: createMarkOnboardedUseCase({ deviceSettingsRepository }),
  saveUnlinkedBarcodes: createSaveUnlinkedBarcodesUseCase({ deviceSettingsRepository }),
  setBusiness: createSetBusinessUseCase({ deviceSettingsRepository }),
  saveOffcuts: createSaveOffcutsUseCase({ deviceSettingsRepository }),
  saveStockTakes: createSaveStockTakesUseCase({ deviceSettingsRepository }),
  saveWaste: createSaveWasteUseCase({ deviceSettingsRepository }),
  savePurchaseOrders: createSavePurchaseOrdersUseCase({
    purchaseOrderRepository,
  }),
  receivePurchaseOrder: createReceivePurchaseOrderUseCase({
    purchaseOrderRepository,
  }),
  cancelPurchaseOrder: createCancelPurchaseOrderUseCase({
    purchaseOrderRepository,
  }),
  undoPurchaseOrders: createUndoPurchaseOrdersUseCase({
    purchaseOrderRepository,
  }),
  claimDevice: createClaimDeviceUseCase({ deviceRepository }),
  addIngredient,
  saveMenuItem,
  removeMenuItem,
  applyStarterPacks,
  suggestSupplierMatches: createSuggestSupplierMatchesUseCase(),
  saveSupplierMatch: createSaveSupplierMatchUseCase({
    supplierProductMapRepository,
  }),
  getSupplierMatches: createGetSupplierMatchesUseCase({
    supplierProductMapRepository,
  }),
  // { retryFailed: true } first gives rows that were parked as failed another go.
  syncNow: async (input) => {
    if (input?.retryFailed) await retryFailedSync();
    return processSyncQueue();
  },
};

// The tables must exist before the first use case touches the database.
const databaseReady = runMigration().then(
  () => logger.info("database", "migration finished"),
  (err) => {
    logger.error("database", "migration failed", {
      error: err?.message,
      stack: String(err?.stack ?? "")
        .split("\n")
        .slice(0, 8)
        .join(" | "),
    });
    throw err;
  },
);
const whenDatabaseReady = (useCase) => async (input) => {
  await databaseReady;
  return useCase(input);
};

// every use case gets logged through here
/** @type {Record<string, (input?: any) => Promise<any>>} */
export const useCases = Object.fromEntries(
  Object.entries(rawUseCases).map(([name, fn]) => [
    name,
    withLogging(name, whenDatabaseReady(fn)),
  ]),
);

useCases.loadShop = whenDatabaseReady(
  createLoadShopUseCase({ shopReadRepository, purchaseOrderRepository }),
);
// the old name, still used by existing imports
export const useCase = useCases;
