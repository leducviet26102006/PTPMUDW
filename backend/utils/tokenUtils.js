import jwt from "jsonwebtoken";
import crypto from "node:crypto";

export const ACCESS_TOKEN_EXPIRES =
    process.env.JWT_ACCESS_EXPIRES || "15m";

export const REFRESH_TOKEN_DAYS = 7;

export const REFRESH_TOKEN_COOKIE = "qltn_refresh_token";

export function createAccessToken(account) {
    return jwt.sign(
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
            expiresIn: ACCESS_TOKEN_EXPIRES
        }
    );
}

export function createRefreshToken() {
    return crypto.randomBytes(64).toString("hex");
}

export function hashRefreshToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

export function getRefreshCookieOptions() {
    const isProduction = process.env.NODE_ENV === "production";

    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/api",
        maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
    };
}