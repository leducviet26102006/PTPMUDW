
import { Router } from "express";
import { connectDB } from "../../config/database.js";

const router = Router();

// API lấy danh sách hóa đơn của cư dân đang đăng nhập
router.get("/invoices", async (req, res) => {
    try {
        // Lấy mã cư dân từ thông tin JWT đã được giải mã
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

        // Chỉ lấy hóa đơn thuộc hợp đồng của cư dân đang đăng nhập
        const result = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    hd.MaHoaDon,
                    hd.MaHopDong,
                    hd.NgayLap,
                    hd.ThangThanhToan,
                    hd.HanThanhToan,
                    hd.TongTien,
                    hd.TrangThai,
                    hd.GhiChu
                FROM HoaDon hd
                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong
                WHERE h.MaCuDan = @maCuDan
                ORDER BY hd.NgayLap DESC
            `);

        return res.status(200).json({
            success: true,
            data: result.recordset
        });

    } catch (error) {
        console.error("Lỗi lấy hóa đơn cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy danh sách hóa đơn"
        });
    }
});

export default router;
