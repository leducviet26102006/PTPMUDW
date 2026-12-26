import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../config/database.js";

import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  getRefreshCookieOptions,
  REFRESH_TOKEN_DAYS,
  REFRESH_TOKEN_COOKIE,
} from "../utils/tokenUtils.js";

const router = Router();

router.post("/api/refresh-token", async (req, res) => {
  try {
    const oldToken = req.cookies?.[REFRESH_TOKEN_COOKIE];

    if (!oldToken) {
      return res.status(401).json({
        success: false,
        message: "Không tìm thấy Refresh Token",
      });
    }

    const oldTokenHash = hashRefreshToken(oldToken);

    const pool = await connectDB();

    const tokenResult = await pool
      .request()
      .input("TokenHash", sql.Char(64), oldTokenHash).query(`
                SELECT
                    rt.MaRefreshToken,
                    rt.MaTaiKhoan,
                    rt.NgayHetHan,
                    rt.NgayThuHoi,
                    tk.MaTaiKhoan AS AccountId,
                    tk.TenDangNhap,
                    tk.MaVaiTro,
                    tk.MaCuDan,
                    tk.MaCongTy,
                    tk.MaKyThuat,
                    tk.TrangThai
                FROM RefreshTokens rt
                INNER JOIN TaiKhoan tk
                    ON tk.MaTaiKhoan = rt.MaTaiKhoan
                WHERE rt.TokenHash = @TokenHash
            `);

    if (tokenResult.recordset.length === 0) {
      res.clearCookie(REFRESH_TOKEN_COOKIE, getRefreshCookieOptions());

      return res.status(401).json({
        success: false,
        message: "Refresh Token không hợp lệ",
      });
    }

    const tokenRecord = tokenResult.recordset[0];

    if (
      tokenRecord.NgayThuHoi ||
      new Date(tokenRecord.NgayHetHan) <= new Date() ||
      tokenRecord.TrangThai !== true
    ) {
      res.clearCookie(REFRESH_TOKEN_COOKIE, getRefreshCookieOptions());

      return res.status(401).json({
        success: false,
        message: "Phiên đăng nhập đã hết hạn",
      });
    }

    const newRefreshToken = createRefreshToken();
    const newRefreshTokenHash = hashRefreshToken(newRefreshToken);

    const expiresAt = new Date(
      Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
    );

    // Thu hồi token cũ và tạo token mới trong cùng transaction.
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
      const revokeResult = await new sql.Request(transaction)
        .input("TokenHash", sql.Char(64), oldTokenHash)
        .input("NewTokenHash", sql.Char(64), newRefreshTokenHash).query(`
        UPDATE RefreshTokens
        SET
            NgayThuHoi = SYSDATETIME(),
            TokenThayThe = @NewTokenHash
        WHERE TokenHash = @TokenHash
          AND NgayThuHoi IS NULL
          AND NgayHetHan > SYSDATETIME()
    `);
      if (revokeResult.rowsAffected[0] !== 1) {
        throw new Error("Refresh Token đã được sử dụng hoặc thu hồi");
      }

      await new sql.Request(transaction)
        .input("MaTaiKhoan", sql.Int, tokenRecord.MaTaiKhoan)
        .input("TokenHash", sql.Char(64), newRefreshTokenHash)
        .input("NgayHetHan", sql.DateTime2, expiresAt).query(`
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

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    const account = {
      MaTaiKhoan: tokenRecord.AccountId,
      TenDangNhap: tokenRecord.TenDangNhap,
      MaVaiTro: tokenRecord.MaVaiTro,
      MaCuDan: tokenRecord.MaCuDan,
      MaCongTy: tokenRecord.MaCongTy,
      MaKyThuat: tokenRecord.MaKyThuat,
    };

    const accessToken = createAccessToken(account);

    res.cookie(
      REFRESH_TOKEN_COOKIE,
      newRefreshToken,
      getRefreshCookieOptions(),
    );

    return res.status(200).json({
      success: true,
      accessToken,
    });
  } catch (error) {
    console.error("Lỗi refresh token:", error);

    return res.status(401).json({
      success: false,
      message: "Không thể làm mới phiên đăng nhập",
    });
  }
});

export default router;
