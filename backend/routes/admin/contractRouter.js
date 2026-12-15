import express from "express";

import {
    getSummary,
    getContracts,
    getDetail,
    create,
    update,
    remove,
    getOptions
} from "../../controllers/contractController.js";

const router = express.Router();

router.get("/summary", getSummary);
router.get("/options", getOptions);
router.get("/", getContracts);

router.get("/:id", getDetail);
router.post("/", create);
router.put("/:id", update);
router.delete("/:id", remove);
export default router;