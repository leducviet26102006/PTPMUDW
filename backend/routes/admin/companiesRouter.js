import { Router } from "express";
import { getSummaryCompanies ,createCompany, updateInfoCompany, deleteInfoCompany} from "../../controllers/companyController.js";

const router = Router();
router.get('/',getSummaryCompanies);
router.post('/',createCompany);
router.put('/:id',updateInfoCompany);
router.delete('/:id',deleteInfoCompany);
export default router;