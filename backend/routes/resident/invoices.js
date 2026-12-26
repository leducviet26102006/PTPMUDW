import { Router } from "express";
import { connectDB } from "../../config/database.js";

const router = Router();

// ==========================================
// API 1: LẤY DANH SÁCH HÓA ĐƠN CỦA CƯ DÂN
// GET /api/resident/invoices
// ==========================================
router.get("/invoices", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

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


// ==========================================
// API 2: THANH TOÁN HÓA ĐƠN
// POST /api/resident/invoices/:maHoaDon/pay
// ==========================================
router.post("/invoices/:maHoaDon/pay", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;
        const maHoaDon = Number.parseInt(req.params.maHoaDon, 10);

        // Kiểm tra thông tin cư dân
        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        // Kiểm tra mã hóa đơn
        if (!Number.isInteger(maHoaDon) || maHoaDon <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã hóa đơn không hợp lệ"
            });
        }

        const pool = await connectDB();

        /*
         * Chỉ cập nhật hóa đơn:
         * - Thuộc hợp đồng của cư dân đang đăng nhập.
         * - Đang ở trạng thái CHUA_THANH_TOAN,
         *   THANH_TOAN_MOT_PHAN hoặc QUA_HAN.
         *
         * OUTPUT trả lại thông tin hóa đơn sau khi cập nhật.
         */
        const updateResult = await pool.request()
            .input("maCuDan", maCuDan)
            .input("maHoaDon", maHoaDon)
            .query(`
                UPDATE hd
                SET hd.TrangThai = N'DA_THANH_TOAN'

                OUTPUT
                    INSERTED.MaHoaDon,
                    INSERTED.MaHopDong,
                    INSERTED.TongTien,
                    INSERTED.TrangThai,
                    INSERTED.ThangThanhToan

                FROM HoaDon hd
                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                WHERE
                    hd.MaHoaDon = @maHoaDon
                    AND h.MaCuDan = @maCuDan
                    AND hd.TrangThai IN (
                        N'CHUA_THANH_TOAN',
                        N'THANH_TOAN_MOT_PHAN',
                        N'QUA_HAN'
                    )
            `);

        // Cập nhật thành công
        if (updateResult.recordset.length > 0) {
            return res.status(200).json({
                success: true,
                message: "Thanh toán hóa đơn thành công",
                data: updateResult.recordset[0]
            });
        }

        // Không cập nhật được: kiểm tra hóa đơn có tồn tại và thuộc cư dân không
        const checkResult = await pool.request()
            .input("maCuDan", maCuDan)
            .input("maHoaDon", maHoaDon)
            .query(`
                SELECT
                    hd.MaHoaDon,
                    hd.TrangThai
                FROM HoaDon hd
                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong
                WHERE
                    hd.MaHoaDon = @maHoaDon
                    AND h.MaCuDan = @maCuDan
            `);

        // Không tồn tại hoặc không thuộc cư dân đang đăng nhập
        if (checkResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hóa đơn"
            });
        }

        const trangThai = String(
            checkResult.recordset[0].TrangThai || ""
        ).trim().toUpperCase();

        // Hóa đơn đã thanh toán
        if (trangThai === "DA_THANH_TOAN") {
            return res.status(409).json({
                success: false,
                message: "Hóa đơn này đã được thanh toán trước đó"
            });
        }

        // Hóa đơn đã bị hủy
        if (trangThai === "DA_HUY") {
            return res.status(400).json({
                success: false,
                message: "Không thể thanh toán hóa đơn đã bị hủy"
            });
        }

        return res.status(409).json({
            success: false,
            message: "Trạng thái hóa đơn hiện tại không thể thanh toán"
        });

    } catch (error) {
        console.error("Lỗi thanh toán hóa đơn cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi xử lý thanh toán hóa đơn"
        });
    }
});

export default router;