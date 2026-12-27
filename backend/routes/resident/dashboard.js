import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";

const router = Router();

// =====================================================
// API DASHBOARD CƯ DÂN
// =====================================================
router.get("/dashboard", async (req, res) => {
    try {
        // 1. Lấy MaCuDan từ JWT
        const maCuDan = Number(req.user?.maCuDan);

        if (!Number.isInteger(maCuDan) || maCuDan <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân trong access token"
            });
        }

        const pool = await connectDB();

        // =================================================
        // 2. LẤY THÔNG TIN CÁ NHÂN
        // =================================================

        const residentResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    MaCuDan,
                    HoTen,
                    Email,
                    SDT
                FROM CuDan
                WHERE MaCuDan = @maCuDan
            `);

        if (residentResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        // =================================================
        // 3. LẤY DANH SÁCH MẶT BẰNG ĐANG CƯ TRÚ
        // =================================================
        // Dùng CuDanMatBang thay vì chỉ dựa vào HopDong.
        // Vì thành viên không nhất thiết là người đứng tên
        // hợp đồng thuê mặt bằng.

        const apartmentResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang,
                    mb.TrangThai AS TrangThaiMatBang,

                    tang.MaTang,
                    tang.SoTang,

                    tn.MaToaNha,
                    tn.TenToaNha,

                    cdm.VaiTro,
                    cdm.NgayBatDau,
                    cdm.NgayKetThuc,

                    N'Đang cư trú' AS TrangThaiCuTru,

                    hd.MaHopDong,
                    hd.TrangThai AS TrangThaiHopDong,
                    hd.NgayBatDau AS NgayBatDauHopDong,
                    hd.NgayKetThuc AS NgayKetThucHopDong

                FROM CuDanMatBang cdm

                INNER JOIN MatBang mb
                    ON cdm.MaMatBang = mb.MaMatBang

                INNER JOIN Tang tang
                    ON mb.MaTang = tang.MaTang

                INNER JOIN ToaNha tn
                    ON tang.MaToaNha = tn.MaToaNha

                OUTER APPLY (
                    SELECT TOP 1
                        h.MaHopDong,
                        h.TrangThai,
                        h.NgayBatDau,
                        h.NgayKetThuc

                    FROM HopDong h

                    WHERE h.MaMatBang = mb.MaMatBang
                      AND h.TrangThai = N'HIEU_LUC'
                      AND h.NgayBatDau <= CAST(GETDATE() AS DATE)
                      AND (
                            h.NgayKetThuc IS NULL
                            OR h.NgayKetThuc >= CAST(GETDATE() AS DATE)
                      )

                    ORDER BY
                        h.NgayBatDau DESC,
                        h.MaHopDong DESC
                ) hd

                WHERE cdm.MaCuDan = @maCuDan
                  AND cdm.NgayBatDau <= CAST(GETDATE() AS DATE)
                  AND (
                        cdm.NgayKetThuc IS NULL
                        OR cdm.NgayKetThuc >= CAST(GETDATE() AS DATE)
                  )

                ORDER BY cdm.NgayBatDau DESC
            `);

        // =================================================
        // 4. THỐNG KÊ HÓA ĐƠN
        // =================================================
        // Giữ quan hệ hóa đơn theo hợp đồng đứng tên cư dân.
        // Loại bỏ hóa đơn đã hủy khỏi thống kê.

        const invoiceStatsResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongHoaDon,

                    COALESCE(
                        SUM(
                            CASE
                                WHEN hd.TrangThai = N'DA_THANH_TOAN'
                                THEN 1
                                ELSE 0
                            END
                        ),
                        0
                    ) AS DaThanhToan,

                    COALESCE(
                        SUM(
                            CASE
                                WHEN hd.TrangThai IN (
                                    N'CHUA_THANH_TOAN',
                                    N'THANH_TOAN_MOT_PHAN',
                                    N'QUA_HAN'
                                )
                                THEN 1
                                ELSE 0
                            END
                        ),
                        0
                    ) AS ChuaThanhToan

                FROM HoaDon hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                WHERE h.MaCuDan = @maCuDan
                  AND hd.TrangThai <> N'DA_HUY'
            `);

        // =================================================
        // 5. LẤY 5 HÓA ĐƠN GẦN ĐÂY
        // =================================================

        const recentInvoicesResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT TOP 5
                    hd.MaHoaDon,
                    hd.MaHopDong,
                    hd.NgayLap,
                    hd.ThangThanhToan,
                    hd.HanThanhToan,
                    hd.TongTien,
                    hd.TrangThai

                FROM HoaDon hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                WHERE h.MaCuDan = @maCuDan
                  AND hd.TrangThai <> N'DA_HUY'

                ORDER BY
                    hd.NgayLap DESC,
                    hd.MaHoaDon DESC
            `);

        // =================================================
        // 6. THỐNG KÊ PHƯƠNG TIỆN
        // =================================================
        // Schema mới:
        // PhuongTien -> DangKyGuiXe
        //
        // Chỉ đếm phương tiện đang gửi xe.
        // DANG_GUI là trạng thái gửi xe đang hoạt động.

        const vehicleStatsResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    COUNT(DISTINCT pt.MaPhuongTien)
                        AS TongPhuongTien

                FROM PhuongTien pt

                WHERE pt.MaCuDan = @maCuDan

                  AND EXISTS (
                      SELECT 1
                      FROM DangKyGuiXe dk

                      WHERE dk.MaPhuongTien = pt.MaPhuongTien
                        AND dk.TrangThai = N'DANG_GUI'
                        AND dk.NgayBatDau <= CAST(GETDATE() AS DATE)
                        AND (
                            dk.NgayKetThuc IS NULL
                            OR dk.NgayKetThuc >= CAST(GETDATE() AS DATE)
                        )
                  )
            `);

        // =================================================
        // 7. THỐNG KÊ YÊU CẦU BẢO TRÌ
        // =================================================

        const maintenanceStatsResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongYeuCau

                FROM YeuCauSuaChua

                WHERE MaCuDan = @maCuDan
            `);

        // =================================================
        // 8. LẤY 5 YÊU CẦU BẢO TRÌ GẦN ĐÂY
        // =================================================

        const recentMaintenanceResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT TOP 5
                    yc.MaYeuCau,
                    yc.MaMatBang,
                    yc.TieuDe,
                    yc.MoTa,
                    yc.LoaiSuCo,
                    yc.MucDoUuTien,
                    yc.NgayGui,
                    yc.TrangThai,

                    mb.MaSo,
                    mb.LoaiMatBang

                FROM YeuCauSuaChua yc

                LEFT JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang

                WHERE yc.MaCuDan = @maCuDan

                ORDER BY
                    yc.NgayGui DESC,
                    yc.MaYeuCau DESC
            `);

        // =================================================
        // 9. TỔNG HỢP KẾT QUẢ
        // =================================================

        const invoiceStats =
            invoiceStatsResult.recordset[0] || {};

        const vehicleStats =
            vehicleStatsResult.recordset[0] || {};

        const maintenanceStats =
            maintenanceStatsResult.recordset[0] || {};

        const tongPhuongTien =
            Number(vehicleStats.TongPhuongTien) || 0;

        // =================================================
        // 10. TRẢ DỮ LIỆU VỀ FRONTEND
        // =================================================

        return res.status(200).json({
            success: true,

            data: {
                resident: residentResult.recordset[0],

                danhSachMatBang:
                    apartmentResult.recordset,

                thongKeHoaDon: {
                    tong: Number(invoiceStats.TongHoaDon) || 0,
                    daThanhToan: Number(invoiceStats.DaThanhToan) || 0,
                    chuaThanhToan: Number(invoiceStats.ChuaThanhToan) || 0
                },

                hoaDonGanDay:
                    recentInvoicesResult.recordset,

                tongPhuongTien:
                    tongPhuongTien,

                thongKePhuongTien: {
                    tong: tongPhuongTien
                },

                thongKeBaoTri: {
                    tong: Number(maintenanceStats.TongYeuCau) || 0
                },

                baoTriGanDay:
                    recentMaintenanceResult.recordset
            }
        });

    } catch (error) {
        console.error("Lỗi Dashboard cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy dữ liệu Dashboard"
        });
    }
});

export default router;