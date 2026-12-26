import { Router } from "express";
import { vehicleController } from "../../controllers/vehicle.controller.js";

const router = Router();

router.get("/summary", vehicleController.summary);
router.get("/requests", vehicleController.listRequests);
router.get("/requests/:id", vehicleController.getRequest);
router.get("/parking-map", vehicleController.parkingMap);
router.get("/available-slots", vehicleController.availableSlots);
router.get("/active", vehicleController.active);
router.patch("/requests/:id/approve", vehicleController.approve);
router.patch("/requests/:id/reject", vehicleController.reject);
router.patch("/:id/revoke", vehicleController.revoke);

export default router;
