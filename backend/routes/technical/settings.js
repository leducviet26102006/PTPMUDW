import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";
import bcrypt from "bcrypt";

const router = Router();


// =====================================================
// PATCH /api/technical/settings/password
// ĐỔI MẬT KHẨU TÀI KHOẢN KỸ THUẬT
// =====================================================

router.patch("/settings/password", async (req, res) => {
    try {
        // 1. Lấy mã tài khoản từ JWT
        const maTaiKhoan = Number(
            req.user?.id ??
            req.user?.MaTaiKhoan ??
            req.user?.maTaiKhoan
        );

        if (
            !Number.isInteger(maTaiKhoan) ||
            maTaiKhoan <= 0
        ) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản đăng nhập."
            });
        }


        // 2. Nhận dữ liệu từ Frontend
        const {
            currentPassword,
            newPassword
        } = req.body || {};


        if (
            typeof currentPassword !== "string" ||
            typeof newPassword !== "string" ||
            !currentPassword ||
            !newPassword
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ mật khẩu."
            });
        }


        // 3. Kiểm tra độ dài mật khẩu
        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới phải có ít nhất 8 ký tự."
            });
        }

        // Bcrypt chỉ xử lý tối đa 72 byte đầu vào
        if (Buffer.byteLength(newPassword, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới không được vượt quá 72 byte."
            });
        }

        if (Buffer.byteLength(currentPassword, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu hiện tại không hợp lệ."
            });
        }


        // 4. Không cho sử dụng lại mật khẩu cũ
        if (currentPassword === newPassword) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu mới phải khác mật khẩu hiện tại."
            });
        }


        const pool = await connectDB();


        // 5. Lấy thông tin tài khoản kỹ thuật
        const accountResult = await pool.request()
            .input(
                "MaTaiKhoan",
                sql.Int,
                maTaiKhoan
            )
            .query(`
                SELECT TOP 1
                    MaTaiKhoan,
                    MaVaiTro,
                    MatKhau,
                    TrangThai

                FROM TaiKhoan

                WHERE MaTaiKhoan = @MaTaiKhoan
                  AND MaVaiTro = 3
                  AND TrangThai = 1
            `);


        if (accountResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản kỹ thuật đang hoạt động."
            });
        }


        const account = accountResult.recordset[0];


        // 6. So sánh mật khẩu hiện tại với hash trong Database
        const isPasswordCorrect = await bcrypt.compare(
            currentPassword,
            account.MatKhau
        );


        if (!isPasswordCorrect) {
            return res.status(400).json({
                success: false,
                message: "Mật khẩu hiện tại không chính xác."
            });
        }


        // 7. Mã hóa mật khẩu mới bằng bcrypt
        const hashedPassword = await bcrypt.hash(
            newPassword,
            12
        );


        // 8. Cập nhật mật khẩu mới
        // Kiểm tra lại hash cũ để tránh cập nhật đè
        // nếu mật khẩu vừa bị thay đổi ở một yêu cầu khác.
        const updateResult = await pool.request()
            .input(
                "MaTaiKhoan",
                sql.Int,
                maTaiKhoan
            )
            .input(
                "CurrentHash",
                sql.VarChar(255),
                account.MatKhau
            )
            .input(
                "MatKhau",
                sql.VarChar(255),
                hashedPassword
            )
            .query(`
                UPDATE TaiKhoan

                SET MatKhau = @MatKhau

                WHERE MaTaiKhoan = @MaTaiKhoan
                  AND MaVaiTro = 3
                  AND TrangThai = 1
                  AND MatKhau = @CurrentHash
            `);


        if (updateResult.rowsAffected[0] === 0) {
            return res.status(409).json({
                success: false,
                message: "Mật khẩu đã thay đổi. Vui lòng thử lại."
            });
        }


        // 9. Trả kết quả
        return res.status(200).json({
            success: true,
            message: "Đổi mật khẩu thành công."
        });

    } catch (error) {
        console.error("Lỗi đổi mật khẩu kỹ thuật:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể đổi mật khẩu. Vui lòng thử lại."
        });
    }
});


export default router;