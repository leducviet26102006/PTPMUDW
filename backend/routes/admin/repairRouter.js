import { Router } from "express";
import { getQueueUpdated, getRepairByID,getRepairAssignments, getRepairStatistics, getRepairActivityLogs } from "../../controllers/repairController.js";

const router = Router();

router.get('/queue',getQueueUpdated);
router.get('/repair-assignments',getRepairAssignments);
router.get("/statistics",getRepairStatistics);
router.get( "/activity-logs", getRepairActivityLogs);
router.get('/:id',getRepairByID);
export default router;