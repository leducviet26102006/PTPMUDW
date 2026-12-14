
import express from "express";

import {
    getOverview,
    getInvoices,
    getPayments,
    getCashflow,
    getRevenueBreakdown
} from "../../controllers/financeController.js";

const router = express.Router();

router.get("/finance/overview", getOverview);
router.get("/finance/invoices", getInvoices);
router.get("/finance/payments", getPayments);
router.get("/finance/cashflow", getCashflow);
router.get("/finance/revenue-breakdown", getRevenueBreakdown);

export default router;
