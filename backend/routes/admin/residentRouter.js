import { Router } from "express";
import {changeResident, getResidents,setResidents,getApartments, deleteResidentController} from "../../controllers/residentController.js"
const router = Router();

router.get('/residents/resident',getResidents);
router.get('/residents/apartment',getApartments)
router.post('/residents/',setResidents);
router.put('/residents/:id',changeResident)
router.delete('/residents/:id',deleteResidentController)
export default router;