import {Router} from "express";
import { getHomeTaskListController ,getRecentActivitiesController,getHomeOverView} from "../../controllers/homeController.js";
const router = Router();

router.get('/overview',getHomeOverView);
router.get('/pending-tasks',getHomeTaskListController);
router.get('/recent-activities',getRecentActivitiesController);
export default router;