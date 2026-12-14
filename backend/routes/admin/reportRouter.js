import { Router } from "express";
import { getApartmentReport, getMaintenance, getRevenuesReport } from "../../controllers/reportController.js";
import { getResidentReport } from "../../controllers/reportController.js";
const router = Router();

router.get('/report/apartments',getApartmentReport);
router.get('/report/residents',getResidentReport);
router.get('/report/maintenance',getMaintenance);
router.get('/report/revenues',getRevenuesReport)
export default router;