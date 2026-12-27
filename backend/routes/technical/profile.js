
import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../../config/database.js";

const router = Router();

// =====================================================
// GET /profile
// LẤY THÔNG TIN HỒ SƠ KỸ THUẬT VIÊN ĐANG ĐĂNG NHẬP
// =====================================================
router.get("/profile", async (req, res) => {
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

        // ---------------------------------------------
        // 1. TRUY VẤN HỒ SƠ VÀ TÀI KHOẢN
        // ---------------------------------------------
        const result = await pool.request()
            .input("maKyThuat", sql.Int, maKyThuat)
            .query(`
                SELECT
                    -- Thông tin kỹ thuật viên
                    kt.MaKyThuat,
                    kt.HoTen,
                    kt.SDT,
                    kt.Email,
                    kt.ChuyenMon,
                    kt.NgayVaoLam,
                    kt.TrangThai AS TrangThaiKyThuat,

                    -- Thông tin tài khoản
                    tk.MaTaiKhoan,
                    tk.TenDangNhap,
                    tk.HoTen AS HoTenTaiKhoan,
                    tk.SDT AS SDTTaiKhoan,
                    tk.Email AS EmailTaiKhoan,
                    tk.MaVaiTro,
                    tk.TrangThai AS TrangThaiTaiKhoan,

                    -- Tên vai trò
                    vt.TenVaiTro

                FROM KyThuat kt

                LEFT JOIN TaiKhoan tk
                    ON tk.MaKyThuat = kt.MaKyThuat

                LEFT JOIN VaiTro vt
                    ON vt.MaVaiTro = tk.MaVaiTro

                WHERE kt.MaKyThuat = @maKyThuat
            `);

        // ---------------------------------------------
        // 2. KIỂM TRA KẾT QUẢ
        // ---------------------------------------------
        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hồ sơ kỹ thuật viên."
            });
        }

        const row = result.recordset[0];

        // ---------------------------------------------
        // 3. CHUẨN HÓA DỮ LIỆU TRẢ VỀ
        // ---------------------------------------------
        const profile = {
            // Thông tin cá nhân
            MaKyThuat: row.MaKyThuat,
            MaNhanVien: row.MaKyThuat,

            HoTen: row.HoTen,
            SDT: row.SDT || row.SDTTaiKhoan || null,

            Email: row.Email || row.EmailTaiKhoan || null,
            EmailTaiKhoan: row.EmailTaiKhoan || null,

            ChuyenMon: row.ChuyenMon || null,
            NgayVaoLam: row.NgayVaoLam || null,
            TrangThaiKyThuat: row.TrangThaiKyThuat,

            // Các trường không có trong database mới
            NgaySinh: null,
            GioiTinh: null,
            DiaChi: null,
            TenBoPhan: null,

            // Thông tin chức vụ và vai trò
            ChucVu: "Kỹ thuật viên",
            MaVaiTro: row.MaVaiTro,
            TenVaiTro: row.TenVaiTro || "KYTHUAT",

            // Thông tin tài khoản
            MaTaiKhoan: row.MaTaiKhoan,
            TenDangNhap: row.TenDangNhap,

            TrangThai: row.TrangThaiTaiKhoan,
            TrangThaiTaiKhoan: row.TrangThaiTaiKhoan
        };

        // ---------------------------------------------
        // 4. TRẢ KẾT QUẢ
        // ---------------------------------------------
        return res.status(200).json({
            success: true,
            message: "Lấy thông tin hồ sơ kỹ thuật viên thành công.",
            data: profile
        });

    } catch (error) {
        console.error("Lỗi API hồ sơ kỹ thuật:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi khi lấy thông tin hồ sơ kỹ thuật viên."
        });
    }
});

export default router;
