
import express from "express";

import {
    getVehicleDashboard,
    getVehicleRequests,
    getVehicleRequestDetail,
    getVehicles,
    getVehicleParkingMap,
    getAvailableSlots,
    getActiveVehicles,
    getParkingAreas,
    approveVehicle,
    rejectVehicle,
    revokeVehicle
} from "../../controllers/vehicleController.js";

const router = express.Router();

// Thống kê
router.get("/summary", getVehicleDashboard);

// Đăng ký gửi xe
router.get("/requests", getVehicleRequests);
router.get("/requests/:id", getVehicleRequestDetail);
router.post("/requests/:id/approve", approveVehicle);
router.post("/requests/:id/reject", rejectVehicle);

// Phương tiện
router.get("/vehicles", getVehicles);

// Bãi xe
router.get("/parking", getVehicleParkingMap);
router.get("/parking-map", getVehicleParkingMap);
router.get("/parking/available", getAvailableSlots);
router.get("/available-slots", getAvailableSlots);
router.get("/active", getActiveVehicles);
router.get("/areas", getParkingAreas);

// Thu hồi
router.post("/active/:id/revoke", revokeVehicle);
router.patch("/:id/revoke", revokeVehicle);

export default router;
