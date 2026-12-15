import { Router } from "express";
import {changeResident, getResidents,setResidents,getApartments, deleteResidentController} from "../../controllers/residentController.js"
const router = Router();

router.get('/resident',getResidents);
router.get('/apartment',getApartments)
router.post('/',setResidents);
router.put('/:id',changeResident)
router.delete('/:id',deleteResidentController)
export default router;