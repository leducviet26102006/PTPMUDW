import { Router } from "express";
const router = Router();
router.post("/api/logout", (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                message: "Đăng xuất thất bại"
            });
        }
        
        res.clearCookie("QLToaNha.sid");
        return res.status(200).json({
            message: "Đăng xuất thành công"
        });
    });

});
export default router;