
import express from "express";

import {
    getStaffSummary,
    getStaffList,
    getStaffDetail,
    createStaff,
    updateStaff,
    updateStaffStatus
} from "../../controllers/staffController.js";

const router = express.Router();

// GET /summary
router.get("/summary", getStaffSummary);

// GET /
router.get("/", getStaffList);

// GET /:id
router.get("/:id", getStaffDetail);

// POST /
router.post("/", createStaff);

// PUT /:id
router.put("/:id", updateStaff);

// PATCH /:id/status
router.patch("/:id/status", updateStaffStatus);

export default router;
