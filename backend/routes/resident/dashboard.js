
import { Router } from "express";
import { connectDB } from "../../config/database.js";

const router = Router();

// API lấy dữ liệu tổng quan của cư dân đang đăng nhập
router.get("/dashboard", async (req, res) => {
    try {
        // 1. Lấy mã cư dân từ thông tin được giải mã từ JWT
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

        // 2. Lấy thông tin cá nhân cư dân
        const residentResult = await pool.request()
            .input("maCuDan", maCuDan)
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
                message: "Không tìm thấy cư dân"
            });
        }

        // 3. Lấy các mặt bằng cư dân đang thực tế cư trú
        const apartmentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang,

                    tang.MaTang,
                    tang.SoTang,

                    tn.MaToaNha,
                    tn.TenToaNha,

                    cdm.NgayBatDau,
                    cdm.NgayKetThuc,

                    N'Đang cư trú' AS TrangThaiCuTru,

                    hd.MaHopDong,
                    hd.TrangThai AS TrangThaiHopDong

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
                        h.NgayBatDau

                    FROM HopDong h

                    WHERE h.MaMatBang = mb.MaMatBang
                        AND h.TrangThai = 'HIEU_LUC'
                        AND (
                            h.NgayKetThuc IS NULL
                            OR h.NgayKetThuc >= CAST(GETDATE() AS DATE)
                        )

                    ORDER BY h.NgayBatDau DESC
                ) hd

                WHERE cdm.MaCuDan = @maCuDan
                    AND (
                        cdm.NgayKetThuc IS NULL
                        OR cdm.NgayKetThuc >= CAST(GETDATE() AS DATE)
                    )

                ORDER BY cdm.NgayBatDau DESC
            `);

        // 4. Thống kê hóa đơn
        const invoiceStatsResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongHoaDon,

                    COALESCE(SUM(
                        CASE
                            WHEN hd.TrangThai = 'DA_THAN_TOAN'
                            THEN 1 ELSE 0
                        END
                    ), 0) AS DaThanhToan,

                    COALESCE(SUM(
                        CASE
                            WHEN hd.TrangThai IN (
                                'CHUA_THAN_TOAN',
                                'THANH_TOAN_MOT_PHAN',
                                'QUA_HAN'
                            )
                            THEN 1 ELSE 0
                        END
                    ), 0) AS ChuaThanhToan

                FROM HoaDon hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                WHERE h.MaCuDan = @maCuDan
            `);

        // 5. Lấy 5 hóa đơn gần đây
        const recentInvoicesResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT TOP 5
                    hd.MaHoaDon,
                    hd.NgayLap,
                    hd.TongTien,
                    hd.TrangThai

                FROM HoaDon hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                WHERE h.MaCuDan = @maCuDan

                ORDER BY hd.NgayLap DESC
            `);

        // 6. Thống kê số lượng phương tiện
        const vehicleStatsResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    COALESCE(
                        SUM(COALESCE(dk.SoLuong, 1)),
                        0
                    ) AS TongPhuongTien

                FROM DangKyDichVu dk

                INNER JOIN DichVu dv
                    ON dk.MaDichVu = dv.MaDichVu

                WHERE dk.MaCuDan = @maCuDan
                    AND dv.LoaiDichVu = 'GUI_XE'
                    AND dk.TrangThai IN (
                        'DA_DUYET',
                        'DANG_SU_DUNG'
                    )
            `);

        // 7. Thống kê yêu cầu bảo trì
        const maintenanceStatsResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongYeuCau

                FROM YeuCauSuaChua

                WHERE MaCuDan = @maCuDan
            `);

        // 8. Lấy 5 yêu cầu bảo trì gần đây
        const recentMaintenanceResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT TOP 5
                    yc.MaYeuCau,
                    yc.TieuDe,
                    yc.NgayGui,
                    yc.TrangThai,
                    mb.MaSo

                FROM YeuCauSuaChua yc

                LEFT JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang

                WHERE yc.MaCuDan = @maCuDan

                ORDER BY yc.NgayGui DESC
            `);

        // 9. Lấy kết quả thống kê
        const invoiceStats =
            invoiceStatsResult.recordset[0] || {};

        const vehicleStats =
            vehicleStatsResult.recordset[0] || {};

        const maintenanceStats =
            maintenanceStatsResult.recordset[0] || {};

        const tongPhuongTien =
            Number(vehicleStats.TongPhuongTien) || 0;

        // 10. Trả dữ liệu về frontend
        return res.status(200).json({
            success: true,

            data: {
                resident: residentResult.recordset[0],

                danhSachMatBang: apartmentResult.recordset,

                thongKeHoaDon: {
                    tong: invoiceStats.TongHoaDon || 0,
                    daThanhToan: invoiceStats.DaThanhToan || 0,
                    chuaThanhToan: invoiceStats.ChuaThanhToan || 0
                },

                hoaDonGanDay: recentInvoicesResult.recordset,

                tongPhuongTien: tongPhuongTien,

                thongKePhuongTien: {
                    tong: tongPhuongTien
                },

                thongKeBaoTri: {
                    tong: maintenanceStats.TongYeuCau || 0
                },

                baoTriGanDay: recentMaintenanceResult.recordset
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
