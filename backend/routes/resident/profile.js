import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";
import bcrypt from "bcrypt";

const router = Router();


// =====================================================
// GET /profile
// LẤY HỒ SƠ CƯ DÂN, CHỦ HỘ VÀ THÀNH VIÊN
// =====================================================

router.get("/profile", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy mã cư dân trong access token"
            });
        }

        const pool = await connectDB();

        // 1. Lấy thông tin cá nhân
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
                    TrangThai
                FROM CuDan
                WHERE MaCuDan = @maCuDan
            `);

        if (residentResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        // 2. Lấy danh sách mặt bằng cư dân đang sinh sống
        const apartmentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    cdm.MaCuDanMatBang,
                    cdm.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang,
                    mb.TrangThai AS TrangThaiMatBang,
                    tang.SoTang,
                    tn.TenToaNha,
                    tn.DiaChi,
                    cdm.VaiTro,
                    cdm.NgayBatDau AS NgayThamGia
                FROM CuDanMatBang cdm

                INNER JOIN MatBang mb
                    ON cdm.MaMatBang = mb.MaMatBang

                INNER JOIN Tang tang
                    ON mb.MaTang = tang.MaTang

                INNER JOIN ToaNha tn
                    ON tang.MaToaNha = tn.MaToaNha

                WHERE cdm.MaCuDan = @maCuDan
                  AND cdm.NgayKetThuc IS NULL
                  AND cdm.NgayBatDau <= CAST(GETDATE() AS DATE)

                ORDER BY cdm.NgayBatDau DESC
            `);

        // 3. Lấy chủ hộ và toàn bộ thành viên
        const memberResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    cdm.MaMatBang,
                    cd.MaCuDan,
                    cd.HoTen,
                    cd.SDT,
                    cd.Email,
                    cdm.VaiTro,
                    cdm.NgayBatDau AS NgayThamGia

                FROM CuDanMatBang cdm

                INNER JOIN CuDan cd
                    ON cdm.MaCuDan = cd.MaCuDan

                WHERE cdm.MaMatBang IN (
                    SELECT MaMatBang
                    FROM CuDanMatBang
                    WHERE MaCuDan = @maCuDan
                      AND NgayKetThuc IS NULL
                      AND NgayBatDau <= CAST(GETDATE() AS DATE)
                )
                  AND cdm.NgayKetThuc IS NULL
                  AND cdm.NgayBatDau <= CAST(GETDATE() AS DATE)

                ORDER BY
                    cdm.MaMatBang,
                    CASE
                        WHEN cdm.VaiTro = N'CHU_HO' THEN 0
                        ELSE 1
                    END,
                    cd.HoTen
            `);

        // 4. Gom thành viên theo MaMatBang
        const membersByApartment = new Map();

        for (const member of memberResult.recordset) {
            const maMatBang = member.MaMatBang;

            if (!membersByApartment.has(maMatBang)) {
                membersByApartment.set(maMatBang, []);
            }

            membersByApartment.get(maMatBang).push(member);
        }

        // 5. Gắn chủ hộ và thành viên vào căn hộ
        const apartments = apartmentResult.recordset.map(apartment => {
            const members =
                membersByApartment.get(apartment.MaMatBang) || [];

            const chuHo =
                members.find(member => member.VaiTro === "CHU_HO") || null;

            return {
                ...apartment,
                laChuHo: apartment.VaiTro === "CHU_HO",
                chuHo,
                thanhVien: members
            };
        });

        return res.status(200).json({
            success: true,
            data: {
                resident: residentResult.recordset[0],
                apartments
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


// =====================================================
// PUT /profile
// CẬP NHẬT HỒ SƠ CƯ DÂN
// =====================================================

router.put("/profile", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy mã cư dân trong access token"
            });
        }

        const {
            hoTen,
            ngaySinh,
            gioiTinh,
            sdt,
            email
        } = req.body || {};

        // 1. Kiểm tra họ tên
        if (typeof hoTen !== "string" || !hoTen.trim()) {
            return res.status(400).json({
                success: false,
                message: "Họ tên không được để trống"
            });
        }

        const hoTenValue = hoTen.trim();
        const ngaySinhValue = ngaySinh || null;

        const gioiTinhValue =
            typeof gioiTinh === "string"
                ? gioiTinh.trim() || null
                : null;

        const sdtValue =
            typeof sdt === "string"
                ? sdt.trim()
                : "";

        const emailValue =
            typeof email === "string"
                ? email.trim()
                : "";

        // 2. Kiểm tra số điện thoại
        if (sdtValue && !/^[0-9]{9,11}$/.test(sdtValue)) {
            return res.status(400).json({
                success: false,
                message: "Số điện thoại không hợp lệ"
            });
        }

        // 3. Kiểm tra email
        if (
            emailValue &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)
        ) {
            return res.status(400).json({
                success: false,
                message: "Email không hợp lệ"
            });
        }

        const pool = await connectDB();

        // 4. Cập nhật CuDan và đồng bộ TaiKhoan
        const result = await pool.request()
            .input("maCuDan", maCuDan)
            .input("hoTen", hoTenValue)
            .input("ngaySinh", ngaySinhValue)
            .input("gioiTinh", gioiTinhValue)
            .input("sdt", sdtValue || null)
            .input("email", emailValue || null)
            .query(`
                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE CuDan
                    SET
                        HoTen = @hoTen,
                        NgaySinh = @ngaySinh,
                        GioiTinh = @gioiTinh,
                        SDT = @sdt,
                        Email = @email
                    WHERE MaCuDan = @maCuDan;

                    DECLARE @affectedRows INT = @@ROWCOUNT;

                    IF @affectedRows = 0
                    BEGIN
                        ROLLBACK TRANSACTION;

                        SELECT 0 AS affectedRows;
                    END
                    ELSE
                    BEGIN
                        UPDATE TaiKhoan
                        SET
                            HoTen = @hoTen,
                            SDT = @sdt,
                            Email = @email
                        WHERE MaCuDan = @maCuDan;

                        COMMIT TRANSACTION;

                        SELECT @affectedRows AS affectedRows;
                    END;

                END TRY
                BEGIN CATCH
                    IF @@TRANCOUNT > 0
                        ROLLBACK TRANSACTION;

                    THROW;
                END CATCH;
            `);

        if (
            !result.recordset.length ||
            result.recordset[0].affectedRows === 0
        ) {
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
            message: "Lỗi cập nhật thông tin hồ sơ cư dân"
        });
    }
});


// =====================================================
// POST /profile/change-password
// ĐỔI MẬT KHẨU TÀI KHOẢN CƯ DÂN
// =====================================================

router.post("/profile/change-password", async (req, res) => {
    try {
        // JWT:
        // req.user.id = MaTaiKhoan
        // req.user.maCuDan = MaCuDan
        // req.user.role = MaVaiTro

        const maTaiKhoan = Number(req.user?.id);
        const maCuDan = Number(req.user?.maCuDan);

        if (
            !Number.isInteger(maTaiKhoan) ||
            maTaiKhoan <= 0 ||
            !Number.isInteger(maCuDan) ||
            maCuDan <= 0
        ) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản cư dân."
            });
        }

        const {
            matKhauHienTai,
            matKhauMoi,
            xacNhanMatKhau
        } = req.body || {};

        // 1. Kiểm tra dữ liệu đầu vào
        if (
            typeof matKhauHienTai !== "string" ||
            typeof matKhauMoi !== "string" ||
            typeof xacNhanMatKhau !== "string" ||
            !matKhauHienTai ||
            !matKhauMoi ||
            !xacNhanMatKhau
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ thông tin mật khẩu."
            });
        }

        // 2. Kiểm tra độ dài mật khẩu
        if (matKhauMoi.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới phải có ít nhất 8 ký tự."
            });
        }

        // Bcrypt chỉ xử lý tối đa 72 byte đầu vào.
        if (Buffer.byteLength(matKhauMoi, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới quá dài."
            });
        }

        // 3. Kiểm tra xác nhận mật khẩu
        if (matKhauMoi !== xacNhanMatKhau) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu xác nhận không khớp."
            });
        }

        const pool = await connectDB();

        // 4. Tìm đúng tài khoản của cư dân đang đăng nhập
        const accountResult = await pool.request()
            .input("maTaiKhoan", sql.Int, maTaiKhoan)
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT TOP 1
                    MaTaiKhoan,
                    MaCuDan,
                    MatKhau
                FROM TaiKhoan
                WHERE MaTaiKhoan = @maTaiKhoan
                  AND MaCuDan = @maCuDan
                  AND MaVaiTro = 1
                  AND TrangThai = 1
            `);

        const account = accountResult.recordset[0];

        if (!account || !account.MatKhau) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản cư dân đang hoạt động."
            });
        }

        // 5. Kiểm tra mật khẩu hiện tại bằng bcrypt
        const isPasswordCorrect = await bcrypt.compare(
            matKhauHienTai,
            account.MatKhau
        );

        if (!isPasswordCorrect) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu hiện tại không chính xác."
            });
        }

        // 6. Không cho phép sử dụng lại mật khẩu cũ
        const isSamePassword = await bcrypt.compare(
            matKhauMoi,
            account.MatKhau
        );

        if (isSamePassword) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới phải khác mật khẩu hiện tại."
            });
        }

        // 7. Băm mật khẩu mới
        const hashedPassword = await bcrypt.hash(
            matKhauMoi,
            10
        );

        // 8. Cập nhật mật khẩu đã băm vào TaiKhoan
        const updateResult = await pool.request()
            .input("maTaiKhoan", sql.Int, maTaiKhoan)
            .input("maCuDan", sql.Int, maCuDan)
            .input("matKhau", sql.NVarChar(255), hashedPassword)
            .query(`
                UPDATE TaiKhoan
                SET MatKhau = @matKhau
                WHERE MaTaiKhoan = @maTaiKhoan
                  AND MaCuDan = @maCuDan
                  AND MaVaiTro = 1
                  AND TrangThai = 1
            `);

        if (!updateResult.rowsAffected[0]) {
            return res.status(400).json({
                success: false,
                message: "Không thể cập nhật mật khẩu. Vui lòng thử lại."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Đổi mật khẩu thành công."
        });

    } catch (error) {
        console.error("Lỗi đổi mật khẩu cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi xử lý đổi mật khẩu."
        });
    }
});

export default router;