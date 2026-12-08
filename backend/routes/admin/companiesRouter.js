import { Router } from "express";
import { getSummaryCompanies } from "../../controllers/companyController.js";

const router = Router();
router.get('/companies',getSummaryCompanies);

export default router;