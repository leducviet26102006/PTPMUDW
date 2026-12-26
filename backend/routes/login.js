import { Router } from "express";
import { connectDB } from "../config/database.js";
import sql from "mssql";
import bcrypt from "bcrypt";

import {
    createAccessToken,
    createRefreshToken,
    hashRefreshToken,
    getRefreshCookieOptions,
    REFRESH_TOKEN_DAYS,
    REFRESH_TOKEN_COOKIE
} from "../utils/tokenUtils.js";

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
            .input("username", sql.NVarChar, username.trim())
            .query(`
                SELECT
                    MaTaiKhoan,
                    TenDangNhap,
                    MatKhau,
                    MaVaiTro,
                    MaCuDan,
                    MaCongTy,
                    MaKyThuat,
                    TrangThai
                FROM TaiKhoan
                WHERE TenDangNhap = @username
                  AND TrangThai = 1
            `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Tên đăng nhập hoặc mật khẩu không chính xác"
            });
        }

        const account = result.recordset[0];

        const isPasswordValid = await bcrypt.compare(
            password,
            account.MatKhau
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Tên đăng nhập hoặc mật khẩu không chính xác"
            });
        }

        const roleRedirect = {
            1: "/Resident/Dashboard.html",
            2: "/company/pages/home.html",
            3: "/technical/pages/home.html",
            4: "/admin/pages/home.html"
        };

        const accessToken = createAccessToken(account);

        const refreshToken = createRefreshToken();
        const refreshTokenHash = hashRefreshToken(refreshToken);

        const expiresAt = new Date(
            Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
        );

        await pool.request()
            .input("MaTaiKhoan", sql.Int, account.MaTaiKhoan)
            .input("TokenHash", sql.Char(64), refreshTokenHash)
            .input("NgayHetHan", sql.DateTime2, expiresAt)
            .query(`
                INSERT INTO RefreshTokens (
                    MaTaiKhoan,
                    TokenHash,
                    NgayHetHan
                )
                VALUES (
                    @MaTaiKhoan,
                    @TokenHash,
                    @NgayHetHan
                )
            `);

        res.cookie(
            REFRESH_TOKEN_COOKIE,
            refreshToken,
            getRefreshCookieOptions()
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
        console.error("Lỗi đăng nhập:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi máy chủ, vui lòng thử lại sau"
        });
    }
});



export default router;