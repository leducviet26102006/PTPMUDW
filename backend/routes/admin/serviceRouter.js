
import express from "express";

import {
    getServiceSummary,
    getServices,
    getServiceDetail,
    createService,
    updateService,
    deleteService,
    changeServiceStatus,
    getRegistrations,
    changeRegistrationStatus
} from "../../controllers/serviceController.js";

const router = express.Router();

router.get("/summary", getServiceSummary);
router.get("/registrations", getRegistrations);

router.patch(
    "/registrations/:id/status",
    changeRegistrationStatus
);


router.get("/", getServices);
router.post("/", createService);
router.get("/:id", getServiceDetail);
router.put("/:id", updateService);
router.delete("/:id", deleteService);
router.patch("/:id/status", changeServiceStatus);

export default router;
