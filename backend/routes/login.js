import express, { Router } from 'express';
import { connectDB } from "../config/database.js";
import { authLogin } from "../middlewares/authLogin.js"
const router = Router();
router.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        const pool = await connectDB();

        // Truy vấn tài khoản trong database
        const result = await pool.request()
            .input('username', username)
            .input('password', password)
            .query(`
                SELECT *
                FROM TaiKhoan
                WHERE TenDangNhap = @username 
                AND MatKhau = @password
                AND TrangThai = 1
            `);

        // Không tìm thấy tài khoản
        if (result.recordset.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Tên đăng nhập hoặc mật khẩu không chính xác'
            });
        }

        const account = result.recordset[0];
        // Kiểm tra tài khoản bị khóa
        if (account.TrangThai === false || account.TrangThai === 0) {
            return res.status(403).json({
                success: false,
                message: 'Tài khoản của bạn đã bị khóa'
            });
        }
        //Lưu thông tin vào seasion
        authLogin(req,account);
        //Đưa tài khoản đến đúng trang đã phân quyền
        const roleRedirect = {
            1: '/Resident/Dashboard.html',
            2: '/company/pages/home.html',
            3: '/technical/pages/home.html',
            4: 'admin/pages/home.html'
        };
        return res.status(200).json({
            success: true,
            message: 'Đăng nhập thành công',
            redirect: roleRedirect[account.MaVaiTro],
            user: {
                id: account.MaTaiKhoan,
                username: account.TenDangNhap,
                roleId: account.MaVaiTro
            }
        });

    } catch (error) {
        console.error('Lỗi đăng nhập:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ, vui lòng thử lại sau'
        });
    }
});
export default router;