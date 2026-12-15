import { Router } from "express";
import { getApartmentReport, getMaintenance, getRevenuesReport } from "../../controllers/reportController.js";
import { getResidentReport } from "../../controllers/reportController.js";
const router = Router();

router.get('/apartments',getApartmentReport);
router.get('/residents',getResidentReport);
router.get('/maintenance',getMaintenance);
router.get('/revenues',getRevenuesReport)
export default router;