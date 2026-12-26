
import { Router } from "express";

import {
    getFloorPlan,
    getFloorPlanDetail,
    remindPayment
} from "../../controllers/floorPlanController.js";

const router = Router();

router.get("/floor/:floor", getFloorPlan);
router.get("/detail/:maMatBang", getFloorPlanDetail);
router.post("/remind-payment", remindPayment);

export default router;
