
import { Router } from "express";

const router = Router();

router.post("/api/logout", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "Đăng xuất thành công"
    });
});

export default router;
