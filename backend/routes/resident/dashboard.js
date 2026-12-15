
import { Router } from "express";
import { connectDB } from "../../config/database.js";

const router = Router();

// API lấy dữ liệu tổng quan của cư dân đang đăng nhập
router.get("/dashboard", async (req, res) => {
    try {
        // Lấy mã cư dân từ session
        const maCuDan = req.session.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

        // 1. Lấy thông tin cá nhân cư dân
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

        // 2. Lấy tất cả mặt bằng có hợp đồng đang hiệu lực
        const apartmentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    hd.MaHopDong,
                    hd.TrangThai AS TrangThaiHopDong,
                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang,
                    tang.SoTang,
                    tn.TenToaNha
                FROM HopDong hd
                INNER JOIN MatBang mb
                    ON hd.MaMatBang = mb.MaMatBang
                INNER JOIN Tang tang
                    ON mb.MaTang = tang.MaTang
                INNER JOIN ToaNha tn
                    ON tang.MaToaNha = tn.MaToaNha
                WHERE hd.MaCuDan = @maCuDan
                    AND hd.TrangThai = 'HIEU_LUC'
                    AND (
                        hd.NgayKetThuc IS NULL
                        OR hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
                    )
                ORDER BY hd.NgayBatDau DESC
            `);

        // 3. Thống kê hóa đơn
        const invoiceStatsResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongHoaDon,
                    SUM(
                        CASE
                            WHEN hd.TrangThai = 'DA_THANH_TOAN'
                            THEN 1 ELSE 0
                        END
                    ) AS DaThanhToan,
                    SUM(
                        CASE
                            WHEN hd.TrangThai IN (
                                'CHUA_THANH_TOAN',
                                'THANH_TOAN_MOT_PHAN',
                                'QUA_HAN'
                            )
                            THEN 1 ELSE 0
                        END
                    ) AS ChuaThanhToan
                FROM HoaDon hd
                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong
                WHERE h.MaCuDan = @maCuDan
            `);

        // 4. Lấy 5 hóa đơn gần đây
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

        // 5. Thống kê yêu cầu bảo trì
        const maintenanceStatsResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    COUNT(*) AS TongYeuCau
                FROM YeuCauSuaChua
                WHERE MaCuDan = @maCuDan
            `);

        // 6. Lấy 5 yêu cầu bảo trì gần đây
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

        const invoiceStats = invoiceStatsResult.recordset[0] || {};
        const maintenanceStats = maintenanceStatsResult.recordset[0] || {};

        return res.status(200).json({
            success: true,
            data: {
                resident: residentResult.recordset[0],

                // Danh sách mặt bằng đang thuê
                danhSachMatBang: apartmentResult.recordset,

                // Thống kê hóa đơn
                thongKeHoaDon: {
                    tong: invoiceStats.TongHoaDon || 0,
                    daThanhToan: invoiceStats.DaThanhToan || 0,
                    chuaThanhToan: invoiceStats.ChuaThanhToan || 0
                },

                // Danh sách hóa đơn gần đây
                hoaDonGanDay: recentInvoicesResult.recordset,

                // Thống kê bảo trì
                thongKeBaoTri: {
                    tong: maintenanceStats.TongYeuCau || 0
                },

                // Danh sách yêu cầu bảo trì gần đây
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
