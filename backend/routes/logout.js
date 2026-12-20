import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../config/database.js";

import {
    hashRefreshToken,
    getRefreshCookieOptions,
    REFRESH_TOKEN_COOKIE
} from "../utils/tokenUtils.js";

const router = Router();

router.post("/api/logout", async (req, res) => {
    try {
        const refreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];

        if (refreshToken) {
            const pool = await connectDB();

            await pool.request()
                .input(
                    "TokenHash",
                    sql.Char(64),
                    hashRefreshToken(refreshToken)
                )
                .query(`
                    UPDATE RefreshTokens
                    SET NgayThuHoi = SYSDATETIME()
                    WHERE TokenHash = @TokenHash
                      AND NgayThuHoi IS NULL
                `);
        }

        res.clearCookie(
            REFRESH_TOKEN_COOKIE,
            getRefreshCookieOptions()
        );

        return res.status(200).json({
            success: true,
            message: "Đăng xuất thành công"
        });

    } catch (error) {
        console.error("Lỗi đăng xuất:", error);

        // Vẫn xóa cookie ở trình duyệt nếu xảy ra lỗi database.
        res.clearCookie(
            REFRESH_TOKEN_COOKIE,
            getRefreshCookieOptions()
        );

        return res.status(500).json({
            success: false,
            message: "Có lỗi khi đăng xuất"
        });
    }
});

export default router;