
import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../../config/database.js";

const router = Router();

// =====================================================
// GET /dashboard
// DASHBOARD DÀNH CHO KỸ THUẬT VIÊN
// =====================================================
router.get("/dashboard", async (req, res) => {
    try {
        // Lấy mã kỹ thuật viên từ JWT
        const maKyThuat = Number(req.user?.maKyThuat);

        if (!Number.isInteger(maKyThuat) || maKyThuat <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên."
            });
        }

        const pool = await connectDB();

        const createRequest = () => {
            return pool.request().input(
                "maKyThuat",
                sql.Int,
                maKyThuat
            );
        };

        // =================================================
        // 1. THÔNG TIN KỸ THUẬT VIÊN VÀ THỐNG KÊ
        // =================================================
        const summaryResult = await createRequest().query(`
            SELECT
                kt.MaKyThuat,
                kt.HoTen,
                kt.SDT,
                kt.Email,
                kt.ChuyenMon,
                kt.TrangThai AS TrangThaiKyThuat,

                tk.Email AS EmailTaiKhoan,
                tk.TrangThai AS TrangThaiTaiKhoan,

                COUNT(
                    CASE
                        WHEN pc.TrangThai IN (
                            'DA_PHAN_CONG',
                            'DANG_XU_LY',
                            'HOAN_THANH'
                        )
                        THEN pc.MaPhanCong
                    END
                ) AS TongCongViec,

                COUNT(
                    CASE
                        WHEN pc.TrangThai = 'DA_PHAN_CONG'
                        THEN pc.MaPhanCong
                    END
                ) AS ChoTiepNhan,

                COUNT(
                    CASE
                        WHEN pc.TrangThai = 'DANG_XU_LY'
                        THEN pc.MaPhanCong
                    END
                ) AS DangXuLy,

                COUNT(
                    CASE
                        WHEN pc.TrangThai = 'HOAN_THANH'
                        THEN pc.MaPhanCong
                    END
                ) AS DaHoanThanh

            FROM KyThuat kt

            LEFT JOIN TaiKhoan tk
                ON tk.MaKyThuat = kt.MaKyThuat

            LEFT JOIN PhanCongKyThuat pc
                ON pc.MaKyThuat = kt.MaKyThuat

            WHERE kt.MaKyThuat = @maKyThuat

            GROUP BY
                kt.MaKyThuat,
                kt.HoTen,
                kt.SDT,
                kt.Email,
                kt.ChuyenMon,
                kt.TrangThai,
                tk.Email,
                tk.TrangThai
        `);

        if (summaryResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy kỹ thuật viên."
            });
        }

        const technician = summaryResult.recordset[0];

        const assigned = Number(technician.TongCongViec);
        const pending = Number(technician.ChoTiepNhan);
        const inProgress = Number(technician.DangXuLy);
        const completed = Number(technician.DaHoanThanh);

        // =================================================
        // 2. CÔNG VIỆC CẦN CHÚ Ý
        // Lấy các công việc chưa hoàn thành
        // =================================================
        const priorityResult = await createRequest().query(`
            SELECT TOP (5)
                pc.MaPhanCong,
                pc.MaYeuCau,
                pc.NgayPhanCong,
                pc.TrangThai AS TrangThaiPhanCong,
                pc.GhiChu AS GhiChuPhanCong,

                yc.TieuDe,
                yc.MoTa,
                yc.LoaiSuCo,
                yc.MucDoUuTien,
                yc.DiemUuTienAI,
                yc.NgayGui,
                yc.TrangThai AS TrangThaiYeuCau,

                mb.MaMatBang,
                mb.MaSo AS MaSoMatBang,
                mb.LoaiMatBang,

                tg.SoTang,
                tn.TenToaNha,

                COALESCE(
                    cd.HoTen,
                    ct.TenCongTy,
                    N'Không xác định'
                ) AS NguoiYeuCau

            FROM PhanCongKyThuat pc

            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau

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

            WHERE
                pc.MaKyThuat = @maKyThuat
                AND pc.TrangThai IN (
                    'DA_PHAN_CONG',
                    'DANG_XU_LY'
                )

            ORDER BY
                CASE yc.MucDoUuTien
                    WHEN 'KHAN_CAP' THEN 1
                    WHEN 'CAO' THEN 2
                    WHEN 'BINH_THUONG' THEN 3
                    WHEN 'THAP' THEN 4
                    ELSE 5
                END,
                ISNULL(yc.DiemUuTienAI, 0) DESC,
                yc.NgayGui ASC
        `);

        // =================================================
        // 3. HOẠT ĐỘNG GẦN ĐÂY
        // Lấy các lần được phân công hoặc hoàn thành
        // =================================================
        const activityResult = await createRequest().query(`
            SELECT TOP (5)
                pc.MaPhanCong,
                pc.MaYeuCau,
                pc.TrangThai AS TrangThaiPhanCong,
                pc.NgayPhanCong,
                pc.NgayHoanThanh,
                pc.GhiChu,

                yc.TieuDe,
                yc.MucDoUuTien,

                mb.MaSo AS MaSoMatBang,
                tg.SoTang,
                tn.TenToaNha,

                CASE
                    WHEN pc.TrangThai = 'HOAN_THANH'
                        THEN N'Hoàn thành công việc'
                    ELSE N'Được phân công công việc'
                END AS HoatDong,

                COALESCE(
                    pc.NgayHoanThanh,
                    pc.NgayPhanCong
                ) AS NgayHoatDong

            FROM PhanCongKyThuat pc

            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau

            INNER JOIN MatBang mb
                ON mb.MaMatBang = yc.MaMatBang

            INNER JOIN Tang tg
                ON tg.MaTang = mb.MaTang

            INNER JOIN ToaNha tn
                ON tn.MaToaNha = tg.MaToaNha

            WHERE
                pc.MaKyThuat = @maKyThuat
                AND pc.TrangThai <> 'HUY'

            ORDER BY
                COALESCE(
                    pc.NgayHoanThanh,
                    pc.NgayPhanCong
                ) DESC
        `);

        // =================================================
        // 4. KHU VỰC ĐƯỢC PHÂN CÔNG
        // =================================================
        const areaResult = await createRequest().query(`
            SELECT DISTINCT TOP (8)
                tn.TenToaNha,
                tg.SoTang,
                mb.MaSo

            FROM PhanCongKyThuat pc

            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau

            INNER JOIN MatBang mb
                ON mb.MaMatBang = yc.MaMatBang

            INNER JOIN Tang tg
                ON tg.MaTang = mb.MaTang

            INNER JOIN ToaNha tn
                ON tn.MaToaNha = tg.MaToaNha

            WHERE
                pc.MaKyThuat = @maKyThuat
                AND pc.TrangThai <> 'HUY'

            ORDER BY
                tn.TenToaNha,
                tg.SoTang,
                mb.MaSo
        `);

        const assignedArea = areaResult.recordset.length > 0
            ? areaResult.recordset.map(item =>
                `${item.TenToaNha} - Tầng ${item.SoTang} - ${item.MaSo}`
            ).join(", ")
            : "Chưa có khu vực được phân công";

        // =================================================
        // 5. TRẢ KẾT QUẢ
        // =================================================
        return res.status(200).json({
            success: true,
            message: "Lấy dữ liệu Dashboard kỹ thuật thành công.",

            data: {
                technician: {
                    MaKyThuat: technician.MaKyThuat,
                    HoTen: technician.HoTen,
                    SDT: technician.SDT,
                    Email: technician.Email,
                    ChuyenMon: technician.ChuyenMon,
                    TrangThai: technician.TrangThaiKyThuat,
                    TrangThaiTaiKhoan: technician.TrangThaiTaiKhoan,
                    EmailTaiKhoan: technician.EmailTaiKhoan
                },

                stats: {
                    assigned,
                    pending,
                    inProgress,
                    completed
                },

                priorityWorkList: priorityResult.recordset,

                recentActivityList: activityResult.recordset,

                assignedArea,

                workSummary:
                    `${completed} hoàn thành, ` +
                    `${inProgress} đang xử lý, ` +
                    `${pending} chờ tiếp nhận.`
            }
        });

    } catch (error) {
        console.error("Lỗi API Dashboard kỹ thuật:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi khi lấy dữ liệu Dashboard kỹ thuật."
        });
    }
});

export default router;
