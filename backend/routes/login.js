
import { Router } from "express";
import { connectDB } from "../config/database.js";
import jwt from "jsonwebtoken";

const router = Router();

router.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập tên đăng nhập và mật khẩu"
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("username", username)
            .input("password", password)
            .query(`
                SELECT *
                FROM TaiKhoan
                WHERE TenDangNhap = @username
                AND MatKhau = @password
                AND TrangThai = 1
            `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Tên đăng nhập hoặc mật khẩu không chính xác"
            });
        }

        const account = result.recordset[0];

        const roleRedirect = {
            1: "/Resident/Dashboard.html",
            2: "/company/pages/home.html",
            3: "/technical/pages/home.html",
            4: "/admin/pages/home.html"
        };

        const accessToken = jwt.sign(
            {
                id: account.MaTaiKhoan,
                username: account.TenDangNhap,
                role: account.MaVaiTro,
                maCuDan: account.MaCuDan,
                maCongTy: account.MaCongTy,
                maKyThuat: account.MaKyThuat
            },
            process.env.JWT_ACCESS_SECRET,
            {
                expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m"
            }
        );

        return res.status(200).json({
            success: true,
            message: "Đăng nhập thành công",
            accessToken,
            redirect: roleRedirect[account.MaVaiTro],
            user: {
                id: account.MaTaiKhoan,
                username: account.TenDangNhap,
                roleId: account.MaVaiTro
            }
        });

    } catch (error) {
        console.error("Lỗi đăng nhập:", error.message);

        return res.status(500).json({
            success: false,
            message: "Lỗi máy chủ, vui lòng thử lại sau"
        });
    }
});

export default router;
