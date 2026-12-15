import { Router } from "express";
import { getFloorPlan } from "../../controllers/floorPlanController.js";

const router = Router();
router.get("/floor/:floor", getFloorPlan);

export default router;