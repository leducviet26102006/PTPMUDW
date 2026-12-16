
import { Router } from "express";
import { connectDB } from "../../config/database.js";

const router = Router();

// API lấy hồ sơ cư dân đang đăng nhập
router.get("/profile", async (req, res) => {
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

        // Lấy thông tin cá nhân
        const residentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    MaCuDan,
                    HoTen,
                    NgaySinh,
                    GioiTinh,
                    CCCD,
                    SDT,
                    Email,
                    NgayDangKy,
                    TrangThai
                FROM CuDan
                WHERE MaCuDan = @maCuDan
            `);

        if (residentResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy cư dân"
            });
        }

        // Lấy danh sách căn hộ đang có hợp đồng hiệu lực
        const apartmentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    mb.MaSo,
                    mb.LoaiMatBang,
                    tang.SoTang,
                    tn.TenToaNha,
                    tn.DiaChi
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

        return res.status(200).json({
            success: true,
            data: {
                resident: residentResult.recordset[0],
                apartments: apartmentResult.recordset
            }
        });

    } catch (error) {
        console.error("Lỗi lấy hồ sơ cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy thông tin hồ sơ cư dân"
        });
    }
});


// API cập nhật hồ sơ cư dân
router.put("/profile", async (req, res) => {
    try {
        // Lấy mã cư dân từ thông tin JWT đã được giải mã
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const {
            hoTen,
            ngaySinh,
            gioiTinh,
            sdt,
            email
        } = req.body;

        // Kiểm tra dữ liệu đầu vào
        if (!hoTen || !hoTen.trim()) {
            return res.status(400).json({
                success: false,
                message: "Họ tên không được để trống"
            });
        }

        if (sdt && !/^[0-9]{9,11}$/.test(sdt.trim())) {
            return res.status(400).json({
                success: false,
                message: "Số điện thoại không hợp lệ"
            });
        }

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Email không hợp lệ"
            });
        }

        const pool = await connectDB();

        // Chỉ cập nhật thông tin được phép chỉnh sửa
        const result = await pool.request()
            .input("maCuDan", maCuDan)
            .input("hoTen", hoTen.trim())
            .input("ngaySinh", ngaySinh || null)
            .input("gioiTinh", gioiTinh || null)
            .input("sdt", sdt?.trim() || null)
            .input("email", email?.trim() || null)
            .query(`
                UPDATE CuDan
                SET
                    HoTen = @hoTen,
                    NgaySinh = @ngaySinh,
                    GioiTinh = @gioiTinh,
                    SDT = @sdt,
                    Email = @email
                WHERE MaCuDan = @maCuDan;

                SELECT @@ROWCOUNT AS affectedRows;
            `);

        if (result.recordset[0].affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy cư dân để cập nhật"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Cập nhật hồ sơ thành công"
        });

    } catch (error) {
        console.error("Lỗi cập nhật hồ sơ cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi cập nhật hồ sơ cư dân"
        });
    }
});

export default router;
