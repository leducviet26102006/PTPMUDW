
import { Router } from "express";

import {
    getSummaryCompanies,
    getAvailableCompanyFloors,
    createCompanyWithContract,
    updateInfoCompany,
    deleteInfoCompany
} from "../../controllers/companyRegistrationController.js";

const router = Router();

router.get("/", getSummaryCompanies);
router.get("/available-floors", getAvailableCompanyFloors);
router.post("/with-contract", createCompanyWithContract);
router.put("/:id", updateInfoCompany);
router.delete("/:id", deleteInfoCompany);

export default router;
