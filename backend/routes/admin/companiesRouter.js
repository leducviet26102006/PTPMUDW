import { Router } from "express";
import { getSummaryCompanies ,createCompany, updateInfoCompany, deleteInfoCompany} from "../../controllers/companyController.js";

const router = Router();
router.get('/companies',getSummaryCompanies);
router.post('/companies',createCompany);
router.put('/companies/:id',updateInfoCompany);
router.delete('/companies/:id',deleteInfoCompany);
export default router;