
import express from "express";

import {
    getOverview,
    getInvoices,
    getPayments,
    getCashflow,
    getRevenueBreakdown
} from "../../controllers/financeController.js";

const router = express.Router();

router.get("/overview", getOverview);
router.get("/invoices", getInvoices);
router.get("/payments", getPayments);
router.get("/cashflow", getCashflow);
router.get("/revenue-breakdown", getRevenueBreakdown);

export default router;
