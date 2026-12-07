import {Router} from "express";
import { getHomeTaskListController ,getRecentActivitiesController,getHomeOverView} from "../../controllers/homeController.js";
const router = Router();

router.get('/home/overview',getHomeOverView);
router.get('/home/pending-tasks',getHomeTaskListController);
router.get('/home/recent-activities',getRecentActivitiesController);
export default router;