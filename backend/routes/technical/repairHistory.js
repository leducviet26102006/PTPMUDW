
import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../../config/database.js";

const router = Router();

// =====================================================
// GET /repair-history
// LẤY LỊCH SỬ CÔNG VIỆC CỦA KỸ THUẬT VIÊN ĐĂNG NHẬP
// =====================================================
router.get("/repair-history", async (req, res) => {
    try {
        // 1. Lấy mã kỹ thuật viên từ JWT
        const maKyThuat = Number(req.user?.maKyThuat);

        if (!Number.isInteger(maKyThuat) || maKyThuat <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên."
            });
        }

        const pool = await connectDB();

        // 2. Lấy danh sách công việc đã được phân công
        const result = await pool.request()
            .input("maKyThuat", sql.Int, maKyThuat)
            .query(`
                SELECT
                    -- Mã công việc
                    pc.MaPhanCong,
                    pc.MaPhanCong AS MaLichSu,
                    pc.MaYeuCau,

                    -- Thông tin phân công
                    pc.MaKyThuat,
                    pc.NgayPhanCong,
                    pc.NgayHoanThanh,
                    pc.TrangThai AS TrangThaiPhanCong,
                    pc.GhiChu,

                    -- Nội dung yêu cầu sửa chữa
                    yc.TieuDe,
                    yc.TieuDe AS TenCongViec,
                    yc.MoTa,
                    yc.MoTa AS MoTaChiTiet,
                    yc.LoaiSuCo,
                    yc.MucDoUuTien,
                    yc.DiemUuTienAI,
                    yc.NgayGui,
                    yc.TrangThai AS TrangThaiYeuCau,
                    yc.KetQuaXuLy,
                    yc.LyDoTuChoi,

                    -- Trạng thái hiển thị trên giao diện
                    CASE
                        WHEN yc.TrangThai = 'TU_CHOI'
                            THEN 'TU_CHOI'
                        ELSE pc.TrangThai
                    END AS TrangThai,

                    -- Thông tin mặt bằng
                    mb.MaMatBang,
                    mb.MaSo AS MaSoMatBang,
                    CONCAT(
                        tn.TenToaNha,
                        N' - Tầng ',
                        tg.SoTang,
                        N' - ',
                        mb.MaSo
                    ) AS TenMatBang,

                    mb.LoaiMatBang,
                    mb.ViTri,
                    tg.SoTang,
                    tn.TenToaNha,
                    tn.DiaChi AS DiaChiToaNha,

                    -- Kỹ thuật viên thực hiện
                    kt.HoTen AS TenKyThuat,

                    -- Người gửi yêu cầu
                    cd.HoTen AS HoTenCuDan,
                    ct.TenCongTy,

                    COALESCE(
                        cd.HoTen,
                        ct.TenCongTy,
                        N'Không xác định'
                    ) AS NguoiYeuCau,

                    COALESCE(
                        cd.HoTen,
                        ct.TenCongTy,
                        N'Không xác định'
                    ) AS TenNguoiYeuCau

                FROM PhanCongKyThuat pc

                INNER JOIN YeuCauSuaChua yc
                    ON yc.MaYeuCau = pc.MaYeuCau

                INNER JOIN KyThuat kt
                    ON kt.MaKyThuat = pc.MaKyThuat

                INNER JOIN MatBang mb
                    ON mb.MaMatBang = yc.MaMatBang

                INNER JOIN Tang tg
                    ON tg.MaTang = mb.MaTang

                INNER JOIN ToaNha tn
                    ON tn.MaToaNha = tg.MaToaNha

                LEFT JOIN CuDan cd
                    ON cd.MaCuDan = yc.MaCuDan

                LEFT JOIN CongTy ct
                    ON ct.MaCongTy = yc.MaCongTy

                WHERE pc.MaKyThuat = @maKyThuat

                ORDER BY
                    COALESCE(
                        pc.NgayHoanThanh,
                        pc.NgayPhanCong
                    ) DESC,
                    pc.MaPhanCong DESC
            `);

        // 3. Trả kết quả
        return res.status(200).json({
            success: true,
            message: "Lấy lịch sử sửa chữa thành công.",
            data: result.recordset
        });

    } catch (error) {
        console.error("Lỗi API lịch sử sửa chữa:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi khi lấy lịch sử sửa chữa."
        });
    }
});

export default router;
